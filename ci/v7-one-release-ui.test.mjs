// V7 One Release — tableau compact 5 groupes, barre inférieure (+ · zoom 75–125 %), import Excel/CSV, Quality Matrix 360° :
// écran réel (openReceptionDay) dans Chromium à 360 / 390 / 412 px et en paysage, avec les feuilles de style de production.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), www = path.resolve(here, '../www'), req = createRequire(import.meta.url);
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = req(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright')); }
const out = path.resolve(here, '../ci-out/v7'); fs.mkdirSync(out, { recursive: true });
const fails = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails.push(m); };
const harness = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${fs.readFileSync(path.join(www, 'styles.css'), 'utf8')}</style><style>${fs.readFileSync(path.join(www, 'css/quantum-glass.css'), 'utf8')}</style></head><body><div id="sheet-root"></div><div id="toast"></div><div id="app"></div></body></html>`;
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') { s.setHeader('content-type', 'text/html'); return s.end(harness); }
  const f = path.join(www, u); if (f.startsWith(www) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.setHeader('content-type', u.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); return s.end(fs.readFileSync(f)); }
  s.statusCode = 404; s.end();
});
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port + '/';
const b = await chromium.launch();
const SCRIPTS = ['js/ui.js', 'js/db.js', 'js/overlay.js', 'vendor/fflate.min.js', 'js/qzip.js', 'js/qdossier.js', 'js/qxlsx.js', 'js/qreport.js', 'js/tablesort.js', 'js/qmatrix.js', 'js/qimport.js', 'js/reception.js'];
async function page(w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(base);
  await p.addScriptTag({ content: 'window.loadScript=src=>new Promise((res,rej)=>{const s=document.createElement("script");s.src=src;s.onload=res;s.onerror=()=>rej(new Error(src));document.head.appendChild(s);});' });
  for (const f of SCRIPTS) { if (fs.existsSync(path.join(www, f))) await p.addScriptTag({ url: base + f }); }
  await p.evaluate(async () => {
    localStorage.clear();
    const pr = await DB.put('projects', { name: 'Projet de recette V7' });
    const rows = [
      { id: 'a', zone: '12', niv: 'R+6', partie: 'A', element: 'Plancher R6 entre D3-D4 avec un nom d’ouvrage très long pour tester le retour à la ligne', status: 'ok', pvRecu: true, pvFiles: ['f1', 'f2', 'f3'], implFiles: ['i1', 'i2'], topoFiles: ['t1', 't2'], laboFiles: ['l1'], docMeta: { t1: { sub: 'coffrage' }, t2: { sub: 'coffrage' }, l1: { pid: 'p1', age: '7J' } }, prelev: { p1: { lot: 'L1', date: '2026-12-01' }, p2: { lot: 'L2', date: '2026-12-08' } }, photoIds: [], retourIds: [] },
      { id: 'b', zone: '', niv: 'R+6', element: 'Crémaillère sup. axe C21', status: 'reserve', reserve: { motif: 'cales' }, photoIds: [], retourIds: [] },
      { id: 'c', zone: '11', niv: '', element: 'Voile CR39 axe C15-C16', status: 'pending', photoIds: [], retourIds: [] },
      { id: 'd', zone: '11', niv: 'R+5', element: 'Corbeau CR25', status: 'pending', repFrom: 'x', photoIds: [], retourIds: [] },
      ...Array.from({ length: 10 }, (_, i) => ({ id: 'n' + i, zone: '12', niv: 'R+6', element: 'Poteau P' + (i + 1), status: 'pending', photoIds: [], retourIds: [] }))];
    const day = await DB.put('receptions', { projectId: pr.id, date: '2026-12-10', type: 'Ferraillage', rows, noCarry: true });
    window.__ids = { pid: pr.id, did: day.id };
    window.carryPending = async () => 0; window.loadFiles = async () => [];
    window.__files = []; window.pickFiles = async () => window.__files.shift() || [];
  });
  return { p, ctx, errs };
}
const openDay = p => p.evaluate(async () => { const d = await DB.get('receptions', __ids.did); window.__dayP = openReceptionDay(d); await new Promise(r => setTimeout(r, 500)); });
const onTop = p => p.evaluate(() => { const sh = [...document.querySelectorAll('.sheet')].pop(), R = sh.getBoundingClientRect(); const e = document.elementFromPoint(R.left + R.width / 2, Math.min(innerHeight - 5, R.top + 40)); return !!(e && e.closest('.sheet') === sh); });
const layout = p => p.evaluate(() => {
  const t = document.querySelector('.fullpage table.rec'), w = document.querySelector('.fullpage .rec-wrap'), bb = document.querySelector('.rec-bbar'), plus = document.querySelector('[data-a=plus]');
  const ths = [...t.querySelectorAll('thead th')], R = x => x.getBoundingClientRect();
  const visible = ths.filter(th => R(th).right <= R(w).right + 1 && R(th).left >= R(w).left - 1).length;
  const tds = [...t.querySelectorAll('tbody tr[data-i]:first-child td')];
  const overlap = tds.some((td, i) => i && R(td).left < R(tds[i - 1]).right - 1);
  const minFont = Math.min(...[...t.querySelectorAll('td.oc b, td.oc small, .vl2 em, .vt-n, .vt-pill, thead th')].map(e => parseFloat(getComputedStyle(e).fontSize) * (parseFloat(getComputedStyle(t).zoom) || 1)));
  const lastRow = t.querySelector('tbody tr[data-i]:last-child'); w.scrollTop = w.scrollHeight; const lr = R(lastRow), br = R(bb);
  return { heads: ths.map(x => x.textContent.trim()), visible, overlap, scrollX: w.scrollWidth > w.clientWidth + 1, minFont, lastVisible: lr.bottom <= br.top + 1, plusTarget: R(plus).width >= 44 && R(plus).height >= 44, plusOverCells: R(plus).top < R(w).bottom - 1 && R(plus).bottom > R(w).top && getComputedStyle(bb).position === 'fixed',
    stickyFirst: getComputedStyle(t.querySelector('tbody td')).position, addTop: !!t.querySelector('[data-a=add],[data-a=paste]'), sum: document.querySelector('.rec-sum').textContent.replace(/\s+/g, ' ').trim(), dateRep: (document.querySelector('.rec-info') || {}).textContent.includes('10/12/2026') };
});
try {
  for (const [w, h] of [[360, 780], [390, 844], [412, 915], [844, 390]]) {
    const { p, ctx, errs } = await page(w, h); await openDay(p);
    const L = await layout(p);
    ok(L.heads.join('|') === 'Ouvrage|Statut|PV|Topo|Labo', `${w}px : cinq groupes (${L.heads.join('|')})`);
    if (w <= 412) ok(L.visible === 5 && !L.scrollX, `${w}px : les 5 colonnes visibles sans défilement horizontal (visibles ${L.visible})`);
    ok(!L.overlap, `${w}px : aucune cellule superposée`);
    ok(L.minFont >= 12, `${w}px : textes du tableau ≥ 12 px (${L.minFont.toFixed(1)})`);
    ok(L.lastVisible, `${w}px : dernière ligne accessible au-dessus de la barre inférieure`);
    ok(L.plusTarget && !L.plusOverCells, `${w}px : bouton + 44 px, hors des cellules`);
    ok(!L.addTop, `${w}px : plus de « Ajouter une ligne / Coller un texte » au-dessus des lignes`);
    if (w === 360) {
      ok(/1 validés/.test(L.sum) && /1 réserves/.test(L.sum) && /11 en attente/.test(L.sum) && /1 reportés/.test(L.sum), 'compteurs : Validé · Réserve · Attente · Reporté séparés (' + L.sum + ')');
      ok(!L.dateRep, 'date non répétée dans le bandeau (déjà dans la barre du haut)');
      await p.screenshot({ path: path.join(out, '01-tableau-360.png') });
      // zoom 75–125 %, pas de 5 %, ajuster à la largeur, mémorisé
      const z = async sel => { await p.click(`.rec-bbar [data-z="${sel}"]`); return p.evaluate(() => [getComputedStyle(document.querySelector('.fullpage')).getPropertyValue('--rz').trim(), document.querySelector('[data-z=v]').textContent, localStorage.getItem('rec.zoom')]); };
      let r = await z('+'); ok(r[1] === '105 %' && Math.abs(+r[0] - 1.05) < .001 && r[2] === '1.050', 'zoom + : 105 % appliqué et mémorisé (' + r.join(' ; ') + ')');
      for (let i = 0; i < 8; i++) r = await z('+'); ok(r[1] === '125 %', 'zoom plafonné à 125 % (' + r[1] + ')');
      await p.screenshot({ path: path.join(out, '02-zoom-125.png') });
      const hit = await p.evaluate(() => { const c = document.querySelector('tbody tr[data-i]:last-child td.st-c'); c.scrollIntoView({ block: 'center' }); { const R = c.getBoundingClientRect(); const e = document.elementFromPoint(R.left + R.width / 2, R.top + R.height / 2); return !!(e && e.closest('td.st-c')); } });
      ok(hit, 'zoom 125 % : zone tactile du statut juste (pas de décalage de hitbox)');
      for (let i = 0; i < 12; i++) r = await z('-'); ok(r[1] === '75 %', 'zoom plancher 75 % (' + r[1] + ')');
      r = await z('v'); ok(r[1] === '100 %', 'retour à 100 %');
      r = await z('fit'); ok(+r[0] <= 1 && +r[0] >= .75, 'Ajuster à la largeur : zoom dans 75–100 % (' + r[1] + ')'); r = await z('v');
      // menu +
      await p.click('[data-a=plus]'); await p.waitForSelector('.sheet .opt');
      const opts = await p.$$eval('.sheet .opt', l => l.map(x => x.textContent.trim()));
      ok(['Ajouter une ligne', 'Coller un texte', 'Importer Excel / CSV'].every(x => opts.some(o => o.startsWith(x))), 'menu + : Ajouter une ligne · Coller un texte · Importer Excel / CSV');
      await p.waitForTimeout(450); ok(await onTop(p), 'menu + au premier plan, au-dessus du tableau figé'); await p.screenshot({ path: path.join(out, '03-menu-plus.png') });
      // import CSV : aperçu, correspondance, rapport d'erreurs, annulation
      await p.evaluate(() => { window.__files.push([new File(['﻿Zone;Niveau;Partie;Désignation\n13;R+7;B;Voile V90\n13;R+7;;\n14;RDC;C;Poteau P90'], 'import.csv', { type: 'text/csv' })]); });
      await p.locator('.sheet .opt', { hasText: 'Importer Excel / CSV' }).click(); await p.waitForSelector('.imp-map');
      const prev = await p.evaluate(() => ({ t: document.querySelector('.imp-prev').textContent, ok: document.querySelector('.sheet [data-a=ok]').textContent, map: [...document.querySelectorAll('[data-m]')].map(s => s.dataset.m + '=' + s.value).join(',') }));
      ok(/2 ouvrage\(s\) à ajouter/.test(prev.t) && /1 ligne\(s\) ignorée\(s\)/.test(prev.t) && /Ligne 3 : Ouvrage vide/.test(prev.t), 'import : aperçu 2 ouvrages, 1 ligne ignorée avec n° de ligne (' + prev.t.slice(0, 120) + ')');
      ok(/zone=0/.test(prev.map) && /niv=1/.test(prev.map) && /partie=2/.test(prev.map) && /element=3/.test(prev.map), 'import : correspondance des colonnes détectée (' + prev.map + ')');
      await p.waitForTimeout(450); await p.screenshot({ path: path.join(out, '04-import-apercu.png') });
      await p.click('.sheet [data-a=ok]'); await p.waitForTimeout(500);
      const imp = await p.evaluate(async () => { const d = await DB.get('receptions', __ids.did); return d.rows.slice(-2).map(r => [r.zone, r.niv, r.partie, r.element, r.status].join('/')); });
      ok(imp.join(' | ') === '13/R+7/B/Voile V90/pending | 14/RDC/C/Poteau P90/pending', 'import : lignes ajoutées avec champs indépendants (' + imp.join(' | ') + ')');
      // vue détaillée : colonnes historiques, une seule colonne Labo
      await p.click('[data-a=cols]'); await p.locator('.sheet .opt', { hasText: 'Vue détaillée :' }).click(); await p.waitForTimeout(300);
      const det = await p.$$eval('.fullpage table.rec thead th', l => l.map(x => x.textContent.trim()));
      ok(det.includes('Observation') && det.includes('Partie') && det.filter(x => /^Labo/.test(x)).length === 1, 'vue détaillée : colonnes historiques + Partie, une seule colonne Labo');
      await p.screenshot({ path: path.join(out, '05-vue-detaillee.png') });
      await p.click('[data-a=cols]'); await p.locator('.sheet .opt', { hasText: 'Vue compacte :' }).click(); await p.waitForTimeout(300);
      // Matrix 360°
      await p.click('[data-a=qm]'); await p.waitForSelector('.qm-ring');
      const m = await p.evaluate(() => ({ g: document.querySelector('.qm-g').textContent, rings: [...document.querySelectorAll('.qm-ring')].map(x => x.getAttribute('aria-label')), heat: document.querySelectorAll('.qm-heat tbody tr').length, over: document.querySelector('.qm').scrollWidth > document.querySelector('.qm').clientWidth + 1 }));
      ok(m.rings.length === 3 && /PV : 1 reçues sur 2 attendues/.test(m.rings[0]), 'Matrix : anneaux PV / Topo / Labo calculés sur les données réelles (' + m.rings[0] + ')');
      ok(/Topo \(3 étapes\) : 2 reçues sur 4 attendues/.test(m.rings[1]), 'Matrix Topo : 3 étapes + implantation de la réserve (' + m.rings[1] + ')');
      ok(m.heat >= 1 && !m.over, 'Matrix : matrice par zone, aucun débordement à 360 px');
      await p.waitForTimeout(450); ok(await onTop(p), 'Matrix au premier plan, au-dessus du tableau figé'); await p.screenshot({ path: path.join(out, '06-matrix-360.png'), fullPage: false });
      await p.locator('.qm-kr', { hasText: 'Reçues non livrées' }).locator('button').first().click(); await p.waitForSelector('.qm-dl');
      const dl = await p.evaluate(() => ({ n: document.querySelectorAll('.qm-it').length, chk: document.querySelectorAll('.qm-it input').length, t: document.querySelector('.qm-dl').textContent }));
      ok(dl.n === 1 && dl.chk === 1 && /Plancher R6/.test(dl.t), 'Matrix : clic indicateur → liste exacte (1 PV reçu non livré)');
      await p.click('.qm-it input'); await p.click('[data-a=tr]'); await p.waitForSelector('.sheet input[name=to]');
      await p.fill('.sheet input[name=to]', 'BET Structure'); await p.fill('.sheet input[name=ref]', 'BE-2026-041'); await p.click('.sheet [data-a=ok]'); await p.waitForTimeout(600);
      const tr = await p.evaluate(async () => { const d = await DB.get('receptions', __ids.did); const r = d.rows[0]; return { l: r.livr && r.livr.pv, h: (r.livrHist || []).length, g: document.querySelector('.qm-ring').getAttribute('aria-label') }; });
      ok(tr.l && tr.l.to === 'BET Structure' && tr.l.ref === 'BE-2026-041' && tr.h === 1 && /PV : 1 reçues sur 2 attendues, 1 livrées/.test(tr.g), 'Matrix : transmission enregistrée (destinataire, référence, historique) et livraison recalculée (' + tr.g.slice(0, 90) + ')');
      await p.click('.qm-tab[data-v=total]'); await p.waitForTimeout(200);
      const tot = await p.evaluate(() => document.querySelector('.qm-g').textContent);
      ok(/non échue/.test(tot), 'Matrix Total : obligations futures (Labo non échus) séparées');
      await p.waitForTimeout(300); await p.screenshot({ path: path.join(out, '07-matrix-total.png') });
    }
    if (w === 844) { await p.evaluate(() => { const w = document.querySelector('.rec-wrap'); w.scrollTop = 0; }); const hh = await p.evaluate(() => document.querySelector('.rec-wrap').getBoundingClientRect().height); ok(hh >= 150, 'paysage : le tableau garde au moins 150 px de hauteur (' + Math.round(hh) + ')'); await p.screenshot({ path: path.join(out, '08-paysage.png') }); }
    ok(!errs.length, `${w}px : aucune erreur JavaScript (${errs.join(' | ').slice(0, 200)})`);
    await ctx.close();
  }
} catch (e) { ok(false, 'exception : ' + (e.stack || e)); }
await b.close(); srv.close();
console.log(fails.length ? `${fails.length} échec(s)` : 'V7 One Release UI : tout est OK');
process.exit(fails.length ? 1 : 0);
