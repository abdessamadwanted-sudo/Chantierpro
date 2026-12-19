// 1.0.381 — Quality Export Center dans Chromium : écran Du/Au, filtres, aperçu, téléchargements réels PDF / Excel / ZIP (web),
// partage Android (écriture par tranches + feuille de partage), annulation, accès refusé, isolation entre projets.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import crypto from 'node:crypto'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), www = path.resolve(here, '../www'), req = createRequire(import.meta.url);
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = req(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright')); }
const fflate = req('../www/vendor/fflate.min.js');
const fails = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails.push(m); };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qxui-')); fs.mkdirSync('ci-out/qd', { recursive: true });
const harness = `<!doctype html><html><head><meta charset="utf-8"><style>${fs.readFileSync(path.join(www, 'styles.css'), 'utf8')}</style><style>${fs.readFileSync(path.join(www, 'css/quantum-glass.css'), 'utf8')}</style></head><body><div id="sheet-root"></div><div id="toast"></div><div id="app"></div></body></html>`;
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') { s.setHeader('content-type', 'text/html'); return s.end(harness); }
  const f = path.join(www, u); if (f.startsWith(www) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.setHeader('content-type', u.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); return s.end(fs.readFileSync(f)); }
  s.statusCode = 404; s.end();
});
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port + '/';
const b = await chromium.launch(); const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 420, height: 900 } }); const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => { errs.push(String(e)); console.log('PAGEERR', String(e).slice(0, 300)); });
await p.goto(base);
for (const f of ['js/ui.js', 'js/db.js']) await p.addScriptTag({ url: base + f });
await p.addScriptTag({ content: 'function loadScript(src){return new Promise((res,rej)=>{const s=document.createElement("script");s.src=src;s.onload=res;s.onerror=()=>rej(new Error("chargement "+src));document.head.appendChild(s);});}' });
for (const f of ['js/qzip.js', 'js/qdossier.js', 'js/qxlsx.js', 'js/qreport.js', 'js/qfullpdf.js', 'js/tablesort.js', 'js/reception.js']) await p.addScriptTag({ url: base + f });

// --- fixtures : deux projets, trois jours, vrais fichiers (PDF, JPEG)
const fx = await p.evaluate(async () => {
  const mkPdf = t => new TextEncoder().encode('%PDF-1.4\n% ' + t + '\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
  const c = document.createElement('canvas'); c.width = 320; c.height = 240; const g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 320, 240);
  const jpg = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9))).arrayBuffer());
  const h = async u => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', u)), x => x.toString(16).padStart(2, '0')).join('');
  const pr = await DB.put('projects', { name: 'Grand Stade Casablanca' }), other = await DB.put('projects', { name: 'Autre société' });
  const put = async (pid, name, bytes, mime) => (await DB.put('files', { projectId: pid, blob: new Blob([bytes], { type: mime }), mime, role: 'recdoc', name, size: bytes.length, sha256: await h(bytes), author: 'Hicham', at: Date.now() })).id;
  const pv = mkPdf('PV'), topo = mkPdf('TOPO'), imp = mkPdf('IMPL'), lst = mkPdf('LIST');
  const ids = { pv: await put(pr.id, 'PV_plancher.pdf', pv, 'application/pdf'), topo: await put(pr.id, 'topo.pdf', topo, 'application/pdf'), impl: await put(pr.id, 'impl.pdf', imp, 'application/pdf'), list: await put(pr.id, 'listing.pdf', lst, 'application/pdf'), an: await put(pr.id, 'anomalie.jpg', jpg, 'image/jpeg'), topo2: await put(pr.id, 'topo2.pdf', topo, 'application/pdf'), oth: await put(other.id, 'secret.pdf', mkPdf('SECRET'), 'application/pdf') };
  const row = (id, zone, niv, el, status, o = {}) => ({ id, zone, niv, element: el, status, photoIds: [], retourIds: [], obs: '', resp: 'Hicham', ...o });
  const d = (date, rows) => DB.put('receptions', { projectId: pr.id, date, type: 'Ferraillage', rows });
  await d('2026-12-09', [row('p1', '12', 'R+6', 'Plancher D3-D4', 'ok', { pvFiles: [ids.pv], topoFiles: [ids.topo], implFiles: [ids.impl], listingFiles: [ids.list], resp: 'Abdessamad', obs: 'RAS' })]);
  await d('2026-12-10', [row('p2', '12', 'R+6', 'Corbeau CR27', 'reserve', { topoFiles: [ids.topo2], anomIds: [ids.an], obs: 'Enrobage à vérifier', ctl: { impl: { state: 'na' } } })]);
  await d('2026-12-11', [row('p3', '12', 'R+6', 'Plancher D3-D4', 'ok', { pvFiles: [ids.pv], topoFiles: [ids.topo], resp: 'Abdessamad' }), row('p4', '12', 'R+6', 'Corbeau CR27', 'reserve', { topoFiles: [ids.topo2], anomIds: [ids.an], obs: 'Enrobage à vérifier' }), row('p5', '02', 'R+2', 'Poutre P21', 'pending', { repFrom: '2026-12-10', obs: 'Contrôle reprogrammé', resp: 'Abdessamad' })]);
  await DB.put('receptions', { projectId: other.id, date: '2026-12-11', type: 'Ferraillage', rows: [row('o1', '1', 'RDC', 'Ouvrage autre société', 'ok', { pvFiles: [ids.oth] })] });
  window.__pr = pr; window.__fx = { pv: await h(pv), anom: await h(jpg) };
  return window.__fx;
});
const shot = n => p.screenshot({ path: `ci-out/qd/${n}.png` });
const openCenter = async () => { await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(e => e.remove())); await p.evaluate(() => { QD.openExportCenter(window.__pr, null, 'Ferraillage'); }); await p.waitForSelector('.qx .qd-prev', { timeout: 10000 }); };
const waitPrev = async () => { await p.waitForFunction(() => { const e = document.querySelector('.qx .qd-prev'); return e && !/Calcul/.test(e.textContent); }, null, { timeout: 15000 }); await p.waitForTimeout(100); };
const prevText = async () => (await p.textContent('.qx .qd-prev')).replace(/\s+/g, ' ');
const setF = async (f, v) => { await p.evaluate(([f, v]) => { const el = document.querySelector(`.qx [data-f=${f}]`); el.value = v; el.dispatchEvent(new Event('change')); }, [f, v]); await waitPrev(); };
const dl = async () => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('.qx [data-go]')]); const f = path.join(tmp, d.suggestedFilename()); await d.saveAs(f); return { f, name: d.suggestedFilename(), buf: fs.readFileSync(f) }; };

// 1. écran : modes, aucune option « PDF compilé », date du jour (Africa/Casablanca) par défaut
await openCenter(); await waitPrev();
const ui = await p.evaluate(() => ({ modes: [...document.querySelectorAll('.qx [data-m]')].map(x => x.textContent), opts: [...document.querySelectorAll('.qx select option, .qx label')].map(x => x.textContent).join('|'), du: document.querySelector('.qx [data-f=du]').value, today: QR.casaToday() }));
ok(ui.modes.join() === 'Journalier,Périodique', 'écran : Journalier / Périodique');
ok(!/compil/i.test(ui.opts), 'écran : aucune option « PDF global compilé »');
ok(ui.du === ui.today, 'écran : date du jour (Africa/Casablanca) proposée par défaut (' + ui.du + ')');
await shot('05-export-center');
// 2. journalier 11/12/2026 : aperçu avec comptes
await setF('du', '2026-12-11'); let t = await prevText();
ok(/3 contrôle\(s\)/.test(t) && /3 ouvrage\(s\) distinct/.test(t) && /manquante/.test(t), 'journalier 11/12 : 3 contrôles, 3 ouvrages distincts, pièces manquantes comptées (' + t.slice(0, 160) + ')');
ok(/Réserve 1/.test(t) && /Validé 1/.test(t) && /Attente 0/.test(t) && /Reporté 1/.test(t), 'journalier : statuts ⚠️ Réserve 1 · ✅ Validé 1 · ⏳ Attente 0 · ↪ Reporté 1');
ok(!/Ouvrage autre société/.test(t) && /3 contrôle/.test(t), 'isolation : les réceptions d’un autre projet ne sont jamais comptées');
// V7 phase 3 : sélection des catégories de pièces (zip / PDF complet), repli sans flou et lisibilité
{ const cats = await p.$$eval('.qx [data-cat]', e => e.map(x => x.dataset.cat)); ok(cats.length === 8 && cats.includes('labo') && cats.includes('topo'), 'V7 export : 8 catégories de pièces proposées (' + cats.join(',') + ')');
  await p.selectOption('.qx [data-f=kind]', 'pdffull'); await waitPrev(); ok(!!(await p.$('.qx [data-cat]')) && (await p.$$eval('.qx [data-f=kind] option', o => o.map(x => x.value))).includes('pdffull'), 'V7 export : option « PDF complet » + catégories visibles');
  await p.selectOption('.qx [data-f=kind]', 'xlsx'); await waitPrev(); ok(!(await p.$('.qx [data-cat]')), 'V7 export : catégories masquées pour Excel seul');
  await p.selectOption('.qx [data-f=kind]', 'zip'); await waitPrev();
  const css = await p.evaluate(() => { const f = document.querySelector('.qx .qd-cats'), c = getComputedStyle(f); const w = document.documentElement.scrollWidth > innerWidth + 1; return { bg: c.backgroundImage !== 'none' || c.backgroundColor !== 'rgba(0, 0, 0, 0)', over: w, h: Math.min(...[...document.querySelectorAll('.qx .qd-cat')].map(x => x.getBoundingClientRect().height)) }; });
  ok(css.bg && !css.over && css.h >= 44, 'V7 export : verre cyan appliqué, aucun débordement, cibles ≥ 44 px'); }
// V7 final : choix pièce par pièce + logo société dans le Centre d'export
{ ok(!!(await p.$('.qx .qd-pcs')) && !!(await p.$('.qx [data-a=logo]')), 'V7 export : liste « Choisir les pièces » et bouton logo présents');
  await p.click('.qx .qd-pcs > summary'); const n0 = await p.$$eval('.qx [data-fx]', e => e.length);
  await p.evaluate(() => { const c = document.querySelector('.qx [data-fx]'); c.checked = false; c.dispatchEvent(new Event('change')); });
  ok(n0 > 0 && /\b(\d+)\/(\d+)\b/.test(await p.textContent('.qx .qd-pcs summary')) && (await p.textContent('.qx .qd-pcs summary')).includes((n0 - 1) + '/' + n0), 'V7 export : décocher une pièce met le compteur à jour (' + (n0 - 1) + '/' + n0 + ')');
  const tgt = await p.evaluate(() => { const c = document.querySelector('.qx [data-fx]'); return getComputedStyle(c.closest('label')).minHeight; }); ok(parseInt(tgt) >= 44, 'V7 export : cible de sélection ≥ 44 px'); }
// 3. plage inversée refusée
await p.click('.qx [data-m=period]'); await waitPrev(); await setF('du', '2026-12-11'); await setF('au', '2026-12-09');
ok(!!(await p.$('.qx [role=alert]')) && await p.evaluate(() => document.querySelector('.qx [data-go]').disabled), 'période inversée : message + génération bloquée');
// 4. période 09 → 11 (bornes incluses) : 5 contrôles
await setF('au', '2026-12-11'); await setF('du', '2026-12-09'); t = await prevText();
ok(/5 contrôle\(s\)/.test(t) && /3 ouvrage\(s\)/.test(t), 'période 09–11 : bornes incluses, 5 contrôles (' + t.slice(0, 90) + ')');
// filtres
await setF('zone', '02'); t = await prevText(); ok(/1 contrôle\(s\)/.test(t), 'filtre zone 02 : 1 contrôle'); await setF('zone', '');
await setF('statut', 'reserve'); t = await prevText(); ok(/2 contrôle\(s\)/.test(t), 'filtre statut Réserve : 2 contrôles'); await setF('statut', '');
await setF('etat', 'planifie'); t = await prevText(); ok(/1 contrôle\(s\)/.test(t), 'filtre « planifiés ou reportés » : 1 contrôle'); await setF('etat', '');
await setF('tech', 'Abdessamad'); t = await prevText(); ok(/3 contrôle\(s\)/.test(t), 'filtre technicien : 3 contrôles'); await setF('tech', '');
await p.evaluate(() => { const el = document.querySelector('.qx [data-f=kind]'); el.value = 'zip'; el.dispatchEvent(new Event('change')); }); await waitPrev();
// 5. ZIP complet : vrai téléchargement
const z1 = await dl(); ok(/Grand_Stade_Casablanca_Qualite_2026-12-09_au_2026-12-11\.zip$/.test(z1.name), 'ZIP : nom ' + z1.name);
const zf = fflate.unzipSync(new Uint8Array(z1.buf)), names = Object.keys(zf), R = 'Grand_Stade_Casablanca_Qualite_2026-12-09_au_2026-12-11/';
ok(names.every(n => n.startsWith(R)) && names.some(n => n === R + '00_Manifeste.json') && names.some(n => /Rapport_Qualite_2026-12-09_au_2026-12-11\.pdf$/.test(n)) && names.some(n => /Suivi_Qualite_.*\.xlsx$/.test(n)), 'ZIP : racine, rapport PDF général, classeur Excel général');
ok(['09', '10', '11'].every(d => names.some(n => n.includes(`Rapports_journaliers/Rapport_2026-12-${d}.pdf`))), 'ZIP : un rapport journalier par date');
ok(names.filter(n => n.endsWith('Fiche_individuelle.pdf')).length === 5, 'ZIP : une fiche individuelle par contrôle (5)');
ok(!names.some(n => /compil|secret|autre/i.test(n)), 'ZIP : ni PDF compilé, ni pièce d’un autre projet');
const pvEntry = names.find(n => /Z12_R\+6_Plancher_D3-D4_[^/]+\/01_PV_Reception\/.*20261209/.test(n)), anEntry = names.find(n => /05_Photos_Reserves\/.*20261210/.test(n));
ok(pvEntry && sha(zf[pvEntry]) === fx.pv && anEntry && sha(zf[anEntry]) === fx.anom, 'ZIP : PV et photo d’anomalie identiques octet pour octet aux originaux');
const man = JSON.parse(new TextDecoder().decode(zf[R + '00_Manifeste.json']));
ok(man.fichiers.every(m => sha(zf[R + m.chemin]) === m.sha256) && !/https?:\/\//.test(JSON.stringify(man)), 'manifeste : empreinte SHA-256 vérifiée pour chaque pièce, aucune URL');
fs.writeFileSync('ci-out/qd/recette_dossier_qualite.zip', z1.buf);
const xl = fflate.unzipSync(zf[names.find(n => /\.xlsx$/.test(n))]); ok(!!xl['xl/workbook.xml'] && !!xl['xl/worksheets/sheet2.xml'], 'Excel : classeur ouvrable (workbook, feuilles)');
const rp = zf[names.find(n => /Rapport_Qualite_.*\.pdf$/.test(n))]; ok(Buffer.from(rp.slice(0, 5)).toString() === '%PDF-', 'PDF général : signature %PDF');
// 6. PDF seul / Excel seul
await openCenter(); await waitPrev(); await setF('du', '2026-12-11'); await p.evaluate(() => { const el = document.querySelector('.qx [data-f=kind]'); el.value = 'pdf'; el.dispatchEvent(new Event('change')); }); await waitPrev();
const d2 = await dl(); ok(/\.pdf$/.test(d2.name) && d2.buf.slice(0, 5).toString() === '%PDF-' && d2.buf.length > 2000, 'PDF seul : téléchargement réel (' + d2.name + ', ' + d2.buf.length + ' o)');
await openCenter(); await waitPrev(); await setF('du', '2026-12-11'); await p.evaluate(() => { const el = document.querySelector('.qx [data-f=kind]'); el.value = 'xlsx'; el.dispatchEvent(new Event('change')); }); await waitPrev();
const d3 = await dl(); ok(/\.xlsx$/.test(d3.name) && d3.buf.slice(0, 2).toString() === 'PK' && !!fflate.unzipSync(new Uint8Array(d3.buf))['xl/workbook.xml'], 'Excel seul : téléchargement réel (' + d3.name + ')');
// 7. Android : écriture par tranches + feuille de partage ; annulation = rien annoncé
await p.evaluate(() => { window.__fs = {}; window.__shared = null; window.Capacitor = { Plugins: {
  Filesystem: { writeFile: async ({ path, data }) => { __fs[path] = [data]; }, appendFile: async ({ path, data }) => { __fs[path].push(data); }, stat: async ({ path }) => ({ size: atob(__fs[path].join('')).length }), getUri: async ({ path }) => ({ uri: 'file:///cache/' + path }), deleteFile: async ({ path }) => { delete __fs[path]; }, readdir: async () => ({ files: [] }) },
  Share: { share: async (o) => { window.__shared = o; } } } }; });
await openCenter(); await waitPrev(); await setF('du', '2026-12-11'); await p.evaluate(() => { const el = document.querySelector('.qx [data-f=kind]'); el.value = 'zip'; el.dispatchEvent(new Event('change')); }); await waitPrev();
await p.click('.qx [data-go]'); await p.waitForFunction(() => window.__shared, null, { timeout: 60000 });
const an = await p.evaluate(async () => { const parts = Object.values(window.__fs)[0]; const u = Uint8Array.from(atob(parts.join('')), c => c.charCodeAt(0)); return { shared: window.__shared.files.length, title: window.__shared.title, b64: parts.join(''), head: String.fromCharCode(u[0], u[1]) }; });
const zA = fflate.unzipSync(new Uint8Array(Buffer.from(an.b64, 'base64')));
ok(an.shared === 1 && an.head === 'PK' && /Qualite_2026-12-11\.zip$/.test(an.title) && Object.keys(zA).some(n => /Fiche_individuelle\.pdf$/.test(n)), 'Android (simulé) : ZIP écrit puis feuille de partage ouverte, archive valide');
await p.waitForTimeout(300); await p.evaluate(() => { window.__shared = null; window.Capacitor.Plugins.Share.share = async () => { throw new Error('Share canceled'); }; });
await openCenter(); await waitPrev(); await setF('du', '2026-12-11'); await p.click('.qx [data-go]'); await p.waitForFunction(() => /annulé/i.test(document.getElementById('toast').textContent), null, { timeout: 30000 }).catch(() => {});
ok(await p.evaluate(() => /annulé — rien n’a été enregistré/.test(document.getElementById('toast').textContent)), 'Android : partage annulé → aucun succès annoncé');
await p.evaluate(() => { delete window.Capacitor; });
// 1.0.402 : dossier d'UN ouvrage → contenu au choix, « Exporter en PDF » (plus de « Générer »), PDF réel téléchargé
{ await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(e => e.remove()));
  await p.evaluate(async () => { const day = (await DB.byProject('receptions', window.__pr.id)).find(d => (d.rows || []).some(r => r.element)); const r = day.rows.find(x => x.element); QD.exportOuvrage(window.__pr, day, r); });
  await p.waitForSelector('.qxo [data-go]'); const ui = await p.evaluate(() => ({ cats: document.querySelectorAll('.qxo [data-cat]').length, btn: document.querySelector('.qxo [data-go]').textContent.trim(), gen: /générer/i.test(document.querySelector('.qxo').textContent) }));
  ok(ui.cats === 8 && /Exporter en PDF/.test(ui.btn) && !ui.gen, 'dossier ouvrage : 8 contenus à cocher, bouton « Exporter en PDF », jamais « générer » ' + JSON.stringify(ui));
  await p.uncheck('.qxo [data-cat=photo]');
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('.qxo [data-go]')]); const f = path.join(tmp, d.suggestedFilename()); await d.saveAs(f);
  const head = fs.readFileSync(f).subarray(0, 5).toString(); ok(head === '%PDF-' && /^Dossier_.*\.pdf$/.test(d.suggestedFilename()), 'dossier ouvrage : PDF réel (' + d.suggestedFilename() + ', ' + fs.statSync(f).size + ' o)');
  fs.copyFileSync(f, 'ci-out/qd/dossier-ouvrage.pdf'); }
// 8. accès refusé
await p.evaluate(() => { document.querySelectorAll('.sheet-bg').forEach(e => e.remove()); window.Team = { lvl: () => 0 }; QD.openExportCenter(window.__pr, null, 'Ferraillage'); }); await p.waitForTimeout(400);
ok(!(await p.$('.qx')) && /Accès refusé/.test(await p.evaluate(() => document.body.innerText)), 'accès révoqué : export refusé, aucun écran de génération');
await p.evaluate(() => { delete window.Team; });
ok(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs[0] : ''));
await b.close(); srv.close();
console.log(fails.length ? `\n${fails.length} échec(s)` : '\nQuality Export Center : OK');
process.exit(fails.length ? 1 : 0);
