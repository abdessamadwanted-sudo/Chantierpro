// Synchronisation Google Drive (téléphone ⇄ PC ⇄ autres appareils)
// Tout est envoyé dans « Mon Drive / SiteTeam / <Projet> / … ». Les données restent dans SON Drive.
// Google OAuth direct. Les anciens réglages Apps Script restent stockés, mais ne sont plus utilisés.
const Sync = (() => {
  const DATA = ['projects', 'folders', 'plans', 'tasks', 'links', 'files', 'forms', 'reports', 'receptions', 'items', 'dsmodeles', 'dsdossiers'];   // + suivis personnalisés (Document Studio)
  const LS = {
    get(k, d = null) { try { const v = localStorage.getItem('sync.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('sync.' + k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem('sync.' + k); } catch (e) {} },
  };
  const st = { state: 'off', msg: '', last: LS.get('last', 0) };
  let fails0 = [];
  let activeRun = null, spaceChange = false, again = false, timer = null, autoT = null, handoff = false;
  const inflight = new Set();
  // Quota Firestore : pause persistante sur cet appareil, commune aux espaces
  // (le quota appartient au projet Firebase, pas à un dossier utilisateur).
  const QUOTA_KEY = 'st.firestoreBackoff';
  const firestoreQuota = e => !!e && (String(e.code || '').split('/').pop() === 'resource-exhausted' || /quota exceeded|resource exhausted/i.test(String(e.message || e)));
  function quotaState() {
    try { return JSON.parse(localStorage.getItem(QUOTA_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function quotaFail(now = Date.now(), jitter = false) {
    const prev = quotaState(), count = Math.min(3, (Number(prev.count) || 0) + 1);
    const jit = jitter ? 0.85 + 0.3 * Math.random() : 1;   // jitter ±15 % (appel réel) : les appareils d'une même équipe ne reprennent pas tous à la même minute
    const q = { count, until: now + Math.round(15 * 60000 * 2 ** (count - 1) * jit), lastTry: now };
    try { localStorage.setItem(QUOTA_KEY, JSON.stringify(q)); } catch (e) {}
    return q;
  }
  function quotaBlocked(force = false, now = Date.now()) {
    const q = quotaState();
    if (!(q.until > now)) return false;
    // Un essai volontaire reste possible, au plus une fois par minute.
    if (force && now - (q.lastTry || 0) >= 60000) {
      try { localStorage.setItem(QUOTA_KEY, JSON.stringify({...q, lastTry:now})); } catch (e) {}
      return false;
    }
    return true;
  }
  function quotaClear() { try { localStorage.removeItem(QUOTA_KEY); } catch (e) {} }
  const quotaMessage = 'Quota Firestore dépassé — reprise automatique différée ; données locales conservées';
  try { if (window.FsMeter) FsMeter.install(); } catch (e) { /* mesure facultative */ }

  // L’ancien accès collectif n’est plus utilisé, même avec une clé encore en cache.
  const cfg = () => {
    const saved = LS.get('cfg');
    return saved?.mode === 'g' ? saved : null;
  };
  const direct = () => !!cfg();
  const hasDrive = direct;
  const teamOn = () => typeof Team !== 'undefined' && Team.ready();
  const enabled = () => hasDrive() || teamOn();
  // fichiers partagés SiteTeam (Cloud Storage), activés par le Super Admin
  const cloudOn = () => teamOn() && typeof Team.cloudOn === 'function' && Team.cloudOn();
  const inCloud = (f) => !!(f && f.sref && cloudOn() && Team.canCloud(f, 1));

  // ---------- état (pastille) ----------
  function setStatus(state, msg = '') {
    st.state = state; st.msg = msg;
    let el = document.getElementById('syncPill');
    if (!el) { el = document.createElement('div'); el.id = 'syncPill'; document.body.appendChild(el); el.onclick = () => openSyncSettings(); }
    el.className = 'sync-pill ' + state;
    el.innerHTML = state === 'sync' ? `<span class="spin"></span>${esc(msg || 'Synchronisation…')}` : state === 'error' ? `⚠ ${esc(msg || 'Synchro impossible')}` : '';
    el.style.display = (state === 'sync' || state === 'error') ? 'flex' : 'none';
    document.querySelectorAll('[data-syncstate]').forEach(n => n.innerHTML = statusLine());
    document.querySelectorAll('.h2-cloud').forEach(n => { n.classList.remove('st-ok', 'st-sync', 'st-error'); n.classList.add('st-' + (state || 'ok')); });
  }
  function statusLine() {
    if (!enabled()) return '<span style="color:var(--muted)">Non connecté</span>';
    if (st.state === 'sync') return `<span style="color:#60a5fa">⟳ ${esc(st.msg || 'Synchronisation…')}</span>`;
    if (st.state === 'error') return `<span style="color:#ef4444">⚠ ${esc(st.msg)}</span>`;
    return `<span style="color:#22c55e">✓ Synchronisé</span>${st.last ? ` <span style="color:var(--muted)">· ${new Date(st.last).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>` : ''}`;
  }

  async function call(action, body = {}) {
    if (!direct()) throw new Error('Connectez votre compte Google. La synchronisation Apps Script est désactivée.');
    return GDrive.call(action, body);
  }

  // ---------- rangement dans Drive ----------
  const clean = (s, d = 'Sans nom') => (String(s || '').replace(/[\\/:*?"<>|#\n\r\t]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 90)) || d;
  const extOf = (f) => { const t = f.mime || (f.blob && f.blob.type) || ''; if (t === 'image/png') return '.png'; if (/^image\/(jpe?g|webp|heic)/.test(t)) return '.jpg'; if (t === 'application/pdf') return '.pdf'; const m = String(f.name || '').match(/\.(\w{2,5})$/); return m ? '.' + m[1].toLowerCase() : ''; };
  // Rangement Drive « pro » : un dossier par projet, sous-dossiers numérotés, un dossier par jour et par ouvrage.
  // Changer un chemin DÉPLACE le fichier dans Drive (jamais de doublon).
  const D = { plans: '01 - Plans', rec: '02 - Réception ferraillage', bet: '03 - Bétonnage', res: '04 - Réserves', rap: '05 - Rapports journaliers', form: '06 - Formulaires', cons: '07 - Constats', cl: '08 - Clauses techniques', doc: '09 - Documents', ph: '10 - Photos' };
  // v1.0.41 : organisation des dossiers Drive — noms personnalisés par projet (p.driveNames : { nom par défaut → nouveau nom }), synchronisés avec le projet.
  // Renommer DÉPLACE les fichiers existants (même mécanisme que tout changement de chemin) : aucun doublon.
  const rnSegs = (proj, segs) => { const o = (proj && proj.driveNames) || {}; return segs.map((x, i) => (i === 1 && o[x]) ? clean(o[x]) : x); };
  const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const moisDe = (iso) => { const m = String(iso || '').match(/^(\d{4})-(\d{2})/); return m ? `${m[1]}-${m[2]} ${MOIS[+m[2] - 1]}` : 'Sans date'; };
  async function buildPaths() {
    const [projects, folders, plans, links, recs, tasks, forms, reports] = await Promise.all(['projects', 'folders', 'plans', 'links', 'receptions', 'tasks', 'forms', 'reports'].map(s => DB.all(s)));
    const P = Object.fromEntries(projects.map(p => [p.id, clean(p.name, 'Projet')]));
    const F = Object.fromEntries(folders.map(f => [f.id, clean(folderPath(f, folders, ' - '))]));
    const PL = Object.fromEntries(plans.map(p => [p.id, p]));
    const PR = Object.fromEntries(projects.map(p => [p.id, p]));
    const map = {};
    const put = (id, segs, name) => { if (id && !map[id]) map[id] = { segs: segs.map(s => clean(s)), name }; };
    const pj = (pid) => P[pid] || 'Projet';
    // v1.0.47 : rangement « intelligent » (projets réorganisés ou nouveaux) : Plans / Zone / Niveau / NN Lot / Niveau_Lot_Ind-X_date
    // (l'indice en vigueur seul, les anciens dans « _Anciens indices ») — chaque lot numéroté dans l'ordre des travaux
    const FS = Object.fromEntries(folders.map(f => { const par = f.parentId && folders.find(x => x.id === f.parentId); return [f.id, par ? [par.name, f.name] : [f.name]]; }));
    // v1.0.191 : arborescence des plans = vrais dossiers (niveau › sous-dossier › …), pas un seul dossier « niveau - sous-dossier »
    const FC = (fid) => { const out = []; let cur = folders.find(x => x.id === fid), guard = 0; while (cur && guard++ < 10) { out.unshift(cur.name); cur = cur.parentId && folders.find(x => x.id === cur.parentId); } return out.length ? out.map(x => clean(x)) : ['Sans dossier']; };
    const v2 = (pid) => !!(PR[pid] && PR[pid].driveV2);
    for (const pl of plans) {
      // plan actuel dans le dossier du niveau ; anciens indices rangés à part (jamais écrasés)
      const old = !!pl.supersededBy, ind = pl.indice ? ` (ind ${pl.indice})` : '';
      if (v2(pl.projectId)) {
        const pr = PR[pl.projectId], lots = pr.planLots || [], li = lots.findIndex(l => l.id === pl.lotId), L = lots[li];
        const fsg = (FS[pl.folderId] && FC(pl.folderId)) || ['Sans niveau'], niv = (typeof nivOfFolder === 'function' && nivOfFolder(fsg[fsg.length - 1])) || fsg[fsg.length - 1];
        const dir = [pj(pl.projectId), D.plans, ...fsg, ...(L ? [`${String(li + 1).padStart(2, '0')} ${L.name}`] : []), ...(old ? ['_Anciens indices'] : [])];
        const dt = pl.indiceDate || new Date(pl.createdAt || Date.now()).toISOString().slice(0, 10);
        const nm = clean(L ? `${niv}_${L.name}_Ind-${pl.indice || 'A'}_${dt}` : `${pl.name.replace(/ - p\d+$/, '')}_Ind-${pl.indice || 'A'}_${dt}`);
        put(pl.pdfFileId, dir, nm); put(pl.dxfFileId, dir, nm); put(pl.dwgFileId, dir, nm); put(pl.fileId, [...dir, 'Aperçus'], nm);
        continue;
      }
      const base = old ? [pj(pl.projectId), D.plans, ...FC(pl.folderId), 'Anciens indices'] : [pj(pl.projectId), D.plans, ...FC(pl.folderId)];
      put(pl.pdfFileId, base, clean(pl.name.replace(/ - p\d+$/, '') + ind));
      put(pl.dxfFileId, base, clean(pl.name + ind));
      put(pl.dwgFileId, base, clean(pl.name + ind));
      put(pl.fileId, [...base, 'Aperçus'], clean(pl.name + ind));
    }
    for (const l of links) {
      const pl = PL[l.planId]; if (!pl) continue;
      const base = [pj(l.projectId), D.plans, ...FC(pl.folderId), `${pl.name} - éléments`];
      const el = [...base, l.name || 'Élément'];
      put(l.fileId, base, clean(l.name));
      for (const it of l.items || []) if (it.fileId) put(it.fileId, [...el, it.cat || 'Documents'], clean(it.name || it.cat));
      for (const z of l.zones || []) for (const pt of z.parts || []) for (const dd of pt.docs || []) if (dd.fileId) put(dd.fileId, [...base, 'Plans par ouvrage', z.name, pt.name], clean(dd.name));
      for (const [k, docs] of Object.entries(l.recDocs || {})) for (const dd of docs) if (dd.fileId) put(dd.fileId, [...base, 'Plans par ouvrage', (l.recNames || {})[k] || 'Ouvrage'], clean(dd.name));
      (l.photos || []).forEach((id, i) => put(id, [...base, 'Photos et notes', l.name || 'Pin'], `${clean(l.name || 'Photo')} - ${i + 1}`));
      if (l.kind === 'local' && l.lots) { const pr = PR[l.projectId] || {};
        // v1.0.47 : Avancement / Zone / Niveau / Lot / Local (projets réorganisés)
        const nv = v2(l.projectId) ? (pr.avNiveaux || []).find(n => n.id === l.nivId) : null, zn = nv ? ((l.zone && (pr.avZones || []).includes(l.zone)) ? l.zone : nv.zone || (pr.avZones || [])[0] || '') : '';
        for (const [lid, rr] of Object.entries(l.lots)) { const lot = (pr.lots || []).find(x => x.id === lid); (rr.photos || []).forEach((id, i) => put(id, nv ? [pj(l.projectId), '11 - Avancement', ...(zn ? [zn] : []), nv.name, lot ? lot.name : 'Lot', l.name || 'Local'] : [pj(l.projectId), '11 - Avancement', ...FC(pl.folderId), lot ? lot.name : 'Lot', l.name || 'Local'], `${clean(l.name || 'Local')} - ${i + 1}`)); }
        if (nv) { for (const [eid, x] of Object.entries(l.etapes || {})) { const et = (pr.avEtapes || []).find(e => e.id === eid); (x.photos || []).forEach((id, i) => put(id, [pj(l.projectId), '11 - Avancement', ...(zn ? [zn] : []), nv.name, 'Étapes', l.name || 'Local'], `${clean(l.name || 'Local')} - ${et ? clean(et.name) : 'Étape'} ${i + 1}`)); }
          for (const e of l.journal || []) (e.photos || []).forEach((id, i) => { const lot = (pr.lots || []).find(x => x.id === e.lot); put(id, [pj(l.projectId), '11 - Avancement', ...(zn ? [zn] : []), nv.name, lot ? lot.name : 'Lot', l.name || 'Local'], `${clean(l.name || 'Local')} - ${e.d} - ${i + 1}`); }); } }
      for (const n of l.notes || []) { const d = new Date(n.at).toISOString().slice(0, 10); (n.photos || []).forEach((id, i) => put(id, [...base, 'Photos et notes', l.name || 'Pin', 'Notes'], `Note ${d} - ${i + 1}`)); if (n.audio) put(n.audio, [...base, 'Photos et notes', l.name || 'Pin', 'Notes'], `Note vocale ${d}`); }
    }
    for (const d of recs) {
      const bet = d.type === 'Bétonnage';
      const base = [pj(d.projectId), bet ? D.bet : D.rec, moisDe(d.date), d.date || 'Sans date'];
      (d.pvIds || []).forEach((id, i) => put(id, [...base, 'PV', 'Pages photographiées'], `PV ${d.date} - page ${i + 1}`));
      if (d.pvPdfId) put(d.pvPdfId, [...base, 'PV'], `PV du ${d.date}`);   // un seul PDF par jour, remplacé quand on ajoute un PV
      for (const r of d.rows || []) {
        // <jour> / Ouvrages / <Zone · Niveau · Élément> / Photos | Anomalies | Réparations
        const nm = clean(`${r.zone ? 'Zone ' + r.zone + ' · ' : ''}${r.niv ? r.niv + ' · ' : ''}${r.element || 'Ouvrage'}`);
        const dir = [...base, 'Photos', nm];
        (r.photoIds || []).forEach((id, i) => put(id, dir, `${nm} - Photo ${i + 1}`));
        // v1.0.189 : anomalies et réparations = dossiers de catégorie au même niveau que « Photos » (rangés par ouvrage)
        (r.anomIds || []).forEach((id, i) => put(id, [...base, bet ? 'Défauts' : 'Anomalies', nm], `${nm} - ${bet ? 'Défaut' : 'Anomalie'} ${i + 1}`));
        (r.retourIds || []).forEach((id, i) => put(id, [...base, 'Réparations', nm], `${nm} - Réparation ${i + 1}`));
        if (r.croquisId) put(r.croquisId, dir, `${nm} - Croquis`);
        if (r.pvGenId) put(r.pvGenId, [...base, 'PV', 'Fiches remplies (à signer)'], `Fiche - ${nm}`);
        for (const [tid, fid] of Object.entries(r.fiches || {})) { const t = ((PR[d.projectId] || {}).ficheTpls || []).find(x => x.id === tid); put(fid, [...base, 'PV', 'Fiches remplies (à signer)'], `${t ? t.name : 'Fiche'} - ${nm}`); }
        if (r.bon && r.bon.fileId) put(r.bon.fileId, [...base, 'Bons de bétonnage'], `Bon - ${nm}`);
      }
    }
    for (const pr of projects) { for (const b of pr.bons || []) if (b.fileId) put(b.fileId, [pj(pr.id), D.bet, 'Bons libres', b.date || ''], clean(`Bon - ${b.ouvrage || ''} ${b.partie || ''}`)); const bc = pr.bon || {}; for (const L of Object.values(bc.people || {})) for (const q of L) if (q.sigId) put(q.sigId, [pj(pr.id), D.bet, 'Signatures'], clean(`Signature ${q.name}`)); }
    for (const pr of projects) if (pr.pvTpl) put(pr.pvTpl, [pj(pr.id), D.doc, 'Modèles'], 'Modèle fiche de contrôle');
    for (const pr of projects) for (const t of pr.ficheTpls || []) put(t.fileId, [pj(pr.id), D.doc, 'Modèles'], `Modèle ${t.name}`);
    for (const pr of projects) for (const c of pr.clauses || []) put(c.fileId, [pj(pr.id), D.cl, c.type || 'Autre'], clean(c.name));
    for (const pr of projects) for (const c of pr.constats || []) (c.items || []).forEach((it, k) => (it.photoIds || []).forEach((id, i) => put(id, [pj(pr.id), D.cons, `${c.date || ''} ${c.title || 'Constat'}`], `${k + 1}-${i + 1} ${it.probleme || 'photo'}`.slice(0, 80))));
    for (const t of tasks) (t.photoIds || []).forEach((id, i) => put(id, [pj(t.projectId), D.res, `#${t.num || ''} ${t.title || ''}`], `#${t.num || ''} - ${i + 1}`));
    for (const f of forms) (f.photoIds || []).forEach((id, i) => put(id, [pj(f.projectId), D.form, `${(f.date || '').slice(0, 10)} ${f.title || ''}`], `photo ${i + 1}`));
    for (const r of reports) (r.photoIds || []).forEach((id, i) => put(id, [pj(r.projectId), D.rap, moisDe(r.date), r.date || ''], `photo ${i + 1}`));
    return { map, P, PR: Object.fromEntries(projects.map(p => [p.id, p])) };
  }
  function pathFor(f, paths) { const r = pathFor0(f, paths); return paths.PR ? { ...r, segs: rnSegs(paths.PR[f.projectId], r.segs) } : r; }
  function pathFor0(f, paths) {
    if (f.projectId === '__career') return { segs: ['Mon dossier de candidature'], name: clean(`${f.cat || 'Document'} - ${String(f.name || f.id).replace(/\.\w{2,5}$/, '')}`) + extOf(f) };
    const m = paths.map[f.id];
    const ext = extOf(f);
    if (f.role === 'doc' && Array.isArray(f.qPath) && f.qPath.length && !paths.map[f.id]) return { segs: [paths.P[f.projectId] || 'Projet', ...f.qPath.map(z => clean(z))], name: clean((f.name || f.id).replace(/\.\w{2,5}$/, '')) + ext };   // pièces du service Qualité : Qualité/<partie>/<rubrique>/<zone>
    if (!m && f.grp && typeof pbPath === 'function') return { segs: pbPath(f, D, paths.P, moisDe, clean), name: clean((f.name || f.id).replace(/\.\w{2,5}$/, '')) + ext };   // v1.0.41 : photos en masse
    if (m) return { segs: m.segs, name: m.name + ext };
    const day = new Date(f.createdAt || Date.now()).toISOString().slice(0, 10);
    const base = (f.name || f.id).replace(/\.\w{2,5}$/, '');
    return { segs: [paths.P[f.projectId] || 'Projet', f.role === 'doc' ? D.doc : D.ph, moisDe(day)], name: clean(base) + ext };
  }
  const b64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  const fromB64 = (s, type) => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type }); };

  // exécute fn sur la liste avec N envois en parallèle (plus rapide qu'un par un)
  async function pool(list, n, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const k = i++; await fn(list[k], k); } })); }

  // ---------- espace sur le téléphone ----------
  // keep : 'all' = tout garder · 'plans' = plans + photos des 7 derniers jours · 'min' = seulement les plans · 'cloud' = rien (tout dans Drive)
  const keepMode = () => LS.get('keep', 'plans');
  const isPlan = (f) => f.role === 'plan' || f.role === 'plansrc';
  function wantLocal(f, mode = keepMode()) {
    if (f.role === 'sig') return true;
    if (f.freed) return !!(f.lastUsed && Date.now() - f.lastUsed < 2 * 864e5);   // libérée volontairement : reste dans Drive
    if (mode === 'all') return true;
    if (f.role === 'croquis') return true;                                   // petits
    if (f.lastUsed && Date.now() - f.lastUsed < 2 * 864e5) return true;      // ouvert récemment
    if (isPlan(f)) return mode !== 'cloud';
    if (mode === 'plans') return Date.now() - (f.createdAt || 0) < 7 * 864e5;
    return false;
  }
  async function freeSpace() {
    if (!hasDrive() && !cloudOn()) return 0;
    let freed = 0;
    for (const {record,hasLocal,localBytes} of await DB.fileSyncRecords()) {
      if (!hasLocal || wantLocal(record) || !((hasDrive() && record.driveId && record.drivePath) || (inCloud(record) && record.ssize === localBytes))) continue;
      const bytes = await DB.evictFileBlob(record.id, f => !wantLocal(f) &&
        ((hasDrive() && f.driveId && f.drivePath) || (inCloud(f) && f.ssize === f.blob.size)));
      if (bytes !== null) {
        BlobURL.drop(record.id);
        freed += bytes;
      }
    }
    return freed;
  }
  const pending = new Map();
  async function fetchBlob(f) {
    if (!f || f.blob || !((f.driveId && hasDrive()) || inCloud(f))) return f;
    if (!pending.has(f.id)) pending.set(f.id, (async () => {
      try {
        let blob;
        if (inCloud(f)) blob = await Team.cloudDownload(f);
        else { const d = await call('download', { id: f.driveId }); blob = d.blob || fromB64(d.b64, f.mime || d.mime); }
        await DB.hydrateFile(f, blob, true);
      } catch (e) { console.warn('fetch', e); }
      finally { pending.delete(f.id); }
    })());
    await pending.get(f.id);
    // Tous les appelants reçoivent l'état courant, jamais le snapshot du téléchargement.
    return _get('files', f.id);
  }
  // DB.get / DB.byProject sur « files » : reprendre les fichiers distants à la demande.
  const _get = DB.get.bind(DB), _byP = DB.byProject.bind(DB);
  DB.get = async (store, id) => {
    const r = await _get(store, id);
    return store === 'files' && r && !r.blob && (r.driveId || r.sref) ? fetchBlob(r) : r;
  };
  DB.byProject = async (store, pid) => {
    const l = await _byP(store, pid);
    if (store !== 'files') return l;
    const refreshed = new Map();
    await pool(l.filter(f => !f.blob && (f.driveId || f.sref) && !f.freed).slice(0, 40), 4, async f => {
      refreshed.set(f.id, await fetchBlob(f));
    });
    return l.map(f => refreshed.has(f.id) ? refreshed.get(f.id) : f).filter(f => f && f.projectId === pid);
  };
  DB.peek = (store, id) => _get(store, id);   // lecture sans téléchargement depuis Drive
  async function usage() { let local = 0, n = 0, cloud = 0; for (const f of await DB.fileMetadata()) { if (f.hasLocal) { local += f.localBytes; n++; } else if (f.hasDrive || f.hasCloud) cloud++; } return { local, n, cloud }; }

  // v1.0.62 : étapes de la synchro notées dans le rapport de diagnostic (pour savoir ce qui tournait si Android ferme l'application)
  const T0 = Date.now();
  const tr = (s) => { try { typeof bootTrail === 'function' && bootTrail('synchro : ' + s + (performance.memory ? ` [JS ${Math.round(performance.memory.usedJSHeapSize / 1048576)} Mo]` : '')); } catch (e) {} };
  const mb = (f) => f && f.blob ? (f.blob.size / 1048576).toFixed(1) + ' Mo' : '';
  // ---------- synchronisation ----------
  let bootHeld = false;
  // Tous les appelants attendent le même passage, y compris s'il est déjà actif.
  function run(options = {}) {
    if (spaceChange) return activeRun || Promise.resolve();
    if (activeRun) { again = true; return activeRun; }
    activeRun = Promise.resolve().then(() => runOnce(options)).finally(() => { activeRun = null; });
    return activeRun;
  }
  // Réserver la synchro avant le premier await du changement d'espace. Le passage
  // déjà actif (ou le dernier passage demandé ici) peut finir, aucun autre ne démarre.
  function pauseForSpaceChange() {
    if (spaceChange) throw new Error('Changement d\'espace déjà en cours');
    const done = activeRun || run({ quiet: true });
    spaceChange = true; again = false; clearTimeout(timer);
    let released = false;
    return { done, release() {
      if (released) return;
      released = true; spaceChange = false; schedule();
    } };
  }
  async function runOnce({ quiet = false, force = false } = {}) {
    if (!enabled()) return;
    if ((window.__safe || window.__planOpen) && !force) return;   // v1.0.128 : pas de synchro pendant un plan ouvert   // v1.0.48 : mode secours — pas de synchro automatique (« Synchroniser » à la main reste possible)
    // v1.0.116 : pas de synchro automatique pendant les 100 premières secondes (la mémoire est encore chargée par l'accueil)
    if (!force && performance.now() < 100000) { if (!bootHeld) { bootHeld = true; setTimeout(() => { bootHeld = false; run({ quiet: true }); }, 100000 - performance.now()); } return; }
    if (teamOn() && quotaBlocked(force)) { setStatus('error', quotaMessage); return; }
    if (navigator.onLine === false) { setStatus('error', 'Hors connexion'); return; }
    again = false;
    let pulledCount = 0; const fails = []; fails0 = fails;
    try {
      setStatus('sync', 'Synchronisation…'); const early = Date.now() - T0 < 300000; if (early) tr('début');
      // 1) envoyer les fichiers (photos, plans, PDF…) dans des dossiers rangés
      // v1.0.43 : résultats de l'envoi en arrière-plan (WorkManager) — les photos confiées au téléphone ne sont pas renvoyées ici
      if (typeof BgUp !== 'undefined' && BgUp.available()) { try { await BgUp.settle(); } catch (e) { console.warn('bgup settle', e); } }
      // v1.0.47 : projets sans aucun fichier dans Drive → rangement intelligent directement (les autres : « Réorganiser Drive » avec aperçu)
      if (!window.__v2chk) try { window.__v2chk = 1; const F0 = await DB.fileMetadata(), inD = new Set(F0.filter(f => f.hasDrive).map(f => f.projectId)); for (const pr of await DB.all('projects')) if (pr.driveV2 == null && !inD.has(pr.id)) { pr.driveV2 = true; await DB.put('projects', pr); } } catch (e) { console.warn('v2', e); }
      const paths = await buildPaths();
      const files = await DB.all('files');
      // v1.0.189 : une photo « copie » (même taille et même date de prise) déjà rangée dans un tableau de réception / bétonnage
      // n'est plus envoyée dans « 10 - Photos » (et sa copie déjà envoyée est mise à la corbeille)
      const sigOf = (f) => { const sz = f.ssize || (f.blob && f.blob.size) || 0; return sz && f.createdAt ? sz + '|' + f.createdAt : ''; };
      const inTable = new Set(files.filter(f => paths.map[f.id] && f.role === 'photo').map(sigOf).filter(Boolean));
      const isDup = (f) => f.role === 'photo' && !paths.map[f.id] && !f.grp && !!sigOf(f) && inTable.has(sigOf(f));
      for (const f of files.filter(x => isDup(x) && x.driveId)) { try { await call('push', { records: [{ _store: 'gen', id: 'dup:' + f.id + ':' + Date.now(), driveId: f.driveId, _deleted: true, updatedAt: Date.now() }] }); } catch (e) {} }
      // Les reprises écrites par ce client sont liées à la révision et au projet observés.
      const transferLog = key => {
        try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { return {}; }
      };
      const recover = (log, f) => {
        const saved = log[f.id];
        if (!saved || (saved.source && (saved.source.db !== DB.name() || saved.source.projectId !== f.projectId || saved.source.updatedAt !== f.updatedAt))) return null;
        return saved;
      };
      const remember = (key, f, result) => {
        try {
          const log = transferLog(key);
          log[f.id] = { ...result, source: { db: DB.name(), projectId: f.projectId, updatedAt: f.updatedAt } };
          localStorage.setItem(key, JSON.stringify(log));
        } catch (e) {}
      };
      const sent = transferLog('sync.sent');
      const driveFile = file => {
        const saved = recover(sent, file);
        return saved && !file.driveId ? { ...file, driveId: saved.d, drivePath: saved.p } : file;
      };
      const needsDrive = f => {
        if (f.bgq || f.prep || isDup(f)) return false;
        const key = JSON.stringify(pathFor(f, paths));
        return f.blob ? (!f.driveId || f.drivePath !== key) : (f.driveId && f.drivePath && f.drivePath !== key);
      };
      const canResumeDrive = f => !f.driveId && !f.bgq && !f.prep && !isDup(f) && !!recover(sent, f)?.source;
      const todo = !hasDrive() ? [] : files.filter(file => needsDrive(driveFile(file)) || canResumeDrive(file)).map(file => file.id);
      files.length = 0;
      let i = 0; if (todo.length) tr(`envoi de ${todo.length} fichier(s)`);
      // v1.0.83 : un fichier à la fois (moins de pointes de mémoire) ; le blob est relâché après envoi
      await pool(todo, 1, async id => {
        const snapshot = await _get('files', id);
        if (!snapshot) return;
        const f = driveFile(snapshot);
        if (!needsDrive(f) && !canResumeDrive(snapshot)) return;
        const pth = pathFor(f, paths), key = JSON.stringify(pth);
        let res = null;
        if (handoff && !f.driveId && f.role === 'photo') return;   // application passée en arrière-plan : le téléphone s'en charge
        inflight.add(f.id);
        // v1.0.60 : un envoi bloqué ne fige plus toute la file (avant : « 3/59 vers Drive » ne bougeait plus)
        const lim = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('délai dépassé, nouvel essai à la prochaine synchro')), ms))]);
        const ms = 150000 + Math.round(((f.blob && f.blob.size) || 0) / 20);
        try {
          if (canResumeDrive(snapshot) && f.drivePath === key) res = { id: f.driveId };
          if (!res && f.driveId) { try { res = await lim(call('upload', { driveId: f.driveId, path: pth.segs, name: pth.name }), ms); } catch (e) { res = null; } }
          if (!res && !f.blob) return;
          if (!res && f.blob && f.blob.size > 4194304) tr(`envoi ${f.name || f.role || 'fichier'} (${mb(f)})`);
          if (!res) res = await lim(call('upload', { path: pth.segs, name: pth.name, mime: f.mime || f.blob.type, blob: f.blob }), ms);
          remember('sync.sent', snapshot, { d: res.id, p: key });
          const saved = await DB.recordFileUpload(snapshot, { driveId: res.id, drivePath: key });
          if (!saved) { fails.push(`${pth.name} : fichier modifié pendant l’envoi`); return; }
          if (f.blob && f.blob.size > 1048576) await new Promise(r => setTimeout(r, 300));
        } catch (e) { fails.push(`${pth.name} : ${e.message || e}`); }
        finally { inflight.delete(f.id); i++; setStatus('sync', `Envoi vers Drive ${i}/${todo.length}`); }
      });
      // 1b) fichiers partagés SiteTeam (Cloud Storage) : envoi des fichiers nouveaux ou remplacés, selon les droits sur le projet
      if (cloudOn()) {
        // Conserver la reprise des envois mémorisés par les versions précédentes.
        const cs = transferLog('sync.cloud');
        // v1.0.176 : pause des uploads après deux échecs de suite, sauf reprise manuelle.
        const pauseTil = LS.get('cloudPause', 0) || 0, paused = !force && Date.now() < pauseTil;
        const needsCloud = (f, bytes) => {
          const sent = recover(cs, f);
          return f.projectId && (!f.sref || f.ssize !== bytes) && !(sent && !sent.source && sent.z === bytes) &&
            !f.cloudSkip && Team.canCloud(f, 2);
        };
        const up = paused ? [] : (await DB.fileSyncRecords())
          .filter(({ record, hasLocal, localBytes }) => hasLocal && needsCloud(record, localBytes));
        let cfail = 0, stopped = false;
        let k = 0;
        // un fichier à la fois : moins de pointes de réseau et de mémoire (les PDF de plans sont lourds)
        await pool(up, 1, async ({ record }) => {
          if (stopped) return;
          const f = await _get('files', record.id);
          if (!f?.blob || !needsCloud(f, f.blob.size)) return;
          try {
            const prior = recover(cs, f);
            const r = prior?.source && prior.z === f.blob.size ? { sref: prior.s, ssize: prior.z } : await Team.cloudUpload(f);
            cfail = 0;
            remember('sync.cloud', f, { s: r.sref, z: r.ssize });
            const saved = await DB.recordFileUpload(f, r);
            if (!saved) { fails.push(`${f.name || 'fichier'} : fichier modifié pendant l’envoi`); return; }
          }
          catch (e) { cfail++; if (cfail >= 2 && !stopped) { stopped = true; LS.set('cloudPause', Date.now() + 6 * 3600 * 1000); fails.push('Cloud Storage ne répond pas : envoi des fichiers partagés suspendu 6 h (relancez avec « Envoyer » dans Stockage)'); } else if (!stopped) fails.push(`${f.name || 'fichier'} : ${e.message || e.code || e}`); if (/trop lourd/.test(String(e.message))) { await DB.recordFileUpload(f, { cloudSkip: true }); } }
          finally { k++; setStatus('sync', `Envoi des fichiers ${k}/${up.length}`); }
        });
      }
      // 2) envoyer les données modifiées (tableaux, pins, tâches…)
      try { if (typeof SuivisPerso !== 'undefined') await SuivisPerso.rattraper(); } catch (e) { console.warn('suivis', e); }
      const since = LS.get('pushAt', 0), start = Date.now();
      const out = [];
      for (const s of DATA) {
        if (s === 'files') {
          for (const { record } of await DB.fileSyncRecords(since)) {
            const { bgq, bgAt, bgJob, bgRev, ...sharedFile } = record;
            out.push({ ...sharedFile, _store: s });
          }
        } else for (const r of await DB.all(s)) if ((r.updatedAt || 0) > since) { const { blob, ...rest } = r; out.push({ ...rest, _store: s }); }
      }
      for (const t of await DB.all('tomb')) if (t.at > since) out.push({ _store: t.store, id: t.rid, projectId: t.projectId, kind: t.kind, driveId: t.driveId, sref: t.sref || null, _deleted: true, updatedAt: t.at });
      if (teamOn()) {
        setStatus('sync', `Envoi des données (${out.length})`);
        await Team.push(out);
        // suppression des fichiers correspondants dans le Drive de l'entreprise
        const del = out.filter(r => r._deleted && r.driveId);
        if (del.length && hasDrive()) { try { await call('push', { records: del }); } catch (e) { console.warn('drive del', e); } }
        if (cloudOn()) for (const r of out.filter(r => r._deleted && r.sref)) await Team.cloudRemove(r.sref);
      } else for (let k = 0; k < out.length; k += 150) { setStatus('sync', `Envoi des données ${Math.min(k + 150, out.length)}/${out.length}`); await call('push', { records: out.slice(k, k + 150) }); }
      LS.set('pushAt', start);
      // 3) recevoir les changements des autres appareils
      setStatus('sync', 'Réception…');
      const pull = teamOn() ? await Team.pull() : await call('pull', { since: LS.get('pullAt', 0) });
      let pullFails = 0;
      for (const r of pull.records || []) {
        const store = r._store; if (!DATA.includes(store)) continue;
        const { _store, _srv, _deleted, _raw, ...rec } = r;
        try {
          if (store === 'files') { delete rec.bgq; delete rec.bgAt; delete rec.bgJob; delete rec.bgRev; }
          // collaboration : un enregistrement modifié ici et pas encore envoyé est fusionné (jamais écrasé) avec la version reçue
          if (!_deleted && _raw && typeof CollabApp !== 'undefined' && await CollabApp.pullGuard(store, rec, _raw)) { pulledCount++; continue; }
          const result = await DB.applyRemoteRecord(store, rec, _deleted);
          if (!_deleted && _raw && typeof CollabApp !== 'undefined') await CollabApp.pulled(store, rec, _raw);
          if (result.dropBlob) BlobURL.drop(rec.id);
          if (result.applied) pulledCount++;
        } catch (e) {
          // un enregistrement non sauvegardé ne bloque pas les autres ; le repère de réception n'avance pas → il sera repris
          pullFails++; console.warn('pull', store, rec.id, e);
          if (e && e.name === 'QuotaExceededError') { fails.push('Mémoire du téléphone pleine : données reçues non enregistrées'); break; }
        }
      }
      if (pullFails) fails.push(`${pullFails} élément(s) reçu(s) non enregistré(s) — nouvel essai à la prochaine synchro`);
      else if (pull.commit) pull.commit(); else LS.set('pullAt', pull.now);
      // Quality Collaboration : lignes de la source commune (zones autorisées) projetées dans les tableaux locaux
      if (teamOn() && Team.qcAfterPull) { try { pulledCount += await Team.qcAfterPull(); } catch (e) { console.warn('qualityRows', e); fails.push('Collaboration Qualité : lignes non reçues (' + ((e && (e.code || e.message)) || 'erreur') + ')'); } }
      // 4) télécharger les fichiers manquants (plans d'abord)
      const missing = (!hasDrive() && !cloudOn()) ? [] : (await DB.fileSyncRecords()).filter(({record:f,hasLocal}) => ((hasDrive() && f.driveId) || inCloud(f)) && !hasLocal && wantLocal(f)).map(({record:f}) => f).sort((a, b) => (b.role === 'plan') - (a.role === 'plan'));
      let j = 0; if (missing.length) tr(`téléchargement de ${missing.length} fichier(s)`);
      // v1.0.62 : 2 téléchargements à la fois (avant 4 : plans A0 lourds en mémoire au démarrage)
      await pool(missing, 2, async (candidate) => {
        try {
          // Relire sans téléchargement implicite : un autre écran a pu modifier ce fichier.
          const f = await _get('files', candidate.id);
          if (!f || f.blob || !wantLocal(f) || !((hasDrive() && f.driveId) || inCloud(f))) return;
          let blob;
          if (inCloud(f)) blob = await Team.cloudDownload(f); else { const d = await Promise.race([call('download', { id: f.driveId }), new Promise((_, rej) => setTimeout(() => rej(new Error('délai dépassé')), 240000))]); blob = d.blob || fromB64(d.b64, f.mime || d.mime); }
          if ((await DB.hydrateFile(f, blob)).applied) pulledCount++;
        }
        catch (e) { console.warn('download', candidate.id, e); }
        finally { j++; setStatus('sync', `Téléchargement ${j}/${missing.length}`); }
      });
      // 4b) libérer l'espace du téléphone (fichiers déjà dans Drive)
      await freeSpace();
      // 5) documents lisibles dans Drive (PDF des tableaux, réserves, rapports)
      // v1.0.62 : jamais dans les 3 premières minutes après l'ouverture (démarrage léger), et 3 PDF au plus par passage
      if (hasDrive() && (force || (Date.now() - T0 > 180000 && Date.now() - LS.get('docsAt', 0) > 600000))) { tr('PDF des tableaux vers Drive'); const more = await syncDocs(force ? 99 : 3); if (!more) LS.set('docsAt', Date.now()); }
      if (teamOn()) quotaClear();
      if (early) tr('terminée');
      st.last = Date.now(); LS.set('last', st.last);
      if (Date.now() - LS.get('chkAt', 0) > 7 * 864e5) weeklyCheck().catch(e => console.warn('check', e));
      LS.set('fails', fails.slice(0, 20));
      const bgp = typeof BgUp !== 'undefined' ? BgUp.last().pending : 0;
      if (fails.length) setStatus('error', `${fails.length} problème(s) de synchro — touchez pour voir`); else if (bgp) setStatus('sync', `Envoi en arrière-plan : ${bgp} photo(s)`); else setStatus('ok');
      if (pulledCount) {
        if (!quiet) toast(`☁ ${pulledCount} mise(s) à jour reçue(s)`);
        // rafraîchir l'écran si aucune fenêtre n'est ouverte ; V9 : pas de réouverture automatique ici (un accès retiré pendant la synchro ne doit jamais être rétabli)
        if (!document.querySelector('.sheet-bg, .fullpage, .viewer')) { try { App.project ? (App.project = await DB.get('projects', App.project.id) || App.project, renderSection()) : renderHome(); } catch (e) {} }
      }
    } catch (e) {
      // v1.0.35 : message clair (au lieu de « Missing or insufficient permissions ») ; le détail reste dans la liste des problèmes
      const raw = String(e.message || e) + (e.ctx ? ' [' + e.ctx + ']' : ''), perm = e.code === 'permission-denied' || /insufficient permissions|permission-denied/i.test(raw);
      // v1.0.? : « Quota exceeded. » brut (Firestore, plan gratuit Spark) prêtait à confusion avec le quota Google Drive — message clair
      const quota = !perm && teamOn() && firestoreQuota(e);
      if (quota) quotaFail(Date.now(), true);
      console.error('sync', e); LS.set('fails', [perm ? 'Accès refusé par le serveur (permission-denied). Deux causes possibles : (1) les règles Firestore / Storage publiées ne sont pas à jour (Réglages › Copier les règles, puis console Firebase › Publier) ; (2) votre accès a été retiré ou a expiré (compte bloqué, espace suspendu ou échu, projet non affecté à votre équipe, droits insuffisants). Détail : ' + raw
        : quota ? 'Quota Firestore (base de données) dépassé — limite quotidienne atteinte, réessayez plus tard ou passez au plan payant (Blaze). Détail : ' + raw : raw]);
      setStatus('error', perm ? 'Accès refusé par le serveur — touchez pour voir' : quota ? quotaMessage : raw.slice(0, 80));
    } finally {
      if (again) schedule(1500);
    }
  }
  // ---------- contrôle hebdomadaire : tout est-il bien dans Drive ? ----------
  const SCRIPT_VER = 4;
  async function weeklyCheck(manual) {
    const files = (await DB.fileSyncRecords()).map(({ record }) => record).filter(f => f.driveId);
    const missing = new Set();
    for (let i = 0; i < files.length; i += 150) {
      const result = await call('check', { ids: files.slice(i, i + 150).map(f => f.driveId) });
      for (const id of result.missing || []) missing.add(id);
    }
    let fixed = 0, lost = 0;
    for (const f of files) {
      if (!missing.has(f.driveId)) continue;
      const status = await DB.recheckMissingDriveFile(f);
      if (status === 'unavailable') lost++;
      if (status !== 'requeued') continue;
      fixed++;
      try {
        const sent = JSON.parse(localStorage.getItem('sync.sent') || '{}');
        if (sent?.[f.id]?.d === f.driveId) {
          delete sent[f.id];
          localStorage.setItem('sync.sent', JSON.stringify(sent));
        }
      } catch (e) {}
    }
    const res = { at: Date.now(), n: files.length, fixed, lost }; LS.set('chk', res); LS.set('chkAt', Date.now());
    if (fixed) schedule(1000);
    if (manual || fixed || lost) toast(fixed || lost ? `☁ Contrôle Drive : ${fixed} fichier(s) renvoyé(s)${lost ? ` · ${lost} introuvable(s)` : ''}` : `☁ Contrôle Drive ✓ : ${files.length} fichiers bien rangés`, { ms: 4000 });
    return res;
  }
  // ---------- PDF automatiques rangés par date ----------
  const hash = (o) => { const s = JSON.stringify(o, (k, v) => (k === 'updatedAt' || k === 'lastOpened' || k === 'driveDocs' || k === 'syncedAt' || k === 'blob') ? undefined : v); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h); };
  async function capturePdf(fn) {
    const cap = [], L = window.loading, A = window.alertBox;
    window.PdfCapture = cap; window.loading = () => ({ set() {}, close() {} }); window.alertBox = async (m) => console.warn('pdf', m);
    try { await fn(); } catch (e) { console.warn('pdf', e); } finally { window.PdfCapture = null; window.loading = L; window.alertBox = A; }
    return cap[0];
  }
  async function syncDocs(max = 99) {
    let made = 0, more = false;
    if (!window.jspdf && window.__late) await window.__late;
    if (!window.jspdf) return;
    const projects = await DB.all('projects');
    for (const p of projects) {
      const docs = p.driveDocs || {}; let dirty = false;
      const pn = clean(p.name, 'Projet');
      const jobs = [];
      for (const d of await DB.byProject('receptions', p.id)) {
        if (!(d.rows || []).some(r => r.element)) continue;
        const bet = d.type === 'Bétonnage', title = bet ? 'Programme de bétonnage' : 'Réception ferraillage';
        const files = []; for (const r of d.rows) files.push(...(r.photoIds || []), ...(r.retourIds || []), r.croquisId || ''); files.push(...(d.pvIds || []));
        jobs.push({ key: 'rec:' + d.id, sig: 'v2|' + hash([d, p.pdfTitle, files.length]), segs: [pn, bet ? D.bet : D.rec, moisDe(d.date), d.date || 'Sans date', 'Programme de réception'], name: `${bet ? 'Programme de bétonnage' : 'Programme de réception'} ${d.date}.pdf`, make: () => receptionPdf(p, d) });
      }
      const tasks = await DB.byProject('tasks', p.id);
      if (tasks.length) jobs.push({ key: 'res', sig: hash(tasks), segs: [pn, 'Réserves'], name: 'Liste des réserves (à jour).pdf', make: () => buildReservesPdf(p, { company: 'all', status: 'all', period: 'all', photos: 'yes' }, () => {}) });
      for (const r of await DB.byProject('reports', p.id)) jobs.push({ key: 'rep:' + r.id, sig: hash(r), segs: [pn, 'Rapports journaliers', (r.date || '').slice(0, 7)], name: `Rapport journalier ${r.date}.pdf`, make: () => dailyPdf(r) });
      for (const f of await DB.byProject('forms', p.id)) jobs.push({ key: 'form:' + f.id, sig: hash(f), segs: f.v2 ? [pn, 'Formulaires', clean(String(f.title || 'PV').replace(' (contre-visite)', '')), clean(f.niv || 'Sans niveau')] : [pn, 'Formulaires'], name: f.v2 ? `${clean(f.ref || 'PV')} ${(f.date || '').slice(0, 10)}${f.location ? ' ' + clean(f.location) : ''}.pdf` : `PV ${(f.date || '').slice(0, 10)} ${clean(f.title)}.pdf`, make: () => formPdf(f) });
      jobs.forEach(j => { j.segs = rnSegs(p, j.segs); j.sig += '|' + pn + (p.driveNames ? '|' + JSON.stringify(p.driveNames) : ''); });
      const todo = jobs.filter(j => !docs[j.key] || docs[j.key].sig !== j.sig);
      let n = 0;
      for (const j of todo) {
        if (made >= max) { more = true; break; }
        n++; made++; setStatus('sync', `PDF dans Drive ${n}/${todo.length}`); tr(`PDF ${j.name}`);
        const out = await capturePdf(j.make); if (!out) { fails0.push(`${j.name} : PDF non créé`); continue; }
        let res; try { res = await call('upload', { path: j.segs, name: j.name, mime: 'application/pdf', blob: out.blob }); } catch (e) { fails0.push(`${j.name} : ${e.message || e}`); continue; }
        const old = docs[j.key] && docs[j.key].id;
        if (old && old !== res.id) await call('push', { records: [{ _store: 'gen', id: j.key + ':' + Date.now(), driveId: old, _deleted: true, updatedAt: Date.now() }] });
        docs[j.key] = { id: res.id, sig: j.sig }; dirty = true;
        { const cur = await _get('projects', p.id); if (cur) { cur.driveDocs = docs; await DB.put('projects', cur); } }   // gardé au fur et à mesure
      }
      // documents dont la source a été supprimée
      for (const k of Object.keys(docs)) if (!jobs.some(j => j.key === k)) {
        await call('push', { records: [{ _store: 'gen', id: k + ':' + Date.now(), driveId: docs[k].id, _deleted: true, updatedAt: Date.now() }] });
        delete docs[k]; dirty = true;
      }
      if (dirty) { const cur = await _get('projects', p.id); if (cur) { cur.driveDocs = docs; await DB.put('projects', cur); } }
      if (more) break;
    }
    return more;
  }

  function schedule(ms = 4000) { if (spaceChange || !enabled()) return; clearTimeout(timer); if (teamOn() && quotaBlocked()) { setStatus('error', quotaMessage); return; } timer = setTimeout(() => run(), teamOn() ? Math.max(ms, 10000) : ms); }

  function start() {
    DB.onChange = (s) => { schedule(); if (typeof licOnChange === 'function') licOnChange(s); };
    if (!enabled()) return;
    if (teamOn() && quotaBlocked()) setStatus('error', quotaMessage); else setStatus('ok');
    // v1.0.104 : synchro de démarrage après 60 s (et seulement si l'écran est visible) : la lancer tout de suite faisait planter le démarrage
    setTimeout(() => (window.requestIdleCallback || setTimeout)(() => { if (document.visibilityState === 'visible') run({ quiet: true }); }, { timeout: 3000 }), 60000);
    clearInterval(autoT); autoT = setInterval(() => { if (document.visibilityState === 'visible') run({ quiet: false }); }, teamOn() ? 300000 : 120000);
    if (start.done) return; start.done = true;
    document.addEventListener('visibilitychange', () => {
      if (spaceChange) return;
      if (document.visibilityState === 'visible') { handoff = false; schedule(800); return; }
      // v1.0.43 : application fermée / en arrière-plan → les photos restantes partent avec WorkManager (Android)
      if (typeof BgUp !== 'undefined' && BgUp.on()) { handoff = true; BgUp.handPending(inflight).catch(e => console.warn('bgup', e)); }
    });
    window.addEventListener('online', () => schedule(800));
  }

  // ---------- connexion ----------
  // Connexion directe avec le compte Google de l’utilisateur.
  async function connectGoogle() {
    const r = await GDrive.connect();
    const c = { mode: 'g', key: 'g', email: r.email || '', folder: r.folder, ver: r.ver || SCRIPT_VER };
    LS.set('cfg', c);
    LS.set('pushAt', 0); LS.set('pullAt', 0);
    start(); await run();
    return c;
  }
  function disconnect() { if (direct() && typeof GDrive !== 'undefined') GDrive.forget(); LS.del('cfg'); LS.del('pushAt'); LS.del('pullAt'); clearInterval(autoT); setStatus('off'); }

  // ---------- écran de réglage ----------
  function openSyncSettings() {
    const c = cfg();
    if (c) {
      const s = sheet(`<div class="form">
        <div class="sync-card"><div class="cl">☁</div><div class="grow"><b>Google Drive connecté</b>${c.mode === 'g' && c.email ? `<div class="muted" style="font-size:12.5px">${esc(c.email)}</div>` : ''}<div data-syncstate>${statusLine()}</div></div></div>
        <div class="muted" style="font-size:13.5px;line-height:1.55">Tout est rangé dans <b>Mon Drive › SiteTeam › (projet)</b> : Plans par niveau, Réception ferraillage et Programme de bétonnage par mois et par jour (Réserves, Retours, PV du jour), Réserves, Photos…<br>La synchro se fait automatiquement après les modifications et périodiquement (5 minutes en équipe, 2 minutes en Drive seul, hors pause quota).</div>
        <div class="keep-box"><div class="fld">Garder sur le téléphone</div>
          <select data-keep>
            <option value="all">Tout (plus d'espace utilisé)</option>
            <option value="plans">Plans + photos des 7 derniers jours (conseillé)</option>
            <option value="min">Seulement les plans</option>
            <option value="cloud">Rien — tout reste dans Drive (internet nécessaire)</option>
          </select>
          <div class="keep-use" data-use>…</div>
          <div class="muted fsm-line" style="font-size:12px;line-height:1.5">${window.FsMeter ? esc(FsMeter.line()) : ''}${(() => { const q = quotaState(); return q.until > Date.now() ? `<br>Pause quota jusqu’à ${new Date(q.until).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} (tentative n°${q.count || 1}) — vos données restent sur le téléphone.` : ''; })()}</div>
          <button class="btn ghost small" data-a="free">${icon('trash')} Libérer de l'espace maintenant</button>
          <div class="muted" style="font-size:12.5px;line-height:1.5">Les fichiers libérés restent dans Drive et se téléchargent tout seuls quand vous les ouvrez.</div></div>
        <div class="sync-btns">
          <button class="btn small" data-a="restore">${icon('undo')} Restaurer</button>
          ${c.folder ? `<button class="btn small ghost" data-a="open">${icon('drive')} Ouvrir dans Drive</button>` : ''}
          <button class="btn small ghost" data-a="now">${icon('undo')} Synchroniser</button>
        </div>
        <button class="btn ghost" data-a="dedupe">🧹 Fusionner les dossiers en double dans Drive</button>
        <button class="btn ghost" data-a="check">🔎 Vérifier que tout est dans Drive${LS.get('chk') ? ` <small style="opacity:.7">· ${new Date(LS.get('chk').at).toLocaleDateString('fr-FR')}</small>` : ''}</button>
        <button class="btn danger" data-a="off">Déconnecter cet appareil</button>
      </div>`, { title: 'Synchronisation Google Drive' });
      ($('[data-a=now]', s.el)||{}).onclick = async () => { await run({ force: true }); };
      ($('[data-a=restore]', s.el)||{}).onclick = () => { s.close(); restoreFromDrive(); };
      const mb = (b) => (b / 1048576).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Mo';
      const showUse = async () => { const u = await usage(); const e = $('[data-use]', s.el); if (e) e.innerHTML = `📱 Sur le téléphone : <b>${mb(u.local)}</b> (${u.n} fichiers) · ☁ sans copie locale, avec référence distante : <b>${u.cloud}</b>`; };
      const ks = $('[data-keep]', s.el); ks.value = keepMode();
      ks.onchange = async () => { LS.set('keep', ks.value); const fr = await freeSpace(); showUse(); toast(fr ? `${mb(fr)} libérés ✓` : 'Enregistré ✓'); };
      ($('[data-a=free]', s.el)||{}).onclick = async () => { const ld = loading('Libération…'); const fr = await freeSpace(); ld.close(); showUse(); toast(fr ? `${mb(fr)} libérés ✓` : 'Rien à libérer (fichiers pas encore envoyés ?)'); };
      showUse();
      const o = $('[data-a=open]', s.el); if (o) o.onclick = () => openUrl(c.folder);
      ($('[data-a=dedupe]', s.el)||{}).onclick = async () => { const ld = loading('Fusion des dossiers en double…'); try { const r = await call('dedupe', {}); toast(r.merged ? `${r.merged} dossier(s) en double fusionné(s) ✓` : 'Aucun dossier en double ✓'); } catch (e) { alertBox(String(e.message || e)); } finally { ld.close(); } };
      ($('[data-a=check]', s.el)||{}).onclick = async () => { const ld = loading('Vérification dans Drive…'); try { await weeklyCheck(true); } catch (e) { alertBox(String(e.message || e)); } finally { ld.close(); } };
      ($('[data-a=off]', s.el)||{}).onclick = async () => { if (await confirmBox('Déconnecter Google Drive sur cet appareil ? (les données restent sur l\'appareil et dans Drive)')) { disconnect(); s.close(); toast('Déconnecté'); } };
      return;
    }
    const g = GDrive.available();
    const s = sheet(`<div class="form">
      <div class="gd-box">
        <div class="muted" style="font-size:13.5px;line-height:1.55">Vos plans, photos, PDF et tableaux sont rangés dans <b>Mon Drive › SiteTeam</b>, dans <b>votre</b> compte Google. SiteTeam ne voit que les fichiers qu'il crée.</div>
        ${g ? `<button class="btn gd-btn" data-a="google"><span class="gd-g">G</span> Se connecter avec Google</button>
        <div class="muted" style="font-size:12.5px">Choisissez votre compte, acceptez une fois : c'est tout. Sur un autre téléphone, même compte = mêmes projets.</div>`
        : `<div class="muted" style="font-size:12.5px">La connexion Google en un geste est disponible dans l'application Android. </div>`}
      </div>
      <p class="muted">Le partage par clé Apps Script est désactivé. Les documents historiques restent dans le Drive d’origine.</p>
    </div>`, { title: 'Connecter Google Drive' });
    const gb = $('[data-a=google]', s.el); if (gb) gb.onclick = async () => {
      const ld = loading('Connexion à Google…');
      try { await connectGoogle(); ld.close(); s.close(); toast('☁ Google Drive connecté ✓'); if (!App.project) renderHome(); }
      catch (e) { ld.close(); alertBox(/annulée/.test(e.message)
        ? 'Connexion Google non terminée.\n\nSi vous avez choisi votre compte et que l\'application est revenue sans demander d\'autorisation, la configuration Google du projet est incomplète : ID client Android (com.siteteam.app + empreinte SHA-1), Google Drive API activée, écran de consentement publié.\n\nSinon, réessayez et touchez « Continuer ».'
        : 'Connexion impossible : ' + (e.message || e)); }
    };

  }

  return { DIRS: D, state: () => ({ ...st }), start, run, pauseForSpaceChange, schedule, enabled, hasDrive, direct, connectGoogle, disconnect, openSyncSettings, statusLine, cfg, buildPaths, pathFor, _call: call };
})();
