// V7 One Release — Quality Matrix 360° et import Excel/CSV : recette du moteur pur (aucune donnée fictive en production).
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const QM = req('../www/js/qmatrix.js'), QI = req('../www/js/qimport.js'), QXlsx = req('../www/js/qxlsx.js'), fflate = req('../www/vendor/fflate.min.js');

// 10 contrôles réalisés le même jour : PV reçus pour 7, livrés (transmis) pour 4
const tenDay = () => ({ id: 'd1', type: 'Ferraillage', date: '2026-12-10', rows: Array.from({ length: 10 }, (_, i) => {
  const r = { id: 'r' + i, element: 'Ouvrage ' + i, zone: String(11 + (i % 2)), niv: 'R+6', status: i % 3 ? 'ok' : 'reserve', pvFiles: i < 7 ? ['f' + i] : [] };
  if (i < 4) QM.addTransmission(r, 'pv', r.pvFiles, { to: 'BET', ref: 'B-01', by: 'A', at: Date.UTC(2026, 11, 11) });
  return r; }) });
const pvOnly = l => l.filter(o => o.cat === 'PV');

test('Matrix : 10 attendues, 7 reçues, 4 livrées → 70 %, 40 %, 30 % non reçues, 30 % reçues non livrées', () => {
  const o = QM.obligations([tenDay()]), per = QM.period('jour', '2026-12-10'), sc = QM.scope(o, per, { today: '2026-12-12' }), c = QM.calc(pvOnly(sc.list));
  assert.deepEqual([c.n, c.r, c.l, c.missing, c.notDelivered], [10, 7, 4, 3, 3]);
  assert.equal(c.rRate, 0.7); assert.equal(c.lRate, 0.4); assert.equal(c.missRate, 0.3); assert.equal(c.ndRate, 0.3);
  assert.equal(QM.pct(c.rRate), '70 %');
});
test('Matrix : dénominateur nul → N/A (tiret) ; N/A exclu ; doublons ignorés', () => {
  assert.equal(QM.calc([]).rRate, null); assert.equal(QM.pct(null), '—');
  const d = tenDay(); d.rows[9].ctl = { pv: { state: 'na', by: 'x', at: 1 } };
  const sc = QM.scope(QM.obligations([d, d]), QM.period('jour', '2026-12-10'), { today: '2026-12-12' }), c = QM.calc(pvOnly(sc.list));
  assert.equal(c.n, 9, 'N/A exclu du dénominateur'); assert.equal(c.na, 1);
  assert.ok(QM.obligations([d, d]).dups > 0, 'le même tableau compté deux fois : doublons détectés et ignorés');
});
test('Matrix : un contrôle en attente ne doit pas encore de PV ; plusieurs fiches = une seule obligation', () => {
  const d = { id: 'd', type: 'Ferraillage', date: '2026-12-10', rows: [{ id: 'a', element: 'P1', status: 'pending', pvFiles: [] }, { id: 'b', element: 'P2', status: 'ok', pvFiles: ['x', 'y', 'z'] }] };
  const o = pvOnly(QM.obligations([d])); assert.equal(o[0].due, null, 'attente : non échue'); assert.equal(o[1].ids.length, 3);
  const sc = QM.scope(o, QM.period('jour', '2026-12-10'), { today: '2026-12-10' }); assert.equal(sc.list.length, 1); assert.equal(sc.futur.length, 1);
});
test('Matrix Topo : 3 étapes par ouvrage, après coulage dû à la date réelle de bétonnage', () => {
  const r = { id: 'a', element: 'Voile V1', zone: '12', niv: 'R+6', status: 'ok', implFiles: ['i1', 'i2'], topoFiles: ['t1', 't2'], docMeta: { t1: { sub: 'coffrage' }, t2: { sub: '' } } };
  const fer = { id: 'f', type: 'Ferraillage', date: '2026-12-10', rows: [r] };
  let topo = QM.obligations([fer]).filter(o => o.cat === 'Topo');
  assert.deepEqual(topo.map(o => [o.sub, o.received, o.due]), [['Implantation', true, '2026-12-10'], ['Implantation du coffrage', true, '2026-12-10'], ['Contrôle après coulage', false, null]]);
  const bet = { id: 'b', type: 'Bétonnage', date: '2026-12-12', rows: [{ id: 'z', element: 'Voile V1', zone: '12', niv: 'R+6', status: 'ok' }] };
  topo = QM.obligations([fer, bet]).filter(o => o.cat === 'Topo'); assert.equal(topo[2].due, '2026-12-12');
  const sc = QM.scope(topo, QM.period('jour', '2026-12-10'), { today: '2026-12-11' }); assert.equal(sc.list.length, 2, 'après coulage futur : hors cohorte du 10/12'); assert.equal(sc.futur.length, 1);
});
test('Matrix Labo : J+7 / J+28 par prélèvement, futur jamais en retard, 7J ne remplace pas 28J', () => {
  const r = { id: 'a', element: 'Poteau', status: 'ok', laboFiles: ['l1'], prelev: { p1: { lot: 'L1', date: '2026-12-01' }, p2: { lot: 'L2', date: '2026-12-08' } }, docMeta: { l1: { pid: 'p1', age: '7J' } } };
  const o = QM.obligations([{ id: 'd', type: 'Ferraillage', date: '2026-12-01', rows: [r] }]).filter(x => x.cat === 'Labo');
  assert.deepEqual(o.map(x => [x.lot, x.age, x.due, x.received]), [['L1', '7J', '2026-12-08', true], ['L1', '28J', '2026-12-29', false], ['L2', '7J', '2026-12-15', false], ['L2', '28J', '2027-01-05', false]]);
  const sc = QM.scope(o, QM.period('total', '2026-12-12'), { mode: 'cumul', today: '2026-12-12' });
  assert.equal(sc.list.length, 1, 'seule l’échéance du 08/12 est due au 12/12'); assert.equal(sc.list[0].late, false); assert.equal(sc.futur.length, 3);
  const late = QM.scope(o, QM.period('total', '2026-12-20'), { mode: 'cumul', today: '2026-12-20' }).list.find(x => x.lot === 'L2' && x.age === '7J');
  assert.equal(late.late, true, 'L2 7J échue le 15/12 sans résultat : en retard au 20/12');
});
test('Matrix : cohorte vs cumul, semaine ISO, mois, période inversée refusée', () => {
  const d1 = tenDay(), d2 = Object.assign(tenDay(), { id: 'd2', date: '2026-12-03' });
  const o = QM.obligations([d1, d2]).filter(x => x.cat === 'PV');
  const per = QM.period('jour', '2026-12-10');
  assert.equal(QM.scope(o, per, { mode: 'cohorte', today: '2026-12-12' }).list.length, 10);
  assert.equal(QM.scope(o, per, { mode: 'cumul', today: '2026-12-12' }).list.length, 20);
  assert.deepEqual(QM.period('semaine', '2026-12-10'), { ok: true, view: 'semaine', from: '2026-12-07', to: '2026-12-13' });
  assert.deepEqual(QM.period('mois', '2026-02-10'), { ok: true, view: 'mois', from: '2026-02-01', to: '2026-02-28' });
  assert.equal(QM.period('periode', '', '2026-12-10', '2026-12-01').ok, false);
});
test('Matrix : nouvelle révision après transmission → révision non livrée ; historique conservé', () => {
  const r = { id: 'a', element: 'P', status: 'ok', pvFiles: ['v1'] };
  assert.equal(QM.addTransmission(r, 'pv', [], { to: 'BET' }).ok, false, 'rien à transmettre sans pièce');
  assert.equal(QM.addTransmission(r, 'pv', ['v1'], { to: '' }).ok, false, 'destinataire obligatoire');
  QM.addTransmission(r, 'pv', ['v1'], { to: 'BET', at: 1 }); r.pvFiles.push('v2');
  const o = QM.obligations([{ id: 'd', type: 'Ferraillage', date: '2026-12-10', rows: [r] }])[0];
  assert.equal(o.delivered, false); assert.equal(o.stale, true); assert.equal(r.livrHist.length, 1);
});
test('Matrix : matrice par zone pondérée par obligations (pas de moyenne de taux), valeur absente « — »', () => {
  const d = tenDay(); d.rows[0].zone = '';
  const sc = QM.scope(QM.obligations([d]).filter(o => o.cat === 'PV'), QM.period('jour', '2026-12-10'), { today: '2026-12-12' });
  const g = QM.group(sc.list, 'zone'); assert.deepEqual(g.map(x => x.key), ['—', '11', '12']);
  const tot = g.reduce((a, x) => a + x.all.r, 0); assert.equal(tot, 7);
});
test('Matrix : courbes sur événements datés, réceptions sans date déclarées', () => {
  const d = tenDay(); d.rows[0].pvRecuAt = '2026-12-10';
  const o = QM.obligations([d], { fileAt: id => id === 'f1' ? Date.UTC(2026, 11, 11, 9) : null }).filter(x => x.cat === 'PV');
  const cv = QM.curve(o, '2026-12-09', '2026-12-12');
  assert.deepEqual(cv.days.map(x => x.rec), [0, 1, 1, 0]); assert.equal(cv.unknown, 5); assert.ok(cv.coverage > 0 && cv.coverage < 1);
});

test('Import : CSV (; et guillemets), en-tête détecté, colonnes Zone/Niveau/Partie/Ouvrage, lignes vides signalées', () => {
  const rows = QI.readText('Liste du 12/12\nZone;Niveau;Partie;Désignation;Observation\n12;R+6;A;"Plancher D3; D4";ok\n11;R+5;;;sans ouvrage\n;R+6;B;Voile CR39;');
  const g = QI.guess(rows); assert.equal(g.headerRow, 1); assert.deepEqual(g.map, { zone: 0, niv: 1, partie: 2, element: 3, obs: 4 });
  const t = QI.toRows(rows, g.map, g.headerRow);
  assert.deepEqual(t.rows.map(r => [r.zone, r.niv, r.partie, r.element]), [['12', 'R+6', 'A', 'Plancher D3; D4'], ['', 'R+6', 'B', 'Voile CR39']]);
  assert.equal(t.errors.length, 1); assert.equal(t.errors[0].line, 4);
});
test('Import : vrai classeur .xlsx (chaînes partagées et nombres) relu ligne à ligne', () => {
  const bytes = QXlsx.build([{ name: 'Feuille', rows: [['Zone', 'NIV', 'Ouvrage', 'Classe'], [12, 'R+6', 'Plancher R6 entre D3-D4', 'B30'], [{ v: '' }, 'RDC', 'Poteau P1', '']] }], { fflate });
  const rows = QI.readXlsx(bytes, fflate), g = QI.guess(rows), t = QI.toRows(rows, g.map, g.headerRow);
  assert.deepEqual(g.map, { zone: 0, niv: 1, element: 2, classe: 3 });
  assert.deepEqual(t.rows.map(r => [r.zone, r.niv, r.element, r.classe]), [['12', 'R+6', 'Plancher R6 entre D3-D4', 'B30'], ['', 'RDC', 'Poteau P1', '']]);
  assert.throws(() => QI.readXlsx(new Uint8Array([1, 2, 3]), fflate), /illisible/);
});
test('V9 : Listing obligatoire après contrôle, Labo 7J / 28J distincts, complétude par ligne (N/A si rien d’exigible, futur exclu)', () => {
  const r = { id: 'a', element: 'P', status: 'ok', pvFiles: ['p'], listingFiles: [], laboFiles: ['l'], prelev: { p1: { date: '2026-12-05' } }, docMeta: { l: { pid: 'p1', age: '7J' } } };
  const d = { id: 'd', type: 'Ferraillage', date: '2026-12-10', rows: [r] }, o = QM.obligations([d]);
  assert.ok(o.some(x => x.cat === 'Listing' && x.due === '2026-12-10' && !x.received));
  assert.deepEqual(QM.VCATS, ['PV', 'Topo', 'Labo 7J', 'Labo 28J', 'Listing']);
  assert.deepEqual(o.filter(x => x.cat === 'Labo').map(QM.catOf), ['Labo 7J', 'Labo 28J']);
  const c = QM.rowCompletion(d, r, '2026-12-12');   // PV reçu, Listing non, Topo impl + coffrage non, Labo 7J reçu (échu 12/12), 28J futur
  assert.deepEqual([c.r, c.n, c.futur], [2, 5, 1]);
  assert.equal(QM.rowCompletion(d, { id: 'b', element: 'Q', status: 'pending' }, '2026-12-12').rate, null, 'attente : rien d’exigible → N/A');
  const g = QM.group(QM.scope(o, QM.period('total', '2026-12-12'), { mode: 'cumul', today: '2026-12-12' }).list, 'cat');
  assert.deepEqual(g.map(x => x.key).sort(), ['Labo 7J', 'Listing', 'PV', 'Topo'].sort());
});

// 1.0.398 — type d'ouvrage (filtre et répartition) et « Terminé » sans pièce compté comme reçu
test('typeOf : chaque type de partie d’ouvrage est distinct', () => {
  const t = x => QM.typeOf(x);
  assert.equal(t('Poteau P12'), 'Poteaux'); assert.equal(t('Semelle S4'), 'Semelles'); assert.equal(t('Voile courbe VC1'), 'Voiles courbes');
  assert.equal(t('Voile V2'), 'Voiles'); assert.equal(t('Poutre 12'), 'Poutres'); assert.equal(t('Dalle R+1'), 'Dalles'); assert.equal(t('CR 77'), 'Autres');
});
test('doneOf : Listing terminé sans fichier = reçu ; type porté par chaque obligation', () => {
  const d = { id: 'd', type: 'Ferraillage', date: '2026-12-10', rows: [{ id: 'a', element: 'Poteau P1', zone: '1', niv: 'R+1', status: 'ok', coll: { listing: { state: 'closed', sansPiece: true } } }] };
  const L = QM.obligations([d]).filter(o => o.cat === 'Listing');
  assert.equal(L.length, 1); assert.equal(L[0].received, true); assert.equal(L[0].type, 'Poteaux');
});
