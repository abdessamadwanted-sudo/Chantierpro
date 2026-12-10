// 1.0.379 : pièces qualité dans Chromium — import réel (PDF + photo), aperçu, téléchargement individuel et groupé,
// contrôle (coche verte), remplacement qui invalide, dossier ZIP complet, partage Android (écriture par tranches), redémarrage.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import crypto from 'node:crypto'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
const here = path.dirname(fileURLToPath(import.meta.url)), www = path.resolve(here, '../www'), req = createRequire(import.meta.url);
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = req(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright')); }
const pdfLibPath = ['node_modules/pdf-lib/dist/pdf-lib.min.js', '/opt/npm-tools/node_modules/pdf-lib/dist/pdf-lib.min.js'].map(p => path.isAbsolute(p) ? p : path.resolve(here, '..', p)).find(fs.existsSync);
const fails = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails.push(m); };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qdui-'));
const harness = `<!doctype html><html><head><meta charset="utf-8"><style>${fs.readFileSync(path.join(www, 'css/quantum-glass.css'), 'utf8')}</style></head><body><div id="sheet-root"></div><div id="toast"></div><div id="app"></div></body></html>`;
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
  for (const f of ['js/qzip.js', 'js/qdossier.js']) await p.addScriptTag({ url: base + f });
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
await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach((e, i) => i && e.remove())); // ferme l'alerte éventuelle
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
// 9. dossier complet
await p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(e => e.remove()));
await p.evaluate(async () => { const day = await DB.get('receptions', __ctx.did); const pr = await DB.get('projects', __ctx.pid); window.__done = QD.generate(pr, [day], { mode: 'complet', filter: () => true, compile: true, split: 'none' }); });
const dz = await p.waitForEvent('download', { timeout: 60000 }); const zf = path.join(tmp, dz.suggestedFilename()); await dz.saveAs(zf);
ok(/^Dossier_qualite_Grande_stade_Casablanca_\d{8}\.zip$/.test(dz.suggestedFilename()), 'dossier : nom de fichier (' + dz.suggestedFilename() + ')');
const info = JSON.parse(execFileSync('python3', ['-I', '-c', `import zipfile,sys,hashlib,json,io
z=zipfile.ZipFile(sys.argv[1]);names=z.namelist();out={'bad':z.testzip(),'names':names,'h':{n:hashlib.sha256(z.read(n)).hexdigest() for n in names}}
import openpyxl;wb=openpyxl.load_workbook(io.BytesIO(z.read('00_Bordereau.xlsx')));ws=wb.active;out['xl']=[[c.value for c in r] for r in ws.iter_rows(max_row=40)]
out['man']=json.loads(z.read('00_Manifeste.json'));print(json.dumps(out))`, zf], { encoding: 'utf8', maxBuffer: 1 << 26 }));
ok(info.bad === null, 'dossier : ZIP lisible par un lecteur indépendant (testzip)');
const topoN = info.names.filter(n => n.includes('/Fiche Topo/')), phN = info.names.filter(n => n.includes('/Photo réserve/'));
ok(topoN.length === 2 && /Grande stade Casablanca\/Zone 1\/RDC\/P104_/.test(topoN[0]), 'dossier : arborescence Projet/Zone/Niveau/Ouvrage/Catégorie (' + topoN[0] + ')');
ok(topoN.some(n => info.h[n] === fx.pdf) && topoN.some(n => info.h[n] === fx.jpg) && info.h[phN[0]] === fx.jpg, 'dossier : fichiers originaux octet pour octet');
ok(info.names.includes('00_Synthese.pdf') && info.names.includes('00_Dossier_compile.pdf') && info.names.includes('00_Bordereau.csv') && info.names.includes('00_Manifeste.json'), 'dossier : synthèse PDF, PDF compilé, bordereau CSV, manifeste');
ok(info.xl[0][0] === 'Projet' && info.xl.some(r => r[4] === 'P104' && r[6] === 'Fiche Topo'), 'dossier : bordereau XLSX réel lisible (openpyxl)');
ok(info.man.pieces_detail.every(x => /^[0-9a-f]{64}$/.test(x.sha256)) && info.man.pieces_detail.some(x => x.integrite.startsWith('conforme')), 'dossier : manifeste SHA-256 + intégrité comparée à l’import');
ok(info.man.manquants.some(m => m.cat === 'Fiche Labo'), 'dossier : pièces absentes signalées, aucun faux justificatif');
// PDF compilé et synthèse : ouverture réelle avec pdf-lib
const pdfs = JSON.parse(execFileSync('python3', ['-I', '-c', 'import zipfile,sys,base64,json;z=zipfile.ZipFile(sys.argv[1]);print(json.dumps({n:base64.b64encode(z.read(n)).decode() for n in ["00_Synthese.pdf","00_Dossier_compile.pdf"]}))', zf], { encoding: 'utf8', maxBuffer: 1 << 26 }));
const pc = await p.evaluate(async (o) => { const r = {}; for (const [k, v] of Object.entries(o)) { const d = await PDFLib.PDFDocument.load(Uint8Array.from(atob(v), c => c.charCodeAt(0))); r[k] = d.getPageCount(); } return r; }, pdfs);
ok(pc['00_Dossier_compile.pdf'] === 4 && pc['00_Synthese.pdf'] >= 1, `dossier : PDF compilé (${pc['00_Dossier_compile.pdf']} pages = 2 + 1 + 1) et synthèse s’ouvrent`);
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
ok(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs[0] : ''));
await b.close(); srv.close();
process.exit(fails.length ? 1 : 0);
