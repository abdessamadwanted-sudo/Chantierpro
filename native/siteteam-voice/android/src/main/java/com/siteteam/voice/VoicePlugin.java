package com.siteteam.voice;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.media.MediaRecorder;
import android.os.Build;
import android.speech.RecognitionService;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * SiteTeam Voice : micro (AudioRecord) + VAD + transcription locale whisper.cpp (indépendante des services Google/Huawei)
 * + gestion des modèles + synthèse vocale + diagnostic. Aucun audio n'est conservé.
 */
@CapacitorPlugin(name = "SiteTeamVoice", permissions = { @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "microphone") })
public class VoicePlugin extends Plugin {
    private final ExecutorService worker = Executors.newSingleThreadExecutor();     // capture + transcription : un seul à la fois
    private final ExecutorService dl = Executors.newSingleThreadExecutor();
    private ModelManager models;
    private volatile AudioCapture capture;
    private volatile boolean busy = false;
    private TextToSpeech tts; private volatile boolean ttsReady = false; private volatile String ttsInitError = null;

    @Override public void load() { models = new ModelManager(getContext().getFilesDir()); try { ensureTts(() -> { }); } catch (Throwable t) { ttsInitError = "load: " + t.getClass().getSimpleName(); } }   // la synthèse vocale s'initialise dès le démarrage

    private JSObject ev(String k, Object v) { JSObject o = new JSObject(); o.put(k, v); return o; }
    private boolean micGranted() { return getPermissionState("microphone") == PermissionState.GRANTED; }

    // ------------------------------------------------------------------ diagnostic
    @PluginMethod
    public void status(PluginCall call) {
        Context c = getContext();
        JSObject o = new JSObject();
        o.put("sdk", Build.VERSION.SDK_INT); o.put("release", Build.VERSION.RELEASE);
        o.put("manufacturer", Build.MANUFACTURER); o.put("model", Build.MODEL);
        o.put("abi", Build.SUPPORTED_ABIS.length > 0 ? Build.SUPPORTED_ABIS[0] : "");
        o.put("cores", Runtime.getRuntime().availableProcessors());
        o.put("micPermission", micGranted());
        o.put("gms", hasPackage("com.google.android.gms")); o.put("hms", hasPackage("com.huawei.hwid"));
        boolean sysRec = false; try { sysRec = SpeechRecognizer.isRecognitionAvailable(c); } catch (Throwable t) { }
        o.put("systemRecognizer", sysRec);
        JSArray services = new JSArray();
        try { List<ResolveInfo> l = c.getPackageManager().queryIntentServices(new Intent(RecognitionService.SERVICE_INTERFACE), 0); for (ResolveInfo r : l) services.put(r.serviceInfo.packageName); } catch (Throwable t) { }
        o.put("recognitionServices", services);
        o.put("whisperLib", WhisperEngine.available()); if (WhisperEngine.error() != null) o.put("whisperError", WhisperEngine.error());
        JSArray ms = new JSArray();
        String loaded = WhisperEngine.loadedPath();
        for (ModelManager.Model m : ModelManager.MODELS) {
            JSObject j = new JSObject(); j.put("id", m.id); j.put("label", m.label); j.put("sizeMB", m.sizeBytes / 1024 / 1024);
            j.put("installed", models.installed(m.id)); j.put("loaded", loaded != null && loaded.equals(models.file(m.id).getAbsolutePath())); ms.put(j);
        }
        o.put("models", ms);
        o.put("busy", busy);
        o.put("ttsReady", ttsReady); if (ttsInitError != null) o.put("ttsError", ttsInitError);
        o.put("whisperSystem", WhisperEngine.systemInfo());
        o.put("audioFormat", "PCM_16BIT mono 16000 Hz");
        try { if (ttsReady && tts != null) {
            o.put("ttsEngine", tts.getDefaultEngine());
            JSObject langs = new JSObject();
            for (String[] l : new String[][]{ {"ar", "ar"}, {"fr", "fr"}, {"en", "en"} }) langs.put(l[0], tts.isLanguageAvailable(new Locale(l[1])) >= TextToSpeech.LANG_AVAILABLE);
            o.put("ttsLangs", langs);
        } } catch (Throwable t) { }
        call.resolve(o);
    }

    // ------------------------------------------------------------------ permission micro
    @PluginMethod
    public void requestMic(PluginCall call) {
        if (micGranted()) { call.resolve(ev("granted", true)); return; }
        requestPermissionForAlias("microphone", call, "micCallback");
    }
    @PermissionCallback
    private void micCallback(PluginCall call) { call.resolve(ev("granted", micGranted())); }

    // ------------------------------------------------------------------ modèles
    @PluginMethod
    public void downloadModel(PluginCall call) {
        final String id = call.getString("id", "base");
        if (ModelManager.find(id) == null) { call.reject("MODEL_UNKNOWN"); return; }
        dl.execute(() -> {
            try {
                models.download(id, (done, total) -> { JSObject o = new JSObject(); o.put("id", id); o.put("done", done); o.put("total", total); notifyListeners("modelProgress", o); });
                call.resolve(ev("installed", true));
            } catch (Throwable t) { call.reject("DOWNLOAD_FAILED: " + t.getMessage()); }
        });
    }
    @PluginMethod public void cancelDownload(PluginCall call) { models.cancel(); call.resolve(); }
    @PluginMethod
    public void deleteModel(PluginCall call) {
        String id = call.getString("id", "");
        File f = models.file(id); if (WhisperEngine.isLoaded(f.getAbsolutePath())) WhisperEngine.unload();
        call.resolve(ev("deleted", models.delete(id)));
    }
    @PluginMethod
    public void loadModel(PluginCall call) {
        final String id = call.getString("id", "base");
        if (!WhisperEngine.available()) { call.reject("NO_NATIVE_LIB: " + WhisperEngine.error()); return; }
        if (!models.installed(id)) { call.reject("MODEL_MISSING"); return; }
        worker.execute(() -> { boolean ok = WhisperEngine.load(models.file(id).getAbsolutePath()); if (ok) call.resolve(ev("loaded", true)); else call.reject("MODEL_LOAD_FAILED"); });
    }

    // ------------------------------------------------------------------ écoute + transcription
    @PluginMethod
    public void listen(PluginCall call) {
        if (!micGranted()) { call.reject("PERMISSION"); return; }
        if (busy) { call.reject("BUSY"); return; }
        final String lang = call.getString("language", "auto");
        final String prompt = call.getString("prompt", "");
        final boolean ptt = Boolean.TRUE.equals(call.getBoolean("pushToTalk", false));   // maintenir pour parler : pas d'arrêt sur silence, c'est stop() qui termine
        final int silenceMs = ptt ? 120000 : call.getInt("silenceMs", 900), noSpeechMs = ptt ? 120000 : call.getInt("noSpeechMs", 6000), maxMs = Math.min(call.getInt("maxMs", ptt ? 30000 : 15000), 30000);
        final boolean captureOnly = Boolean.TRUE.equals(call.getBoolean("captureOnly", false));   // test micro : niveau seulement
        final String modelId = call.getString("model", "");
        busy = true;
        worker.execute(() -> {
            JSObject out = new JSObject();
            try {
                String use = modelId;
                if (!captureOnly) {
                    if (!WhisperEngine.available()) { call.reject("NO_NATIVE_LIB: " + WhisperEngine.error()); return; }
                    String path = WhisperEngine.loadedPath();
                    if (path == null) {
                        if (use.isEmpty()) { for (ModelManager.Model m : ModelManager.MODELS) if (models.installed(m.id)) use = m.id; }
                        if (use.isEmpty() || !models.installed(use)) { call.reject("MODEL_MISSING"); return; }
                        String bad = models.inspect(use);
                        if (bad != null) { call.reject("MODEL_CORRUPT: " + bad + " — supprimez et retéléchargez le modèle " + use); return; }
                        notifyListeners("state", ev("state", "loading_model"));
                        long tl = System.currentTimeMillis();
                        if (!WhisperEngine.load(models.file(use).getAbsolutePath())) { call.reject("MODEL_LOAD_FAILED: whisper_init a renvoyé NULL pour " + use + " (" + models.file(use).length() / 1024 / 1024 + " Mo) — mémoire insuffisante ou fichier incompatible"); return; }
                        out.put("loadMs", System.currentTimeMillis() - tl);
                    } else { use = new File(path).getName().replace("ggml-", "").replace(".bin", ""); }
                }
                capture = new AudioCapture();
                notifyListeners("state", ev("state", "listening"));
                long[] lastEmit = { 0 };
                AudioCapture.Level lv = (v, st) -> {
                    long now = System.currentTimeMillis();
                    if (now - lastEmit[0] > 60) { lastEmit[0] = now; JSObject o = new JSObject(); o.put("v", v); o.put("speaking", st == Vad.State.SPEAKING); notifyListeners("level", o); }
                };
                AudioCapture.Result r = capture.record(MediaRecorder.AudioSource.VOICE_RECOGNITION, true, silenceMs, noSpeechMs, maxMs, lv);
                // silence numérique (certains téléphones coupent la source « reconnaissance vocale » ou ses effets) : nouvel essai sur la source MIC brute
                if (r.pcm == null && r.maxDb < -75 && !"permission".equals(r.reason) && !"stopped".equals(r.reason)) {
                    capture = new AudioCapture();
                    AudioCapture.Result r2 = capture.record(MediaRecorder.AudioSource.MIC, false, silenceMs, noSpeechMs, maxMs, lv);
                    out.put("firstSourceMaxDb", r.maxDb);
                    if (r2.maxDb > r.maxDb) r = r2;
                }
                out.put("reason", r.reason); out.put("audioMs", r.audioMs); out.put("noiseFloorDb", r.floorDb); out.put("maxDb", r.maxDb);
                out.put("source", r.source == MediaRecorder.AudioSource.MIC ? "MIC" : "VOICE_RECOGNITION");
                // mesures réelles de la capture AudioRecord
                out.put("format", r.format); out.put("sampleRate", AudioCapture.RATE); out.put("channels", 1);
                out.put("capturedMs", r.capturedMs); out.put("samples", r.samples); out.put("bytes", (long) r.samples * 2);
                out.put("frames", r.frames); out.put("rmsDb", r.rmsDb); out.put("peakDb", r.peakDb); out.put("clipped", r.clipped);
                out.put("gain", r.gain); out.put("effects", r.effectsOn); out.put("readErrors", r.readErrors);
                out.put("pushToTalk", ptt); if (!use.isEmpty()) out.put("model", use);
                if (r.pcm == null) { out.put("text", ""); call.resolve(out); return; }
                if (captureOnly) { out.put("text", ""); call.resolve(out); return; }
                { JSObject te = ev("state", "transcribing"); te.put("audioMs", r.audioMs); notifyListeners("state", te); }
                long t0 = System.currentTimeMillis();
                int threads = Math.max(2, Math.min(4, Runtime.getRuntime().availableProcessors() / 2));
                out.put("threads", threads);
                JSArray attempts = new JSArray();
                WhisperEngine.Transcription t = WhisperEngine.transcribe(r.pcm, threads, lang, prompt);
                attempts.put(lang + ":" + (t.rc == 0 ? t.text.length() + " car." : "rc=" + t.rc));
                // texte vide malgré un signal : on réessaie en arabe (darija) puis en français plutôt que d'abandonner
                if (t.rc == 0 && t.text.isEmpty() && "auto".equals(lang)) {
                    for (String alt : new String[]{ "ar", "fr" }) {
                        WhisperEngine.Transcription t2 = WhisperEngine.transcribe(r.pcm, threads, alt, prompt);
                        attempts.put(alt + ":" + (t2.rc == 0 ? t2.text.length() + " car." : "rc=" + t2.rc));
                        if (t2.rc == 0 && !t2.text.isEmpty()) { t = t2; break; }
                    }
                }
                out.put("attempts", attempts);
                out.put("whisperRc", t.rc); if (!t.error.isEmpty()) out.put("whisperError", t.error);
                out.put("segments", t.segments); out.put("padded", t.padded);
                out.put("language", t.lang); out.put("text", t.text); out.put("decodeMs", System.currentTimeMillis() - t0);
                java.util.Arrays.fill(r.pcm, 0f);
                call.resolve(out);
            } catch (Throwable e) { call.reject("LISTEN_FAILED: " + e.getClass().getSimpleName() + (e.getMessage() != null ? " — " + e.getMessage() : "")); }
            finally { busy = false; capture = null; notifyListeners("state", ev("state", "idle")); }
        });
    }

    /** Vérifie le moteur SANS parler : contrôle du fichier, chargement, puis transcription de 1,5 s de silence (doit réussir, rc = 0). */
    @PluginMethod
    public void whisperTest(PluginCall call) {
        final String modelId = call.getString("model", "");
        if (busy) { call.reject("BUSY"); return; }
        busy = true;
        worker.execute(() -> {
            JSObject o = new JSObject();
            try {
                o.put("lib", WhisperEngine.available()); o.put("system", WhisperEngine.systemInfo());
                if (!WhisperEngine.available()) { o.put("ok", false); o.put("error", "bibliothèque native absente : " + WhisperEngine.error()); call.resolve(o); return; }
                String use = modelId;
                if (use.isEmpty()) { for (ModelManager.Model m : ModelManager.MODELS) if (models.installed(m.id)) use = m.id; }
                if (use.isEmpty() || !models.installed(use)) { o.put("ok", false); o.put("error", "aucun modèle installé"); call.resolve(o); return; }
                o.put("model", use); o.put("sizeMB", models.file(use).length() / 1024 / 1024);
                String bad = models.inspect(use);
                if (bad != null) { o.put("ok", false); o.put("error", "modèle corrompu : " + bad); call.resolve(o); return; }
                long t0 = System.currentTimeMillis();
                if (!WhisperEngine.load(models.file(use).getAbsolutePath())) { o.put("ok", false); o.put("error", "whisper_init a renvoyé NULL (mémoire insuffisante ou modèle incompatible)"); call.resolve(o); return; }
                o.put("loadMs", System.currentTimeMillis() - t0);
                long t1 = System.currentTimeMillis();
                WhisperEngine.Transcription t = WhisperEngine.transcribe(new float[24000], 2, "auto", "");
                o.put("rc", t.rc); o.put("decodeMs", System.currentTimeMillis() - t1);
                o.put("ok", t.rc == 0); if (!t.error.isEmpty()) o.put("error", t.error);
                call.resolve(o);
            } catch (Throwable e) { o.put("ok", false); o.put("error", e.getClass().getSimpleName() + " " + e.getMessage()); call.resolve(o); }
            finally { busy = false; }
        });
    }
    @PluginMethod public void stop(PluginCall call) { AudioCapture c = capture; if (c != null) c.stop(); call.resolve(); }

    // ------------------------------------------------------------------ synthèse vocale
    private void ensureTts(Runnable then) {
        if (tts != null) { then.run(); return; }
        tts = new TextToSpeech(getContext(), st -> {
            ttsReady = st == TextToSpeech.SUCCESS; if (!ttsReady) ttsInitError = "init=" + st;
            if (ttsReady) tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { notifyListeners("ttsState", ev("state", "speaking")); }
                @Override public void onDone(String id) { notifyListeners("ttsState", ev("state", "done")); }
                @Override public void onError(String id) { notifyListeners("ttsState", ev("state", "done")); }
            });
            then.run();
        });
    }
    @PluginMethod
    public void speak(PluginCall call) {
        final String text = call.getString("text", ""), lang = call.getString("lang", "fr");
        if (text.isEmpty()) { call.resolve(ev("spoken", false)); return; }
        ensureTts(() -> {
            if (!ttsReady) { JSObject o = ev("spoken", false); o.put("reason", "tts_unavailable"); if (ttsInitError != null) o.put("error", ttsInitError); call.resolve(o); return; }
            // langue demandée, puis repli : français → anglais → langue du téléphone (certains téléphones sans Google n'ont pas l'arabe)
            Locale[] order = "ar".equals(lang) ? new Locale[]{ new Locale("ar"), Locale.FRANCE, Locale.US, Locale.getDefault() }
                : "en".equals(lang) ? new Locale[]{ Locale.US, Locale.FRANCE, Locale.getDefault() } : new Locale[]{ Locale.FRANCE, Locale.US, Locale.getDefault() };
            Locale use = null;
            try { for (Locale l : order) { int av = tts.isLanguageAvailable(l); if (av >= TextToSpeech.LANG_AVAILABLE && tts.setLanguage(l) >= TextToSpeech.LANG_AVAILABLE) { use = l; break; } } } catch (Throwable t) { }
            if (use == null) { JSObject o = ev("spoken", false); o.put("reason", "language_unavailable"); call.resolve(o); return; }
            try { tts.setAudioAttributes(new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_ASSISTANT).setContentType(android.media.AudioAttributes.CONTENT_TYPE_SPEECH).build()); } catch (Throwable t) { }
            int rc = tts.speak(text.length() > 400 ? text.substring(0, 400) : text, TextToSpeech.QUEUE_FLUSH, null, "stv");
            JSObject o = ev("spoken", rc == TextToSpeech.SUCCESS); o.put("lang", use.toLanguageTag()); o.put("fallback", !use.getLanguage().equals(new Locale(lang).getLanguage()));
            if (rc != TextToSpeech.SUCCESS) o.put("reason", "speak_error_" + rc);
            call.resolve(o);
        });
    }
    @PluginMethod public void stopSpeak(PluginCall call) { if (tts != null) tts.stop(); call.resolve(); }

    private boolean hasPackage(String pkg) { try { getContext().getPackageManager().getPackageInfo(pkg, 0); return true; } catch (Throwable t) { return false; } }

    @Override protected void handleOnDestroy() { try { AudioCapture c = capture; if (c != null) c.stop(); if (tts != null) tts.shutdown(); WhisperEngine.unload(); } catch (Throwable t) { } }
}
