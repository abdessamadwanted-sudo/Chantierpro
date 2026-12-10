// 1.0.378 : miniatures de plans (raison d'échec, repli PDF, nouvelle tentative) et styles sobres
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const r = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ui = r('www/js/ui.js'), app = r('www/js/app.js'), css = r('www/css/quantum-glass.css');
test('Thumbs : raison exposée et repli sur le PDF', () => {
  assert.match(ui, /data-thumb2|thumb2/); assert.match(ui, /dataset\.why/); assert.match(ui, /no-thumb/);
  assert.match(ui, /export|return \{ get, fill, drop, why \}/);
});
test('Plans : la tuile transmet pdfFileId en repli', () => assert.match(app, /data-thumb2=/));
test('CSS : raison affichée, panneau sombre, couleur de niveau unique', () => {
  assert.match(css, /no-thumb::after[\s\S]*attr\(data-why\)/);
  assert.match(css, /\.fcard \.fbody \{ background: transparent !important/);
  assert.match(css, /\.plv-mi \{ --fc: #7f93c4 !important/);
});
