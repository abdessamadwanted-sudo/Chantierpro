// V7 phase 2 — sous-types Topo, prélèvements Labo 7J/28J (échéances J+7 / J+28), export par sous-type, collab.
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const QD = req('../www/js/qdossier.js'), QR = req('../www/js/qreport.js'), Collab = req('../www/js/collab.js');

test('Topo : trois sous-types, défaut « Fiche Topo », valeur inconnue ignorée', () => {
  const r = { topoFiles: ['a', 'b', 'c'] };
  assert.equal(QD.subLabel(r, 'topo', 'a'), 'Fiche Topo');
  QD.setMeta(r, 'a', { sub: 'coffrage' }); QD.setMeta(r, 'b', { sub: 'apres' }); QD.setMeta(r, 'c', { sub: 'pirate' });
  assert.equal(QD.subLabel(r, 'topo', 'a'), 'Implantation du coffrage');
  assert.equal(QD.subLabel(r, 'topo', 'b'), 'Contrôle après coulage');
  assert.equal(QD.subLabel(r, 'topo', 'c'), 'Fiche Topo'); assert.equal(r.docMeta.c, undefined);
  QD.setMeta(r, 'a', { sub: '' }); assert.equal(r.docMeta.a, undefined);
});

test('dates : J+7 et J+28, validation stricte, passage de mois / année bissextile', () => {
  assert.equal(QD.addDaysYmd('2026-12-10', 7), '2026-12-17');
  assert.equal(QD.addDaysYmd('2026-12-10', 28), '2027-01-07');
  assert.equal(QD.addDaysYmd('2028-02-10', 28), '2028-03-09');
  assert.equal(QD.validYmd('2026-02-30'), false); assert.equal(QD.validYmd('10/12/2026'), false); assert.equal(QD.validYmd('2026-12-10'), true);
});

test('prélèvements : lignes 7J/28J, reçu / à venir / en retard, rattachement', () => {
  const r = { laboFiles: ['f7'] };
  assert.equal(QD.addPrelev(r, { lot: 'L1', date: '2026-02-30' }).ok, false);
  const a = QD.addPrelev(r, { lot: 'L1', date: '2026-12-01', by: 'X', at: 1 }); assert.ok(a.ok);
  QD.setMeta(r, 'f7', { pid: a.id, age: '7J' });
  const rows = QD.laboRows(r, '2026-12-20');
  assert.deepEqual(rows.map(x => [x.age, x.due, x.state]), [['7J', '2026-12-08', 'recu'], ['28J', '2026-12-29', 'avenir']]);
  assert.equal(QD.laboRows(r, '2027-01-05')[1].state, 'retard');
  assert.equal(QD.subLabel(r, 'labo', 'f7'), 'Fiche Labo 7J · lot L1');
  assert.equal(QD.removePrelev(r, a.id).ok, false);        // résultat rattaché
  QD.setMeta(r, 'f7', { pid: '', age: '' });
  assert.equal(QD.removePrelev(r, a.id).ok, true);
});

test('rattachement à un prélèvement inexistant refusé ; âge hors liste refusé', () => {
  const r = { laboFiles: ['f'] }; QD.setMeta(r, 'f', { pid: 'nope', age: '14J' });
  assert.deepEqual(r.docMeta || {}, {});
});

test('export : titre de section par sous-type / âge / lot', () => {
  const it = { meta: { a: { sub: 'apres' }, l: { age: '28J', pid: 'p' } }, prelev: { p: { lot: 'B12' } } };
  assert.equal(QR.subTitle(it, 'topo', { id: 'a' }), 'Contrôle après coulage');
  assert.equal(QR.subTitle(it, 'topo', { id: 'z' }), 'Fiche Topo');
  assert.equal(QR.subTitle(it, 'labo', { id: 'l' }), 'Fiche Labo 28J · lot B12');
  assert.equal(QR.subTitle(it, 'pv', { id: 'x' }), 'PV');
});

test('collab : docMeta atomique — deux modifications concurrentes d\'un même fichier = un seul conflit', () => {
  const day = (rows, x = {}) => Object.assign({ id: 'd1', rows }, x);
  const row = (id, x) => Object.assign({ id, element: 'P1' }, x);
  const base = day([row('r1', { docMeta: { f: { age: '7J', pid: 'p' } } })]);
  const a = day([row('r1', { docMeta: { f: { age: '28J', pid: 'p' } } })], { updatedAt: 110 });
  const b = day([row('r1', { docMeta: { f: { age: '7J', pid: 'q' } } })], { updatedAt: 120 });
  const k = Collab.merge3(base, a, b);
  assert.equal(k.conflicts.length, 1); assert.deepEqual(k.conflicts[0].path, ['rows', 'r1', 'docMeta', 'f']);
  const c = day([row('r1', { docMeta: { f: { age: '7J', pid: 'p' }, g: { sub: 'apres' } } })], { updatedAt: 130 });
  const m = Collab.merge3(base, a, c);
  assert.deepEqual(m.conflicts, []); assert.equal(m.merged.rows[0].docMeta.f.age, '28J'); assert.equal(m.merged.rows[0].docMeta.g.sub, 'apres');
});
