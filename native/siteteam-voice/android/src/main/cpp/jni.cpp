// Pont JNI minimal vers whisper.cpp : charger un modèle, transcrire un tampon PCM float 16 kHz, libérer.
#include <jni.h>
#include <string>
#include <thread>
#include "whisper.h"
#ifdef __ANDROID__
#include <android/log.h>
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, "SiteTeamVoice", __VA_ARGS__)
#else
#define LOGI(...) ((void)0)
#endif

extern "C" {

JNIEXPORT jlong JNICALL Java_com_siteteam_voice_WhisperEngine_nInit(JNIEnv *env, jclass, jstring path) {
    const char *p = env->GetStringUTFChars(path, nullptr);
    struct whisper_context_params cp = whisper_context_default_params();
    cp.use_gpu = false;
    struct whisper_context *ctx = whisper_init_from_file_with_params(p, cp);
    env->ReleaseStringUTFChars(path, p);
    return (jlong) ctx;
}

JNIEXPORT void JNICALL Java_com_siteteam_voice_WhisperEngine_nFree(JNIEnv *, jclass, jlong h) {
    if (h) whisper_free((struct whisper_context *) h);
}

// Retourne "<code langue>\n<texte>" ou "" en cas d'échec.
JNIEXPORT jstring JNICALL Java_com_siteteam_voice_WhisperEngine_nTranscribe(JNIEnv *env, jclass, jlong h, jfloatArray pcm,
                                                                          jint threads, jstring lang, jstring prompt) {
    struct whisper_context *ctx = (struct whisper_context *) h;
    if (!ctx) return env->NewStringUTF("");
    jsize n = env->GetArrayLength(pcm);
    jfloat *data = env->GetFloatArrayElements(pcm, nullptr);
    const char *l = env->GetStringUTFChars(lang, nullptr);
    const char *pr = env->GetStringUTFChars(prompt, nullptr);
    std::string language(l), initial(pr);

    struct whisper_full_params p = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    p.print_realtime = false; p.print_progress = false; p.print_timestamps = false; p.print_special = false;
    p.translate = false;
    p.language = language.c_str();            // "auto" = détection
    p.detect_language = (language == "auto");
    p.n_threads = threads > 0 ? threads : 2;
    p.no_context = true; p.single_segment = false; p.suppress_blank = true; p.temperature = 0.0f;
    if (!initial.empty()) p.initial_prompt = initial.c_str();

    std::string out;
    int rc = whisper_full(ctx, p, data, n);
    if (rc == 0) {
        int lid = whisper_full_lang_id(ctx);
        const char *ls = lid >= 0 ? whisper_lang_str(lid) : "";
        out = std::string(ls ? ls : "") + "\n";
        int segs = whisper_full_n_segments(ctx);
        for (int i = 0; i < segs; i++) { const char *t = whisper_full_get_segment_text(ctx, i); if (t) out += t; }
    } else { LOGI("whisper_full a échoué : %d", rc); }

    env->ReleaseFloatArrayElements(pcm, data, JNI_ABORT);
    env->ReleaseStringUTFChars(lang, l);
    env->ReleaseStringUTFChars(prompt, pr);
    return env->NewStringUTF(out.c_str());
}

}
