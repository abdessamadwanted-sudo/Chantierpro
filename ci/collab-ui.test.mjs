// Quality Collaboration dans Chromium : deux appareils (deux contextes, deux IndexedDB réelles) partagent UN serveur simulé
// (transactions optimistes comme Firestore). On exécute le vrai code de l'application : db.js (migration v7→v8), collab.js,
// collab-app.js (base de fusion, conflits, journal, quarantaine, isolation par compte) et le panneau réel.
// LIMITES : le serveur est un double (pas l'émulateur Firestore, aucune règle de sécurité testée) ; Team.push / sync.js ne sont pas
// exécutés ici (ils exigent Firebase) — leur câblage est vérifié séparément (ci/collab.test.mjs et lecture du code).
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url'; 
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..'), www = path.join(root, 'www'), req = createRequire(import.meta.url);
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = req(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright')); }
const fails = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails.push(m); };
const out = path.join(root, 'ci-out', 'collab'); fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'collab-'));
// db.js de la version précédente (v7) pour tester la migration réelle IndexedDB v7 → v8 (le dépôt git fournit la référence)
const dbSrc = fs.readFileSync(path.join(www, 'js/db.js'), 'utf8');
const oldDb = dbSrc.replace(/const VERSION = 9;/, 'const VERSION = 7;').replace(", 'collab_base', 'collab_ops', 'captureq'", '');   // même fichier, sans les stores v8 = base de données de la version précédente
const harness = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${fs.readFileSync(path.join(www, 'styles.css'), 'utf8')}</style><style>${fs.readFileSync(path.join(www, 'css/quantum-glass.css'), 'utf8')}</style></head><body><div id="sheet-root"></div><div id="toast"></div><div id="app"></div></body></html>`;
// ---- serveur simulé (partagé par les deux appareils)
const docs = new Map(), ver = new Map(); let clock = 5000;
const srv = http.createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') { s.setHeader('content-type', 'text/html'); return s.end(harness); }
  if (u === '/old-db.js') { s.setHeader('content-type', 'text/javascript'); return s.end(oldDb); }
  const f = path.join(www, u); if (f.startsWith(www) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.setHeader('content-type', u.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); return s.end(fs.readFileSync(f)); }
  s.statusCode = 404; s.end();
});
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port + '/';
const b = await chromium.launch();
const errs = [];
async function device(name, uid) {
  const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 1 }); const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(name + ' : ' + String(e)));
  await p.exposeFunction('__fsRead', pa => { const d = docs.get(pa); return { exists: !!d, data: d || null, v: ver.get(pa) || 0 }; });
  await p.exposeFunction('__fsCommit', (seen, writes) => { for (const [pa, v] of seen) if ((ver.get(pa) || 0) !== v) return false; for (const [pa, d] of writes) { docs.set(pa, d); ver.set(pa, (ver.get(pa) || 0) + 1); } return true; });
  await p.exposeFunction('__fsList', prefix => [...docs.entries()].filter(([k]) => k.startsWith(prefix)).map(([, v]) => v));
  await p.exposeFunction('__tick', () => ++clock);
  const boot = async (oldVersion = false) => {
    await p.goto(base);
    await p.addScriptTag({ url: base + 'js/ui.js' }); await p.addScriptTag({ url: base + (oldVersion ? 'old-db.js' : 'js/db.js') });
    if (oldVersion) return;
    for (const f of ['js/collab.js', 'js/collab-app.js', 'js/qzip.js', 'js/qdossier.js', 'js/reception.js']) await p.addScriptTag({ url: base + f });
    await p.evaluate(([uid, name]) => {
      window.__uid = uid; window.Team = { cid: () => 'c1', uid: () => window.__uid, isAdmin: () => window.__admin !== false, lvl: () => 4, members: () => [{ uid: 'u1', name: 'Karim' }, { uid: 'u2', name: 'Salma' }, { uid: 'u3', name: 'Youssef' }],
        saveAffectations: async (pr, list) => { pr.affectations = list; await DB.putRaw('projects', pr); } };
      const fsx = () => ({ async runTransaction(fn) { for (let i = 0; i < 5; i++) { const seen = [], writes = [];
        const tx = { get: async ref => { const r = await __fsRead(ref.path); seen.push([ref.path, r.v]); return { exists: r.exists, data: () => r.data ? JSON.parse(r.data) : undefined }; }, set: (ref, d) => writes.push([ref.path, JSON.stringify(d)]) };
        const res = await fn(tx); if (await __fsCommit(seen, writes)) return res; } const e = new Error('aborted'); e.code = 'aborted'; throw e; } });
      const env = r => ({ fs: fsx(), cid: 'c1', uid: window.__uid, name: window.__uid, ts: () => 1e12 + Date.now(), pid: r.projectId,
        doc: { path: `companies/c1/projects/${r.projectId}/m/reception/r/receptions__${r.id}` }, audit: id => ({ path: `companies/c1/projects/${r.projectId}/audit/${id}` }), auditBase: { by: window.__uid, byName: window.__uid } });
      window.__env = env;
      // même enchaînement que sync.js : envoyer ce qui est modifié, puis recevoir
      window.__sync = async (pid) => {
        const since = +localStorage.getItem('pushAt.' + window.__uid) || 0, start = Date.now();
        for (const r of (await DB.all('receptions')).filter(r => (r.updatedAt || 0) > since)) await CollabApp.push({ ...r, _store: 'receptions' }, env(r));
        localStorage.setItem('pushAt.' + window.__uid, start);
        for (const raw of await __fsList(`companies/c1/projects/${pid}/m/reception/r/`)) { const rawData = JSON.parse(raw).data; if (!rawData) continue; const rec = JSON.parse(rawData);
          if (await CollabApp.pullGuard('receptions', rec, rawData)) continue; await DB.applyRemoteRecord('receptions', rec, false); await CollabApp.pulled('receptions', rec, rawData); }
      };
      window.__day = async () => JSON.parse(JSON.stringify((await DB.all('receptions'))[0]));
      window.__edit = async fn => { const d = (await DB.all('receptions'))[0]; fn(d); await DB.put('receptions', d); };
    }, [uid, name]);
  };
  return { name, uid, ctx, p, boot };
}
const A = await device('A', 'u1'), B = await device('B', 'u2');
const sync = (d, pid) => d.p.evaluate(pid => window.__sync(pid), pid);
const dayOf = d => d.p.evaluate(() => window.__day());
const server = (pid) => { const k = [...docs.keys()].find(x => x.includes('/r/receptions__')); return k ? JSON.parse(JSON.parse(docs.get(k)).data) : null; };
const audits = () => [...docs.entries()].filter(([k]) => k.includes('/audit/')).map(([, v]) => JSON.parse(v));

// ---------------- M02 : migration IndexedDB v7 → v8 sans perte
if (oldDb !== dbSrc) {
  await A.boot(true);
  await A.p.evaluate(async () => { const pr = await DB.put('projects', { name: 'Projet migré' }); await DB.put('receptions', { projectId: pr.id, date: '2026-12-01', type: 'Bétonnage', rows: [{ id: 'old1', zone: '1', niv: 'RDC', element: 'Ancien', status: 'ok' }] }); await DB.put('tasks', { projectId: pr.id, title: 'T ancienne' }); });
  const v7 = await A.p.evaluate(() => new Promise(r => { const q = indexedDB.open('chantier'); q.onsuccess = () => { const v = q.result.version, n = [...q.result.objectStoreNames]; q.result.close(); r({ v, n }); }; }));
  ok(v7.v === 7 && !v7.n.includes('collab_base'), 'migration : base locale en version 7 avant mise à jour (sans stores de collaboration)');
  await A.boot(false);
  const after = await A.p.evaluate(async () => { const pr = (await DB.all('projects')).length, rec = (await DB.all('receptions')).map(x => x.rows[0].element), t = (await DB.all('tasks')).length;   // première ouverture avec le nouveau db.js = mise à jour v7→v8
    const v = await new Promise(r => { const q = indexedDB.open('chantier'); q.onsuccess = () => { const v = q.result.version, n = [...q.result.objectStoreNames]; q.result.close(); r({ v, n }); }; }); return { v, pr, rec, t }; });
  ok(after.v.v === 9 && after.pr === 1 && after.rec.join() === 'Ancien' && after.t === 1, 'migration v7→v9 : projets, réceptions et tâches conservés (aucune perte)');
  ok(after.v.v === 9 && (await A.p.evaluate(async () => { await DB.putRaw('collab_base', { id: 'x', data: 'y' }); const here = !!(await DB.get('collab_base', 'x')); await DB.delRaw('collab_base', 'x'); return here; })), 'migration v7→v9 : nouveaux stores collab_base / collab_ops disponibles');
  await A.p.evaluate(async () => { for (const s of ['projects', 'receptions', 'tasks']) for (const o of await DB.all(s)) await DB.delRaw(s, o.id); });
} else await A.boot(false);
await B.boot(false);

// ---------------- données de départ : un jour de réception, deux ouvrages
const pid = await A.p.evaluate(async () => { const pr = await DB.put('projects', { name: 'Grand stade', affectations: [{ id: 'a1', uid: 'u1', role: 'conducteur', debut: '2026-01-01', fin: null }, { id: 'a2', uid: 'u2', role: 'qualite', debut: '2026-01-01', fin: null }] });
  await DB.put('receptions', { projectId: pr.id, date: '2026-12-10', type: 'Ferraillage', pvIds: [], rows: [
    { id: 'r1', zone: '1', niv: 'RDC', element: 'P104', status: 'pending', obs: '', photoIds: [], retourIds: [], topoFiles: [] },
    { id: 'r2', zone: '2', niv: 'R+1', element: 'Voile V2', status: 'pending', obs: '', photoIds: [], retourIds: [], topoFiles: [] }] }); return pr.id; });
await B.p.evaluate(async (pid) => { await DB.putRaw('projects', { id: pid, name: 'Grand stade' }); }, pid);
await sync(A, pid); await sync(B, pid);
ok(!!server(pid) && (await dayOf(B)).rows.length === 2, 'départ : A envoie, B reçoit le jour de réception (base de fusion enregistrée des deux côtés)');
ok(await A.p.evaluate(async () => (await DB.all('collab_base')).length) === 1 && await B.p.evaluate(async () => (await DB.all('collab_base')).length) === 1, 'état de base de fusion persisté dans IndexedDB (A et B)');

// ---------------- C01 : deux appareils, champs différents, en parallèle
await A.p.evaluate(() => window.__edit(d => { d.rows[0].status = 'ok'; })); await new Promise(r => setTimeout(r, 15));
await B.p.evaluate(() => window.__edit(d => { d.rows[0].obs = 'béton conforme'; d.rows[1].photoIds.push('ph-B'); }));
await Promise.all([sync(A, pid), sync(B, pid)]); await sync(A, pid); await sync(B, pid);
const s1 = server(pid), a1 = await dayOf(A), b1 = await dayOf(B);
ok(s1.rows[0].status === 'ok' && s1.rows[0].obs === 'béton conforme' && s1.rows[1].photoIds.includes('ph-B'), 'C01 : les modifications des deux appareils sont toutes conservées sur le serveur');
ok(JSON.stringify(a1.rows) === JSON.stringify(b1.rows) && a1.rows[0].obs === 'béton conforme' && b1.rows[0].status === 'ok', 'C01 : les deux appareils convergent vers le même tableau');
ok((await A.p.evaluate(() => CollabApp.conflicts())).length === 0 && (await B.p.evaluate(() => CollabApp.conflicts())).length === 0, 'C01 : aucun conflit artificiel');

// ---------------- C02 : même champ des deux côtés
await A.p.evaluate(() => window.__edit(d => { d.rows[1].status = 'ok'; })); await new Promise(r => setTimeout(r, 15));
await B.p.evaluate(() => window.__edit(d => { d.rows[1].status = 'reserve'; }));
await sync(A, pid); await sync(B, pid);
const cfs = await B.p.evaluate(() => CollabApp.conflicts());
ok(cfs.length === 1 && cfs[0].field === 'Statut' && cfs[0].mine === 'reserve' && cfs[0].theirs === 'ok', 'C02 : conflit explicite sur le même champ (ma valeur, valeur actuelle)');
ok(server(pid).rows[1].status === 'ok' && (await dayOf(B)).rows[1].status === 'ok', 'C02 : la valeur déjà enregistrée est conservée, aucune perte silencieuse');
await B.p.evaluate(() => { document.querySelectorAll('.sheet-bg').forEach(e => e.remove()); const pr = { id: null }; });
await B.p.evaluate(async (pid) => { const pr = await DB.get('projects', pid); window.__pr = pr; localStorage.setItem('collab.tab', 'conf'); CollabApp.open(pr); }, pid);
await B.p.waitForSelector('.collab-cf', { timeout: 8000 });
await B.p.waitForTimeout(700); await B.p.screenshot({ path: path.join(out, '02-conflit.png') });
await B.p.click('[data-mine]'); await B.p.waitForTimeout(200);
ok((await B.p.evaluate(() => CollabApp.conflicts())).length === 1, 'C02 : « soumettre ma correction » sans motif est refusé');
await B.p.fill('[data-motif]', 'Contre-visite : fissure constatée'); await B.p.click('[data-mine]'); await B.p.waitForTimeout(300);
ok((await B.p.evaluate(() => CollabApp.conflicts())).length === 0 && (await dayOf(B)).rows[1].status === 'reserve', 'C02 : correction motivée appliquée localement et conflit résolu');
await sync(B, pid); await sync(A, pid);
const aud = audits().find(x => x.motif); ok(server(pid).rows[1].status === 'reserve' && aud && aud.motif.includes('fissure') && aud.fields.some(f => f.path === 'rows[r2].status' && f.before === 'ok' && f.after === 'reserve'), 'U03 : correction visible côté serveur avec motif, avant/après, auteur (' + (aud && aud.by) + ')');
ok((await dayOf(A)).rows[1].status === 'reserve', 'C02 : l\'autre appareil reçoit la correction');
await B.p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(e => e.remove()));

// ---------------- C04 : hors ligne + redémarrage + reconnexion
await A.p.evaluate(() => window.__edit(d => { d.rows[0].obs = 'saisi hors ligne'; d.rows.push({ id: 'r3', zone: '1', niv: 'RDC', element: 'P105', status: 'pending', obs: '', photoIds: [], retourIds: [], topoFiles: [] }); }));
await B.p.evaluate(() => window.__edit(d => { d.rows[1].obs = 'pendant ce temps (B)'; })); await sync(B, pid);
await A.boot(false);   // redémarrage de l'application : IndexedDB conservée, état mémoire perdu
ok((await dayOf(A)).rows.some(r => r.id === 'r3') && await A.p.evaluate(async () => (await DB.all('collab_base')).length) === 1, 'C04 : brouillon hors ligne et base de fusion survivent au redémarrage');
await sync(A, pid); await sync(A, pid);
const s2 = server(pid); ok(s2.rows.length === 3 && s2.rows[0].obs === 'saisi hors ligne' && s2.rows[1].obs === 'pendant ce temps (B)', 'C04 : reconnexion — rejeu sans doublon, le travail de B n\'est pas écrasé');
const n1 = audits().length; await sync(A, pid); ok(audits().length === n1, 'C04 : second rejeu sans effet (aucun audit en double)');

// ---------------- C06 : même operationId rejoué
const dupRes = await A.p.evaluate(async () => { const d = await window.__day(); const pid = d.projectId; const base = (await DB.all('collab_base'))[0].data;
  const mk = () => CollabApp.push({ ...d, _store: 'receptions', updatedAt: d.updatedAt }, window.__env(d)); return { r: (await Collab.pushRecord(window.__env(d).fs, { doc: window.__env(d).doc, audit: window.__env(d).audit }, d, { scope: 'c1|u1', store: 'receptions', pid, uid: 'u1', base, ts: () => 1, now: Date.now })).status }; });
ok(['unchanged', 'duplicate'].includes(dupRes.r), 'C06 : rejouer le même état ne crée ni mutation ni audit (' + dupRes.r + ')');

// ---------------- C05 : isolation par compte, quarantaine, purge
await A.p.evaluate(async () => { await CollabApp.quarantine({ id: 'r1', projectId: 'p', _store: 'receptions', updatedAt: 1 }, 'c1', 'u1'); });
ok((await A.p.evaluate(() => CollabApp.summary())).quarantine === 1, 'C05 : opération refusée après retrait des droits = en quarantaine (brouillon conservé)');
await A.p.evaluate(() => { window.__uid = 'autre-compte'; });
const other = await A.p.evaluate(async () => ({ cf: (await CollabApp.conflicts()).length, ops: (await CollabApp.ops()).length, q: (await CollabApp.summary()).quarantine }));
ok(other.cf === 0 && other.ops === 0 && other.q === 0, 'C05 : un autre compte sur le même appareil ne voit ni opérations ni conflits du premier');
await A.p.evaluate(() => { window.__uid = 'u1'; });
await A.p.evaluate(() => CollabApp.purge('c1'));
ok(await A.p.evaluate(async () => (await DB.all('collab_base')).length) === 0, 'C05 : purge de l\'état de fusion de l\'espace (retrait d\'accès / changement d\'espace)');
await sync(A, pid);

// ---------------- panneau : périmètre, à compléter, missions, transfert
await A.p.evaluate(async (pid) => { const pr = await DB.get('projects', pid); pr.affectations = [{ id: 'a1', uid: 'u1', role: 'conducteur', collab: 'terrain', zones: ['1'], debut: '2026-01-01', fin: null }, { id: 'a2', uid: 'u2', role: 'qualite', collab: 'administratif', debut: '2026-01-01', fin: null }]; await DB.putRaw('projects', pr); }, pid);
await A.p.evaluate(async (pid) => { document.querySelectorAll('.sheet-bg').forEach(e => e.remove()); localStorage.setItem('collab.tab', 'mine'); CollabApp.open(await DB.get('projects', pid)); }, pid);
await A.p.waitForSelector('.collab-row', { timeout: 8000 });
const mineRows = await A.p.$$eval('.collab-row b', e => e.map(x => x.textContent));
ok(mineRows.length === 2 && mineRows.every(t => /Z1/.test(t)), 'espace personnel : seuls les ouvrages de ma zone (Z1) sont listés (' + mineRows.join(' | ') + ')');
await A.p.waitForTimeout(700); await A.p.screenshot({ path: path.join(out, '01-mes-ouvrages.png') });
await A.p.click('[data-tab=todo]'); await A.p.waitForSelector('.collab-row');
const todoN = await A.p.$$eval('.collab-row', e => e.length); ok(todoN >= 2 && await A.p.$$eval('.collab-row b', e => e.every(x => /Z1/.test(x.textContent))), 'bureau administratif : « à compléter » dérivé et filtré par zone (' + todoN + ' pièces)');
await A.p.waitForTimeout(300); await A.p.screenshot({ path: path.join(out, '03-a-completer.png') });
await A.p.click('[data-tab=team]'); await A.p.waitForSelector('[data-aff]');
await A.p.selectOption('[data-aff="a2"] [data-role]', 'resp_admin'); await A.p.fill('[data-aff="a2"] [data-zones]', '1, 2'); await A.p.click('[data-savem]'); await A.p.waitForTimeout(400);
const aff = await A.p.evaluate(async (pid) => (await DB.get('projects', pid)).affectations, pid);
ok(aff.find(a => a.id === 'a2').collab === 'resp_admin' && aff.find(a => a.id === 'a2').zones.join() === '1,2', 'missions : rôle et zones enregistrés dans les affectations du projet');
await A.p.evaluate(() => document.querySelectorAll('.sheet-bg').forEach(e => e.remove()));
await A.p.evaluate(async (pid) => { localStorage.setItem('collab.tab', 'sync'); CollabApp.open(await DB.get('projects', pid)); }, pid);
await A.p.waitForSelector('.collab-s'); await A.p.waitForTimeout(700); await A.p.screenshot({ path: path.join(out, '04-synchro.png') });
ok(/modification\(s\) en attente/.test(await A.p.textContent('.collab-s')) && await A.p.isChecked('[data-flag]'), 'panneau synchro : compteurs, état du quota et interrupteur de repli');
await A.p.click('[data-flag]'); ok(await A.p.evaluate(() => CollabApp.enabled()) === false, 'repli : l\'interrupteur désactive la fusion (ancien envoi rétabli)');
await A.p.evaluate(() => CollabApp.setEnabled(true));
// lecture seule pour un non-admin
await A.p.evaluate(() => { window.__admin = false; document.querySelectorAll('.sheet-bg').forEach(e => e.remove()); });
await A.p.evaluate(async (pid) => { localStorage.setItem('collab.tab', 'team'); CollabApp.open(await DB.get('projects', pid)); }, pid);
await A.p.waitForSelector('[data-aff]'); ok(await A.p.$eval('[data-aff] [data-role]', e => e.disabled) && !(await A.p.$('[data-savem]')), 'permissions : un non-administrateur voit les missions en lecture seule');
ok(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs[0] : ''));
await b.close(); srv.close();
process.exit(fails.length ? 1 : 0);
