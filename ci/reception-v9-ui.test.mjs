// V9 Réception — vue complète (toutes les colonnes de premier niveau, Ouvrage figé), Mineral Silver, zoom 75–150 %, filtres combinés,
// colonnes par utilisateur, statistiques documentaires réelles, barre + (import), Bétonnage inchangé : écran réel (openReceptionDay) dans Chromium,
// 360 / 390 / 412 px, paysage, tablette et bureau, avec les feuilles de style de production.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), www = path.resolve(here, '../www'), req = createRequire(import.meta.url);
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = req(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright')); }
const out = path.resolve(here, '../ci-out/v9'); fs.mkdirSync(out, { recursive: true });
const fails = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails.push(m); };
const harness = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${fs.readFileSync(path.join(www, 'styles.css'), 'utf8')}</style><style>${fs.readFileSync(path.join(www, 'css/quantum-glass.css'), 'utf8')}</style><style>${fs.readFileSync(path.join(www, 'css/qualite-analyse.css'), 'utf8')}</style></head><body><div id="sheet-root"></div><div id="toast"></div><div id="app"></div></body></html>`;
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
  await p.evaluate(() => { QR.casaToday = () => '2026-12-12'; });   // date projet figée : résultats reproductibles
  await p.evaluate(async () => {
    localStorage.clear();
    const pr = await DB.put('projects', { name: 'Projet de recette V9' });
    const rows = [
      { id: 'a', zone: '12', niv: 'R+6', partie: 'A', element: 'Plancher R6 entre D3-D4 avec un nom d’ouvrage très long pour tester le retour à la ligne', status: 'ok', pvRecu: true, pvFiles: ['f1', 'f2', 'f3'], implFiles: ['i1', 'i2'], topoFiles: ['t1', 't2'], laboFiles: ['l1'], docMeta: { t1: { sub: 'coffrage' }, t2: { sub: 'coffrage' }, l1: { pid: 'p1', age: '7J' } }, prelev: { p1: { lot: 'L1', date: '2026-12-01' }, p2: { lot: 'L2', date: '2026-12-08' } }, photoIds: [], retourIds: [] },
      { id: 'b', zone: '', niv: 'R+6', element: 'Crémaillère sup. axe C21', status: 'reserve', reserve: { motif: 'cales' }, photoIds: [], retourIds: [] },
      { id: 'c', zone: '11', niv: '', element: 'Voile CR39 axe C15-C16', status: 'pending', photoIds: [], retourIds: [] },
      { id: 'd', zone: '11', niv: 'R+5', element: 'Corbeau CR25', status: 'pending', repFrom: 'x', photoIds: [], retourIds: [] },
      ...Array.from({ length: 10 }, (_, i) => ({ id: 'n' + i, zone: '12', niv: 'R+6', element: 'Poteau P' + (i + 1), status: 'pending', photoIds: [], retourIds: [] }))];
    const day = await DB.put('receptions', { projectId: pr.id, date: '2026-12-10', type: 'Ferraillage', rows, noCarry: true });
    const bet = await DB.put('receptions', { projectId: pr.id, date: '2026-12-10', type: 'Bétonnage', rows: [{ id: 'z', zone: '12', niv: 'R+6', element: 'Dalle D1', classe: 'B30', status: 'ok', photoIds: [], retourIds: [] }] });
    window.__ids = { pid: pr.id, did: day.id, bid: bet.id };
    window.carryPending = async () => 0; window.loadFiles = async () => [];
    window.__files = []; window.pickFiles = async () => window.__files.shift() || [];
  });
  return { p, ctx, errs };
}
const openDay = (p, id = 'did') => p.evaluate(async (k) => { const d = await DB.get('receptions', __ids[k]); window.__dayP = openReceptionDay(d); await new Promise(r => setTimeout(r, 600)); }, id);
const onTop = p => p.evaluate(() => { const sh = [...document.querySelectorAll('.sheet')].pop(), R = sh.getBoundingClientRect(); const e = document.elementFromPoint(R.left + R.width / 2, Math.max(5, Math.min(innerHeight - 5, R.top + 40))); return !!(e && e.closest('.sheet') === sh); });
const heads = p => p.$$eval('.fullpage table.rec thead th', l => l.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
const CONTRAT = ['Date', 'Zone', 'Niveau', 'Statut', 'PV réception', 'Fiche Topo', 'Labo 7J', 'Labo 28J', 'Listing', 'Photos', 'Réserves', 'Retours', 'Croquis', 'Observation', 'Responsable', 'Complétude', 'Dossier ouvrage'];
const layout = p => p.evaluate(() => {
  const t = document.querySelector('.fullpage table.rec'), w = document.querySelector('.fullpage .rec-wrap'), bb = document.querySelector('.rec-bbar'), plus = document.querySelector('[data-a=plus]'), R = x => x.getBoundingClientRect();
  const minFont = Math.min(...[...t.querySelectorAll('td.el, thead th, .st-l, .cp, td.compl small, .vt-pill, .vl2 em')].map(e => parseFloat(getComputedStyle(e).fontSize) * (parseFloat(getComputedStyle(t).zoom) || 1)));
  w.scrollLeft = 400; const el1 = R(t.querySelector('tbody tr[data-i] td.el')), wr = R(w); const stuck = Math.abs(el1.left - wr.left) < 2;
  const tds = [...t.querySelectorAll('tbody tr[data-i]:first-child td')]; const overlap = tds.slice(2).some((td, i) => R(td).left < R(tds[i + 1]).right - 1);
  w.scrollLeft = 0; w.scrollTop = w.scrollHeight; const lr = R(t.querySelector('tbody tr[data-i]:last-child')), br = R(bb);
  const fp = document.querySelector('.fullpage'), page = document.documentElement.scrollWidth <= innerWidth + 1 && fp.scrollWidth <= fp.clientWidth + 1;
  return { stuck, overlap, minFont, lastVisible: lr.bottom <= br.top + 1, plus44: R(plus).width >= 44 && R(plus).height >= 44, noPageScrollX: page, scrollX: w.scrollWidth > w.clientWidth };
});
try {
  for (const [w, h] of [[360, 780], [390, 844], [412, 915], [844, 390], [768, 1024], [1280, 800]]) {
    const { p, ctx, errs } = await page(w, h); await openDay(p);
    const H = await heads(p), L = await layout(p);
    ok(/Ferraillage|Ouvrage/.test(H[0]) && CONTRAT.every(c => H.includes(c)) && CONTRAT.map(c => H.indexOf(c)).every((x, i, a) => !i || x > a[i - 1]), `${w}px : vue complète, colonnes du contrat dans l'ordre (${H.slice(0, 19).join('|')})`);
    ok(['Partie', 'Implantation', 'Plan (📍)', 'Ind. coff.', 'Ind. fer.', 'Réceptionné avec'].every(c => H.includes(c)), `${w}px : colonnes historiques conservées`);
    ok(L.stuck, `${w}px : colonne Ouvrage figée pendant le défilement horizontal`);
    ok(!L.overlap, `${w}px : aucune cellule superposée`);
    ok(L.minFont >= 12, `${w}px : textes ≥ 12 px (${L.minFont.toFixed(1)})`);
    ok(L.lastVisible && L.plus44, `${w}px : dernière ligne au-dessus de la barre basse, bouton + 44 px`);
    ok(L.noPageScrollX, `${w}px : aucun défilement horizontal de la page (seulement dans le tableau)`);
    if (w === 360) {
      await p.screenshot({ path: path.join(out, '01-reception-360.png') });
      const sum = await p.$eval('.rec-sum', e => e.textContent.replace(/\s+/g, ' '));
      ok(/1 validés/.test(sum) && /1 réserves/.test(sum) && /11 en attente/.test(sum) && /1 reportés/.test(sum), 'compteurs Validé · Réserve · Attente · Reporté (' + sum + ')');
      const st = await p.$eval('.rec-st9', e => e.textContent.replace(/\s+/g, ' '));
      ok(/44%/.test(st) && /4 \/ 9 pièces requises reçues/.test(st) && /3 à échéance future/.test(st) && /5 en retard/.test(st), 'complétude du jour sur fixture connue : 4/9 = 44 %, 3 futures, 5 en retard (' + st.slice(0, 140) + ')');
      await p.click('.rec-st9 [data-a=ring]'); await p.waitForSelector('.st9-t');
      const tb = await p.$$eval('.st9-t tbody tr', l => l.map(r => [...r.children].map(c => c.textContent.trim()).join('/')));
      ok(tb.join(' | ') === 'PV/2/1/1/0/0/0 | Topo/4/2/2/0/0/0 | Labo 7J/1/1/0/0/0/1 | Labo 28J/0/0/0/0/0/2 | Listing/2/0/2/0/0/0', 'détail par pièce : PV, Topo, Labo 7J, Labo 28J, Listing (' + tb.join(' | ') + ')');
      const cp = await p.$$eval('tbody tr[data-i] td.compl', l => l.slice(0, 3).map(x => x.textContent.trim()));
      ok(cp[0] === '80 %4/5' && cp[1] === '0 %0/4' && cp[2] === 'N/A', 'complétude par ligne : 80 % (4/5), 0 % (0/4), N/A (rien d’exigible) (' + cp.join(' ; ') + ')');
      const stl = await p.$$eval('tbody tr[data-i] td.st-c', l => l.slice(0, 4).map(x => x.querySelector('.st-l').textContent + '=' + x.querySelector('.rs-i').getAttribute('style')));
      ok(/Validé=--c:#00865D/.test(stl[0]) && /Réserve=--c:#B46C00/.test(stl[1]) && /Attente=--c:#0875D1/.test(stl[2]) && /Reporté=--c:#7952D6/.test(stl[3]), 'statuts : icône + libellé, vert / ambre / bleu / violet (' + stl.join(' ; ') + ')');
      // le Dossier qualité n'est plus doublé par l'anneau ; la Matrix n'est plus dans le tableau
      ok(await p.evaluate(() => document.querySelectorAll('.fullpage [data-a=dq]').length === 1 && !document.querySelector('.fullpage [data-a=qm]')), 'Dossier qualité présent une seule fois, Matrix 360° absente du tableau');
      // zoom 75 / 100 / 125 / 150
      const z = async sel => { await p.click(`.rec-bbar [data-z="${sel}"]`); return p.evaluate(() => document.querySelector('[data-z=v]').textContent); };
      let r; for (let i = 0; i < 12; i++) r = await z('+'); ok(r === '150 %', 'zoom plafonné à 150 % (' + r + ')');
      const hit = await p.evaluate(() => { const c = document.querySelector('tbody tr[data-i]:last-child td.st-c'); c.scrollIntoView({ block: 'center', inline: 'nearest' }); const R = c.getBoundingClientRect(); const e = document.elementFromPoint(R.left + R.width / 2, R.top + R.height / 2); return !!(e && e.closest('td.st-c')); });
      ok(hit, 'zoom 150 % : zone tactile du statut juste'); await p.screenshot({ path: path.join(out, '02-zoom-150.png') });
      for (let i = 0; i < 20; i++) r = await z('-'); ok(r === '75 %', 'zoom plancher 75 % (' + r + ')'); r = await z('v'); ok(r === '100 %', 'retour 100 %');
      // filtres combinés
      await p.click('.rec-sum [data-fst=reserve]'); await p.waitForTimeout(200);
      let vis = await p.$$eval('tbody tr[data-i]:not([hidden]) td.el', l => l.map(x => x.textContent));
      ok(vis.length === 1 && /Crémaillère/.test(vis[0]), 'compteur Réserves → filtre statut (1 ligne)');
      await p.click('.rec-sum [data-fst=reserve]'); await p.click('[data-a=flt]'); await p.waitForSelector('.rec-flt');
      await p.selectOption('[data-flt=doc]', 'listing'); await p.waitForTimeout(200); await p.selectOption('[data-flt=zone]', '12'); await p.waitForTimeout(200);
      vis = await p.$$eval('tbody tr[data-i]:not([hidden]) td.el', l => l.map(x => x.textContent));
      ok(vis.length === 11 && vis.every(t => !/Crémaillère|Voile|Corbeau/.test(t)), 'filtres combinés zone 12 + Listing manquant (' + vis.length + ')');
      await p.fill('[data-flt=q]', 'P10'); await p.waitForTimeout(200);
      vis = await p.$$eval('tbody tr[data-i]:not([hidden]) td.el', l => l.map(x => x.textContent));
      ok(vis.length === 1 && vis[0] === 'Poteau P10', 'recherche + filtres combinés (' + vis.join(',') + ')');
      await p.screenshot({ path: path.join(out, '03-filtres.png') });
      ok(await p.evaluate(async () => (await DB.get('receptions', __ids.did)).rows.length === 14), 'filtres : aucune donnée modifiée');
      await p.click('[data-a=fclr]'); await p.waitForTimeout(200);
      // 1.0.399 : case « Terminé » directement dans le tableau (PV / Topo / Labo / Listing) → ouvrage complet ; décocher rouvre
      { const sel = k => `tbody tr[data-i]:not([hidden]) td.el:text-is("Poteau P6")`;
        const row = p.locator('tbody tr[data-i]', { has: p.locator('td.el', { hasText: /^Poteau P6$/ }) }).first();
        const pv0 = await p.evaluate(async () => { const r = (await DB.get('receptions', __ids.did)).rows.find(x => x.element === 'Poteau P6'); return !!(r.pvRecu || r.pvExist); });
        const ks = ['topo', 'labo', 'listing', ...(pv0 ? [] : ['pv'])];
        for (const k of ks) { await row.locator(`[data-rchk=${k}]`).first().click(); await p.waitForTimeout(250); }
        const st = await p.evaluate(async () => { const r = (await DB.get('receptions', __ids.did)).rows.find(x => x.element === 'Poteau P6'); return { topo: r.coll?.topo?.state, impl: r.coll?.impl?.state, labo: r.coll?.labo?.state, listing: r.coll?.listing?.state, pv: !!(r.pvRecu || r.pvExist) }; });
        const comp = await p.locator('tbody tr.rcomplete td.el', { hasText: /^Poteau P6$/ }).count();
        ok(st.topo === 'closed' && st.impl === 'closed' && st.labo === 'closed' && st.listing === 'closed' && st.pv && comp === 1, 'coches du tableau : Topo / Labo / Listing / PV terminés sans pièce, ligne « Complet » (' + JSON.stringify(st) + ')');
        await p.screenshot({ path: path.join(out, '03b-coches.png') });
        for (const k of ks) { await p.locator('tbody tr[data-i]', { has: p.locator('td.el', { hasText: /^Poteau P6$/ }) }).first().locator(`[data-rchk=${k}]`).first().click(); await p.waitForTimeout(250); }
        const back = await p.evaluate(async () => { const r = (await DB.get('receptions', __ids.did)).rows.find(x => x.element === 'Poteau P6'); return ['topo', 'labo', 'listing'].every(k => r.coll?.[k]?.state !== 'closed'); });
        ok(back && await p.locator('tbody tr.rcomplete').count() === 0, 'coches : décocher rouvre (aucune donnée perdue)'); }
      await p.locator('.fullpage table.rec thead th', { hasText: 'Niveau' }).click(); await p.waitForTimeout(150);
      const srt = await p.evaluate(() => ({ a: document.querySelector('.fullpage table.rec thead th[aria-sort]')?.textContent.trim(), first: document.querySelector('tbody tr[data-i]:not([hidden]) td.el').textContent }));
      ok(srt.a && /Niveau/.test(srt.a), 'tri par Niveau (en-tête cliquable, aria-sort) (' + JSON.stringify(srt) + ')');
      // colonnes : ordre, masquage, largeur, par utilisateur
      // 1.0.402 (exigence du propriétaire) : « Colonnes » ouvre directement le choix des colonnes ; ordre et largeur repliés
      await p.click('[data-a=cols]'); await p.waitForSelector('.v9c'); await p.click('.v9c [data-a=adv]'); await p.waitForTimeout(450);
      ok(await onTop(p), 'réglage des colonnes au premier plan');
      await p.click('[data-mv="zone|-1"]'); await p.uncheck('[data-v=obs]'); await p.click('[data-w="listing|1"]'); await p.screenshot({ path: path.join(out, '04-colonnes.png') });
      await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      const H2 = await heads(p);
      ok(H2[1] === 'Zone' && H2[2] === 'Date' && !H2.includes('Observation'), 'colonnes : Zone remontée avant Date, Observation masquée (' + H2.slice(0, 4).join('|') + ')');
      ok(await p.evaluate(() => { const k = Object.keys(localStorage).find(x => x.startsWith('rec.cols9')); const o = JSON.parse(localStorage.getItem(k)); return o.hide.includes('obs') && o.w.listing === 110 && o.order[0] === 'zone'; }), 'colonnes : réglage mémorisé (ordre, masquage, largeur)');
      // menu + et import CSV
      await p.click('[data-a=plus]'); await p.waitForSelector('.sheet .opt'); await p.waitForTimeout(400); ok(await onTop(p), 'menu + au premier plan');
      await p.evaluate(() => { window.__files.push([new File(['Zone;Niveau;Désignation\n13;R+7;Voile V90\n;;\n14;RDC;Poteau P90\n15;R+1;=cmd|"/c calc"!A1'], 'import.csv', { type: 'text/csv' })]); });
      await p.locator('.sheet .opt', { hasText: 'Importer Excel / CSV' }).click(); await p.waitForSelector('.imp-map'); await p.click('.sheet [data-a=ok]'); await p.waitForTimeout(500);
      const imp = await p.evaluate(async () => (await DB.get('receptions', __ids.did)).rows.slice(-3).map(r => r.element));
      ok(imp.join('|') === 'Voile V90|Poteau P90|=cmd|"/c calc"!A1', 'import : 3 lignes ajoutées, texte brut conservé (' + imp.join('|') + ')');
      // dossier ouvrage
      await p.click('tbody tr[data-i="0"] [data-dos]'); await p.waitForSelector('.sheet .opt'); await p.waitForTimeout(300);
      const dos = await p.$$eval('.sheet .opt', l => l.map(x => x.textContent.trim()));
      // 1.0.402 : « Exporter le dossier en PDF… » en tête, puis les 8 catégories
      ok(dos.length === 9 && /Exporter le dossier en PDF/.test(dos[0]) && /PV de réception — 3 pièce/.test(dos[1]) && /Laboratoire 7J \/ 28J — 1 pièce/.test(dos[4]), 'dossier ouvrage : export PDF + 8 catégories avec le nombre de pièces (' + dos.slice(0, 5).join(' ; ') + ')');
      await p.screenshot({ path: path.join(out, '05-dossier-ouvrage.png') }); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      // vue compacte toujours disponible
      await p.click('[data-a=cols]'); await p.waitForSelector('.v9c'); await p.click('.v9c [data-a=compact]'); await p.waitForTimeout(300);
      ok((await heads(p)).join('|') === 'Ouvrage|Statut|PV|Topo|Labo', 'vue compacte disponible (choix utilisateur)');
      await p.click('[data-a=cols]'); await p.waitForSelector('.v9c'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      // plein écran : retour explicite
      await p.click('.rec-tools [data-a=full]'); await p.waitForSelector('.rec-exit'); await p.screenshot({ path: path.join(out, '06-plein-ecran.png') });
      await p.click('.rec-exit'); await p.waitForTimeout(300); ok(await p.evaluate(() => !document.querySelector('.rec-full') && !document.querySelector('.rec-exit')), 'plein écran : bouton « Quitter » explicite');
    }
    if (w === 390) {
      // Quality Matrix 360° : seulement depuis l'écran Suivi technique (liste) — ouverte ici directement sur le projet
      await p.evaluate(() => document.querySelectorAll('.fullpage').forEach(x => x.remove()));
      await p.evaluate(async () => { QM.open(await DB.get('projects', __ids.pid), { day: { date: '2026-12-10' } }); }); await p.waitForSelector('.qm-ring'); await p.waitForTimeout(450);
      const m = await p.evaluate(() => ({ rings: [...document.querySelectorAll('.qm-ring')].map(x => x.getAttribute('aria-label')), over: document.querySelector('.qm').scrollWidth > document.querySelector('.qm').clientWidth + 1 }));
      ok(m.rings.length === 5 && /^PV : 1 reçues sur 2/.test(m.rings[0]) && /^Labo 7J : 0 reçues sur 0/.test(m.rings[2]) && /^Listing : 0 reçues sur 2/.test(m.rings[4]) && !m.over, 'Matrix : 5 anneaux PV · Topo · Labo 7J · Labo 28J · Listing sur données réelles (' + m.rings.map(x => x.split(',')[0]).join(' ; ') + ')');
      await p.screenshot({ path: path.join(out, '11-matrix.png') });
      // 1.0.398 (exigence du propriétaire) : plus de tableau d'indicateurs ni de matrice en tableau — détail par l'anneau (PV) et barres Zone / Niveau / Type
      ok(await p.evaluate(() => !document.querySelector('.qm-kpi, .qm-heat, .qm-curve') && document.querySelectorAll('.qm-dims [data-dim]').length === 3 && document.querySelectorAll('.qm-ff select').length === 3), 'Matrix : sans tableaux lourds, filtres Zone / Niveau / Type et répartition par Zone / Niveau / Type');
      await p.locator('.qm-ring[data-drill="PV|all"]').click(); await p.waitForSelector('.qm-dl'); await p.waitForTimeout(300);
      await p.click('.qm-it input'); await p.click('[data-a=tr]'); await p.waitForSelector('.sheet input[name=to]');
      await p.fill('.sheet input[name=to]', 'BET Structure'); await p.fill('.sheet input[name=ref]', 'BE-041'); await p.click('.sheet [data-a=ok]'); await p.waitForTimeout(600);
      const tr = await p.evaluate(async () => { const r = (await DB.get('receptions', __ids.did)).rows[0]; return r.livr && r.livr.pv && r.livr.pv.to + '|' + r.livr.pv.ref; });
      ok(tr === 'BET Structure|BE-041', 'Matrix : transmission enregistrée (destinataire, référence)');
    }
    if (w === 844) await p.screenshot({ path: path.join(out, '07-paysage.png') });
    if (w === 768) await p.screenshot({ path: path.join(out, '08-tablette.png') });
    if (w === 1280) {
      await p.screenshot({ path: path.join(out, '09-bureau.png') });
      // Bétonnage inchangé : grille détaillée historique, pas de thème Réception V9
      await p.evaluate(() => document.querySelectorAll('.fullpage').forEach(x => x.remove())); await openDay(p, 'bid');
      const bH = await heads(p), cls = await p.$eval('.fullpage', e => e.className);
      ok(/^Zone\|NIV\|[^|]+\|📍\|Classe béton\|Statut$/.test(bH.slice(0, 6).join('|')) && !/rec-fer/.test(cls) && !(await p.$('table.rec-v9')), 'Bétonnage inchangé (' + bH.slice(0, 6).join('|') + ' ; ' + cls + ')');
      await p.screenshot({ path: path.join(out, '10-betonnage-inchange.png') });
    }
    ok(!errs.length, `${w}px : aucune erreur JavaScript (${errs.join(' | ').slice(0, 200)})`);
    await ctx.close();
  }
  // 1.0.401 : Matrice générale (barre du haut) = un seul tableau rangé, sans cartes de statut ; filtres rapides Type / Niveau / Zone
  { const { p } = await page(412, 1150);
    for (const f of ['css/pearl-quality.css', 'css/qualite-analyse.css', 'css/perle-brillant.css', 'css/verre-service.css']) await p.addStyleTag({ path: path.join(www, f) });
    await p.evaluate(async () => { window.fab = () => {}; window.QualityReceptions = window.QualityReceptions || { glass: () => false, collab: () => null }; window.App = window.App || {}; App.project = await DB.get('projects', __ids.pid); App.recScope = 'all';
      // 1.0.406 : jeu de test maîtrisé — 3 ouvrages réceptionnés (2 validés + 1 réserve), les autres en attente
      { let n = 0; for (const d of await DB.byProject('receptions', __ids.pid)) { if (kindOf(d) !== 'Ferraillage') continue; for (const r of d.rows) { if (!r.element) continue; r.status = n < 2 ? 'ok' : n === 2 ? 'reserve' : 'pending'; n++; } await DB.put('receptions', d); } window.__recep = 3; window.__total = n; }
      const host = document.createElement('div'); host.id = 'app'; host.className = 'q-pearl'; host.innerHTML = '<div id="content2" style="padding:10px"></div>'; [...document.body.children].forEach(e => { if (!/^(SCRIPT|STYLE)$/.test(e.tagName) && !e.id) e.style.display = 'none'; }); document.body.prepend(host); await renderReceptions(document.getElementById('content2'), 'Ferraillage'); });
    ok(await p.evaluate(() => !!document.querySelector("#content2 .mcard") && !document.querySelector("#content2 .rmx")), "1.0.415 : mois avant la matrice");
    await p.click("#content2 [data-page=matrix]");
    await p.waitForSelector("#content2 .rmx");
    await p.waitForTimeout(500);
    const mx = await p.evaluate(() => { const w = document.querySelector('.rmx-w'); return { rows: document.querySelectorAll('.rmx tbody tr').length, cards: document.querySelectorAll('.ra-card, .ra-cards').length, fits: !!w && w.scrollWidth <= w.clientWidth + 2,
      cols: [...document.querySelectorAll('.rmx thead th')].map(t => t.textContent.trim()), filt: document.querySelectorAll('.rf-btn[data-a=filt]').length, exp: document.querySelectorAll('.rf-exp').length, tot: document.querySelectorAll('.rmx-tot').length, days: document.querySelectorAll('.rd-day, .rd-days').length, sel3: document.querySelectorAll('.rf-3').length, loose: document.querySelectorAll('.rqf, .fbar:not([hidden]) .fsel').length, rings: document.querySelectorAll('.rd-ring').length, al: document.querySelectorAll('.rd-al [data-al]').length }; });
    // 1.0.402 (exigence du propriétaire) : filtres regroupés derrière une seule icône + tableau de bord (anneaux, alertes)
    ok(mx.rows >= 2 && !mx.cards && mx.fits && mx.cols.join('|') === 'Type|PV|Topo|Labo|Listing|Complet' && mx.filt === 1 && mx.exp === 1 && !mx.tot && !mx.days && !mx.sel3 && !mx.loose && mx.rings === 6 && mx.al === 2, '1.0.405 : une icône Filtres + Exporter, 6 cercles (PV reçus/livrés/manquants, Topo, Labo, Listing), alertes sans doublon, sans ligne Ensemble ni bande de jours ' + JSON.stringify(mx));
    // 1.0.406 : règle unique — les 6 cercles ont le même dénominateur = ouvrages réceptionnés (validés + réserve) ; les ouvrages en attente ne sont pas comptés
    { const rg = await p.evaluate(() => ({ den: [...document.querySelectorAll('.rd-ring .rd-ok')].map(x => (x.textContent.match(/\/\s*(\d+)\s+réceptionnés/) || [])[1]), rec: (document.querySelector('.rd-rec b') || {}).textContent, tot: (document.querySelector('.rd-tot2 b') || {}).textContent, exp: window.__recep, all: window.__total }));
      ok(rg.den.length === 6 && rg.den.every(x => +x === rg.exp) && +rg.rec === rg.exp && +rg.tot === rg.all && rg.all > rg.exp, '1.0.406 : 6 cercles sur le même total « x / ' + rg.exp + ' réceptionnés », ouvrages en attente non comptés (' + JSON.stringify(rg) + ')'); }
    await p.click('.rf-btn[data-a=filt]'); await p.waitForSelector('.rf-sheet'); const secs = await p.$$eval('.rf-sec h4', l => l.map(x => x.textContent));
    ok(['Jour', 'Type d’ouvrage', 'Niveau', 'Zone', 'Statut'].every(x => secs.includes(x)) && await p.evaluate(() => !document.querySelector('.rf-body')), 'Filtres : un menu déroulant fermé par critère (' + secs.join(', ') + ')');
    await p.locator('.rf-sec', { hasText: 'Jour' }).first().locator('.rf-h').click(); await p.waitForTimeout(150);
    { const dd = await p.$$eval('.rf-sec.open .rf-o:not(.rf-all) span', l => l.map(x => x.textContent)); ok(dd.length > 0 && new Set(dd).size === dd.length, 'Filtres : chaque jour n’apparaît qu’une fois ' + JSON.stringify(dd)); }
    await p.locator('.rf-sec', { hasText: 'Type d’ouvrage' }).locator('.rf-h').click(); await p.waitForTimeout(150);
    await p.locator('.rf-sec', { hasText: 'Type d’ouvrage' }).locator('.rf-o', { hasText: 'Poteaux' }).click(); await p.waitForTimeout(300);
    await p.click('.rf-sheet [data-a=ok]'); await p.waitForTimeout(300);
    const af = await p.evaluate(() => ({ pills: [...document.querySelectorAll('.rf-pill')].map(x => x.textContent.replace('✕', '').trim()), badge: (document.querySelector('.rf-btn[data-a=filt] b') || {}).textContent, n: +(document.querySelector('.rmx tbody tr th small') || { textContent: '0' }).textContent.match(/\d+/)[0] }));
    ok(af.pills.join('|') === 'Poteaux' && af.badge === '1', 'Filtres : pastille « Poteaux » + compteur sur l’icône, tableau de bord recalculé ' + JSON.stringify(af));
    await p.click('.rf-pill'); await p.waitForTimeout(300); ok(await p.evaluate(() => !document.querySelector('.rf-pill')), 'Filtres : toucher la pastille retire le filtre');
    // 1.0.402 (exigence du propriétaire) : un seul filtre, en haut ; le regroupement du tableau suit le filtre (type choisi → par niveau)
    ok(await p.evaluate(() => !document.querySelector('.rmx-seg') && !document.querySelector('.rf-3')), 'Matrice générale : tous les filtres derrière l’icône Filtres (plus de sélecteurs en haut)');
    await p.click('.rf-btn[data-a=filt]'); await p.locator('.rf-sec', { hasText: 'Type d’ouvrage' }).locator('.rf-h').click(); await p.locator('.rf-o', { hasText: 'Poteaux' }).click(); await p.click('.rf-sheet [data-a=ok]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => document.querySelector('.rmx thead th').textContent.trim() === 'Niveau'), 'Matrice générale : type choisi → tableau regroupé par niveau');
    // 1.0.405 : feuille d'export (portée, format, contenu)
    await p.evaluate(() => { document.querySelectorAll('.sheet-bg').forEach(e => e.remove()); });
    await p.click('.rf-exp'); await p.waitForSelector('.qxx [data-go]');
    const xs = await p.evaluate(() => ({ sc: document.querySelectorAll('.qxx [data-sc]').length, p: document.querySelectorAll('.qxx [data-p]').length, cats: document.querySelectorAll('.qxx [data-cat]').length }));
    ok(xs.sc === 3 && xs.p === 2 && xs.cats >= 5, 'Export : portée (ouvrage/période/tout), statistiques + pièces manquantes + pièces au choix ' + JSON.stringify(xs));
    await p.selectOption('.qxx [data-f=fmt]', 'xlsx'); ok(await p.evaluate(() => document.querySelectorAll('.qxx [data-xs]').length === 3), 'Export Excel : trois feuilles au choix');
    await p.screenshot({ path: path.join(out, '12-matrice-generale.png') }); await p.close(); }
} catch (e) { ok(false, 'exception : ' + (e.stack || e)); }
await b.close(); srv.close();
console.log(fails.length ? `${fails.length} échec(s)` : 'Réception V9 UI : tout est OK');
process.exit(fails.length ? 1 : 0);
