// Tests du pilote JavaScript de SiteTeam Voice (plugin natif simulé) : détection, modèle, écoute, corrections BTP, diagnostic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const V = createRequire(import.meta.url)('../www/js/ai-voice.js');

function fake({ lib = true, models = [], text = 'حل ليا ريسبسيون', mic = true } = {}) {
  const handlers = {}; const calls = [];
  const P = {
    status: async () => ({ sdk: 29, release: '10', manufacturer: 'HUAWEI', model: 'VOG-L29', abi: 'arm64-v8a', cores: 8, micPermission: mic, gms: false, hms: true, systemRecognizer: false, recognitionServices: [], whisperLib: lib, whisperError: lib ? undefined : 'UnsatisfiedLinkError', models, ttsReady: true }),
    requestMic: async () => ({ granted: true }),
    addListener: async (n, cb) => { (handlers[n] ||= []).push(cb); return { remove: () => { handlers[n] = handlers[n].filter(x => x !== cb); } }; },
    listen: async (o) => { calls.push(o); (handlers.state || []).forEach(h => h({ state: 'listening' })); (handlers.level || []).forEach(h => h({ v: 0.5, speaking: true })); (handlers.state || []).forEach(h => h({ state: 'transcribing', audioMs: 2000 })); return { text, reason: 'ok', language: 'ar', audioMs: 2000, decodeMs: 900 }; },
    downloadModel: async ({ id }) => { (handlers.modelProgress || []).forEach(h => h({ id, done: 5, total: 10 })); return { installed: true }; },
    stop: async () => { }, speak: async () => ({ spoken: true }),
  };
  return { Capacitor: { isPluginAvailable: n => n === 'SiteTeamVoice', Plugins: { SiteTeamVoice: P } }, calls, handlers };
}

test('available : faux proxy Capacitor ≠ plugin installé', () => {
  assert.equal(V.create({ Capacitor: { isPluginAvailable: () => false, Plugins: { SiteTeamVoice: new Proxy({}, { get: () => () => { } }) } } }).available(), false);
  assert.equal(V.create(fake()).available(), true);
});
test('modelState : modèle absent / lib absente / prêt', async () => {
  assert.equal((await V.create(fake({ models: [{ id: 'base', installed: false }] })).modelState()).reason, 'model_missing');
  assert.equal((await V.create(fake({ lib: false })).modelState()).reason, 'no_native_lib');
  const r = await V.create(fake({ models: [{ id: 'tiny', installed: true }, { id: 'base', installed: true }] })).modelState();
  assert.deepEqual([r.ready, r.model], [true, 'base']);
});
test('listen : états, niveaux, correction BTP, amorce du vocabulaire', async () => {
  const env = fake({ text: 'فتح ريسبسيون بلانشي R+6' }), v = V.create(env), seen = [], lv = [];
  const r = await v.listen({ language: 'auto', onState: (s, e) => { seen.push(s); if (s === 'transcribing') seen.push(e && e.audioMs); }, onLevel: x => lv.push(x) });
  assert.deepEqual(seen, ['listening', 'transcribing', 2000]); assert.deepEqual(lv, [0.5]);
  assert.match(r.text, /reception plancher R\+6/);
  assert.match(env.calls[0].prompt, /plancher R\+6/); assert.equal(env.calls[0].language, 'auto');
  assert.equal(env.handlers.state.length, 0, 'écouteurs retirés après l\'écoute');
});
test('download : progression transmise', async () => {
  const v = V.create(fake()), p = []; await v.download('base', (d, t) => p.push([d, t])); assert.deepEqual(p, [[5, 10]]);
});
test('diagnostics : lignes lisibles pour le Huawei sans Google', async () => {
  const l = (await V.create(fake({ models: [{ id: 'base', sizeMB: 142, installed: true, loaded: false }] })).diagnostics()).join('\n');
  assert.match(l, /HUAWEI VOG-L29/); assert.match(l, /Services Google : non · Services Huawei : oui/); assert.match(l, /Modèle base \(142 Mo\) : installé/);
});
test('corrections : graphies arabes des termes BTP', () => {
  assert.equal(V.correct('ريسبسيون ف بلانشي أكس دي 3'), 'reception ف plancher axe D3');
});

test('explain : chaque panne a un type précis et des mesures (jamais un message générique)', () => {
  const base = { bytes: 76800, capturedMs: 2400, rmsDb: -33, peakDb: -9, noiseFloorDb: -52, format: 'PCM_16BIT mono 16000 Hz', source: 'MIC', model: 'base', decodeMs: 900, segments: 0 };
  const empty = V.explain({ ...base, text: '', reason: 'ok', maxDb: -20, attempts: ['auto:0 car.', 'ar:0 car.'] });
  assert.equal(empty.kind, 'empty_text'); assert.match(empty.lines.join('\n'), /76800 octets/); assert.match(empty.lines.join('\n'), /RMS -33 dB/); assert.match(empty.lines.join('\n'), /essais : auto:0 car\., ar:0 car\./);
  assert.equal(V.explain({ ...base, text: '', reason: 'no_speech', maxDb: -120 }).kind, 'mic_silent');
  assert.equal(V.explain({ text: '', reason: 'no_speech', maxDb: -50 }).kind, 'no_speech');
  assert.equal(V.explain({ ...base, text: '', reason: 'ok', maxDb: -20, whisperRc: -6, whisperError: 'whisper_full a échoué (code -6)' }).kind, 'engine_error');
  assert.equal(V.explain({ text: '', reason: 'mic_unavailable' }).kind, 'mic_error');
  assert.equal(V.explain({ text: '', reason: 'permission' }).kind, 'mic_permission');
  assert.equal(V.explain({ text: 'ouvre les plans', reason: 'ok', maxDb: -20 }).kind, 'ok');
});
test('listen : Push-to-Talk transmis au plugin et mesures conservées', async () => {
  const env = fake({ models: [{ id: 'base', installed: true }] }), v = V.create(env);
  const r = await v.listen({ language: 'auto', pushToTalk: true });
  assert.equal(env.calls[0].pushToTalk, true); assert.ok('reason' in r);
});
test('whisperTest : appelle la vérification native du moteur', async () => {
  const env = fake(); env.Capacitor.Plugins.SiteTeamVoice.whisperTest = async ({ model }) => ({ ok: true, model: model || 'base', rc: 0 });
  assert.deepEqual(await V.create(env).whisperTest(), { ok: true, model: 'base', rc: 0 });
});
