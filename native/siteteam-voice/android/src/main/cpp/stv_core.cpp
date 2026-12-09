#include "stv_core.h"
#include <vector>
#include "whisper.h"

StvResult stv_transcribe(whisper_context *ctx, const float *pcm, int n, int threads, const std::string &language, const std::string &prompt, bool fast) {
    StvResult r;
    if (!ctx || !pcm || n <= 0) { r.rc = -101; return r; }
    const int MIN = 16000 * 11 / 10;                       // whisper exige un minimum de signal : on complète par du silence
    std::vector<float> buf; const float *data = pcm; int len = n;
    if (n < MIN) { buf.assign(pcm, pcm + n); buf.resize(MIN, 0.0f); data = buf.data(); len = MIN; r.padded = MIN - n; }

    struct whisper_full_params p = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    p.print_realtime = false; p.print_progress = false; p.print_timestamps = false; p.print_special = false;
    p.translate = false;
    const std::string lang = language.empty() ? "auto" : language;
    p.language = lang.c_str();                             // "auto" = détection automatique PUIS transcription
    p.detect_language = false;                             // true = détecter seulement et s'arrêter : aucun texte (cause du « ما سمعت والو » corrigée en 1.0.372)
    p.n_threads = threads > 0 ? threads : 2;
    p.no_context = true; p.single_segment = false; p.suppress_blank = true; p.temperature = 0.0f;
    p.no_speech_thold = 0.85f;                             // micros faibles : on ne jette pas un segment que whisper juge « peu vocal »
    // Vitesse : par défaut l'encodeur traite toujours une fenêtre de 30 s (1500 positions), même pour 4 s de parole.
    // On la réduit à la durée réelle + 30 % de marge (50 positions = 1 s). `fast` = false rétablit le comportement complet (comparaison en CI).
    if (fast) {
        const int need = (int) (len / 16000.0 * 50.0 * 1.3) + 64;
        p.audio_ctx = need < 384 ? 384 : (need > 1500 ? 1500 : need);
        p.no_timestamps = true;
    }
    p.initial_prompt = prompt.empty() ? nullptr : prompt.c_str();

    r.rc = whisper_full(ctx, p, data, len);
    if (r.rc == 0) {
        int lid = whisper_full_lang_id(ctx);
        const char *ls = lid >= 0 ? whisper_lang_str(lid) : "";
        r.lang = ls ? ls : "";
        r.segments = whisper_full_n_segments(ctx);
        for (int i = 0; i < r.segments; i++) { const char *t = whisper_full_get_segment_text(ctx, i); if (t) r.text += t; }
    }
    return r;
}
