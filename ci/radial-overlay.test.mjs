// 1.0.376 : radial épuré (ni grille ni cercles pointillés), « Tableaux » affiché DANS le radial principal (overlay) avec retour
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), www = path.resolve(here, '../www');
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright')); }
const fails = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails.push(m); };
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 820, height: 1180 } });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${fs.readFileSync(path.join(www, 'css/quantum-glass.css'), 'utf8')}</style></head><body style="background:#060811"><div id="h"></div></body></html>`);
await p.addScriptTag({ content: fs.readFileSync(path.join(www, 'js/quantum-nav.js'), 'utf8') + '\nwindow.QuantumNav = QuantumNav;' });
await p.evaluate(() => {
  const icon = () => '<svg class="i" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/></svg>';
  window.__opened = [];
  QuantumNav.mount(document.getElementById('h'), { title: 'Service Qualité', icon, accent: '#a78bfa', open: id => window.__opened.push('base:' + id),
    nodes: [{ id: 'a', label: 'Administratif', picture: 'x' }, { id: 'c', label: 'Commun', picture: 'x' }, { id: 't', label: 'Terrain', picture: 'x' }] });
});
ok(!(await p.$('.qg-ring')) && !(await p.$('.qg-gridline')), 'radial : plus de cercles pointillés ni de grille');
ok(!!(await p.$('.qg-halo')), 'radial : halo doux derrière les catégories');
const base = await p.$$eval('.qg-node .qg-label', e => e.map(x => x.textContent).join(','));
ok(base === 'Administratif,Commun,Terrain', 'racine d\'origine (' + base + ')');
const done = await p.evaluate(() => QuantumNav.overlay({ title: 'Tableaux', open: id => window.__opened.push('tb:' + id), nodes: [{ id: 'alerts', label: 'Alertes', stat: 4, picture: 'x' }, { id: 'photos', label: 'Photos', stat: 9, picture: 'x' }] }));
ok(done === true, 'overlay : accepté par le radial de la page');
const ov = await p.$$eval('.qg-node .qg-label', e => e.map(x => x.textContent).join(','));
ok(ov === 'Alertes,Photos', 'overlay : le même radial affiche les catégories des alertes (' + ov + ')');
ok(await p.$eval('.qg-back', e => !e.disabled), 'overlay : flèche retour active');
await p.locator('.qg-node[data-n=photos]').click();
ok((await p.evaluate(() => window.__opened)).join() === 'tb:photos', 'overlay : un toucher ouvre le tableau (pas la racine d\'origine)');
await p.locator('.qg-back').click();
const back = await p.$$eval('.qg-node .qg-label', e => e.map(x => x.textContent).join(','));
ok(back === 'Administratif,Commun,Terrain', 'retour : le radial d\'origine est restauré (' + back + ')');
await p.locator('.qg-node[data-n=t]').click();
ok((await p.evaluate(() => window.__opened)).join() === 'tb:photos,base:t', 'après retour : les destinations d\'origine fonctionnent');
await p.evaluate(() => { document.getElementById('h').innerHTML = '<div class="fullpage"><div id="g"></div></div>'; QuantumNav.mount(document.getElementById('g'), { title: 'x', icon: () => '', nodes: [{ id: 'z', label: 'Z', picture: 'x' }], open() {} }); });
ok(await p.evaluate(() => QuantumNav.overlay({ title: 'T', nodes: [], open() {} })) === false, 'overlay : ignoré dans une page plein écran (repli page entière)');
ok(!errs.length, 'aucune erreur JS ' + errs.join('|'));
await b.close(); if (fails.length) { console.log('ECHEC', fails.length); process.exit(1); } console.log('Radial overlay OK');
