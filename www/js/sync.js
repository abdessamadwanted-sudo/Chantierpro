// Synchronisation Google Drive (téléphone ⇄ PC ⇄ autres appareils)
// Tout est envoyé dans « Mon Drive / SiteTeam / <Projet> / … ». Les données restent dans SON Drive.
// Connexion conseillée : « Se connecter avec Google » (gdrive.js, sans script). Ancienne méthode : petit script Google (Apps Script).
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
  function quotaFail(now = Date.now()) {
    const prev = quotaState(), count = Math.min(3, (Number(prev.count) || 0) + 1);
    const q = { count, until: now + 15 * 60000 * 2 ** (count - 1), lastTry: now };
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

  const cfg = () => LS.get('cfg');
  // deux façons de connecter Drive : « g » = compte Google dans l'application (direct, sans script) · sinon ancien script Apps Script
  const direct = () => !!(cfg() && cfg().mode === 'g');
  const hasDrive = () => !!(cfg() && (cfg().mode === 'g' || (cfg().url && cfg().key)));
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

  // ---------- appel du script ----------
  async function call(action, body = {}) {
    const c = cfg(); if (!c) throw new Error('Non connecté');
    if (c.mode === 'g') {
      try { return await GDrive.call(action, body); }
      catch (e) {   // fichier resté dans l'ancien Drive (script) : on le reprend par l'ancien script tant qu'il existe
        const lg = LS.get('legacy');
        if (action === 'download' && lg && lg.url && (e.status === 404 || e.status === 403)) return scriptCall(lg, action, body);
        throw e;
      }
    }
    return scriptCall(c, action, body);
  }
  async function scriptCall(c, action, body = {}) {
    if (body.blob) { const { blob, ...rest } = body; body = { ...rest, b64: await b64(blob) }; }
    const payload = JSON.stringify({ key: c.key, action, ...body });
    let txt;
    try {
      const r = await fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: payload, redirect: 'follow' });
      if (!r.ok) throw new Error('Erreur ' + r.status);
      txt = await r.text();
    } catch (err) {
      const http = window.Capacitor?.Plugins?.CapacitorHttp;
      if (!http) throw new Error(navigator.onLine === false ? 'Hors connexion' : 'Connexion au script impossible');
      const r = await http.post({ url: c.url, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, data: payload, responseType: 'text', connectTimeout: 30000, readTimeout: 300000 });
      if (r.status >= 400) throw new Error('Erreur ' + r.status);
      txt = typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
    }
    let j; try { j = JSON.parse(txt); } catch (e) { throw new Error(/<html/i.test(txt) ? 'Script non accessible (Accès : « Tout le monde » ?)' : 'Réponse invalide'); }
    if (!j.ok) throw new Error(j.error || 'Erreur du script');
    return j;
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

  // ---------- préparation légère des envois ----------
  const uploadMeta = ({record,hasLocal,localBytes,localMime}) => ({...record, hasLocal, localBytes, mime:record.mime || localMime || ''});
  const photoSig = f => { const sz = f.ssize || f.localBytes || 0; return sz && f.createdAt ? sz + '|' + f.createdAt : ''; };
  const duplicatePhoto = (f, paths, inTable) => f.role === 'photo' && !paths.map[f.id] && !f.grp && !!photoSig(f) && inTable.has(photoSig(f));
  const driveNeeded = (f, path, duplicate) => !f.bgq && !f.prep && !duplicate &&
    ((f.hasLocal && (!f.driveId || f.drivePath !== path)) || (!f.hasLocal && f.driveId && f.drivePath && f.drivePath !== path));
  const cloudNeeded = f => !!(f.hasLocal && f.projectId && (!f.sref || f.ssize !== f.localBytes) && !f.cloudSkip);
  const metaOfFile = f => { const {blob, ...record} = f; return uploadMeta({record,hasLocal:!!blob,localBytes:blob ? blob.size || 0 : 0,localMime:blob && blob.type}); };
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
      const f = await _get('files', record.id);
      // Les critères de conservation et les références distantes sont revérifiés sur le fichier courant.
      if (f && f.blob && ((hasDrive() && f.driveId && f.drivePath) || (inCloud(f) && f.ssize === f.blob.size)) && !wantLocal(f)) {
        const bytes = f.blob.size || 0; f.blob = null; await DB.putRaw('files', f); BlobURL.drop(f.id); freed += bytes;
      }
    }
    return freed;
  }
  const pending = new Map();
  async function fetchBlob(f) {                                               // téléchargement à la demande (Drive ou fichiers partagés SiteTeam)
    if (!f || f.blob || !((f.driveId && hasDrive()) || inCloud(f))) return f;
    if (!pending.has(f.id)) pending.set(f.id, (async () => {
      try {
        if (inCloud(f)) f.blob = await Team.cloudDownload(f);
        else { const d = await call('download', { id: f.driveId }); f.blob = d.blob || fromB64(d.b64, f.mime || d.mime); }
        f.lastUsed = Date.now(); await DB.putRaw('files', f); }
      catch (e) { console.warn('fetch', e); }
      finally { pending.delete(f.id); }
      return f;
    })());
    return pending.get(f.id);
  }
  // DB.get / DB.byProject sur « files » : si le fichier n'est plus sur le téléphone, on le reprend dans Drive
  const _get = DB.get.bind(DB), _byP = DB.byProject.bind(DB);
  DB.get = async (store, id) => { const r = await _get(store, id); if (store === 'files' && r && !r.blob && (r.driveId || r.sref)) { await fetchBlob(r); } return r; };
  DB.byProject = async (store, pid) => { const l = await _byP(store, pid); if (store === 'files') await pool(l.filter(f => !f.blob && (f.driveId || f.sref) && !f.freed).slice(0, 40), 4, fetchBlob); return l; };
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
      const files = hasDrive() ? (await DB.fileSyncRecords()).map(uploadMeta) : [];
      // v1.0.189 : une photo « copie » (même taille et même date de prise) déjà rangée dans un tableau de réception / bétonnage
      // n'est plus envoyée dans « 10 - Photos » (et sa copie déjà envoyée est mise à la corbeille)
      const inTable = new Set(files.filter(f => paths.map[f.id] && f.role === 'photo').map(photoSig).filter(Boolean));
      const isDup = f => duplicatePhoto(f, paths, inTable);
      for (const f of files.filter(x => isDup(x) && x.driveId)) { try { await call('push', { records: [{ _store: 'gen', id: 'dup:' + f.id + ':' + Date.now(), driveId: f.driveId, _deleted: true, updatedAt: Date.now() }] }); } catch (e) {} }
      // v1.0.84 : fichiers déjà envoyés (mémorisés à part, légers) : on ne les renvoie pas même si l'écriture de la base a échoué
      let sm = {}; try { sm = JSON.parse(localStorage.getItem('sync.sent') || '{}') || {}; } catch (e) {}
      const restoreDrive = f => { const x = sm[f.id]; if (x && !f.driveId) { f.driveId = x.d; f.drivePath = x.p; } };
      for (const f of files) restoreDrive(f);
      const todo = files.filter(f => driveNeeded(f, JSON.stringify(pathFor(f, paths)), isDup(f))).map(f => f.id);
      let i = 0; if (todo.length) tr(`envoi de ${todo.length} fichier(s)`);
      // v1.0.83 : un fichier à la fois (moins de pointes de mémoire) ; le blob est relâché après envoi
      await pool(todo, 1, async id => {
        // Un seul Blob à la fois ; relire les données courantes sans téléchargement implicite.
        const f = await _get('files', id);
        if (!f) return;
        const revision = f.updatedAt;
        restoreDrive(f);
        const pth = pathFor(f, paths), key = JSON.stringify(pth), meta = metaOfFile(f);
        if (!hasDrive() || !driveNeeded(meta, key, isDup(meta))) return;
        let res = null;
        if (handoff && !f.driveId && f.role === 'photo') return;   // application passée en arrière-plan : le téléphone s'en charge
        inflight.add(f.id);
        // v1.0.60 : un envoi bloqué ne fige plus toute la file (avant : « 3/59 vers Drive » ne bougeait plus)
        const lim = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('délai dépassé, nouvel essai à la prochaine synchro')), ms))]);
        const ms = 150000 + Math.round(((f.blob && f.blob.size) || 0) / 20);
        try {
          if (f.driveId) { try { res = await lim(call('upload', { driveId: f.driveId, path: pth.segs, name: pth.name }), ms); } catch (e) { res = null; } }
          if (!res && !f.blob) return;
          if (!res && f.blob && f.blob.size > 4194304) tr(`envoi ${f.name || f.role || 'fichier'} (${mb(f)})`);
          if (!res) res = await lim(call('upload', { path: pth.segs, name: pth.name, mime: f.mime || f.blob.type, blob: f.blob }), ms);
          // Ne pas réécrire un enregistrement supprimé ou modifié pendant le transfert.
          const current = await _get('files', id);
          if (!current || current.updatedAt !== revision) { fails.push(`${pth.name} : fichier modifié pendant l'envoi, nouvel essai nécessaire`); return; }
          try { const sm = JSON.parse(localStorage.getItem('sync.sent') || '{}'); sm[f.id] = { d: res.id, p: key }; localStorage.setItem('sync.sent', JSON.stringify(sm)); } catch (e) {}
          current.driveId = res.id; current.drivePath = key;
          await DB.put('files', current);
          if (f.blob && f.blob.size > 1048576) { f.blob = null; await new Promise(r => setTimeout(r, 300)); }   // libère la mémoire (rechargé depuis Drive si besoin)
        } catch (e) { fails.push(`${pth.name} : ${e.message || e}`); }
        finally { inflight.delete(f.id); i++; setStatus('sync', `Envoi vers Drive ${i}/${todo.length}`); }
      });
      // 1b) fichiers partagés SiteTeam (Cloud Storage) : envoi des fichiers nouveaux ou remplacés, selon les droits sur le projet
      if (cloudOn()) {
        // v1.0.111 : reprise — chaque envoi réussi est noté tout de suite dans « sync.cloud » (même si l'écriture de la base échoue ou que l'appli se ferme)
        let cs = {}; try { cs = JSON.parse(localStorage.getItem('sync.cloud') || '{}'); } catch (e) {}
        const restoreCloud = (f, hasLocal, localBytes) => { const x = cs && cs[f.id]; if (x && (!f.sref || f.sref !== x.s) && (!hasLocal || x.z === localBytes)) { f.sref = x.s; f.ssize = x.z; } };
        // v1.0.176 : si Cloud Storage ne répond pas (envois qui expirent), on arrête après 2 échecs de suite et on ne réessaie pas à chaque ouverture : pause de 6 h (sauf envoi manuel)
        const pauseTil = (LS.get('cloudPause', 0) || 0), paused = !force && Date.now() < pauseTil;
        // Refaire l'inventaire après Drive : le Blob local existe encore même si
        // le worker Drive a libéré sa référence JS. Les deux destinations restent indépendantes.
        const up = paused ? [] : (await DB.fileSyncRecords()).map(uploadMeta).filter(f => {
          restoreCloud(f, f.hasLocal, f.localBytes);
          return cloudNeeded(f) && Team.canCloud(f, 2);
        }).map(f => f.id);
        let cfail = 0, stopped = false;
        let k = 0;
        // un fichier à la fois : moins de pointes de réseau et de mémoire (les PDF de plans sont lourds)
        await pool(up, 1, async id => {
          if (stopped || !cloudOn()) return;
          const f = await _get('files', id);
          if (!f) return;
          const revision = f.updatedAt;
          restoreCloud(f, !!f.blob, f.blob ? f.blob.size || 0 : 0);
          if (!cloudNeeded(metaOfFile(f)) || !Team.canCloud(f, 2)) return;
          try { const r = await Team.cloudUpload(f); cfail = 0;
            const current = await _get('files', id);
            if (!current || current.updatedAt !== revision) { fails.push(`${f.name || 'fichier'} : fichier modifié pendant l'envoi, nouvel essai nécessaire`); return; }
            try { const m = JSON.parse(localStorage.getItem('sync.cloud') || '{}'); m[f.id] = { s: r.sref, z: r.ssize }; localStorage.setItem('sync.cloud', JSON.stringify(m)); } catch (e) {}
            current.sref = r.sref; current.ssize = r.ssize;
            await DB.put('files', current); }
          catch (e) { cfail++; if (cfail >= 2 && !stopped) { stopped = true; LS.set('cloudPause', Date.now() + 6 * 3600 * 1000); fails.push('Cloud Storage ne répond pas : envoi des fichiers partagés suspendu 6 h (relancez avec « Envoyer » dans Stockage)'); } else if (!stopped) fails.push(`${f.name || 'fichier'} : ${e.message || e.code || e}`); if (/trop lourd/.test(String(e.message))) { const current = await _get('files', id); if (current && current.updatedAt === revision) { current.cloudSkip = true; await DB.putRaw('files', current); } } }
          finally { k++; setStatus('sync', `Envoi des fichiers ${k}/${up.length}`); }
        });
      }
      // Libérer les listes légères avant la réception des métadonnées et des fichiers.
      todo.length = 0; files.length = 0;
      // 2) envoyer les données modifiées (tableaux, pins, tâches…)
      try { if (typeof SuivisPerso !== 'undefined') await SuivisPerso.rattraper(); } catch (e) { console.warn('suivis', e); }
      const since = LS.get('pushAt', 0), start = Date.now();
      const out = [];
      for (const s of DATA) {
        if (s === 'files') {
          for (const { record } of await DB.fileSyncRecords(since)) out.push({ ...record, _store: s });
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
        const { _store, _srv, _deleted, ...rec } = r;
        try {
          const local = await _get(store, rec.id);   // sans téléchargement automatique
          if (_deleted) { if (local && (local.updatedAt || 0) <= (r.updatedAt || 0)) { await DB.delRaw(store, rec.id); BlobURL.drop(rec.id); pulledCount++; } continue; }
          if (local && (local.updatedAt || 0) >= (rec.updatedAt || 0)) continue;
          if (store === 'files' && local && local.blob && local.driveId === rec.driveId && !(rec.sref && rec.ssize && rec.ssize !== local.blob.size)) rec.blob = local.blob;
          await DB.putRaw(store, rec); pulledCount++;
        } catch (e) {
          // un enregistrement non sauvegardé ne bloque pas les autres ; le repère de réception n'avance pas → il sera repris
          pullFails++; console.warn('pull', store, rec.id, e);
          if (e && e.name === 'QuotaExceededError') { fails.push('Mémoire du téléphone pleine : données reçues non enregistrées'); break; }
        }
      }
      if (pullFails) fails.push(`${pullFails} élément(s) reçu(s) non enregistré(s) — nouvel essai à la prochaine synchro`);
      else if (pull.commit) pull.commit(); else LS.set('pullAt', pull.now);
      // 4) télécharger les fichiers manquants (plans d'abord)
      const missing = (!hasDrive() && !cloudOn()) ? [] : (await DB.fileSyncRecords()).filter(({record:f,hasLocal}) => ((hasDrive() && f.driveId) || inCloud(f)) && !hasLocal && wantLocal(f)).map(({record:f}) => f).sort((a, b) => (b.role === 'plan') - (a.role === 'plan'));
      let j = 0; if (missing.length) tr(`téléchargement de ${missing.length} fichier(s)`);
      // v1.0.62 : 2 téléchargements à la fois (avant 4 : plans A0 lourds en mémoire au démarrage)
      await pool(missing, 2, async (candidate) => {
        try {
          // Relire sans téléchargement implicite : un autre écran a pu modifier ce fichier.
          const f = await _get('files', candidate.id);
          if (!f || f.blob || !wantLocal(f) || !((hasDrive() && f.driveId) || inCloud(f))) return;
          if (inCloud(f)) f.blob = await Team.cloudDownload(f); else { const d = await Promise.race([call('download', { id: f.driveId }), new Promise((_, rej) => setTimeout(() => rej(new Error('délai dépassé')), 240000))]); f.blob = d.blob || fromB64(d.b64, f.mime || d.mime); }
          // Ne pas ressusciter un fichier supprimé ni remplacer une version plus récente.
          const current = await _get('files', f.id);
          if (current && !current.blob && current.updatedAt === f.updatedAt && current.driveId === f.driveId && current.sref === f.sref) {
            current.blob = f.blob;
            await DB.putRaw('files', current); pulledCount++;
          }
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
        // rafraîchir l'écran si aucune fenêtre n'est ouverte
        if (!document.querySelector('.sheet-bg, .fullpage, .viewer')) { try { App.project ? (App.project = await DB.get('projects', App.project.id) || App.project, renderSection()) : renderHome(); } catch (e) {} }
      }
    } catch (e) {
      // v1.0.35 : message clair (au lieu de « Missing or insufficient permissions ») ; le détail reste dans la liste des problèmes
      const raw = String(e.message || e) + (e.ctx ? ' [' + e.ctx + ']' : ''), perm = e.code === 'permission-denied' || /insufficient permissions|permission-denied/i.test(raw);
      // v1.0.? : « Quota exceeded. » brut (Firestore, plan gratuit Spark) prêtait à confusion avec le quota Google Drive — message clair
      const quota = !perm && teamOn() && firestoreQuota(e);
      if (quota) quotaFail();
      console.error('sync', e); LS.set('fails', [perm ? 'Accès refusé par le serveur (permission-denied). Deux causes possibles : (1) les règles Firestore / Storage publiées ne sont pas à jour (Réglages › Copier les règles, puis console Firebase › Publier) ; (2) votre accès a été retiré ou a expiré (compte bloqué, espace suspendu ou échu, projet non affecté à votre équipe, droits insuffisants). Détail : ' + raw
        : quota ? 'Quota Firestore (base de données) dépassé — limite quotidienne atteinte, réessayez plus tard ou passez au plan payant (Blaze). Détail : ' + raw : raw]);
      setStatus('error', perm ? 'Accès refusé par le serveur — touchez pour voir' : quota ? quotaMessage : raw.slice(0, 80));
    } finally {
      if (again) schedule(1500);
    }
  }
  // ---------- contrôle hebdomadaire : tout est-il bien dans Drive ? ----------
  const SCRIPT_VER = 4;
  async function scriptVer() { const c = cfg(); if (!c) return 0; if (c.mode === 'g') return SCRIPT_VER; try { const r = await call('ping', {}); c.ver = r.ver || 1; LS.set('cfg', c); return c.ver; } catch (e) { return c.ver || 0; } }
  async function weeklyCheck(manual) {
    if ((await scriptVer()) < SCRIPT_VER) { LS.set('chkAt', Date.now()); if (manual) alertBox('Mettez d\'abord à jour le script Google (Synchronisation › « Mettre à jour le script »).'); return null; }
    const files = (await DB.fileSyncRecords()).map(x => x.record).filter(f => f.driveId), miss = [];
    for (let i = 0; i < files.length; i += 150) { const r = await call('check', { ids: files.slice(i, i + 150).map(f => f.driveId) }); miss.push(...(r.missing || [])); }
    let fixed = 0, lost = 0;
    const missingIds = new Set(miss);
    for (const candidate of files) if (missingIds.has(candidate.driveId)) {
      const f = await _get('files', candidate.id);
      if (!f || f.driveId !== candidate.driveId) continue;
      if (f.blob) { f.driveId = null; f.drivePath = null; await DB.putRaw('files', f); fixed++; } else lost++;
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
  const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(16).padStart(2, '0')).join('');
  const codeOf = (c) => `${c.url}#k=${c.key}`;
  function parseCode(s) {
    s = String(s || '').trim(); const m = s.match(/^(https:\/\/script\.google(?:usercontent)?\.com\/[^\s#]+)(?:#k=([\w-]+))?/);
    return m ? { url: m[1], key: m[2] || '' } : null;
  }
  async function connect(code, pendingKey) {
    const c = parseCode(code); if (!c) throw new Error('Collez l\'URL de l\'application Web (https://script.google.com/macros/s/…/exec)');
    if (!c.key) c.key = pendingKey; if (!c.key) throw new Error('Code incomplet');
    if (typeof licIsOwnerScript === 'function' && await licIsOwnerScript(c.url)) throw new Error('Ce Google Drive appartient au titulaire de la licence. Connectez VOTRE propre compte Google (onglet « Première fois »).');
    LS.set('cfg', c);
    try { const r = await call('ping', { code: codeOf(c) }); if (r.app !== 'siteteam') throw new Error('Ce code est celui de l\'application Chantier. Pour ne pas mélanger les données, SiteTeam utilise son propre script : onglet « Première fois ». (Pour récupérer les projets de Chantier : Mon entreprise › Réglages › Importer.)'); c.folder = r.folder; c.ver = r.ver || 1; LS.set('cfg', c); }
    catch (e) { LS.del('cfg'); throw e; }
    // première synchro complète
    LS.set('pushAt', 0); LS.set('pullAt', 0);
    start(); await run();
    return c;
  }
  // connexion directe avec le compte Google (sans script.google.com)
  async function connectGoogle() {
    const prev = cfg();
    const r = await GDrive.connect();
    if (prev && prev.url && prev.key) LS.set('legacy', { url: prev.url, key: prev.key });   // anciens fichiers encore lisibles par l'ancien script
    const c = { mode: 'g', key: 'g', email: r.email || '', folder: r.folder, ver: r.ver || SCRIPT_VER };
    LS.set('cfg', c);
    LS.set('pushAt', 0); LS.set('pullAt', 0);   // première synchro complète : tout est envoyé dans le nouveau dossier
    start(); await run();
    return c;
  }
  function disconnect() { if (direct() && typeof GDrive !== 'undefined') GDrive.forget(); LS.del('cfg'); LS.del('pushAt'); LS.del('pullAt'); clearInterval(autoT); setStatus('off'); }

  function script(key) {
    return `// SiteTeam → Google Drive (synchronisation téléphone / PC)
// Collez ce code dans script.google.com puis : Déployer → Nouveau déploiement → Application Web
// Exécuter en tant que : Moi · Accès : Tout le monde
const KEY = '${key}';
const ROOT_NAME = 'SiteTeam';
const VER = 4;

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return out({ ok: true, app: 'siteteam' }); }
function root_() {
  const pr = PropertiesService.getScriptProperties(); const id = pr.getProperty('ROOT');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const it = DriveApp.getFoldersByName(ROOT_NAME); const f = it.hasNext() ? it.next() : DriveApp.createFolder(ROOT_NAME);
  pr.setProperty('ROOT', f.getId()); return f;
}
// un seul dossier par nom : les doublons sont fusionnés dans le premier (fichiers et sous-dossiers déplacés)
function merge_(keep, dup) {
  const fi = dup.getFiles(); while (fi.hasNext()) { const x = fi.next(); if (x.getName() === 'db.json' && keep.getFilesByName('db.json').hasNext()) x.setTrashed(true); else x.moveTo(keep); }   // la base utilisée reste celle du premier dossier
  const fo = dup.getFolders(); while (fo.hasNext()) { const c = fo.next(), same = keep.getFoldersByName(c.getName()); if (same.hasNext()) merge_(same.next(), c); else c.moveTo(keep); }
  dup.setTrashed(true);
}
function sub_(parent, name) {
  const it = parent.getFoldersByName(name); if (!it.hasNext()) return parent.createFolder(name);
  const f = it.next(); while (it.hasNext()) merge_(f, it.next()); return f;
}
function dedupe_(f, n) { const seen = {}, it = f.getFolders(), list = []; while (it.hasNext()) list.push(it.next());
  list.forEach(function (c) { const k = c.getName(); if (seen[k]) { merge_(seen[k], c); n.n++; } else seen[k] = c; });
  for (const k in seen) dedupe_(seen[k], n); return n; }
function path_(segs) { let f = root_(); if (segs[0] !== '_sync (ne pas toucher)') f = sub_(f, 'projects'); segs.forEach(function (s) { f = sub_(f, s); }); return f; }
function dbFile_() {
  const sys = sub_(root_(), '_sync (ne pas toucher)'); const it = sys.getFilesByName('db.json');
  return it.hasNext() ? it.next() : sys.createFile('db.json', '{}', 'application/json');
}
function load_() { return JSON.parse(dbFile_().getBlob().getDataAsString() || '{}'); }
function save_(db) { dbFile_().setContent(JSON.stringify(db)); }

function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  if (d.key !== KEY) return out({ ok: false, error: 'Clé invalide' });
  const lock = LockService.getScriptLock();
  try {
    if (d.action === 'ping') {
      const r = root_();
      if (d.code && !r.getFilesByName('Code de connexion.txt').hasNext()) r.createFile('Code de connexion.txt', d.code);
      return out({ ok: true, app: 'siteteam', folder: r.getUrl(), now: Date.now(), ver: VER });
    }
    if (d.action === 'pull') {
      const db = load_(), s = d.since || 0, recs = [];
      for (const k in db) if ((db[k]._srv || 0) > s) recs.push(db[k]);
      return out({ ok: true, now: Date.now(), records: recs });
    }
    if (d.action === 'push') {
      lock.waitLock(30000);
      const db = load_(), now = Date.now();
      d.records.forEach(function (r) {
        const k = r._store + ':' + r.id, old = db[k];
        if (old && (old.updatedAt || 0) > (r.updatedAt || 0)) return;
        if (r._deleted) {
          const did = (old && old.driveId) || r.driveId;
          if (did) { try { DriveApp.getFileById(did).setTrashed(true); } catch (e) {} }
          db[k] = { _store: r._store, id: r.id, projectId: r.projectId || (old && old.projectId) || null, _deleted: true, updatedAt: r.updatedAt, _srv: now };
        } else { r._srv = now; db[k] = r; }
      });
      save_(db);
      return out({ ok: true, now: now });
    }
    if (d.action === 'dedupe') { lock.waitLock(30000); const n = dedupe_(root_(), { n: 0 }); return out({ ok: true, merged: n.n }); }
    if (d.action === 'check') { const miss = []; (d.ids || []).forEach(function (id) { try { if (DriveApp.getFileById(id).isTrashed()) miss.push(id); } catch (e) { miss.push(id); } }); return out({ ok: true, missing: miss }); }
    if (d.action === 'upload') {
      lock.waitLock(30000);
      const folder = path_(d.path); let f = null;
      if (d.driveId) { try { f = DriveApp.getFileById(d.driveId); if (f.isTrashed()) f = null; } catch (e) { f = null; } }
      if (f && !d.b64) { f.moveTo(folder); f.setName(d.name); return out({ ok: true, id: f.getId() }); }
      if (!d.b64) return out({ ok: false, error: 'missing' });
      const nf = folder.createFile(Utilities.newBlob(Utilities.base64Decode(d.b64), d.mime || 'application/octet-stream', d.name));
      return out({ ok: true, id: nf.getId() });
    }
    if (d.action === 'ocr') {   // lecture d'une photo (OCR de Google Drive) → texte
      const blob = Utilities.newBlob(Utilities.base64Decode(d.b64), d.mime || 'image/jpeg', 'pv.jpg'), tok = ScriptApp.getOAuthToken(), bd = 'chantierOcr' + Date.now();
      const head = Utilities.newBlob('--' + bd + '\\r\\nContent-Type: application/json; charset=UTF-8\\r\\n\\r\\n' + JSON.stringify({ title: 'ocr-tmp', mimeType: 'application/vnd.google-apps.document' }) + '\\r\\n--' + bd + '\\r\\nContent-Type: ' + blob.getContentType() + '\\r\\n\\r\\n').getBytes();
      const tail = Utilities.newBlob('\\r\\n--' + bd + '--').getBytes();
      const r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v2/files?uploadType=multipart&ocr=true&ocrLanguage=fr', { method: 'post', contentType: 'multipart/related; boundary=' + bd, payload: head.concat(blob.getBytes()).concat(tail), headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
      const id = JSON.parse(r.getContentText()).id; if (!id) return out({ ok: false, error: r.getContentText().slice(0, 200) });
      const t = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '/export?mimeType=text/plain', { headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true }).getContentText();
      try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {}
      return out({ ok: true, text: t });
    }
    if (d.action === 'download') {
      const b = DriveApp.getFileById(d.id).getBlob();
      return out({ ok: true, mime: b.getContentType(), b64: Utilities.base64Encode(b.getBytes()) });
    }
    return out({ ok: false, error: 'Action inconnue' });
  } catch (err) { return out({ ok: false, error: String(err) }); }
  finally { try { lock.releaseLock(); } catch (e) {} }
}`;
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Copié ✓'); }
    catch (e) { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); toast('Copié ✓'); } catch (e2) { alertBox(text); } t.remove(); }
  }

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
          <button class="btn ghost small" data-a="free">${icon('trash')} Libérer de l'espace maintenant</button>
          <div class="muted" style="font-size:12.5px;line-height:1.5">Les fichiers libérés restent dans Drive et se téléchargent tout seuls quand vous les ouvrez.</div></div>
        <div class="sync-btns">
          <button class="btn small" data-a="restore">${icon('undo')} Restaurer</button>
          ${c.folder ? `<button class="btn small ghost" data-a="open">${icon('drive')} Ouvrir dans Drive</button>` : ''}
          <button class="btn small ghost" data-a="now">${icon('undo')} Synchroniser</button>
        </div>
        ${c.mode === 'g' ? `<div class="muted" style="font-size:12.5px;line-height:1.5">📱 Autre téléphone : connectez-le avec le même compte Google (Paramètres › Google Drive › Se connecter avec Google).</div>` : `<button class="btn ghost" data-a="code">${icon('phone')} Copier le code de connexion (PC / autre téléphone)</button>`}
        <div class="sync-upd" data-upd></div>
        <button class="btn ghost" data-a="dedupe">🧹 Fusionner les dossiers en double dans Drive</button>
        <button class="btn ghost" data-a="check">🔎 Vérifier que tout est dans Drive${LS.get('chk') ? ` <small style="opacity:.7">· ${new Date(LS.get('chk').at).toLocaleDateString('fr-FR')}</small>` : ''}</button>
        ${c.mode === 'g' ? '' : `${GDrive.available() ? `<button class="btn" data-a="gnew">G&nbsp; Passer à la connexion Google (sans script)</button>` : ''}<button class="btn ghost" data-a="script">${icon('file')} Copier le code du script</button>`}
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
      const cd = $('[data-a=code]', s.el); if (cd) cd.onclick = () => copy(codeOf(c));
      const sc = $('[data-a=script]', s.el); if (sc) sc.onclick = () => copy(script(c.key));
      const gn = $('[data-a=gnew]', s.el); if (gn) gn.onclick = async () => {
        if (!await confirmBox('Passer à la connexion Google directe ? Un nouveau dossier « SiteTeam » sera créé dans votre Drive et tout y sera renvoyé. L\'ancien dossier reste en place.')) return;
        const ld = loading('Connexion à Google…'); try { await connectGoogle(); ld.close(); s.close(); toast('☁ Google Drive connecté ✓'); } catch (e) { ld.close(); alertBox('Connexion impossible : ' + (e.message || e)); } };
      if (c.mode !== 'g') scriptVer().then(v => { const u = $('[data-upd]', s.el); if (!u || v >= SCRIPT_VER) return;
        u.innerHTML = `<div class="sync-warn"><b>⚠️ Mettre à jour le script Google (une fois)</b><br>Nécessaire pour fusionner les dossiers en double et ne plus en créer.<br><b>1.</b> Copiez le nouveau code ci-dessous.<br><b>2.</b> Sur script.google.com, ouvrez votre projet « SiteTeam », effacez tout et collez.<br><b>3.</b> <b>Déployer → Gérer les déploiements → ✏️ Modifier → Version : Nouvelle version → Déployer</b> (le lien reste le même).</div><button class="btn small" data-a="copy3">${icon('file')} Copier le nouveau code</button>`;
        ($('[data-a=copy3]', u)||{}).onclick = () => copy(script(c.key)); });
      ($('[data-a=dedupe]', s.el)||{}).onclick = async () => { if ((await scriptVer()) < SCRIPT_VER) return alertBox('Mettez d\'abord à jour le script Google (encadré ci-dessus).'); const ld = loading('Fusion des dossiers en double…'); try { const r = await call('dedupe', {}); toast(r.merged ? `${r.merged} dossier(s) en double fusionné(s) ✓` : 'Aucun dossier en double ✓'); } catch (e) { alertBox(String(e.message || e)); } finally { ld.close(); } };
      ($('[data-a=check]', s.el)||{}).onclick = async () => { const ld = loading('Vérification dans Drive…'); try { await weeklyCheck(true); } catch (e) { alertBox(String(e.message || e)); } finally { ld.close(); } };
      ($('[data-a=off]', s.el)||{}).onclick = async () => { if (await confirmBox('Déconnecter Google Drive sur cet appareil ? (les données restent sur l\'appareil et dans Drive)')) { disconnect(); s.close(); toast('Déconnecté'); } };
      return;
    }
    let key = LS.get('pendingKey'); if (!key) { key = newKey(); LS.set('pendingKey', key); }
    const g = GDrive.available();
    const s = sheet(`<div class="form">
      <div class="gd-box">
        <div class="muted" style="font-size:13.5px;line-height:1.55">Vos plans, photos, PDF et tableaux sont rangés dans <b>Mon Drive › SiteTeam</b>, dans <b>votre</b> compte Google. SiteTeam ne voit que les fichiers qu'il crée.</div>
        ${g ? `<button class="btn gd-btn" data-a="google"><span class="gd-g">G</span> Se connecter avec Google</button>
        <div class="muted" style="font-size:12.5px">Choisissez votre compte, acceptez une fois : c'est tout. Sur un autre téléphone, même compte = mêmes projets.</div>`
        : `<div class="muted" style="font-size:12.5px">La connexion Google en un geste est disponible dans l'application Android. Ici : méthode avancée ci-dessous.</div>`}
      </div>
      <details class="gd-adv"${g ? '' : ' open'}><summary>Méthode avancée (script Google, ancienne méthode)</summary>
      <div class="seg" style="margin:8px 0 4px"><button type="button" data-tab="new" class="on">Première fois</button><button type="button" data-tab="code">J'ai un code</button></div>
      <div data-pane="new">
        <div class="muted steps">
          <b>1.</b> Sur PC (ou Chrome en mode ordinateur), ouvrez <b>script.google.com</b> avec votre compte Google → <b>Nouveau projet</b>.<br>
          <b>2.</b> Effacez tout, puis collez le code (bouton ci-dessous).<br>
          <b>3.</b> <b>Déployer → Nouveau déploiement</b> → type <b>Application Web</b> · Exécuter en tant que : <b>Moi</b> · Accès : <b>Tout le monde</b> → <b>Déployer</b> → Autoriser l'accès (Paramètres avancés → Accéder).<br>
          <b>4.</b> Copiez l'<b>URL de l'application Web</b> (…/exec) et collez-la ci-dessous.
        </div>
        <button class="btn ghost" data-a="copy" style="width:100%">${icon('file')} Copier le code du script</button>
        <label style="margin-top:10px">URL de l'application Web<input name="url" placeholder="https://script.google.com/macros/s/…/exec"></label>
      </div>
      <div data-pane="code" style="display:none">
        <div class="muted steps">Vous avez déjà connecté un autre appareil ? Collez ici le <b>code de connexion</b> (Paramètres › Google Drive › Copier le code de connexion), ou ouvrez le fichier <b>Code de connexion.txt</b> dans <b>Mon Drive › SiteTeam</b>.<br>Tous vos projets, plans, photos et tableaux seront récupérés.</div>
        <label>Code de connexion<textarea name="code" style="min-height:80px" placeholder="https://script.google.com/macros/s/…/exec#k=…"></textarea></label>
      </div>
      <button class="btn" data-a="ok">${icon('check')} Connecter</button>
      </details>
    </div>`, { title: 'Connecter Google Drive' });
    const gb = $('[data-a=google]', s.el); if (gb) gb.onclick = async () => {
      const ld = loading('Connexion à Google…');
      try { await connectGoogle(); ld.close(); s.close(); toast('☁ Google Drive connecté ✓'); if (!App.project) renderHome(); }
      catch (e) { ld.close(); alertBox(/annulée/.test(e.message)
        ? 'Connexion Google non terminée.\n\nSi vous avez choisi votre compte et que l\'application est revenue sans demander d\'autorisation, la configuration Google du projet est incomplète : ID client Android (com.siteteam.app + empreinte SHA-1), Google Drive API activée, écran de consentement publié.\n\nSinon, réessayez et touchez « Continuer ».'
        : 'Connexion impossible : ' + (e.message || e)); }
    };
    let tab = 'new';
    $$('[data-tab]', s.el).forEach(b => b.onclick = () => { tab = b.dataset.tab; $$('[data-tab]', s.el).forEach(x => x.classList.toggle('on', x === b)); $$('[data-pane]', s.el).forEach(p => p.style.display = p.dataset.pane === tab ? '' : 'none'); });
    ($('[data-a=copy]', s.el)||{}).onclick = () => copy(script(key));
    ($('[data-a=ok]', s.el)||{}).onclick = async () => {
      const v = tab === 'new' ? $('[name=url]', s.el).value : $('[name=code]', s.el).value;
      const ld = loading('Connexion à Google Drive…');
      try { await connect(v, tab === 'new' ? key : ''); ld.close(); LS.del('pendingKey'); s.close(); toast('☁ Google Drive connecté ✓'); if (!App.project) renderHome(); }
      catch (e) { ld.close(); alertBox('Connexion impossible : ' + (e.message || e)); }
    };
  }

  return { DIRS: D, state: () => ({ ...st }), start, run, pauseForSpaceChange, schedule, enabled, hasDrive, direct, connectGoogle, disconnect, openSyncSettings, statusLine, cfg, buildPaths, pathFor, _call: call, _parse: parseCode, _script: script };
})();
