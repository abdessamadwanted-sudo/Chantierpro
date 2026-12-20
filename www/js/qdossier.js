/* SiteTeam — pièces qualité des tableaux historiques + générateur de dossiers (1.0.379)
 * Partie pure (testée sous Node) : états de pièces, collecte, bordereau XLSX, synthèse PDF, PDF compilé, scan → PDF.
 * Partie interface (navigateur) : gestionnaire de pièces par cellule, import / aperçu / téléchargement individuel et groupé,
 * contrôle des pièces, générateur de dossier ZIP avec progression, annulation et reprise. Aucun fichier simulé. */
(function (root, factory) {
  const Z = typeof module === 'object' && module.exports ? require('./qzip.js') : root.QZip;
  const api = factory(Z, root);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.QD = api;
})(typeof self !== 'undefined' ? self : this, function (QZip, root) {
  'use strict';
  const LABEL = { photo: 'Photo réserve', retour: 'Photo retour', croquis: 'Croquis', topo: 'Fiche Topo', impl: 'Implantation', labo: 'Fiche Labo', listing: 'Listing', pv: 'PV' };
  const ALLOWED = /^(application\/pdf|image\/(jpeg|png|webp|heic|heif|gif))$/i, EXT_OK = /\.(pdf|jpe?g|png|webp|heic|heif|gif)$/i;
  const MAX_FILE = 120 * 1024 * 1024;                      // par fichier
  const STATE_TXT = { absent: 'Absent', todo: 'À contrôler', ok: 'Complet', nc: 'Non conforme', na: 'N/A', part: 'Incomplet' };

  // ---------- États de pièces (aucun check vert sans contrôle autorisé ; remplacer une pièce invalide le contrôle) ----------
  const docIds = (r, k) => k === 'photo' ? [...(r.photoIds || []), ...(r.anomIds || [])] : k === 'retour' ? (r.retourIds || []) : k === 'croquis' ? (r.croquisId ? [r.croquisId] : []) : (r[k + 'Files'] || []);
  const docSig = ids => [...ids].sort().join(',');
  function docState(r, k) {
    const c = (r.ctl || {})[k] || {}, ids = docIds(r, k);
    if (c.state === 'na') return 'na';
    if (!ids.length) return 'absent';
    if (c.state === 'nc' && c.sig === docSig(ids)) return 'nc';
    if (c.state === 'ok' && c.sig === docSig(ids)) return 'ok';
    return 'todo';
  }
  const invalidated = (r, k) => { const c = (r.ctl || {})[k]; return !!(c && (c.state === 'ok' || c.state === 'nc') && c.sig !== docSig(docIds(r, k)) && docIds(r, k).length); };
  /** Contrôle d'une pièce : seul un utilisateur autorisé (niveau « valider ») peut poser ok / nc / na ; tout est tracé. */
  function setControl(r, k, state, { by = '', note = '', at = Date.now() } = {}) {
    r.ctl = r.ctl || {}; r.ctlHist = r.ctlHist || [];
    if (!state || state === 'todo') delete r.ctl[k]; else r.ctl[k] = { state, sig: docSig(docIds(r, k)), by, at, note };
    r.ctlHist.push({ k, state: state || 'todo', by, at, note }); if (r.ctlHist.length > 200) r.ctlHist = r.ctlHist.slice(-200);
    return r;
  }

  // ---------- Collecte « terminée / ouverte » (distincte du contrôle : terminé ≠ conforme) ----------
  const collState = (r, k) => { const c = (r.coll || {})[k]; return c && c.state === 'closed' ? { state: 'closed', by: c.by, at: c.at } : { state: 'open' }; };
  /** Terminer : refusé sans pièce (ni N/A justifié) ; tracé (auteur, date). */
  // 1.0.398 : « Terminé » sans pièce possible (sansPiece) — Labo / Topo / Listing cochés terminés sans PDF ; la pièce reste facultative
  function closeColl(r, k, { by = '', at = Date.now(), sansPiece = false } = {}) {
    const na = ((r.ctl || {})[k] || {}).state === 'na', none = !docIds(r, k).length;
    if (none && !na && !sansPiece) return { ok: false, why: 'Aucune pièce : ajoutez un fichier ou marquez N/A avant de terminer.' };
    if (collState(r, k).state === 'closed') return { ok: false, why: 'Déjà terminé.' };
    r.coll = r.coll || {}; r.collHist = r.collHist || [];
    r.coll[k] = { state: 'closed', by, at, ...(none && !na ? { sansPiece: true } : {}) }; r.collHist.push({ k, act: none && !na ? 'terminé (sans pièce)' : 'terminé', by, at }); if (r.collHist.length > 200) r.collHist = r.collHist.slice(-200);
    return { ok: true };
  }
  function reopenColl(r, k, { by = '', at = Date.now(), note = '' } = {}) {
    if (collState(r, k).state !== 'closed') return { ok: false, why: 'Déjà ouvert.' };
    r.coll = r.coll || {}; r.collHist = r.collHist || [];
    delete r.coll[k]; r.collHist.push({ k, act: 'réouvert', by, at, note }); if (r.collHist.length > 200) r.collHist = r.collHist.slice(-200);
    return { ok: true };
  }
  /** Topo terminé seulement si toutes les étapes requises sont terminées ou N/A. */
  /** Terminé (avec ou sans pièce) : compte comme reçu dans les statistiques et la complétude. */
  const isDone = (r, k) => collState(r, k).state === 'closed';
  const topoDone = (r, ks = ['impl', 'topo']) => ks.every(k => collState(r, k).state === 'closed' || ((r.ctl || {})[k] || {}).state === 'na');

  // ---------- Sous-types Topo / Labo (V7 phase 2) ----------
  // Additif et réversible : métadonnées par fichier dans r.docMeta[idFichier] et prélèvements dans r.prelev[id] ;
  // les anciennes versions ignorent ces champs, les fichiers existants restent « Fiche Topo » / « Fiche Labo » sans sous-type.
  const TOPO_SUBS = { '': 'Fiche Topo', coffrage: 'Implantation du coffrage', apres: 'Contrôle après coulage' };
  const AGES = { '7J': 7, '28J': 28 };
  const YMD = /^\d{4}-\d{2}-\d{2}$/;
  const validYmd = v => YMD.test(String(v || '')) && !isNaN(Date.parse(v + 'T00:00:00Z')) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
  const addDaysYmd = (v, n) => new Date(Date.parse(v + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const metaOf = (r, id) => ((r && r.docMeta) || {})[id] || {};
  /** Étiquette d'un fichier : Topo → sous-type ; Labo → « 7J / 28J · lot » ; sinon libellé de catégorie. */
  function subLabel(r, k, id) {
    const m = metaOf(r, id);
    if (k === 'topo') return TOPO_SUBS[m.sub] || TOPO_SUBS[''];
    if (k === 'labo') { const p = m.pid && (r.prelev || {})[m.pid]; return 'Fiche Labo' + (m.age && AGES[m.age] ? ' ' + m.age : '') + (p && p.lot ? ' · lot ' + p.lot : ''); }
    return LABEL[k];
  }
  /** Écrit les métadonnées d'un fichier (valeurs filtrées) ; patch vide → supprime. */
  function setMeta(r, id, patch) {
    r.docMeta = r.docMeta || {}; const m = Object.assign({}, r.docMeta[id] || {}), q = patch || {};
    if ('sub' in q) { if (q.sub && TOPO_SUBS[q.sub] && q.sub !== '') m.sub = q.sub; else delete m.sub; }
    if ('age' in q) { if (AGES[q.age]) m.age = q.age; else delete m.age; }
    if ('pid' in q) { if (q.pid && (r.prelev || {})[q.pid]) m.pid = q.pid; else delete m.pid; }
    if (Object.keys(m).length) r.docMeta[id] = m; else delete r.docMeta[id];
    return m;
  }
  /** Prélèvement béton : lot + date ; chaque prélèvement attend un résultat à 7 jours et à 28 jours. */
  function addPrelev(r, { lot = '', date = '', by = '', at = Date.now() } = {}) {
    lot = String(lot || '').trim().slice(0, 40); if (!validYmd(date)) return { ok: false, why: 'Date de prélèvement invalide (JJ/MM/AAAA).' };
    r.prelev = r.prelev || {}; const id = 'pl' + at.toString(36) + Math.random().toString(36).slice(2, 5);
    r.prelev[id] = { lot, date, by, at }; return { ok: true, id };
  }
  function removePrelev(r, id) {
    if (!(r.prelev || {})[id]) return { ok: false, why: 'Prélèvement introuvable.' };
    if (Object.values(r.docMeta || {}).some(m => m.pid === id)) return { ok: false, why: 'Des résultats sont rattachés à ce prélèvement : détachez-les d’abord.' };
    delete r.prelev[id]; return { ok: true };
  }
  /** Échéances : une ligne par prélèvement et par âge ; état Reçu / À venir / En retard (comparaison de dates ISO, fuseau choisi par l'appelant). */
  function laboRows(r, today) {
    const rows = [], ids = new Set(docIds(r, 'labo'));
    Object.entries(r.prelev || {}).sort((a, b) => String(a[1].date).localeCompare(String(b[1].date)) || a[0].localeCompare(b[0])).forEach(([pid, p]) => {
      Object.keys(AGES).forEach(age => {
        const due = addDaysYmd(p.date, AGES[age]), fid = Object.keys(r.docMeta || {}).find(id => ids.has(id) && r.docMeta[id].pid === pid && r.docMeta[id].age === age);
        rows.push({ pid, lot: p.lot || '', prelev: p.date, age, due, fileId: fid || null, state: fid ? 'recu' : (today && due < today ? 'retard' : 'avenir') });
      });
    });
    return rows;
  }
  const LABO_TXT = { recu: 'Reçu', avenir: 'À venir', retard: 'En retard' };

  // ---------- Collecte ----------
  async function loadFiles(ids, getFile) {
    const out = [];
    for (const id of ids) {
      let rec = null; try { rec = await getFile(id); } catch (e) { rec = null; }
      if (!rec) out.push({ id, name: 'introuvable', reason: 'Fichier introuvable dans la base du téléphone' });
      else if (!rec.blob) out.push({ id, name: rec.name || 'fichier', mime: rec.mime, reason: 'Fichier libéré du téléphone (copie Drive uniquement)', author: rec.author, at: rec.at });
      else out.push({ id, name: rec.name || (rec.blob.type && rec.blob.type.includes('pdf') ? 'document.pdf' : 'image.jpg'), mime: rec.mime || rec.blob.type, blob: rec.blob, sha256: rec.sha256, author: rec.author, at: rec.at });
    }
    return out;
  }
  /** days : documents « receptions » ; filter(row, day) → booléen ; retourne les items attendus par QZip.buildDossier */
  async function collect(days, { getFile, filter = () => true, statusLabel = (r) => r.status, withPv = true } = {}) {
    const items = [];
    for (const d of [...days].sort((a, b) => String(a.date).localeCompare(String(b.date)))) {
      for (const r of d.rows || []) {
        if (!r.element || !filter(r, d)) continue;
        const docs = {};
        for (const k of Object.keys(LABEL)) { const ids = docIds(r, k); docs[k] = { state: docState(r, k), files: await loadFiles(ids, getFile) }; }
        items.push({ id: r.id, date: d.date, zone: r.zone, niv: r.niv, partie: r.partie || '', counts: { photos: (r.photoIds || []).length, reserves: (r.anomIds || []).length, retours: (r.retourIds || []).length, croquis: r.croquisId ? 1 : 0 }, element: r.element, status: statusLabel(r, d), obs: r.obs || '', classe: r.classe || '', hist: [...(r.ctlHist || []), ...(r.stHist || [])], ctl: r.ctl || {}, meta: r.docMeta || {}, prelev: r.prelev || {}, type: d.type, rawStatus: r.status, rep: !!(r.repFrom || r.report), resp: r.resp || '', dayId: d.id, step: d.type === 'Bétonnage' ? 'Bétonnage' : 'Réception ferraillage', lot: r.lot || '', docs });
      }
      if (withPv && ((d.pvIds && d.pvIds.length) || d.pvPdfId)) {
        const ids = [...(d.pvPdfId ? [d.pvPdfId] : []), ...(d.pvIds || [])];
        items.push({ id: 'pv-' + d.id, date: d.date, zone: '', niv: '', element: 'PV du jour ' + d.date, step: d.type === 'Bétonnage' ? 'Bétonnage' : 'Réception ferraillage', status: '', obs: '', docs: { pv: { state: 'todo', files: await loadFiles(ids, getFile) } } });
      }
    }
    return items;
  }

  // ---------- Sorties : XLSX, PDF synthèse, PDF compilé, scan ----------
  function toXlsx(bord, cols, fflate, GenUI) {
    const num = cols.indexOf('Taille (octets)');
    const rows = bord.map(r => r.map((v, i) => i === num && v !== '' && v != null ? Number(v) : (v == null ? '' : v)));
    return GenUI.toXlsx([{ name: 'Bordereau', columns: cols, rows }], fflate);
  }
  const lat = s => String(s == null ? '' : s).replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\xff]/g, '?');
  function pdfSummary(man, jsPDF) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' }), W = 210, M = 12; let y = 16;
    const need = h => { if (y + h > 285) { doc.addPage(); y = 16; } };
    const line = (t, size = 9, bold = false, gap = 5) => { need(gap); doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.text(doc.splitTextToSize(lat(t), W - 2 * M), M, y); y += gap; };
    line('Dossier qualite - synthese', 16, true, 9); line(man.projet || '', 11, true, 6);
    line(`Genere le ${new Date(man.genereLe).toLocaleString('fr-FR')} - ${man.ouvrages} ouvrage(s) - ${man.pieces} piece(s) - ${man.absentesOuInaccessibles} absente(s) ou inaccessible(s)`, 9, false, 8);
    const by = new Map(); for (const p of man.pieces_detail) { const k = `${p.zone || '-'}|${p.niveau || '-'}|${p.ouvrage}`; (by.get(k) || by.set(k, []).get(k)).push(p); }
    line('Pieces par ouvrage', 11, true, 6);
    for (const [k, ps] of by) {
      const [z, n, o] = k.split('|'); need(8); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.text(lat(`Zone ${z} / ${n} / ${o}`), M, y); y += 4.5;
      const cats = new Map(); ps.forEach(p => cats.set(p.categorie, (cats.get(p.categorie) || 0) + 1));
      line([...cats].map(([c, q]) => `${c} x${q} (${ps.find(p => p.categorie === c).etat})`).join(' ; '), 8, false, 5);
    }
    if (man.manquants.length) { y += 3; line('Pieces absentes ou inaccessibles (aucun justificatif genere)', 11, true, 6); man.manquants.forEach(m => line(`${m.zone ? 'Zone ' + m.zone + ' / ' : ''}${m.niv ? m.niv + ' / ' : ''}${m.ouvrage || ''} - ${m.cat}${m.fichier ? ' (' + m.fichier + ')' : ''} : ${m.raison}`, 8, false, 4.4)); }
    y += 4; line('Empreintes SHA-256 de chaque piece : voir 00_Manifeste.json', 8, false, 5);
    return new Uint8Array(doc.output('arraybuffer'));
  }
  /** PDF compilé : PDF copiés tels quels, images (JPEG/PNG) posées sur une page A4 ; les fichiers illisibles sont listés dans onSkip */
  async function pdfCompile(entries, PDFLib, { onSkip, maxBytes = 200 * 1024 * 1024 } = {}) {
    const out = await PDFLib.PDFDocument.create(); let total = 0, n = 0;
    for (const e of entries) {
      if (!e.blob) continue; total += e.blob.size; if (total > maxBytes) { onSkip && onSkip(e.path, 'PDF compilé limité à ' + Math.round(maxBytes / 1048576) + ' Mo : pièces suivantes non incluses'); break; }
      const bytes = new Uint8Array(await e.blob.arrayBuffer()), name = e.path.split('/').pop();
      try {
        if (/\.pdf$/i.test(e.path)) { const src = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true }); (await out.copyPages(src, src.getPageIndices())).forEach(p => out.addPage(p)); n++; }
        else if (/\.(jpe?g|png)$/i.test(e.path)) {
          const img = /\.png$/i.test(e.path) ? await out.embedPng(bytes) : await out.embedJpg(bytes), pg = out.addPage([595.28, 841.89]), s = Math.min(535 / img.width, 760 / img.height, 1.5);
          pg.drawImage(img, { x: (595.28 - img.width * s) / 2, y: 40 + (760 - img.height * s) / 2, width: img.width * s, height: img.height * s });
          try { pg.drawText(name.slice(0, 90).replace(/[^\x20-\x7e]/g, '?'), { x: 30, y: 20, size: 7 }); } catch (x) { /* police */ } n++;
        }
      } catch (err) { onSkip && onSkip(e.path, String(err.message || err)); }
    }
    return n ? new Uint8Array(await out.save()) : null;
  }
  /** Scan multipage : chaque page JPEG est insérée sans réencodage ; les autres formats passent par toJpeg(blob) */
  async function imagesToPdf(files, PDFLib, toJpeg) {
    const out = await PDFLib.PDFDocument.create();
    for (const f of files) {
      let bytes = new Uint8Array(await f.arrayBuffer()), img;
      const isJpg = bytes[0] === 0xff && bytes[1] === 0xd8, isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
      if (isJpg) img = await out.embedJpg(bytes); else if (isPng) img = await out.embedPng(bytes);
      else { if (!toJpeg) throw new Error('Format image non pris en charge'); img = await out.embedJpg(new Uint8Array(await (await toJpeg(f)).arrayBuffer())); }
      const land = img.width > img.height, W = land ? 841.89 : 595.28, H = land ? 595.28 : 841.89, s = Math.min((W - 20) / img.width, (H - 20) / img.height, 4);
      out.addPage([W, H]).drawImage(img, { x: (W - img.width * s) / 2, y: (H - img.height * s) / 2, width: img.width * s, height: img.height * s });
    }
    return new Uint8Array(await out.save());
  }
  /** Nom affichable : jamais l'adresse e-mail complète (partie avant @, points → espaces, majuscule). */
  const displayAuthor = (a) => { a = String(a || '').trim(); if (!a.includes('@')) return a; const n = a.split('@')[0].replace(/[._-]+/g, ' ').replace(/\d+$/, '').trim(); return n ? n.replace(/(^|\s)(\S)/g, (m, b, c) => b + c.toUpperCase()) : a; };
  const human = n => n >= 1048576 ? (n / 1048576).toFixed(n >= 1e7 ? 0 : 1) + ' Mo' : n >= 1024 ? Math.round(n / 1024) + ' Ko' : n + ' o';
  const checkImport = f => {
    if (!f || !f.size) return 'fichier vide';
    if (!(ALLOWED.test(f.type || '') || (!f.type && EXT_OK.test(f.name || '')))) return 'type non accepté (PDF ou image uniquement)';
    if (f.size > MAX_FILE) return 'trop volumineux (max ' + human(MAX_FILE) + ')';
    return null;
  };
  const core = { isDone, TOPO_SUBS, AGES, LABO_TXT, subLabel, setMeta, metaOf, addPrelev, removePrelev, laboRows, validYmd, addDaysYmd, collState, closeColl, reopenColl, topoDone, displayAuthor, LABEL, STATE_TXT, docIds, docSig, docState, invalidated, setControl, collect, loadFiles, toXlsx, pdfSummary, pdfCompile, imagesToPdf, human, checkImport, MAX_FILE };

  if (!(root && root.document)) return core;
  // =====================================================  INTERFACE (navigateur / Android)  =====================================================
  const $q = (s, el) => (el || document).querySelector(s);
  const g = n => root[n] !== undefined ? root[n] : undefined;
  const lvl = () => { try { return typeof Team !== 'undefined' && Team.lvl ? Team.lvl('reception') : 4; } catch (e) { return 4; } };
  const who = () => { try { const m = (typeof Team !== 'undefined' && Team.ready && Team.ready() && Team.me && Team.me()) || {}; return m.name || ((root.firebase && firebase.auth().currentUser) || {}).email || 'Moi'; } catch (e) { return 'Moi'; } };
  const E = s => (typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])));
  const stamp = () => new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const fname = s => QZip.safe(s, 100).replace(/\s+/g, '_');

  // --- progression, annulation, erreurs, reprise ---
  function progress(title) {
    const el = document.createElement('div'); el.className = 'qd-prog';
    el.innerHTML = `<div class="qd-pbox"><b>${E(title)}</b><div class="qd-bar"><i style="width:0%"></i></div><small class="qd-ptxt">Préparation…</small><button class="btn ghost small" data-c>Annuler</button></div>`;
    document.body.appendChild(el); const ac = new AbortController(); let closed = false;
    $q('[data-c]', el).onclick = () => { ac.abort(); $q('.qd-ptxt', el).textContent = 'Annulation…'; };
    return { signal: ac.signal, set(frac, txt) { if (closed) return; $q('.qd-bar i', el).style.width = Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%'; if (txt) $q('.qd-ptxt', el).textContent = txt; }, close() { closed = true; el.remove(); } };
  }
  // --- livraison réelle : fichier écrit par tranches (mémoire bornée) puis partage Android, ou téléchargement navigateur ---
  const P = () => (root.Capacitor && root.Capacitor.Plugins) || {};
  const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  const CH = 3 * 524288;                                     // 1,5 Mo, multiple de 3 : base64 concaténable
  async function cleanup() { const p = P(); if (!p.Filesystem) return; try { const l = await p.Filesystem.readdir({ path: '', directory: 'CACHE' }); for (const f of l.files || []) if (/^qd_/.test(f.name || f)) await p.Filesystem.deleteFile({ path: f.name || f, directory: 'CACHE' }).catch(() => {}); } catch (e) { /* rien à nettoyer */ } }
  async function deliver(blob, name, { title, signal, keep } = {}) {
    const p = P(); name = fname(name);
    if (p.Filesystem && p.Share) {
      const path = 'qd_' + Date.now().toString(36) + '_' + name;
      try {
        for (let o = 0; o < Math.max(blob.size, 1); o += CH) {
          if (signal && signal.aborted) throw QZip.abortError();
          const data = await b64(blob.slice(o, Math.min(blob.size, o + CH)));
          if (o === 0) await p.Filesystem.writeFile({ path, data, directory: 'CACHE' }); else await p.Filesystem.appendFile({ path, data, directory: 'CACHE' });
        }
        const st = await p.Filesystem.stat({ path, directory: 'CACHE' }).catch(() => null);
        if (st && st.size != null && +st.size !== blob.size) throw new Error(`Écriture incomplète (${st.size} / ${blob.size} octets)`);
        const { uri } = await p.Filesystem.getUri({ path, directory: 'CACHE' });
        try { await p.Share.share({ title: title || name, files: [uri], dialogTitle: 'Enregistrer ou envoyer' }); }
        catch (e) { if (/cancel/i.test(String(e && e.message))) return { ok: false, canceled: true }; throw e; }
        return { ok: true, via: 'share' };
      } finally { if (!keep) setTimeout(() => p.Filesystem.deleteFile({ path, directory: 'CACHE' }).catch(() => {}), 120000); }
    }
    const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
    return { ok: true, via: 'download' };
  }
  const report = (res, name) => res.canceled ? toast('Partage annulé — rien n’a été enregistré') : toast(res.via === 'share' ? `${name} prêt : choisissez où l’enregistrer ou l’envoyer` : `${name} téléchargé`);
  async function guarded(title, fn, retry) {
    const pr = progress(title);
    try { return await fn(pr); }
    catch (e) {
      if (e && (e.name === 'AbortError' || e.code === 'ABORT')) { toast('Opération annulée — aucun fichier créé'); return null; }
      if (e && e.code === 'EMPTY') { await alertBox('Aucune pièce à exporter.\n' + (e.missing && e.missing.length ? e.missing.slice(0, 8).map(m => `• ${m.cat} (${m.ouvrage || ''}) : ${m.raison}`).join('\n') : 'Ajoutez des pièces dans le tableau.')); return null; }
      console.warn('qdossier', e);
      if (retry && await confirmBox('Échec : ' + (e.message || e) + '\nRéessayer ?', 'Réessayer')) return guarded(title, fn, retry);
      return null;
    } finally { pr.close(); }
  }
  const getFile = id => DB.get('files', id);
  const needJsPdf = async () => { if (!(root.jspdf && root.jspdf.jsPDF)) await loadScript('vendor/jspdf.umd.min.js'); return root.jspdf.jsPDF; };
  const needFflate = async () => { if (!root.fflate) await loadScript('vendor/fflate.min.js'); return root.fflate; };
  const needGenUI = async () => { if (!root.SiteTeamGenUI) { await loadScript('js/ai-agent-nlu.js').catch(() => {}); await loadScript('js/ai-genui.js'); } return root.SiteTeamGenUI; };
  const needPdfLibQ = async () => { if (!root.PDFLib) await loadScript('lib/pdf-lib.min.js'); if (!root.PDFLib) throw new Error('Module PDF non disponible'); return root.PDFLib; };
  const toJpeg = f => new Promise((res, rej) => { const im = new Image(), u = URL.createObjectURL(f); im.onload = () => { const s = Math.min(1, 2400 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); c.toBlob(b => { URL.revokeObjectURL(u); b ? res(b) : rej(new Error('Conversion impossible')); }, 'image/jpeg', 0.9); }; im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Image illisible')); }; im.src = u; });

  // --- téléchargement individuel / groupé ---
  async function saveOne(rec) {
    if (!rec || !rec.blob) return alertBox('Ce fichier n’est pas disponible sur ce téléphone (libéré vers Drive). Connectez-vous puis réessayez.');
    const res = await guarded('Préparation du fichier', async pr => { pr.set(0.3, rec.name); const r = await deliver(rec.blob, rec.name || 'fichier', { signal: pr.signal }); pr.set(1); return r; }, true);
    if (res) report(res, rec.name || 'Fichier');
  }
  async function saveMany(recs, zipName) {
    const ok = recs.filter(r => r && r.blob); if (!ok.length) return alertBox('Aucun fichier disponible sur ce téléphone.');
    const res = await guarded('Création du ZIP', async pr => {
      const used = new Set(), entries = ok.map((r, i) => ({ path: QZip.uniquePath(used, QZip.safe((r.name || `fichier_${i + 1}.${QZip.extOf('', r.mime)}`), 100)), blob: r.blob }));
      const z = await QZip.zip(entries, { signal: pr.signal, onProgress: o => pr.set(o.done / Math.max(1, o.total), QZip.safe(o.path.split('/').pop(), 30)) });
      return deliver(z.blob, zipName + '.zip', { signal: pr.signal });
    }, true);
    if (res) report(res, zipName + '.zip');
  }

  // --- gestionnaire de pièces d'une cellule ---
  async function manage(day, r, k, { save, refresh, K, readOnly = false } = {}) {
    // readOnly : Quality Collaboration — catégorie réservée à un autre rôle de la mission (consultation seulement)
    const lab = (k === 'photo' || k === 'retour') && typeof photoLabels === 'function' ? photoLabels(K || 'Ferraillage')[k === 'photo' ? 0 : 1] : LABEL[k], can = !readOnly && lvl() >= 2, validator = !readOnly && lvl() >= 3;
    const field = k === 'photo' ? 'photoIds' : k === 'retour' ? 'retourIds' : k + 'Files';
    const ids = () => k === 'croquis' ? (r.croquisId ? [r.croquisId] : []) : (r[field] = r[field] || []);
    const setIds = a => { if (k === 'croquis') r.croquisId = a[0] || null; else r[field] = a; };
    const s = sheet('<div class="qd-m"></div>', { title: `${lab} · ${r.element || ''}` });
    const box = $q('.qd-m', s.el); let busy = false;
    const persist = async () => { await save(); refresh && refresh(); };
    const laboSel = (f, i) => { const m = metaOf(r, f.id), pl = Object.entries(r.prelev || {}); return `<span class="qd-ls"><select class="qd-sel" data-pid="${i}" aria-label="Prélèvement"><option value="">Prélèvement…</option>${pl.map(([id, p]) => `<option value="${E(id)}" ${m.pid === id ? 'selected' : ''}>${E((p.lot ? 'Lot ' + p.lot + ' · ' : '') + frD(p.date))}</option>`).join('')}</select><select class="qd-sel" data-age="${i}" aria-label="Âge du résultat"><option value="">Âge…</option>${Object.keys(AGES).map(a => `<option ${m.age === a ? 'selected' : ''}>${a}</option>`).join('')}</select></span>`; };
    const frD = v => String(v || '').split('-').reverse().join('/');
    const laboPanel = closed => { const rows = laboRows(r, todayYmd()); return `<div class="qd-pl"><b>Prélèvements béton</b>${rows.length ? `<div class="qd-plr">${rows.map(x => `<div class="qd-pr qd-pr-${x.state}"><span>${E(x.lot ? 'Lot ' + x.lot : 'Sans lot')} · prél. ${frD(x.prelev)}</span><span><b>${x.age}</b> · échéance ${frD(x.due)}</span><span class="qd-pt">${E(LABO_TXT[x.state])}</span></div>`).join('')}</div>` : '<small class="qd-hint">Aucun prélèvement : ajoutez-en un pour suivre les résultats à 7 et 28 jours.</small>'}${can && !closed ? '<button class="btn ghost small" data-a="addpl">+ Prélèvement</button>' : ''}${can && !closed && Object.keys(r.prelev || {}).length ? '<button class="btn ghost small" data-a="rmpl">− Retirer un prélèvement</button>' : ''}</div>`; };
    const todayYmd = () => (root.QR ? root.QR.casaToday() : new Date().toISOString().slice(0, 10));
    async function draw() {
      const recs = (await loadFiles(ids(), getFile)), st = docState(r, k), inv = invalidated(r, k), c = (r.ctl || {})[k], coll = collState(r, k), closed = coll.state === 'closed';
      const tick = !readOnly && (can || lvl() >= 2);   // 1.0.402 : la case « Terminé » remplace la barre « Collecte ouverte / Terminer » (toutes catégories)
      box.innerHTML = (tick ? `<label class="qd-done ${closed ? 'on' : ''}"><input type="checkbox" data-a="done" ${closed ? 'checked' : ''}><span><b>Terminé</b><small>${closed ? (coll.sansPiece ? 'sans pièce jointe' : 'avec pièce(s)') + (coll.by ? ' · ' + E(displayAuthor(coll.by)) : '') + (coll.at ? ' · ' + new Date(coll.at).toLocaleDateString('fr-FR') : '') : 'Cochez sans charger de PDF ; la pièce (PDF ou photo) reste possible'}</small></span></label>` : '') + `<div class="qd-st qd-${st}">${E(STATE_TXT[st])}${inv ? ' — pièce modifiée : à recontrôler' : ''}${c && c.by && (st === 'ok' || st === 'nc') ? `<small> · ${E(c.by)} · ${new Date(c.at).toLocaleDateString('fr-FR')}${c.note ? ' · ' + E(c.note) : ''}</small>` : ''}</div>
        ${!tick && closed ? `<div class="qd-coll qd-coll-closed"><span>🔒 Terminé${coll.by ? ' · ' + E(displayAuthor(coll.by)) : ''}</span></div>` : ''}
        ${closed ? '<small class="qd-hint">Terminé ne signifie pas conforme. Décochez « Terminé » pour ajouter ou retirer une pièce.</small>' : ''}
        ${can && !closed ? `<div class="qd-tools"><button class="btn small" data-a="add">${icon('upload')} Importer</button><button class="btn small" data-a="cam">${icon('camera')} Photo</button><button class="btn small" data-a="scan">${icon('pdf')} Scanner (PDF)</button></div>` : ''}
        ${k === 'labo' ? laboPanel(closed) : ''}
        <div class="qd-list">${recs.length ? recs.map((f, i) => `<div class="qd-f ${f.blob ? '' : 'qd-miss'}" data-i="${i}">
          <div class="qd-fr"><span class="qd-th">${f.blob && /^image\//.test(f.mime || '') ? `<img alt="" src="${BlobURL.get(f.id, f.blob)}">` : `<b>${/pdf/i.test(f.mime || f.name || '') ? 'PDF' : '·'}</b>`}</span>
          <span class="qd-fn"><b class="qd-nm" data-nm="${i}" role="button" tabindex="0" aria-expanded="false" title="${E(f.name)}">${E(f.name)}</b>${f.blob ? `<small class="qd-m1">${human(f.blob.size)}${f.at ? ' · ' + new Date(f.at).toLocaleDateString('fr-FR') : ''}</small>${f.author ? `<small class="qd-m2">${E(displayAuthor(f.author))}</small>` : ''}` : `<small class="qd-m1">${E(f.reason)}</small>`}${(k === 'topo' || k === 'labo') ? `<small class="qd-sub">${E(subLabel(r, k, f.id))}</small>` : ''}${can && !closed && k === 'topo' ? `<select class="qd-sel" data-sub="${i}" aria-label="Sous-type de la fiche">${Object.entries(TOPO_SUBS).map(([v, l]) => `<option value="${v}" ${(metaOf(r, f.id).sub || '') === v ? 'selected' : ''}>${E(l)}</option>`).join('')}</select>` : ''}${can && !closed && k === 'labo' ? laboSel(f, i) : ''}</span></div>
          <div class="qd-a">${f.blob ? `<button class="iconbtn sm" data-o="${i}" title="Aperçu" aria-label="Aperçu">${icon('eye')}</button><button class="iconbtn sm" data-d="${i}" title="Télécharger l’original" aria-label="Télécharger">⬇</button>` : ''}${can && !closed ? `<button class="iconbtn sm" data-x="${i}" title="Supprimer" aria-label="Supprimer">${icon('trash')}</button>` : ''}</div></div>`).join('') : '<div class="empty">Aucune pièce</div>'}</div>
        ${recs.filter(f => f.blob).length > 1 ? `<div class="qd-tools"><button class="btn ghost small" data-a="all">⬇ Tout télécharger (ZIP)</button></div>` : ''}
        ${validator && recs.length ? `<div class="qd-ctl"><small>Contrôle (autorisé) :</small><button class="btn small" data-c="ok">✓ Conforme</button><button class="btn ghost small" data-c="nc">⚠ Non conforme</button><button class="btn ghost small" data-c="na">N/A</button><button class="btn ghost small" data-c="todo">↺ À contrôler</button></div>` : ''}
        ${!validator && recs.length ? '<small class="qd-hint">Le contrôle (coche verte) est réservé aux personnes autorisées.</small>' : ''}
        ${validator && !recs.length ? `<div class="qd-ctl"><button class="btn ghost small" data-c="na">Marquer N/A</button>${st === 'na' ? '<button class="btn ghost small" data-c="todo">Retirer N/A</button>' : ''}</div>` : ''}`;
      const by = (sel, fn) => box.querySelectorAll(sel).forEach(b => b.onclick = () => fn(b));
      by('[data-nm]', b => { const o = b.classList.toggle('open'); b.setAttribute('aria-expanded', o ? 'true' : 'false'); });
      box.querySelectorAll('[data-nm]').forEach(b => b.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.click(); } });
      { const cb = box.querySelector('[data-a=done]'); if (cb) cb.onchange = async () => {
        const keys = k === 'topo' ? ['topo', 'impl'] : [k];   // Topo coché = les étapes topo (implantation comprise) terminées
        if (cb.checked) { for (const kk of keys) if (collState(r, kk).state !== 'closed') closeColl(r, kk, { by: who(), sansPiece: true }); toast('Terminé ✓'); }
        else { for (const kk of keys) if (collState(r, kk).state === 'closed') reopenColl(r, kk, { by: who(), note: 'case décochée' }); toast('Rouvert'); }
        await persist(); draw(); }; }
      by('[data-a=finish]', async () => {
        const res0 = closeColl(JSON.parse(JSON.stringify(r)), k, { by: who() }); if (!res0.ok) return toast(res0.why);
        if (!await confirmBox(`Terminer « ${lab} » pour cet ouvrage ? Les pièces ne pourront plus être ajoutées ni retirées sans réouverture.`, 'Terminer')) return;
        const res = closeColl(r, k, { by: who() }); if (!res.ok) return toast(res.why); await persist(); toast('Collecte terminée ✓'); draw(); });
      by('[data-a=reopen]', async () => {
        if (!await confirmBox('Réouvrir la collecte ? La réouverture est enregistrée (auteur et date).', 'Réouvrir')) return;
        const res = reopenColl(r, k, { by: who() }); if (!res.ok) return toast(res.why); await persist(); toast('Collecte réouverte'); draw(); });
      by('[data-o]', async b => { const f = recs[+b.dataset.o]; if (f.blob) openFileRecord({ id: f.id, blob: f.blob, name: f.name, mime: f.mime }, f.name); });
      by('[data-d]', async b => saveOne(recs[+b.dataset.d]));
      by('[data-x]', async b => { if (collState(r, k).state === 'closed') return toast('Collecte terminée : réouvrez pour retirer une pièce'); const f = recs[+b.dataset.x]; if (!await confirmBox(`Supprimer « ${f.name} » ?`, 'Supprimer')) return; setIds(ids().filter(x => x !== f.id)); setMeta(r, f.id, { sub: '', age: '', pid: '' }); await DB.del('files', f.id).catch(() => {}); await persist(); draw(); });
      box.querySelectorAll('[data-sub]').forEach(el => el.onchange = async () => { const f = recs[+el.dataset.sub]; setMeta(r, f.id, { sub: el.value }); await persist(); draw(); });
      box.querySelectorAll('[data-pid]').forEach(el => el.onchange = async () => { const f = recs[+el.dataset.pid]; setMeta(r, f.id, { pid: el.value }); await persist(); draw(); });
      box.querySelectorAll('[data-age]').forEach(el => el.onchange = async () => { const f = recs[+el.dataset.age]; setMeta(r, f.id, { age: el.value }); await persist(); draw(); });
      by('[data-a=addpl]', async () => { const vals = await formSheet('Nouveau prélèvement', [{ name: 'lot', label: 'Lot / n° de gâchée', value: '' }, { name: 'date', label: 'Date du prélèvement', type: 'date', value: todayYmd() }], { okLabel: 'Ajouter' }); if (!vals) return; const res = addPrelev(r, { lot: vals.lot, date: vals.date, by: who() }); if (!res.ok) return toast(res.why); await persist(); toast('Prélèvement ajouté ✓'); draw(); });
      by('[data-a=rmpl]', async () => { const list = Object.entries(r.prelev || {}); const pick = await menu('Retirer quel prélèvement ?', list.map(([id, p]) => ({ label: (p.lot ? 'Lot ' + p.lot + ' · ' : '') + frD(p.date), value: id })).concat([{ label: 'Annuler', value: '' }])); if (!pick) return; const res = removePrelev(r, pick); if (!res.ok) return toast(res.why); await persist(); draw(); });
      by('[data-a=all]', () => saveMany(recs, fname(`${lab}_${r.element || 'ouvrage'}_${stamp()}`)));
      by('[data-c]', async b => { const v = b.dataset.c; if (lvl() < 3) return toast('Contrôle réservé aux personnes autorisées'); let note = ''; if (v === 'nc') { const x = await formSheet('Motif de non-conformité', [{ name: 'n', label: 'Motif', value: '' }], { okLabel: 'Enregistrer' }); if (!x) return; note = x.n || ''; } setControl(r, k, v, { by: who(), note }); await persist(); draw(); });
      by('[data-a=add]', () => importFiles(false)); by('[data-a=cam]', () => importFiles(true)); by('[data-a=scan]', scan);
    }
    async function addRecs(files) {
      const bad = []; let n = 0;
      for (const f of files) {
        const why = checkImport(f); if (why) { bad.push(`${f.name || 'fichier'} : ${why}`); continue; }
        const dg = await QZip.digest(f, { sha: true });
        const rec = await DB.put('files', { projectId: day.projectId, blob: f, mime: f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : ''), role: 'recdoc', name: f.name || (lab + '.pdf'), size: f.size, sha256: dg.sha256, author: who(), at: Date.now(), rev: ids().length + 1 });
        setIds([...ids(), rec.id]); n++;
      }
      if (n) await persist(); if (bad.length) await alertBox('Fichier(s) refusé(s) :\n' + bad.join('\n')); if (n) toast(`${lab} : ${n} fichier${n > 1 ? 's' : ''} ajouté${n > 1 ? 's' : ''} ✓`); draw();
    }
    async function importFiles(cam) { if (busy || lvl() < 2 || collState(r, k).state === 'closed') return; busy = true; try { const f = await pickFiles(cam ? { accept: 'image/*', multiple: true, capture: true } : { accept: 'application/pdf,image/*', multiple: true }); if (f.length) await addRecs(f); } finally { busy = false; } }
    async function scan() {
      if (busy || lvl() < 2 || collState(r, k).state === 'closed') return; busy = true;
      try {
        const pages = [];
        for (;;) {
          const f = await pickFiles({ accept: 'image/*', multiple: false, capture: true }); if (!f.length) break; pages.push(f[0]);
          const more = await menu(`${pages.length} page${pages.length > 1 ? 's' : ''} scannée${pages.length > 1 ? 's' : ''}`, [{ label: 'Page suivante', icon: 'camera', value: 'more' }, { label: 'Terminer et créer le PDF', icon: 'check', value: 'done' }, { label: 'Annuler le scan', icon: 'trash', danger: true, value: 'cancel' }]);
          if (more === 'cancel' || more == null) { pages.length = 0; break; } if (more === 'done') break;
        }
        if (!pages.length) return;
        if (typeof scanDocuments === 'function') { try { const sc = await scanDocuments(pages); if (!sc || !sc.length) return; pages.length = 0; sc.forEach(x => pages.push(x)); } catch (e) { console.warn('scan', e); } }   // moteur de scan existant : détection des coins, recadrage
        const pdf = await guarded('Création du PDF', async pr => { pr.set(0.4, 'Assemblage des pages'); const PL = await needPdfLibQ(); return imagesToPdf(pages, PL, toJpeg); }, true);
        if (pdf) await addRecs([new File([pdf], `Scan_${fname(lab)}_${stamp()}_${String(ids().length + 1).padStart(2, '0')}.pdf`, { type: 'application/pdf' })]);
      } finally { busy = false; }
    }
    s.onClose = () => { refresh && refresh(); };
    draw();
  }

  // --- générateur de dossier qualité ---
  async function generate(p, days, opt) {
    const items = await collect(days, { getFile, filter: opt.filter, statusLabel: (r, d) => (typeof stLabel === 'function' ? stLabel(typeof kindOf === 'function' ? kindOf(d) : 'Ferraillage', r.status) : r.status), withPv: opt.withPv !== false });
    const groups = opt.split === 'zone' ? [...items.reduce((m, it) => (m.get(it.zone || 'sans') || m.set(it.zone || 'sans', []).get(it.zone || 'sans')).push(it) && m, new Map())] : [['', items]];
    let done = 0;
    for (const [z, list] of groups) {
      const name = fname(`Dossier_qualite_${p.name}${z ? '_Zone' + z : ''}_${stamp()}`) + '.zip';
      const res = await guarded('Dossier qualité' + (z ? ' · zone ' + z : ''), async pr => {
        let jsPDF = null, PL = null, F = null, G = null; const skipped = [];
        if (opt.mode === 'complet' || opt.mode === 'selection') { try { jsPDF = await needJsPdf(); } catch (e) {} try { PL = await needPdfLibQ(); } catch (e) {} try { F = await needFflate(); G = await needGenUI(); } catch (e) {} }
        pr.set(0.02, 'Lecture des pièces…');
        const r = await QZip.buildDossier(list, { project: p.name, mode: opt.mode, cats: opt.cats, signal: pr.signal, onProgress: o => pr.set(0.05 + 0.8 * o.done / Math.max(1, o.total), QZip.safe(o.path.split('/').pop(), 34)),
          xlsx: F && G ? (b, c) => toXlsx(b, c, F, G) : null, pdfSummary: jsPDF ? man => pdfSummary(man, jsPDF) : null,
          pdfCompiled: PL && opt.compile ? es => pdfCompile(es, PL, { onSkip: (pth, why) => skipped.push({ cat: 'PDF compilé', fichier: pth.split('/').pop(), raison: why }) }) : null });
        skipped.forEach(x => r.missing.push(x));
        pr.set(0.9, 'Remise du fichier…'); const d = await deliver(r.blob, name, { signal: pr.signal }); pr.set(1);
        return { d, r };
      }, true);
      if (res) { done++; report(res.d, name); if (res.r.missing.length) await alertBox(`${res.r.stats.pieces} pièce(s) exportée(s).\n${res.r.missing.length} point(s) signalé(s) (absent / inaccessible) — voir 00_Pieces_manquantes.csv dans le ZIP.`); }
      else break;
    }
    return done;
  }
  async function openGenerator(p, day, K) {
    const all = (await DB.byProject('receptions', p.id)).filter(d => (d.rows || []).some(r => r.element));
    const rows = all.flatMap(d => d.rows.filter(r => r.element).map(r => ({ d, r })));
    const uniq = f => [...new Set(rows.map(x => String(f(x) || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    const dates = all.map(d => d.date).sort(), st = { scope: day ? 'day' : 'project', zone: '', niv: '', lot: '', from: dates[0] || '', to: dates[dates.length - 1] || '', mode: 'complet', cats: Object.keys(LABEL), compile: true, split: 'none', sel: null };
    const s = sheet('<div class="qd-g"></div>', { title: 'Dossier qualité (ZIP)' }); const box = $q('.qd-g', s.el);
    let prevSeq = 0;
    const filt = () => (r, d) => (st.scope !== 'day' || d.id === day.id) && (st.scope !== 'pick' || (st.sel && st.sel.has(r.id))) && (!st.zone || String(r.zone || '') === st.zone) && (!st.niv || String(r.niv || '') === st.niv) && (!st.lot || String(r.lot || '') === st.lot) && (!st.from || d.date >= st.from) && (!st.to || d.date <= st.to);
    const count = () => { const f = filt(); const hit = rows.filter(x => f(x.r, x.d)); let files = 0; hit.forEach(({ r }) => Object.keys(LABEL).forEach(k => { files += docIds(r, k).length; })); return { n: hit.length, files }; };
    const draw = () => {
      const c = count();
      box.innerHTML = `<div class="fld">Périmètre<select data-f="scope">${[['project', 'Tout le projet'], ...(day ? [['day', 'Ce tableau (' + (day.date || '') + ')'], ['pick', 'Choisir des ouvrages…']] : [])].map(([v, l]) => `<option value="${v}" ${st.scope === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="qd-2"><div class="fld">Zone<select data-f="zone"><option value="">Toutes</option>${uniq(x => x.r.zone).map(z => `<option ${st.zone === z ? 'selected' : ''}>${E(z)}</option>`).join('')}</select></div>
        <div class="fld">Niveau<select data-f="niv"><option value="">Tous</option>${uniq(x => x.r.niv).map(z => `<option ${st.niv === z ? 'selected' : ''}>${E(z)}</option>`).join('')}</select></div></div>
        ${uniq(x => x.r.lot).length ? `<div class="fld">Lot<select data-f="lot"><option value="">Tous</option>${uniq(x => x.r.lot).map(z => `<option ${st.lot === z ? 'selected' : ''}>${E(z)}</option>`).join('')}</select></div>` : ''}
        <div class="qd-2"><div class="fld">Du<input type="date" data-f="from" value="${E(st.from)}"></div><div class="fld">Au<input type="date" data-f="to" value="${E(st.to)}"></div></div>
        <div class="fld">Contenu<select data-f="mode">${[['complet', 'Dossier complet (pièces + synthèse + bordereau)'], ['pieces', 'Pièces seules'], ['photos', 'Photos et croquis seuls'], ['selection', 'Catégories choisies']].map(([v, l]) => `<option value="${v}" ${st.mode === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        ${st.mode === 'selection' ? `<div class="qd-cats">${Object.entries(LABEL).map(([k, l]) => `<label><input type="checkbox" data-k="${k}" ${st.cats.includes(k) ? 'checked' : ''}> ${l}</label>`).join('')}</div>` : ''}
        ${st.mode === 'complet' ? `<label class="qd-chk"><input type="checkbox" data-f="compile" ${st.compile ? 'checked' : ''}> Ajouter un PDF compilé (PDF et images)</label>` : ''}
        <label class="qd-chk"><input type="checkbox" data-f="split" ${st.split === 'zone' ? 'checked' : ''}> Un ZIP par zone (gros dossiers, mémoire du téléphone)</label>
        <div class="qd-sum">${c.n} ouvrage(s) · ${c.files} pièce(s) enregistrée(s)${c.files > 400 ? ' — beaucoup de pièces : pensez à filtrer par zone ou niveau' : ''}</div>
        <div class="qd-prev" aria-live="polite"><small>Calcul de l’aperçu…</small></div>
        <button class="btn" data-go ${c.n ? '' : 'disabled'}>⬇ Générer le dossier</button>`;
      const seq = ++prevSeq;
      (async () => { try {
        const f = filt(), sel = all.filter(d => d.rows.some(r => r.element && f(r, d)));
        const items = await collect(sel, { getFile, filter: f, withPv: !st.zone && !st.niv && st.scope !== 'pick' });
        const pl = await QZip.buildDossier(items, { project: p.name, mode: st.mode, cats: st.mode === 'selection' ? st.cats : undefined, dryRun: true });
        if (seq !== prevSeq || !box.isConnected) return; const pv = $q('.qd-prev', box); if (!pv) return;
        const tree = pl.plan.slice(0, 14).map(x => `<li>${E(x.path.split('/').slice(0, -1).join(' › ') || '/')} <b>${E(x.path.split('/').pop())}</b>${x.size ? `<em>${human(x.size)}</em>` : ''}</li>`).join('');
        pv.innerHTML = `<b>≈ ${human(pl.stats.bytes)}</b> de pièces · ${pl.stats.pieces} fichier(s)${pl.missing.length ? ` · <span class="qd-warn">${pl.missing.length} absent(s) ou inaccessible(s)</span>` : ''}<ul class="qd-tree">${tree}${pl.plan.length > 14 ? `<li>… et ${pl.plan.length - 14} autre(s)</li>` : ''}</ul>`;
      } catch (e) { const pv = $q('.qd-prev', box); if (pv) pv.innerHTML = e && e.code === 'EMPTY' ? '<span class="qd-warn">Aucune pièce dans ce périmètre</span>' : ''; } })();
      box.querySelectorAll('[data-f]').forEach(el => el.onchange = async () => {
        const f = el.dataset.f; st[f] = el.type === 'checkbox' ? (f === 'split' ? (el.checked ? 'zone' : 'none') : el.checked) : el.value;
        if (f === 'scope' && st.scope === 'pick') { const list = day.rows.filter(r => r.element); const sel = await pickRows(list, 'Choisir les ouvrages'); if (!sel || !sel.length) st.scope = 'day'; else st.sel = new Set(sel.map(r => r.id)); }
        draw();
      });
      box.querySelectorAll('[data-k]').forEach(el => el.onchange = () => { st.cats = [...box.querySelectorAll('[data-k]')].filter(x => x.checked).map(x => x.dataset.k); draw(); });
      ($q('[data-go]', box) || {}).onclick = async () => { const f = filt(); s.close(); await generate(p, all.filter(d => d.rows.some(r => r.element && f(r, d))), { mode: st.mode, cats: st.mode === 'selection' ? st.cats : undefined, filter: f, compile: st.compile, split: st.split, withPv: !st.zone && !st.niv && st.scope !== 'pick' }); };
    };
    draw();
  }
    // --- Quality Export Center (1.0.381) : dossiers qualité journaliers / périodiques, sans PDF compilé, sans bloc de signature ---
  const companyName = p => { try { return p.company || p.entreprise || p.client || ((typeof Team !== 'undefined' && Team.company && Team.company()) || {}).name || ''; } catch (e) { return ''; } };
  async function projectLogo(p) { if (!p.qLogoId) return null; try { const rec = await DB.get('files', p.qLogoId); if (!rec || !rec.blob) return null; let blob = rec.blob, fmt = /png/i.test(blob.type) ? 'PNG' : /jpe?g/i.test(blob.type) ? 'JPEG' : null; if (!fmt) { blob = await toJpeg(blob); fmt = 'JPEG'; } const dataUrl = await new Promise((ok, ko) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = ko; fr.readAsDataURL(blob); }); const bmp = await createImageBitmap(blob); const ratio = bmp.width / bmp.height; bmp.close && bmp.close(); return { dataUrl, fmt, ratio }; } catch (e) { return null; } }
  // 1.0.402 — dossier d'UN ouvrage : on coche les catégories voulues et on exporte un PDF professionnel
  // (en-tête SiteTeam + logo de la société, pièces jointes intégrées). Pas de « générer » : un bouton « Exporter en PDF ».
  async function exportOuvrage(p, day, r) {
    if (!root.QR) return alertBox('Module Export Qualité indisponible.');
    if (lvl() < 1) return alertBox('Accès refusé : vous n’avez pas le droit d’exporter les réceptions de ce projet.');
    const cats = new Set(QR.ALL_CATS.filter(k => k !== 'croquis' || docIds(r, k).length)), label = [r.zone && 'Zone ' + r.zone, r.niv, r.element].filter(Boolean).join(' · ');
    const s = sheet('<div class="qd-g qxo"></div>', { title: 'Exporter le dossier' }); const box = $q('.qxo', s.el);
    const draw = () => {
      box.innerHTML = `<div class="qxo-h"><b>${E(r.element || 'Ouvrage')}</b><small>${E([r.zone && 'Zone ' + r.zone, r.niv, String(day.date || '').split('-').reverse().join('/')].filter(Boolean).join(' · '))}</small></div>
        <fieldset class="qd-cats"><legend>Contenu du PDF</legend>${QR.ALL_CATS.map(k => { const n = docIds(r, k).length; return `<label class="qd-cat"><input type="checkbox" data-cat="${k}" ${cats.has(k) ? 'checked' : ''}><span>${E(QR.CAT_LABEL[k])}</span><b class="qxo-n${n ? '' : ' z'}">${n}</b></label>`; }).join('')}</fieldset>
        <div class="qd-logo"><span>Logo de la société : <b>${p.qLogoId ? 'défini' : 'aucun'}</b></span><button class="btn ghost small" data-a="logo">${p.qLogoId ? 'Changer' : 'Ajouter'}</button></div>
        <small class="qd-hint">En-tête : logo SiteTeam, logo de la société, projet, ouvrage et date. Les pièces (PDF, photos) sont intégrées à la suite.</small>
        <button class="btn" data-go>${icon('pdf')} Exporter en PDF</button>`;
      box.querySelectorAll('[data-cat]').forEach(el => el.onchange = () => { if (el.checked) cats.add(el.dataset.cat); else if (cats.size > 1) cats.delete(el.dataset.cat); else { el.checked = true; toast('Choisissez au moins un contenu'); } });
      ($q('[data-a=logo]', box) || {}).onclick = async () => { const [f] = await pickFiles({ accept: 'image/png,image/jpeg,image/webp', multiple: false }); if (!f) return; const rec = await saveImageFile(p.id, f, 'logo'); p.qLogoId = rec.id; await DB.put('projects', p); draw(); };
      $q('[data-go]', box).onclick = async () => { s.close();
        const res = await guarded('Dossier ' + (r.element || 'ouvrage'), async prg => {
          const jsPDF = await needJsPdf(), PL = await needPdfLibQ();
          prg.set(0.04, 'Lecture des pièces…');
          const items = await collect([day], { getFile, filter: (row, d) => row.id === r.id && d.id === day.id, withPv: true });
          const out = await QR.build(items, { logo: await projectLogo(p), user: (() => { try { const m = (typeof Team !== 'undefined' && Team.ready && Team.ready() && Team.me && Team.me()) || {}; return displayAuthor(m.name || m.email || ''); } catch (e) { return ''; } })(),
            kind: 'pdffull', jsPDF, PDFLib: PL, QFull: root.QFull, toJpeg, cats: cats.size < QR.ALL_CATS.length ? [...cats] : null, project: p.name, company: companyName(p), period: QR.period(day.date, day.date), layout: 'ouvrage',
            filtersText: 'Ouvrage : ' + label, signal: prg.signal, onProgress: o => prg.set(0.05 + 0.8 * o.done / Math.max(1, o.total), QZip.safe(String(o.path || '').split('/').pop(), 34)) });
          prg.set(0.92, 'Remise du fichier…');
          const blob = out.blob || new Blob([out.bytes], { type: out.mime }), name = fname('Dossier_' + (r.element || 'ouvrage') + '_' + day.date) + '.pdf', d = await deliver(blob, name, { signal: prg.signal }); prg.set(1);
          return { d, name };
        }, true);
        if (res) report(res.d, res.name); };
    };
    draw();
  }
  async function openExportCenter(p, day, K) {
    if (!root.QR || !root.QXlsx) return alertBox('Module Export Qualité indisponible.');
    if (lvl() < 1) return alertBox('Accès refusé : vous n’avez pas le droit d’exporter les réceptions de ce projet.');
    const all = (await DB.byProject('receptions', p.id)).filter(d => (d.rows || []).some(r => r.element));
    const rows = all.flatMap(d => d.rows.filter(r => r.element).map(r => ({ d, r })));
    const uniq = f => [...new Set(rows.map(x => String(f(x) || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    const today = QR.casaToday(), st = { mode: day ? 'day' : 'day', du: day && day.date ? day.date : today, au: day && day.date ? day.date : today, zone: '', niv: '', lot: '', type: '', statut: '', etat: '', tech: '', sel: new Set(), kind: 'zip', layout: 'date', cats: new Set(QR.ALL_CATS), excl: new Set() };
    const s = sheet('<div class="qd-g qx"></div>', { title: 'Dossier qualité' }); const box = $q('.qx', s.el); let seq = 0, last = null;
    const pieceList = () => { const rows = []; last.recs.forEach(r => { st.cats.forEach(k => { (((r.item.docs[k] || {}).files) || []).forEach(f => rows.push({ f, k, r })); }); }); if (!rows.length) return ''; const nEx = rows.filter(x => st.excl.has(x.f.id)).length;
      return `<details class="qd-pcs"><summary>Choisir les pièces <b>${rows.length - nEx}/${rows.length}</b></summary><div class="qd-pcl">${rows.map(({ f, k, r }) => `<label class="qd-pc"><input type="checkbox" data-fx="${E(f.id)}" ${st.excl.has(f.id) ? '' : 'checked'}><span><b>${E(f.name || 'Pièce')}</b><small>${E(QR.CAT_LABEL[k])} · ${E([r.ouvrage, r.niv, r.zone].filter(Boolean).join(' · '))}</small></span></label>`).join('')}</div></details>`; };
    const logoMeta = () => projectLogo(p);
    const per = () => st.mode === 'day' ? QR.period(st.du, st.du) : QR.period(st.du, st.au);
    const filt = () => ({ du: st.du, au: st.mode === 'day' ? st.du : st.au, zone: st.zone, niv: st.niv, lot: st.lot, type: st.type, statut: st.statut, etat: st.etat, tech: st.tech, ouvrages: st.sel });
    const opts = (arr, cur, all0) => `<option value="">${all0}</option>` + arr.map(v => `<option ${cur === v ? 'selected' : ''}>${E(v)}</option>`).join('');
    const draw = () => {
      const pr = per();
      box.innerHTML = `<div class="seg" style="margin-bottom:8px"><button type="button" data-m="day" class="${st.mode === 'day' ? 'on' : ''}" style="${st.mode === 'day' ? 'background:#089BD0;color:#fff' : ''}">Journalier</button><button type="button" data-m="period" class="${st.mode === 'period' ? 'on' : ''}" style="${st.mode === 'period' ? 'background:#089BD0;color:#fff' : ''}">Périodique</button></div>
        ${st.mode === 'day' ? `<div class="fld">Date de réception<input type="date" data-f="du" value="${E(st.du)}"></div>` : `<div class="qd-2"><div class="fld">Du<input type="date" data-f="du" value="${E(st.du)}"></div><div class="fld">Au<input type="date" data-f="au" value="${E(st.au)}"></div></div>`}
        ${pr.ok ? '' : `<div class="qd-warn" role="alert">${E(pr.error)}</div>`}
        <div class="qd-2"><div class="fld">Zone<select data-f="zone">${opts(uniq(x => x.r.zone), st.zone, 'Toutes')}</select></div><div class="fld">Niveau<select data-f="niv">${opts(uniq(x => x.r.niv), st.niv, 'Tous')}</select></div></div>
        <div class="qd-2"><div class="fld">Type de contrôle<select data-f="type">${opts(['Ferraillage', 'Bétonnage'], st.type, 'Tous')}</select></div><div class="fld">Statut<select data-f="statut"><option value="">Tous</option>${QR.STATUS_ORDER.map(k => `<option value="${k}" ${st.statut === k ? 'selected' : ''}>${QR.STATUS[k].txt}</option>`).join('')}</select></div></div>
        <div class="qd-2">${uniq(x => x.r.lot).length ? `<div class="fld">Lot<select data-f="lot">${opts(uniq(x => x.r.lot), st.lot, 'Tous')}</select></div>` : ''}<div class="fld">Technicien<select data-f="tech">${opts(uniq(x => x.r.resp), st.tech, 'Tous')}</select></div></div>
        <div class="fld">Contrôles<select data-f="etat"><option value="">Réalisés et planifiés</option><option value="realise" ${st.etat === 'realise' ? 'selected' : ''}>Réalisés (Validé, Réserve)</option><option value="planifie" ${st.etat === 'planifie' ? 'selected' : ''}>Planifiés ou reportés (Attente, Reporté)</option></select></div>
        <button class="btn ghost small" data-sel>Ouvrages : ${st.sel.size ? st.sel.size + ' choisi(s)' : 'tous'} …</button>
        <div class="fld">Fichier à exporter<select data-f="kind"><option value="zip" ${st.kind === 'zip' ? 'selected' : ''}>Dossier complet (ZIP : PDF + Excel + pièces par ouvrage)</option><option value="pdf" ${st.kind === 'pdf' ? 'selected' : ''}>PDF seul</option><option value="pdffull" ${st.kind === 'pdffull' ? 'selected' : ''}>PDF complet (synthèse + annexes originales)</option><option value="xlsx" ${st.kind === 'xlsx' ? 'selected' : ''}>Excel seul</option></select></div>
        ${st.mode === 'period' && st.kind === 'zip' ? `<div class="fld">Classement des ouvrages<select data-f="layout"><option value="date" ${st.layout === 'date' ? 'selected' : ''}>Par date (un sous-dossier par jour)</option><option value="ouvrage" ${st.layout === 'ouvrage' ? 'selected' : ''}>Par ouvrage (avec les dates de contrôle)</option></select></div>` : ''}
        ${st.kind === 'zip' || st.kind === 'pdffull' ? `<fieldset class="qd-cats"><legend>Pièces à inclure</legend>${QR.ALL_CATS.map(k => `<label class="qd-cat"><input type="checkbox" data-cat="${k}" ${st.cats.has(k) ? 'checked' : ''}><span>${E(QR.CAT_LABEL[k])}${last ? ` <small>(${last.recs.reduce((n, x) => n + (((x.item.docs[k] || {}).files) || []).length, 0)})</small>` : ''}</span></label>`).join('')}</fieldset>` : ''}
        <div class="qd-logo"><span>Logo société : <b>${p.qLogoId ? 'défini' : 'aucun'}</b></span><button class="btn ghost small" data-a="logo">${p.qLogoId ? 'Changer' : 'Ajouter'}</button>${p.qLogoId ? '<button class="btn ghost small" data-a="nologo">Retirer</button>' : ''}</div>
        ${last && (st.kind === 'zip' || st.kind === 'pdffull') ? pieceList() : ''}
        <div class="qd-prev" aria-live="polite"><small>Calcul de l’aperçu…</small></div>
        <button class="btn" data-go disabled>⬇ Exporter</button>
        <small class="qd-hint">Aucun bloc de signature. Aucun PDF global compilé. Les pièces sont copiées telles quelles. <a href="#" data-legacy>Ancien générateur (catégories)</a></small>`;
      const mySeq = ++seq, go = $q('[data-go]', box);
      (async () => { const pv = $q('.qd-prev', box); if (!pr.ok) { if (pv) pv.innerHTML = ''; return; }
        try { const items = await collect(all, { getFile, filter: QR.rowFilter(filt()), withPv: (st.kind === 'zip' || st.kind === 'pdffull') && !st.zone && !st.niv && !st.sel.size }); if (mySeq !== seq || !box.isConnected) return;
          const recs = QR.model(items), c = QR.counts(recs); last = { items, recs, c };
          pv.innerHTML = `<b>${c.controles}</b> contrôle(s) · <b>${c.ouvrages}</b> ouvrage(s) distinct(s)<br>Pièces : ${c.docs['Disponible']} disponible(s) · ${c.docs['Manquant']} manquante(s) · ${c.docs['En attente']} en attente · ${c.docs['Inaccessible']} inaccessible(s) · ${c.docs['N/A']} N/A<br>Statuts : ${QR.STATUS_ORDER.map(k => `${QR.STATUS[k].txt} ${c.st[k]}`).join(' · ')}<br>${st.kind === 'zip' ? `≈ ${human(c.bytes)} de pièces (${c.files} fichier(s))` : ''}${c.controles ? '' : '<br><span class="qd-warn">Aucun contrôle sur cette période avec ces filtres</span>'}${c.bytes > 400 * 1048576 ? '<br><span class="qd-warn">Dossier volumineux : réduisez la période ou filtrez par zone / niveau (mémoire du téléphone)</span>' : ''}`;
          go.disabled = !c.controles; } catch (e) { if (pv) pv.innerHTML = '<span class="qd-warn">Aperçu impossible : ' + E(e.message || e) + '</span>'; } })();
      box.querySelectorAll('[data-fx]').forEach(el => el.onchange = () => { if (el.checked) st.excl.delete(el.dataset.fx); else st.excl.add(el.dataset.fx); const sm = box.querySelector('.qd-pcs summary b'); if (sm) { const t = box.querySelectorAll('[data-fx]').length; sm.textContent = (t - st.excl.size) + '/' + t; } });
      const by = (sel, fn) => box.querySelectorAll(sel).forEach(b => b.onclick = () => fn(b));
      by('[data-a=logo]', async () => { const [f] = await pickFiles({ accept: 'image/png,image/jpeg,image/webp', multiple: false }); if (!f) return; const rec = await saveImageFile(p.id, f, 'logo'); p.qLogoId = rec.id; await DB.put('projects', p); draw(); });
      by('[data-a=nologo]', async () => { delete p.qLogoId; await DB.put('projects', p); draw(); });
      box.querySelectorAll('[data-cat]').forEach(el => el.onchange = () => { if (el.checked) st.cats.add(el.dataset.cat); else if (st.cats.size > 1) st.cats.delete(el.dataset.cat); else { el.checked = true; toast('Au moins une catégorie de pièces'); } });
      box.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { st.mode = b.dataset.m; if (st.mode === 'day') st.au = st.du; else if (st.au < st.du) st.au = st.du; draw(); });
      box.querySelectorAll('[data-f]').forEach(el => el.onchange = () => { st[el.dataset.f] = el.value; if (el.dataset.f === 'du' && st.mode === 'day') st.au = el.value; draw(); });
      ($q('[data-legacy]', box) || {}).onclick = e => { e.preventDefault(); s.close(); openGenerator(p, day, K); };
      ($q('[data-sel]', box) || {}).onclick = async () => {
        const f = filt(); f.ouvrages = null; const rf = QR.rowFilter(f), seen = new Map(); rows.forEach(({ d, r }) => { if (rf(r, d)) seen.set(QR.ouvKey(r.zone, r.niv, r.element), `${r.zone ? 'Zone ' + r.zone + ' · ' : ''}${r.niv ? r.niv + ' · ' : ''}${r.element}`); });
        const ss = sheet(`<div class="qd-sel">${[...seen].map(([k, l]) => `<label class="selrow"><input type="checkbox" data-k="${E(k)}" ${st.sel.has(k) ? 'checked' : ''}><span>${E(l)}</span></label>`).join('') || '<div class="empty">Aucun ouvrage sur cette période</div>'}<button class="btn" data-ok>Valider</button></div>`, { title: 'Choisir les ouvrages' });
        $q('[data-ok]', ss.el).onclick = () => { st.sel = new Set([...ss.el.querySelectorAll('input[data-k]')].filter(x => x.checked).map(x => x.dataset.k)); ss.close(); draw(); };
      };
      go.onclick = async () => {
        const pr2 = per(); if (!pr2.ok || !last) return; const f = filt(), kind = st.kind; s.close();
        const res = await guarded('Dossier qualité', async prg => {
          let jsPDF = null, F = null; if (kind !== 'xlsx') jsPDF = await needJsPdf(); if (kind !== 'pdf' && kind !== 'pdffull') F = await needFflate(); let PL = null; if (kind === 'pdffull') PL = await needPdfLibQ();
          prg.set(0.03, 'Lecture des pièces…');
          const items = await collect(all, { getFile, filter: QR.rowFilter(f), withPv: (kind === 'zip' || kind === 'pdffull') && !f.zone && !f.niv && !(f.ouvrages && f.ouvrages.size) });
          const out = await QR.build(QR.excludeFiles(items, st.excl), { logo: await logoMeta(), user: (() => { try { const m = (typeof Team !== 'undefined' && Team.ready && Team.ready() && Team.me && Team.me()) || {}; return displayAuthor(m.name || m.email || ''); } catch (e) { return ''; } })(), kind, jsPDF, fflate: F, PDFLib: PL, QFull: root.QFull, toJpeg, cats: st.cats.size < QR.ALL_CATS.length ? [...st.cats] : null, project: p.name, company: companyName(p), period: pr2, layout: st.layout, filtersText: QR.filterText(f), signal: prg.signal, onProgress: o => prg.set(0.05 + 0.8 * o.done / Math.max(1, o.total), QZip.safe(String(o.path || '').split('/').pop(), 34)), warn: (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'Export hors ligne : des pièces non encore synchronisées peuvent être absentes ou en retard.' : '' });
          prg.set(0.92, 'Remise du fichier…');
          const blob = out.blob || new Blob([out.bytes], { type: out.mime }), d = await deliver(blob, out.name, { signal: prg.signal }); prg.set(1);
          return { d, out };
        }, true);
        if (res) { report(res.d, res.out.name); if (res.d.ok && res.out.missing && res.out.missing.length) await alertBox(`${res.out.counts.controles} contrôle(s) exporté(s).\n${res.out.missing.length} pièce(s) absente(s) ou inaccessible(s) — voir Pieces_manquantes.csv dans le ZIP.`); }
      };
    };
    draw();
  }
  // 1.0.405 — Export du Suivi technique : un ouvrage / une période / tout (filtres actifs), contenu au choix, PDF avec en-tête + cercles + pièces manquantes, ou Excel (feuilles au choix).
  async function openExportX(p, ctx = {}) {
    if (!root.QR) return alertBox('Module Export Qualité indisponible.');
    if (lvl() < 1) return alertBox('Accès refusé : vous n’avez pas le droit d’exporter les réceptions de ce projet.');
    const days = (ctx.all || await DB.byProject('receptions', p.id)).filter(d => (d.rows || []).some(r => r.element));
    const rowsAll = days.flatMap(d => d.rows.filter(r => r.element).map(r => ({ d, r }))), key = x => x.d.id + '|' + x.r.id;
    const base = (ctx.hits && ctx.hits.length ? ctx.hits : rowsAll), dates = base.map(x => x.d.date).filter(Boolean).sort();
    const st = { scope: ctx.one ? 'one' : 'all', one: ctx.one ? key(ctx.one) : '', du: dates[0] || QR.casaToday(), au: dates[dates.length - 1] || QR.casaToday(), fmt: 'pdf', stats: true, miss: true, cats: new Set(), xs: new Set(['syn', 'recs', 'miss']) };
    const label = x => [x.r.zone && 'Zone ' + x.r.zone, x.r.niv, x.r.element].filter(Boolean).join(' · ') + ' — ' + String(x.d.date || '').split('-').reverse().join('/');
    const pick = () => st.scope === 'one' ? rowsAll.filter(x => key(x) === st.one) : st.scope === 'period' ? rowsAll.filter(x => x.d.date >= st.du && x.d.date <= st.au) : base;
    const s = sheet('<div class="qd-g qxx"></div>', { title: 'Exporter' }), box = $q('.qxx', s.el);
    const draw = () => {
      const n = pick().length, one = st.scope === 'one';
      const chk = (k, l, on, cls = 'x') => `<label class="qd-cat"><input type="checkbox" data-${cls}="${k}" ${on ? 'checked' : ''}><span>${E(l)}</span></label>`;
      box.innerHTML = `<div class="seg" role="group" aria-label="Portée">${[['one', 'Un ouvrage'], ['period', 'Une période'], ['all', 'Tous (filtres actifs)']].map(([k, l]) => `<button type="button" data-sc="${k}" class="${st.scope === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        ${one ? `<div class="fld">Ouvrage<select data-f="one"><option value="">Choisir…</option>${base.slice(0, 400).map(x => `<option value="${E(key(x))}" ${st.one === key(x) ? 'selected' : ''}>${E(label(x))}</option>`).join('')}</select></div>` : ''}
        ${st.scope === 'period' ? `<div class="qd-2"><div class="fld">Du<input type="date" data-f="du" value="${E(st.du)}"></div><div class="fld">Au<input type="date" data-f="au" value="${E(st.au)}"></div></div>` : ''}
        ${st.scope === 'all' && ctx.filterText ? `<small class="qd-hint">Filtres : ${E(ctx.filterText)}</small>` : ''}
        <div class="fld">Format<select data-f="fmt"><option value="pdf" ${st.fmt === 'pdf' ? 'selected' : ''}>PDF (en-tête, cercles, pièces)</option><option value="xlsx" ${st.fmt === 'xlsx' ? 'selected' : ''}>Excel (mêmes icônes que le tableau)</option></select></div>
        ${st.fmt === 'pdf' ? `<fieldset class="qd-cats"><legend>Contenu du PDF</legend>${chk('stats', 'Statistiques (cercles PV reçus / livrés / manquants, Topo, Labo, Listing)', st.stats, 'p')}${chk('miss', 'Pièces manquantes', st.miss, 'p')}${QR.ALL_CATS.map(k => chk(k, QR.CAT_LABEL[k], st.cats.has(k), 'cat')).join('')}</fieldset>`
        : `<fieldset class="qd-cats"><legend>Feuilles Excel</legend>${[['syn', 'Synthèse (chiffres PV, statuts, pièces)'], ['recs', 'Réceptions (tableau complet)'], ['miss', 'Pièces manquantes']].map(([k, l]) => chk(k, l, st.xs.has(k), 'xs')).join('')}</fieldset>`}
        <div class="qd-logo"><span>Logo de la société : <b>${p.qLogoId ? 'défini' : 'aucun'}</b></span><button class="btn ghost small" data-a="logo">${p.qLogoId ? 'Changer' : 'Ajouter'}</button></div>
        <div class="qd-prev"><b>${n}</b> ouvrage(s) sélectionné(s)</div>
        <button class="btn" data-go ${n ? '' : 'disabled'}>⬇ Exporter</button>
        <small class="qd-hint">Pour le dossier complet en ZIP (pièces classées par ouvrage), <a href="#" data-zip>ouvrir le Dossier qualité</a>.</small>`;
      box.querySelectorAll('[data-sc]').forEach(b => b.onclick = () => { st.scope = b.dataset.sc; draw(); });
      box.querySelectorAll('[data-f]').forEach(el => el.onchange = () => { st[el.dataset.f] = el.value; draw(); });
      box.querySelectorAll('[data-p]').forEach(el => el.onchange = () => { st[el.dataset.p === 'stats' ? 'stats' : 'miss'] = el.checked; });
      box.querySelectorAll('[data-cat]').forEach(el => el.onchange = () => { if (el.checked) st.cats.add(el.dataset.cat); else st.cats.delete(el.dataset.cat); });
      box.querySelectorAll('[data-xs]').forEach(el => el.onchange = () => { if (el.checked) st.xs.add(el.dataset.xs); else if (st.xs.size > 1) st.xs.delete(el.dataset.xs); else { el.checked = true; toast('Choisissez au moins une feuille'); } });
      ($q('[data-a=logo]', box) || {}).onclick = async () => { const [f] = await pickFiles({ accept: 'image/png,image/jpeg,image/webp', multiple: false }); if (!f) return; const rec = await saveImageFile(p.id, f, 'logo'); p.qLogoId = rec.id; await DB.put('projects', p); draw(); };
      ($q('[data-zip]', box) || {}).onclick = e => { e.preventDefault(); s.close(); openExportCenter(p, null, null); };
      ($q('[data-go]', box) || {}).onclick = async () => {
        const sel = pick(); if (!sel.length) return;
        if (st.fmt === 'pdf' && !st.stats && !st.miss && !st.cats.size) return toast('Choisissez au moins un contenu');
        s.close();
        const keys = new Set(sel.map(key)), dts = sel.map(x => x.d.date).filter(Boolean).sort(), du = dts[0] || QR.casaToday(), au = dts[dts.length - 1] || du, fmt = st.fmt;
        const res = await guarded('Export suivi technique', async prg => {
          const jsPDF = fmt === 'pdf' ? await needJsPdf() : null, F = fmt === 'xlsx' ? await needFflate() : null, PL = fmt === 'pdf' && st.cats.size ? await needPdfLibQ() : null;
          prg.set(0.05, 'Lecture des pièces…');
          const items = await collect(days, { getFile, filter: (row, d) => keys.has(d.id + '|' + row.id), withPv: st.cats.has('pv') });
          const who = (() => { try { const m = (typeof Team !== 'undefined' && Team.ready && Team.ready() && Team.me && Team.me()) || {}; return displayAuthor(m.name || m.email || ''); } catch (e) { return ''; } })();
          const S = typeof recStats === 'function' ? recStats(sel) : null, ft = st.scope === 'one' ? 'Ouvrage : ' + label(sel[0]) : st.scope === 'period' ? 'Période du ' + QR.frDate(du) + ' au ' + QR.frDate(au) : (ctx.filterText || 'Aucun filtre');
          const common = { logo: await projectLogo(p), user: who, project: p.name, company: companyName(p), period: QR.period(du, au), filtersText: ft, signal: prg.signal, allowEmpty: true };
          const nm = fname('Suivi_technique_' + (st.scope === 'one' ? sel[0].r.element : st.scope === 'period' ? du + '_au_' + au : 'filtres'));
          if (fmt === 'xlsx') {
            const out = await QR.build(items, Object.assign({ kind: 'xlsx', fflate: F, only: st.xs, pv: S ? Object.assign({}, S.pv, { due: S.recep, topo: S.topo.n, labo: S.labo.n, listing: S.listing.n }) : null }, common));
            const d = await deliver(new Blob([out.bytes], { type: out.mime }), nm + '.xlsx', { signal: prg.signal }); prg.set(1); return { d, name: nm + '.xlsx' };
          }
          const recs = QR.model(items), c = QR.counts(recs), frN = QR.frDateTime(Date.now());
          const meta = { logo: common.logo, project: p.name || 'Projet', company: common.company, user: String(who || '').slice(0, 60), periodLabel: du === au ? 'Date : ' + QR.frDate(du) : 'Du ' + QR.frDate(du) + ' au ' + QR.frDate(au), sub: '', filters: ft, generated: frN, ref: 'ST-' + du.replace(/-/g, '') + '-' + (Date.now() % 46656).toString(36).toUpperCase().padStart(3, '0') };
          const parts = [];
          if (st.stats || st.miss) parts.push(QR.statsPdf(S, QR.missingRecs(recs), jsPDF, meta, { stats: st.stats && !!S, missing: st.miss }));
          if (st.cats.size) {
            prg.set(0.2, 'Assemblage des pièces…');
            const out = await QR.build(items, Object.assign({ kind: 'pdffull', jsPDF: await needJsPdf(), PDFLib: PL, QFull: root.QFull, toJpeg, cats: [...st.cats], layout: 'ouvrage', onProgress: o => prg.set(0.2 + 0.65 * o.done / Math.max(1, o.total), '') }, common));
            parts.push(out.bytes);
          }
          let bytes = parts[0];
          if (parts.length > 1) { const PD = PL.PDFDocument, m = await PD.create(); for (const b of parts) { const src = await PD.load(b); (await m.copyPages(src, src.getPageIndices())).forEach(pg => m.addPage(pg)); } bytes = await m.save(); }
          prg.set(0.92, 'Remise du fichier…');
          const d = await deliver(new Blob([bytes], { type: 'application/pdf' }), nm + '.pdf', { signal: prg.signal }); prg.set(1); void c; return { d, name: nm + '.pdf' };
        }, true);
        if (res) report(res.d, res.name);
      };
    };
    draw();
  }
  cleanup();
  return Object.assign(core, { manage, openGenerator, openExportCenter, openExportX, exportOuvrage, saveOne, saveMany, deliver, progress, cleanup, generate });
});
