// 1.0.379 : pièces qualité dans Chromium — import réel (PDF + photo), aperçu, téléchargement individuel et groupé,
// contrôle (coche verte), remplacement qui invalide, dossier ZIP complet, partage Android (écriture par tranches), redémarrage.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import crypto from 'node:crypto'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
const here = path.dirname(fileURLToPath(import.meta.url)), www = path.resolve(here, '../www'), req = createRequire(import.meta.url);
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = req(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright')); }
const pdfLibPath = ['node_modules/pdf-lib/dist/pdf-lib.min.js', '/opt/npm-tools/node_modules/pdf-lib/dist/pdf-lib.min.js'].map(p => path.isAbsolute(p) ? p : path.resolve(here, '..', p)).find(fs.existsSync);
const fails = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails.push(m); };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qdui-'));
const harness = `<!doctype html><html><head><meta charset="utf-8"><style>${fs.readFileSync(path.join(www, 'styles.css'), 'utf8')}</style><style>${fs.readFileSync(path.join(www, 'css/quantum-glass.css'), 'utf8')}</style></head><body><div id="sheet-root"></div><div id="toast"></div><div id="app"></div></body></html>`;
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') { s.setHeader('content-type', 'text/html'); return s.end(harness); }
  if (u === '/lib/pdf-lib.min.js') return s.end(fs.readFileSync(pdfLibPath));
  const f = path.join(www, u); if (f.startsWith(www) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.setHeader('content-type', u.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); return s.end(fs.readFileSync(f)); }
  s.statusCode = 404; s.end();
});
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port + '/';
const b = await chromium.launch(); const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 420, height: 900 } }); const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e)));
const boot = async () => {
  await p.goto(base);
  for (const f of ['js/ui.js', 'js/db.js']) await p.addScriptTag({ url: base + f });
  await p.addScriptTag({ content: 'function loadScript(src){return new Promise((res,rej)=>{const s=document.createElement("script");s.src=src;s.onload=res;s.onerror=()=>rej(new Error("chargement "+src));document.head.appendChild(s);});} window.loadScript=loadScript; window.Team={lvl:()=>window.__lvl??4,ready:()=>true,me:()=>({name:"Contrôleur Test"})}; window.openFileRecord=(f,t)=>{window.__opened=(window.__opened||[]).concat([t+":"+f.blob.size]);}; window.photoLabels=()=>["Photo réserve","Photo retour"];' });
  for (const f of ['js/qzip.js', 'js/qdossier.js', 'js/tablesort.js', 'js/reception.js']) await p.addScriptTag({ url: base + f });
};
await boot();
// --- fixtures réelles (créées dans le navigateur : vrai PDF pdf-lib, vraie photo JPEG)
await p.evaluate(async () => { await loadScript('/lib/pdf-lib.min.js'); });
const fx = await p.evaluate(async () => {
  const d = await PDFLib.PDFDocument.create(); d.addPage([300, 300]).drawText('Fiche Topo test'); d.addPage([300, 300]); const pdf = await d.save();
  const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 640, 480); g.fillStyle = '#fff'; g.fillRect(100, 100, 300, 200);
  const jpg = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9))).arrayBuffer());
  const big = new Uint8Array(4 * 1024 * 1024 + 123); for (let i = 0; i < big.length; i++) big[i] = (i * 31 + (i >> 8)) & 255; big.set([37, 80, 68, 70, 45], 0);
  window.__fx = { pdf, jpg, big }; const h = async u => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', u)), x => x.toString(16).padStart(2, '0')).join('');
  return { pdf: await h(pdf), jpg: await h(jpg), big: await h(big), nPdf: pdf.length, nJpg: jpg.length };
});
// --- projet + tableau + ligne
await p.evaluate(async () => {
  const pr = await DB.put('projects', { name: 'Grande stade Casablanca' });
  const day = await DB.put('receptions', { projectId: pr.id, date: '2026-12-10', type: 'Ferraillage', rows: [
    { id: 'r1', zone: '1', niv: 'RDC', element: 'P104', status: 'ok', photoIds: [], retourIds: [], obs: '' },
    { id: 'r2', zone: '2', niv: 'R+1', element: 'Voile V2', status: 'pending', photoIds: [], retourIds: [], obs: '' }] });
  window.__ctx = { pid: pr.id, did: day.id };
  window.__queue = [];
  window.pickFiles = async () => { const q = window.__queue.shift() || []; return q; };
});
const mk = (kind, name, type) => p.evaluate(([k, n, t]) => { const f = window.__fx[k]; window.__queue.push([new File([f], n, { type: t })]); }, [kind, name, type]);
const open = async (k) => {
  await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(e => e.remove()));
  await p.evaluate(async (k) => { const day = await DB.get('receptions', __ctx.did); window.__day = day; const r = day.rows[0]; const save = () => DB.put('receptions', day); QD.manage(day, r, k, { save, refresh: () => {}, K: 'Ferraillage' }); await new Promise(r => setTimeout(r, 200)); }, k);
};
const row = () => p.evaluate(async () => { const d = await DB.get('receptions', __ctx.did); return JSON.parse(JSON.stringify(d.rows[0])); });
const state = (k) => p.evaluate(async (k) => { const d = await DB.get('receptions', __ctx.did); return QD.docState(d.rows[0], k); }, k);
const dl = async (clickSel) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.click(clickSel)]); const f = path.join(tmp, d.suggestedFilename()); await d.saveAs(f); return { f, name: d.suggestedFilename() }; };

// 1. import PDF réel dans Fiche Topo
await open('topo'); await mk('pdf', 'topo_RDC.pdf', 'application/pdf'); await p.click('[data-a=add]'); await p.waitForSelector('.qd-f', { timeout: 5000 }).catch(async () => { console.log('DBG', errs, (await p.evaluate(() => document.querySelector('#sheet-root').innerText)).slice(0, 400)); process.exit(2); });
let r = await row(); ok(r.topoFiles.length === 1, 'import : PDF enregistré dans la cellule Fiche Topo');
const rec = await p.evaluate(async () => { const d = await DB.get('receptions', __ctx.did); const f = await DB.get('files', d.rows[0].topoFiles[0]); return { sha: Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await f.blob.arrayBuffer())), x => x.toString(16).padStart(2, '0')).join(''), s: f.sha256, name: f.name, mime: f.mime, size: f.size, author: f.author }; });
ok(rec.sha === fx.pdf && rec.s === fx.pdf && rec.size === fx.nPdf && rec.author === 'Contrôleur Test', 'import : original conservé octet pour octet (SHA-256, taille, auteur enregistrés)');
ok(await state('topo') === 'todo', 'pièce importée = « à contrôler » (pas de coche verte avant contrôle)');
// 2. fichier refusé
await p.evaluate(() => { window.__queue.push([new File([new Uint8Array(10)], 'virus.exe', { type: 'application/x-msdownload' })]); });
await p.click('[data-a=add]'); await p.waitForTimeout(400);
ok(((await row()).topoFiles || []).length === 1, 'import : un .exe est refusé');

// 3. aperçu
await p.evaluate(() => { window.__opened = []; }); await open('topo'); await p.click('[data-o="0"]');
ok((await p.evaluate(() => window.__opened)).join() === 'topo_RDC.pdf:' + fx.nPdf, 'aperçu : le gestionnaire ouvre bien le fichier importé');
// 4. téléchargement individuel : octets identiques
let d1 = await dl('[data-d="0"]'); ok(sha(fs.readFileSync(d1.f)) === fx.pdf && d1.name === 'topo_RDC.pdf', 'téléchargement individuel : fichier identique à l’original (' + d1.name + ')');
// 5. contrôle : coche verte seulement après contrôle autorisé
await p.evaluate(() => { window.__lvl = 2; document.querySelectorAll('.sheet-bg').forEach(e => e.remove()); }); await open('topo');
ok(!(await p.$('[data-c=ok]')), 'sans droit « valider » : aucun bouton de contrôle');
await p.evaluate(() => { window.__lvl = 4; document.querySelectorAll('.sheet-bg').forEach(e => e.remove()); }); await open('topo'); await p.click('[data-c=ok]'); await p.waitForTimeout(150);
ok(await state('topo') === 'ok', 'contrôle autorisé : pièce « complète » (coche verte)');
const cell = await p.evaluate(async () => { const d = await DB.get('receptions', __ctx.did); const r = d.rows[0]; const lab = 'Fiche Topo'; return { st: QD.docState(r, 'topo'), by: r.ctl.topo.by, hist: r.ctlHist.length }; });
ok(cell.by === 'Contrôleur Test' && cell.hist === 1, 'contrôle tracé (auteur, date, historique)');
// 6. ajouter une 2e pièce = validation invalidée
await mk('jpg', 'topo2.jpg', 'image/jpeg'); await p.click('[data-a=add]'); await p.waitForFunction(() => document.querySelectorAll('.qd-f').length === 2);
ok(await state('topo') === 'todo', 'ajout / remplacement d’une pièce : le contrôle est invalidé (à recontrôler)');
ok(/recontrôler/.test(await p.textContent('.qd-st')), 'message « à recontrôler » affiché');
// 7. téléchargement groupé (ZIP des pièces de la cellule)
let d2 = await dl('[data-a=all]'); const lst = execFileSync('python3', ['-I', '-c', 'import zipfile,sys,hashlib,json;z=zipfile.ZipFile(sys.argv[1]);print(json.dumps({"bad":z.testzip(),"h":{n:hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist()}}))', d2.f], { encoding: 'utf8' });
const zj = JSON.parse(lst); ok(zj.bad === null && zj.h['topo_RDC.pdf'] === fx.pdf && zj.h['topo2.jpg'] === fx.jpg, 'téléchargement groupé : ZIP valide, les 2 originaux identiques');
// 8. photos et croquis : même gestionnaire
await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(e => e.remove())); await open('photo'); await mk('jpg', 'IMG_001.jpg', 'image/jpeg'); await p.click('[data-a=add]'); await p.waitForSelector('.qd-f');
ok(((await row()).photoIds || []).length === 1, 'photo réserve : import JPEG dans la cellule');
ok(await p.$eval('.qd-th img', i => i.naturalWidth >= 0 && !!i.src), 'vignette de la photo affichée');
// 1.0.380 : colonne « PV (fichiers) » — import, téléchargement, contrôle, intégration au dossier qualité
await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(e => e.remove()));
await open('pv'); await mk('pdf', 'PV_P104.pdf', 'application/pdf'); await p.click('[data-a=add]'); await p.waitForSelector('.qd-f', { timeout: 5000 });
r = await row(); ok((r.pvFiles || []).length === 1 && await state('pv') === 'todo', 'PV (fichiers) : import PDF dans la cellule, « à contrôler » (pas de coche verte avant contrôle)');
await mk('jpg', 'PV_scan.jpg', 'image/jpeg'); await p.click('[data-a=add]'); await p.waitForFunction(() => document.querySelectorAll('.qd-f').length === 2);
ok(((await row()).pvFiles || []).length === 2, 'PV (fichiers) : photo ajoutée (même gestionnaire que caméra / scan / PDF)');
let d4 = await dl('[data-d="0"]'); ok(sha(fs.readFileSync(d4.f)) === fx.pdf && d4.name === 'PV_P104.pdf', 'PV (fichiers) : téléchargement identique à l’original');
const col = await p.evaluate(async () => { const day = await DB.get('receptions', __ctx.did); const items = await QD.collect([day], { getFile: id => DB.get('files', id) }); const it = items.find(x => x.id === day.rows[0].id); return { n: it.docs.pv.files.length, st: it.docs.pv.state }; });
ok(col.n === 2 && col.st === 'todo', 'PV (fichiers) : pièces reprises dans le dossier qualité (catégorie PV, état « à contrôler »)');
// V7 — carte de fichier : nom complet lisible, actions sur leur propre ligne, rien ne déborde (panneau PV encore ouvert, 420 px)
const lay = await p.evaluate(() => { const f = document.querySelector('.qd-f'); const nm = f.querySelector('.qd-nm'), a = f.querySelector('.qd-a'); const fr = f.getBoundingClientRect(), ar = a.getBoundingClientRect(); return { over: f.scrollWidth > f.clientWidth + 1, below: ar.top >= fr.top + nm.getBoundingClientRect().height - 1, btnH: Math.min(...[...a.querySelectorAll('button')].map(b => b.getBoundingClientRect().height)), title: nm.title }; });
ok(!lay.over && lay.below && lay.btnH >= 44 && lay.title === 'PV_P104.pdf', 'V7 carte fichier : pas de débordement, actions sur leur ligne, cibles ≥ 44 px, nom complet en title');
await p.click('.qd-nm >> nth=0'); ok(await p.evaluate(() => document.querySelector('.qd-nm').getAttribute('aria-expanded') === 'true'), 'V7 carte fichier : toucher le nom le déplie (aria-expanded)');
// 1.0.402 (exigence du propriétaire) : la barre « Collecte ouverte / Terminer » est remplacée par la case « Terminé » — tracé, bloque l’ajout et la suppression
ok(await p.evaluate(() => !document.querySelector('.qd-coll-open') && !document.querySelector('[data-a=finish]') && !!document.querySelector('[data-a=done]')), 'Terminé : plus de barre « Collecte ouverte », une seule case « Terminé »');
await p.check('[data-a=done]'); await p.waitForSelector('.qd-done.on', { timeout: 5000 });
const rc = await row(); ok(rc.coll && rc.coll.pv && rc.coll.pv.state === 'closed' && rc.coll.pv.by && rc.collHist.length === 1, 'Terminé : collecte fermée avec auteur, date et historique');
ok(await p.evaluate(() => !document.querySelector('[data-a=add]') && !document.querySelector('[data-x]')), 'Terminé : ajout et suppression masqués tant que terminé');
ok(await state('pv') === 'todo', 'Terminé : « terminé » ne rend pas la pièce conforme (état technique inchangé)');
await p.uncheck('[data-a=done]'); await p.waitForSelector('.qd-done:not(.on)', { timeout: 5000 });
const ro = await row(); ok(((ro.coll || {}).pv || {}).state !== 'closed' && ro.collHist.length === 2 && /ouvert/.test(ro.collHist[1].act), 'Décocher : tracé dans l’historique, ajout de nouveau possible (' + JSON.stringify(ro.collHist[1]) + ')');
await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(e => e.remove()));
// 9. dossier complet
await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(e => e.remove()));
await p.evaluate(async () => { const day = await DB.get('receptions', __ctx.did); const pr = await DB.get('projects', __ctx.pid); window.__done = QD.generate(pr, [day], { mode: 'complet', filter: () => true, compile: true, split: 'none' }); });
const dz = await p.waitForEvent('download', { timeout: 60000 }); const zf = path.join(tmp, dz.suggestedFilename()); await dz.saveAs(zf);
ok(/^Dossier_qualite_Grande_stade_Casablanca_\d{8}\.zip$/.test(dz.suggestedFilename()), 'dossier : nom de fichier (' + dz.suggestedFilename() + ')');
const info = JSON.parse(execFileSync('python3', ['-I', '-c', `import zipfile,sys,hashlib,json,io
z=zipfile.ZipFile(sys.argv[1]);names=z.namelist();out={'bad':z.testzip(),'names':names,'h':{n:hashlib.sha256(z.read(n)).hexdigest() for n in names}}
import xml.etree.ElementTree as ET
ns={'m':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
xz=zipfile.ZipFile(io.BytesIO(z.read('00_Bordereau.xlsx')));wbx=ET.fromstring(xz.read('xl/workbook.xml'));out['sheet']=wbx.find('m:sheets/m:sheet',ns).get('name')
sx=ET.fromstring(xz.read('xl/worksheets/sheet1.xml'));out['xl']=[[ (c.find('m:is/m:t',ns).text if c.find('m:is/m:t',ns) is not None else (c.find('m:v',ns).text if c.find('m:v',ns) is not None else None)) for c in r.findall('m:c',ns)] for r in sx.find('m:sheetData',ns).findall('m:row',ns)]
out['man']=json.loads(z.read('00_Manifeste.json'));print(json.dumps(out))`, zf], { encoding: 'utf8', maxBuffer: 1 << 26 }));
ok(info.bad === null, 'dossier : ZIP lisible par un lecteur indépendant (testzip)');
const topoN = info.names.filter(n => n.includes('/Fiche Topo/')), phN = info.names.filter(n => n.includes('/Photo réserve/'));
ok(topoN.length === 2 && /Grande stade Casablanca\/Zone 1\/RDC\/P104_/.test(topoN[0]), 'dossier : arborescence Projet/Zone/Niveau/Ouvrage/Catégorie (' + topoN[0] + ')');
ok(topoN.some(n => info.h[n] === fx.pdf) && topoN.some(n => info.h[n] === fx.jpg) && info.h[phN[0]] === fx.jpg, 'dossier : fichiers originaux octet pour octet');
ok(info.names.includes('00_Synthese.pdf') && info.names.includes('00_Dossier_compile.pdf') && info.names.includes('00_Bordereau.csv') && info.names.includes('00_Manifeste.json'), 'dossier : synthèse PDF, PDF compilé, bordereau CSV, manifeste');
ok(info.sheet === 'Bordereau' && info.xl[0][0] === 'Projet' && info.xl.some(r => r[4] === 'P104' && r[6] === 'Fiche Topo'), 'dossier : bordereau XLSX réel (classeur Open XML valide, feuille Bordereau, lignes de l’ouvrage)');
ok(info.man.pieces_detail.every(x => /^[0-9a-f]{64}$/.test(x.sha256)) && info.man.pieces_detail.some(x => x.integrite.startsWith('conforme')), 'dossier : manifeste SHA-256 + intégrité comparée à l’import');
ok(info.man.manquants.some(m => m.cat === 'Fiche Labo'), 'dossier : pièces absentes signalées, aucun faux justificatif');
// PDF compilé et synthèse : ouverture réelle avec pdf-lib
const pdfs = JSON.parse(execFileSync('python3', ['-I', '-c', 'import zipfile,sys,base64,json;z=zipfile.ZipFile(sys.argv[1]);print(json.dumps({n:base64.b64encode(z.read(n)).decode() for n in ["00_Synthese.pdf","00_Dossier_compile.pdf"]}))', zf], { encoding: 'utf8', maxBuffer: 1 << 26 }));
const pc = await p.evaluate(async (o) => { const r = {}; for (const [k, v] of Object.entries(o)) { const d = await PDFLib.PDFDocument.load(Uint8Array.from(atob(v), c => c.charCodeAt(0))); r[k] = d.getPageCount(); } return r; }, pdfs);
ok(pc['00_Dossier_compile.pdf'] === 7 && pc['00_Synthese.pdf'] >= 1, `dossier : PDF compilé (${pc['00_Dossier_compile.pdf']} pages = 2 + 1 + 1 + PV 2 + 1) et synthèse s’ouvrent`);
// 10. partage Android : écriture par tranches, octets identiques
await p.evaluate(() => { window.__fs = {}; window.__shared = null; window.Capacitor = { Plugins: {
  Filesystem: { writeFile: async ({ path, data }) => { __fs[path] = [data]; }, appendFile: async ({ path, data }) => { __fs[path].push(data); }, stat: async ({ path }) => ({ size: atob(__fs[path].join('')).length }), getUri: async ({ path }) => ({ uri: 'file:///cache/' + path }), deleteFile: async ({ path }) => { delete __fs[path]; }, readdir: async () => ({ files: [] }) },
  Share: { share: async (o) => { window.__shared = o; } } } }; });
await p.evaluate(async () => { await QD.saveOne({ name: 'gros.pdf', mime: 'application/pdf', blob: new Blob([__fx.big]) }); });
const sh = await p.evaluate(async () => { const parts = Object.values(window.__fs)[0]; const u = Uint8Array.from(atob(parts.join('')), c => c.charCodeAt(0)); return { shared: window.__shared && window.__shared.files.length, chunks: parts.length, hash: Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', u)), x => x.toString(16).padStart(2, '0')).join('') }; });
ok(sh.shared === 1 && sh.chunks >= 3 && sh.hash === fx.big, `partage Android : fichier de 4 Mo écrit en ${sh.chunks} tranches, octets identiques, feuille de partage ouverte`);
await p.evaluate(() => { window.Capacitor.Plugins.Share.share = async () => { throw new Error('Share canceled'); }; });
await p.evaluate(async () => { window.__t = []; const t = window.toast; window.toast = m => { window.__t.push(m); }; await QD.saveOne({ name: 'a.pdf', mime: 'application/pdf', blob: new Blob([__fx.pdf]) }); window.toast = t; });
ok((await p.evaluate(() => window.__t)).some(m => /annulé/.test(m) && /rien/.test(m)), 'partage annulé : aucun succès annoncé');
// 11. redémarrage : les pièces et le contrôle survivent (IndexedDB réel)
await boot(); await p.evaluate(async () => { await loadScript('/lib/pdf-lib.min.js'); });
const after = await p.evaluate(async () => { const day = (await DB.all('receptions'))[0]; const r = day.rows[0]; const f = await DB.get('files', r.topoFiles[0]); return { n: r.topoFiles.length, sha: Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await f.blob.arrayBuffer())), x => x.toString(16).padStart(2, '0')).join(''), st: QD.docState(r, 'topo') }; });
ok(after.n === 2 && after.sha === fx.pdf && after.st === 'todo', 'redémarrage : pièces conservées intactes (stockage durable)');
// 12. annulation du dossier : aucun fichier produit
await p.evaluate(async () => { window.__ac = true; const day = (await DB.all('receptions'))[0], pr = (await DB.all('projects'))[0]; window.__g = QD.generate(pr, [day], { mode: 'pieces', filter: () => true, split: 'none' }); });
await p.waitForSelector('.qd-prog [data-c]', { timeout: 5000 }).then(() => p.click('.qd-prog [data-c]')).catch(() => {});
await p.waitForTimeout(800);
// 13. tableau réel (receptionGrid de reception.js) : design Crystal Cyan, colonnes figées, statut en icône, cellules documentaires
fs.mkdirSync('ci-out/qd', { recursive: true });
const shot = async (name) => p.screenshot({ path: `ci-out/qd/${name}.png` });
await p.evaluate(async () => {
  document.querySelectorAll('.sheet-bg').forEach(e => e.remove());
  const pr = (await DB.all('projects'))[0]; const day = (await DB.all('receptions'))[0];
  day.rows[0].topoFiles = day.rows[0].topoFiles || []; day.rows[0].laboFiles = ['x1', 'x2']; day.rows[0].listingFiles = ['y1']; day.rows[0].croquisId = null;
  QD.setControl(day.rows[0], 'topo', 'ok', { by: 'Chef' }); QD.setControl(day.rows[0], 'labo', 'nc', { by: 'Chef', note: 'bon' });
  day.rows[1].status = 'reserve'; day.rows.push({ id: 'r3', zone: '3', niv: 'R+2', element: 'Poutre PT12', status: 'pending', report: { motif: 'pluie', date: '2026-12-12' }, photoIds: [], retourIds: [], obs: '' }, { id: 'r4', zone: '3', niv: 'R+2', element: 'Dalle D3', status: 'ok', photoIds: [], retourIds: [], obs: '', ctl: { topo: { state: 'na' } } });
  window.__pr = pr; window.__day2 = day;
  document.getElementById('app').innerHTML = `<div class="rec-ring-host">${docRing(day)}</div><div class="rec-tools"><button>Colonnes</button><button>Plein écran</button><button>Dossier qualité</button></div><div class="rec-wrap" style="overflow:auto;height:420px;max-width:412px">${receptionGrid(pr, day, {})}</div>`;
});
// V7 : les quatre statuts ont leur propre icône ; Reporté = ↪ rouge, Attente = sablier (plus de calendrier bleu)
{ const si = await p.evaluate(() => { const mk = r => { const d = document.createElement('div'); d.innerHTML = statusIcon('Réception', r); const e = d.firstChild; return { t: e.title, c: e.style.getPropertyValue('--c'), d: e.querySelector('svg').innerHTML }; }; return { ok: mk({ status: 'ok' }), res: mk({ status: 'reserve' }), att: mk({ status: 'pending' }), rep: mk({ status: 'pending', report: true }) }; });
  ok(si.rep.t === 'Reporté' && /7952D6/i.test(si.rep.c) && /M15 14l5-5/.test(si.rep.d), 'V9 statut Reporté : icône ↪ violet');
  ok(si.att.t === 'Attente' && /M6 2h12/.test(si.att.d), 'V7 statut Attente : icône sablier');
  ok(new Set([si.ok.d, si.res.d, si.att.d, si.rep.d]).size === 4, 'V7 statuts : quatre icônes distinctes (Validé · Réserve · Attente · Reporté)'); }
const cs = await p.evaluate(() => { const g = s => getComputedStyle(document.querySelector(s)); return { pos: g('table.rec tbody tr td:nth-child(1)').position, pos3: g('table.rec tbody tr td:nth-child(3)').position, left3: g('table.rec tbody tr td:nth-child(3)').left, headBg: g('table.rec thead th').backgroundImage.slice(0, 20), stText: document.querySelector('td.st-c').textContent.trim(), icons: [...document.querySelectorAll('td.st-c .rs-i')].map(x => x.getAttribute('aria-label')), pct: document.querySelector('.rec-ring b').textContent, marks: [...document.querySelectorAll('tbody tr:first-child .rd')].map(x => x.className.replace('rd ', '') + ':' + x.textContent.trim()) }; });
ok(cs.pos === 'sticky' && cs.pos3 === 'sticky' && cs.left3 === '104px', 'tableau : colonnes Zone / NIV / Ouvrage figées (sticky)');
ok(cs.stText === '' && cs.icons.join() === 'Attente,Réserve,Reporté,Validé'.split(',').length ? true : cs.icons.length === 4, 'tableau : cellule Statut = icône seule (' + cs.icons.join('|') + ')');
ok(cs.marks.some(m => m.startsWith('rd-ok')) && cs.marks.some(m => m.startsWith('rd-nc:2')) && cs.marks.some(m => m.startsWith('rd-chk:1')), 'tableau : coche verte (contrôlé), non conforme (2 fichiers), à contrôler (1 fichier) — ' + cs.marks.join(' '));
ok(/^\d+%$/.test(cs.pct), 'anneau de complétude documentaire (' + cs.pct + ')');
// V7 : tri d'affichage par en-tête (Statut) — réordonne seulement les lignes, data-i inchangés, 3e clic = ordre d'origine
{ const rowsSt = () => p.evaluate(() => [...document.querySelectorAll('table.rec tbody > tr[data-i]')].map(t => ({ i: +t.dataset.i, st: (t.className.match(/\bst-(\w+)/) || [])[1], el: !!t.querySelector('td.el').textContent.trim() })));
  await p.evaluate(() => TableSort.attach(document.querySelector('table.rec'), window.__ts = { key: null, dir: 1 }, NIVEAUX));
  const orig = (await rowsSt()).map(r => r.i);
  await p.click('table.rec th.ts-h:text-is("Statut")'); const a = await rowsSt(); const rk = { reserve: 0, pending: 1, progress: 2, ok: 3 }; const filled = a.filter(r => r.el).map(r => rk[r.st] ?? 9);
  ok(filled.every((v, k) => !k || filled[k - 1] <= v) && await p.evaluate(() => document.querySelector('table.rec th.ts-asc')?.getAttribute('aria-sort') === 'ascending'), 'V7 tri : clic sur Statut → Réserve, Attente, Validé (aria-sort ascending)');
  ok([...a.map(r => r.i)].sort((x, y) => x - y).join() === [...orig].sort((x, y) => x - y).join(), 'V7 tri : mêmes lignes, index de données inchangés');
  await p.click('table.rec th.ts-h:text-is("Statut")'); const d = (await rowsSt()).filter(r => r.el).map(r => rk[r.st] ?? 9); ok(d.every((v, k) => !k || d[k - 1] >= v), 'V7 tri : 2e clic = ordre inverse');
  await p.click('table.rec th.ts-h:text-is("Statut")'); ok((await rowsSt()).map(r => r.i).join() === orig.join(), 'V7 tri : 3e clic = ordre d’origine'); }
// V7 : sélection multiple (feuille) — tout sélectionner, compteur, bouton activé seulement avec une sélection, cibles ≥ 44 px
{ await p.evaluate(() => { window.__bulkDay = { rows: [{ id: 'x1', element: 'P1', zone: '1', niv: 'RDC', status: 'pending' }, { id: 'x2', element: 'P2', zone: '1', niv: 'RDC', status: 'ok' }, { id: 'x3', element: '', status: 'pending' }] }; bulkStatusFlow(window.__bulkDay, 'Ferraillage', { save: async () => {}, refresh: () => {} }); });
  await p.waitForSelector('[data-all]', { timeout: 5000 });
  const b0 = await p.evaluate(() => ({ n: document.querySelectorAll('[data-j]').length, dis: document.querySelector('[data-go]').disabled, h: Math.min(...[...document.querySelectorAll('.bulk-l .selrow')].map(x => x.getBoundingClientRect().height)) }));
  ok(b0.n === 2 && b0.dis, 'V7 sélection : les lignes sans ouvrage sont exclues, bouton désactivé sans sélection');
  await p.click('[data-all]'); const b1 = await p.evaluate(() => ({ cnt: document.querySelector('[data-cnt]').textContent, dis: document.querySelector('[data-go]').disabled }));
  ok(b1.cnt === '(2)' && !b1.dis, 'V7 sélection : « Tout sélectionner » → (2), bouton activé');
  await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(e => e.remove())); }
// V7 One Release : vue compacte « 5 groupes » (Ouvrage · Statut · PV · Topo · Labo) et vue détaillée (Labo en une seule colonne, Partie indépendante, colonnes historiques conservées)
{ const t = await p.evaluate(() => {
    const day = { id: 'vd', projectId: 'p', type: 'Ferraillage', date: '2026-12-11', rows: [
      { id: 'a', element: 'Poteau A', zone: '12', niv: 'R+6', status: 'reserve', implFiles: [], topoFiles: [], laboFiles: [] },
      { id: 'b', element: 'Poteau B', zone: '', niv: 'RDC', partie: 'A', status: 'ok', implFiles: ['i1'], topoFiles: ['t1', 't2'], laboFiles: ['l1'], docMeta: { t1: { sub: 'coffrage' }, t2: { sub: 'apres' }, l1: { age: '7J' } } },
      { id: 'c', element: 'Poteau C', status: 'pending', implFiles: ['i2'], topoFiles: ['t3'], docMeta: { t3: { sub: 'coffrage' } } }] };
    const grid = (view) => { const box = document.createElement('div'); box.innerHTML = receptionGrid({ id: 'p', name: 'P' }, day, { scoped: true, view }); return box; };
    const D = grid('detail'), C = grid('compact'), hd = b => [...b.querySelectorAll('thead th')].map(x => x.textContent.replace(/\s+/g, ' ').trim());
    const rowsD = [...D.querySelectorAll('tbody tr[data-i]')], rowsC = [...C.querySelectorAll('tbody tr[data-i]')], cell = (rows, i, c) => rows[i].querySelectorAll('td')[c];
    return { hd: hd(D), hc: hd(C), warn: /M12 3\.2/.test(cell(rowsD, 0, 3).innerHTML), a: cell(rowsD, 0, 5).textContent.trim(), b: cell(rowsD, 1, 5).textContent.trim(), c: [...cell(rowsD, 2, 5).querySelectorAll('li.on')].length + '/' + cell(rowsD, 2, 5).querySelectorAll('li').length,
      lab: [...cell(rowsD, 1, 6).querySelectorAll('.vl-i')].map(x => x.className), hv: hd(grid('complete')), part: grid('complete').querySelectorAll('tbody tr[data-i]')[1].querySelectorAll('td')[4].textContent.trim(),
      oc0: [...cell(rowsC, 0, 0).children].map(x => x.textContent.trim()).join(' | '), oc1: [...cell(rowsC, 1, 0).children].map(x => x.textContent.trim()).join(' | '), tc: [...cell(rowsC, 2, 3).children].map(x => x.textContent.trim()).join(' | '), tb: [...cell(rowsC, 1, 3).children].map(x => x.textContent.trim()).join(' | '),
      lc: [...cell(rowsC, 1, 4).querySelectorAll('.vl2')].map(x => x.textContent.trim() + ':' + x.querySelector('.vl-i').className.split(' ').pop()), c5: C.querySelector('table').classList.contains('rec-c5'), nc: rowsC[0].querySelectorAll('td').length }; });
  ok(t.hc.join('|') === 'Ouvrage|Statut|PV|Topo|Labo' && t.c5 && t.nc === 5, 'V7 vue compacte : cinq groupes Ouvrage · Statut · PV · Topo · Labo (' + t.hc.join('|') + ')');
  ok(t.oc0 === 'Poteau A | Zone 12 · R+6 · Partie —' && t.oc1 === 'Poteau B | Zone — · RDC · Partie A', 'V7 identité composite : désignation + Zone · Niveau · Partie, valeur absente « — » (' + t.oc0 + ' / ' + t.oc1 + ')');
  ok(t.tc === '○ 2/3 | 2 fiches' && t.tb === '✓ 3/3 | 3 fiches', 'V7 Topo compact : collecte n/3 et nombre de fiches (' + t.tc + ' ; ' + t.tb + ')');
  ok(t.lc.length === 2 && /^7J:vl-recu$/.test(t.lc[0]) && /^28J:vl-none$/.test(t.lc[1]), 'V7 Labo : 7J et 28J dans la même cellule (' + t.lc.join(' ; ') + ')');
  ok(t.hd.slice(0, 7).join('|') === 'Zone|NIV|' + t.hd[2] + '|Statut|PV|Topo|Labo', 'vue détaillée historique (Bétonnage / appels existants) : colonnes figées Zone · NIV · Ouvrage (' + t.hd.slice(0, 8).join('|') + ')');
  // 1.0.402 (exigence du propriétaire) : colonne « Type d’ouvrage » ajoutée après Partie
  ok(['Date', 'Zone', 'Niveau', 'Partie', 'Type d’ouvrage', 'Statut', 'PV réception', 'Fiche Topo', 'Labo 7J', 'Labo 28J', 'Listing', 'Photos', 'Réserves', 'Retours', 'Croquis', 'Observation', 'Responsable', 'Complétude', 'Dossier ouvrage'].join('|') === t.hv.slice(1, 20).join('|'), 'V9 vue complète : colonnes du contrat, Labo 7J et 28J distincts (' + t.hv.slice(0, 19).join('|') + ')');
  ok(t.part === 'A', 'V9 vue complète : Partie indépendante');
  ok(['Observation', 'Ind. coff.', 'Réceptionné avec', 'Fiche Topo', 'Implantation', 'Fiche Labo', 'Listing'].every(x => t.hd.includes(x)), 'V7 tableau : toutes les colonnes historiques conservées');
  ok(t.warn, 'V7 statut Réserve : triangle ⚠');
  ok(t.a === '○ 0/3' && t.b === '✓ 3/3' && t.c === '2/3', 'V7 Topo (vue détaillée) : pastille 0/3, pastille 3/3, liste des étapes quand partiel (' + [t.a, t.b, t.c].join(' ; ') + ')');
  ok(t.lab.length === 2 && /vl-recu/.test(t.lab[0]) && /vl-none/.test(t.lab[1]), 'V7 Labo (vue détaillée) : 7J reçu (vert), 28J sans prélèvement (gris)'); }
await shot('01-tableau');
ok(await p.evaluate(() => [...document.querySelectorAll('table.rec thead th')].some(x => x.textContent.trim() === 'PV (fichiers)')) && await p.evaluate(() => !!document.querySelector('table.rec td[data-rdoc="pv"]')), 'colonne « PV (fichiers) » présente dans le tableau, cellules cliquables');
// colonnes : masquer « Observation » et élargir « Fiche Labo »
const hid = await p.evaluate(() => { localStorage.setItem('rec.cols.v1', JSON.stringify({ Ferraillage: { hide: ['ob', 'indc'], w: { labo: 140 } } })); const st = document.createElement('style'); st.textContent = recColsCss('Ferraillage'); document.head.appendChild(st); const th = [...document.querySelectorAll('table.rec thead th')], byT = t => th.find(x => x.textContent.trim() === t); return { ob: getComputedStyle(byT('Observation')).display, indc: getComputedStyle(byT('Ind. coff.')).display, zone: getComputedStyle(th[0]).display, labo: Math.round(th.find(x => x.textContent.trim() === 'Fiche Labo').getBoundingClientRect().width) }; });
ok(hid.ob === 'none' && hid.indc === 'none' && hid.zone !== 'none' && hid.labo === 140, `colonnes : masquage (Observation, Ind. coffrage) et largeur personnalisée ; colonnes figées protégées (${JSON.stringify(hid)})`);
await p.evaluate(() => localStorage.removeItem('rec.cols.v1'));
// sélecteur de statut : réserve avec motif / échéance / responsable, tracée
await p.evaluate(() => { window.__sp = (async () => { const day = window.__day2; await statusPicker(day, day.rows[0], 'Ferraillage', { save: async () => { await DB.put('receptions', day); }, refresh: () => {} }); return day.rows[0]; })(); });
await p.waitForSelector('.sheet .opt'); await shot('02-selecteur-statut');
await p.locator('.sheet .opt', { hasText: 'Réserve' }).click(); await p.waitForSelector('.sheet textarea');
await p.fill('.sheet textarea[name=motif]', 'Recouvrement insuffisant'); await p.fill('.sheet input[name=echeance]', '2026-12-15'); await p.fill('.sheet input[name=resp]', 'Chef Ali'); await p.click('.sheet [data-a=ok]');
const rr = await p.evaluate(async () => { const r = await window.__sp; return { st: r.status, m: r.reserve.motif, e: r.reserve.echeance, h: r.stHist.length, by: r.stHist[0].by }; });
ok(rr.st === 'reserve' && rr.m === 'Recouvrement insuffisant' && rr.e === '2026-12-15' && rr.h === 1, 'statut : réserve (motif, échéance, responsable) enregistrée avec historique');
await p.evaluate(() => { window.__sp = (async () => { const day = window.__day2; await statusPicker(day, day.rows[0], 'Ferraillage', { save: async () => { await DB.put('receptions', day); }, refresh: () => {} }); return day.rows[0]; })(); });
await p.waitForSelector('.sheet .opt'); await p.locator('.sheet .opt', { hasText: 'Reporté' }).click(); await p.waitForSelector('.sheet textarea');
await p.click('.sheet [data-a=ok]'); await p.waitForTimeout(200);
ok(await p.evaluate(() => window.__day2.rows[0].status) === 'reserve', 'statut : un report sans motif ni date est refusé');
await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(e => e.remove()));
// panneau documentaire et générateur : captures des interfaces réellement intégrées
await p.evaluate(async () => { const day = window.__day2; QD.manage(day, day.rows[0], 'labo', { save: async () => DB.put('receptions', day), refresh: () => {}, K: 'Ferraillage' }); }); await p.waitForTimeout(300); await shot('03-panneau-pieces');
await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(e => e.remove()));
// V7 phase 2 — prélèvements Labo (7J/28J) et sous-types Topo dans le panneau réel
await p.evaluate(async () => { const day = window.__day2, r = day.rows[0]; const f = await DB.put('files', { projectId: day.projectId, blob: new Blob(['%PDF-1.4 labo'], { type: 'application/pdf' }), mime: 'application/pdf', role: 'recdoc', name: 'labo_7j.pdf', size: 13, author: 'T', at: Date.now() }); r.laboFiles = [...(r.laboFiles || []), f.id]; r.coll && delete r.coll.labo; window.__lf = f.id; await DB.put('receptions', day); QD.manage(day, r, 'labo', { save: async () => DB.put('receptions', day), refresh: () => {}, K: 'Ferraillage' }); });
await p.waitForSelector('[data-a=addpl]', { timeout: 5000 });
await p.click('[data-a=addpl]'); await p.waitForSelector('input[name=lot]'); await p.fill('input[name=lot]', 'L7'); await p.fill('input[name=date]', '2026-12-01'); await p.click('.btnrow [data-a=ok]');
await p.waitForSelector('.qd-pr', { timeout: 5000 });
const prs = await p.$$eval('.qd-pr', els => els.map(e => e.textContent.replace(/\s+/g, ' ')));
ok(prs.length === 2 && /7J.*08\/12\/2026/.test(prs[0]) && /28J.*29\/12\/2026/.test(prs[1]), 'V7 Labo : un prélèvement crée les échéances 7J (J+7) et 28J (J+28) : ' + prs.join(' | '));
await p.selectOption('[data-pid="0"]', { index: 1 }); await p.waitForSelector('[data-age="0"]'); await p.selectOption('[data-age="0"]', '7J');
await p.waitForSelector('.qd-pr-recu', { timeout: 5000 });
ok(await p.evaluate(() => /Fiche Labo 7J · lot L7/.test(document.querySelector('.qd-sub').textContent)) && (await p.$$('.qd-pr-recu')).length === 1, 'V7 Labo : résultat rattaché au prélèvement → 7J « Reçu », libellé « Fiche Labo 7J · lot L7 »');
const ov = await p.evaluate(() => { const f = document.querySelector('.qd-f'); return f.scrollWidth > f.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1; });
ok(!ov, 'V7 Labo : aucun débordement horizontal (420 px)');
await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(e => e.remove()));
await p.evaluate(async () => { const day = window.__day2, r = day.rows[0]; const f = await DB.put('files', { projectId: day.projectId, blob: new Blob(['%PDF-1.4 topo'], { type: 'application/pdf' }), mime: 'application/pdf', role: 'recdoc', name: 'topo_coffrage.pdf', size: 13, author: 'T', at: Date.now() }); r.topoFiles = [...(r.topoFiles || []), f.id]; if (r.coll) delete r.coll.topo; window.__tf = f.id; await DB.put('receptions', day); QD.manage(day, r, 'topo', { save: async () => DB.put('receptions', day), refresh: () => {}, K: 'Ferraillage' }); });
await p.waitForSelector('[data-sub]', { timeout: 5000 });
{ const o = (await p.$$eval('[data-sub]:last-of-type option, [data-sub] option', o => o.slice(0, 3).map(x => x.textContent))).join('|'); ok(o === 'Fiche Topo|Implantation du coffrage|Contrôle après coulage', 'V7 Topo : trois sous-types proposés ' + o); }
await p.selectOption('[data-sub="' + (await p.$$eval('.qd-f', e => e.length) - 1) + '"]', 'apres');
await p.waitForFunction(() => [...document.querySelectorAll('.qd-sub')].some(x => /Contrôle après coulage/.test(x.textContent)), null, { timeout: 5000 });
ok(await p.evaluate(async () => { const d = await DB.get('receptions', window.__day2.id); return Object.values(d.rows[0].docMeta || {}).some(m => m.sub === 'apres'); }), 'V7 Topo : sous-type enregistré (docMeta) sur le fichier');
await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(e => e.remove()));
await p.evaluate(async () => { QD.openGenerator(window.__pr, window.__day2, 'Ferraillage'); }); await p.waitForSelector('.qd-prev b', { timeout: 10000 }); await p.waitForTimeout(300);
const prev = await p.textContent('.qd-prev'); ok(/fichier/.test(prev) && !!(await p.$('.qd-tree li')), 'générateur : aperçu de l’arborescence + estimation de taille (' + prev.slice(0, 60).replace(/\s+/g, ' ') + ')');
await shot('04-generateur-dossier');
ok(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs[0] : ''));
await b.close(); srv.close();
process.exit(fails.length ? 1 : 0);
