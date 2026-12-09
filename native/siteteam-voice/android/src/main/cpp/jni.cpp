// Pont JNI minimal vers whisper.cpp : charger un modèle, transcrire un tampon PCM float 16 kHz, libérer. La logique est dans stv_core.cpp.
#include <jni.h>
#include <string>
#include "whisper.h"
#include "stv_core.h"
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

JNIEXPORT jstring JNICALL Java_com_siteteam_voice_WhisperEngine_nSystemInfo(JNIEnv *env, jclass) {
    const char *s = whisper_print_system_info();
    return env->NewStringUTF(s ? s : "");
}

// Retourne "<rc>\n<langue>\n<segments>\n<silence ajouté>\n<texte>" ; rc ≠ 0 = échec de whisper_full (détail exposé à l'interface).
JNIEXPORT jstring JNICALL Java_com_siteteam_voice_WhisperEngine_nTranscribe(JNIEnv *env, jclass, jlong h, jfloatArray pcm,
                                                                          jint threads, jstring lang, jstring prompt) {
    struct whisper_context *ctx = (struct whisper_context *) h;
    if (!ctx) return env->NewStringUTF("-102\n\n0\n0\n");
    jsize n = env->GetArrayLength(pcm);
    jfloat *data = env->GetFloatArrayElements(pcm, nullptr);
    const char *l = env->GetStringUTFChars(lang, nullptr);
    const char *pr = env->GetStringUTFChars(prompt, nullptr);
    StvResult r = stv_transcribe(ctx, data, (int) n, (int) threads, std::string(l), std::string(pr));
    env->ReleaseFloatArrayElements(pcm, data, JNI_ABORT);
    env->ReleaseStringUTFChars(lang, l);
    env->ReleaseStringUTFChars(prompt, pr);
    if (r.rc != 0) LOGI("whisper_full a échoué : %d", r.rc);
    std::string out = std::to_string(r.rc) + "\n" + r.lang + "\n" + std::to_string(r.segments) + "\n" + std::to_string(r.padded) + "\n" + r.text;
    return env->NewStringUTF(out.c_str());
}

}
