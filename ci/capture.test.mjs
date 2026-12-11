// Global Fix P2 — capture universelle : noyau pur + Chromium (IndexedDB réel). Résultats S01–S11 au niveau automatisé uniquement.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url'; import test from 'node:test'; import assert from 'node:assert/strict';
const here = path.dirname(fileURLToPath(import.meta.url)), www = path.resolve(here, '../www'), req = createRequire(import.meta.url);
const C = req('../www/js/capture.js');
const f = (bytes, name, type) => ({ name, type, size: bytes.length, arrayBuffer: async () => Uint8Array.from(bytes).buffer });
const JPG = [0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4], PDF = [0x25, 0x50, 0x44, 0x46, 0x2d, 1, 2], EXE = [0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0];

test('S09 validation : type interdit, vide, trop gros, faux contenu', () => {
  assert.equal(C.validate({ name: 'a.exe', type: 'application/x-msdownload', size: 10 }).ok, false);
  assert.equal(C.validate({ name: 'a.jpg', type: 'image/jpeg', size: 0 }).ok, false);
  assert.equal(C.validate({ name: 'a.jpg', type: 'image/jpeg', size: C.MAX_BYTES + 1 }).ok, false);
  assert.equal(C.validate({ name: 'a.PDF', type: '', size: 10 }).mime, 'application/pdf');
  assert.equal(C.sniff(Uint8Array.from(EXE)), ''); assert.equal(C.sniff(Uint8Array.from(JPG)), 'image/jpeg'); assert.equal(C.sniff(Uint8Array.from(PDF)), 'application/pdf');
});
test('S04 pages : réordonner / supprimer / plafond', () => {
  assert.deepEqual(C.movePage([1, 2, 3], 0, 2), [2, 3, 1]); assert.deepEqual(C.movePage([1, 2], 5, 0), [1, 2]);
  assert.deepEqual(C.removePage([1, 2, 3], 1), [1, 3]); assert.equal(C.addPages(new Array(59).fill(0), [1, 2, 3]).length, C.MAX_PAGES);
});
test('S07/S08 liens stables et garde de contexte', () => {
  const a = { organizationId: 'o1', projectId: 'p1', ouvrageId: 'ouv7', moduleId: 'reception', recordId: 'rowA', fieldId: 'pv' };
  assert.equal(C.scopeKey(a), 'o1|p1|ouv7|reception|rowA|pv');
  const g = C.guard(a, { ...a, projectId: 'p2' }, () => true); assert.equal(g.scope.projectId, 'p1'); assert.equal(g.moved, true);   // rattaché au projet d'ORIGINE
  assert.equal(C.guard(a, a, () => false).allowed, false);
  assert.equal(C.guard(a, { ...a, recordId: 'autre' }, () => true).scope.recordId, 'rowA', 'le tri/changement de ligne ne déplace pas la pièce');
});
test('S06 file : doublon, reprise sans doublon, essais bornés', () => {
  const sc = { projectId: 'p', recordId: 'r' }, q = C.makeQueueRecord(sc, { attachmentId: 'A', fileId: 'A', mimeType: 'image/jpeg', size: 9, checksum: 'abc' }, { now: 1000 });
  assert.equal(C.dedup([q], sc, 'abc').attachmentId, 'A'); assert.equal(C.dedup([q], { projectId: 'p', recordId: 'z' }, 'abc'), null);
  assert.equal(C.resume([{ ...q, syncStatus: 'sending' }])[0].syncStatus, 'pending');
  let x = q; for (let i = 0; i < C.MAX_TRIES - 1; i++) { x = C.markFail(x, 'réseau', 2000); assert.equal(x.syncStatus, 'retry'); }
  x = C.markFail(x, 'réseau', 2000); assert.equal(x.syncStatus, 'failed'); assert.equal(C.due([x], 9e9).length, 0);
  assert.ok(C.backoff(2) > C.backoff(1) && C.backoff(99) <= 1800000);
  assert.equal(C.statusOf(q, { driveId: 'd' }), 'synced'); assert.equal(C.statusOf(q, null), 'missing');
});

let chromium; try { ({ chromium } = await import('playwright')); } catch { try { ({ chromium } = req(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright')); } catch {} }
const harness = `<!doctype html><html><head><meta charset="utf-8"><style>${fs.readFileSync(path.join(www, 'styles.css'), 'utf8')}</style></head><body><div id="app"></div><div id="sheet-root"></div></body></html>`;
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { s.setHeader('content-type', 'text/html'); return s.end(harness); } const p = path.join(www, u); if (p.startsWith(www) && fs.existsSync(p) && fs.statSync(p).isFile()) { s.setHeader('content-type', 'text/javascript'); return s.end(fs.readFileSync(p)); } s.statusCode = 404; s.end(); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port + '/';
const b = chromium ? await chromium.launch() : null; const T = b ? test : test.skip;
let p;
const boot = async () => { p = await (await b.newContext({ viewport: { width: 420, height: 800 } })).newPage(); p.on('pageerror', e => console.log('PAGEERR', e)); await p.goto(base); for (const s of ['js/ui.js', 'js/db.js', 'js/overlay.js', 'js/capture.js']) await p.addScriptTag({ url: base + s }); };
const mk = (kind) => `(() => { const b = new Uint8Array(${kind === 'pdf' ? '[0x25,0x50,0x44,0x46,45,1,2,3]' : kind === 'exe' ? '[0x4d,0x5a,0x90,0,3,0,0,0]' : '[0xFF,0xD8,0xFF,0xE0,9,8,7,6,5]'}); return b; })()`;

T('S06/S07 enregistrement atomique, lien stable, doublon ignoré, redémarrage', async () => {
  await boot();
  const r = await p.evaluate(async (m) => {
    const sc = { organizationId: 'o1', projectId: 'p1', ouvrageId: 'ov', moduleId: 'reception', recordId: 'rowA', fieldId: 'pv' };
    const jpg = new File([new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 9, 8, 7, 6, 5])], 'pv.jpg', { type: 'image/jpeg' });
    const r1 = await Capture.commit(sc, [jpg]); const r2 = await Capture.commit(sc, [jpg]);   // même pièce 2 fois
    const exe = new File([new Uint8Array([0x4d, 0x5a, 0x90, 0, 3])], 'virus.jpg', { type: 'image/jpeg' });
    const r3 = await Capture.commit(sc, [exe]);
    const q = await DB.captureAll(), files = await DB.all('files');
    return { saved1: r1.saved.length, saved2: r2.saved.length, skipped2: r2.skipped.length, refused3: r3.refused.length, nq: q.length, nf: files.length, q0: q[0], capture: files[0] && files[0].capture, st: await Capture.status(q[0].attachmentId) };
  });
  assert.deepEqual([r.saved1, r.saved2, r.skipped2, r.refused3, r.nq, r.nf], [1, 0, 1, 1, 1, 1]);
  assert.equal(r.q0.recordId, 'rowA'); assert.equal(r.q0.projectId, 'p1'); assert.equal(r.q0.fieldId, 'pv'); assert.ok(r.q0.checksum.length === 64);
  assert.equal(r.capture.attachmentId, r.q0.attachmentId); assert.equal(r.st, 'pending');
  // redémarrage : envoi interrompu repart en pending, aucun doublon créé
  await p.evaluate(async () => { const q = (await DB.captureAll())[0]; q.syncStatus = 'sending'; await DB.capturePut(q); });
  await p.reload(); for (const s of ['js/ui.js', 'js/db.js', 'js/overlay.js', 'js/capture.js']) await p.addScriptTag({ url: base + s });
  const after = await p.evaluate(async () => { await Capture.resumeAll(); const q = await DB.captureAll(); return { n: q.length, s: q[0].syncStatus, nf: (await DB.all('files')).length }; });
  assert.deepEqual(after, { n: 1, s: 'pending', nf: 1 });
});
T('S07 pièces existantes (saveImageFile) : lien stable + file, idempotent', async () => {
  await boot();
  const r = await p.evaluate(async () => {
    window.Team = { ctxKey: () => 'localhost|u1|org9' };
    const sc = Capture.scopeFor('p1', { source: 'PV Réception 12/12', link: { moduleId: 'reception', recordId: 'dayX', fieldId: 'pv' } });
    const sc2 = Capture.scopeFor('p1', { source: 'Note', role: 'photo' });
    const blob = new Blob([new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 4, 4, 4, 4])], { type: 'image/jpeg' });
    const rec = await DB.put('files', { projectId: 'p1', blob, mime: 'image/jpeg', name: 'a.jpg', role: 'photo', capture: sc });
    const q1 = await Capture.trackExisting(rec), q2 = await Capture.trackExisting(rec);
    const all = await DB.captureAll();
    return { sc, sc2, q1: !!q1, q2, n: all.length, rid: all[0] && all[0].recordId, org: all[0] && all[0].organizationId, att: all[0] && all[0].attachmentId === rec.id };
  });
  assert.deepEqual([r.sc.organizationId, r.sc.projectId, r.sc.moduleId, r.sc.recordId, r.sc.fieldId], ['org9', 'p1', 'reception', 'dayX', 'pv']);
  assert.equal(r.sc2.moduleId, 'note'); assert.equal(r.sc2.fieldId, 'photo');
  assert.deepEqual([r.q1, r.q2, r.n, r.rid, r.org, r.att], [true, null, 1, 'dayX', 'org9', true]);
});
test('liens stables branchés sur les champs (source)', () => {
  const rd = (f) => fs.readFileSync(path.join(www, 'js', f), 'utf8');
  assert.match(rd('app.js'), /captureTrack\(await DB\.put\('files'/); assert.match(rd('app.js'), /PhotoQ\.save\(projectId, files, ex2\)/);
  for (const [f, m] of [['reception.js', "moduleId: 'reception'"], ['suivis.js', "moduleId: 'suivis'"], ['qualite.js', "moduleId: 'qualite'"], ['pvsrv.js', "moduleId: 'pvsrv'"], ['tools.js', "moduleId: 'constats'"], ['anomalies.js', "moduleId: 'levees'"]]) assert.ok(rd(f).includes(m), f);
});
T('S04 PDF multipage généré à partir de pages (pdf-lib absent → test sauté proprement)', async () => {
  const lib = ['node_modules/pdf-lib/dist/pdf-lib.min.js', '/opt/npm-tools/node_modules/pdf-lib/dist/pdf-lib.min.js'].map(x => path.isAbsolute(x) ? x : path.resolve(here, '..', x)).find(fs.existsSync);
  if (!lib) return; await boot(); await p.addScriptTag({ content: fs.readFileSync(lib, 'utf8') });
  const r = await p.evaluate(async () => { const mkp = async (c) => { const cv = document.createElement('canvas'); cv.width = 200; cv.height = 300; const g = cv.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 200, 300); return new Promise(res => cv.toBlob(res, 'image/jpeg')); };
    const bytes = await Capture.imagesToPdf(PDFLib, [await mkp('#f00'), await mkp('#0f0'), await mkp('#00f')]); const d = await PDFLib.PDFDocument.load(bytes); return d.getPageCount(); });
  assert.equal(r, 3);
});
T('S01/S03 entrée à 4 choix et revue multipage (Chromium)', async () => {
  await boot();
  await p.evaluate(() => { window.__e = Capture.entry('Ajouter'); });
  const labels = await p.evaluate(() => [...document.querySelectorAll('.src-grid button span:last-child')].map(x => x.textContent));
  assert.deepEqual(labels, ['Photographier', 'Scanner', 'Galerie', 'Fichier']);
  await p.click('[data-v=file]'); assert.equal(await p.evaluate(() => window.__e), 'file');
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  await p.evaluate((d) => { const mkf = (n) => { const bin = atob(d), a = new Uint8Array(bin.length); for (let i = 0; i < a.length; i++) a[i] = bin.charCodeAt(i); return new File([a], n, { type: 'image/png' }); }; window.__r = Capture.review([mkf('1.png'), mkf('2.png'), mkf('3.png')], {}); }, png);
  await p.click('.cap-pg[data-i="0"] [data-a=dn]'); await p.click('.cap-pg[data-i="2"] [data-a=del]');
  assert.equal(await p.evaluate(() => document.querySelectorAll('.cap-pg').length), 2);
  await p.click('[data-a=ok]');
  const r = await p.evaluate(async () => { const x = await window.__r; return x.pages.map(f => f.name); });
  assert.deepEqual(r, ['2.png', '1.png']);
});
test('fin', async () => { if (b) await b.close(); srv.close(); });
