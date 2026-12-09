package com.siteteam.voice;

/**
 * Détection de parole (VAD) à énergie adaptative, sans dépendance Android (testable sous JVM).
 * - plancher de bruit suivi en continu (chantier : bruit variable) ; seuil = plancher + marge, jamais sous un minimum absolu ;
 * - début de parole après {@code startFrames} trames consécutives au-dessus du seuil ;
 * - fin après {@code silenceMs} sans parole ; abandon si aucune parole avant {@code noSpeechMs} ; limite dure {@code maxMs}.
 */
public final class Vad {
    public enum State { WAITING, SPEAKING, ENDED, NO_SPEECH, MAX_LENGTH }

    private final int frameMs, startFrames, silenceFrames, noSpeechFrames, maxFrames;
    private final double marginDb, minThresholdDb;
    private static final int CALIB = 8;          // 240 ms de calibration du bruit ambiant au début de l'écoute
    private double floorDb = -60;
    private int frames = 0, run = 0, quiet = 0;
    private int firstSpeechFrame = -1;
    private State state = State.WAITING;

    public Vad(int frameMs, int silenceMs, int noSpeechMs, int maxMs) {
        this(frameMs, silenceMs, noSpeechMs, maxMs, 3, 8.0, -58.0);   // micros faibles (Huawei) : parole à -45 dBFS possible
    }

    public Vad(int frameMs, int silenceMs, int noSpeechMs, int maxMs, int startFrames, double marginDb, double minThresholdDb) {
        this.frameMs = frameMs; this.startFrames = startFrames; this.marginDb = marginDb; this.minThresholdDb = minThresholdDb;
        this.silenceFrames = Math.max(1, silenceMs / frameMs); this.noSpeechFrames = Math.max(1, noSpeechMs / frameMs);
        this.maxFrames = Math.max(1, maxMs / frameMs);
    }

    /** Niveau d'une trame PCM 16 bits en dBFS. */
    public static double levelDb(short[] buf, int n) {
        if (n <= 0) return -120;
        double s = 0;
        for (int i = 0; i < n; i++) { double v = buf[i] / 32768.0; s += v * v; }
        return 20 * Math.log10(Math.sqrt(s / n) + 1e-9);
    }

    public State feed(double db) {
        if (state == State.ENDED || state == State.NO_SPEECH || state == State.MAX_LENGTH) return state;
        frames++;
        if (frames <= CALIB) {                    // calibration : plancher = niveau le plus bas observé (la parole commence rarement dans les 240 premières ms)
            floorDb = frames == 1 ? Math.max(db, -80) : Math.min(floorDb, Math.max(db, -80));
            if (frames == CALIB) floorDb = Math.min(floorDb, -42);   // un niveau « bruit » plus fort que -38 dBFS est plus probablement de la parole déjà commencée
            return state;
        }
        double threshold = Math.max(floorDb + marginDb, minThresholdDb);
        boolean speech = db > threshold;
        if (!speech) floorDb = floorDb + 0.1 * (Math.max(db, -80) - floorDb);   // le plancher suit le bruit ambiant, jamais la parole
        if (state == State.WAITING) {
            run = speech ? run + 1 : 0;
            if (run >= startFrames) { state = State.SPEAKING; firstSpeechFrame = frames - run; quiet = 0; }
            else if (frames >= noSpeechFrames) state = State.NO_SPEECH;
        } else {
            quiet = speech ? 0 : quiet + 1;
            if (quiet >= silenceFrames) state = State.ENDED;
        }
        if (state == State.SPEAKING && frames >= maxFrames) state = State.MAX_LENGTH;
        return state;
    }

    public State state() { return state; }
    public int firstSpeechFrame() { return firstSpeechFrame; }
    public int frames() { return frames; }
    public double floorDb() { return floorDb; }
    public double thresholdDb() { return Math.max(floorDb + marginDb, minThresholdDb); }
    public int frameMs() { return frameMs; }
}
