// Tests du moteur de collaboration (www/js/collab.js) : fusion par champ, conflits, idempotence, périmètre, complétude.
// Utilise un double Firestore (ci/fakefs.cjs) — ce n'est pas l'émulateur : les règles de sécurité ne sont pas testées ici.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Collab = require('../www/js/collab.js');
const { FakeFs } = require('./fakefs.cjs');

const row = (id, over = {}) => ({ id, zone: 'Z1', niv: 'RDC', element: 'P' + id, status: 'pending', obs: '', photoIds: [], pvIds: [], topoFiles: [], ...over });
const day = (rows, over = {}) => ({ id: 'd1', projectId: 'p1', date: '2026-12-10', type: 'Ferraillage', rows, pvIds: [], updatedAt: 100, ...over });
const clone = o => JSON.parse(JSON.stringify(o));

function client(fs, name, scope = 'c1|' + name) {
  const refs = { doc: fs.doc('companies/c1/projects/p1/m/reception/r/receptions__d1'), audit: id => fs.doc('companies/c1/projects/p1/audit/' + id) };
  let base = null;                                        // dernier état serveur connu (chaîne exacte)
  return {
    name, local: null, get base() { return base; },
    load(rec) { this.local = clone(rec); base = JSON.stringify(rec); },
    edit(fn) { fn(this.local); this.local.updatedAt = Math.max(this.local.updatedAt + 1, fs.ts()); },
    async push(motif, retry = null) {
      const run = () => Collab.pushRecord(fs, refs, clone(this.local), { scope, store: 'receptions', pid: 'p1', uid: name, base, ts: () => fs.ts(), now: () => fs.ts(), motif });
      const r = await (retry ? Collab.withRetry(run, retry) : run());
      if (r.merged) { this.local = clone(r.merged); base = r.data; }
      return r;
    },
  };
}
const server = (fs) => JSON.parse(fs.docs.get('companies/c1/projects/p1/m/reception/r/receptions__d1').data);
const audits = fs => [...fs.docs.keys()].filter(k => k.includes('/audit/'));

test('C01 : 4 sessions simultanées, même ouvrage, champs différents → tout est conservé', async () => {
  const fs = new FakeFs(); fs.latency = 4;
  const start = day([row('r1'), row('r2')]);
  await client(fs, 'seed').push.call({ local: start, base: null }, ).catch(() => {});
  // enregistrement initial via un premier client
  const seed = client(fs, 'seed'); seed.load(start); seed.local.updatedAt = 100; await seed.push();
  const cs = ['A', 'B', 'C', 'D'].map(n => client(fs, n)); cs.forEach(c => c.load(server(fs)));
  cs[0].edit(d => { d.rows[0].status = 'ok'; });
  cs[1].edit(d => { d.rows[0].obs = 'béton conforme'; });
  cs[2].edit(d => { d.rows[0].photoIds.push('ph-C'); });
  cs[3].edit(d => { d.rows[1].topoFiles.push('topo-D'); });
  const res = await Promise.all(cs.map(c => c.push()));
  assert.ok(res.every(r => r.conflicts.length === 0), 'aucun conflit artificiel entre champs indépendants');
  const s = server(fs);
  assert.equal(s.rows[0].status, 'ok'); assert.equal(s.rows[0].obs, 'béton conforme');
  assert.deepEqual(s.rows[0].photoIds, ['ph-C']); assert.deepEqual(s.rows[1].topoFiles, ['topo-D']);
  assert.ok(fs.stats.txRetries > 0, 'des transactions concurrentes ont bien dû être rejouées');
});

test('C02 : même champ, même révision → une valeur gardée, l\'autre en conflit explicite', async () => {
  const fs = new FakeFs();
  const seed = client(fs, 'seed'); seed.load(day([row('r1')])); await seed.push();
  const a = client(fs, 'A'), b = client(fs, 'B'); a.load(server(fs)); b.load(server(fs));
  a.edit(d => { d.rows[0].status = 'ok'; }); b.edit(d => { d.rows[0].status = 'reserve'; });
  const ra = await a.push(), rb = await b.push();
  assert.equal(ra.conflicts.length, 0);
  assert.equal(rb.conflicts.length, 1);
  const c = rb.conflicts[0];
  assert.deepEqual(c.path, ['rows', 'r1', 'status']); assert.equal(c.mine, 'reserve'); assert.equal(c.theirs, 'ok'); assert.equal(c.base, 'pending');
  assert.equal(server(fs).rows[0].status, 'ok', 'la valeur déjà enregistrée est conservée');
  // « soumettre ma correction » : nouvelle modification motivée, tracée
  Collab.setPath(b.local, c.path, c.mine); b.local.updatedAt = fs.ts();
  const r2 = await b.push('Contre-visite : fissure constatée');
  assert.equal(r2.conflicts.length, 0); assert.equal(server(fs).rows[0].status, 'reserve');
  const last = [...fs.docs.entries()].filter(([k]) => k.includes('/audit/')).map(([, v]) => v).find(x => x.motif);
  assert.equal(last.motif, 'Contre-visite : fissure constatée'); assert.equal(last.by, 'B');
  assert.ok(last.fields.some(f => f.path === 'rows[r1].status' && f.before === 'ok' && f.after === 'reserve'));
});

test('retour arrière : le document écrit garde le format historique (les versions sans fusion le lisent sans changement)', async () => {
  const fs = new FakeFs(); const a = client(fs, 'A'); a.load(day([row('r1')])); a.local.updatedAt = 100; await a.push();
  const doc = JSON.parse(JSON.stringify(fs.docs.get('companies/c1/projects/p1/m/reception/r/receptions__d1')));
  for (const k of ['store', 'id', 'projectId', 'kind', 'updatedAt', 'deleted', 'data', 'by', 'srv']) assert.ok(k in doc, 'champ historique conservé : ' + k);
  assert.equal(doc.store, 'receptions'); assert.equal(JSON.parse(doc.data).rows[0].id, 'r1'); assert.equal(doc.deleted, false);
  assert.deepEqual(Object.keys(doc).filter(k => !['store', 'id', 'projectId', 'kind', 'updatedAt', 'deleted', 'data', 'by', 'srv'].includes(k)), ['ops'], 'seul champ ajouté : la liste bornée des opérations (ignorée par les anciennes versions)');
});

test('C06 : retry avec le même operationId → une mutation logique et un seul audit', async () => {
  const fs = new FakeFs();
  const a = client(fs, 'A'); a.load(day([row('r1')])); a.local.updatedAt = 100; await a.push();
  a.edit(d => { d.rows[0].status = 'ok'; });
  const baseBefore = a.base, snapshot = clone(a.local);
  const r1 = await a.push();
  const n = audits(fs).length, w = fs.stats.writes;
  // l'ACK est « perdu » : l'appareil rejoue avec la base d'avant
  const refs = { doc: fs.doc('companies/c1/projects/p1/m/reception/r/receptions__d1'), audit: id => fs.doc('companies/c1/projects/p1/audit/' + id) };
  const r2 = await Collab.pushRecord(fs, refs, snapshot, { scope: 'c1|A', store: 'receptions', pid: 'p1', uid: 'A', base: baseBefore, ts: () => fs.ts(), now: () => fs.ts() });
  assert.equal(r2.status, 'duplicate'); assert.equal(audits(fs).length, n); assert.equal(fs.stats.writes, w);
  assert.ok(r1.id === r2.id);
});

test('C04 : hors ligne puis reconnexion → rejouer sans doublon, sans écraser le travail des autres', async () => {
  const fs = new FakeFs();
  const seed = client(fs, 'seed'); seed.load(day([row('r1'), row('r2')])); await seed.push();
  const off = client(fs, 'offline'), on = client(fs, 'online'); off.load(server(fs)); on.load(server(fs));
  off.edit(d => { d.rows[1].obs = 'saisie hors ligne'; d.rows.push(row('r3', { element: 'P3-offline' })); });
  on.edit(d => { d.rows[0].status = 'ok'; d.rows[1].status = 'ok'; });
  await on.push();                                   // pendant ce temps, l'autre collègue travaille en ligne
  const r = await off.push();                        // reconnexion : rejeu avec la révision de base d'origine
  assert.equal(r.conflicts.length, 0);
  const s = server(fs);
  assert.equal(s.rows.length, 3); assert.equal(s.rows[1].status, 'ok'); assert.equal(s.rows[1].obs, 'saisie hors ligne');
  assert.ok(s.rows.some(x => x.id === 'r3'));
  const again = await off.push();                    // second rejeu : aucun effet
  assert.ok(['unchanged', 'duplicate'].includes(again.status), 'rejeu : aucun effet (' + again.status + ')'); assert.equal(audits(fs).length, 3, 'un audit par modification logique, pas par rejeu'); assert.equal(server(fs).rows.length, 3);
});

test('premier envoi sans base (migration) : comportement historique (le plus récent gagne), aucun faux conflit', async () => {
  const fs = new FakeFs();
  const a = client(fs, 'A'); a.load(day([row('r1')])); a.local.updatedAt = 100; await a.push();
  const b = client(fs, 'B'); b.load(day([row('r1', { status: 'reserve' })], { updatedAt: 500 }));
  b.local.updatedAt = 500; const base = null;
  const refs = { doc: fs.doc('companies/c1/projects/p1/m/reception/r/receptions__d1'), audit: id => fs.doc('companies/c1/projects/p1/audit/' + id) };
  const r = await Collab.pushRecord(fs, refs, clone(b.local), { scope: 'c1|B', store: 'receptions', pid: 'p1', uid: 'B', base, ts: () => fs.ts(), now: () => fs.ts() });
  assert.equal(r.conflicts.length, 0); assert.equal(r.merged.rows[0].status, 'reserve'); assert.equal(r.status, 'merged');
});

test('ajouts de pièces : fusion d\'ensembles, suppression conservée, ajout concurrent conservé', () => {
  const base = day([row('r1', { photoIds: ['a', 'b'] })]);
  const mine = day([row('r1', { photoIds: ['a', 'b', 'm'] })], { updatedAt: 110 });
  const theirs = day([row('r1', { photoIds: ['a', 't'] })], { updatedAt: 120 });   // t ajouté, b retiré
  const { merged, conflicts } = Collab.merge3(base, mine, theirs);
  assert.deepEqual(conflicts, []); assert.deepEqual(merged.rows[0].photoIds.sort(), ['a', 'm', 't']);
});

test('lignes : ajout concurrent, modification contre suppression (la modification est conservée), ordre par id et non par position', () => {
  const base = day([row('r1'), row('r2')]);
  const mine = day([row('r2', { obs: 'modifié' }), row('r4')], { updatedAt: 110 });          // r1 supprimée ici, r2 modifiée, r4 ajoutée
  const theirs = day([row('r1', { obs: 'autre' }), row('r2'), row('r3')], { updatedAt: 120 });   // r1 modifiée là-bas, r3 ajoutée
  const { merged, notes } = Collab.merge3(base, mine, theirs);
  const ids = merged.rows.map(r => r.id).sort();
  assert.deepEqual(ids, ['r1', 'r2', 'r3', 'r4']);
  assert.equal(merged.rows.find(r => r.id === 'r1').obs, 'autre', 'modification contre suppression : rien n\'est perdu');
  assert.equal(merged.rows.find(r => r.id === 'r2').obs, 'modifié');
  assert.ok(notes.some(n => n.kind === 'modifié_et_supprimé'));
});

test('contrôle (ctl) : un contrôle est atomique, deux contrôles différents se fusionnent', () => {
  const base = day([row('r1', { ctl: {} })]);
  const a = day([row('r1', { ctl: { pv: { state: 'ok', sig: 'x', by: 'A', at: 1 } } })], { updatedAt: 110 });
  const b = day([row('r1', { ctl: { topo: { state: 'nc', sig: 'y', by: 'B', at: 2 } } })], { updatedAt: 120 });
  const m = Collab.merge3(base, a, b);
  assert.deepEqual(m.conflicts, []); assert.equal(m.merged.rows[0].ctl.pv.state, 'ok'); assert.equal(m.merged.rows[0].ctl.topo.state, 'nc');
  const c = day([row('r1', { ctl: { pv: { state: 'nc', sig: 'z', by: 'C', at: 3 } } })], { updatedAt: 130 });
  const k = Collab.merge3(base, a, c);
  assert.equal(k.conflicts.length, 1, 'un seul conflit pour un contrôle, pas un par sous-champ');
  assert.deepEqual(k.conflicts[0].path, ['rows', 'r1', 'ctl', 'pv']);
});

test('C03 : 20 puis 100 clients simulés — aucune corruption, mesures (double Firestore, pas de réseau réel)', async () => {
  for (const N of [20, 100]) {
    const fs = new FakeFs(); fs.latency = 2; fs.maxTry = 5;   // le SDK Firestore rejoue 5 fois puis échoue
    const rows = Array.from({ length: N }, (_, i) => row('r' + i));
    const seed = client(fs, 'seed'); seed.load(day(rows)); await seed.push();
    const cs = Array.from({ length: N }, (_, i) => client(fs, 'U' + i));
    cs.forEach((c, i) => { c.load(server(fs)); c.edit(d => { d.rows[i].obs = 'saisie ' + i; d.rows[(i + 1) % N].photoIds.push('ph' + i); }); });
    const t0 = Date.now(); fs.stats.reads = 0; fs.stats.writes = 0; fs.stats.txRetries = 0;
    const retry = { tries: 8, base: 5, cap: 60 };
    let pending = cs.slice(), rounds = 0, firstFail = 0; const res = [];
    while (pending.length && rounds < 8) {          // un « tour » = une synchro : les envois échoués restent à envoyer et sont repris au tour suivant
      rounds++; const failedNow = [];
      res.push(...await Promise.all(pending.map(c => c.push(undefined, retry).catch(() => { failedNow.push(c); return { conflicts: [] }; }))));
      if (rounds === 1) firstFail = failedNow.length; pending = failedNow;
    }
    assert.equal(pending.length, 0, N + ' clients : tout est enregistré après reprises (' + rounds + ' tour(s))');
    const ms = Date.now() - t0, s = server(fs);
    assert.equal(res.filter(r => r.conflicts.length).length, 0, N + ' clients : aucun conflit (champs distincts)');
    for (let i = 0; i < N; i++) { assert.equal(s.rows[i].obs, 'saisie ' + i); assert.ok(s.rows[i].photoIds.includes('ph' + ((i - 1 + N) % N))); }
    console.log(`  C03 ${N} clients : ${ms} ms, lectures ${fs.stats.reads}, écritures ${fs.stats.writes}, rejeux de transaction ${fs.stats.txRetries} (SDK, max 5 par envoi), envois échoués au 1er tour ${firstFail}, tours ${rounds}, audits ${audits(fs).length}`);
  }
});

test('périmètre : union des missions, refus par défaut, limite par zone et par champ', () => {
  const p = { affectations: [
    { uid: 'u1', collab: 'terrain', zones: ['Z1'], debut: '2026-01-01' },
    { uid: 'u1', collab: 'administratif', zones: ['Z2'], debut: '2026-01-01' },
    { uid: 'u2', collab: 'lecteur', debut: '2026-01-01' },
    { uid: 'u3', collab: 'terrain', zones: ['Z1'], debut: '2026-01-01', fin: '2026-06-01' }] };
  const m1 = Collab.missions(p, 'u1', Date.parse('2026-12-10'));
  assert.ok(Collab.can(m1, 'update', { field: 'status', zone: 'Z1' }));
  assert.ok(!Collab.can(m1, 'update', { field: 'status', zone: 'Z2' }), 'mission terrain limitée à Z1');
  assert.ok(Collab.can(m1, 'update', { field: 'pvIds', zone: 'Z2' }), 'mission administrative sur Z2');
  assert.ok(!Collab.can(m1, 'update', { field: 'pvIds', zone: 'Z1' }), 'le terrain ne dépose pas de PV');
  assert.ok(!Collab.can(Collab.missions(p, 'u2'), 'update', { field: 'obs', zone: 'Z1' }));
  assert.ok(Collab.can(Collab.missions(p, 'u2'), 'read', { zone: 'Z9' }));
  assert.deepEqual(Collab.missions(p, 'u3', Date.parse('2026-12-10')), [], 'affectation terminée = plus de droit (historique intact)');
  assert.deepEqual(Collab.missions(p, 'inconnu'), []);
  assert.ok(!Collab.can([], 'read'), 'refus par défaut');
});

test('complétude : zéro exigence = non applicable, pièces acceptées/requises, exemption motivée', () => {
  const st = (r, k) => (r.ctl && r.ctl[k] && r.ctl[k].state) || 'todo';
  const d = day([row('r1', { ctl: { pv: { state: 'ok' } } })]);
  assert.deepEqual(Collab.completeness(d, d.rows[0], null, st), { accepted: 1, required: 3, percent: 33, missing: ['topo', 'listing'] });
  d.rows[0].exempt = { topo: true, listing: true };
  assert.equal(Collab.completeness(d, d.rows[0], null, st).percent, 100);
  const st2 = (r, k) => k === 'topo' ? 'na' : k === 'pv' ? 'ok' : 'nc';   // topo non applicable, pv conforme, listing rejeté
  assert.deepEqual(Collab.completeness(day([row('r9')]), row('r9'), null, st2), { accepted: 1, required: 2, percent: 50, missing: ['listing'] }, 'N/A hors exigence, rejeté ≠ accepté');
  assert.equal(Collab.completeness(d, d.rows[0], { Ferraillage: [] }, st).percent, null, 'zéro exigence = N/A, jamais 100 %');
});

test('tâches à compléter : clé déterministe, aucun doublon, réassignation sans doublon, filtre par zone', () => {
  const st = () => 'todo';
  const d1 = day([row('r1'), row('r2', { zone: 'Z2' })]), d2 = { ...day([row('r1')]), id: 'd2' };
  const all = Collab.todo([d1, d2], null, st);
  const keys = all.map(t => t.key); assert.equal(new Set(keys).size, keys.length, 'une seule tâche par ouvrage et pièce, même sur deux jours');
  assert.equal(Collab.todo([d1], null, st, ['Z2']).every(t => t.zone === 'Z2'), true);
  assert.deepEqual(Collab.todo([d1], null, st).map(t => t.key), Collab.todo([d1], null, st).map(t => t.key), 'déterministe');
});

test('M01 : identifiants de ligne — migration additive, idempotente, déterministe entre appareils, doublons corrigés', () => {
  const mk = () => ({ id: 'd9', rows: [{ element: 'A', zone: '1' }, { id: 'x', element: 'B' }, { id: 'x', element: 'C' }, { id: '', element: 'D' }, { element: 'A', zone: '1' }] });
  const d = mk();
  assert.equal(Collab.ensureRowIds(d), 3); assert.equal(Collab.dedupeRowIds(d), 1);
  assert.equal(new Set(d.rows.map(r => r.id)).size, 5, 'aucun doublon, aucune ligne perdue');
  assert.equal(Collab.ensureRowIds(d), 0); assert.equal(Collab.dedupeRowIds(d), 0, 'idempotent');
  const e = mk(); Collab.ensureRowIds(e); Collab.dedupeRowIds(e);
  assert.deepEqual(e.rows.map(r => r.id), d.rows.map(r => r.id), 'deux appareils obtiennent les mêmes identifiants');
});

test('M01 : fusion d\'un jour dont les lignes n\'ont pas d\'id (données historiques) — aucune ligne en double', () => {
  const legacy = () => ({ id: 'd1', projectId: 'p1', type: 'Ferraillage', updatedAt: 100, rows: [{ zone: '1', niv: 'RDC', element: 'P1', status: 'pending' }, { zone: '1', niv: 'RDC', element: 'P2', status: 'pending' }] });
  const base = legacy(), mine = legacy(), theirs = legacy();
  mine.rows[0].status = 'ok'; mine.updatedAt = 110; theirs.rows[1].obs = 'x'; theirs.updatedAt = 120;
  const r = Collab.merge3(base, mine, theirs);
  assert.equal(r.merged.rows.length, 2); assert.equal(r.merged.rows[0].status, 'ok'); assert.equal(r.merged.rows[1].obs, 'x'); assert.equal(r.conflicts.length, 0);
});

import fs from 'node:fs';
test('câblage (lecture du code) : Team.push passe par CollabApp, pull transmet la chaîne brute, écouteurs arrêtés au changement d\'espace', () => {
  const team = fs.readFileSync(new URL('../www/js/team.js', import.meta.url), 'utf8'), sync = fs.readFileSync(new URL('../www/js/sync.js', import.meta.url), 'utf8'), html = fs.readFileSync(new URL('../www/index.html', import.meta.url), 'utf8');
  assert.match(team, /CollabApp\.push\(r, env\(r\)\)/); assert.match(team, /_raw: x\.data/); assert.equal((team.match(/watchOff\.push\(/g) || []).length, 3, 'les 3 écouteurs sont désabonnables');
  assert.match(team, /for \(const off of watchOff\.splice\(0\)\)/);
  assert.match(sync, /CollabApp\.pullGuard\(store, rec, _raw\)/); assert.match(sync, /const \{ _store, _srv, _deleted, _raw, \.\.\.rec \} = r;/, '_raw n\'est jamais écrit dans la base locale');
  assert.ok(html.indexOf('js/collab.js') > 0 && html.indexOf('js/collab-app.js') < html.indexOf('js/sync.js'));
});
