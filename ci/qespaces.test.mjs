// 1.0.395 — Espaces Qualité : groupes dynamiques de l'organigramme, postes multiples, doublons, suivi filtré et statistiques réelles.
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const QE = createRequire(import.meta.url)('../www/js/qespaces.js');
const team = [
  { id: 'd', name: 'Directeur', poste: 'dirq', service: 'qual' },
  { id: 'l', name: 'Lina', poste: 'tsq', service: 'qual', branche: 'chantier', uid: 'U1', zones: ['Est'], niveaux: ['R+1'] },
  { id: 'l2', name: 'Lina', poste: 'tsq', service: 'qual', branche: 'admin', uid: 'U1' },
  { id: 'z', name: 'Zineb', poste: 'respq', service: 'qual', branche: 'admin' },
  { id: 'v', name: 'Poste vacant', poste: 'tsq', service: 'qual', branche: 'chantier', vacant: true },
  { id: 't', name: 'Chef travaux', poste: 'chef', service: 'trav' },
];
test('groupes issus de l’organigramme (aucune liste codée) ; hors Qualité exclus', () => {
  const g = QE.groupsOf(team);
  assert.deepEqual(g.chantier.map(m => m.id), ['l', 'v']);
  assert.deepEqual(g.admin.map(m => m.id), ['l2', 'z']);
  assert.deepEqual(g.resp.map(m => m.id), ['d', 'z'], 'Zineb : Responsables ET Administratif');
  assert.equal(g.autres.length, 0);
  assert.deepEqual(QE.groupsOf([]), { admin: [], chantier: [], resp: [], autres: [] }, 'zéro membre : groupes vides');
});
test('une identité, plusieurs postes (même compte) ; doublons refusés', () => {
  assert.deepEqual(QE.postesOf(team, team[1]).map(m => m.id), ['l', 'l2']);
  assert.equal(QE.duplicateOf(team, { name: ' lina ', branche: 'chantier' }).id, 'l', 'même nom dans la même équipe');
  assert.equal(QE.duplicateOf(team, { name: 'Autre', branche: 'admin', uid: 'U1' }).id, 'l2', 'même compte dans la même équipe');
  assert.equal(QE.duplicateOf(team, { name: 'Lina', branche: '' }), undefined, 'autre équipe : pas un doublon');
});
test('suivi personnel = filtre du tableau partagé ; statistiques réelles (N/A exclus, futur ≠ retard)', () => {
  const days = [
    { id: 'j1', date: '2026-12-10', rows: [{ id: 'a', element: 'Voile V1', zone: 'Est', niv: 'R+1', status: 'pending' }, { id: 'b', element: 'P2', zone: 'Ouest', status: 'ok', qcCreatedBy: 'U1' }, { id: 'c', element: 'P3', zone: 'Ouest', status: 'ok' }] },
    { id: 'j2', date: '2026-12-20', rows: [{ id: 'd', element: 'Voile V2', zone: 'Est', niv: 'R+1', status: 'pending' }, { id: 'e', element: 'Dalle', zone: 'Est', niv: 'R+1', status: 'na' }, { id: 'f', element: 'V3', zone: 'Est', niv: 'R+2', status: 'ok' }] },
    { id: 'j3', date: '2026-12-01', deleted: true, rows: [{ id: 'g', element: 'X', zone: 'Est', niv: 'R+1', status: 'ok' }] },
  ];
  const rows = QE.rowsFor(days, { uid: 'U1', zones: ['Est'], niveaux: ['R+1'] });
  assert.deepEqual(rows.map(r => r.id), ['a', 'b', 'd', 'e'], 'zone Est R+1 + lignes créées par le compte, jours supprimés exclus');
  const s = QE.stats(rows, '2026-12-15');
  assert.equal(s.na, 1); assert.equal(s.total, 3); assert.equal(s.ok, 1); assert.equal(s.retard, 1); assert.equal(s.futur, 1); assert.equal(s.taux, 33);
  assert.equal(QE.stats([], '2026-12-15').taux, null, 'aucune ligne : pas de taux inventé');
});
test('catégories Perle : couleurs DESIGN.md et pictogrammes bicolores', () => {
  const n = QE.decorate({ id: 'espaces' }); assert.equal(n.color, '#095A74'); assert.match(n.svg, /<svg/);
  for (const [k, c] of Object.entries({ technical: '#662577', library: '#145889', recolement: '#326621', direction: '#874508', spatial: '#922343', planning: '#812354', more: '#006368' })) assert.equal(QE.decorate({ id: k }).color, c, k);
  const colours = svg => new Set([...svg.matchAll(/#[0-9a-fA-F]{6}/g)].map(m => m[0].toLowerCase()));
  for (const k of ['technical', 'library', 'recolement', 'direction', 'espaces', 'spatial', 'planning', 'more']) assert.ok(colours(QE.ICONS[k]).size >= 2, k + ' bicolore');
});

// 1.0.398 — poste créé par le directeur dans l'organigramme : rangé aussitôt dans Espaces (branche, sinon volet, sinon technicien → Terrain)
test('organigramme → Espaces : volet Administratif / Terrain et technicien sans équipe rangés', () => {
  const g = QE.groupsOf([{ id: 'a', service: 'qual', poste: 'ingq', volet: 'adm', name: 'A' }, { id: 't', service: 'qual', poste: 'ctrl', volet: 'ter', name: 'T' },
    { id: 'b', service: 'qual', poste: 'tsq', name: 'B' }, { id: 'c', service: 'qual', poste: 'tsq', branche: 'admin', volet: 'ter', name: 'C' }]);
  assert.deepEqual(g.admin.map(m => m.id), ['a', 'c'], 'branche explicite prioritaire sur le volet');
  assert.deepEqual(g.chantier.map(m => m.id), ['t', 'b']);
  assert.equal(g.autres.length, 0);
});
test('pictogrammes personne / vacant / ajouter : aucun trait blanc', () => {
  for (const k of ['person', 'vacant', 'add']) assert.doesNotMatch(QE.ICONS[k], /#ffffff/i, k);
});
