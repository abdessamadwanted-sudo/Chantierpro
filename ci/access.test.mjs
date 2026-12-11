// 1.0.382 — P0 « disparition du projet actif » : reproduction de la cause et recette du contexte d'accès (P01–P08, niveau logique).
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const A = createRequire(import.meta.url)('../www/js/access.js');
const mem = () => { const m = new Map(); return { setItem: (k, v) => m.set(k, String(v)), getItem: k => m.has(k) ? m.get(k) : null, removeItem: k => m.delete(k), get length() { return m.size; }, key: i => [...m.keys()][i] }; };
// ancien comportement de Team.projectIds() : S.projectTeams = résultat de la dernière lecture, en bloc
const ancien = (prev, fetched) => fetched;
const canProject = (pt, pid) => !!pt[pid];
const prev = { P1: { teamEnabled: false, teamUids: [], srv: true }, P2: { teamEnabled: false, teamUids: [], srv: true } };

test('reproduction : lecture vide servie par le cache → l’ancien code retire l’accès, le nouveau le conserve', () => {
  assert.equal(canProject(ancien(prev, {}), 'P1'), false, 'ancien : projet actif renvoyé à l’accueil');
  const r = A.reconcile({ prev, fetched: {}, ok: false });
  assert.equal(canProject(r.next, 'P1'), true); assert.deepEqual(r.dropped, []); assert.deepEqual(r.kept.sort(), ['P1', 'P2']);
});
test('P03 perte réseau + liste vide transitoire : aucun projet effacé', () => {
  const r = A.reconcile({ prev, fetched: {}, ok: false, removed: new Set() }); assert.equal(Object.keys(r.next).length, 2); assert.ok(r.next.P1.stale);
});
test('projet créé ici et pas encore envoyé (noteProject) : conservé même si la liste serveur authentique ne le contient pas', () => {
  const p = { ...prev, L1: { teamEnabled: false, teamUids: [], local: true } };
  assert.equal(canProject(ancien(p, { P1: prev.P1, P2: prev.P2 }), 'L1'), false, 'ancien : le projet neuf disparaît à la synchro');
  const r = A.reconcile({ prev: p, fetched: { P1: prev.P1, P2: prev.P2 }, ok: true }); assert.ok(r.next.L1 && r.next.L1.local);
});
test('P07 révocation confirmée : retiré ; liste serveur authentique sans projet déjà vu : retiré ; cache : jamais', () => {
  assert.deepEqual(A.reconcile({ prev, fetched: { P2: prev.P2 }, ok: false, removed: new Set(['P1']) }).dropped, ['P1']);   // permission-denied
  assert.deepEqual(A.reconcile({ prev, fetched: { P2: prev.P2 }, ok: true }).dropped, ['P1']);                              // retrait d'affectation
  assert.deepEqual(A.reconcile({ prev, fetched: { P2: prev.P2 }, ok: false }).dropped, [], 'cache ≠ révocation');
});
test('P05 réponse ancienne après changement d’espace : ignorée (génération de contexte)', () => {
  const k1 = A.key('app', 'u1', 'c1'), k2 = A.key('app', 'u1', 'c2'), t1 = A.begin(k1), t2 = A.begin(k2);
  assert.equal(A.valid(t1), false); assert.equal(A.valid(t2), true);
  const t3 = A.begin(k2), t4 = A.begin(k2); assert.equal(A.valid(t3), false, 'deux lectures concurrentes : seule la dernière s’applique'); assert.equal(A.valid(t4), true);
});
test('P06 changement de compte / organisation : aucune référence croisée', () => {
  const s = mem(), a = A.key('app', 'u1', 'c1'), b = A.key('app', 'u2', 'c1'), c = A.key('app', 'u1', 'c2');
  A.setActive(s, a, 'P1', 'plans'); assert.equal(A.getActive(s, a).pid, 'P1'); assert.equal(A.getActive(s, b), null); assert.equal(A.getActive(s, c), null);
});
test('P01/P02 redémarrage et reprise : référence restaurée si le projet est présent, autorisé, non supprimé', () => {
  const s = mem(), k = A.key('app', 'u1', 'c1'); A.setActive(s, k, 'P1', 'reception'); const ref = A.getActive(s, k), now = Date.now();
  assert.equal(A.canRestore(ref, { id: 'P1' }, true, now).ok, true);
  assert.equal(A.canRestore(ref, { id: 'P1' }, false, now).why, 'non-autorisé'); assert.equal(A.canRestore(ref, { id: 'P1', deleted: true }, true, now).why, 'supprimé');
  assert.equal(A.canRestore(ref, null, true, now).why, 'absent'); assert.equal(A.canRestore(ref, { id: 'P1' }, true, now + 40 * 864e5).why, 'périmé');
});
test('P07 déconnexion : plus aucune restauration automatique', () => {
  const s = mem(); A.setActive(s, A.key('app', 'u1', 'c1'), 'P1'); A.setActive(s, A.key('app', 'u1', 'c2'), 'P9'); A.setActive(s, A.key('app', 'u2', 'c1'), 'P5');
  A.clearAll(s, 'u1'); assert.equal(A.getActive(s, A.key('app', 'u1', 'c1')), null); assert.equal(A.getActive(s, A.key('app', 'u1', 'c2')), null); assert.equal(A.getActive(s, A.key('app', 'u2', 'c1')).pid, 'P5');
});
test('journal : raisons de transition sans jeton ni contenu', () => {
  A.setState('offline', 'test'); A.log('conserve-hors-ligne', { n: 2 }); const h = A.history(); assert.ok(h.length && h.every(x => !/token|password|bearer/i.test(JSON.stringify(x)))); assert.ok(A.STATES.includes(A.stateNow()));
});
