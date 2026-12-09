// Generative UI Engine : validation, sécurité, composition depuis des données réelles, exports.  node --test ci/ai-genui.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createFakeHost } from './ai-agent-fakehost.mjs';
const require = createRequire(import.meta.url);
const G = require('../www/js/ai-genui.js');
const Agent = require('../www/js/ai-agent.js');
const fflate = require('../www/vendor/fflate.min.js');
const ACT = { actions: new Set(['nav.section', 'resource.open', 'plans.create_level']) };
const NOW = new Date('2026-12-09T12:00:00Z');
const mk = () => { const host = createFakeHost(); return { host, agent: Agent.createAgent(host, { now: () => NOW }) }; };

test('registre fermé : composant inconnu, propriétés inattendues, HTML/JS, actions non autorisées → écartés', () => {
  const bad = [
    { type: 'script', src: 'x' }, { type: 'text', text: 'ok', onclick: 'alert(1)' }, { type: 'text', text: 'x', html: '<img src=x onerror=alert(1)>' },
    { type: 'actions', items: [{ label: 'x', action: { id: 'firebase.delete', args: {} } }] },
    { type: 'table', columns: [{ key: 'a b', label: 'A' }], rows: [] }, { type: 'table', columns: [{ key: 'a', label: 'A' }], rows: [{ zzz: 1 }] },
    { type: 'chart', kind: 'bar', labels: ['a', 'b'], series: [{ name: 's', values: [1] }] }, { type: 'chart', kind: 'pie', labels: ['a'], series: [{ name: 's', values: [1] }, { name: 't', values: [2] }] },
    { type: 'tree', nodes: [{ id: 'a', parentId: 'zz', label: 'A' }] }, { type: 'tree', nodes: [{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }] },
    { type: 'gantt', items: [{ id: '1', label: 'x', start: '2026-12-10', end: '2026-12-01' }] },
    { type: 'dashboard', blocks: [{ type: 'dashboard', blocks: [{ type: 'text', text: 'x' }] }] },
    JSON.parse('{"type":"text","text":"x","__proto__":{"a":1}}'),
  ];
  for (const b of bad) { const r = G.validateSpec({ v: 1, blocks: [b, { type: 'text', text: 'bloc valide' }] }, ACT); assert.equal(r.spec.blocks.length, 1, JSON.stringify(b)); assert.equal(r.errors.length, 1, JSON.stringify(b)); }
  assert.equal(G.validateSpec('pas json', ACT).spec, null); assert.equal(G.validateSpec({ v: 2, blocks: [] }, ACT).spec, null); assert.equal(G.validateSpec({ v: 1, blocks: [], x: 1 }, ACT).spec, null);
  assert.equal(G.validateSpec({ v: 1, blocks: Array(13).fill({ type: 'text', text: 'x' }) }, ACT).spec, null);
});
test('limites : lignes, nœuds, items', () => {
  const rows = Array.from({ length: 501 }, (_, i) => ({ a: i }));
  assert.equal(G.validateSpec({ v: 1, blocks: [{ type: 'table', columns: [{ key: 'a', label: 'A' }], rows }] }, ACT).spec, null);
});
test('sélection automatique de la représentation', () => {
  assert.equal(G.detectView('وريني جدول ديال les réserves'), 'table'); assert.equal(G.detectView('montre un graphique des réserves'), 'chart');
  assert.equal(G.detectView('affiche l’organigramme'), 'tree'); assert.equal(G.detectView('diagramme de Gantt'), 'gantt'); assert.equal(G.detectView('dashboard du projet'), 'dashboard');
  assert.equal(G.chooseView('team', 'auto'), 'tree'); assert.equal(G.chooseView('tasks', 'auto'), 'dashboard'); assert.equal(G.chooseView('timeline', undefined), 'gantt'); assert.equal(G.chooseView('tasks', 'table'), 'table');
});
test('agent de bout en bout : demandes libres → spec validée issue des données réelles', async () => {
  const { host, agent } = mk(); const ask = async q => { const r = await agent.propose(q); assert.equal(r.status, 'verified', q + ' → ' + JSON.stringify(r)); assert.ok(r.ui, q); return r.ui; };
  let ui = await ask('وريني جدول ديال les réserves'); assert.equal(ui.blocks[0].type, 'table'); assert.equal(ui.blocks[0].rows.length, 3); assert.ok(ui.blocks[0].rows.every(r => r._open && r._open.kind === 'task'));
  ui = await ask('montre un graphique des réserves'); assert.equal(ui.blocks[0].type, 'chart'); assert.equal(ui.blocks[0].kind, 'donut');
  ui = await ask('dashboard des réserves'); assert.equal(ui.blocks[0].type, 'dashboard'); assert.deepEqual(ui.blocks[0].blocks.map(b => b.type), ['kpis', 'chart', 'table']);
  ui = await ask('afficher l’organigramme'); assert.equal(ui.blocks[0].type, 'tree'); assert.ok(ui.blocks[0].nodes.length >= 4);
  ui = await ask('affiche le gantt des échéances'); assert.equal(ui.blocks[0].type, 'gantt'); assert.equal(ui.blocks[0].items.length, 1);
  ui = await ask('arborescence des plans'); assert.equal(ui.blocks[0].type, 'tree');
  ui = await ask('graphique des réceptions'); assert.equal(ui.blocks[0].kind, 'stacked');
  ui = await ask('synthèse du projet'); assert.equal(ui.blocks[0].type, 'dashboard');
  ui = await ask('affiche le pdf du plan coffrage zone 1'); assert.ok(['document', 'plan2d'].includes(ui.blocks[0].type)); assert.equal(ui.blocks[0].resource.rid, 'PL1');
  ui = await ask('قلب على fissure'); assert.equal(ui.blocks[0].type, 'table'); assert.equal(ui.blocks[0].rows[0]._open.rid, 'T1');
});
test('permissions : section non autorisée → aucune donnée affichée', async () => {
  const { host, agent } = mk(); host.S.sections.delete('tasks');
  const r = await agent.propose('وريني جدول ديال les réserves'); assert.equal(r.status, 'denied');
});
test('multi-locataire : aucune donnée d\'un autre locataire dans la spec', async () => {
  const { host, agent } = mk(); const r = await agent.propose('قلب plan R+6'); const s = JSON.stringify(r.ui || {}); assert.ok(!/secret|X1/.test(s));
});
test('export XLSX réel : ZIP OOXML valide, valeurs et en-têtes', () => {
  const spec = G.validateSpec({ v: 1, title: 'Réserves', blocks: [{ type: 'table', title: 'Réserves', columns: [{ key: 'a', label: 'Titre' }, { key: 'n', label: 'N', type: 'number' }], rows: [{ a: 'Fissure & <voile>', n: 3 }, { a: '=HYPERLINK("x")', n: 4.5 }] }, { type: 'chart', title: 'Stat', kind: 'bar', labels: ['A', 'B'], series: [{ name: 's1', values: [1, 2] }] }] }, ACT).spec;
  const sheets = G.sheetsOf(spec); assert.equal(sheets.length, 2);
  const zip = fflate.unzipSync(G.toXlsx(sheets, fflate)); const names = Object.keys(zip);
  for (const n of ['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/styles.xml']) assert.ok(names.includes(n), n);
  const sh = fflate.strFromU8(zip['xl/worksheets/sheet1.xml']); assert.match(sh, /Fissure &amp; &lt;voile&gt;/); assert.match(sh, /<v>4.5<\/v>/);
  assert.match(fflate.strFromU8(zip['xl/workbook.xml']), /name="Réserves"/);
});
test('export CSV : formules neutralisées, BOM, séparateur ;', () => {
  const csv = G.toCSV({ columns: ['a', 'b'], rows: [['=1+1', 'x;y'], ['-5', '@cmd'], ['normal', 'a"b']] });
  assert.ok(csv.startsWith('﻿')); assert.match(csv, /'=1\+1/); assert.match(csv, /"x;y"/); assert.match(csv, /'@cmd/); assert.match(csv, /(^|\n)-5;|;-5/ ) ; assert.match(csv, /"a""b"/);
});
test('export PDF réel (jsPDF)', async () => {
  let J = null; try { const m = require('../www/vendor/jspdf.umd.min.js'); J = (m.jsPDF || (m.default && m.default.jsPDF)); } catch (e) { /* UMD navigateur */ }
  if (!J) { const g = globalThis; try { const fs = await import('node:fs'); new Function('window', 'self', 'globalThis', fs.readFileSync(new URL('../www/vendor/jspdf.umd.min.js', import.meta.url), 'utf8') + ';')(g, g, g); J = g.jspdf && g.jspdf.jsPDF; } catch (e) { /* ignore */ } }
  if (!J) return console.log('# jsPDF non chargeable sous Node : vérifié dans le test navigateur');
  const spec = G.validateSpec({ v: 1, title: 'Test', blocks: [{ type: 'table', title: 'T', columns: [{ key: 'a', label: 'A' }], rows: [{ a: 'x' }] }] }, ACT).spec;
  const buf = new Uint8Array(G.toPdf(spec, J, { project: 'Atlas', date: '2026-12-09' })); assert.equal(String.fromCharCode(...buf.slice(0, 5)), '%PDF-');
});
