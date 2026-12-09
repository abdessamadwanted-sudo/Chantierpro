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
        public float[] pcm; public String reason; public int audioMs; public double floorDb;
    }

    private volatile boolean stop = false;
    public void stop() { stop = true; }

    public Result record(int silenceMs, int noSpeechMs, int maxMs, Level cb) {
        Result res = new Result();
        int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        if (min <= 0) { res.reason = "unsupported_format"; return res; }
        AudioRecord rec = null; NoiseSuppressor ns = null; AutomaticGainControl agc = null; AcousticEchoCanceler aec = null;
        try {
            rec = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, RATE * 2));
            if (rec.getState() != AudioRecord.STATE_INITIALIZED) { res.reason = "mic_unavailable"; return res; }
            int sid = rec.getAudioSessionId();
            try { if (NoiseSuppressor.isAvailable()) { ns = NoiseSuppressor.create(sid); if (ns != null) ns.setEnabled(true); } } catch (Throwable t) { }
            try { if (AutomaticGainControl.isAvailable()) { agc = AutomaticGainControl.create(sid); if (agc != null) agc.setEnabled(true); } } catch (Throwable t) { }
            try { if (AcousticEchoCanceler.isAvailable()) { aec = AcousticEchoCanceler.create(sid); if (aec != null) aec.setEnabled(true); } } catch (Throwable t) { }

            rec.startRecording();
            if (rec.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) { res.reason = "mic_busy"; return res; }

            Vad vad = new Vad(FRAME_MS, silenceMs, noSpeechMs, maxMs);
            int cap = RATE * (maxMs / 1000 + 2);
            short[] all = new short[cap]; int n = 0;
            short[] frame = new short[FRAME];
            double hpX = 0, hpY = 0; final double a = 0.96;     // passe-haut 1er ordre ≈ 100 Hz à 16 kHz
            while (!stop && vad.state() != Vad.State.ENDED && vad.state() != Vad.State.NO_SPEECH && vad.state() != Vad.State.MAX_LENGTH) {
                int got = rec.read(frame, 0, FRAME);
                if (got <= 0) { res.reason = "read_error"; return res; }
                for (int i = 0; i < got; i++) { double x = frame[i]; double y = a * (hpY + x - hpX); hpX = x; hpY = y; frame[i] = (short) Math.max(-32768, Math.min(32767, y)); }
                double db = Vad.levelDb(frame, got);
                Vad.State st = vad.feed(db);
                if (n + got <= all.length) { System.arraycopy(frame, 0, all, n, got); n += got; }
                if (cb != null) cb.onLevel((float) Math.max(0, Math.min(1, (db + 60) / 45)), st);
            }
            res.floorDb = vad.floorDb();
            if (vad.state() == Vad.State.NO_SPEECH || vad.firstSpeechFrame() < 0) { res.reason = "no_speech"; return res; }
            int from = Math.max(0, (vad.firstSpeechFrame() - 10) * FRAME);     // 300 ms avant le début de la parole
            if (from >= n) { res.reason = "no_speech"; return res; }
            short[] seg = Arrays.copyOfRange(all, from, n);
            float peak = 1;
            for (short s : seg) peak = Math.max(peak, Math.abs(s));
            float gain = Math.min(8f, 0.9f * 32768f / peak);
            float[] f = new float[seg.length];
            for (int i = 0; i < seg.length; i++) f[i] = seg[i] / 32768f * gain;
            res.pcm = f; res.audioMs = seg.length * 1000 / RATE;
            // efface le tampon brut
            Arrays.fill(all, (short) 0);
            res.reason = vad.state() == Vad.State.MAX_LENGTH ? "max_length" : (stop ? "stopped" : "ok");
            return res;
        } catch (SecurityException e) { res.reason = "permission"; return res; }
        catch (Throwable t) { res.reason = "error: " + t.getClass().getSimpleName(); return res; }
        finally {
            try { if (ns != null) ns.release(); if (agc != null) agc.release(); if (aec != null) aec.release(); } catch (Throwable t) { }
            try { if (rec != null) { if (rec.getRecordingState() == AudioRecord.RECORDSTATE_RECORDING) rec.stop(); rec.release(); } } catch (Throwable t) { }
        }
    }
}
