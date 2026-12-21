// Version ordinateur (PWA) : manifeste valide, service worker présent, icônes réelles, enregistrement limité au navigateur.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
const W = path.resolve(import.meta.dirname, '../www'), read = f => fs.readFileSync(path.join(W, f), 'utf8');
test('manifeste PWA', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.short_name, 'SiteTeam'); assert.equal(m.display, 'standalone'); assert.ok(m.start_url);
  for (const sz of ['192x192', '512x512']) { const ic = m.icons.find(i => i.sizes === sz); assert.ok(ic, 'icône ' + sz); assert.ok(fs.statSync(path.join(W, ic.src)).size > 1000, ic.src); }
});
test('index.html : manifeste lié, service worker hors application Android', () => {
  const h = read('index.html'); assert.match(h, /rel="manifest" href="manifest\.webmanifest"/);
  assert.match(h, /isNativePlatform/); assert.match(h, /serviceWorker\.register\('sw\.js'\)/); assert.match(h, /location\.protocol === 'https:'/);
});
test('service worker : réseau d\'abord, ne touche que la même origine en GET', () => {
  const s = read('sw.js'); assert.match(s, /r\.method !== 'GET'/); assert.match(s, /u\.origin !== location\.origin/); assert.match(s, /fetch\(r\)/);
});
