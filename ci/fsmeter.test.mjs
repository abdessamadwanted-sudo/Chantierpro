// 1.0.379 : compteur d'usage Firestore (mesure passive) + backoff quota avec jitter
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import fs from 'node:fs';
const req = createRequire(import.meta.url);
const mkRoot = () => { const store = {}; return { localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }, _s: store }; };
const fakeFs = () => {
  class Doc { constructor(p) { this.path = p; } async get() { return { exists: true }; } async set() {} async update() { throw Object.assign(new Error('Quota exceeded.'), { code: 'resource-exhausted' }); } async delete() {} onSnapshot(cb) { cb({ docChanges: () => [1, 2, 3] }); return () => {}; } }
  class Query { constructor(p) { this.path = p; } async get() { return { size: 4 }; } onSnapshot(cb) { cb({ docChanges: () => [1] }); return () => {}; } }
  class Batch { set() { return this; } update() { return this; } delete() { return this; } async commit() {} }
  return { DocumentReference: Doc, Query, WriteBatch: Batch };
};
test('compte lectures, écritures, suppressions, lots, écouteurs ; ne change aucun résultat', async () => {
  delete req.cache[req.resolve('../www/js/fsmeter.js')]; const root = mkRoot(); globalThis.self = root;
  const M = req('../www/js/fsmeter.js'); M.reset(); const F = fakeFs(); assert.ok(M.install(F));
  const d = new F.DocumentReference('companies/c1/members/u1'), q = new F.Query('companies/c1/projects');
  assert.deepEqual(await d.get(), { exists: true }); assert.equal((await q.get()).size, 4);
  await d.set({}); await d.delete();
  const b = new F.WriteBatch(); b.set(d); b.update(d); b.delete(d); await b.commit();
  const un = d.onSnapshot(() => {}); assert.equal(typeof un, 'function'); q.onSnapshot(() => {});
  await assert.rejects(() => d.update({}), /Quota/);
  await new Promise(r => setTimeout(r, 20));
  const s = M.snapshot(); assert.equal(s.reads, 1 + 4 + 3 + 1); assert.equal(s.writes, 1 + 2); assert.equal(s.deletes, 1 + 1); assert.equal(s.activeListeners, 2); assert.equal(s.quota, 1);
  assert.ok(s.top.some(([c]) => c === 'companies' || c === 'members' || c === 'projects') || s.top.length > 0);
  assert.match(M.line(), /9 lectures/); un(); assert.equal(M.snapshot().activeListeners, 1);
  M.install(F); await d.get(); await new Promise(r => setTimeout(r, 20)); assert.equal(M.snapshot().reads, s.reads + 1, 'double installation sans double comptage');
});
test('backoff quota : croissant, jitter ±15 %, borné à 3 paliers', () => {
  const src = fs.readFileSync(new URL('../www/js/sync.js', import.meta.url), 'utf8');
  assert.match(src, /0\.85 \+ 0\.3 \* Math\.random\(\)/); assert.match(src, /Math\.min\(3, /); assert.match(src, /15 \* 60000 \* 2 \*\* \(count - 1\)/);
  assert.match(src, /quotaBlocked\(force/); assert.match(src, /Pause quota jusqu/);
});
