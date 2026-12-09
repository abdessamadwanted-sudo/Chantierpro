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
    listen: async (o) => { calls.push(o); (handlers.state || []).forEach(h => h({ state: 'listening' })); (handlers.level || []).forEach(h => h({ v: 0.5, speaking: true })); (handlers.state || []).forEach(h => h({ state: 'transcribing' })); return { text, reason: 'ok', language: 'ar', audioMs: 2000, decodeMs: 900 }; },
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
  const r = await v.listen({ language: 'auto', onState: s => seen.push(s), onLevel: x => lv.push(x) });
  assert.deepEqual(seen, ['listening', 'transcribing']); assert.deepEqual(lv, [0.5]);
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
