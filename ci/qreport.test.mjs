// 1.0.381 — Quality Export Center : recette du moteur (statuts, dates Casablanca, filtres, PDF, XLSX, arborescence, intégrité, sécurité).
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import crypto from 'node:crypto';
const req = createRequire(import.meta.url);
const QR = req('../www/js/qreport.js'), QZip = req('../www/js/qzip.js'), QXlsx = req('../www/js/qxlsx.js');
const { jsPDF } = req('../www/vendor/jspdf.umd.min.js'), fflate = req('../www/vendor/fflate.min.js');
const sha = u8 => crypto.createHash('sha256').update(u8).digest('hex');
const NOW = Date.UTC(2026, 11, 11, 12, 0);
const file = (name, bytes, mime = 'application/pdf', extra = {}) => { const u = bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(bytes); return { id: name + Math.random(), name, mime, blob: new Blob([u]), sha256: sha(u), at: Date.UTC(2026, 11, 10, 23, 30), author: 'T', ...extra, _u8: u }; };
const mkDocs = o => { const r = {}; for (const k of QR.ALL_CATS) r[k] = o[k] || { state: 'absent', files: [] }; return r; };
const item = (id, date, zone, niv, el, st, rep, docs = {}, extra = {}) => ({ id, date, zone, niv, element: el, rawStatus: st, rep, resp: 'Hicham', obs: '', type: 'Ferraillage', docs: mkDocs(docs), ...extra });
const base = { jsPDF, fflate, project: 'Grand Stade Casablanca', company: 'ACME BTP', now: NOW };
const unzipBlob = async blob => fflate.unzipSync(new Uint8Array(await blob.arrayBuffer()));
const day = (d) => QR.period(d, d);
const pdfText = u8 => Buffer.from(u8).toString('latin1');

test('statuts : quatre valeurs uniquement, icône + texte', () => {
  assert.deepEqual(QR.STATUS_ORDER.map(k => QR.STATUS[k].txt), ['⚠️ Réserve', '✅ Validé', '⏳ Attente', '↪ Reporté']);
  assert.equal(QR.statusOf({ status: 'ok' }), 'valide'); assert.equal(QR.statusOf({ status: 'reserve' }), 'reserve');
  assert.equal(QR.statusOf({ status: 'pending' }), 'attente'); assert.equal(QR.statusOf({ status: 'progress' }), 'attente');
  assert.equal(QR.statusOf({ status: 'pending', repFrom: 'x' }), 'reporte'); assert.equal(QR.statusOf({ status: 'reserve', report: true }), 'reporte');
  assert.equal(QR.statusOf({ status: 'ok', report: true }), 'valide', 'un contrôle validé n’est plus reporté');
});

test('dates : Du/Au inclusif, fuseau Africa/Casablanca, passage de minuit, plage inversée', () => {
  // le décalage vient de la base de fuseaux de l'appareil (Intl) : on teste les propriétés, pas un décalage figé
  for (const d of ['2026-12-09', '2026-12-11', '2026-06-15', '2026-03-01']) {
    const st = QR.casaStartMs(d); assert.equal(QR.casaYmd(st), d, 'début de journée ' + d); assert.equal(QR.casaYmd(st - 1), QR.addDays(d, -1), 'une ms avant minuit = veille');
  }
  const mid = QR.casaStartMs('2026-12-11'); assert.equal(QR.casaYmd(mid + 30 * 60000), '2026-12-11'); assert.equal(QR.casaYmd(mid - 30 * 60000), '2026-12-10');   // passage de minuit à Casablanca
  const p = QR.period('2026-12-09', '2026-12-11'); assert.ok(p.ok); assert.equal(p.days, 3);
  assert.equal(p.startMs, QR.casaStartMs('2026-12-09')); assert.equal(p.endMs, QR.casaStartMs('2026-12-12')); assert.equal(p.endMs - p.startMs, 3 * 86400000);   // fin exclue = début du lendemain de « Au »
  assert.ok(QR.inPeriod('2026-12-09', p) && QR.inPeriod('2026-12-11', p) && !QR.inPeriod('2026-12-12', p) && !QR.inPeriod('2026-12-08', p));
  const bad = QR.period('2026-12-11', '2026-12-09'); assert.equal(bad.ok, false); assert.match(bad.error, /antérieure/);
  assert.equal(QR.period('2026-13-40', '2026-12-09').ok, false);
  assert.equal(QR.addDays('2026-12-31', 1), '2027-01-01');
});

test('filtres : période, zone, niveau, type, statut, réalisés / planifiés, ouvrages', () => {
  const day1 = { date: '2026-12-10', type: 'Ferraillage' }, day2 = { date: '2026-12-11', type: 'Bétonnage' };
  const r = (o) => ({ element: 'E', zone: '1', niv: 'R+1', status: 'ok', ...o });
  const f = x => QR.rowFilter(x);
  assert.ok(f({ du: '2026-12-10', au: '2026-12-10' })(r(), day1)); assert.ok(!f({ du: '2026-12-11', au: '2026-12-11' })(r(), day1));
  assert.ok(!f({ zone: '2' })(r(), day1)); assert.ok(f({ type: 'Bétonnage' })(r(), day2)); assert.ok(!f({ type: 'Bétonnage' })(r(), day1));
  assert.ok(f({ statut: 'reserve' })(r({ status: 'reserve' }), day1)); assert.ok(!f({ statut: 'reserve' })(r(), day1));
  assert.ok(f({ etat: 'realise' })(r(), day1)); assert.ok(!f({ etat: 'realise' })(r({ status: 'pending' }), day1)); assert.ok(f({ etat: 'planifie' })(r({ status: 'pending' }), day1));
  assert.ok(f({ ouvrages: new Set([QR.ouvKey('1', 'R+1', 'E')]) })(r(), day1)); assert.ok(!f({ ouvrages: new Set(['x']) })(r(), day1));
  assert.ok(!f({})({ element: '' }, day1), 'ligne sans ouvrage ignorée');
});

test('recette 11/12/2026 : validés, réserve, reporté, pièces présentes / absentes, arborescence par ouvrage', async () => {
  const A = file('pv.pdf', '%PDF-A'), T = file('t.pdf', '%PDF-T'), I = file('i.pdf', '%PDF-I'), L = file('l.pdf', '%PDF-L'), P1 = file('an1.jpg', new Uint8Array([0xff, 0xd8, 1, 2, 3]), 'image/jpeg'), T2 = file('t2.pdf', '%PDF-T2');
  const items = [
    item('a1', '2026-12-11', '12', 'R+6', 'Plancher D3-D4', 'ok', false, { pv: { state: 'ok', files: [A] }, topo: { state: 'ok', files: [T] }, impl: { state: 'ok', files: [I] }, listing: { state: 'ok', files: [L] } }, { obs: 'RAS' }),
    item('a2', '2026-12-11', '12', 'R+6', 'Corbeau CR27', 'reserve', false, { topo: { state: 'ok', files: [T2] }, impl: { state: 'na', files: [] }, photo: { state: 'todo', files: [P1] } }, { obs: 'Enrobage à vérifier', resp: 'Hicham' }),
    item('a3', '2026-12-11', '02', 'R+2', 'Poutre P21', 'pending', true, {}, { obs: 'Contrôle reprogrammé' })];
  const out = await QR.build(items, { ...base, kind: 'zip', period: day('2026-12-11') });
  assert.equal(out.counts.controles, 3); assert.deepEqual(out.counts.st, { valide: 1, reserve: 1, attente: 0, reporte: 1 });
  const z = await unzipBlob(out.blob), names = Object.keys(z), root = 'Grand_Stade_Casablanca_Qualite_2026-12-11/';
  assert.ok(names.every(n => n.startsWith(root)), 'racine unique');
  for (const n of ['Rapport_Qualite_2026-12-11.pdf', 'Suivi_Qualite_2026-12-11.xlsx', 'Pieces_manquantes.csv', '00_Manifeste.json']) assert.ok(z[root + n], n);
  assert.ok(!names.some(n => /Dossier_compile|compil/i.test(n)), 'aucun PDF global compilé');
  // V9 : le dossier ouvrage se termine par l'identifiant (…_<ID>) — on retrouve le dossier réel à partir de zone / niveau / ouvrage
  const ov = n => { const pre = root + 'Ouvrages/' + n + '_', k = names.find(x => x.startsWith(pre)); return k ? k.slice(0, k.indexOf('/', pre.length) + 1) : pre + '?/'; };
  assert.ok(z[ov('Z12_R+6_Corbeau_CR27') + 'Fiche_individuelle.pdf'], 'fiche individuelle par ouvrage');
  assert.ok(names.some(n => n.startsWith(ov('Z12_R+6_Corbeau_CR27') + '05_Photos_Reserves/')) && names.some(n => n.startsWith(ov('Z12_R+6_Plancher_D3-D4') + '01_PV_Reception/')) && names.some(n => n.startsWith(ov('Z12_R+6_Plancher_D3-D4') + '02_Topographie/Implantation/')));
  // fichiers originaux : octet pour octet
  const find = (pre, sub) => z[names.find(n => n.startsWith(pre) && n.includes(sub))];
  assert.equal(sha(find(ov('Z12_R+6_Plancher_D3-D4'), '/01_PV_Reception/')), sha(A._u8)); assert.equal(sha(find(ov('Z12_R+6_Corbeau_CR27'), '/05_Photos_Reserves/')), sha(P1._u8));
  // aucune pièce inventée : Poutre P21 n'a aucun justificatif → pas de sous-dossier de pièces
  assert.ok(!names.some(n => n.startsWith(ov('Z02_R+2_Poutre_P21')) && !n.endsWith('Fiche_individuelle.pdf')));
  const man = JSON.parse(new TextDecoder().decode(z[root + '00_Manifeste.json']));
  assert.equal(man.fichiers.length, 6); man.fichiers.forEach(m => { assert.equal(m.sha256, sha(z[m.chemin ? root + m.chemin : '']) ); assert.ok(!/https?:|token|signature=/i.test(JSON.stringify(m))); });
  assert.equal(man.fuseau, 'Africa/Casablanca'); assert.match(man.note, /Instantané/);
  // états de pièces
  const byId = Object.fromEntries(out.recs.map(r => [r.id, r]));
  assert.equal(byId.a1.docs.labo.state, 'Manquant', 'contrôle réalisé sans pièce = Manquant');
  assert.equal(byId.a3.docs.pv.state, 'En attente', 'contrôle reporté : pièce pas encore due');
  assert.equal(byId.a2.docs.impl.state, 'N/A'); assert.equal(byId.a1.docs.topo.state, 'Disponible');
});

test('statuts dans les PDF et Excel : icône + texte, pas de signature, pas d’anciens badges', async () => {
  const items = [item('a1', '2026-12-11', '1', 'RDC', 'P1', 'ok', false), item('a2', '2026-12-11', '1', 'RDC', 'P2', 'reserve', false), item('a3', '2026-12-11', '1', 'RDC', 'P3', 'pending', false), item('a4', '2026-12-11', '1', 'RDC', 'P4', 'pending', true)];
  const pdf = await QR.build(items, { ...base, kind: 'pdf', period: day('2026-12-11') }), t = pdfText(pdf.bytes);
  for (const w of ['Valid', 'Réserve'.replace('é', '\xe9'), 'Attente', 'Report\xe9']) assert.ok(t.includes(w), w);
  assert.ok(!/signature|Nom :|responsable à renseigner|Réceptionné|Non réceptionné|Avec réserve/i.test(t.replace(/\xe9/g, 'é')), 'pas de signature ni ancien libellé');
  assert.match(t, /MediaBox \[0 0 1190\.5[0-9]* 841\.8[0-9]*\]/, 'A3 paysage');
  const x = await QR.build(items, { ...base, kind: 'xlsx', period: day('2026-12-11') }), z = fflate.unzipSync(x.bytes), s2 = new TextDecoder().decode(z['xl/worksheets/sheet2.xml']);
  for (const w of ['⚠️ Réserve', '✅ Validé', '⏳ Attente', '↪ Reporté']) assert.ok(s2.includes(w), w);
  Object.keys(z).filter(k => /worksheets/.test(k)).forEach(k => assert.ok(!/Réceptionné|Non réceptionné|Avec réserve|signature/i.test(new TextDecoder().decode(z[k])), 'ancien libellé / signature dans ' + k));
});

test('XLSX natif : dates réelles, filtre auto, volets figés, titres répétés, paysage, mise en forme conditionnelle, formules', async () => {
  const items = [item('a1', '2026-12-09', '1', 'RDC', 'P1', 'ok', false), item('a2', '2026-12-11', '1', 'RDC', 'P2', 'reserve', false)];
  const x = await QR.build(items, { ...base, kind: 'xlsx', period: QR.period('2026-12-09', '2026-12-11') }), z = fflate.unzipSync(x.bytes), dec = k => new TextDecoder().decode(z[k]);
  const wb = dec('xl/workbook.xml'); ['Synthèse', 'Réceptions', 'Pièces manquantes', 'Jour 2026-12-09', 'Jour 2026-12-11'].forEach(n => assert.ok(wb.includes(`name="${n}"`), n));
  assert.match(wb, /_xlnm\.Print_Titles[^<]*<\/definedName>/);
  const s = dec('xl/worksheets/sheet2.xml');
  assert.match(s, /<pane [^>]*state="frozen"/); assert.match(s, /<autoFilter ref="A4:V/); assert.match(s, /orientation="landscape"/); assert.match(s, /conditionalFormatting/);
  assert.match(s, /<c r="A5"[^>]*><v>46365<\/v>/, 'date réelle 09/12/2026 = série 46365');
  assert.match(dec('xl/worksheets/sheet1.xml'), /<f>COUNTIF\(/); assert.match(dec('xl/styles.xml'), /dd\/mm\/yyyy/);
  assert.equal(QXlsx.serial('2026-12-09'), 46365);
});

test('sécurité : formules Excel neutralisées, noms malveillants, zip-slip, collisions', async () => {
  assert.equal(QXlsx.neutral('=1+1'), "'=1+1"); assert.equal(QXlsx.neutral('@SUM(A1)'), "'@SUM(A1)"); assert.equal(QXlsx.neutral('-5'), '-5'); assert.equal(QXlsx.neutral('Ferraillage'), 'Ferraillage');
  const evil = file('../../../etc/passwd.pdf', '%PDF-E'), evil2 = file('=cmd|calc.pdf', '%PDF-E2'), same1 = file('a.pdf', '%PDF-S1'), same2 = file('A.PDF', '%PDF-S2');
  const items = [
    item('e1', '2026-12-11', '1', 'RDC', '../../Evil\\Name', 'ok', false, { pv: { state: 'ok', files: [evil, evil2] } }, { obs: '=HYPERLINK("http://x","y")', resp: '+cmd' }),
    item('e2', '2026-12-11', '1', 'RDC', 'Poteau', 'ok', false, { pv: { state: 'ok', files: [same1, same2] } }),
    item('e3', '2026-12-11', '1', 'RDC', 'POTEAU', 'ok', false, { pv: { state: 'ok', files: [same1] } })];   // nom identique à casse près, deux contrôles le même jour
  const out = await QR.build(items, { ...base, kind: 'zip', period: day('2026-12-11') }), z = await unzipBlob(out.blob), names = Object.keys(z);
  names.forEach(n => { assert.ok(!/(^|\/)\.\.(\/|$)/.test(n) && !n.includes('\\') && !n.startsWith('/'), 'chemin sûr : ' + n); });
  assert.equal(new Set(names.map(n => n.toLowerCase())).size, names.length, 'aucune collision (casse comprise)');
  const x = fflate.unzipSync(z[names.find(n => n.endsWith('.xlsx'))]), s2 = new TextDecoder().decode(x['xl/worksheets/sheet2.xml']);
  assert.ok(s2.includes("&apos;=HYPERLINK") || s2.includes("'=HYPERLINK"), 'observation neutralisée'); assert.ok(!/<t[^>]*>=HYPERLINK/.test(s2)); assert.ok(!/<t[^>]*>\+cmd/.test(s2));
  const csv = new TextDecoder().decode(z[names.find(n => n.endsWith('Pieces_manquantes.csv'))]); assert.ok(!/(^|;)"[=+@]/m.test(csv));
  const potFolders = new Set(names.filter(n => /Poteau/i.test(n)).map(n => n.split('/')[2] + '/' + n.split('/')[3])); assert.ok(potFolders.size >= 1);
  assert.equal(names.filter(n => n.endsWith('Fiche_individuelle.pdf')).length, 3, 'une fiche par contrôle, même nom');
});

test('plusieurs contrôles du même ouvrage : sous-dossier par événement, regroupement par ouvrage ou par date', async () => {
  const f1 = file('p1.pdf', '%PDF-1'), f2 = file('p2.pdf', '%PDF-2');
  const items = [item('c1', '2026-12-09', '12', 'R+6', 'Corbeau CR27', 'reserve', false, { pv: { state: 'ok', files: [f1] } }), item('c2', '2026-12-10', '12', 'R+6', 'Corbeau CR27', 'ok', false, { pv: { state: 'ok', files: [f2] } }), item('c3', '2026-12-10', '12', 'R+7', 'Corbeau CR27', 'ok', false)];   // changement de niveau = autre ouvrage
  const p = QR.period('2026-12-09', '2026-12-11');
  const byO = Object.keys(await unzipBlob((await QR.build(items, { ...base, kind: 'zip', period: p, layout: 'ouvrage' })).blob));
  assert.ok(byO.some(n => /Ouvrages\/Z12_R\+6_Corbeau_CR27_c1\/2026-12-09_Ferraillage\/01_PV_Reception\//.test(n)) && byO.some(n => /Ouvrages\/Z12_R\+6_Corbeau_CR27_c1\/2026-12-10_Ferraillage\/01_PV_Reception\//.test(n)), 'événements datés');
  assert.ok(byO.some(n => /Ouvrages\/Z12_R\+7_Corbeau_CR27_c3\/Fiche_individuelle\.pdf/.test(n)), 'niveau différent = ouvrage distinct');
  const byD = Object.keys(await unzipBlob((await QR.build(items, { ...base, kind: 'zip', period: p, layout: 'date' })).blob));
  assert.ok(byD.some(n => /Par_date\/2026-12-09\/Z12_R\+6_Corbeau_CR27_c1\/01_PV_Reception\//.test(n)) && byD.some(n => /Rapports_journaliers\/Rapport_2026-12-10\.pdf/.test(n)));
  assert.ok(!byD.some(n => /Rapports_journaliers\/Rapport_2026-12-11/.test(n)), 'pas de rapport pour un jour sans contrôle');
});

test('intégrité, pièces inaccessibles, altération détectée, PV du jour séparé, aucun faux fichier', async () => {
  const ok = file('ok.pdf', '%PDF-OK'), alt = file('alt.pdf', '%PDF-ALT'); alt.sha256 = 'f'.repeat(64);
  const gone = { id: 'g', name: 'perdu.pdf', mime: 'application/pdf', reason: 'Fichier libéré du téléphone (copie Drive uniquement)' };
  const items = [item('i1', '2026-12-11', '1', 'RDC', 'P1', 'ok', false, { pv: { state: 'ok', files: [ok, alt] }, topo: { state: 'todo', files: [gone] } }),
    { id: 'pv-d1', date: '2026-12-11', element: 'PV du jour', step: 'Réception ferraillage', type: 'Ferraillage', docs: { pv: { state: 'todo', files: [file('pvjour.pdf', '%PDF-DAY')] } } }];
  const out = await QR.build(items, { ...base, kind: 'zip', period: day('2026-12-11') }), z = await unzipBlob(out.blob), names = Object.keys(z);
  const rec = out.recs[0]; assert.equal(rec.docs.topo.state, 'Inaccessible'); assert.equal(rec.docs.pv.state, 'Disponible');
  assert.ok(!names.some(n => /perdu/.test(n)), 'aucun fichier simulé pour une pièce inaccessible');
  assert.ok(names.some(n => /PV_du_jour\/2026-12-11\//.test(n)), 'PV du jour copié à part'); assert.equal(out.counts.controles, 1);
  assert.ok(out.missing.some(m => /Inaccessible|libéré/.test(m.raison)) && out.missing.some(m => /altéré/.test(m.raison)), 'inaccessible + altéré signalés');
  const m = out.manifest.fichiers; assert.ok(m.find(x => x.nomOrigine === 'ok.pdf').integrite.startsWith('conforme')); assert.ok(m.find(x => x.nomOrigine === 'alt.pdf').integrite.startsWith('ALTÉRÉ'));
});

test('période vide, annulation, 500 lignes (PDF multipage, en-tête répété, accents, observations longues)', async () => {
  await assert.rejects(QR.build([], { ...base, kind: 'pdf', period: day('2026-12-11') }), e => e.code === 'EMPTY');
  const ac = new AbortController(); ac.abort(); await assert.rejects(QR.build([item('x', '2026-12-11', '1', 'RDC', 'P', 'ok', false, { pv: { state: 'ok', files: [file('a.pdf', 'x')] } })], { ...base, kind: 'zip', period: day('2026-12-11'), signal: ac.signal }), e => e.name === 'AbortError');
  const items = Array.from({ length: 500 }, (_, i) => item('r' + i, '2026-12-' + String(9 + (i % 3)).padStart(2, '0'), String(1 + (i % 12)), 'R+' + (i % 7), 'Élément « é à ç » œuvre n°' + i, ['ok', 'reserve', 'pending'][i % 3], i % 5 === 0, {}, { obs: 'Enrobage à vérifier côté façade — reprise des cadres ' .repeat(1 + (i % 6)) }));
  const t0 = Date.now(), out = await QR.build(items, { ...base, kind: 'pdf', period: QR.period('2026-12-09', '2026-12-11') }), ms = Date.now() - t0, t = pdfText(out.bytes);
  const pages = (t.match(/\/Type \/Page\b/g) || []).length; assert.ok(pages >= 15, 'multipage : ' + pages); assert.ok(ms < 20000, 'durée ' + ms);
  assert.ok((t.match(/\(Statut\)/g) || []).length >= pages - 0, 'en-tête de tableau répété à chaque page');
  assert.ok(t.includes('Page ' + pages + ' / ' + pages), 'pied numéroté');
  const x = await QR.build(items, { ...base, kind: 'xlsx', period: QR.period('2026-12-09', '2026-12-11') }); assert.ok(x.bytes.length > 10000);
});

test('Du/Au : la période périodique ne mélange pas date de réception et date d’ajout de la pièce', async () => {
  const f = file('p.pdf', '%PDF-P', 'application/pdf', { at: Date.UTC(2026, 11, 20, 12, 0) });         // ajoutée le 20/12, contrôle du 11/12
  const out = await QR.build([item('d1', '2026-12-11', '1', 'RDC', 'P', 'ok', false, { pv: { state: 'ok', files: [f] } })], { ...base, kind: 'zip', period: day('2026-12-11') });
  const m = out.manifest.fichiers[0]; assert.equal(m.dateReception, '2026-12-11'); assert.equal(m.ajouteLe, '2026-12-20');
});

test('XLSX : logo société intégré (image + drawing sur la Synthèse), absent sans logo', async () => {
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const items = [item('a1', '2026-12-11', '1', 'RDC', 'P1', 'ok', false)];
  const dec = (z, k) => new TextDecoder().decode(z[k]);
  const w = fflate.unzipSync((await QR.build(items, { ...base, kind: 'xlsx', period: day('2026-12-11'), logo: { dataUrl: 'data:image/png;base64,' + png, fmt: 'PNG', ratio: 2 } })).bytes);
  assert.ok(w['xl/media/logo.png'] && w['xl/media/logo.png'].length > 20, 'image intégrée');
  assert.match(dec(w, 'xl/drawings/drawing1.xml'), /r:embed="rId1"/); assert.match(dec(w, 'xl/worksheets/sheet1.xml'), /<drawing r:id="rId1"\/>/);
  assert.match(dec(w, '[Content_Types].xml'), /Extension="png"/); assert.match(dec(w, '[Content_Types].xml'), /drawing1\.xml/);
  const n = fflate.unzipSync((await QR.build(items, { ...base, kind: 'xlsx', period: day('2026-12-11') })).bytes);
  assert.ok(!n['xl/media/logo.png'] && !/<drawing /.test(dec(n, 'xl/worksheets/sheet1.xml')), 'sans logo : aucun drawing');
  const bad = fflate.unzipSync((await QR.build(items, { ...base, kind: 'xlsx', period: day('2026-12-11'), logo: { dataUrl: 'data:text/html;base64,AAAA' } })).bytes);
  assert.ok(!bad['xl/drawings/drawing1.xml'], 'logo invalide ignoré');
});

test('V7 One Release : arborescence ZIP par ouvrage — 01 PV · 02 Topographie/étape · 03 Laboratoire/prélèvement/âge · originaux intacts', async () => {
  const t1 = file('impl.pdf', '%PDF-impl'), t2 = file('coff.pdf', '%PDF-coff'), t3 = file('apres.pdf', '%PDF-apres'), l7 = file('l7.pdf', '%PDF-7'), l28 = file('l28.pdf', '%PDF-28'), pv = file('pv.pdf', '%PDF-pv');
  const it = item('z1', '2026-12-11', '12', 'R+6', 'Plancher D3-D4', 'ok', false, { pv: { state: 'ok', files: [pv] }, impl: { state: 'todo', files: [t1] }, topo: { state: 'todo', files: [t2, t3] }, labo: { state: 'todo', files: [l7, l28] } },
    { partie: 'A', meta: { [t2.id]: { sub: 'coffrage' }, [t3.id]: { sub: 'apres' }, [l7.id]: { pid: 'p1', age: '7J' }, [l28.id]: { pid: 'p1', age: '28J' } }, prelev: { p1: { lot: 'L1', date: '2026-12-04' } } });
  const z = await unzipBlob((await QR.build([it], { ...base, kind: 'zip', period: day('2026-12-11') })).blob), names = Object.keys(z);
  const dir = names.find(n => /Ouvrages\/Z12_R\+6_Partie_A_Plancher_D3-D4_z1\//.test(n)); assert.ok(dir, 'dossier ouvrage avec la partie : ' + names.join(' | '));
  for (const [re, src] of [[/\/01_PV_Reception\//, pv], [/\/02_Topographie\/Implantation\//, t1], [/\/02_Topographie\/Implantation_Coffrage\//, t2], [/\/02_Topographie\/Apres_Coulage\//, t3], [/\/03_Laboratoire\/Lot_L1_Prelevement_20261204\/7J\//, l7], [/\/03_Laboratoire\/Lot_L1_Prelevement_20261204\/28J\//, l28]]) {
    const n = names.find(x => re.test(x)); assert.ok(n, String(re)); assert.equal(sha(z[n]), sha(src._u8), 'original intact ' + n); }
  const only = Object.keys(await unzipBlob((await QR.build([it], { ...base, kind: 'zip', period: day('2026-12-11'), cats: ['labo'] })).blob));
  assert.ok(only.some(n => /03_Laboratoire/.test(n)) && !only.some(n => /01_PV_Reception|02_Topographie/.test(n)), 'export Labo seul : aucune catégorie décochée');
});

test('V7 One Release : nom réel de l’utilisateur dans l’en-tête PDF (jamais « généré »), absent s’il est inconnu', async () => {
  const items = [item('u1', '2026-12-11', '12', 'R+6', 'P1', 'ok', false)];
  const a = pdfText((await QR.build(items, { ...base, kind: 'pdf', period: day('2026-12-11'), user: 'Abdessamad' })).bytes);
  assert.ok(/tabli par : Abdessamad/.test(a), 'nom affiché'); assert.ok(!/G[ée]n[ée]r[ée]/i.test(a), 'aucune mention généré');
  const b = pdfText((await QR.build(items, { ...base, kind: 'pdf', period: day('2026-12-11') })).bytes); assert.ok(!/tabli par/.test(b), 'aucun nom inventé');
});

test('V9 : Excel avec toutes les colonnes de premier niveau (Partie, Labo 7J/28J, Photos, Réserves, Retours, Croquis, Responsable, Complétude), Reporté violet, injection neutralisée', async () => {
  const l7 = file('l7.pdf', '%PDF-7'), items = [item('x1', '2026-12-11', '12', 'R+6', '=HYPERLINK("http://x")', 'ok', false, { pv: { state: 'ok', files: [file('p.pdf', '%PDF')] }, labo: { state: 'todo', files: [l7] } }, { partie: 'A', meta: { [l7.id]: { age: '7J' } }, counts: { photos: 2, reserves: 1, retours: 0, croquis: 1 } }), item('x2', '2026-12-11', '12', 'R+6', 'P2', 'pending', true)];
  const z = fflate.unzipSync((await QR.build(items, { ...base, kind: 'xlsx', period: day('2026-12-11') })).bytes), s = new TextDecoder().decode(z['xl/worksheets/sheet2.xml']);
  for (const h of ['Partie', 'Labo 7J', 'Labo 28J', 'Photos', 'Réserves', 'Retours', 'Croquis', 'Responsable', 'Complétude', 'Dossier ouvrage', 'Listing', 'Observation']) assert.ok(s.includes('>' + h + '<'), h);
  assert.match(s, /<autoFilter ref="A4:V\d+"/); assert.ok(!/<f>HYPERLINK\(&quot;http:\/\/x/.test(s) && s.includes("'=HYPERLINK"), 'formule saisie neutralisée');
  assert.equal(QR.STATUS.reporte.draw, '7952D6', 'Reporté violet');
  const row5 = (s.match(/<row r="5"[\s\S]*?<\/row>/) || [''])[0];
  assert.ok(/<c r="P5"[^>]*><v>1<\/v>/.test(row5) && /<c r="Q5"[^>]*><v>0<\/v>/.test(row5) && /<c r="R5"[^>]*><v>2<\/v>/.test(row5) && /<c r="S5"[^>]*><v>1<\/v>/.test(row5), 'Labo 7J = 1, Labo 28J = 0, Photos = 2, Réserves = 1');
});

// ---- 1.0.405 : export du Suivi technique (cercles PV + pièces manquantes, Excel à feuilles au choix) ----
test('statsPdf : PDF avec en-tête, cercles PV et pièces manquantes ; Excel : feuilles au choix + chiffres PV', async () => {
  const items = [item('a', '2026-12-10', 'A', 'RDC', 'Poteau P1', 'ok', null, {}), item('b', '2026-12-10', 'A', 'RDC', 'Poteau P2', 'reserve', null, {})];
  const recs = QR.model(items), S = { N: 2, recep: 2, complet: 0, reserves: 1, pv: { due: 2, recu: 1, livre: 0, manque: 1 }, topo: { n: 1 }, labo: { n: 0 }, listing: { n: 2 } };
  const meta = { project: 'Grand Stade', company: 'ACME', user: 'T', periodLabel: 'Date : 10/12/2026', filters: 'Aucun filtre', generated: '10/12/2026', ref: 'ST-1' };
  const pdf = QR.statsPdf(S, QR.missingRecs(recs), jsPDF, meta, {});
  assert.equal(Buffer.from(pdf.slice(0, 4)).toString(), '%PDF'); assert.ok(pdf.length > 2000);
  const pdf2 = QR.statsPdf(S, [], jsPDF, meta, { stats: false }); assert.equal(Buffer.from(pdf2.slice(0, 4)).toString(), '%PDF');
  const full = await QR.build(items, { ...base, kind: 'xlsx', period: day('2026-12-10'), pv: S.pv });
  const only = await QR.build(items, { ...base, kind: 'xlsx', period: day('2026-12-10'), only: new Set(['miss']) });
  assert.ok(full.bytes.length > only.bytes.length, 'moins de feuilles = fichier plus petit');
  const names = b => Object.keys(fflate.unzipSync(b)).filter(k => k.startsWith('xl/worksheets/sheet'));
  assert.equal(names(only.bytes).length, 1); assert.ok(names(full.bytes).length >= 3);
});
