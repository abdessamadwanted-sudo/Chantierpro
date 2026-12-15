// Quality Collaboration — moteur pur (missions serveur, droits, séparation terrain / administratif, fusion par champ, projection).
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const QC = createRequire(import.meta.url)('../www/js/qcollab.js');

const AFF = [
  { id: 'a1', uid: 'B', role: 'technicien', collab: 'terrain', zones: ['1', '2'], debut: '2026-12-01', fin: null },
  { id: 'a2', uid: 'C', role: 'technicien', collab: 'administratif', zones: ['1', '2'], debut: '2026-12-01', fin: null },
  { id: 'a3', uid: 'D', role: 'technicien', collab: 'terrain', zones: ['3'], debut: '2026-12-01', fin: '2026-12-05' },
  { id: 'a4', uid: 'E', role: 'technicien', collab: 'terrain', zones: ['1'], debut: '2026-12-01', fin: null, suspendu: true },
  { id: 'a5', uid: 'F', role: 'technicien', collab: 'terrain', zones: ['4'], debut: '2026-12-01', fin: null },
  { id: 'a6', uid: 'F', role: 'technicien', collab: 'administratif', zones: [], debut: '2026-12-01', fin: null },
  { id: 'a7', uid: 'G', role: 'technicien', collab: 'lecteur', debut: '2026-12-01', fin: null },
  { id: 'a8', uid: 'H', role: 'chef', collab: 'admin', debut: '2026-12-01', fin: null },
  { id: 'a9', uid: 'X', role: 'chef', debut: '2026-12-01', fin: null }];

test('missions → carte serveur : rôles, zones, cumul, suspension, révocation (jamais de retour à l’accès complet)', () => {
  const m = QC.missionsToMap(AFF, '2026-12-12');
  assert.deepEqual(m.B, { role: 'terrain', zones: ['1', '2'], state: 'active' });
  assert.deepEqual(m.C, { role: 'administratif', zones: ['1', '2'], state: 'active' });
  assert.deepEqual(m.D, { role: 'consultation', zones: [], state: 'revoked' }, 'mission terminée : révoqué, pas absent');
  assert.deepEqual(m.E, { role: 'consultation', zones: [], state: 'suspended' });
  assert.deepEqual(m.F, { role: 'mixte', zones: [], state: 'active' }, 'terrain zone 4 + administratif tout le projet = mixte, tout le projet');
  assert.equal(m.G.role, 'consultation'); assert.equal(m.H.role, 'responsable'); assert.equal(m.X, undefined, 'affectation sans mission qualité : non listée');
});

test('droits : projet non collaboratif inchangé ; administrateur complet ; terrain / administratif / consultation / révoqué', () => {
  const p = { qcollabOn: true, qcollab: QC.missionsToMap(AFF, '2026-12-12') };
  assert.equal(QC.stateOf({}, 'B').restricted, false, 'mode historique');
  assert.equal(QC.stateOf(p, 'B', { companyAdmin: true }).full, true);
  const B = QC.stateOf(p, 'B'), C = QC.stateOf(p, 'C'), D = QC.stateOf(p, 'D'), G = QC.stateOf(p, 'G');
  assert.deepEqual([B.t, B.a, B.create, B.restricted], [true, false, true, true]);
  assert.deepEqual([C.t, C.a, C.create], [false, true, false]);
  assert.deepEqual([D.t, D.a, D.none], [false, false, true]); assert.equal(QC.inZone(D, '1'), false, 'révoqué : aucune zone');
  assert.deepEqual([G.t, G.a], [false, false]);
  assert.equal(QC.inZone(B, '1'), true); assert.equal(QC.inZone(B, ' 2 '), true); assert.equal(QC.inZone(B, '3'), false);
});

test('séparation terrain / administratif : structures documentaires conservées (jamais réduites à des booléens)', () => {
  const row = { id: 'r1', zone: '1', niv: 'R+1', element: 'Poteau P1', status: 'ok', obs: 'RAS', photoIds: ['ph1'], pvRecu: true, pvFiles: ['pv1', 'pv2'], ctl: { pv: { state: 'ok', sig: 'pv1,pv2' } }, docMeta: { t1: { sub: 'coffrage' } }, prelev: { p1: { lot: 'L1', date: '2026-12-01' } }, listing: 'LST-9', qcRev: 3, _tmp: 1 };
  const s = QC.split(row);
  assert.deepEqual(Object.keys(s.t).sort(), ['element', 'niv', 'obs', 'photoIds', 'status']);
  assert.deepEqual(Object.keys(s.a).sort(), ['ctl', 'docMeta', 'listing', 'prelev', 'pvFiles', 'pvRecu']);
  assert.deepEqual(s.a.ctl, row.ctl); assert.equal(s.zone, '1');
  const back = QC.join({ ...s, rev: 4, by: 'C', createdBy: 'B' });
  assert.deepEqual(QC.strip(back), QC.strip({ ...row, qcRev: undefined }));
  assert.equal(back.qcBy, 'C'); assert.equal(back.qcCreatedBy, 'B');
});

test('fusion : B (terrain) et C (administratif) sur la même ligne en même temps → aucune perte', () => {
  const p = { qcollabOn: true, qcollab: QC.missionsToMap(AFF, '2026-12-12') }, B = QC.stateOf(p, 'B'), C = QC.stateOf(p, 'C');
  const base = { id: 'r1', zone: '1', element: 'Poteau P1', status: 'pending', pvFiles: [] };
  const server = QC.split(base);
  const byC = QC.mergeRow(base, { ...base, pvFiles: ['pv1'], pvRecu: true, listingFiles: ['l1'] }, server, C);        // C envoie en premier
  assert.equal(byC.changed, true); assert.deepEqual(byC.dropped, []);
  const afterC = { zone: byC.zone, t: byC.t, a: byC.a };
  const byB = QC.mergeRow(base, { ...base, status: 'ok', obs: 'RAS' }, afterC, B);                                    // B, base ancienne
  assert.deepEqual([byB.t.status, byB.t.obs, byB.a.pvFiles, byB.a.listingFiles, byB.a.pvRecu], ['ok', 'RAS', ['pv1'], ['l1'], true]);
  assert.deepEqual(byB.conflicts, []);
});

test('fusion : champ non autorisé ignoré (jamais envoyé), même champ modifié des deux côtés = conflit explicite, listes d’identifiants fusionnées', () => {
  const p = { qcollabOn: true, qcollab: QC.missionsToMap(AFF, '2026-12-12') }, B = QC.stateOf(p, 'B'), H = QC.stateOf(p, 'H');
  const base = { id: 'r1', zone: '1', element: 'P', status: 'pending', obs: '', photoIds: ['a'] };
  const r1 = QC.mergeRow(base, { ...base, pvRecu: true, status: 'ok' }, QC.split(base), B);
  assert.deepEqual(r1.dropped, ['pvRecu']); assert.equal(r1.a.pvRecu, undefined); assert.equal(r1.t.status, 'ok');
  const theirs = QC.split({ ...base, obs: 'serveur', photoIds: ['a', 'b'] });
  const r2 = QC.mergeRow(base, { ...base, obs: 'moi', photoIds: ['a', 'c'] }, theirs, B);
  assert.deepEqual(r2.conflicts.map(c => [c.key, c.mine, c.theirs]), [['obs', 'moi', 'serveur']]); assert.equal(r2.t.obs, 'serveur', 'valeur serveur gardée');
  assert.deepEqual(r2.t.photoIds, ['a', 'b', 'c']);
  const r3 = QC.mergeRow(base, { ...base, zone: '3' }, QC.split(base), B); assert.deepEqual(r3.dropped, ['zone'], 'terrain : pas de déplacement de zone');
  const r4 = QC.mergeRow(base, { ...base, zone: '3' }, QC.split(base), H); assert.equal(r4.zone, '3', 'responsable : transfert de zone');
});

test('projection : la ligne créée par B apparaît dans le jour existant de C (même date / type), sans doublon, sans écraser une modification locale', () => {
  const cDays = [{ id: 'dayC', projectId: 'p', date: '2026-12-12', type: 'Ferraillage', rows: [{ id: 'r0', zone: '1', element: 'Ancien', status: 'ok' }] }];
  const docB = { id: 'r9', dayId: 'dayB', date: '2026-12-12', type: 'Ferraillage', zone: '1', t: { element: 'Voile V9', status: 'pending' }, a: {}, rev: 1, by: 'B', createdBy: 'B' };
  const docOld = { id: 'r0', dayId: 'dayB', date: '2026-12-12', type: 'Ferraillage', zone: '1', t: { element: 'Ancien', status: 'ok' }, a: { pvFiles: ['pv1'] }, rev: 2, by: 'C' };
  let res = QC.project(cDays, [docB, docOld], { projectId: 'p' });
  assert.equal(res.days.length, 1); assert.equal(res.days[0].id, 'dayC'); assert.deepEqual(res.days[0].rows.map(r => r.id), ['r0', 'r9']);
  assert.deepEqual(res.days[0].rows[0].pvFiles, ['pv1']); assert.equal(res.days[0].rows[1].qcCreatedBy, 'B');
  res = QC.project(cDays, [docOld], { projectId: 'p', pending: id => id === 'r0' }); assert.equal(res.days.length, 0, 'modification locale non envoyée : pas écrasée');
  res = QC.project([], [docB], { projectId: 'p' }); assert.equal(res.days[0].id, 'dayB'); assert.equal(res.days[0].qcProjected, true);
  res = QC.project(cDays, [{ ...docOld, deleted: true }], { projectId: 'p' }); assert.deepEqual(res.days[0].rows, []);
  const again = QC.project([res.days[0]], [], { projectId: 'p' }); assert.equal(again.days.length, 0, 'idempotent');
});

test('lignes à envoyer : seulement les lignes modifiées ou nouvelles ; payload horodaté par le serveur', () => {
  const base = new Map([['r1', { id: 'r1', zone: '1', element: 'P', status: 'pending', qcRev: 2 }]]);
  const day = { id: 'd', date: '2026-12-12', type: 'Ferraillage', rows: [{ id: 'r1', zone: '1', element: 'P', status: 'pending', qcRev: 2 }, { id: 'r2', zone: '1', element: 'Q' }, { id: 'r3', zone: '1', element: '' }] };
  assert.deepEqual(QC.changedRows(day, id => base.get(id)).map(r => r.id), ['r2']);
  day.rows[0].status = 'ok'; assert.deepEqual(QC.changedRows(day, id => base.get(id)).map(r => r.id), ['r1', 'r2']);
  const p = QC.payload(day, { id: 'r2', zone: '1', t: { element: 'Q' }, a: {} }, { uid: 'B', rev: 1, ts: 'TS' });
  assert.deepEqual(Object.keys(p).sort(), ['a', 'at', 'by', 'createdAt', 'createdBy', 'date', 'dayId', 'deleted', 'id', 'rev', 't', 'type', 'zone']);
  assert.equal(p.at, 'TS'); assert.equal(p.createdBy, 'B');
});

test('conflit seul (même cellule, rien d’autre de modifié) : rien à écrire, mais le conflit est rendu à l’appelant', () => {
  const st = QC.stateOf({ qcollabOn: true, qcollab: { b: { role: 'terrain', zones: ['1'], state: 'active' } } }, 'b', {});
  const base = { id: 'r1', zone: '1', element: 'P1', obs: 'Conforme' }, mine = { ...base, obs: 'Obs B' };
  const theirs = { id: 'r1', zone: '1', t: { element: 'P1', obs: 'Obs A' }, a: {}, rev: 3 };
  const m = QC.mergeRow(base, mine, theirs, st);
  assert.equal(m.changed, false);
  assert.equal(m.t.obs, 'Obs A');
  assert.deepEqual(m.conflicts.map(c => [c.key, c.mine, c.theirs]), [['obs', 'Obs B', 'Obs A']]);
});
