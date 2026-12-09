package com.siteteam.voice;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * Modèles whisper.cpp (ggml, licence MIT) : téléchargement HTTPS, vérification SHA-1 publiée par whisper.cpp
 * (models/README.md, v1.7.2), écriture atomique (.part puis renommage). Aucun modèle n'est embarqué dans l'APK.
 */
public final class ModelManager {
    public static final class Model {
        public final String id, sha1; public final long sizeBytes; public final String label;
        Model(String id, String sha1, long mib, String label) { this.id = id; this.sha1 = sha1; this.sizeBytes = mib * 1024 * 1024; this.label = label; }
    }
    public static final Model[] MODELS = {
        new Model("tiny", "bd577a113a864445d4c299885e0cb97d4ba92b5f", 75, "Rapide, précision limitée"),
        new Model("base", "465707469ff3a37a2b9b8d8f89f2f99de7299dac", 142, "Équilibré"),
        new Model("small", "55356645c2b361a969dfd0ef2c5a50d530afd8d5", 466, "Plus précis, plus lent"),
    };
    private static final String BASE_URL = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-%s.bin";

    public interface Progress { void onProgress(long done, long total); }

    private final File dir;
    private volatile boolean cancel = false;

    public ModelManager(File filesDir) { dir = new File(filesDir, "voice"); dir.mkdirs(); }

    public static Model find(String id) { for (Model m : MODELS) if (m.id.equals(id)) return m; return null; }
    public File file(String id) { return new File(dir, "ggml-" + id + ".bin"); }
    public boolean installed(String id) { Model m = find(id); File f = file(id); return m != null && f.isFile() && f.length() > m.sizeBytes * 0.9; }
    public void cancel() { cancel = true; }

    /** Contrôle rapide avant chargement : taille attendue et nombre magique ggml (« lmgg »). Renvoie null si le fichier est sain, sinon la raison lisible. */
    public String inspect(String id) {
        Model m = find(id); File f = file(id);
        if (m == null) return "modèle inconnu";
        if (!f.isFile()) return "fichier absent";
        if (f.length() < m.sizeBytes * 0.9) return "fichier tronqué (" + (f.length() / 1024 / 1024) + " Mo sur ~" + (m.sizeBytes / 1024 / 1024) + " Mo)";
        try (InputStream in = new FileInputStream(f)) {
            byte[] h = new byte[4]; if (in.read(h) != 4) return "en-tête illisible";
            // ggml : 0x67676d6c stocké en petit-boutiste = 6c 6d 67 67
            if (!(h[0] == 0x6c && h[1] == 0x6d && h[2] == 0x67 && h[3] == 0x67)) return "en-tête ggml invalide (fichier corrompu)";
        } catch (Exception e) { return "lecture impossible : " + e.getMessage(); }
        return null;
    }

    public boolean delete(String id) { File f = file(id); return !f.exists() || f.delete(); }

    public static String sha1(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-1");
        try (InputStream in = new FileInputStream(f)) { byte[] b = new byte[1 << 16]; int n; while ((n = in.read(b)) > 0) md.update(b, 0, n); }
        StringBuilder sb = new StringBuilder(); for (byte x : md.digest()) sb.append(String.format("%02x", x)); return sb.toString();
    }

    /** Télécharge et vérifie. Lève une exception explicite en cas d'échec ; le fichier final n'existe que s'il est vérifié. */
    public File download(String id, Progress cb) throws Exception {
        Model m = find(id); if (m == null) throw new IllegalArgumentException("modèle inconnu");
        cancel = false;
        File part = new File(dir, "ggml-" + id + ".bin.part"), out = file(id);
        String url = String.format(BASE_URL, id);
        HttpURLConnection c = null;
        for (int hop = 0; hop < 5; hop++) {            // redirections (hôte du CDN)
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setInstanceFollowRedirects(false); c.setConnectTimeout(20000); c.setReadTimeout(30000);
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) { String loc = c.getHeaderField("Location"); c.disconnect(); if (loc == null) throw new Exception("redirection invalide"); url = new URL(new URL(url), loc).toString(); if (!url.startsWith("https://")) throw new Exception("redirection non sécurisée"); continue; }
            if (code != 200) { c.disconnect(); throw new Exception("HTTP " + code); }
            break;
        }
        long total = c.getContentLengthLong(); if (total <= 0) total = m.sizeBytes;
        long done = 0, last = 0;
        try (InputStream in = c.getInputStream(); FileOutputStream os = new FileOutputStream(part)) {
            byte[] b = new byte[1 << 16]; int n;
            while ((n = in.read(b)) > 0) {
                if (cancel) { os.close(); part.delete(); throw new Exception("annulé"); }
                os.write(b, 0, n); done += n;
                long now = System.currentTimeMillis();
                if (cb != null && now - last > 300) { cb.onProgress(done, total); last = now; }
            }
        } finally { c.disconnect(); }
        if (cb != null) cb.onProgress(done, total);
        String got = sha1(part);
        if (!got.equalsIgnoreCase(m.sha1)) { part.delete(); throw new Exception("empreinte SHA-1 invalide (" + got + ")"); }
        if (out.exists()) out.delete();
        if (!part.renameTo(out)) throw new Exception("renommage impossible");
        return out;
    }
}
