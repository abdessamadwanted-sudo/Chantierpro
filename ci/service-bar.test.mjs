// Barre des services de l'accueil (1.0.374) : rendu, sélection, échappement, cibles tactiles (CSS)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const code = fs.readFileSync(new URL('../www/js/service-dock.js', import.meta.url), 'utf8');
const sandbox = { document: { querySelector() { return null; }, querySelectorAll() { return []; } }, console };
sandbox.window = sandbox; vm.createContext(sandbox); vm.runInContext(code, sandbox);
const D = sandbox.CompactGlassServiceDock, R = sandbox.ServiceRegistry;

test('barHTML : un bouton par service, le service actif est marqué', () => {
  const html = D.barHTML([{ key: 'qual' }, { key: 'travaux' }, { key: 'hse' }], 'travaux');
  assert.equal((html.match(/data-hsvc=/g) || []).length, 3);
  assert.match(html, /data-hsvc="travaux" aria-pressed="true"/);
  assert.match(html, /data-hsvc="qual" aria-pressed="false"/);
  assert.match(html, /<svg/);
});
test('barHTML : libellés échappés', () => {
  const html = D.barHTML([{ key: 'hse', label: '<img onerror=x>' }], '');
  assert.ok(!html.includes('<img'));
  assert.match(html, /&lt;img/);
});
test('registre : les clés TM de l\'accueil se résolvent (qualite, etudes)', () => {
  assert.equal(R.resolve('qualite').key, 'qual');
  assert.equal(R.resolve('etudes').key, 'bet');
  assert.equal(R.resolve('travaux').key, 'travaux');
});
test('CSS : cibles tactiles ≥ 44 px pour la barre des services et la rangée +/🔔', () => {
  const css = fs.readFileSync(new URL('../www/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.h2-svc \{[^}]*min-height: 44px/);
  const qg = fs.readFileSync(new URL('../www/css/quantum-glass.css', import.meta.url), 'utf8');
  assert.match(qg, /\.qg-actrow \.qg-pill \{ width: 44px; min-width: 44px; height: 44px/);
});
