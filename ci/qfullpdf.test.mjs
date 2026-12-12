// V7 — PDF complet avec annexes : ordre, nombre de pages, titres exacts, originaux intacts, pièces illisibles signalées.
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const req = createRequire(import.meta.url);
let PDFLib; for (const p of ['pdf-lib', '/opt/npm-tools/node_modules/pdf-lib', path.resolve('www/lib/pdf-lib.min.js')]) { try { PDFLib = req(p); break; } catch {} }
const QF = req('../www/js/qfullpdf.js');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAYAAAC56t6BAAAAFUlEQVR42mP8z8Dwn4GBgYEBBTAxQAEAJb8CAy9nT8EAAAAASUVORK5CYII=', 'base64');
const mkPdf = async (n, w = 300, h = 400, rot = 0) => { const d = await PDFLib.PDFDocument.create(); for (let i = 0; i < n; i++) { const p = d.addPage([w, h]); p.drawText('ORIGINAL ' + n + ' PAGE ' + (i + 1), { x: 20, y: h - 40, size: 14 }); if (rot) p.setRotation(PDFLib.degrees(rot)); } return Buffer.from(await d.save()); };
const blob = (b, type) => new Blob([b], { type });
const has = !!PDFLib;
const T = has ? test : test.skip;

T('PDF complet : synthèse + sommaire + chapitres + séparateurs + originaux dans l\'ordre', async () => {
  const sum = await mkPdf(1, 595, 842); const pv = await mkPdf(3), topo = await mkPdf(2, 400, 300), rotated = await mkPdf(1, 300, 400, 90);
  const chapters = [{ title: 'Ouvrage : Plancher R6 entre D3-D4', sub: 'Zone 12 - Niveau R+6', sections: [
    { title: 'PV de réception - Plancher R6 entre D3-D4', files: [{ name: 'pv1.pdf', mime: 'application/pdf', blob: blob(pv, 'application/pdf') }, { name: 'scan.png', mime: 'image/png', blob: blob(PNG, 'image/png') }] },
    { title: 'PV topographique - Implantation', files: [{ name: 'topo.pdf', mime: 'application/pdf', blob: blob(topo, 'application/pdf') }, { name: 'tourne.pdf', mime: 'application/pdf', blob: blob(rotated, 'application/pdf') }] },
    { title: 'Laboratoire - Essais à 28 jours', files: [{ name: 'casse.pdf', mime: 'application/pdf', blob: blob(Buffer.from('pas un pdf'), 'application/pdf') }, { name: 'absent.pdf', mime: 'application/pdf', blob: null }] } ] }];
  const out = await QF.build(chapters, { PDFLib, summaryBytes: sum, meta: { project: 'Grand Stade', periodLabel: 'Date : 11/12/2026' } });
  // 1 synthèse + 1 sommaire + chapitre(1) + 3 séparateurs + pv(3) + png(1) + topo(2) + rotated(1) + 2 « non intégrée »
  assert.equal(out.pages, 1 + 1 + 1 + 3 + 3 + 1 + 2 + 1 + 2);
  assert.equal(out.originalPages, 3 + 1 + 2 + 1); assert.equal(out.unreadable.length, 2); assert.equal(out.files, 6);
  const f = path.join(os.tmpdir(), 'qfull-' + process.pid + '.pdf'); fs.writeFileSync(f, out.bytes);
  let txt = ''; try { txt = execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' }); } catch { txt = null; }
  if (txt != null) {
    const order = ['Sommaire', 'Ouvrage : Plancher R6', 'PV de réception - Plancher', 'ORIGINAL 3 PAGE 1', 'ORIGINAL 3 PAGE 3', 'PV topographique - Implantation', 'ORIGINAL 2 PAGE 1', 'Laboratoire - Essais à 28 jours', 'Pièce non intégrée'];
    let pos = -1; for (const k of order) { const i = txt.indexOf(k, pos + 1); assert.ok(i > pos, 'ordre / présence : ' + k); pos = i; }
    assert.ok(/Page \d+ \/ 15/.test(txt), 'pagination Page X / N'); assert.ok(!/g[ée]n[ée]r[ée]/i.test(txt), 'aucune mention « généré »');
    assert.ok(txt.includes('PDF illisible') && txt.includes('fichier absent du téléphone'), 'pièces illisibles signalées');
  }
  const re = await PDFLib.PDFDocument.load(out.bytes); assert.equal(re.getPageCount(), 15);
  assert.ok(re.catalog.get(PDFLib.PDFName.of('Outlines')), 'signets présents');
  // originaux non rognés : la page incorporée garde sa taille d'origine (+ bande de pagination en bas)
  const sizes = re.getPages().map(p => [Math.round(p.getWidth()), Math.round(p.getHeight())]);
  assert.ok(sizes.some(s => s[0] === 300 && s[1] === 400 + 26), 'PV 300x400 intact + bande'); assert.ok(sizes.some(s => s[0] === 400 && s[1] === 300 + 26), 'topo paysage intact');
  fs.unlinkSync(f);
});
T('annulation : AbortError', async () => {
  const ac = new AbortController(); ac.abort(); await assert.rejects(QF.build([{ title: 'x', sub: '', sections: [{ title: 's', files: [] }] }], { PDFLib, signal: ac.signal }), /Annulé/);
});

T('QR.build kind pdffull : un chapitre par ouvrage, titres de catégories, pièce absente signalée', async () => {
  const QR = req('../www/js/qreport.js'); const { jsPDF } = req('../www/vendor/jspdf.umd.min.js');
  const f = async (name, n) => ({ id: name, name, mime: 'application/pdf', blob: blob(await mkPdf(n), 'application/pdf'), at: Date.UTC(2026, 11, 10, 10, 0) });
  const docs = o => { const r = {}; for (const k of QR.ALL_CATS) r[k] = o[k] || { state: 'absent', files: [] }; return r; };
  const items = [
    { id: 'a1', date: '2026-12-10', zone: 'A', niv: 'RDC', element: 'Poteau P1', rawStatus: 'Validé', rep: '', resp: 'Hicham', obs: '', type: 'Ferraillage', docs: docs({ topo: { state: 'ok', files: [await f('topo.pdf', 2)] }, labo: { state: 'ok', files: [{ id: 'x', name: 'perdu.pdf', mime: 'application/pdf', reason: 'Fichier libéré' }] } }) },
  ];
  const out = await QR.build(items, { kind: 'pdffull', jsPDF, PDFLib, QFull: QF, project: 'Projet Test', company: 'ACME', period: QR.period('2026-12-10', '2026-12-10'), now: Date.UTC(2026, 11, 11, 12, 0) });
  assert.equal(out.kind, 'pdffull'); assert.match(out.name, /_complet\.pdf$/);
  const tmp = path.join(os.tmpdir(), 'pdffull-' + process.pid + '.pdf'); fs.writeFileSync(tmp, out.bytes);
  const txt = execFileSync('pdftotext', ['-layout', tmp, '-'], { encoding: 'utf8' });
  assert.match(txt, /Fiche Topo/); assert.match(txt, /Fiche Labo/); assert.match(txt, /ORIGINAL 2 PAGE/); assert.match(txt, /non intégrée/i);
  assert.doesNotMatch(txt, /généré/i);
  fs.unlinkSync(tmp);
});

T('QR.build pdffull : la sélection de catégories exclut les autres pièces', async () => {
  const QR = req('../www/js/qreport.js'); const { jsPDF } = req('../www/vendor/jspdf.umd.min.js');
  const f = async (name, n) => ({ id: name, name, mime: 'application/pdf', blob: blob(await mkPdf(n), 'application/pdf'), at: Date.UTC(2026, 11, 10, 10, 0) });
  const docs = o => { const r = {}; for (const k of QR.ALL_CATS) r[k] = o[k] || { state: 'absent', files: [] }; return r; };
  const items = [{ id: 'a1', date: '2026-12-10', zone: 'A', niv: 'RDC', element: 'Poteau P1', rawStatus: 'Validé', rep: '', resp: 'H', obs: '', type: 'Ferraillage', docs: docs({ topo: { state: 'ok', files: [await f('topo.pdf', 1)] }, labo: { state: 'ok', files: [await f('labo.pdf', 1)] } }) }];
  const run = cats => QR.build(items, { kind: 'pdffull', jsPDF, PDFLib, QFull: QF, project: 'P', company: 'C', period: QR.period('2026-12-10', '2026-12-10'), cats, now: Date.UTC(2026, 11, 11, 12, 0) });
  const all = await run(null), only = await run(['topo']);
  assert.ok(all.pages > only.pages, 'moins de pages avec une seule catégorie');
  const tmp = path.join(os.tmpdir(), 'pf2-' + process.pid + '.pdf'); fs.writeFileSync(tmp, only.bytes);
  const txt = execFileSync('pdftotext', ['-layout', tmp, '-'], { encoding: 'utf8' }); fs.unlinkSync(tmp);
  assert.match(txt, /Fiche Topo/); assert.doesNotMatch(txt, /Fiche Labo — /);
});

T('excludeFiles : retire les pièces choisies, pièce entièrement retirée → N/A, originaux non modifiés', async () => {
  const QR = req('../www/js/qreport.js');
  const items = [{ id: 'a', docs: { topo: { state: 'ok', files: [{ id: 'f1', name: 'a.pdf' }, { id: 'f2', name: 'b.pdf' }] }, labo: { state: 'ok', files: [{ id: 'f3', name: 'c.pdf' }] }, pv: { state: 'absent', files: [] } } }];
  const out = QR.excludeFiles(items, new Set(['f2', 'f3']));
  assert.deepEqual(out[0].docs.topo.files.map(f => f.id), ['f1']); assert.equal(out[0].docs.topo.state, 'ok');
  assert.deepEqual(out[0].docs.labo.files, []); assert.equal(out[0].docs.labo.state, 'na');
  assert.equal(out[0].docs.pv.state, 'absent');
  assert.equal(items[0].docs.topo.files.length, 2); assert.equal(QR.excludeFiles(items, new Set()), items);
});

T('logo société : le PDF de synthèse l’intègre (image) et un logo illisible ne bloque pas', async () => {
  const QR = req('../www/js/qreport.js'); const { jsPDF } = req('../www/vendor/jspdf.umd.min.js');
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const it = [{ id: 'a1', date: '2026-12-10', zone: 'A', niv: 'RDC', element: 'P1', rawStatus: 'Validé', rep: '', resp: '', obs: '', type: 'Ferraillage', docs: Object.fromEntries(QR.ALL_CATS.map(k => [k, { state: 'absent', files: [] }])) }];
  const run = logo => QR.build(it, { kind: 'pdf', jsPDF, project: 'P', company: 'ACME', period: QR.period('2026-12-10', '2026-12-10'), logo, now: Date.UTC(2026, 11, 11, 12, 0) });
  const a = await run(null), b = await run({ dataUrl: png, fmt: 'PNG', ratio: 2 }), c = await run({ dataUrl: 'data:image/png;base64,AAAA', fmt: 'PNG', ratio: 1 });
  assert.ok(b.bytes.length > a.bytes.length, 'image ajoutée'); assert.ok(c.bytes.length > 1000, 'logo invalide ignoré');
});
