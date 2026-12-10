// Barre des services de l'accueil (1.0.374) : rendu, sélection, échappement, cibles tactiles (CSS)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const code = fs.readFileSync(new URL('../www/js/service-dock.js', import.meta.url), 'utf8');
const sandbox = { document: { querySelector() { return null; }, querySelectorAll() { return []; } }, console };
sandbox.window = sandbox; vm.createContext(sandbox); vm.runInContext(code, sandbox);
const D = sandbox.CompactGlassServiceDock, R = sandbox.ServiceRegistry;

test('barHTML compact : seul le service actif est affiché, les autres sont dans un menu', () => {
  const html = D.barHTML([{ key: 'qual' }, { key: 'travaux' }, { key: 'hse' }], 'travaux');
  assert.match(html, /data-hcur[^>]*aria-expanded="false"[^>]*>.*<span>Travaux<\/span>/s);
  assert.equal((html.match(/data-hsvc=/g) || []).length, 2, 'le menu ne contient que les autres services');
  assert.ok(!/data-hsvc="travaux"/.test(html));
  assert.match(html, /class="h2-svc-menu"[^>]*hidden/);
  assert.match(html, /<svg/);
});
test('barHTML : sans choix, le premier service est actif ; un seul service = pas de menu', () => {
  assert.match(D.barHTML([{ key: 'qual' }, { key: 'hse' }], ''), /<span>Qualité<\/span>/);
  const one = D.barHTML([{ key: 'qual' }], 'qual');
  assert.ok(!one.includes('h2-svc-menu') && !one.includes('h2-svc-chev'));
  assert.equal(D.barHTML([], ''), '');
  // sans choix explicite (3e argument false) : le menu propose aussi le service affiché, pour pouvoir le confirmer
  assert.equal((D.barHTML([{ key: 'qual' }, { key: 'hse' }], 'qual', false).match(/data-hsvc=/g) || []).length, 2);
});
test('barHTML : libellés échappés', () => {
  const html = D.barHTML([{ key: 'hse', label: '<img onerror=x>' }], 'hse');
  assert.ok(!html.includes('<img'));
  assert.match(html, /&lt;img/);
});
test('registre : les clés TM de l\'accueil se résolvent (qualite, etudes)', () => {
  assert.equal(R.resolve('qualite').key, 'qual');
  assert.equal(R.resolve('etudes').key, 'bet');
  assert.equal(R.resolve('travaux').key, 'travaux');
});
test('CSS : cibles tactiles ≥ 44 px pour la barre des services et la rangée unique', () => {
  const css = fs.readFileSync(new URL('../www/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.h2-svc \{[^}]*min-height: 44px/);
  const qg = fs.readFileSync(new URL('../www/css/quantum-glass.css', import.meta.url), 'utf8');
  assert.match(qg, /\.qg \.qg-navrow \.qg-pill \{ width: 42px; min-width: 42px; height: 44px/);
});
