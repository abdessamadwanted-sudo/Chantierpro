import com.siteteam.voice.Vad;

/** Test du VAD sans Android : java -cp out VadTest */
public class VadTest {
    static int fails = 0;
    static void check(boolean ok, String m) { System.out.println((ok ? "OK   " : "FAIL ") + m); if (!ok) fails++; }
    static Vad.State run(Vad v, double[] dbs) { Vad.State s = Vad.State.WAITING; for (double d : dbs) s = v.feed(d); return s; }
    static double[] seq(double... parts) { // paires (db, nbTrames)
        int n = 0; for (int i = 1; i < parts.length; i += 2) n += (int) parts[i];
        double[] o = new double[n]; int k = 0;
        for (int i = 0; i < parts.length; i += 2) for (int j = 0; j < (int) parts[i + 1]; j++) o[k++] = parts[i];
        return o;
    }
    public static void main(String[] a) {
        // silence puis parole 1 s puis silence : fin détectée, début repéré
        Vad v = new Vad(30, 900, 6000, 15000);
        Vad.State s = run(v, seq(-70, 20, -25, 33, -70, 40));
        check(s == Vad.State.ENDED, "parole puis silence → ENDED (" + s + ")");
        check(v.firstSpeechFrame() >= 18 && v.firstSpeechFrame() <= 22, "début de parole repéré (" + v.firstSpeechFrame() + ")");
        // silence seul : NO_SPEECH
        s = run(new Vad(30, 900, 6000, 15000), seq(-70, 300));
        check(s == Vad.State.NO_SPEECH, "silence seul → NO_SPEECH (" + s + ")");
        // bruit de chantier constant fort (-35 dB) sans parole : ne déclenche pas
        s = run(new Vad(30, 900, 6000, 15000), seq(-35, 300));
        check(s != Vad.State.SPEAKING && s != Vad.State.ENDED, "bruit constant ≠ parole (" + s + ")");
        // parole 15 dB au-dessus d'un bruit de fond à -45 dB : détectée
        Vad v2 = new Vad(30, 900, 6000, 15000);
        s = run(v2, seq(-45, 40, -25, 30, -45, 40));
        check(s == Vad.State.ENDED, "parole sur bruit de fond → ENDED (" + s + ")");
        // un claquement bref (1 trame) n'est pas de la parole
        Vad v3 = new Vad(30, 900, 6000, 15000);
        s = run(v3, seq(-70, 10, -10, 1, -70, 40));
        check(v3.firstSpeechFrame() < 0, "claquement isolé ignoré");
        // limite dure
        s = run(new Vad(30, 900, 6000, 1000), seq(-25, 100));
        check(s == Vad.State.MAX_LENGTH, "parole continue → MAX_LENGTH (" + s + ")");
        // micro faible (Huawei) : bruit -75 dBFS, parole -48 dBFS → doit être détectée
        Vad vw = new Vad(30, 900, 6000, 15000);
        s = run(vw, seq(-75, 20, -48, 33, -75, 40));
        check(s == Vad.State.ENDED, "micro faible (parole à -48 dBFS) détectée (" + s + ")");
        // bruit de fond -75 avec petites variations (±6 dB) : pas de faux départ
        Vad vq = new Vad(30, 900, 6000, 15000); Vad.State sq = Vad.State.WAITING;
        for (int i = 0; i < 100; i++) sq = vq.feed(-75 + (i % 2 == 0 ? 6 : -6));
        check(sq != Vad.State.SPEAKING && sq != Vad.State.ENDED, "variations de bruit silencieux ≠ parole (" + sq + ")");
        // niveau dBFS
        short[] full = new short[100]; java.util.Arrays.fill(full, (short) 32767);
        check(Math.abs(Vad.levelDb(full, 100)) < 0.1, "niveau pleine échelle ≈ 0 dBFS");
        if (fails > 0) { System.out.println(fails + " échec(s)"); System.exit(1); }
        System.out.println("VAD OK");
    }
}
