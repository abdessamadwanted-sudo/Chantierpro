// Cœur de transcription (sans JNI) : partagé par le pont Android et par le test hôte qui transcrit un vrai enregistrement de parole.
#pragma once
#include <string>

struct whisper_context;

struct StvResult {
    int rc = -100;          // 0 = succès ; sinon code d'échec de whisper_full (ou -101 : entrée invalide)
    std::string lang;       // langue détectée / utilisée
    std::string text;
    int segments = 0;
    int padded = 0;         // échantillons de silence ajoutés (entrée plus courte que 1,1 s)
};

// language : "auto" (détection puis transcription), "fr", "ar", "en"… Jamais detect_language : ce mode s'arrête après la détection, sans texte.
StvResult stv_transcribe(whisper_context *ctx, const float *pcm, int n, int threads, const std::string &language, const std::string &prompt, bool fast = true);
