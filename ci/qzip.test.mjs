// 1.0.379 : moteur ZIP / dossier qualité — vrais fichiers, octets identiques, vérifiés par un lecteur ZIP indépendant (Python)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const Q = createRequire(import.meta.url)('../www/js/qzip.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qz-'));
const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(3_000_000), Buffer.from('\n%%EOF\n')]);   // > 1 tranche : teste le streaming
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(70000), Buffer.from([0xff, 0xd9])]);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const py = (zipPath, code) => execFileSync('python3', ['-I', '-c', code, zipPath], { encoding: 'utf8', maxBuffer: 1 << 28 });
const verify = zp => py(zp, `import zipfile,sys,json,hashlib
z=zipfile.ZipFile(sys.argv[1]); bad=z.testzip(); print(json.dumps({'bad':bad,'n':len(z.namelist()),'names':z.namelist(),'sha':{n:hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist()}}))`);
const items = () => [
  { id: 'a1b2c3d4', date: '2026-12-10', zone: '1', niv: 'RDC', element: 'P104', status: 'ok', docs: {
    topo: { state: 'ok', files: [{ name: 'topo scan.pdf', mime: 'application/pdf', blob: new Blob([pdf]) }, { name: 'topo scan.pdf', mime: 'application/pdf', blob: new Blob([pdf]) }] },
    photo: { state: 'todo', files: [{ name: 'IMG_1.jpg', mime: 'image/jpeg', blob: new Blob([jpg]) }] },
    labo: { state: 'absent', files: [] },
    listing: { state: 'todo', files: [{ name: 'listing.pdf', reason: 'libéré (Drive)' }] } } },
  { id: 'e5f6a7b8', date: '2026-12-10', zone: '2', niv: 'R+1', element: 'P/105:x', status: 'reserve', docs: { croquis: { state: 'ok', files: [{ name: 'c.png', mime: 'image/png', blob: new Blob([jpg]) }] } } }];

test('SHA-256 / CRC identiques à Node (tranches)', async () => {
  const d = await Q.digest(new Blob([pdf]));
  assert.equal(d.sha256, sha(pdf)); assert.equal(d.size, pdf.length);
  const h = new Q.Sha256(); h.update(Buffer.alloc(0)); assert.equal(h.hex(), sha(Buffer.alloc(0)));
  for (const n of [1, 55, 56, 63, 64, 65, 119, 1000]) { const b = crypto.randomBytes(n); assert.equal((await Q.digest(new Blob([b]))).sha256, sha(b), 'n=' + n); }
});
test('dossier : arborescence, octets identiques, collisions, manquants signalés', async () => {
  const r = await Q.buildDossier(items(), { project: 'Grande stade Casablanca', xlsx: () => new Uint8Array([80, 75, 5, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), pdfSummary: () => new Uint8Array([37, 80, 68, 70]) });
  const zp = path.join(tmp, 'd.zip'); fs.writeFileSync(zp, Buffer.from(await r.blob.arrayBuffer()));
  const v = JSON.parse(verify(zp)); assert.equal(v.bad, null);
  const topos = v.names.filter(n => n.includes('/Fiche Topo/')); assert.equal(topos.length, 2);
  assert.ok(topos[0].endsWith('Z01_RDC_P104_FicheTopo_20261210_R01.pdf'), topos[0]); assert.ok(topos[1].endsWith('_R02.pdf'));
  for (const n of topos) assert.equal(v.sha[n], sha(pdf), 'octets identiques');
  assert.equal(v.sha[v.names.find(n => n.includes('/Photo réserve/'))], sha(jpg));
  for (const f of ['00_Manifeste.json', '00_Bordereau.csv', '00_Pieces_manquantes.csv', '00_Bordereau.xlsx', '00_Synthese.pdf']) assert.ok(v.names.includes(f), f);
  assert.ok(v.names.every(n => !n.includes('..') && !n.startsWith('/') && !n.includes(':')));
  const man = JSON.parse(Buffer.from(await r.blob.arrayBuffer()).toString('latin1').match(/\{\s*"genereLe"[\s\S]*?\n\}/)[0]);
  assert.equal(man.pieces, 4); assert.equal(man.manquants.length, 13);   // 1.0.381 : la catégorie « Implantation » s'ajoute (+1 par ouvrage, 2 ouvrages) assert.ok(man.manquants.some(m => m.cat === 'Fiche Labo'));   // chaque catégorie absente ou inaccessible est listée
  const topoM = man.pieces_detail.find(p => p.categorie === 'Fiche Topo'); assert.equal(topoM.sha256, sha(pdf));
  assert.ok(r.missing.some(m => m.cat === 'Listing' && /Drive/.test(m.raison)));
  assert.ok(!v.names.some(n => n.includes('/Listing/')), 'aucun faux justificatif');
});
test('modes : photos seules, pièces seules, aucune pièce → erreur claire', async () => {
  const r = await Q.buildDossier(items(), { project: 'P', mode: 'photos' });
  const zp = path.join(tmp, 'p.zip'); fs.writeFileSync(zp, Buffer.from(await r.blob.arrayBuffer()));
  const v = JSON.parse(verify(zp)); assert.ok(!v.names.some(n => n.includes('/Fiche Topo/')) && v.names.some(n => n.includes('/Photo réserve/')) && v.names.some(n => n.includes('/Croquis/')));
  await assert.rejects(() => Q.buildDossier([{ id: 'x', element: 'E', docs: {} }], { project: 'P' }), e => e.code === 'EMPTY');
});
test('ZIP64 forcé : lisible par un lecteur indépendant, octets identiques', async () => {
  const r = await Q.buildDossier(items(), { project: 'P', forceZip64: true });
  assert.equal(r.stats.zip64, true);
  const zp = path.join(tmp, 'z64.zip'); fs.writeFileSync(zp, Buffer.from(await r.blob.arrayBuffer()));
  const v = JSON.parse(verify(zp)); assert.equal(v.bad, null); assert.equal(v.sha[v.names.find(n => n.includes('/Fiche Topo/'))], sha(pdf));
  assert.match(execFileSync('unzip', ['-tq', zp], { encoding: 'utf8' }), /No errors/);
});
test('plus de 65 535 fichiers : ZIP64 automatique', async () => {
  const e = Array.from({ length: 70000 }, (_, i) => ({ path: 'd/f' + i + '.txt', data: 'x' + i }));
  const { blob, zip64 } = await Q.zip(e, { sha: false }); assert.equal(zip64, true);
  const zp = path.join(tmp, 'many.zip'); fs.writeFileSync(zp, Buffer.from(await blob.arrayBuffer()));
  assert.equal(Number(py(zp, 'import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);print(len(z.namelist()), z.testzip())').split(' ')[0]), 70000);
});
test('chemins dangereux et doublons refusés ; annulation propre', async () => {
  for (const p of ['../x', '/abs', 'a/../b', 'a\\b']) await assert.rejects(() => Q.zip([{ path: p, data: 'a' }]), /invalide/);
  await assert.rejects(() => Q.zip([{ path: 'a', data: '1' }, { path: 'A', data: '2' }]), /Doublon/);
  const ac = new AbortController(); ac.abort();
  await assert.rejects(() => Q.buildDossier(items(), { project: 'P', signal: ac.signal }), e => e.name === 'AbortError');
});
test('noms : caractères interdits, formules neutralisées', async () => {
  assert.equal(Q.safe('a/b:c*d?"e<f>g|h'), 'a_b_c_d__e_f_g_h');
  const r = await Q.buildDossier([{ id: 'zz', element: '=HYPERLINK("x")', zone: '1', niv: 'RDC', date: '2026-01-02', docs: { topo: { files: [{ name: 'a.pdf', blob: new Blob([pdf.subarray(0, 100)]) }] } } }], { project: 'P' });
  const txt = Buffer.from(await r.blob.arrayBuffer()).toString('utf8'); assert.ok(txt.includes("\"'=HYPERLINK"));
});
test('charge : 2 000 ouvrages × 3 pièces → ZIP valide en temps raisonnable, mémoire bornée', async () => {
  const small = Buffer.from('%PDF-1.4 test ' + 'x'.repeat(2000));
  const many = Array.from({ length: 2000 }, (_, i) => ({ id: 'id' + i, date: '2026-12-10', zone: String(1 + i % 20), niv: 'N' + (i % 8), element: 'Ouv' + i, step: 'Réception ferraillage', status: 'ok', docs: { topo: { state: 'ok', files: [{ name: 't.pdf', mime: 'application/pdf', blob: new Blob([small]) }] }, labo: { state: 'ok', files: [{ name: 'l.pdf', blob: new Blob([small]) }] }, photo: { state: 'todo', files: [{ name: 'p.jpg', mime: 'image/jpeg', blob: new Blob([jpg.subarray(0, 5000)]) }] } } }));
  const t0 = Date.now(); const r = await Q.buildDossier(many, { project: 'Charge' }); const ms = Date.now() - t0;
  assert.equal(r.stats.pieces, 6000); assert.ok(ms < 60000, 'durée ' + ms + ' ms');
  const zp = path.join(tmp, 'charge.zip'); fs.writeFileSync(zp, Buffer.from(await r.blob.arrayBuffer()));
  assert.match(execFileSync('unzip', ['-tq', zp], { encoding: 'utf8', maxBuffer: 1 << 26 }), /No errors/); console.log('charge: 6000 pièces en', ms, 'ms');
});
