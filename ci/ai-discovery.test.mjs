// Découverte dynamique de ressources avec le VRAI hôte applicatif (ai-agent-host.js) et une base en mémoire.
// Critère d'acceptation : un dossier / une catégorie / un document portant un nom INÉDIT, créé après le démarrage, est retrouvé puis
// ouvert par l'assistant SANS modifier le moteur de compréhension (ni lexique, ni règle).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Agent = require('../www/js/ai-agent.js'), Host = require('../www/js/ai-agent-host.js');
const NOW = new Date('2026-12-09T12:00:00Z');

function makeEnv(o = {}) {
  const T = { P1: [], P2: [] }, st = {}; let n = 0;
  const stores = ['projects', 'folders', 'plans', 'tasks', 'links', 'files', 'forms', 'reports', 'receptions', 'items', 'tomb', ...(o.extraStores || [])];
  stores.forEach(s => st[s] = []);
  const DB = {
    onChange: null, stores: () => stores.slice(), uid: () => 'id' + (++n),
    all: async s => st[s].slice(), get: async (s, id) => st[s].find(x => x.id === id) || null,
    byProject: async (s, pid) => st[s].filter(x => x.projectId === pid),
    put: async (s, r) => { r.id = r.id || 'id' + (++n); const i = st[s].findIndex(x => x.id === r.id); if (i >= 0) st[s][i] = r; else st[s].push(r); r.updatedAt = Date.now(); if (DB.onChange) DB.onChange(s); return r; },
    del: async (s, id) => { st[s] = st[s].filter(x => x.id !== id); if (DB.onChange) DB.onChange(s); },
  };
  const App = { project: null, section: 'ptools', docCat: null, search: '' };
  const Team = { ready: () => true, cid: () => o.tenant || 'T1', uid: () => 'U1', me: () => ({ role: 'admin' }), canProject: id => (o.allowed || ['P1', 'P2']).includes(id), lvl: () => 3 };
  const opened = [], ran = [];
  const globals = { Team, App, DB, SECTION_MOD: {}, openProject: async (p, sec) => { App.project = p; App.section = sec; }, renderSection: async () => { opened.push(['render', App.section, App.docCat]); }, openFileRecord: async f => { opened.push(['file', f.id]); } };
  const allowed = new Set(o.sections || ['docs', 'plans', 'tasks', 'reception', 'forms', 'reports', 'team', 'progress', 'ptools']);
  const base = {
    g: n => globals[n], sectionAllowed: s => allowed.has(s), firstAllowed: s => (allowed.has(s) ? s : null),
    projectOf: async id => (st.projects.find(p => p.id === id && globals.Team.canProject(id)) || null),
    run: async (def, args) => { ran.push([def && def.id, args]); return { status: 'success' }; },
  };
  return { DB, App, Team, st, opened, ran, base, globals, allowed };
}
async function setup(o) {
  const e = makeEnv(o); await e.DB.put('projects', { id: 'P1', name: 'Atlas', team: [{ id: 'm1', name: 'Karim Alami', poste: 'Chef de chantier', service: 'Travaux' }] });
  await e.DB.put('projects', { id: 'P2', name: 'Autre' }); e.App.project = e.st.projects[0];
  const host = Host.createAgentHost(e.base, { Team: e.Team, App: e.App, DB: e.DB, AI: { actionDef: n => ({ id: n }) }, storage: { getItem: () => null, setItem() { }, removeItem() { } } });
  const agent = Agent.createAgent(host, { now: () => NOW });
  return { ...e, host, agent };
}

test('dossier de plans créé APRÈS le démarrage avec un nom inédit : retrouvé et ouvert sans toucher au moteur de compréhension', async () => {
  const x = await setup();
  const before = await x.agent.propose('فتح ليا zorblaxium');                                        // n'existe pas encore
  assert.ok(!before.steps || !before.steps.some(s => s.action === 'resource.open'), 'rien à ouvrir avant la création');
  assert.notEqual(before.status, 'success');
  await x.DB.put('folders', { projectId: 'P1', name: 'Zorblaxium Quantique', parentId: null });      // création dynamique
  const r = await x.agent.propose('فتح ليا zorblaxium');
  assert.equal(r.status, 'verified', JSON.stringify(r)); assert.equal(r.steps[0].action, 'resource.open'); assert.ok(x.ran.some(a => a[1] && a[1].resultType === 'folder' && a[1].resultId === x.st.folders[0].id), 'ouverture directe du dossier');
});
test('Documents : catégorie « Procédures » retrouvée (même vide) et ouverte directement', async () => {
  const x = await setup();
  const r = await x.agent.propose('فتح ليا procédure');
  assert.equal(r.status, 'verified', JSON.stringify(r));   assert.equal(x.App.docCat, 'proc'); assert.ok(x.ran.some(a => a[0] === 'open_docs'), 'page Documents ouverte');
});
test('document créé après coup avec un nom inédit : trouvé par la recherche (carte) puis ouvert', async () => {
  const x = await setup();
  await x.DB.put('files', { projectId: 'P1', role: 'doc', docCat: 'proc', name: 'Protocole Glorbinex v2.pdf', mime: 'application/pdf' });
  const s = await x.agent.propose('قلب على glorbinex');
  assert.equal(s.status, 'verified'); assert.equal(s.ui.blocks[0].type, 'cards'); const card = s.ui.blocks[0].items[0];
  assert.equal(card.kind, 'file'); assert.match(card.path, /Documents › Procédures/);
  const o = await x.agent.propose('ouvre glorbinex'); assert.equal(o.status, 'verified'); assert.ok(x.opened.some(a => a[0] === 'file'));
});
test('catégorie / magasin ajouté plus tard (nouveau store IndexedDB) : indexé via le registre de magasins', async () => {
  const x = await setup({ extraStores: ['tableaux'] });
  await x.DB.put('tableaux', { projectId: 'P1', name: 'Registre Topographie Nord' });
  const r = await x.agent.propose('فتح ليا registre topographie');
  assert.equal(r.status, 'verified', JSON.stringify(r)); assert.ok(x.ran.length >= 1, 'ouverture de la page du magasin');
});
test('fournisseur enregistré par un module futur : ressource retrouvée et ouverte par son propre ouvreur', async () => {
  const x = await setup(); let got = null;
  Host.registerProvider({ kind: 'workflow', section: 'ptools', collect: async () => [{ kind: 'workflow', rid: 'w1', title: 'Circuit validation Xylophone', path: 'Workflows' }], open: async rid => { got = rid; return { ok: true }; } });
  const r = await x.agent.propose('open xylophone'); assert.equal(r.status, 'verified', JSON.stringify(r)); assert.equal(got, 'w1');
});
test('ambiguïté : plusieurs ressources proches → choix proposés, rien d’ouvert', async () => {
  const x = await setup();
  await x.DB.put('files', { projectId: 'P1', role: 'doc', docCat: 'proc', name: 'Procédure Alpha.pdf' });
  await x.DB.put('files', { projectId: 'P1', role: 'doc', docCat: 'proc', name: 'Procédure Bravo.pdf' });
  const r = await x.agent.propose('ouvre procédure');
  assert.equal(r.status, 'clarify'); assert.ok(r.choices.length >= 2); assert.equal(x.opened.length, 0);
});
test('aucun résultat : réponse honnête, jamais de redirection vers Plans ni Suivi technique', async () => {
  const x = await setup();
  const r = await x.agent.propose('فتح ليا qwertyzxcv'); assert.ok(!(r.steps || []).some(s => s.action === 'nav.section'), JSON.stringify(r)); assert.equal(x.opened.length, 0);
});
test('isolation : ressource d’un autre projet non autorisé / section non autorisée → introuvable', async () => {
  const x = await setup({ allowed: ['P1'], sections: ['plans'] });
  await x.DB.put('folders', { projectId: 'P2', name: 'Dossier Secret Vexilon' });
  await x.DB.put('files', { projectId: 'P1', role: 'doc', docCat: 'proc', name: 'Interne Vexilon.pdf' });
  const r = await x.agent.propose('فتح ليا vexilon'); assert.ok(!(r.steps || []).some(s => s.action === 'resource.open' && s.args.kind === 'file' || s.args.kind === 'folder' && s.args.rid)); assert.equal(x.opened.length, 0);
});
test('mise à jour automatique de l’index : modification et suppression prises en compte sans réindexation manuelle', async () => {
  const x = await setup();
  const f = await x.DB.put('folders', { projectId: 'P1', name: 'Premier Nom Kratolix' }); await x.agent.propose('ouvre kratolix');
  f.name = 'Deuxieme Nom Brontavex'; await x.DB.put('folders', f);
  const r2 = await x.agent.propose('فتح ليا brontavex'); assert.equal(r2.status, 'verified');
  await x.DB.del('folders', f.id); x.opened.length = 0;
  const r3 = await x.agent.propose('فتح ليا brontavex'); assert.notEqual(r3.status, 'verified'); assert.equal(x.opened.length, 0);
});
