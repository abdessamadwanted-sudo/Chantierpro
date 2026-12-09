// Test hôte de bout en bout : charge un vrai modèle whisper et transcrit un VRAI enregistrement de parole (samples/jfk.wav de whisper.cpp)
// avec exactement les paramètres de production (stv_core.cpp), en langue « auto » puis « en ». Échoue si le texte est vide
// (c'est ce qui aurait détecté le mode detect_language qui ne renvoyait jamais de texte).
#include <cstdio>
#include <cstring>
#include <fstream>
#include <iterator>
#include <string>
#include <vector>
#include <algorithm>
#include <chrono>
#include "whisper.h"
#include "stv_core.h"

static bool readWav(const char *path, std::vector<float> &out) {
    std::ifstream f(path, std::ios::binary); if (!f) return false;
    std::vector<unsigned char> b((std::istreambuf_iterator<char>(f)), std::istreambuf_iterator<char>());
    if (b.size() < 44 || memcmp(b.data(), "RIFF", 4) || memcmp(b.data() + 8, "WAVE", 4)) return false;
    size_t pos = 12;
    while (pos + 8 <= b.size()) {
        unsigned sz = b[pos + 4] | (b[pos + 5] << 8) | (b[pos + 6] << 16) | ((unsigned) b[pos + 7] << 24);
        if (!memcmp(b.data() + pos, "data", 4)) {
            size_t n = std::min<size_t>(sz, b.size() - pos - 8) / 2;
            out.resize(n);
            for (size_t i = 0; i < n; i++) { short s = (short) (b[pos + 8 + 2 * i] | (b[pos + 9 + 2 * i] << 8)); out[i] = s / 32768.0f; }
            return true;
        }
        pos += 8 + sz + (sz & 1);
    }
    return false;
}
static std::string lower(std::string s) { std::transform(s.begin(), s.end(), s.begin(), [](unsigned char c) { return (char) tolower(c); }); return s; }

int main(int argc, char **argv) {
    if (argc < 3) { fprintf(stderr, "usage: stv_host_test modèle.bin parole.wav\n"); return 2; }
    std::vector<float> pcm; if (!readWav(argv[2], pcm)) { fprintf(stderr, "WAV illisible\n"); return 2; }
    struct whisper_context_params cp = whisper_context_default_params(); cp.use_gpu = false;
    struct whisper_context *ctx = whisper_init_from_file_with_params(argv[1], cp);
    if (!ctx) { fprintf(stderr, "ÉCHEC : modèle non chargé\n"); return 1; }
    int bad = 0;
    for (const char *lang : {"auto", "en"}) {
        StvResult r = stv_transcribe(ctx, pcm.data(), (int) pcm.size(), 4, lang, "SiteTeam. Réception, plancher R+6.");
        std::string t = lower(r.text);
        bool ok = r.rc == 0 && r.segments > 0 && t.find("country") != std::string::npos;
        printf("[%s] rc=%d langue=%s segments=%d texte=«%s» → %s\n", lang, r.rc, r.lang.c_str(), r.segments, r.text.c_str(), ok ? "OK" : "ÉCHEC");
        if (!ok) bad++;
    }
    // Vitesse (mesure relative sur la machine de CI, pas sur un téléphone) : mode rapide (audio_ctx réduit) contre fenêtre complète. Le texte doit rester correct.
    {
        auto run = [&](bool fast, StvResult &out) { auto t0 = std::chrono::steady_clock::now(); out = stv_transcribe(ctx, pcm.data(), (int) pcm.size(), 4, "en", "", fast); return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count(); };
        StvResult a, b; double full = run(false, a), fast = run(true, b);
        bool ok = b.rc == 0 && lower(b.text).find("country") != std::string::npos;
        printf("[vitesse] fenêtre complète %.0f ms · mode rapide %.0f ms (x%.2f) · texte rapide «%s» → %s\n", full, fast, full / (fast > 0 ? fast : 1), b.text.c_str(), ok ? "OK" : "ÉCHEC");
        if (!ok) bad++;
    }
    // entrée très courte (0,3 s) : doit être complétée par du silence et ne pas échouer
    std::vector<float> shortPcm(pcm.begin(), pcm.begin() + 4800);
    StvResult s = stv_transcribe(ctx, shortPcm.data(), (int) shortPcm.size(), 4, "auto", "");
    printf("[court] rc=%d silence ajouté=%d → %s\n", s.rc, s.padded, s.rc == 0 && s.padded > 0 ? "OK" : "ÉCHEC");
    if (!(s.rc == 0 && s.padded > 0)) bad++;
    // silence : pas de plantage, pas d'erreur
    std::vector<float> zeros(32000, 0.0f);
    StvResult z = stv_transcribe(ctx, zeros.data(), (int) zeros.size(), 4, "auto", "");
    printf("[silence] rc=%d → %s\n", z.rc, z.rc == 0 ? "OK" : "ÉCHEC");
    if (z.rc != 0) bad++;
    whisper_free(ctx);
    return bad ? 1 : 0;
}
