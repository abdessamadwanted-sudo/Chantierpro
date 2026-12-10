// Tableaux en radial (1.0.374) : catégories avec type + chiffre, ouverture par toucher, vue Liste, nœuds lisibles
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), www = path.resolve(here, '../www');
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright')); }
const fails = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails.push(m); };
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 360, height: 760 } });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.setContent(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${fs.readFileSync(path.join(www, 'css/quantum-glass.css'), 'utf8')}</style></head><body style="background:#060811"><div id="h"></div></body></html>`);
await p.addScriptTag({ content: fs.readFileSync(path.join(www, 'js/quantum-nav.js'), 'utf8') + '\nwindow.QuantumNav = QuantumNav;' });
await p.evaluate(() => {
  const icon = n => '<svg class="i" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/></svg>';
  window.__opened = [];
  QuantumNav.mount(document.getElementById('h'), { title: 'Tableaux', icon, accent: '#42e4ff', open: id => window.__opened.push(id),
    nodes: [{ id: 'alerts', label: 'Alertes', hint: 'Retards et échéances proches', stat: 7, late: { n: 3, days: 12 }, picture: 'a' }, { id: 'points', label: "Points d'intérêt", hint: 'Tous les points', stat: 9, picture: 'p' },
      { id: 'photos', label: 'Photos', hint: 'Par niveau et par lot', stat: 31, picture: 'c' }, { id: 'anom', label: 'Anomalies', hint: 'Réserves et anomalies', stat: 12, picture: 'a' }, { id: 'due', label: 'Échéances', hint: 'Tableau', stat: '', picture: 'd' }] });
});
const stats = await p.$$eval('.qg-stat-t', e => e.map(x => x.textContent));
ok(JSON.stringify(stats) === JSON.stringify(['7', '9', '31', '12']), 'radial : pastille chiffrée sur chaque catégorie qui a un chiffre (' + stats.join(',') + ')');
const sizes = await p.$$eval('.qg-node .qg-disc', e => e.map(x => x.getBoundingClientRect().width));
ok(sizes.length === 5 && sizes.every(w => w >= 52), 'radial : nœuds lisibles (≥ 52 px de diamètre à 360 px de large) : ' + sizes.map(Math.round).join('/'));
const lates = await p.$$eval('.qg-late-t', e => e.map(x => x.textContent));
ok(lates.length === 1 && lates[0] === 'Retard 3 · 12 j', 'radial : retard (nombre · jours) en petit sous la catégorie (' + lates.join('|') + ')');
ok(!(await p.$('.qg-views')), 'plus de sélecteur « Liste / Radial » dans le graphique');
const lbl = await p.$$eval('.qg-node[data-n=points] .qg-label', e => e.map(x => x.textContent).join(' '));
ok(lbl.replace(/\s+/g, ' ') === "Points d'intérêt", 'libellé complet « Points d\'intérêt » (' + lbl + ')');
await p.locator('.qg-node[data-n=photos]').click();
ok((await p.evaluate(() => window.__opened)).join() === 'photos', 'radial : un toucher ouvre la catégorie (photos)');
ok(await p.evaluate(() => QuantumNav.getView()) === 'radial', 'affichage par défaut : radial');
await p.evaluate(() => QuantumNav.setView('list'));
ok(await p.evaluate(() => QuantumNav.getView()) === 'list' && !!(await p.$('.qg-list')) && !(await p.$('.qg-radial')), 'réglage : Liste appliquée en direct et mémorisée');
const rows = await p.$$eval('.qg-card', e => e.map(x => [x.querySelector('strong').textContent, (x.querySelector('small') || {}).textContent || '', (x.querySelector('.qg-stat') || {}).textContent || '']));
ok(rows.length === 5 && rows[0][2] === '7' && rows[0][1].startsWith('Retards et échéances proches') && rows[4][2] === '', 'liste : type + sous-titre + chiffre par ligne');
const h = await p.$$eval('.qg-card', e => Math.min(...e.map(x => x.getBoundingClientRect().height)));
ok(h >= 44, 'liste : lignes ≥ 44 px (' + Math.round(h) + ')');
ok(!errs.length, 'aucune erreur JS ' + errs.join('|'));
await b.close(); if (fails.length) { console.log('ECHEC', fails.length); process.exit(1); } console.log('Tableaux radial OK');
