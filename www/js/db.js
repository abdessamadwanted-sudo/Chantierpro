// Stockage local (IndexedDB) — tout reste sur le téléphone, fonctionne sans internet.
const DB = (() => {
  // une base par espace de travail (Workspace Switcher) : le premier espace du téléphone garde « chantier » (données existantes),
  // les autres espaces ont la leur (« chantier_<organisation> ») — aucune donnée n'est déplacée ni mélangée
  const NAME = (() => { try { return localStorage.getItem('st.db') || 'chantier'; } catch (e) { return 'chantier'; } })();
  // v1.0.52 : bases des espaces quittés (retiré d'une organisation) effacées ici, avant toute ouverture
  try { const L = JSON.parse(localStorage.getItem('st.dbPurge') || '[]'), keep = L.filter(n => n === NAME);
    L.filter(n => n !== NAME).forEach(n => { try { indexedDB.deleteDatabase(n); } catch (e) {} });
    keep.length ? localStorage.setItem('st.dbPurge', JSON.stringify(keep)) : localStorage.removeItem('st.dbPurge'); } catch (e) {}
  const VERSION = 9;   // v9 : captureq (file de capture de pièces : liens stables, empreinte, état d'envoi — local, jamais synchronisé) ; v8 : collab_base / collab_ops (collaboration : état de base de la fusion, journal des opérations et conflits — locaux, jamais synchronisés) ; v6 : tables locales Document Studio (dsmodeles, dsdossiers) — jamais synchronisées ; v5 : fflags
  // v5 : petite table « fflags » (drapeaux des fichiers) — le démarrage ne charge plus tous les fichiers avec leurs blobs
  const STORES = ['projects', 'folders', 'plans', 'tasks', 'links', 'files', 'forms', 'reports', 'receptions', 'items', 'tomb'];  // tomb = suppressions à synchroniser
  let dbp = null;
  // Erreurs passagères de connexion (connexion fermée par le système, transaction inactive) : on rouvre et on réessaie.
  // Jamais pour un manque d'espace (QuotaExceededError) ni une donnée invalide (DataError, DataCloneError…).
  const RETRY = new Set(['InvalidStateError', 'TransactionInactiveError', 'UnknownError', 'AbortError']);   // v1.0.82 : « transaction was aborted » = AbortError

  function open() {
    if (dbp) return dbp;
    const mine = dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, VERSION);
      // v1.0.393 : une ouverture qui ne répond jamais (connexion ancienne qui ne se ferme pas, stockage du téléphone indisponible)
      // bloquait tout le démarrage sans message : au bout de 12 s, erreur claire (l'appelant affiche « Réessayer »).
      let late = false;
      const tmo = setTimeout(() => { late = true; if (dbp === mine) dbp = null; reject(new DOMException('Base locale du téléphone indisponible (ouverture sans réponse)', 'TimeoutError')); }, 12000);
      req.onblocked = () => { try { const L = JSON.parse(localStorage.getItem('err.log') || '[]'); L.push(new Date().toISOString().slice(5, 19).replace('T', ' ') + ' base locale : ouverture en attente (connexion ancienne encore ouverte)'); localStorage.setItem('err.log', JSON.stringify(L.slice(-20))); } catch (e) {} };
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of STORES) {
          if (!db.objectStoreNames.contains(s)) {
            const os = db.createObjectStore(s, { keyPath: 'id' });
            if (s !== 'projects') os.createIndex('projectId', 'projectId');
          }
        }
        if (!db.objectStoreNames.contains('fflags')) db.createObjectStore('fflags', { keyPath: 'id' });
        // v6 : Document Studio — migration additive, hors STORES donc ni synchronisé ni touché par la suppression de projet
        for (const s of ['dsmodeles', 'dsdossiers', 'mcworkspaces', 'collab_base', 'collab_ops', 'captureq']) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
      };
      req.onsuccess = () => {
        clearTimeout(tmo);
        const db = req.result;
        if (late) { try { db.close(); } catch (e) {} return; }
        // le système (ou une autre version de l'app) peut fermer la connexion : la prochaine opération en rouvrira une
        db.onclose = () => { if (dbp === mine) dbp = null; };
        db.onversionchange = () => { try { db.close(); } catch (e) {} if (dbp === mine) dbp = null; };
        resolve(db);
      };
      req.onerror = () => { clearTimeout(tmo); if (dbp === mine) dbp = null; reject(req.error); };
    });
    return mine;
  }
  function reset() { const p = dbp; dbp = null; if (p) p.then((db) => { try { db.close(); } catch (e) {} }, () => {}); }

  // Exécute une requête dans sa propre transaction et ne rend la main qu'à la fin de la transaction
  // (« complete ») : une écriture n'est considérée faite que lorsqu'elle est réellement enregistrée.
  async function run(store, mode, fn) {
    for (let attempt = 0; ; attempt++) {
      try {
        const db = await open();
        return await new Promise((resolve, reject) => {
          const t = db.transaction(store, mode);
          const req = fn(t.objectStore(store));
          let result;
          if (req) req.onsuccess = () => { result = req.result; };
          t.oncomplete = () => resolve(result);
          t.onerror = () => reject(t.error || (req && req.error));
          t.onabort = () => reject(t.error || (req && req.error) || new DOMException('Transaction annulée', 'AbortError'));
        });
      } catch (e) {
        if (attempt < 2 && e && RETRY.has(e.name)) { reset(); await new Promise((r) => setTimeout(r, 200 * (attempt + 1))); continue; }
        throw e;
      }
    }
  }

  // ---- drapeaux des fichiers (prep = à préparer, bgq = confié au téléphone, pend = photo pas encore envoyée) ----
  // Table séparée et minuscule : le démarrage lit ceci au lieu de charger tous les fichiers avec leurs blobs.
  const flagsOf = (f) => ({ id: f.id, prep: !!f.prep, bgq: !!f.bgq, pend: !!(f.blob && !f.driveId && f.role === 'photo') });
  const hasFlag = (r) => r.prep || r.bgq || r.pend;
  async function setFlags(f) { try { const r = flagsOf(f); await run('fflags', 'readwrite', (os) => hasFlag(r) ? os.put(r) : os.delete(f.id)); } catch (e) {} }
  async function dropFlags(id) { try { await run('fflags', 'readwrite', (os) => os.delete(id)); } catch (e) {} }
  let ffp = null;
  // première fois sur ce téléphone : on remplit la table en parcourant les fichiers un par un (jamais tous en mémoire)
  function ensureFlags() {
    const key = 'st.ff.' + NAME;
    try { if (localStorage.getItem(key) === '1') return Promise.resolve(); } catch (e) {}
    return ffp || (ffp = (async () => {
      const db = await open(), recs = [];
      await new Promise((res, rej) => {
        const c = db.transaction('files', 'readonly').objectStore('files').openCursor();
        c.onsuccess = () => { const cur = c.result; if (!cur) return res(); const r = flagsOf(cur.value); if (hasFlag(r)) recs.push(r); cur.continue(); };
        c.onerror = () => rej(c.error);
      });
      await new Promise((res, rej) => { const t = db.transaction('fflags', 'readwrite'), os = t.objectStore('fflags'); os.clear(); recs.forEach((r) => os.put(r)); t.oncomplete = res; t.onerror = t.onabort = () => rej(t.error); });
      try { localStorage.setItem(key, '1'); } catch (e) {}
    })().catch((e) => { ffp = null; throw e; }));
  }

  let chT = null;
  function changed(store) { if (store === 'tomb') return; clearTimeout(chT); chT = setTimeout(() => { try { DB.onChange && DB.onChange(store); } catch (e) {} }, 50); }

  // Un projet ne perd jamais son nom : si l'enregistrement entrant est sans nom, on garde celui déjà présent.
  const gardeNom = async (obj) => {
    if (obj && String(obj.name || '').trim()) return;
    try { const old = obj.id && await run('projects', 'readonly', (os) => os.get(obj.id)); if (old && String(old.name || '').trim()) obj.name = old.name; } catch (e) {}
  };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const transferChanged = (file, snapshot) =>
    ['updatedAt', 'projectId', 'driveId', 'drivePath', 'sref', 'ssize'].some(key => file[key] !== snapshot[key]);

  // La mutation est synchrone : aucun appel réseau dans la transaction IndexedDB.
  async function mutateFile(id, mutate) {
    for (let attempt = 0; ; attempt++) {
      try {
        const db = await open();
        return await new Promise((resolve, reject) => {
          const t = db.transaction(['files', 'fflags'], 'readwrite');
          const files = t.objectStore('files'), flags = t.objectStore('fflags');
          const req = files.get(id);
          let result = { record: undefined, applied: false };
          req.onsuccess = () => {
            const f = req.result;
            result.record = f;
            if (!f || !mutate(f)) return;
            files.put(f);
            const flag = flagsOf(f);
            if (hasFlag(flag)) flags.put(flag); else flags.delete(f.id);
            result = { record: f, applied: true };
          };
          t.oncomplete = () => resolve(result);
          t.onerror = t.onabort = () => reject(t.error || req.error || new DOMException('Transaction annulée', 'AbortError'));
        });
      } catch (e) {
        if (attempt < 2 && e && RETRY.has(e.name)) { reset(); await new Promise(r => setTimeout(r, 200 * (attempt + 1))); continue; }
        throw e;
      }
    }
  }

  return {
    name: () => NAME,
    stores: () => STORES.slice(),   // lecture seule : permet à l'assistant de découvrir tout magasin ajouté plus tard
    uid,
    async get(store, id) { return run(store, 'readonly', (os) => os.get(id)); },
    async all(store) { return run(store, 'readonly', (os) => os.getAll()); },
    // Inventaire léger de l'espace IndexedDB courant. Ne conserve aucun Blob en mémoire,
    // ne déclenche aucun téléchargement et n'expose pas les chemins/tokens de stockage.
    async fileMetadata() {
      const db = await open(), out = [];
      await new Promise((res, rej) => {
        const t = db.transaction('files', 'readonly'), c = t.objectStore('files').openCursor();
        c.onsuccess = () => { const cur = c.result; if (!cur) return;
          const f = cur.value;
          out.push({ id:f.id, projectId:f.projectId, role:f.role, mime:f.mime || (f.blob && f.blob.type) || '',
            hasLocal:!!f.blob, localBytes:f.blob ? f.blob.size || 0 : 0,
            hasDrive:!!f.driveId, driveReady:!!(f.driveId && f.drivePath),
            hasCloud:!!f.sref, cloudBytes:Number.isFinite(f.ssize) && f.ssize >= 0 ? f.ssize : null,
            createdAt:f.createdAt, lastUsed:f.lastUsed });
          cur.continue();
        };
        t.oncomplete = res; t.onerror = t.onabort = () => rej(t.error || c.error || new Error('Lecture des fichiers interrompue'));
      });
      return out;
    },
    // Usage interne de la synchro uniquement : conserver les champs historiques (dont
    // références distantes), jamais les blobs. Un curseur au lieu d'un getAll massif.
    async fileSyncRecords(since = null) {
      const db = await open(), out = [];
      await new Promise((res, rej) => {
        const t = db.transaction('files', 'readonly'), c = t.objectStore('files').openCursor();
        c.onsuccess = () => {
          const cur = c.result; if (!cur) return;
          const f = cur.value;
          if (since === null || (f.updatedAt || 0) > since) {
            const { blob, ...record } = f;
            out.push({ record, hasLocal: !!blob, localBytes: blob ? blob.size || 0 : 0 });
          }
          cur.continue();
        };
        t.oncomplete = res; t.onerror = t.onabort = () => rej(t.error || c.error || new Error('Lecture des fichiers interrompue'));
      });
      return out;
    },
    // Évalue la rétention sur le fichier courant dans la transaction qui libère le blob.
    async evictFileBlob(id, canEvict) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(['files', 'fflags'], 'readwrite');
        const files = tx.objectStore('files'), flags = tx.objectStore('fflags');
        const read = files.get(id);
        let bytes = null, error;
        read.onsuccess = () => {
          try {
            const file = read.result;
            if (!file || !file.blob || !canEvict(file)) return;
            bytes = file.blob.size;
            file.blob = null;
            files.put(file);
            const flag = flagsOf(file);
            if (hasFlag(flag)) flags.put(flag);
            else flags.delete(id);
          } catch (e) {
            error = e;
            tx.abort();
          }
        };
        tx.oncomplete = () => resolve(bytes);
        tx.onabort = () => reject(error || tx.error || new DOMException('Purge annulée', 'AbortError'));
      });
    },
    // Capture universelle : le fichier ET son enregistrement de file sont écrits dans UNE transaction (tout ou rien)
    async captureCommit(fileRec, qRec) {
      const now = Date.now();
      if (!fileRec.id) fileRec.id = uid(); if (!fileRec.createdAt) fileRec.createdAt = now; fileRec.updatedAt = now;
      qRec.fileId = fileRec.id; if (!qRec.id) qRec.id = uid();
      const db = await open();
      await new Promise((res, rej) => {
        const t = db.transaction(['files', 'fflags', 'captureq'], 'readwrite');
        t.objectStore('files').put(fileRec); const fl = flagsOf(fileRec); if (hasFlag(fl)) t.objectStore('fflags').put(fl);
        t.objectStore('captureq').put(qRec);
        t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new DOMException('Transaction annulée', 'AbortError'));
      });
      changed('files'); return { file: fileRec, q: qRec };
    },
    async captureGet(id) { return run('captureq', 'readonly', (os) => os.get(id)); },
    async captureAll() { return run('captureq', 'readonly', (os) => os.getAll()); },
    async capturePut(q) { await run('captureq', 'readwrite', (os) => os.put(q)); return q; },
    async byProject(store, projectId) { return run(store, 'readonly', (os) => os.index('projectId').getAll(projectId)); },
    async put(store, obj) {
      if (!obj.id) obj.id = uid();
      if (!obj.createdAt) obj.createdAt = Date.now();
      obj.updatedAt = Date.now();
      if (store === 'projects') await gardeNom(obj);
      await run(store, 'readwrite', (os) => os.put(obj));
      if (store === 'files') await setFlags(obj);
      changed(store);
      return obj;
    },
    async del(store, id) {
      if (store === 'tomb') {
        await run(store, 'readwrite', os => os.delete(id));
        return;
      }
      const stores = store === 'files' ? [store, 'tomb', 'fflags'] : [store, 'tomb'];
      for (let attempt = 0; ; attempt++) {
        try {
          const db = await open();
          const removed = await new Promise((resolve, reject) => {
            const tx = db.transaction(stores, 'readwrite');
            const records = tx.objectStore(store);
            const read = records.get(id);
            let removed = false, error;
            read.onsuccess = () => {
              try {
                const old = read.result;
                if (!old) return;
                tx.objectStore('tomb').put({
                  id: store + ':' + id, store, rid: id,
                  projectId: old.projectId || (store === 'projects' ? id : null),
                  kind: old.kind || null, driveId: old.driveId || null, sref: old.sref || null,
                  at: Date.now(),
                });
                records.delete(id);
                if (store === 'files') tx.objectStore('fflags').delete(id);
                removed = true;
              } catch (e) {
                error = e;
                tx.abort();
              }
            };
            tx.oncomplete = () => resolve(removed);
            tx.onabort = () => reject(error || tx.error || new DOMException('Suppression annulée', 'AbortError'));
          });
          if (removed) changed(store);
          return;
        } catch (e) {
          if (attempt >= 2 || !e || !RETRY.has(e.name)) throw e;
          reset();
          await new Promise(resolve => setTimeout(resolve, 200 * (attempt + 1)));
        }
      }
    },
    // Hydratation locale : lecture, validation et écriture dans une seule transaction.
    async hydrateFile(snapshot, blob, touch = false) {
      return mutateFile(snapshot.id, f => {
        if (f.blob || !blob || transferChanged(f, snapshot)) return false;
        f.blob = blob;
        if (touch) f.lastUsed = Date.now();
        return true;
      });
    },
    async queueDriveFile(snapshot, job, path) {
      const result = await mutateFile(snapshot.id, f => {
        if (!f.blob || f.bgq || f.prep || f.driveId || transferChanged(f, snapshot) ||
            f.blob.size !== snapshot.blob?.size || f.blob.type !== snapshot.blob?.type) return false;
        f.bgq = path;
        f.bgJob = job;
        f.bgRev = f.updatedAt ?? null;
        return true;
      });
      return result.applied;
    },
    async settleDriveFile(snapshot, driveId) {
      let uploaded = false;
      const result = await mutateFile(snapshot.id, f => {
        if (!f.bgq || f.bgJob !== snapshot.bgJob || f.bgq !== snapshot.bgq) return false;
        uploaded = !!(driveId && f.bgJob && f.bgRev === (f.updatedAt ?? null) && f.blob && !f.driveId);
        if (uploaded) {
          f.driveId = driveId;
          f.drivePath = f.bgq;
          f.updatedAt = Math.max(Date.now(), (f.updatedAt || 0) + 1);
        }
        delete f.bgq;
        delete f.bgAt;
        delete f.bgJob;
        delete f.bgRev;
        return true;
      });
      if (result.applied && uploaded) changed('files');
      return result.applied;
    },
    async recheckMissingDriveFile(snapshot) {
      let unavailable = false;
      const result = await mutateFile(snapshot.id, f => {
        if (transferChanged(f, snapshot)) return false;
        if (!f.blob) { unavailable = true; return false; }
        f.driveId = null;
        f.drivePath = null;
        return true;
      });
      return result.applied ? 'requeued' : unavailable ? 'unavailable' : 'changed';
    },
    async recordFileUpload(snapshot, patch) {
      const result = await mutateFile(snapshot.id, f => {
        if (transferChanged(f, snapshot) || f.blob?.size !== snapshot.blob?.size ||
            f.blob?.type !== snapshot.blob?.type || f.bgq !== snapshot.bgq || f.prep !== snapshot.prep) return false;
        Object.assign(f, patch, { updatedAt: Math.max(Date.now(), (f.updatedAt || 0) + 1) });
        return true;
      });
      if (result.applied) changed('files');
      return result.applied;
    },
    async applyRemoteRecord(store, record, deleted) {
      const db = await open();
      const stores = store === 'files' ? [store, 'tomb', 'fflags'] : [store, 'tomb'];
      return new Promise((resolve, reject) => {
        const tx = db.transaction(stores, 'readwrite');
        const records = tx.objectStore(store), tomb = tx.objectStore('tomb');
        const current = records.get(record.id);
        const previousDeletion = tomb.get(store + ':' + record.id);
        let applied = false, dropBlob = false;
        tx.onabort = () => reject(tx.error || new DOMException('Réception annulée', 'AbortError'));
        tx.oncomplete = () => resolve({ applied, dropBlob });
        previousDeletion.onsuccess = () => {
          const local = current.result, removed = previousDeletion.result;
          const incomingAt = record.updatedAt || 0, localAt = local?.updatedAt || 0;
          if (deleted) {
            if (!local || localAt > incomingAt) return;
            records.delete(record.id);
            if (store === 'files') tx.objectStore('fflags').delete(record.id);
            applied = true;
            dropBlob = true;
            return;
          }
          if ((local && localAt >= incomingAt) || (removed && removed.at >= incomingAt)) return;
          const incoming = { ...record };
          if (store === 'projects' && !String(incoming.name || '').trim() && local?.name) incoming.name = local.name;
          if (store === 'files') {
            const sameCloud = !local?.sref || !incoming.sref || local.sref === incoming.sref;
            if (local?.blob && local.driveId === incoming.driveId && sameCloud &&
                !(incoming.sref && incoming.ssize && incoming.ssize !== local.blob.size)) incoming.blob = local.blob;
            else dropBlob = true;
            const flags = tx.objectStore('fflags'), flag = flagsOf(incoming);
            if (hasFlag(flag)) flags.put(flag);
            else flags.delete(record.id);
          }
          records.put(incoming);
          if (removed) tomb.delete(removed.id);
          applied = true;
        };
      });
    },
    // utilisés par la synchronisation (ne déclenchent pas de nouvel envoi)
    async putRaw(store, obj) { if (store === 'projects') await gardeNom(obj); await run(store, 'readwrite', (os) => os.put(obj)); if (store === 'files') await setFlags(obj); return obj; },
    async delRaw(store, id) { const r = await run(store, 'readwrite', (os) => os.delete(id)); if (store === 'files') await dropFlags(id); return r; },
    // fichiers portant un drapeau (prep | bgq | pend) : lit la petite table, puis seulement ces fichiers
    async flagged(k) {
      await ensureFlags();
      const ids = (await run('fflags', 'readonly', (os) => os.getAll())).filter((r) => r[k]).map((r) => r.id), out = [];
      for (const id of ids) { const f = await this.get('files', id); if (f && (k === 'pend' ? flagsOf(f).pend : f[k])) out.push(f); }
      return out;
    },
    onChange: null,
    async restoreProject(project, records, expectedRevision) {
      const db = await open();
      const stores = STORES.filter(store => store !== 'projects' && store !== 'tomb');
      const imported = Object.fromEntries(stores.map(store => [store, records.get(store) || new Map()]));
      const saved = await new Promise((resolve, reject) => {
        const tx = db.transaction([...STORES, 'fflags'], 'readwrite');
        const projects = tx.objectStore('projects'), tomb = tx.objectStore('tomb'), flags = tx.objectStore('fflags');
        const read = projects.get(project.id);
        let error;
        const abort = message => { error = new Error(message); tx.abort(); };
        const now = Date.now();
        tx.onabort = () => reject(error || tx.error || new DOMException('Restauration annulée', 'AbortError'));
        tx.oncomplete = () => resolve(project);
        read.onsuccess = () => {
          const old = read.result;
          if ((old ? old.updatedAt ?? null : undefined) !== expectedRevision) {
            abort('Le projet a changé depuis la confirmation. Relancez la restauration.');
            return;
          }
          projects.put({ ...project, name: String(project.name || '').trim() ? project.name : old?.name,
            createdAt: project.createdAt || now, updatedAt: now });
          tomb.delete('projects:' + project.id);
          for (const store of stores) {
            const target = tx.objectStore(store);
            const incoming = imported[store];
            const cursor = target.index('projectId').openCursor(project.id);
            cursor.onsuccess = () => {
              const row = cursor.result;
              if (!row) return;
              const item = row.value;
              if (!incoming.has(item.id)) {
                tomb.put({ id: store + ':' + item.id, store, rid: item.id, projectId: project.id,
                  kind: item.kind || null, driveId: item.driveId || null, sref: item.sref || null, at: now });
                row.delete();
                if (store === 'files') flags.delete(item.id);
              }
              row.continue();
            };
            for (const item of incoming.values()) {
              const existing = target.get(item.id);
              existing.onsuccess = () => {
                if (existing.result && existing.result.projectId !== project.id) {
                  abort('Un enregistrement de la sauvegarde appartient à un autre projet.');
                  return;
                }
                target.put({ ...item, createdAt: item.createdAt || now, updatedAt: now });
                tomb.delete(store + ':' + item.id);
                if (store === 'files') {
                  const flag = flagsOf(item);
                  if (hasFlag(flag)) flags.put(flag);
                  else flags.delete(item.id);
                }
              };
            }
          }
        };
      });
      changed('projects');
      return saved;
    },
    async deleteProject(projectId) {
      for (const s of STORES) {
        if (s === 'projects' || s === 'tomb') continue;
        const items = await this.byProject(s, projectId);
        for (const it of items) await this.del(s, it.id);
      }
      await this.delRaw('mcworkspaces', projectId);
      await this.del('projects', projectId);
    },
  };
})();

// Cache des URLs d'images (Blob -> objectURL)
const BlobURL = (() => {
  const cache = new Map(), holders = new Set();
  return {
    get(id, blob) {
      if (!blob) {
        // fichier libéré du téléphone (seulement dans Drive) : image d'attente, puis on le reprend et on remplace partout
        if (!id) return '';
        if (cache.has(id)) return cache.get(id);
        const ph = URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><rect width="120" height="90" fill="#e5e7eb"/><text x="60" y="52" font-size="26" text-anchor="middle" fill="#94a3b8">☁</text></svg>`], { type: 'image/svg+xml' }));
        cache.set(id, ph); holders.add(ph);
        Promise.resolve().then(() => DB.get('files', id)).then(f => {
          if (cache.get(id) !== ph) return; if (!f || !f.blob) { cache.delete(id); return; }
          const u = URL.createObjectURL(f.blob); cache.set(id, u);
          document.querySelectorAll('img').forEach(im => { if (im.src === ph) im.src = u; });
        }).catch(() => { if (cache.get(id) === ph) cache.delete(id); });
        return ph;
      }
      if (!cache.has(id) || holders.has(cache.get(id))) { const old = cache.get(id); cache.set(id, URL.createObjectURL(blob)); if (old) document.querySelectorAll('img').forEach(im => { if (im.src === old) im.src = cache.get(id); }); }
      return cache.get(id);
    },
    drop(id) { if (cache.has(id)) { URL.revokeObjectURL(cache.get(id)); cache.delete(id); } },
  };
})();
