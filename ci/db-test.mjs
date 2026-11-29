// Test du stockage local (www/js/db.js) dans Chromium : écritures, et reprise après une connexion
// IndexedDB fermée par le système (« The database connection is closing »). Résultat : ci-out/db-test.txt
import { chromium } from 'playwright';
import fs from 'fs';

const O = 'ci-out'; fs.mkdirSync(O, { recursive: true });
const out = []; let fails = 0;
const log = (s) => { console.log(s); out.push(s); };
const b = await chromium.launch();
const pg = await (await b.newContext()).newPage();
await pg.goto('http://127.0.0.1:8765/?emu=1');
await pg.waitForFunction(() => typeof DB !== 'undefined', null, { timeout: 20000 });

const cases = [
  ['écriture / lecture / suppression', async () => {
    const p = await DB.put('projects', { name: 'Test DB' });
    const t = await DB.put('tasks', { projectId: p.id, title: 'T1' });
    const ok1 = (await DB.get('projects', p.id)).name === 'Test DB' && (await DB.byProject('tasks', p.id)).length === 1;
    await DB.del('tasks', t.id);
    const ok2 = (await DB.byProject('tasks', p.id)).length === 0 && !!(await DB.get('tomb', 'tasks:' + t.id));
    return ok1 && ok2;
  }],
  ['suppression atomique si le tombstone ne peut pas être écrit', async () => {
    const file = { id: 'tomb-race', projectId: 'x', driveId: 'drive', sref: 'cloud', blob: new Blob(['document']) };
    await DB.putRaw('files', file);
    const put = IDBObjectStore.prototype.put;
    let rejected = false;
    IDBObjectStore.prototype.put = function (value, ...rest) {
      if (this.name === 'tomb' && value.rid === file.id) throw new DOMException('plein', 'QuotaExceededError');
      return put.call(this, value, ...rest);
    };
    try { await DB.del('files', file.id); }
    catch (e) { rejected = e.name === 'QuotaExceededError'; }
    finally { IDBObjectStore.prototype.put = put; }
    const retained = await DB.get('files', file.id);
    if (!rejected || !retained || await retained.blob.text() !== 'document') return false;
    await Promise.all([DB.del('files', file.id), DB.del('files', file.id)]);
    const tomb = await DB.get('tomb', 'files:' + file.id);
    return !await DB.get('files', file.id) && tomb?.driveId === 'drive' && tomb?.sref === 'cloud';
  }],
  ['connexion fermée une fois → réouverture automatique', async () => {
    const orig = IDBDatabase.prototype.transaction; let n = 0;
    IDBDatabase.prototype.transaction = function (...a) { if (n++ === 0) this.close(); return orig.apply(this, a); };
    try { const r = await DB.put('projects', { name: 'Après fermeture' }); return (await DB.get('projects', r.id)).name === 'Après fermeture'; }
    finally { IDBDatabase.prototype.transaction = orig; }
  }],
  ['connexion fermée deux fois de suite → 3e essai réussi', async () => {
    const orig = IDBDatabase.prototype.transaction; let n = 0;
    IDBDatabase.prototype.transaction = function (...a) { if (n++ < 2) this.close(); return orig.apply(this, a); };
    try { const r = await DB.put('tasks', { projectId: 'x', title: 'Essai 3' }); return (await DB.get('tasks', r.id)).title === 'Essai 3' && n >= 3; }
    finally { IDBDatabase.prototype.transaction = orig; }
  }],
  ['fermeture permanente → erreur claire après 3 essais (pas de boucle infinie)', async () => {
    const orig = IDBDatabase.prototype.transaction; let n = 0;
    // seules les transactions de ce test (magasin « tasks ») sont comptées et fermées : l'application qui démarre dans la même page peut écrire ailleurs en même temps
    IDBDatabase.prototype.transaction = function (...a) { if ([].concat(a[0]).includes('tasks')) { n++; this.close(); } return orig.apply(this, a); };
    try { await DB.put('tasks', { projectId: 'x', title: 'jamais' }); return false; }
    catch (e) { return e.name === 'InvalidStateError' && n === 3; }
    finally { IDBDatabase.prototype.transaction = orig; }
  }],
  ['mémoire pleine → pas de nouvel essai', async () => {
    const orig = IDBDatabase.prototype.transaction; let n = 0;
    IDBDatabase.prototype.transaction = function () { n++; throw new DOMException('plein', 'QuotaExceededError'); };
    try { await DB.put('tasks', { projectId: 'x', title: 'q' }); return false; }
    catch (e) { return e.name === 'QuotaExceededError' && n === 1; }
    finally { IDBDatabase.prototype.transaction = orig; }
  }],
  ['autre onglet/version qui supprime la base → la connexion se libère et se rouvre', async () => {
    await DB.put('projects', { name: 'avant' });
    const del = await new Promise((r) => { const q = indexedDB.deleteDatabase('chantier'); q.onsuccess = () => r('ok'); q.onerror = () => r('err'); q.onblocked = () => setTimeout(() => r('blocked'), 3000); });
    const p = await DB.put('projects', { name: 'après' });
    return del === 'ok' && (await DB.get('projects', p.id)).name === 'après';
  }],
  ['purge : conserve le fichier modifié depuis l’inventaire et le tombstone', async () => {
    const file = { id: 'cache-race', projectId: 'x', blob: new Blob(['original']), driveId: 'd' };
    await DB.putRaw('files', file);
    const inventory = (await DB.fileSyncRecords()).find(({ record }) => record.id === file.id);
    const canEvict = current => !!current.driveId && !current.lastUsed;
    await DB.putRaw('files', { ...file, driveId: null, blob: new Blob(['nouveau']) });
    const skipped = await DB.evictFileBlob(inventory.record.id, canEvict);
    const edited = await DB.get('files', file.id);
    await DB.del('files', file.id);
    const deleted = await DB.evictFileBlob(inventory.record.id, canEvict);
    return skipped === null && await edited.blob.text() === 'nouveau' && deleted === null &&
      !await DB.get('files', file.id) && !!await DB.get('tomb', 'files:' + file.id);
  }],
  ['purge : libère les octets et conserve les métadonnées', async () => {
    const file = { id: 'cache-clean', projectId: 'x', blob: new Blob(['doc']), driveId: 'd', updatedAt: 42 };
    await DB.putRaw('files', file);
    const bytes = await DB.evictFileBlob(file.id, current => current.driveId === 'd');
    const current = await DB.get('files', file.id);
    return bytes === 3 && !current.blob && current.driveId === 'd' && current.updatedAt === 42;
  }],
  ['retour d’envoi : conserve le fichier courant, y compris après suppression', async () => {
    const file = { id: 'upload-race', projectId: 'x', updatedAt: 20, blob: new Blob(['avant']) };
    await DB.putRaw('files', file);
    const snapshot = await DB.get('files', file.id);
    await DB.putRaw('files', { ...file, lastUsed: 123 });
    const ready = await DB.recordFileUpload(snapshot, { driveId: 'drive', drivePath: 'chemin' });
    const uploaded = await DB.get('files', file.id);
    if (!ready || uploaded.lastUsed !== 123 || uploaded.driveId !== 'drive') return false;
    await DB.putRaw('files', { ...uploaded, updatedAt: uploaded.updatedAt + 1, blob: new Blob(['après']) });
    const edited = await DB.recordFileUpload(uploaded, { sref: 'cloud', ssize: 5 });
    const current = await DB.get('files', file.id);
    await DB.del('files', file.id);
    const deleted = await DB.recordFileUpload(current, { sref: 'cloud', ssize: 5 });
    return !edited && !current.sref && await current.blob.text() === 'après' &&
      !deleted && !await DB.get('files', file.id);
  }],
  ['sauvegarde d’espace : refuse un fichier distant absent', async () => {
    const p = await DB.put('projects', { name: 'Projet incomplet' });
    await DB.putRaw('files', { id: 'backup-remote-missing', projectId: p.id, driveId: 'fictif' });
    try {
      await Backup.buildAllBlob();
      return false;
    } catch (e) {
      return /fichier distant/.test(e.message);
    } finally {
      await DB.delRaw('files', 'backup-remote-missing');
      await DB.delRaw('projects', p.id);
    }
  }],
  ['réception atomique : tombstone, modification locale et référence Cloud remplacée', async () => {
    const f = await DB.put('files', { projectId: 'replica', sref: 'cloud/ancienne', ssize: 3, blob: new Blob(['old']) });
    const remote = { id: f.id, projectId: f.projectId, updatedAt: f.updatedAt + 1, sref: 'cloud/nouvelle', ssize: 3 };
    if ((await DB.applyRemoteRecord('files', { ...remote, updatedAt: f.updatedAt - 1 }, true)).applied) return false;
    const update = await DB.applyRemoteRecord('files', remote, false);
    if (!update.applied || !update.dropBlob || (await DB.get('files', f.id)).blob) return false;
    await DB.del('files', f.id);
    const tomb = await DB.get('tomb', 'files:' + f.id);
    if ((await DB.applyRemoteRecord('files', { ...remote, updatedAt: tomb.at }, false)).applied) return false;
    if (await DB.get('files', f.id)) return false;
    const fresh = await DB.applyRemoteRecord('files', { ...remote, updatedAt: tomb.at + 1 }, false);
    return fresh.applied && !await DB.get('tomb', 'files:' + f.id);
  }],
  ['WorkManager : le résultat reste lié à la file et à la révision locale', async () => {
    const f = await DB.put('files', { projectId: 'native', role: 'photo', blob: new Blob(['original']) });
    if (!await DB.queueDriveFile(f, 'job-natif-1', 'dossier')) return false;
    const queued = await DB.get('files', f.id);
    if (await DB.settleDriveFile({ ...queued, bgJob: 'autre-job' }, 'mauvaise-référence')) return false;
    await DB.putRaw('files', { ...queued, updatedAt: queued.updatedAt + 1, blob: new Blob(['modifié']) });
    if (!await DB.settleDriveFile(queued, 'ancienne-référence')) return false;
    const current = await DB.get('files', f.id);
    if (current.driveId || current.bgq || await current.blob.text() !== 'modifié') return false;
    if (!await DB.queueDriveFile(current, 'job-natif-2', 'dossier')) return false;
    const next = await DB.get('files', f.id);
    if (!await DB.settleDriveFile(next, 'référence-courante')) return false;
    const sent = await DB.get('files', f.id);
    return sent.driveId === 'référence-courante' && !sent.bgq;
  }],
  ['contrôle Drive : préserve une référence modifiée et une copie distante seule', async () => {
    const f = await DB.put('files', { projectId: 'controle', driveId: 'ancienne', blob: new Blob(['photo']) });
    const snapshot = { ...f };
    await DB.put('files', { ...f, driveId: 'nouvelle' });
    if (await DB.recheckMissingDriveFile(snapshot) !== 'changed') return false;
    const current = await DB.get('files', f.id);
    if (current.driveId !== 'nouvelle' || await DB.recheckMissingDriveFile(current) !== 'requeued') return false;
    const local = await DB.get('files', f.id);
    if (local.driveId || await local.blob.text() !== 'photo') return false;
    const remoteOnly = await DB.put('files', { projectId: 'controle', driveId: 'seule' });
    return await DB.recheckMissingDriveFile(remoteOnly) === 'unavailable' &&
      (await DB.get('files', remoteOnly.id)).driveId === 'seule';
  }],
  ['restauration : archive tronquée, collision et remplacement sans tombstone périmé', async () => {
    const p = await DB.put('projects', { name: 'Avant restauration' });
    const f = await DB.put('files', { projectId: p.id, blob: new Blob(['original']) });
    const foreign = await DB.put('items', { projectId: 'autre', name: 'intact' });
    const archive = (...rows) => new Blob([
      JSON.stringify({ app: 'chantier', v: 1 }), '\n',
      ...rows.flatMap(row => [typeof row === 'string' ? row : JSON.stringify(row), '\n']),
    ]);
    const project = { s: 'projects', d: { ...p, name: 'Après restauration' } };
    const file = { s: 'files', d: { ...f, blob: { __b64: 'bm91dmVhdQ==', type: 'text/plain' } } };
    for (const invalid of [
      archive(project, file, '{'),
      archive(project, file, { s: 'items', d: { ...foreign, projectId: p.id } }),
    ]) {
      try { await Backup.importFile(invalid, null, { replaceAll: true }); return false; }
      catch (e) {}
      if ((await DB.get('projects', p.id)).name !== p.name || await (await DB.get('files', f.id)).blob.text() !== 'original') return false;
    }
    await DB.del('files', f.id);
    await Backup.importFile(archive(project, file), null, { replaceAll: true });
    return (await DB.get('projects', p.id)).name === 'Après restauration' &&
      await (await DB.get('files', f.id)).blob.text() === 'nouveau' &&
      (await DB.get('items', foreign.id)).projectId === 'autre' &&
      !await DB.get('tomb', 'files:' + f.id);
  }],
  ['fichier (Blob) enregistré puis relu', async () => {
    const f = await DB.putRaw('files', { id: 'blob1', projectId: 'x', blob: new Blob([new Uint8Array(200000)], { type: 'image/jpeg' }) });
    const r = await DB.all('files'); const g = r.find(x => x.id === 'blob1');
    return !!f && g && g.blob && g.blob.size === 200000;
  }],
  ['hydratation atomique : succès, suppression, modification et transfert', async () => {
    const original = id => ({id, projectId:'atomic-p', driveId:'remote-a', drivePath:'path-a', updatedAt:12});
    const blob = new Blob(['ancien'], {type:'text/plain'});
    const peek = id => DB.peek ? DB.peek('files', id) : DB.get('files', id);
    const id1 = 'hydrate-ok', id2 = 'hydrate-delete', id3 = 'hydrate-edit', id4 = 'hydrate-move', id5 = 'hydrate-ref', id6 = 'hydrate-local';
    for (const id of [id1,id2,id3,id4,id5,id6]) await DB.putRaw('files', original(id));
    const good = await DB.hydrateFile(original(id1), blob, true);
    await DB.delRaw('files', id2);
    const deleted = await DB.hydrateFile(original(id2), blob);
    await DB.putRaw('files', {...original(id3), updatedAt:13, name:'modifié'});
    const edited = await DB.hydrateFile(original(id3), blob);
    await DB.putRaw('files', {...original(id4), projectId:'atomic-other'});
    const moved = await DB.hydrateFile(original(id4), blob);
    await DB.putRaw('files', {...original(id5), driveId:'remote-b'});
    const changed = await DB.hydrateFile(original(id5), blob);
    await DB.putRaw('files', {...original(id6), blob:new Blob(['nouveau'])});
    const local = await DB.hydrateFile(original(id6), blob);
    return good.applied && (await peek(id1)).blob.size === 6 && !!good.record.lastUsed &&
      !deleted.applied && !(await peek(id2)) && !edited.applied && (await peek(id3)).name === 'modifié' &&
      !moved.applied && (await peek(id4)).projectId === 'atomic-other' &&
      !changed.applied && (await peek(id5)).driveId === 'remote-b' &&
      !local.applied && (await (await peek(id6)).blob.text()) === 'nouveau';
  }]
];

for (const [name, fn] of cases) {
  try { const ok = await pg.evaluate(fn); if (ok) log('OK   ' + name); else { fails++; log('FAIL ' + name); } }
  catch (e) { fails++; log('FAIL ' + name + ' :: ' + String(e.message || e).split('\n')[0]); }
}
try {
  const source = await (await b.newContext()).newPage();
  const target = await (await b.newContext()).newPage();
  for (const page of [source, target]) {
    await page.goto('http://127.0.0.1:8765/?emu=1');
    await page.waitForFunction(() => typeof Backup !== 'undefined');
  }
  const archive = await source.evaluate(async () => {
    await DB.putRaw('projects', { id: 'backup-test', name: 'Restauration bêta' });
    await DB.putRaw('items', { id: 'backup-item', projectId: 'backup-test', kind: 'mat', title: 'Matériel témoin' });
    await DB.putRaw('files', {
      id: 'backup-file', projectId: 'backup-test', mime: 'application/pdf',
      blob: new Blob(['document témoin'], { type: 'application/pdf' }),
    });
    return [...new Uint8Array(await (await Backup.buildAllBlob()).arrayBuffer())];
  });
  const restored = await target.evaluate(async bytes => {
    if (await DB.get('projects', 'backup-test')) return false;
    const archive = new Blob([Uint8Array.from(bytes)], { type: 'application/zip' });
    const preview = await Backup.inspect(archive);
    const p = await Backup.importFile(archive);
    const f = await DB.get('files', 'backup-file');
    const item = await DB.get('items', 'backup-item');
    return p.name === 'Restauration bêta' && preview.counts.items === 1 &&
      item?.title === 'Matériel témoin' && f?.blob.type === 'application/pdf' &&
      await f.blob.text() === 'document témoin';
  }, archive);
  if (!restored) throw new Error('Contenu restauré différent de la sauvegarde');
  log('OK   archive réelle : projet, fichier et élément métier restaurés dans un autre profil Chromium');
} catch (e) {
  fails++;
  log('FAIL archive réelle :: ' + e.message.split('\n')[0]);
}
log(`\n${fails ? fails + ' ÉCHEC(S)' : 'TOUT OK'} — ${cases.length + 1} vérifications`);
fs.writeFileSync(O + '/db-test.txt', out.join('\n') + '\n');
await b.close();
process.exit(fails ? 1 : 0);
