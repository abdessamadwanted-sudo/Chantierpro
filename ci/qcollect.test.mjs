// V7 — Terminer / Réouvrir une collecte de pièces (traçabilité) + nom d'auteur lisible + PDF complet via QR.build.
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const QD = req('../www/js/qdossier.js');
const mk = (files, ctl) => ({ docs: { pv: { files } }, ctl: ctl || {}, pvIds: files.map((_, i) => 'f' + i) });

test('displayAuthor : e-mail → nom lisible, nom simple inchangé', () => {
  assert.equal(QD.displayAuthor('hicham.benali@exemple.ma'), 'Hicham Benali');
  assert.equal(QD.displayAuthor('Sara'), 'Sara');
  assert.equal(QD.displayAuthor(''), '');
  assert.equal(QD.displayAuthor(null), '');
});

test('collState par défaut ouvert ; closeColl refusé sans pièce', () => {
  const r = {};
  assert.equal(QD.collState(r, 'labo').state, 'open');
  const res = QD.closeColl(r, 'labo', { by: 'A' });
  assert.equal(res.ok, false); assert.ok(res.why);
  assert.equal(r.coll, undefined);
});

test('closeColl N/A autorisé ; double fermeture refusée ; réouverture tracée', () => {
  const r = { ctl: { labo: { state: 'na' } } };
  assert.equal(QD.closeColl(r, 'labo', { by: 'Ali', at: 1000 }).ok, true);
  assert.deepEqual(QD.collState(r, 'labo'), { state: 'closed', by: 'Ali', at: 1000 });
  assert.equal(QD.closeColl(r, 'labo', { by: 'Ali' }).ok, false);
  assert.equal(QD.reopenColl(r, 'labo', { by: 'Sara', at: 2000, note: 'oubli' }).ok, true);
  assert.equal(QD.collState(r, 'labo').state, 'open');
  assert.deepEqual(r.collHist.map(h => h.act), ['terminé', 'réouvert']);
  assert.equal(r.collHist[1].by, 'Sara'); assert.equal(r.collHist[1].note, 'oubli');
  assert.equal(QD.reopenColl(r, 'labo', {}).ok, false);
});

test('historique plafonné à 200 entrées', () => {
  const r = { ctl: { topo: { state: 'na' } } };
  for (let i = 0; i < 150; i++) { QD.closeColl(r, 'topo', { by: 'x', at: i }); QD.reopenColl(r, 'topo', { by: 'x', at: i }); }
  assert.equal(r.collHist.length, 200);
});

test('topoDone : exige toutes les étapes terminées ou N/A', () => {
  const r = { ctl: { impl: { state: 'na' }, topo: { state: 'na' } } };
  assert.equal(QD.topoDone(r), true);
  const r2 = { ctl: { impl: { state: 'na' } } };
  assert.equal(QD.topoDone(r2), false);
  QD.closeColl(r2, 'topo', {}); // refusé sans pièce
  assert.equal(QD.topoDone(r2), false);
});

// 1.0.398 — Labo / Topo / Listing : case « Terminé » sans pièce jointe (traçée), la pièce reste possible ensuite
test('closeColl sansPiece : terminé sans fichier, marqué et réouvrable', () => {
  const r = { id: 'r1' };
  assert.equal(QD.closeColl(r, 'labo', { by: 'A' }).ok, false, 'sans pièce et sans case : refusé comme avant');
  assert.equal(QD.closeColl(r, 'labo', { by: 'A', sansPiece: true }).ok, true);
  assert.ok(QD.isDone(r, 'labo')); assert.equal(r.coll.labo.sansPiece, true);
  assert.match(r.collHist.at(-1).act, /sans pièce/);
  QD.reopenColl(r, 'labo', { by: 'A', note: 'case décochée' }); assert.ok(!QD.isDone(r, 'labo'));
});
