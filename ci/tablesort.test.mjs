// V7 — tri d'affichage : pur (ordre) ; le tri DOM est couvert par ci/qdossier-ui.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const { order } = createRequire(import.meta.url)('../www/js/tablesort.js');
const R = [
  { i: 0, zone: '2', niv: 'R+1', el: 'Poteau P10', st: 'ok' },
  { i: 1, zone: '10', niv: 'RDC', el: 'Poteau P2', st: 'reserve' },
  { i: 2, zone: '', niv: '', el: '', st: 'pending', empty: true },
  { i: 3, zone: '1', niv: 'Fondations', el: 'Voile V1', st: 'pending' },
];
const NIV = ['Fondations', 'SSL', 'Mezz', 'RDC', 'R+1'];
test('zone : tri naturel (2 < 10), ligne vide toujours en dernier, descendant aussi', () => {
  assert.deepEqual(order(R, 'zone', 1), [3, 0, 1, 2]); assert.deepEqual(order(R, 'zone', -1), [1, 0, 3, 2]);
});
test('niveau : ordre du bâtiment (Fondations → RDC → R+1), pas alphabétique', () => assert.deepEqual(order(R, 'niv', 1, NIV), [3, 1, 0, 2]));
test('statut : Réserve, Attente, (En cours), Validé', () => assert.deepEqual(order(R, 'st', 1), [1, 3, 0, 2]));
test('élément : naturel (P2 < P10) ; tri stable à égalité', () => { assert.deepEqual(order(R, 'el', 1), [1, 0, 3, 2]); assert.deepEqual(order([{ i: 5, zone: 'A' }, { i: 6, zone: 'A' }, { i: 7, zone: 'A' }], 'zone', 1), [5, 6, 7]); });
test('ne modifie pas le tableau d’origine', () => { const c = JSON.stringify(R); order(R, 'zone', -1); assert.equal(JSON.stringify(R), c); });

test('câblage : reception.js branche le tri, index.html charge le module avant reception.js', async () => {
  const fs = await import('node:fs'), src = fs.readFileSync(new URL('../www/js/reception.js', import.meta.url), 'utf8'), html = fs.readFileSync(new URL('../www/index.html', import.meta.url), 'utf8');
  assert.match(src, /TableSort\.attach\(\$\('table\.rec', el\), recSort, NIVEAUX\)/);
  assert.ok(html.indexOf('js/tablesort.js') > 0 && html.indexOf('js/tablesort.js') < html.indexOf('js/reception.js'));
});
