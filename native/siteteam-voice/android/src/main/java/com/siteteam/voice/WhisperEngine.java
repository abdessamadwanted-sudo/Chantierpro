package com.siteteam.voice;

/** Moteur de transcription local (whisper.cpp). Une seule instance de contexte à la fois ; appels sérialisés par l'appelant. */
public final class WhisperEngine {
    private static boolean loaded = false;
    private static String loadError = null;
    private static long ctx = 0;
    private static String ctxPath = null;

    static {
        try { System.loadLibrary("siteteamwhisper"); loaded = true; }
        catch (Throwable t) { loadError = t.getClass().getSimpleName() + ": " + t.getMessage(); }
    }

    private static native long nInit(String path);
    private static native void nFree(long h);
    private static native String nTranscribe(long h, float[] pcm, int threads, String lang, String prompt);
    private static native String nSystemInfo();

    public static boolean available() { return loaded; }
    public static String error() { return loadError; }
    public static synchronized boolean isLoaded(String path) { return ctx != 0 && path != null && path.equals(ctxPath); }
    public static synchronized String loadedPath() { return ctx != 0 ? ctxPath : null; }

    public static synchronized boolean load(String path) {
        if (!loaded) return false;
        if (isLoaded(path)) return true;
        unload();
        long h = nInit(path);
        if (h == 0) return false;
        ctx = h; ctxPath = path; return true;
    }

    public static synchronized void unload() { if (ctx != 0) { nFree(ctx); ctx = 0; ctxPath = null; } }

    public static String systemInfo() { try { return loaded ? nSystemInfo().trim() : ""; } catch (Throwable t) { return ""; } }

    public static final class Transcription {
        public int rc = -100; public String lang = "", text = ""; public int segments, padded; public String error = "";
    }

    /** rc = 0 : succès (text peut être vide si whisper n'a trouvé aucune parole). rc ≠ 0 : échec natif, détail dans error. */
    public static synchronized Transcription transcribe(float[] pcm, int threads, String lang, String prompt) {
        Transcription t = new Transcription();
        if (ctx == 0) { t.error = "modèle non chargé"; return t; }
        try {
            String r = nTranscribe(ctx, pcm, threads, lang == null ? "auto" : lang, prompt == null ? "" : prompt);
            String[] f = r.split("\n", 5);
            if (f.length < 5) { t.error = "réponse JNI illisible"; return t; }
            t.rc = Integer.parseInt(f[0].trim()); t.lang = f[1].trim(); t.segments = Integer.parseInt(f[2].trim()); t.padded = Integer.parseInt(f[3].trim()); t.text = f[4].trim();
            if (t.rc != 0) t.error = "whisper_full a échoué (code " + t.rc + ")";
        } catch (Throwable e) { t.error = "JNI : " + e.getClass().getSimpleName() + " " + e.getMessage(); }
        return t;
    }
}
