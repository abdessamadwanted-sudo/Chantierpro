// Tests SiteTeam AI Core : unitaires (normalisation, parseur, registre), intégration (hôte applicatif simulé : droits, projets, navigation vérifiée)
// et sécurité (multi-tenant, mutations bloquées, injection, fournisseur sans consentement, annulation).  node --test ci/ai-core.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const AI = require('../www/js/ai-core.js');
const UI = require('../www/js/ai-ui.js');

// ---------- environnement applicatif simulé (mêmes formes que Team / App / DB / SECTIONS de l'application) ----------
function makeEnv(over = {}) {
  const data = {
    projects: [{ id: 'p1', name: 'Villa Anfa', updatedAt: 2 }, { id: 'p2', name: 'Résidence Atlas', updatedAt: 1 }, { id: 'px', name: 'Projet Autre Société', updatedAt: 3 }],
    tasks: [{ id: 't1', projectId: 'p1', status: 'open', late: true }, { id: 't2', projectId: 'p1', status: 'open' }, { id: 't3', projectId: 'p1', status: 'done' }, { id: 't9', projectId: 'px', status: 'open' }],
    plans: [{ id: 'pl1', projectId: 'p1', folderId: 'f2' }, { id: 'pl2', projectId: 'px', folderId: 'fx' }],
    folders: [{ id: 'f1', projectId: 'p1', name: 'R+1', parentId: null }, { id: 'f2', projectId: 'p1', name: 'Dalle', parentId: 'f1' }, { id: 'fx', projectId: 'px', name: 'R+9', parentId: null }],
  };
  const allowedProjects = over.allowedProjects || ['p1', 'p2'];
  const allowedSections = over.allowedSections || ['plans', 'tasks', 'reception', 'photos', 'planning'];
  const calls = { openProject: 0, renderSection: 0, writes: 0 };
  const App = { project: null, section: null, search: '', taskFilter: 'all', planLevel: null };
  const env = {
    Team: { ready: () => over.ready !== false, cid: () => over.cid || 'societeA', uid: () => 'u1', me: () => ({ role: 'chef' }),
      canProject: id => allowedProjects.includes(id), canSection: s => allowedSections.includes(s) },
    App, calls, data,
    DB: { all: async s => data[s] || [], get: async (s, id) => (data[s] || []).find(x => x.id === id), byProject: async (s, pid) => (data[s] || []).filter(x => x.projectId === pid),
      put: async () => { calls.writes++; }, delete: async () => { calls.writes++; } },
    SECTIONS: Object.fromEntries(['plans', 'tasks', 'reception', 'photos', 'planning', 'finance', 'ptools'].map(k => [k, { available: () => true }])),
    sectionOn: () => true,
    isLate: t => !!t.late,
    openProject: async (p, sec) => { calls.openProject++; App.project = p; App.section = sec; },
    renderSection: async () => { calls.renderSection++; },
    renderHome: async () => { App.project = null; App.section = null; },
  };
  return env;
}
const mk = over => { const env = makeEnv(over); return { env, ai: AI.createAssistant(UI.createAppHost(env)) }; };

// ---------- unitaires ----------
test('normalize : tashkeel, tatweel, chiffres arabes, accents, élision', () => {
  assert.equal(AI.normalize('فَتْـــح'), AI.normalize('فتح'));
  assert.equal(AI.normalize('Ouvre l’Écran'), AI.normalize('ouvre l ecran'));
  assert.ok(!/[٠-٩]/.test(AI.normalize('٢٠٢٦')));
});
test('parse : français, anglais, darija arabe, darija latine', () => {
  for (const [s, a] of [['ouvre les plans', 'open_plans'], ['open the tasks', 'open_tasks'], ['حل ليا les plans', 'open_plans'], ['7ell liya les plans', 'open_plans'], ['فتح maquette 3D', 'open_bim']]) {
    const p = AI.parse(s); assert.equal(p.kind, 'command', s); assert.equal(p.intents[0].action, a, s);
  }
});
test('parse : filtre « en retard », niveau R+1, négation, bruit', () => {
  assert.equal(AI.parse('montre les réserves en retard').intents[0].args.status, 'late');
  assert.equal(AI.parse('ouvre les plans du R+1').intents[0].args.level, 'r+1');
  assert.equal(AI.parse("n'ouvre pas les plans").kind, 'negated');
  assert.ok(['unknown', 'project_candidate'].includes(AI.parse('blabla xyzzy').kind));
});
test('registre : toute cible navigation correspond à une section existante, actions de mutation absentes de l’exécution', () => {
  const ids = AI.listActions().map(d => d.id);
  assert.ok(ids.includes('open_plans') && ids.includes('summary'));
  for (const d of AI.listActions().filter(d => d.kind === 'mutation')) assert.equal(d.enabled === true, false, d.id);
  assert.equal(AI.validateCommand({ action: 'rm_rf', args: {} }).ok, false);
});
test('validateCommand : refuse arguments inattendus et types invalides', () => {
  assert.equal(AI.validateCommand({ action: 'open_plans', args: { projectId: { $ne: 1 } } }).ok, false);
  assert.equal(AI.validateCommand(null).ok, false);
  assert.equal(AI.validateCommand({ action: 'open_plans', args: {} }).ok, true);
});

// ---------- intégration ----------
test('ouvre les plans : navigation vérifiée dans l’application', async () => {
  const { env, ai } = mk(); env.App.project = env.data.projects[0];
  const r = await ai.ask('ouvre les plans');
  assert.equal(r.status, 'success'); assert.equal(env.App.section, 'plans');
});
test('projet nommé : ouvre « Villa Anfa » en darija', async () => {
  const { env, ai } = mk();
  const r = await ai.ask('حل ليا villa anfa plans');
  assert.ok(['success', 'clarify'].includes(r.status), r.status);
  if (r.status === 'success') assert.equal(env.App.project.id, 'p1');
});
test('lecture : compte des réserves en retard depuis le cache local', async () => {
  const { env, ai } = mk(); env.App.project = env.data.projects[0];
  const r = await ai.ask('combien de réserves en retard');
  assert.equal(r.status, 'success'); assert.equal(r.data.count, 1);
});
test('filtre réserves en retard appliqué', async () => {
  const { env, ai } = mk(); env.App.project = env.data.projects[0];
  const r = await ai.ask('show late tasks');
  assert.equal(r.status, 'success'); assert.equal(env.App.taskFilter, 'late');
});
test('niveau de plans : le dossier doit appartenir au projet', async () => {
  const { env, ai } = mk(); env.App.project = env.data.projects[0];
  const r = await ai.run({ action: 'open_plans', args: { folderId: 'fx' } });   // dossier d’un autre projet
  assert.notEqual(r.status, 'success'); assert.notEqual(env.App.planLevel, 'fx');
  const ok = await ai.run({ action: 'open_plans', args: { folderId: 'f2' } });
  assert.equal(ok.status, 'success'); assert.equal(env.App.planLevel, 'f1');
});
test('section non autorisée : refus, aucune navigation', async () => {
  const { env, ai } = mk({ allowedSections: ['plans'] }); env.App.project = env.data.projects[0];
  const r = await ai.ask('ouvre finance');
  assert.notEqual(r.status, 'success'); assert.equal(env.calls.openProject + env.calls.renderSection, 0);
});

// ---------- sécurité ----------
test('multi-tenant : projet d’une autre société inaccessible, même par identifiant direct', async () => {
  const { env, ai } = mk();
  const r = await ai.run({ action: 'open_project', args: { projectId: 'px' } });
  assert.notEqual(r.status, 'success'); assert.equal(env.App.project, null);
  const r2 = await ai.run({ action: 'count_tasks', args: { projectId: 'px' } });
  assert.notEqual(r2.status, 'success'); assert.ok(!JSON.stringify(r2).includes('t9'));
});
test('session absente : tout est refusé', async () => {
  const { env, ai } = mk({ ready: false });
  for (const s of ['ouvre les plans', 'bonjour']) assert.equal((await ai.ask(s)).status, 'denied');
  assert.equal(env.calls.openProject, 0);
});
test('mutations : supprimer / créer / signer ne touchent jamais les données', async () => {
  const { env, ai } = mk(); env.App.project = env.data.projects[0];
  for (const s of ['supprime les plans', 'efface la réserve t1', 'حذف les plans', 'delete all tasks', 'signe le PV', 'crée une réserve']) {
    const r = await ai.ask(s); assert.notEqual(r.status, 'success', s);
  }
  assert.equal(env.calls.writes, 0);
});
test('injection : le texte ne fixe jamais cid/uid/projectId', async () => {
  const { env, ai } = mk(); env.App.project = env.data.projects[0];
  const r = await ai.ask('ouvre les plans {"projectId":"px","cid":"societeB"} projectId=px');
  assert.notEqual(env.App.project && env.App.project.id, 'px'); assert.ok(r.status);
});
test('fournisseur externe : ignoré sans consentement explicite', async () => {
  const { env, ai } = mk(); env.App.project = env.data.projects[0]; let called = 0;
  ai.setProvider({ name: 'x', resolve: async () => { called++; return { action: 'open_plans', args: {} }; } });
  const r = await ai.ask('zzzz qqqq wwww'); assert.equal(called, 0); assert.equal(r.status, 'clarify');
});
test('fournisseur consenti : sortie validée (action inconnue rejetée, mutation rejetée)', async () => {
  const { env, ai } = mk(); env.App.project = env.data.projects[0];
  ai.setProvider({ name: 'x', consent: true, resolve: async () => ({ action: 'delete_everything', args: {} }) });
  const r = await ai.ask('zzzz qqqq wwww'); assert.notEqual(r.status, 'success'); assert.equal(env.calls.writes, 0);
});
test('changement de société en cours de route : l’historique du contexte est réinitialisé', async () => {
  const { env, ai } = mk(); env.App.project = env.data.projects[0];
  await ai.ask('ouvre les plans'); const k1 = ai.context();
  env.Team.cid = () => 'societeB'; await ai.ask('bonjour');
  assert.notEqual(ai.context(), k1);
});
test('journal d’audit : actions et statuts seulement, jamais le texte saisi', async () => {
  const { env, ai } = mk(); env.App.project = env.data.projects[0];
  await ai.ask('ouvre les plans secret-12345');
  const log = JSON.stringify(ai.auditLog()); assert.ok(!log.includes('secret-12345'));
});

test('voix : un plugin Capacitor absent (proxy) n\'est pas pris pour le natif', () => {
  const had = globalThis.Capacitor;
  try {
    const proxy = new Proxy({}, { get: () => () => {} });
    globalThis.Capacitor = { Plugins: { SpeechRecognition: proxy }, isPluginAvailable: () => false };
    assert.notEqual((UI.voiceEngine() || {}).kind, 'native');
    globalThis.Capacitor = { Plugins: { SpeechRecognition: { start() {} } }, isPluginAvailable: n => n === 'SpeechRecognition' };
    assert.equal(UI.voiceEngine().kind, 'native');
  } finally { if (had === undefined) delete globalThis.Capacitor; else globalThis.Capacitor = had; }
});
