package com.siteteam.voice;

import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.audiofx.AcousticEchoCanceler;
import android.media.audiofx.AutomaticGainControl;
import android.media.audiofx.NoiseSuppressor;

import java.util.Arrays;

/**
 * Capture micro 16 kHz mono + VAD + filtrage. Source VOICE_RECOGNITION, suppresseur de bruit / annulation d'écho / CAG
 * matériels activés quand le téléphone les offre, filtre passe-haut 100 Hz (bruit de moteur et de vent) puis normalisation du gain.
 * Aucun fichier audio n'est écrit : tout reste en mémoire et est effacé après la transcription.
 */
public final class AudioCapture {
    public static final int RATE = 16000, FRAME_MS = 30, FRAME = RATE * FRAME_MS / 1000;

    public interface Level { void onLevel(float v01, Vad.State state); }
    public static final class Result {
        public float[] pcm; public String reason; public int audioMs; public double floorDb, maxDb = -120; public int source;
        // diagnostic de la capture : ce qui a réellement été lu depuis AudioRecord
        public int capturedMs, samples, frames, clipped, effectsOn, bufferBytes, readErrors; public double rmsDb = -120, peakDb = -120; public float gain = 1f; public String format = "PCM_16BIT mono 16000 Hz";
    }

    private volatile boolean stop = false;
    public void stop() { stop = true; }

    private static void fillStats(Result r, int n, double sumSq, long cnt, int peakAbs) {
        r.samples = n; r.capturedMs = n * 1000 / RATE;
        r.rmsDb = cnt > 0 ? 20 * Math.log10(Math.max(1e-9, Math.sqrt(sumSq / cnt) / 32768.0)) : -120;
        r.peakDb = peakAbs > 0 ? 20 * Math.log10(peakAbs / 32768.0) : -120;
    }

    public Result record(int audioSource, boolean effects, int silenceMs, int noSpeechMs, int maxMs, Level cb) {
        Result res = new Result(); res.source = audioSource;
        int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        if (min <= 0) { res.reason = "unsupported_format"; return res; }
        AudioRecord rec = null; NoiseSuppressor ns = null; AutomaticGainControl agc = null; AcousticEchoCanceler aec = null;
        try {
            rec = new AudioRecord(audioSource, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, RATE * 2));
            if (rec.getState() != AudioRecord.STATE_INITIALIZED) { res.reason = "mic_unavailable"; return res; }
            int sid = rec.getAudioSessionId();
            if (effects) {
            try { if (NoiseSuppressor.isAvailable()) { ns = NoiseSuppressor.create(sid); if (ns != null) ns.setEnabled(true); } } catch (Throwable t) { }
            try { if (AutomaticGainControl.isAvailable()) { agc = AutomaticGainControl.create(sid); if (agc != null) agc.setEnabled(true); } } catch (Throwable t) { }
            try { if (AcousticEchoCanceler.isAvailable()) { aec = AcousticEchoCanceler.create(sid); if (aec != null) aec.setEnabled(true); } } catch (Throwable t) { }
            }

            rec.startRecording();
            if (rec.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) { res.reason = "mic_busy"; return res; }

            Vad vad = new Vad(FRAME_MS, silenceMs, noSpeechMs, maxMs);
            int cap = RATE * (maxMs / 1000 + 2);
            short[] all = new short[cap]; int n = 0; double sumSq = 0; long cnt = 0; int peakAbs = 0;
            res.bufferBytes = Math.max(min, RATE * 2); res.effectsOn = (ns != null ? 1 : 0) + (agc != null ? 2 : 0) + (aec != null ? 4 : 0);
            short[] frame = new short[FRAME];
            double hpX = 0, hpY = 0; final double a = 0.96;     // passe-haut 1er ordre ≈ 100 Hz à 16 kHz
            while (!stop && vad.state() != Vad.State.ENDED && vad.state() != Vad.State.NO_SPEECH && vad.state() != Vad.State.MAX_LENGTH) {
                int got = rec.read(frame, 0, FRAME);
                if (got <= 0) { res.reason = "read_error"; res.readErrors++; fillStats(res, n, sumSq, cnt, peakAbs); return res; }
                res.frames++;
                for (int i = 0; i < got; i++) { double x = frame[i]; double y = a * (hpY + x - hpX); hpX = x; hpY = y; frame[i] = (short) Math.max(-32768, Math.min(32767, y)); }
                for (int i = 0; i < got; i++) { int ab = Math.abs(frame[i]); sumSq += (double) frame[i] * frame[i]; if (ab > peakAbs) peakAbs = ab; if (ab >= 32700) res.clipped++; } cnt += got;
                double db = Vad.levelDb(frame, got); if (db > res.maxDb) res.maxDb = db;
                Vad.State st = vad.feed(db);
                if (n + got <= all.length) { System.arraycopy(frame, 0, all, n, got); n += got; }
                if (cb != null) cb.onLevel((float) Math.max(0, Math.min(1, (db + 60) / 45)), st);
            }
            res.floorDb = vad.floorDb(); fillStats(res, n, sumSq, cnt, peakAbs);
            boolean weak = false; int from;
            if (vad.state() == Vad.State.NO_SPEECH || vad.firstSpeechFrame() < 0) {
                // le VAD n'a rien détecté mais le micro a capté un signal : on laisse whisper juger plutôt que d'abandonner (micros faibles)
                if (res.maxDb > -60 && n > RATE / 2) { weak = true; from = 0; } else { res.reason = "no_speech"; return res; }
            } else from = Math.max(0, (vad.firstSpeechFrame() - 10) * FRAME);     // 300 ms avant le début de la parole
            if (from >= n) { res.reason = "no_speech"; return res; }
            short[] seg = Arrays.copyOfRange(all, from, n);
            float peak = 1;
            for (short s : seg) peak = Math.max(peak, Math.abs(s));
            float gain = Math.min(8f, 0.9f * 32768f / peak);
            float[] f = new float[seg.length];
            for (int i = 0; i < seg.length; i++) f[i] = seg[i] / 32768f * gain;
            res.pcm = f; res.audioMs = seg.length * 1000 / RATE; res.gain = gain;
            // efface le tampon brut
            Arrays.fill(all, (short) 0);
            res.reason = weak ? "weak_signal" : vad.state() == Vad.State.MAX_LENGTH ? "max_length" : (stop ? "stopped" : "ok");
            return res;
        } catch (SecurityException e) { res.reason = "permission"; return res; }
        catch (Throwable t) { res.reason = "error: " + t.getClass().getSimpleName(); return res; }
        finally {
            try { if (ns != null) ns.release(); if (agc != null) agc.release(); if (aec != null) aec.release(); } catch (Throwable t) { }
            try { if (rec != null) { if (rec.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) rec.stop(); rec.release(); } } catch (Throwable t) { }
        }
    }
}
