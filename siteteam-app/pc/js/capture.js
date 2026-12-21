// Capture universelle de pièces (Global Fix P2) — Photographier / Scanner / Galerie / Fichier, multipage, file durable.
// Partie « noyau » pure (testable sous Node) + partie interface (navigateur).
// Liens stables : organizationId, projectId, ouvrageId, moduleId, recordId, fieldId, attachmentId — jamais le numéro de ligne affiché.
(function (root, factory) {
  const m = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.Capture = m;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const MAX_BYTES = 25 * 1024 * 1024, MAX_PAGES = 60, MAX_TRIES = 6;
  const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];
  const EXT = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf' };

  // ---------- validation (côté client ; les règles Storage/Firestore restent l'autorité côté serveur) ----------
  function mimeOf(f) { const t = (f && f.type || '').toLowerCase(); if (ALLOWED.includes(t)) return t; const m = /\.([a-z0-9]+)$/i.exec(f && f.name || ''); return m && EXT[m[1].toLowerCase()] || t || ''; }
  function validate(f, o = {}) {
    if (!f) return { ok: false, why: 'fichier absent' };
    const mime = mimeOf(f), allowed = o.allowed || ALLOWED, max = o.maxBytes || MAX_BYTES;
    if (!allowed.includes(mime)) return { ok: false, why: 'type non autorisé (' + (mime || 'inconnu') + ')' };
    if (!(f.size > 0)) return { ok: false, why: 'fichier vide' };
    if (f.size > max) return { ok: false, why: 'fichier trop volumineux (' + Math.round(f.size / 1048576) + ' Mo, maximum ' + Math.round(max / 1048576) + ' Mo)' };
    return { ok: true, mime };
  }
  // contenu réel : un fichier renommé en .pdf / .jpg est refusé (signature)
  function sniff(bytes) {
    const b = bytes; if (!b || b.length < 4) return '';
    if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image/jpeg';
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'image/png';
    if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'application/pdf';
    if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b.length > 11 && b[8] === 0x57 && b[9] === 0x45) return 'image/webp';
    if (b.length > 11 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'image/heic';
    return '';
  }
  function sameFamily(declared, real) { return declared === real || (/heic|heif/.test(declared) && /heic|heif/.test(real)); }

  // ---------- liens stables ----------
  const SCOPE_KEYS = ['organizationId', 'projectId', 'ouvrageId', 'moduleId', 'recordId', 'fieldId'];
  function normScope(s) { const o = {}; for (const k of SCOPE_KEYS) o[k] = s && s[k] != null ? String(s[k]) : ''; return o; }
  function scopeKey(s) { const n = normScope(s); return SCOPE_KEYS.map(k => n[k]).join('|'); }
  async function sha256(buf) {
    const c = root.crypto && root.crypto.subtle; if (!c) return '';
    return Array.from(new Uint8Array(await c.digest('SHA-256', buf)), x => x.toString(16).padStart(2, '0')).join('');
  }
  function makeQueueRecord(scope, meta, o = {}) {
    const now = o.now || Date.now();
    return Object.assign({ id: meta.attachmentId, attachmentId: meta.attachmentId, fileId: meta.fileId || '' }, normScope(scope), {
      scopeKey: scopeKey(scope), uploadedBy: o.uploadedBy || '', createdAt: now, mimeType: meta.mimeType, size: meta.size, checksum: meta.checksum,
      pages: meta.pages || 1, syncStatus: 'pending', tries: 0, nextAt: now, lastError: '' });
  }

  // ---------- pages (multipage) ----------
  function movePage(list, from, to) { const a = list.slice(); if (from < 0 || from >= a.length || to < 0 || to >= a.length) return a; const [x] = a.splice(from, 1); a.splice(to, 0, x); return a; }
  function removePage(list, i) { return list.filter((_, k) => k !== i); }
  function addPages(list, more) { return list.concat(more).slice(0, MAX_PAGES); }

  // ---------- file : état d'envoi, reprise sans doublon, essais bornés ----------
  function backoff(tries) { return Math.min(30 * 60e3, 15e3 * Math.pow(2, Math.max(0, tries - 1))); }
  function dedup(queue, scope, checksum) { const k = scopeKey(scope); return queue.find(q => q.scopeKey === k && q.checksum && q.checksum === checksum) || null; }
  function resume(queue) { // au redémarrage : un envoi interrompu repart en « pending » (jamais recréé)
    return queue.map(q => q.syncStatus === 'sending' ? Object.assign({}, q, { syncStatus: 'pending' }) : q);
  }
  function due(queue, now) { return queue.filter(q => (q.syncStatus === 'pending' || q.syncStatus === 'retry') && (q.nextAt || 0) <= now); }
  function markFail(q, err, now) {
    const tries = (q.tries || 0) + 1, dead = tries >= MAX_TRIES;
    return Object.assign({}, q, { tries, syncStatus: dead ? 'failed' : 'retry', nextAt: dead ? 0 : now + backoff(tries), lastError: String(err && err.message || err || '').slice(0, 200) });
  }
  const markSent = (q) => Object.assign({}, q, { syncStatus: 'synced', lastError: '', nextAt: 0 });
  // état affichable à l'utilisateur d'après le fichier réellement envoyé (driveId / sref) — source de vérité = l'envoi existant
  function statusOf(q, fileRec) {
    if (fileRec && (fileRec.driveId || fileRec.sref)) return 'synced';
    if (!fileRec) return 'missing';
    return q.syncStatus === 'failed' ? 'failed' : (q.tries ? 'retry' : 'pending');
  }
  const LABEL = { synced: 'Envoyé', pending: 'En attente d\'envoi', retry: 'Nouvel essai', failed: 'Échec — réessayer', missing: 'Fichier manquant' };

  // ---------- garde de contexte : une pièce prise pour un enregistrement reste liée à CET enregistrement ----------
  // initial = portée figée à l'ouverture de la capture ; current = portée actuelle de l'écran (peut avoir changé : tri, autre projet).
  function guard(initial, current, canProject) {
    const a = normScope(initial), c = normScope(current || {});
    const moved = a.projectId !== c.projectId || a.organizationId !== c.organizationId;
    const allowed = typeof canProject === 'function' ? !!canProject(a.projectId) : true;
    return { scope: a, moved, allowed, reason: !allowed ? 'accès au projet d\'origine non autorisé' : moved ? 'le projet affiché a changé : la pièce reste liée au projet d\'origine' : '' };
  }

  // ---------- PDF multipage à partir d'images (pdf-lib déjà chargé à la demande par l'appli) ----------
  async function imagesToPdf(PDFLib, pages) {
    const doc = await PDFLib.PDFDocument.create();
    for (const p of pages) {
      const buf = await p.arrayBuffer(), b = new Uint8Array(buf, 0, 4), png = b[0] === 0x89;
      const img = png ? await doc.embedPng(buf) : await doc.embedJpg(buf);
      const s = Math.min(1, 842 / Math.max(img.width, img.height)), w = img.width * s, h = img.height * s;
      doc.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
    }
    return doc.save();
  }

  const core = { MAX_BYTES, MAX_PAGES, MAX_TRIES, ALLOWED, mimeOf, validate, sniff, sameFamily, normScope, scopeKey, sha256, makeQueueRecord, movePage, removePage, addPages, backoff, dedup, resume, due, markFail, markSent, statusOf, LABEL, guard, imagesToPdf };

  // ================= partie interface (navigateur) =================
  const doc = root.document;
  if (!doc || !doc.createElement) return core;
  const tick = () => new Promise(r => setTimeout(r, 0));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  async function entry(title) { // 4 entrées communes à tous les champs de pièces jointes
    return new Promise((resolve) => {
      let v = null;
      const s = sheet(`<div class="src-h"><b>${esc(title || 'Ajouter une pièce')}</b></div><div class="src-grid cap-4">
        <button data-v="cam"><span class="src-ic">${icon('camera')}</span><span>Photographier</span></button>
        <button data-v="scan"><span class="src-ic">${icon('image')}</span><span>Scanner</span></button>
        <button data-v="gal"><span class="src-ic">${icon('image')}</span><span>Galerie</span></button>
        <button data-v="file"><span class="src-ic"><svg class="i" viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg></span><span>Fichier</span></button></div>`, {});
      s.el.classList.add('src-sheet');
      s.el.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { v = b.dataset.v; s.close(); });
      s.onClose = () => resolve(v);
    });
  }

  // acquisition : retourne des File (images non rognées d'office ; PDF conservés tels quels)
  async function acquire(src, opts = {}) {
    const t0 = Date.now();
    if (src === 'file') return pickFiles({ accept: opts.accept || 'image/*,application/pdf', multiple: true });
    if (src === 'gal') return pickFiles({ accept: 'image/*', multiple: true });
    const files = await pickFiles({ accept: 'image/*', multiple: false, capture: true });
    if (!files.length && Date.now() - t0 < 700) typeof toast === 'function' && toast('Appareil photo indisponible (permission refusée ?). Utilisez Galerie ou Fichier.');
    if (src === 'scan' && files.length && typeof scanDocuments === 'function') { const sc = await scanDocuments(files); return sc || []; }
    return files;   // « Photographier » : la photo est gardée entière, jamais rognée de force
  }

  // revue multipage : réordonner / supprimer / ajouter / exporter en PDF. Retourne {pages:File[], pdf:boolean} ou null
  function review(pages, opts = {}) {
    return new Promise((resolve) => {
      let list = pages.slice(), pdf = list.length > 1 && !!opts.pdfDefault, done = false; const urls = [];
      const freeUrls = () => { while (urls.length) { try { URL.revokeObjectURL(urls.pop()); } catch (e) {} } };
      const s = sheet('<div class="cap-rev"></div>', { title: 'Pièce — ' + (opts.label || 'pages') });
      const host = s.el.querySelector('.cap-rev');
      const draw = () => {
        freeUrls();
        host.innerHTML = `<div class="cap-pages">${list.map((f, i) => { const isPdf = mimeOf(f) === 'application/pdf'; let u = ''; if (!isPdf) { u = URL.createObjectURL(f); urls.push(u); }
          return `<div class="cap-pg" data-i="${i}">${isPdf ? '<div class="cap-pdf">PDF</div>' : `<img src="${u}" alt="page ${i + 1}">`}<b>${i + 1}</b><div class="cap-act"><button data-a="up" ${i === 0 ? 'disabled' : ''} aria-label="Monter">↑</button><button data-a="dn" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Descendre">↓</button><button data-a="del" aria-label="Supprimer">✕</button></div></div>`; }).join('')}</div>
          ${list.length > 1 && list.every(f => mimeOf(f) !== 'application/pdf') ? `<label class="cap-opt"><input type="checkbox" data-a="pdf" ${pdf ? 'checked' : ''}> Regrouper en un seul PDF (${list.length} pages)</label>` : ''}
          <div class="btnrow"><button class="btn ghost" data-a="add">+ Page</button><button class="btn ghost" data-a="cancel">Annuler</button><button class="btn" data-a="ok" ${list.length ? '' : 'disabled'}>Enregistrer</button></div>`;
        host.querySelectorAll('.cap-pg').forEach(pg => { const i = +pg.dataset.i;
          pg.querySelector('[data-a=up]').onclick = () => { list = movePage(list, i, i - 1); draw(); };
          pg.querySelector('[data-a=dn]').onclick = () => { list = movePage(list, i, i + 1); draw(); };
          pg.querySelector('[data-a=del]').onclick = () => { list = removePage(list, i); draw(); }; });
        const c = host.querySelector('[data-a=pdf]'); if (c) c.onchange = () => { pdf = c.checked; };
        host.querySelector('[data-a=add]').onclick = async () => { const src = await entry('Ajouter une page'); if (!src) return; const more = await acquire(src, opts); list = addPages(list, more); draw(); };
        host.querySelector('[data-a=cancel]').onclick = () => s.close();
        host.querySelector('[data-a=ok]').onclick = () => { done = true; s.close(); };
      };
      s.onClose = () => { freeUrls(); resolve(done && list.length ? { pages: list, pdf } : null); };
      draw();
    });
  }

  // enregistrement atomique : fichier + enregistrement de file dans la même transaction locale
  async function commit(scope, files, o = {}) {
    const out = { saved: [], skipped: [], refused: [] }, queue = await DB.captureAll();
    for (const f of files) {
      const v = validate(f, o); if (!v.ok) { out.refused.push({ name: f.name, why: v.why }); continue; }
      const buf = await f.arrayBuffer(), real = sniff(new Uint8Array(buf, 0, Math.min(16, buf.byteLength)));
      if (!real || !sameFamily(v.mime, real)) { out.refused.push({ name: f.name, why: 'contenu incompatible avec le type annoncé' }); continue; }
      const checksum = await sha256(buf), twin = dedup(queue, scope, checksum);
      if (twin) { out.skipped.push({ name: f.name, attachmentId: twin.attachmentId }); continue; }
      const id = DB.uid(), sc = normScope(scope);
      const fileRec = { id, projectId: sc.projectId, blob: f, mime: real, name: f.name || ('piece-' + id + (real === 'application/pdf' ? '.pdf' : '.jpg')), role: o.role || (real === 'application/pdf' ? 'doc' : 'photo'), checksum, size: f.size, capture: { ...sc, attachmentId: id } };
      if (f._w) { fileRec.w = f._w; fileRec.h = f._h; }
      const q = makeQueueRecord(scope, { attachmentId: id, fileId: id, mimeType: real, size: f.size, checksum, pages: f._pages || 1 }, { uploadedBy: o.uploadedBy });
      await DB.captureCommit(fileRec, q); queue.push(q); out.saved.push({ attachmentId: id, fileId: id, name: fileRec.name });
    }
    return out;
  }

  // point d'entrée commun : Capture.add(scope, {title, label, getCurrentScope, canProject, uploadedBy})
  async function add(scope, o = {}) {
    const initial = normScope(scope);   // figé maintenant : tri du tableau / changement de projet pendant la prise ne changent rien
    const src = await entry(o.title); if (!src) return null;
    const got = await acquire(src, o); if (!got.length) return null;
    const rv = await review(got, o); if (!rv) return null;
    let files = rv.pages;
    if (rv.pdf && files.length > 1 && typeof needPdfLib === 'function') {
      try { const bytes = await imagesToPdf(await needPdfLib(), files); const pdf = new File([bytes], 'scan-' + Date.now() + '.pdf', { type: 'application/pdf' }); pdf._pages = files.length; files = [pdf]; }
      catch (e) { typeof toast === 'function' && toast('PDF impossible — pages enregistrées séparément'); }
    }
    const g = guard(initial, o.getCurrentScope ? o.getCurrentScope() : initial, o.canProject);
    if (!g.allowed) { typeof toast === 'function' && toast('Enregistrement refusé : ' + g.reason); return { saved: [], skipped: [], refused: files.map(f => ({ name: f.name, why: g.reason })) }; }
    if (g.moved) typeof toast === 'function' && toast(g.reason);
    const res = await commit(initial, files, o);
    if (res.refused.length) typeof toast === 'function' && toast('Refusé : ' + res.refused.map(r => r.name + ' — ' + r.why).join(' ; '));
    else if (res.skipped.length && !res.saved.length) typeof toast === 'function' && toast('Déjà enregistré (doublon ignoré)');
    else typeof toast === 'function' && toast(`✓ ${res.saved.length} pièce(s) enregistrée(s) — envoi en attente`);
    return res;
  }

  // au démarrage : les envois interrompus repartent, sans recréer de fichier
  async function resumeAll() {
    try { const q = await DB.captureAll(), r = resume(q); for (let i = 0; i < q.length; i++) if (r[i] !== q[i]) await DB.capturePut(r[i]); return r.length; } catch (e) { return 0; }
  }
  async function status(attachmentId) { const q = (await DB.captureAll()).find(x => x.attachmentId === attachmentId); if (!q) return null; const f = await DB.get('files', q.fileId); return statusOf(q, f); }

  // ---- liens stables pour TOUTES les pièces passant par saveImageFile / addPhotos (champs existants) ----
  const slug = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  function orgId() { try { return String(Team.ctxKey().split('|')[2] || ''); } catch (e) { return ''; } }
  // portée stable d'une pièce : identifiants d'enregistrement (jamais le numéro de ligne affiché)
  function scopeFor(projectId, x) {
    x = x || {}; const l = x.link || {};
    return normScope({ organizationId: l.organizationId || orgId(), projectId, ouvrageId: l.ouvrageId || x.ouvrageId || '', moduleId: l.moduleId || x.module || slug(String(x.source || '').split(/[·#]/)[0]) || 'general', recordId: l.recordId || x.local || '', fieldId: l.fieldId || x.phCat || x.role || 'photo' });
  }
  // enregistre dans la file l'enregistrement de lien d'un fichier DÉJÀ sauvegardé (idempotent : id = id du fichier)
  async function trackExisting(rec, o) {
    try {
      if (!rec || !rec.id || !rec.blob || !rec.capture) return null;
      if (await DB.captureGet(rec.id)) return null;
      const buf = await rec.blob.arrayBuffer(), mime = sniff(new Uint8Array(buf, 0, Math.min(16, buf.byteLength))) || rec.mime || rec.blob.type || '';
      const q = makeQueueRecord(rec.capture, { attachmentId: rec.id, fileId: rec.id, mimeType: mime, size: rec.blob.size, checksum: await sha256(buf), pages: 1 }, o || {});
      await DB.capturePut(q); return q;
    } catch (e) { return null; }
  }

  return Object.assign(core, { entry, acquire, review, commit, add, resumeAll, status, scopeFor, trackExisting });
});
