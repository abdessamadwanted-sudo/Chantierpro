/* SiteTeam Voice (côté JavaScript) : pilote le plugin natif SiteTeamVoice (micro + VAD + whisper.cpp local + synthèse vocale).
 * Indépendant de l'interface : testable en Node avec un plugin simulé. Aucune donnée audio ne passe par JavaScript :
 * le plugin renvoie uniquement du texte, des niveaux (0..1) et des états.
 *
 * États (listener `state`) : idle · loading_model · listening · transcribing   (understanding / executing sont posés par l'interface)
 * Repli : si le plugin natif est absent, available() = false et l'interface utilise le micro du système, Web Speech, puis le clavier.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SiteTeamVoiceJS = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  // Vocabulaire BTP fourni à whisper comme amorce (initial_prompt) : améliore les termes techniques et les mélanges darija/français.
  const BTP_PROMPT = 'SiteTeam. Réception, plancher R+6, axe D3 D10, ferraillage, coffrage, béton, dalle, poteau, voile, semelle, PV, réserves, plans, planning, suivi technique, laboratoire, HSE, ouvrage, niveau, zone, lot.';

  // Corrections contextuelles : graphies arabes/phonétiques fréquentes de termes BTP français → forme latine reconnue par le moteur.
  const FIXES = [
    [/ريسبسيون|ريسيبسيون|رسبسيون|récéption|receptions?/gi, 'reception'],
    [/بلانشي|بلونشي|بلانشيه|plancher/gi, 'plancher'],
    [/فيراياج|فيرايج|فراياج|ferrayage/gi, 'ferraillage'],
    [/كوفراج|كوفرادج|coffrage/gi, 'coffrage'],
    [/بيتون|باطون|béton|beton/gi, 'béton'],
    [/بلان(?!يف)|بلانات/gi, 'plans'],
    [/ريزيرف|ريزيرفات/gi, 'réserves'],
    [/(^|\s)دي\s*(\d+)/g, '$1D$2'], [/(^|\s)أكس(?=\s|$)/g, '$1axe'],
  ];
  function correct(text) {
    let t = String(text || '').replace(/\s+/g, ' ').trim();
    for (const [re, to] of FIXES) t = t.replace(re, to);
    return t;
  }

  const MODEL_DEFAULT = 'base';

  function create(env) {
    const E = env || {};
    const cap = () => E.Capacitor || root.Capacitor;
    const plugin = () => { const C = cap(); return C && C.Plugins && C.Plugins.SiteTeamVoice; };
    const available = () => { const C = cap(); try { return !!(C && typeof C.isPluginAvailable === 'function' && C.isPluginAvailable('SiteTeamVoice') === true && plugin()); } catch (e) { return false; } };
    const subs = [];
    const on = async (name, cb) => { const P = plugin(); if (!P || !P.addListener) return () => { }; const h = await P.addListener(name, cb); subs.push(h); return () => { try { h.remove(); } catch (e) { } }; };

    const api = {
      available,
      correct, BTP_PROMPT, MODEL_DEFAULT,
      status: () => plugin().status(),
      async ensureMic() { const s = await plugin().status(); if (s.micPermission) return true; const r = await plugin().requestMic(); return !!(r && r.granted); },
      /** Modèle prêt ? {ready, model|null, missing:true|false, nativeError} */
      async modelState() {
        const s = await plugin().status();
        if (!s.whisperLib) return { ready: false, reason: 'no_native_lib', error: s.whisperError || '' };
        const m = (s.models || []).filter(x => x.installed);
        const pick = m.find(x => x.loaded) || m.find(x => x.id === MODEL_DEFAULT) || m[0];
        return pick ? { ready: true, model: pick.id } : { ready: false, reason: 'model_missing' };
      },
      async download(id, onProgress) {
        const off = await on('modelProgress', e => { if (onProgress && e && e.id === id) onProgress(e.done, e.total); });
        try { return await plugin().downloadModel({ id }); } finally { off(); }
      },
      cancelDownload: () => plugin().cancelDownload(),
      deleteModel: id => plugin().deleteModel({ id }),
      /** Une écoute complète : micro → VAD → transcription. onState(état) et onLevel(0..1) pour l'animation. */
      async listen({ language = 'auto', onState, onLevel, maxMs, silenceMs, model } = {}) {
        const offs = [];
        if (onState) offs.push(await on('state', e => onState(e.state)));
        if (onLevel) offs.push(await on('level', e => onLevel(e.v, !!e.speaking)));
        try {
          const r = await plugin().listen({ language, prompt: BTP_PROMPT, maxMs, silenceMs, model });
          const text = correct(r.text);
          return { text, raw: r.text || '', reason: r.reason, language: r.language || '', audioMs: r.audioMs || 0, decodeMs: r.decodeMs || 0, maxDb: r.maxDb, noiseFloorDb: r.noiseFloorDb, source: r.source };
        } finally { offs.forEach(f => f()); }
      },
      stop: () => plugin().stop(),
      async micTest(onLevel) {
        const off = await on('level', e => onLevel && onLevel(e.v, !!e.speaking));
        try { return await plugin().listen({ captureOnly: true, maxMs: 4000, noSpeechMs: 4000, silenceMs: 600 }); } finally { off(); }
      },
      async speak(text, lang) { return plugin().speak({ text: String(text || '').split('\n')[0].slice(0, 400), lang: lang || 'fr' }); },
      stopSpeak: () => plugin().stopSpeak(),
      onTts: cb => on('ttsState', e => cb(e.state)),
      /** Lignes lisibles pour l'écran de diagnostic. */
      async diagnostics() {
        const s = await plugin().status();
        const yn = v => (v ? 'oui' : 'non');
        return [
          `Téléphone : ${s.manufacturer} ${s.model} · Android ${s.release} (API ${s.sdk}) · ${s.abi} · ${s.cores} cœurs`,
          `Services Google : ${yn(s.gms)} · Services Huawei : ${yn(s.hms)}`,
          `Permission micro : ${yn(s.micPermission)}`,
          `Reconnaissance du système : ${yn(s.systemRecognizer)}${(s.recognitionServices || []).length ? ' (' + s.recognitionServices.join(', ') + ')' : ''}`,
          `Moteur local whisper.cpp : ${s.whisperLib ? 'chargé' : 'indisponible' + (s.whisperError ? ' — ' + s.whisperError : '')}`,
          ...(s.models || []).map(m => `Modèle ${m.id} (${m.sizeMB} Mo) : ${m.installed ? 'installé' : 'absent'}${m.loaded ? ' · en mémoire' : ''}`),
          `Synthèse vocale : ${s.ttsReady ? 'prête' : (s.ttsError ? 'erreur ' + s.ttsError : 'non initialisée')}`,
        ];
      },
      destroy() { subs.forEach(h => { try { h.remove(); } catch (e) { } }); subs.length = 0; },
    };
    return api;
  }

  return { create, correct, BTP_PROMPT, FIXES, MODEL_DEFAULT };
});
