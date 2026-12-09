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

    /** @return {langue, texte} ; texte vide si échec. */
    public static synchronized String[] transcribe(float[] pcm, int threads, String lang, String prompt) {
        if (ctx == 0) return new String[]{"", ""};
        String r = nTranscribe(ctx, pcm, threads, lang == null ? "auto" : lang, prompt == null ? "" : prompt);
        int i = r.indexOf('\n');
        if (i < 0) return new String[]{"", r.trim()};
        return new String[]{r.substring(0, i).trim(), r.substring(i + 1).trim()};
    }
}
