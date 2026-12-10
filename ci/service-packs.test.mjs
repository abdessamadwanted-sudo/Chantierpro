// 1.0.376 : packs (service ouvert / fermé) et projets par service (anciens projets = Qualité, filtre après choix explicite)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const dock = fs.readFileSync(new URL('../www/js/service-dock.js', import.meta.url), 'utf8');
const mk = () => { const store = {}; const sb = { document: { querySelector() { return null; }, querySelectorAll() { return []; } }, console,
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } } };
  sb.window = sb; vm.createContext(sb); vm.runInContext(dock, sb); return sb; };

test('packs : tout est ouvert par défaut', () => {
  const sb = mk(); assert.ok(['qual', 'travaux', 'hse', 'fin'].every(k => sb.ServicePacks.isOpen(k)));
});
test('packs : un service fermé (alias compris) est signalé par un cadenas dans le menu', () => {
  const sb = mk(); sb.localStorage.setItem('st.svc.locked', '["finance"]');
  assert.equal(sb.ServicePacks.isOpen('fin'), false, 'alias finance = fin');
  const html = sb.CompactGlassServiceDock.barHTML([{ key: 'qual' }, { key: 'fin' }, { key: 'hse' }], 'qual');
  assert.match(html, /data-hsvc="fin"[^>]*data-locked="1"/); assert.match(html, /h2-lk/);
  assert.ok(!/data-hsvc="hse"[^>]*data-locked/.test(html), 'les autres restent ouverts');
});
test('packs : valeur illisible = tout ouvert', () => {
  const sb = mk(); sb.localStorage.setItem('st.svc.locked', '{pas du json'); assert.equal(sb.ServicePacks.isOpen('qual'), true);
});

const src = fs.readFileSync(new URL('../www/js/siteteam.js', import.meta.url), 'utf8');
const seg = src.slice(src.indexOf('const activeServiceKey'), src.indexOf('const prefSeen'));
const build = (services, chosen) => { const sb = mk(); const ctx = { ServiceRegistry: sb.ServiceRegistry, homeServices: () => services.map(key => ({ key })), homeServiceChosen: () => chosen };
  vm.createContext(ctx); vm.runInContext(seg + '\nglobalThis.__f = { activeServiceKey, projectService, filterByService };', ctx); return ctx.__f; };
const P = [{ id: 1 }, { id: 2, service: 'travaux' }, { id: 3, service: 'hse' }, { id: 4, service: 'sq' }];
test('projets : les anciens projets (sans service) sont lus comme Qualité ; alias reconnus', () => {
  const f = build(['qual', 'travaux', 'hse'], '');
  assert.equal(f.projectService(P[0]), 'qual'); assert.equal(f.projectService(P[3]), 'qual'); assert.equal(f.projectService(P[1]), 'travaux');
});
test('projets : sans Qualité dans l\'entreprise, les anciens projets vont au premier service', () => {
  assert.equal(build(['travaux', 'hse'], '').projectService(P[0]), 'travaux');
});
test('filtre : aucun filtre tant que le service n\'a pas été choisi explicitement, ni avec un seul service', () => {
  assert.equal(build(['qual', 'travaux'], '').filterByService(P).length, 4);
  assert.equal(build(['qual'], 'qual').filterByService(P).length, 4);
});
test('filtre : après un choix, seulement les projets de ce service', () => {
  assert.deepEqual(build(['qual', 'travaux', 'hse'], 'qual').filterByService(P).map(p => p.id), [1, 4]);
  assert.deepEqual(build(['qual', 'travaux', 'hse'], 'travaux').filterByService(P).map(p => p.id), [2]);
  assert.deepEqual(build(['qual', 'travaux', 'hse'], 'hse').filterByService(P).map(p => p.id), [3]);
});
test('création : le projet prend le service actif (choisi, sinon le premier affiché)', () => {
  assert.equal(build(['qual', 'travaux'], 'travaux').activeServiceKey(), 'travaux');
  assert.equal(build(['travaux', 'qual'], '').activeServiceKey(), 'travaux');
  assert.equal(build([], '').activeServiceKey(), '');
});
