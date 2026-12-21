/* SiteTeam — Quality Export Center (1.0.381)
 * Moteur de présentation unique des rapports qualité : statuts uniformes (⚠️ Réserve · ✅ Validé · ⏳ Attente · ↪ Reporté, icône + texte),
 * états de pièces, dates Du/Au (fuseau Africa/Casablanca), filtres, rapports PDF (A3 paysage) et fiches individuelles (A4), classeur XLSX natif,
 * arborescence du dossier par ouvrage, manifeste. Brique pure (navigateur + Node) : jsPDF, fflate, QZip, QXlsx sont injectés / résolus.
 * Aucun justificatif simulé : une pièce absente reste « Manquant », une pièce non lisible sur l'appareil reste « Inaccessible ».
 * Aucun bloc de signature dans les rapports générés. Les PV et pièces originales ne sont jamais modifiés (copie octet pour octet). */
(function (root, factory) {
  const isN = typeof module === 'object' && module.exports;
  const api = factory(isN ? require('./qzip.js') : root.QZip, isN ? require('./qxlsx.js') : root.QXlsx);
  if (isN) module.exports = api; else root.QR = api;
})(typeof self !== 'undefined' ? self : this, function (QZip, QXlsx) {
  'use strict';
  const TZ = 'Africa/Casablanca';
  const COL = { navy: '123047', cyan: '089BD0', alt: 'EAF5FA', text: '52677A', line: 'C9DCE8' };
  const rgb = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];

  // ---------- statuts : quatre valeurs uniquement, partout ----------
  const STATUS = {
    reserve: { key: 'reserve', label: 'Réserve', icon: '⚠️', txt: '⚠️ Réserve', fill: 'FEF3C7', color: 'B45309', draw: 'FBBF24' },
    valide: { key: 'valide', label: 'Validé', icon: '✅', txt: '✅ Validé', fill: 'D1FAE5', color: '047857', draw: '16A34A' },
    attente: { key: 'attente', label: 'Attente', icon: '⏳', txt: '⏳ Attente', fill: 'DBEAFE', color: '1D4ED8', draw: '2563EB' },
    reporte: { key: 'reporte', label: 'Reporté', icon: '↪', txt: '↪ Reporté', fill: 'EDE5FC', color: '6741C2', draw: '7952D6' },   // V9 : violet (le rouge est réservé aux anomalies)
  };
  const STATUS_ORDER = ['reserve', 'valide', 'attente', 'reporte'];
  const DOC_STATE = {
    'Disponible': { fill: 'D1FAE5', color: '047857' }, 'Manquant': { fill: 'FEE2E2', color: 'B91C1C' }, 'En attente': { fill: 'FEF3C7', color: 'B45309' },
    'Inaccessible': { fill: 'FECACA', color: '7F1D1D' }, 'N/A': { fill: 'E2E8F0', color: '475569' },
  };
  const DOC_COLS = [['pv', 'PV'], ['topo', 'Topo'], ['impl', 'Implantation'], ['labo', 'Labo'], ['listing', 'Listing']];
  const FOLDER = { pv: 'PV', topo: 'Topo', impl: 'Implantation', labo: 'Laboratoire', listing: 'Listing', photo: 'Photos_anomalies', retour: 'Levee_de_reserve', croquis: 'Croquis' };
  // V7 One Release : arborescence du dossier par ouvrage (01 PV · 02 Topographie/étape · 03 Laboratoire/prélèvement/âge · 04… pièces complémentaires)
  function zipFolder(k, r, f) {
    const m = ((r.item && r.item.meta) || {})[f.id] || {};
    if (k === 'pv') return '01_PV_Reception';
    if (k === 'impl') return '02_Topographie/Implantation';
    if (k === 'topo') return '02_Topographie/' + (m.sub === 'coffrage' ? 'Implantation_Coffrage' : m.sub === 'apres' ? 'Apres_Coulage' : 'Fiche_Topo');
    if (k === 'labo') { const p = m.pid && ((r.item && r.item.prelev) || {})[m.pid]; const pl = p ? slug((p.lot ? 'Lot_' + p.lot + '_' : '') + 'Prelevement_' + String(p.date || '').replace(/-/g, ''), 40) : 'Sans_prelevement'; return '03_Laboratoire/' + pl + '/' + (m.age === '7J' || m.age === '28J' ? m.age : 'Sans_echeance'); }
    return { listing: '04_Listing', photo: '05_Photos_Reserves', retour: '06_Retours', croquis: '07_Croquis' }[k] || FOLDER[k];
  }
  const SHORT = { pv: 'PV', topo: 'Topo', impl: 'Implantation', labo: 'Laboratoire', listing: 'Listing', photo: 'PhotoAnomalie', retour: 'LeveeReserve', croquis: 'Croquis' };
  const CAT_LABEL = { pv: 'PV', topo: 'Fiche Topo', impl: 'Implantation', labo: 'Fiche Labo', listing: 'Listing', photo: 'Photo anomalie', retour: 'Levée de réserve', croquis: 'Croquis' };
  const ALL_CATS = ['pv', 'topo', 'impl', 'labo', 'listing', 'photo', 'retour', 'croquis'];

  /** Statut unique d'une ligne de tableau (réception ou bétonnage) : Validé / Réserve / Attente / Reporté. */
  function statusOf(r) {
    const rep = !!(r && (r.repFrom || r.report));
    if (rep && r.status !== 'ok') return 'reporte';
    if (r && r.status === 'ok') return 'valide';
    if (r && r.status === 'reserve') return 'reserve';
    return 'attente';                                     // pending / progress : contrôle non réalisé
  }
  const realised = k => k === 'valide' || k === 'reserve';

  // ---------- dates (Africa/Casablanca) ----------
  const dtf = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const parts = ms => { const o = {}; dtf.formatToParts(new Date(ms)).forEach(p => { o[p.type] = p.value; }); return o; };
  const casaYmd = ms => { if (ms == null || ms === '' || isNaN(+ms)) return ''; const o = parts(+ms); return `${o.year}-${o.month}-${o.day}`; };
  const casaToday = (now = Date.now()) => casaYmd(now);
  const tzOffset = ms => { const o = parts(ms); return Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour, +o.minute, +o.second) - Math.floor(ms / 1000) * 1000; };
  /** Début du jour (00:00 Casablanca) en ms UTC */
  const casaStartMs = ymd => { const [y, m, d] = ymd.split('-').map(Number); const g = Date.UTC(y, m - 1, d); let ms = g - tzOffset(g); ms = g - tzOffset(ms); return ms; };
  const addDays = (ymd, n) => { const [y, m, d] = ymd.split('-').map(Number), t = new Date(Date.UTC(y, m - 1, d + n)); return t.toISOString().slice(0, 10); };
  const frDate = ymd => ymd ? ymd.split('-').reverse().join('/') : '';
  const isYmd = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(Date.parse(s + 'T00:00:00Z'));
  /** Période Du/Au (bornes incluses) : { ok, error?, du, au, startMs, endMs } ; endMs = début du jour suivant Au (exclu) */
  function period(du, au) {
    if (!isYmd(du) || !isYmd(au)) return { ok: false, error: 'Dates invalides' };
    if (du > au) return { ok: false, error: 'La date « Du » doit être antérieure ou égale à « Au »' };
    return { ok: true, du, au, startMs: casaStartMs(du), endMs: casaStartMs(addDays(au, 1)), days: Math.round((Date.parse(au) - Date.parse(du)) / 864e5) + 1 };
  }
  const inPeriod = (ymd, p) => !!ymd && ymd >= p.du && ymd <= p.au;                // date de réception effective (jamais la date d'upload)
  const frDateTime = ms => { const o = parts(+ms); return `${o.day}/${o.month}/${o.year} ${o.hour}:${o.minute}`; };

  // ---------- filtres ----------
  const ouvKey = (zone, niv, el) => [zone, niv, el].map(x => String(x == null ? '' : x).trim().toLowerCase()).join('|');
  /** f : { du, au, zone, niv, lot, type('Ferraillage'|'Bétonnage'), statut(clé), etat('realise'|'planifie'), tech, ouvrages:Set(clé ouvKey) } → (row, day) => bool */
  function rowFilter(f) {
    return (r, d) => {
      if (!r || !r.element) return false;
      if (f.du && d.date < f.du) return false; if (f.au && d.date > f.au) return false;
      if (f.zone && String(r.zone || '') !== f.zone) return false; if (f.niv && String(r.niv || '') !== f.niv) return false;
      if (f.lot && String(r.lot || '') !== f.lot) return false;
      if (f.type && (d.type === 'Bétonnage' ? 'Bétonnage' : 'Ferraillage') !== f.type) return false;
      const k = statusOf(r); if (f.statut && k !== f.statut) return false;
      if (f.etat === 'realise' && !realised(k)) return false; if (f.etat === 'planifie' && realised(k)) return false;
      if (f.tech && String(r.resp || '').trim() !== f.tech) return false;
      if (f.ouvrages && f.ouvrages.size && !f.ouvrages.has(ouvKey(r.zone, r.niv, r.element))) return false;
      return true;
    };
  }
  const filterText = f => [f.zone && 'Zone ' + f.zone, f.niv && 'Niveau ' + f.niv, f.lot && 'Lot ' + f.lot, f.type, f.statut && STATUS[f.statut].label, f.etat === 'realise' ? 'Réalisés' : f.etat === 'planifie' ? 'Planifiés / reportés' : '', f.tech && 'Technicien ' + f.tech, f.ouvrages && f.ouvrages.size ? f.ouvrages.size + ' ouvrage(s) choisi(s)' : ''].filter(Boolean).join(' · ') || 'Aucun filtre';

  // ---------- pièces ----------
  function docCell(it, k, stKey) {
    const d = (it.docs && it.docs[k]) || { state: 'absent', files: [] }, files = d.files || [], acc = files.filter(f => f.blob).length;
    if (d.state === 'na') return { k, state: 'N/A', n: 0, acc: 0 };
    if (!files.length) return { k, state: realised(stKey) ? 'Manquant' : 'En attente', n: 0, acc: 0 };   // contrôle non réalisé : pièce pas encore due
    if (!acc) return { k, state: 'Inaccessible', n: files.length, acc: 0 };
    return { k, state: 'Disponible', n: files.length, acc, partial: acc < files.length };
  }
  const compareNum = (a, b) => String(a == null ? '' : a).localeCompare(String(b == null ? '' : b), 'fr', { numeric: true, sensitivity: 'base' });
  /** items (QD.collect) → enregistrements triés date, zone, niveau, ouvrage, contrôle */
  function model(items) {
    const recs = items.filter(it => !String(it.id).startsWith('pv-')).map(it => {
      const st = statusOf({ status: it.rawStatus, repFrom: it.rep }), docs = {};
      DOC_COLS.forEach(([k]) => { docs[k] = docCell(it, k, st); });
      return { id: it.id, dayId: it.dayId, date: it.date, zone: it.zone || '', niv: it.niv || '', ouvrage: it.element || '', controle: it.type === 'Bétonnage' ? 'Bétonnage' : 'Ferraillage', lot: it.lot || '', st, docs, obs: it.obs || '', tech: it.resp || '', item: it, key: ouvKey(it.zone, it.niv, it.element) };
    });
    recs.sort((a, b) => compareNum(a.date, b.date) || compareNum(a.zone, b.zone) || compareNum(a.niv, b.niv) || compareNum(a.ouvrage, b.ouvrage) || compareNum(a.controle, b.controle) || compareNum(a.id, b.id));
    return recs;
  }
  function counts(recs) {
    const st = { valide: 0, reserve: 0, attente: 0, reporte: 0 }, docs = { 'Disponible': 0, 'Manquant': 0, 'En attente': 0, 'Inaccessible': 0, 'N/A': 0 }; let bytes = 0, files = 0;
    const ouv = new Set(); recs.forEach(r => { st[r.st]++; ouv.add(r.key); DOC_COLS.forEach(([k]) => { docs[r.docs[k].state]++; }); ALL_CATS.forEach(k => { ((r.item.docs[k] || {}).files || []).forEach(f => { if (f.blob) { bytes += f.blob.size; files++; } }); }); });
    return { controles: recs.length, ouvrages: ouv.size, st, docs, bytes, files, realises: st.valide + st.reserve, planifies: st.attente + st.reporte };
  }
  const missingRecs = recs => recs.filter(r => DOC_COLS.some(([k]) => r.docs[k].state === 'Manquant' || r.docs[k].state === 'Inaccessible'));

  /** Retire des items les fichiers dont l'id est dans `ids` (sélection fichier par fichier) ; une pièce entièrement retirée passe en N/A (exclue du calcul de complétude). */
  function excludeFiles(items, ids) {
    if (!ids || !(ids.size || ids.length)) return items; const S = ids instanceof Set ? ids : new Set(ids);
    return items.map(it => { const docs = {}; Object.keys(it.docs || {}).forEach(k => { const d = it.docs[k] || {}, fl = d.files || [], keep = fl.filter(f => !S.has(f.id)); docs[k] = keep.length === fl.length ? d : Object.assign({}, d, { files: keep, state: keep.length ? d.state : 'na' }); }); return Object.assign({}, it, { docs }); });
  }
  // ---------- dessin PDF ----------
  const lat = s => String(s == null ? '' : s).normalize('NFC').replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/ /g, ' ').replace(/[^\x20-\xff]/g, '?').replace(/[\x00-\x08\x0b-\x1f]/g, ' ');
  // 1.0.402 : marque SiteTeam = casque bleu de l'application (disque bleu, casque et équipe en blanc), 100 % vectoriel
  function logo(doc, x, y, s) {
    const cx = x + s / 2, cy = y + s / 2;
    const half = (ox, oy, rx, ry) => { const n = 18, pts = []; for (let i = 0; i <= n; i++) { const a = Math.PI + Math.PI * i / n; pts.push([ox + rx * Math.cos(a), oy + ry * Math.sin(a)]); }
      const seg = pts.slice(1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]]); doc.lines(seg, pts[0][0], pts[0][1], [1, 1], 'F', true); };
    doc.setFillColor(37, 99, 235); doc.circle(cx, cy, s / 2, 'F');
    doc.setFillColor(255, 255, 255);
    half(cx, y + s * 0.53, s * 0.26, s * 0.25);
    doc.roundedRect(x + s * 0.23, y + s * 0.505, s * 0.54, s * 0.07, s * 0.035, s * 0.035, 'F');
    doc.setFillColor(37, 99, 235); doc.rect(cx - s * 0.023, y + s * 0.275, s * 0.046, s * 0.235, 'F');
    doc.setFillColor(255, 255, 255);
    [-0.1, 0, 0.1].forEach(dx => { doc.circle(cx + s * dx, y + s * 0.64, s * 0.032, 'F'); half(cx + s * dx, y + s * 0.73, s * 0.052, s * 0.05); });
    doc.setFont('helvetica', 'bold'); doc.setFontSize(s * 1.7);
    const tx = x + s * 1.25, ty = y + s * 0.62; doc.setTextColor(...rgb(COL.navy)); doc.text('SITE', tx, ty); const w = doc.getTextWidth('SITE'); doc.setTextColor(37, 99, 235); doc.text('TEAM', tx + w, ty);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(s * 0.5); doc.setTextColor(...rgb(COL.text)); doc.text('CONSTRUCTION MANAGEMENT', tx, y + s * 0.92);
  }
  /** icône vectorielle de statut centrée en (cx, cy), rayon r (mm) */
  function statusGlyph(doc, key, cx, cy, r) {
    const c = rgb(STATUS[key].draw); doc.setFillColor(...c); doc.setDrawColor(...c); doc.setLineWidth(r * 0.28);
    if (key === 'valide') { doc.circle(cx, cy, r, 'F'); doc.setDrawColor(255, 255, 255); doc.line(cx - r * 0.5, cy + r * 0.05, cx - r * 0.12, cy + r * 0.45); doc.line(cx - r * 0.12, cy + r * 0.45, cx + r * 0.55, cy - r * 0.4); }
    else if (key === 'reserve') { doc.triangle(cx, cy - r, cx - r * 1.1, cy + r * 0.85, cx + r * 1.1, cy + r * 0.85, 'F'); doc.setDrawColor(255, 255, 255); doc.line(cx, cy - r * 0.3, cx, cy + r * 0.25); doc.setFillColor(255, 255, 255); doc.circle(cx, cy + r * 0.55, r * 0.14, 'F'); }
    else if (key === 'attente') { doc.setLineWidth(r * 0.22); doc.triangle(cx - r * 0.75, cy - r, cx + r * 0.75, cy - r, cx, cy, 'F'); doc.triangle(cx, cy, cx - r * 0.75, cy + r, cx + r * 0.75, cy + r, 'F'); doc.line(cx - r * 0.9, cy - r, cx + r * 0.9, cy - r); doc.line(cx - r * 0.9, cy + r, cx + r * 0.9, cy + r); }
    else { doc.circle(cx, cy, r, 'F'); doc.setDrawColor(255, 255, 255); doc.setLineWidth(r * 0.2); doc.line(cx - r * 0.55, cy + r * 0.45, cx - r * 0.55, cy - r * 0.15); doc.line(cx - r * 0.55, cy - r * 0.15, cx + r * 0.1, cy - r * 0.15); doc.setFillColor(255, 255, 255); doc.triangle(cx + r * 0.05, cy - r * 0.6, cx + r * 0.05, cy + r * 0.3, cx + r * 0.7, cy - r * 0.15, 'F'); }
  }
  /** en-tête commun (logo, service, société, projet) ; renvoie y de départ du contenu */
  function pageHead(doc, W, M, meta, compact) {
    const s = compact ? 8 : 11; logo(doc, M, 8, s);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(compact ? 7 : 8); doc.setTextColor(...rgb(COL.text));
    const L = [`SERVICE QUALITÉ`, meta.company ? lat(meta.company) : '', 'Projet : ' + lat(meta.project || ''), meta.user ? 'Établi par : ' + lat(meta.user) : ''].filter(Boolean);
    const lg = meta.logo, lw = lg ? Math.min(26, 11 * (lg.ratio || 1)) : 0;
    if (lg) { try { doc.addImage(lg.dataUrl, lg.fmt || 'PNG', W - M - lw, 6, lw, lw / (lg.ratio || 1), undefined, 'FAST'); } catch (e) { /* logo illisible : en-tête sans logo */ } }
    L.forEach((t, i) => doc.text(lat(t), W - M - (lg ? lw + 3 : 0), 10 + i * 3.6, { align: 'right' }));
    doc.setDrawColor(...rgb(COL.cyan)); doc.setLineWidth(0.6); doc.line(M, 8 + s + 3, W - M, 8 + s + 3);
    return 8 + s + 8;
  }
  function pageFoot(doc, W, H, M, meta, n, total) {
    doc.setDrawColor(...rgb(COL.cyan)); doc.setLineWidth(0.5); doc.line(M, H - 11, W - M, H - 11);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(...rgb(COL.text));
    doc.text(lat(`SiteTeam / Quality Management - ${meta.project || ''} - Réf. ${meta.ref || ''}`), M, H - 6.5); doc.text(`Page ${n} / ${total}`, W - M, H - 6.5, { align: 'right' });
  }
  function stats(doc, x, y, w, cards) {
    const gap = 4, cw = (w - gap * (cards.length - 1)) / cards.length;
    cards.forEach((c, i) => { const cx = x + i * (cw + gap); doc.setFillColor(...rgb(COL.alt)); doc.roundedRect(cx, y, cw, 17, 2.5, 2.5, 'F'); if (c.key) statusGlyph(doc, c.key, cx + 6, y + 6.2, 2.1); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(...rgb(COL.navy)); doc.text(String(c.n), cx + (c.key ? 11 : 5), y + 8); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...rgb(COL.text)); doc.text(lat(c.label), cx + 5, y + 14); });
  }
  function legend(doc, x, y, W) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...rgb(COL.navy)); doc.text('Légende statuts :', x, y);
    let cx = x + 28; STATUS_ORDER.forEach(k => { statusGlyph(doc, k, cx + 1.6, y - 1, 1.6); doc.setFont('helvetica', 'normal'); doc.setTextColor(...rgb(COL.text)); doc.text(STATUS[k].label, cx + 4.5, y); cx += 28; });
    doc.setFont('helvetica', 'normal'); doc.text(lat('Documents : Disponible / Manquant / En attente / Inaccessible / N/A (non applicable). En attente = contrôle non réalisé, pièce pas encore due.'), x, y + 4.6);
  }
  const cellFill = (doc, x, y, w, h, hex) => { doc.setFillColor(...rgb(hex)); doc.rect(x, y, w, h, 'F'); };

  /** Rapport général : A3 paysage, tableau à en-tête répété, lignes jamais coupées, icône + texte pour chaque statut. */
  function reportPdf(recs, jsPDF, meta) {
    const doc = new jsPDF({ unit: 'mm', format: 'a3', orientation: 'landscape' }), W = 420, H = 297, M = 12, c = counts(recs);
    const widths = [22, 14, 18, 48, 28, 28, 24, 24, 26, 24, 24, 80, 36], heads = ['Date', 'Zone', 'Niveau', 'Ouvrage', 'Contrôle', 'Statut', 'PV', 'Topo', 'Implantation', 'Labo', 'Listing', 'Observation', 'Technicien'];
    let y = pageHead(doc, W, M, meta, false);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.setTextColor(...rgb(COL.navy)); doc.text('RAPPORT DES RÉCEPTIONS', M, y + 2); y += 8;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...rgb(COL.text));
    doc.text(lat(meta.periodLabel + (meta.sub ? '  |  ' + meta.sub : '')), M, y); y += 4.6;
    doc.text(lat(`Filtres : ${meta.filters}  |  Édité le ${meta.generated} (heure du Maroc)  |  Réf. ${meta.ref}`), M, y); y += 7;
    stats(doc, M, y, W - 2 * M, [{ n: c.controles, label: 'Contrôles' }, { n: c.st.valide, label: 'Validés', key: 'valide' }, { n: c.st.reserve, label: 'Réserves', key: 'reserve' }, { n: c.st.attente, label: 'En attente', key: 'attente' }, { n: c.st.reporte, label: 'Reportés', key: 'reporte' }]); y += 23;
    const head = yy => { let x = M; cellFill(doc, M, yy, W - 2 * M, 7.5, COL.navy); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(255, 255, 255); heads.forEach((h, i) => { doc.text(lat(h), x + 1.8, yy + 5); x += widths[i]; }); doc.setDrawColor(...rgb(COL.cyan)); doc.setLineWidth(0.5); doc.line(M, yy + 7.5, W - M, yy + 7.5); return yy + 7.5; };
    y = head(y); doc.setFontSize(8);
    recs.forEach((r, ri) => {
      const cells = [frDate(r.date), r.zone, r.niv, r.ouvrage, r.controle, null, ...DOC_COLS.map(([k]) => r.docs[k].state), r.obs, r.tech];
      const wrapped = cells.map((v, i) => v == null ? [''] : doc.splitTextToSize(lat(v), widths[i] - 3.6).slice(0, 12)), lines = Math.max(1, ...wrapped.map(a => a.length)), h = Math.max(7, lines * 3.7 + 3.2);
      if (y + h > H - 16) { doc.addPage(); y = pageHead(doc, W, M, meta, true) ; y = head(y); doc.setFontSize(8); }
      let x = M; if (ri % 2) cellFill(doc, M, y, W - 2 * M, h, COL.alt);
      cells.forEach((v, i) => {
        if (i === 5) { cellFill(doc, x, y, widths[i], h, STATUS[r.st].fill); statusGlyph(doc, r.st, x + 3.6, y + 3.6, 1.7); doc.setFont('helvetica', 'normal'); doc.setTextColor(...rgb(STATUS[r.st].color)); doc.text(lat(STATUS[r.st].label), x + 7.2, y + 4.4); }
        else if (i >= 6 && i <= 10) { const s = DOC_STATE[v]; cellFill(doc, x, y, widths[i], h, s.fill); doc.setFont('helvetica', 'normal'); doc.setTextColor(...rgb(s.color)); doc.text(lat(v + (r.docs[DOC_COLS[i - 6][0]].n > 1 ? ' (' + r.docs[DOC_COLS[i - 6][0]].n + ')' : '')), x + 1.8, y + 4.4); }
        else { doc.setFont('helvetica', 'normal'); doc.setTextColor(30, 41, 59); wrapped[i].forEach((t, k) => doc.text(t, x + 1.8, y + 4.4 + k * 3.7)); }
        x += widths[i];
      });
      doc.setDrawColor(...rgb(COL.line)); doc.setLineWidth(0.15); doc.line(M, y + h, W - M, y + h); y += h;
    });
    if (!recs.length) { doc.setFont('helvetica', 'italic'); doc.setFontSize(9); doc.setTextColor(...rgb(COL.text)); doc.text('Aucun contrôle ne correspond à cette période et à ces filtres.', M + 2, y + 6); y += 10; }
    if (y + 14 > H - 14) { doc.addPage(); y = pageHead(doc, W, M, meta, true); }
    legend(doc, M, y + 7, W);
    const total = doc.getNumberOfPages(); for (let i = 1; i <= total; i++) { doc.setPage(i); pageFoot(doc, W, H, M, meta, i, total); }
    return new Uint8Array(doc.output('arraybuffer'));
  }

  /** Fiche individuelle d'un contrôle : A4 portrait, identification, pièces, justificatifs (chemins relatifs). */
  function fichePdf(rec, files, jsPDF, meta) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' }), W = 210, H = 297, M = 14; let y = pageHead(doc, W, M, meta, false);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(...rgb(COL.navy)); doc.text('FICHE INDIVIDUELLE DE CONTRÔLE', M, y + 2); y += 7;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...rgb(COL.text)); doc.text(lat(`Date : ${frDate(rec.date)}  |  Réf. ${meta.ref}`), M, y); y += 8;
    const tab = (heads, rows, widths, draw) => {
      const th = 7; cellFill(doc, M, y, W - 2 * M, th, COL.navy); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(255, 255, 255); let x = M; heads.forEach((h, i) => { doc.text(lat(h), x + 2, y + 4.8); x += widths[i]; }); y += th;
      rows.forEach((r, ri) => {
        const wr = r.map((v, i) => v == null ? [''] : doc.splitTextToSize(lat(v), widths[i] - 4).slice(0, 14)), h = Math.max(8, Math.max(...wr.map(a => a.length)) * 4 + 3.5);
        if (y + h > H - 18) { doc.addPage(); y = pageHead(doc, W, M, meta, true); }
        if (ri % 2) cellFill(doc, M, y, W - 2 * M, h, COL.alt); let xx = M;
        r.forEach((v, i) => { const dr = draw && draw(ri, i, xx, y, widths[i], h, v); if (!dr) { doc.setFont('helvetica', i === 0 ? 'bold' : 'normal'); doc.setFontSize(9); doc.setTextColor(30, 41, 59); wr[i].forEach((t, k) => doc.text(t, xx + 2, y + 5 + k * 4)); } xx += widths[i]; });
        doc.setDrawColor(...rgb(COL.line)); doc.setLineWidth(0.15); doc.line(M, y + h, W - M, y + h); y += h;
      }); y += 6;
    };
    tab(['Identification', 'Valeur'], [['Ouvrage', rec.ouvrage], ['Zone / Niveau', `${rec.zone || '-'} / ${rec.niv || '-'}`], ['Contrôle / Statut', null], ['Date de réception', frDate(rec.date)], ['Lot', rec.lot || '-'], ['Technicien', rec.tech || '-'], ['Observation', rec.obs || '-']], [52, W - 2 * M - 52],
      (ri, ci, x, yy, w, h) => { if (ri === 2 && ci === 1) { doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(30, 41, 59); doc.text(lat(rec.controle + ' /'), x + 2, yy + 5.2); const tw = doc.getTextWidth(lat(rec.controle + ' / ')); statusGlyph(doc, rec.st, x + 2 + tw + 2.2, yy + 4.2, 1.9); doc.setTextColor(...rgb(STATUS[rec.st].color)); doc.text(STATUS[rec.st].label, x + 2 + tw + 6, yy + 5.2); return true; } return false; });
    tab(['Pièce', 'État', 'Fichiers'], DOC_COLS.map(([k, l]) => [l, rec.docs[k].state, rec.docs[k].n ? `${rec.docs[k].acc} / ${rec.docs[k].n} disponible(s)` : '-']), [52, 50, W - 2 * M - 102],
      (ri, ci, x, yy, w, h, v) => { if (ci === 1) { const s = DOC_STATE[v]; cellFill(doc, x, yy, w, h, s.fill); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...rgb(s.color)); doc.text(lat(v), x + 2, yy + 5.2); return true; } return false; });
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...rgb(COL.navy)); doc.text('Anomalies et justificatifs', M, y); y += 5;
    const fl = (files || []);
    if (!fl.length) { doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...rgb(COL.text)); doc.text('Aucun justificatif joint à ce contrôle (aucune pièce simulée).', M, y + 2); y += 8; }
    else tab(['Catégorie', 'Fichier (dossier relatif)', 'Taille'], fl.map(f => [f.categorie, f.chemin, f.humanSize || '-']), [38, W - 2 * M - 60, 22]);
    const total = doc.getNumberOfPages(); for (let i = 1; i <= total; i++) { doc.setPage(i); pageFoot(doc, W, H, M, meta, i, total); }
    return new Uint8Array(doc.output('arraybuffer'));
  }

  // ---------- classeur XLSX ----------
  const XSTYLES = (() => {
    const s = { title: { b: 1, sz: 13, color: 'FFFFFF', fill: COL.navy, v: 'center' }, sub: { b: 1, sz: 10, color: 'FFFFFF', fill: COL.cyan, v: 'center' }, head: { b: 1, sz: 10, color: 'FFFFFF', fill: COL.navy, border: COL.line, h: 'center', wrap: 1 }, meta: { sz: 9, color: COL.text }, kpi: { b: 1, sz: 12, color: COL.navy, fill: COL.alt, h: 'center', border: COL.line }, kpiL: { sz: 9, color: COL.text, fill: COL.alt, border: COL.line }, leg: { sz: 9, color: COL.text, wrap: 1 } };
    [0, 1].forEach(a => { const f = a ? COL.alt : 'FFFFFF'; s['t' + a] = { sz: 10, color: '1E293B', fill: f, border: COL.line, wrap: 1 }; s['d' + a] = { sz: 10, color: '1E293B', fill: f, border: COL.line, numFmt: 'dd/mm/yyyy', h: 'center' }; s['c' + a] = { sz: 10, color: '1E293B', fill: f, border: COL.line, h: 'center' }; s['l' + a] = { sz: 10, color: '0B6FA0', fill: f, border: COL.line }; });
    STATUS_ORDER.forEach(k => { s['st_' + k] = { b: 1, sz: 10, color: STATUS[k].color, fill: STATUS[k].fill, border: COL.line }; });
    Object.keys(DOC_STATE).forEach(k => { s['ds_' + k] = { sz: 10, color: DOC_STATE[k].color, fill: DOC_STATE[k].fill, border: COL.line, h: 'center' }; });
    return s;
  })();
  const XCOLS = ['Date', 'Zone', 'Niveau', 'Ouvrage', 'Contrôle', 'Statut', 'PV', 'Topo', 'Implantation', 'Labo', 'Listing', 'Observation', 'Responsable', 'Dossier ouvrage', 'Partie', 'Labo 7J', 'Labo 28J', 'Photos', 'Réserves', 'Retours', 'Croquis', 'Complétude'];
  const XW = [13, 8, 10, 26, 14, 14, 13, 13, 14, 13, 13, 40, 18, 30, 10, 10, 10, 9, 9, 9, 9, 12];
  // V9 : colonnes de premier niveau ajoutées en fin de tableau (les colonnes historiques gardent leur position)
  const XLAST = () => QXlsx.colName(XCOLS.length - 1);
  const ageN = (it, age) => { const m = it.meta || {}; return ((it.docs && it.docs.labo && it.docs.labo.files) || []).filter(f => (m[f.id] || {}).age === age).length; };
  const complOf = r => { const req = DOC_COLS.map(([k]) => r.docs[k].state).filter(x => x !== 'N/A' && x !== 'En attente'); if (!req.length) return 'N/A'; return Math.round(req.filter(x => x === 'Disponible').length / req.length * 100) + ' %'; };
  const sheetName = (s, used) => { let n = String(s).replace(/[\\/?*\[\]:']/g, '-').slice(0, 31) || 'Feuille', k = 2; while (used.has(n.toLowerCase())) n = n.slice(0, 28) + '_' + k++; used.add(n.toLowerCase()); return n; };
  function dataSheet(name, title, recs, meta, links) {
    const rows = [[{ v: 'SITETEAM | QUALITY MANAGEMENT', s: 'title' }], [{ v: `${title} | ${meta.project} | ${meta.periodLabel}`, s: 'sub' }], [{ v: `Filtres : ${meta.filters} | Édité le ${meta.generated} | Réf. ${meta.ref}`, s: 'meta' }], XCOLS.map(h => ({ v: h, s: 'head' }))];
    recs.forEach((r, i) => {
      const a = i % 2, lk = links && links[r.id + '|' + r.date];
      rows.push([{ d: r.date, s: 'd' + a }, { v: r.zone, s: 'c' + a }, { v: r.niv, s: 'c' + a }, { v: r.ouvrage, s: 't' + a }, { v: r.controle, s: 't' + a }, { v: STATUS[r.st].txt, s: 'st_' + r.st }, ...DOC_COLS.map(([k]) => ({ v: r.docs[k].state, s: 'ds_' + r.docs[k].state })), { v: r.obs, s: 't' + a }, { v: r.tech, s: 't' + a }, lk ? { f: `HYPERLINK("${lk.replace(/"/g, '')}","Ouvrir")`, v: 'Ouvrir', s: 'l' + a } : { v: '', s: 't' + a },
        { v: (r.item && r.item.partie) || '', s: 'c' + a }, { v: ageN(r.item || {}, '7J'), s: 'c' + a }, { v: ageN(r.item || {}, '28J'), s: 'c' + a }, ...['photos', 'reserves', 'retours', 'croquis'].map(k => ({ v: ((r.item && r.item.counts) || {})[k] || 0, s: 'c' + a })), { v: complOf(r), s: 'c' + a }]);
    });
    const n = 4 + recs.length, last = Math.max(5, n);
    const cf = [{ sqref: `F5:F${last}`, p0: 1, rules: STATUS_ORDER.map((k, i) => ({ text: STATUS[k].label, dxf: i })) }, { sqref: `G5:K${last}`, p0: 10, rules: Object.keys(DOC_STATE).map((k, i) => ({ text: k, dxf: 4 + i })) }];
    return { name, tab: COL.cyan, rows, widths: XW, freeze: { row: 4 }, filter: `A4:${XLAST()}${last}`, merges: [`A1:${XLAST()}1`, `A2:${XLAST()}2`, `A3:${XLAST()}3`], titleRows: '$4:$4', cf, heights: { 1: 22, 2: 18, 4: 28 }, footer: `&LSiteTeam / Quality Management - ${meta.ref}&RPage &P / &N` };
  }
  const DXFS = [...STATUS_ORDER.map(k => ({ fill: STATUS[k].fill, color: STATUS[k].color })), ...Object.keys(DOC_STATE).map(k => ({ fill: DOC_STATE[k].fill, color: DOC_STATE[k].color }))];
  /** logo (dataUrl PNG/JPEG) → octets pour l'image Excel ; null si absent/illisible */
  function logoBytes(lg) {
    try {
      const m = lg && /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(lg.dataUrl || ''); if (!m) return null;
      const bin = typeof atob === 'function' ? atob(m[2]) : Buffer.from(m[2], 'base64').toString('binary');
      const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
      return { bytes: b, ext: /jp/i.test(m[1]) ? 'jpeg' : 'png', ratio: lg.ratio || 1 };
    } catch (e) { return null; }
  }
  /** 1.0.405 — page(s) de synthèse : cercles (PV reçus / livrés / manquants, Topo, Labo, Listing) et tableau des pièces manquantes, avec l'en-tête commun.
   *  S = recStats() (reception.js) ; missing = missingRecs(model(items)) ; o = { stats, missing, title }. */
  function statsPdf(S, missing, jsPDF, meta, o = {}) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' }), W = 210, H = 297, M = 12, CW = W - 2 * M;
    let y = pageHead(doc, W, M, meta, false);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(...rgb(COL.navy)); doc.text(lat(o.title || 'STATISTIQUES DU SUIVI TECHNIQUE'), M, y + 2); y += 8;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...rgb(COL.text));
    doc.text(lat(meta.periodLabel + (meta.sub ? '  |  ' + meta.sub : '')), M, y); y += 4.4; doc.text(lat('Filtres : ' + (meta.filters || 'Aucun filtre')), M, y, { maxWidth: CW }); y += 8;
    const arc = (cx, cy, r, pc, hex) => {
      doc.setLineWidth(3.2); doc.setDrawColor(226, 232, 240); doc.circle(cx, cy, r, 'S');
      if (!(pc > 0)) return; doc.setDrawColor(...rgb(hex));
      if (pc >= 100) { doc.circle(cx, cy, r, 'S'); return; }
      const n = Math.max(3, Math.ceil(pc * 1.2)); let a0 = -Math.PI / 2, px = cx + r * Math.cos(a0), py = cy + r * Math.sin(a0);
      for (let i = 1; i <= n; i++) { const a = -Math.PI / 2 + 2 * Math.PI * (pc / 100) * i / n, x = cx + r * Math.cos(a), yy = cy + r * Math.sin(a); doc.line(px, py, x, yy); px = x; py = yy; }
    };
    if (o.stats !== false && S) {
      const P = S.pv, D = S.recep != null ? S.recep : P.due, R = [['PV reçus', P.recu, D, '16B981', 'réceptionnés'], ['PV livrés', P.livre, D, '2C9BE6', 'réceptionnés'], ['PV manquants', P.manque, D, 'EF4444', 'réceptionnés'],
        ['Topo', S.topo.n, D, '0EA5C6', 'réceptionnés'], ['Labo', S.labo.n, D, '8B5CF6', 'réceptionnés'], ['Listing', S.listing.n, D, 'F59E0B', 'réceptionnés']];
      const cw = CW / 3;
      doc.setFillColor(...rgb(COL.alt)); doc.roundedRect(M, y, CW, 14, 2.5, 2.5, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...rgb(COL.navy));
      doc.text(lat(`${S.N} ouvrage${S.N > 1 ? 's' : ''}  |  ${D} réceptionné${D > 1 ? 's' : ''}  |  ${S.complet} complet${S.complet > 1 ? 's' : ''}  |  ${S.reserves} réserve${S.reserves > 1 ? 's' : ''}`), M + 5, y + 8.6); y += 20;
      R.forEach(([lab, n, tot, hex, unit], i) => {
        const col = i % 3, row = Math.floor(i / 3), cx = M + cw * (col + 0.5), cy = y + 16 + row * 52, pc = tot ? Math.round(n * 100 / tot) : 0;
        arc(cx, cy, 13, pc, hex);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...rgb(COL.navy)); doc.text(pc + ' %', cx, cy + 1.8, { align: 'center' });
        doc.setFontSize(9.5); doc.text(lat(lab), cx, cy + 22, { align: 'center' });
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...rgb(COL.text)); doc.text(lat(`${n} / ${tot} ${unit}`), cx, cy + 26.5, { align: 'center' });
      });
      y += 2 * 52 + 2;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...rgb(COL.text));
      doc.text(lat('PV, Topo, Labo, Listing : comptés sur les ouvrages réceptionnés (validés + réserve) ; les ouvrages en attente ne sont pas comptés.'), M, y, { maxWidth: CW }); y += 10;
    }
    if (o.missing !== false) {
      const ensure = h => { if (y + h > H - 16) { doc.addPage(); y = pageHead(doc, W, M, meta, true) + 2; } };
      ensure(30); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...rgb(COL.navy)); doc.text('PIÈCES MANQUANTES', M, y); y += 6;
      const widths = [22, 14, 20, 66, CW - 122], heads = ['Date', 'Zone', 'Niveau', 'Ouvrage', 'Pièces manquantes'];
      const head = () => { doc.setFillColor(...rgb(COL.navy)); doc.rect(M, y, CW, 7, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(255, 255, 255); let x = M; heads.forEach((h, i) => { doc.text(lat(h), x + 2, y + 4.8); x += widths[i]; }); y += 7; };
      if (!missing || !missing.length) { doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...rgb(COL.text)); doc.text('Aucune pièce manquante sur cette sélection.', M, y + 4); y += 10; }
      else {
        head(); let a = 0;
        missing.forEach(r => {
          const miss = DOC_COLS.filter(([k]) => r.docs[k].state === 'Manquant' || r.docs[k].state === 'Inaccessible').map(([k, l]) => l + (r.docs[k].state === 'Inaccessible' ? ' (inaccessible)' : '')).join(', ');
          const cells = [frDate(r.date), r.zone, r.niv, r.ouvrage, miss], lines = cells.map((c, i) => doc.splitTextToSize(lat(c), widths[i] - 3)), h = Math.max(...lines.map(l => l.length)) * 3.7 + 2.6;
          if (y + h > H - 16) { doc.addPage(); y = pageHead(doc, W, M, meta, true) + 2; head(); a = 0; }
          if (a % 2) { doc.setFillColor(...rgb(COL.alt)); doc.rect(M, y, CW, h, 'F'); }
          doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(30, 41, 59); let x = M; lines.forEach((l, i) => { doc.text(l, x + 2, y + 4.2); x += widths[i]; });
          doc.setDrawColor(...rgb(COL.line)); doc.setLineWidth(0.15); doc.line(M, y + h, W - M, y + h); y += h; a++;
        });
      }
    }
    const total = doc.getNumberOfPages(); for (let i = 1; i <= total; i++) { doc.setPage(i); pageFoot(doc, W, H, M, meta, i, total); }
    return new Uint8Array(doc.output('arraybuffer'));
  }

  function workbook(recs, meta, fflate, { links, perDay = true, only = null, pv = null } = {}) {
    const used = new Set(), sheets = [];
    const nm = sheetName('Réceptions', used), c = counts(recs), nS = 4 + recs.length, rg = `'${nm}'!`;
    const R = (col) => `${rg}${col}5:${col}${Math.max(5, nS)}`;
    const syn = [[{ v: 'SITETEAM | QUALITY MANAGEMENT', s: 'title' }], [{ v: `SYNTHÈSE | ${meta.project} | ${meta.periodLabel}`, s: 'sub' }], [{ v: `Filtres : ${meta.filters} | Édité le ${meta.generated} | Réf. ${meta.ref}`, s: 'meta' }], [],
      [{ v: 'Indicateur', s: 'head' }, { v: 'Valeur', s: 'head' }],
      [{ v: 'Nombre de contrôles', s: 'kpiL' }, { f: `COUNTA(${R('D')})`, v: c.controles, s: 'kpi' }],
      ...STATUS_ORDER.map(k => [{ v: STATUS[k].txt, s: 'st_' + k }, { f: `COUNTIF(${R('F')},"*${STATUS[k].label}")`, v: c.st[k], s: 'kpi' }]),
      [{ v: 'Contrôles réalisés (Validé + Réserve)', s: 'kpiL' }, { f: `COUNTIF(${R('F')},"*Validé")+COUNTIF(${R('F')},"*Réserve")`, v: c.realises, s: 'kpi' }],
      [{ v: 'Contrôles planifiés ou reportés (Attente + Reporté)', s: 'kpiL' }, { f: `COUNTIF(${R('F')},"*Attente")+COUNTIF(${R('F')},"*Reporté")`, v: c.planifies, s: 'kpi' }],
      [{ v: 'Ouvrages distincts', s: 'kpiL' }, { v: c.ouvrages, s: 'kpi' }], [],
      [{ v: 'Pièces (PV, Topo, Implantation, Labo, Listing)', s: 'head' }, { v: 'Nombre', s: 'head' }],
      ...Object.keys(DOC_STATE).map(k => [{ v: k, s: 'ds_' + k }, { f: `COUNTIF(${rg}G5:K${Math.max(5, nS)},"${k}")`, v: c.docs[k], s: 'kpi' }]), [],
      [{ v: 'Légende', s: 'head' }, { v: '', s: 'head' }],
      [{ v: 'Statuts : ⚠️ Réserve · ✅ Validé · ⏳ Attente · ↪ Reporté. Documents : Disponible / Manquant / En attente (contrôle non réalisé) / Inaccessible / N/A (exclu du dénominateur).', s: 'leg' }],
      [{ v: 'Complétude documentaire = pièces disponibles ÷ pièces requises (hors N/A). La réception technique n’équivaut pas à la conformité documentaire.', s: 'leg' }]];
    if (pv) { const li = syn.findIndex(r => r[0] && r[0].v === 'Légende'), add = [[{ v: 'Pièces (ouvrages réceptionnés)', s: 'head' }, { v: 'Nombre', s: 'head' }], [{ v: 'Ouvrages réceptionnés (validés + réserve)', s: 'kpiL' }, { v: pv.due, s: 'kpi' }], [{ v: 'PV reçus', s: 'kpiL' }, { v: pv.recu, s: 'kpi' }], [{ v: 'PV livrés', s: 'kpiL' }, { v: pv.livre, s: 'kpi' }], [{ v: 'PV manquants', s: 'kpiL' }, { v: pv.manque, s: 'kpi' }], ...(pv.topo == null ? [] : [[{ v: 'Topo reçues', s: 'kpiL' }, { v: pv.topo, s: 'kpi' }], [{ v: 'Labo reçus', s: 'kpiL' }, { v: pv.labo, s: 'kpi' }], [{ v: 'Listing reçus', s: 'kpiL' }, { v: pv.listing, s: 'kpi' }]]), [{ v: 'PV, Topo, Labo, Listing : comptés sur les ouvrages réceptionnés (validés + réserve) ; les ouvrages en attente ne sont pas comptés.', s: 'leg' }], []]; syn.splice(li < 0 ? syn.length : li, 0, ...add); }
    const want = k => !only || only.has(k);
    if (want('syn')) sheets.push({ name: sheetName('Synthèse', used), tab: COL.navy, rows: syn, widths: [52, 16], merges: ['A1:B1', 'A2:B2', 'A3:B3'], heights: { 1: 22, 2: 18, 4: 6 }, portrait: true, paper: 9, footer: `&LSiteTeam / Quality Management - ${meta.ref}&RPage &P / &N` });
    if (want('recs')) { sheets.push({ ...dataSheet(nm, 'RÉCEPTIONS', recs, meta, links), name: nm }); used.add(nm.toLowerCase()); }
    const miss = missingRecs(recs); if (want('miss')) sheets.push(dataSheet(sheetName('Pièces manquantes', used), 'PIÈCES MANQUANTES', miss, meta, links));
    if (perDay && !only && meta.period && meta.period.days > 1 && meta.period.days <= 31) [...new Set(recs.map(r => r.date))].forEach(d => sheets.push(dataSheet(sheetName('Jour ' + d, used), 'JOURNALIER ' + frDate(d), recs.filter(r => r.date === d), meta, links)));
    return QXlsx.build(sheets, { fflate, logo: logoBytes(meta.logo), styles: XSTYLES, dxfs: DXFS, title: 'Suivi qualité ' + meta.project, now: meta.now });
  }

  const TOPO_SUBS = { coffrage: 'Implantation du coffrage', apres: 'Contrôle après coulage' };
  /** Titre exact de section : catégorie, ou sous-type Topo, ou « Fiche Labo 7J · lot X » (métadonnées additives portées par l'item). */
  function subTitle(it, k, f) {
    const m = ((it && it.meta) || {})[f.id] || {};
    if (k === 'topo') return TOPO_SUBS[m.sub] || CAT_LABEL.topo;
    if (k === 'labo') { const p = m.pid && ((it.prelev || {})[m.pid]); return CAT_LABEL.labo + (m.age ? ' ' + m.age : '') + (p && p.lot ? ' · lot ' + p.lot : ''); }
    return CAT_LABEL[k];
  }
  // ---------- arborescence du dossier ----------
  const slug = (s, n) => QZip.slug(s, n);
  const humanSize = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' Mo' : n >= 1024 ? Math.round(n / 1024) + ' Ko' : n + ' o';
  /** Construit le dossier : { entries, manifest, missing, recsByPath } — aucune lecture réseau, aucun faux fichier. */
  function plan(recs, opt) {
    const used = new Set(), entries = [], manifest = [], missing = [], links = {}, dirs = new Map(), fiches = [];
    const per = opt.period && opt.period.days > 1, byDate = per && opt.layout !== 'ouvrage';
    const scopeKey = r => (byDate ? r.date + '|' : '') + r.key;
    const cnt = new Map(); recs.forEach(r => cnt.set(scopeKey(r), (cnt.get(scopeKey(r)) || 0) + 1));
    const nameOf = r => `${QZip.zoneTag(r.zone)}_${slug(r.niv || 'SansNiveau', 14)}_${r.item && r.item.partie ? 'Partie_' + slug(r.item.partie, 10) + '_' : ''}${slug(r.ouvrage || r.id, 34)}_${slug(String(r.id || '').replace(/[^A-Za-z0-9]/g, '').slice(-6) || 'ID', 8)}`;   // V9 : dossier identifié (zone / niveau / ouvrage / ID)
    const ovFolder = new Map();
    recs.forEach(r => {
      const base = (byDate ? `Par_date/${r.date}/` : 'Ouvrages/'), sk = scopeKey(r);
      let ov = ovFolder.get(sk); if (!ov) { ov = QZip.uniquePath(used, base + nameOf(r)); ovFolder.set(sk, ov); }
      let dir = ov; if (cnt.get(sk) > 1) { dir = QZip.uniquePath(used, `${ov}/${r.date}_${slug(r.controle, 20)}`); }
      dirs.set(r.id + '|' + r.date, dir); links[r.id + '|' + r.date] = opt.relPrefix + dir + '/';
    });
    // pièces originales
    recs.forEach(r => {
      const dir = dirs.get(r.id + '|' + r.date); const files = [];
      ALL_CATS.forEach(k => {
        if (opt.cats && !opt.cats.includes(k)) return; const d = (r.item.docs[k] || { files: [] });
        (d.files || []).forEach((f, i) => {
          const rev = 'R' + String(i + 1).padStart(2, '0');
          if (!f.blob) { missing.push({ date: r.date, zone: r.zone, niv: r.niv, ouvrage: r.ouvrage, cat: CAT_LABEL[k], fichier: f.name || '', raison: f.reason || 'Fichier inaccessible sur cet appareil' }); return; }
          const ext = QZip.extOf(f.name, f.mime || f.blob.type), nm = `${SHORT[k]}_${nameOf(r)}_${String(r.date).replace(/-/g, '')}_${rev}.${ext}`, path = QZip.uniquePath(used, `${dir}/${zipFolder(k, r, f)}/${nm}`);
          entries.push({ path, blob: f.blob, expect: f.sha256 });
          const m = { chemin: path, ouvrageId: r.id, ouvrage: r.ouvrage, zone: r.zone, niveau: r.niv, controle: r.controle, dateReception: r.date, categorie: subTitle(r.item, k, f), etat: r.docs[k] ? r.docs[k].state : '', revision: rev, nomOrigine: f.name || '', mime: f.mime || f.blob.type || '', taille: f.blob.size, ajouteLe: f.at ? casaYmd(f.at) : '', auteur: f.author || '' };
          manifest.push(m); files.push({ categorie: CAT_LABEL[k], chemin: path.slice(dir.length + 1), taille: f.blob.size, humanSize: humanSize(f.blob.size) });
        });
      });
      DOC_COLS.forEach(([k, l]) => { const s = r.docs[k].state; if (s === 'Manquant' || s === 'Inaccessible') missing.push({ date: r.date, zone: r.zone, niv: r.niv, ouvrage: r.ouvrage, cat: l, fichier: '', raison: s === 'Manquant' ? 'Aucune pièce enregistrée' : 'Toutes les pièces sont inaccessibles sur cet appareil' }); });
      fiches.push({ rec: r, dir, files });
    });
    // PV du jour (niveau tableau, partagés entre ouvrages) : copiés à part, jamais attribués à un ouvrage
    (opt.dayPv || []).forEach(p => (p.files || []).forEach((f, i) => {
      if (!f.blob) { missing.push({ date: p.date, zone: '', niv: '', ouvrage: 'PV du jour', cat: 'PV du jour', fichier: f.name || '', raison: f.reason || 'Fichier inaccessible sur cet appareil' }); return; }
      const path = QZip.uniquePath(used, `PV_du_jour/${p.date}/PV_${String(p.date).replace(/-/g, '')}_R${String(i + 1).padStart(2, '0')}.${QZip.extOf(f.name, f.mime || f.blob.type)}`);
      entries.push({ path, blob: f.blob, expect: f.sha256 }); manifest.push({ chemin: path, ouvrageId: '', ouvrage: 'PV du jour (tableau)', zone: '', niveau: '', controle: p.type || '', dateReception: p.date, categorie: 'PV du jour', etat: 'Disponible', revision: 'R' + String(i + 1).padStart(2, '0'), nomOrigine: f.name || '', mime: f.mime || f.blob.type || '', taille: f.blob.size, ajouteLe: f.at ? casaYmd(f.at) : '', auteur: f.author || '' });
    }));
    return { entries, manifest, missing, links, fiches, dirs };
  }

  /** Génération complète. kind : 'pdf' | 'pdffull' | 'xlsx' | 'zip'. items = QD.collect. */
  async function build(items, o) {
    const recs = model(items), c = counts(recs), now = o.now || Date.now(), p = o.period;
    const label = p.du === p.au ? `Date : ${frDate(p.du)}` : `Du ${frDate(p.du)} au ${frDate(p.au)}`;
    const ref = o.ref || ('QX-' + p.du.replace(/-/g, '') + (p.du === p.au ? '' : '-' + p.au.replace(/-/g, '')) + '-' + (now % 46656).toString(36).toUpperCase().padStart(3, '0'));
    const meta = { logo: o.logo || null, project: o.project || 'Projet', company: o.company || '', user: String(o.user || '').trim().slice(0, 60), periodLabel: label, sub: o.sub || '', filters: o.filtersText || 'Aucun filtre', generated: frDateTime(now), ref, period: p, now };
    if (!recs.length && !o.allowEmpty) { const e = new Error('Aucun contrôle sur cette période avec ces filtres'); e.code = 'EMPTY'; throw e; }
    const signal = o.signal, check = () => { if (signal && signal.aborted) throw QZip.abortError(); };
    const base = QZip.slug(o.project || 'Projet', 40) + '_Qualite_' + (p.du === p.au ? p.du : `${p.du}_au_${p.au}`);
    if (o.kind === 'pdf') { check(); return { kind: 'pdf', name: base + '.pdf', mime: 'application/pdf', bytes: reportPdf(recs, o.jsPDF, meta), recs, counts: c, meta, missing: [] }; }
    if (o.kind === 'xlsx') { check(); return { kind: 'xlsx', name: base + '.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', bytes: workbook(recs, meta, o.fflate, { only: o.only || null, pv: o.pv || null }), recs, counts: c, meta, missing: [] }; }
    if (o.kind === 'pdffull') {
      // PDF complet : synthèse + annexes originales, un chapitre par ouvrage, un séparateur par catégorie (titres exacts)
      check(); const QF = o.QFull; if (!QF) throw new Error('Module PDF complet indisponible');
      const cats = o.cats || ALL_CATS, chapters = [], byKey = new Map();
      const mapF = fl => fl.map(f => ({ name: f.name, mime: f.mime || (f.blob && f.blob.type) || '', blob: f.blob || null }));
      const dayPv = items.filter(it => String(it.id).startsWith('pv-')).map(it => ({ date: it.date, type: it.type || it.step, files: ((it.docs || {}).pv || {}).files || [] })).filter(x => x.files.length);
      if (dayPv.length) chapters.push({ title: 'PV du jour', sub: '', sections: dayPv.map(x => ({ title: 'PV ' + (x.type || '') + ' — ' + frDate(x.date), files: mapF(x.files) })) });
      recs.forEach(r => {
        let ch = byKey.get(r.key);
        if (!ch) { ch = { title: [r.ouvrage || r.id, r.niv, r.zone].filter(Boolean).join(' · '), sub: '', sections: [] }; byKey.set(r.key, ch); chapters.push(ch); }
        cats.forEach(k => { const fl = ((r.item.docs[k] || {}).files) || []; if (!fl.length) return;
          const groups = new Map(); fl.forEach(f => { const lb = subTitle(r.item, k, f); if (!groups.has(lb)) groups.set(lb, []); groups.get(lb).push(f); });
          [...groups].sort((a, b) => a[0].localeCompare(b[0], 'fr')).forEach(([lb, g]) => ch.sections.push({ title: lb + ' — ' + frDate(r.date) + (r.controle ? ' · ' + r.controle : ''), files: mapF(g) })); });
      });
      const full = chapters.filter(ch => ch.sections.length);
      const out = await QF.build(full, { PDFLib: o.PDFLib, summaryBytes: reportPdf(recs, o.jsPDF, meta), meta, toJpeg: o.toJpeg, signal, onProgress: o.onProgress });
      return { kind: 'pdffull', name: base + '_complet.pdf', mime: 'application/pdf', bytes: out.bytes, recs, counts: c, meta, missing: out.unreadable || [], pages: out.pages, files: out.files };
    }
    const root = base + '/', pl = plan(recs, { period: p, layout: o.layout, cats: o.cats, dayPv: items.filter(it => String(it.id).startsWith('pv-')).map(it => ({ date: it.date, type: it.type || it.step, files: ((it.docs || {}).pv || {}).files || [] })), relPrefix: '' });
    // empreintes : une passe par fichier (mémoire bornée), comparaison avec l'empreinte d'import
    const total = pl.entries.reduce((n, e) => n + e.blob.size, 0); let done = 0; const sha = new Map();
    for (const e of pl.entries) { check(); e.dg = await QZip.digest(e.blob, { signal, onBytes: n => { done += n; o.onProgress && o.onProgress({ done, total, path: e.path }); } }); sha.set(e.path, e.dg); }
    pl.manifest.forEach(m => { const e = pl.entries.find(x => x.path === m.chemin), dg = sha.get(m.chemin); m.sha256 = dg.sha256; m.integrite = e.expect ? (e.expect === dg.sha256 ? 'conforme à l’import' : 'ALTÉRÉ depuis l’import') : 'non vérifiable (import ancien)'; if (m.integrite[0] === 'A') pl.missing.push({ date: m.dateReception, zone: m.zone, niv: m.niveau, ouvrage: m.ouvrage, cat: m.categorie, fichier: m.nomOrigine, raison: 'Empreinte différente de celle enregistrée à l’import (fichier altéré)' }); });
    const gen = [], push = (path, data) => gen.push({ path: QZip.uniquePath(new Set(pl.entries.map(e => e.path.toLowerCase())), path), data });
    const nsafe = s => String(s).replace(/[^A-Za-z0-9._\-]+/g, '_');
    push(`Rapport_Qualite_${p.du}${p.du === p.au ? '' : '_au_' + p.au}.pdf`, reportPdf(recs, o.jsPDF, meta));
    push(`Suivi_Qualite_${p.du}${p.du === p.au ? '' : '_au_' + p.au}.xlsx`, workbook(recs, meta, o.fflate, { links: pl.links }));
    if (p.days > 1) [...new Set(recs.map(r => r.date))].forEach(d => { check(); const dm = Object.assign({}, meta, { periodLabel: 'Date : ' + frDate(d) }); push(`Rapports_journaliers/Rapport_${d}.pdf`, reportPdf(recs.filter(r => r.date === d), o.jsPDF, dm)); });
    pl.fiches.forEach(f => { check(); const fm = Object.assign({}, meta, { periodLabel: 'Date : ' + frDate(f.rec.date) }); gen.push({ path: f.dir + '/Fiche_individuelle.pdf', data: fichePdf(f.rec, f.files, o.jsPDF, fm) }); });
    const csv = rows => '﻿' + rows.map(r => r.map(x => { let s = String(x == null ? '' : x); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(';')).join('\r\n');
    gen.push({ path: 'Pieces_manquantes.csv', data: csv([['Date', 'Zone', 'Niveau', 'Ouvrage', 'Catégorie', 'Fichier', 'Raison'], ...pl.missing.map(m => [frDate(m.date), m.zone, m.niv, m.ouvrage, m.cat, m.fichier, m.raison])]) });
    const man = { version: 1, projet: o.project || '', societe: o.company || '', reference: ref, fuseau: TZ, periode: { du: p.du, au: p.au }, filtres: meta.filters, instantane: new Date(now).toISOString(), genereLe: meta.generated, avertissement: o.warn || '', note: 'Instantané des pièces au moment de l’export. Une pièce ajoutée après la réception reste rattachée au contrôle d’origine (date de réception = date du tableau, jamais la date d’ajout).', controles: c.controles, ouvrages: c.ouvrages, statuts: c.st, pieces: pl.manifest.length, absentesOuInaccessibles: pl.missing.length, fichiers: pl.manifest };
    gen.push({ path: '00_Manifeste.json', data: JSON.stringify(man, null, 2) });
    const all = pl.entries.map(e => ({ path: root + e.path, blob: e.blob, dg: e.dg })).concat(gen.map(g => ({ path: root + g.path, data: g.data })));
    const z = await QZip.zip(all, { signal, onProgress: o.onProgress, forceZip64: o.forceZip64, sha: false });
    return { kind: 'zip', name: base + '.zip', mime: 'application/zip', blob: z.blob, recs, counts: c, meta, missing: pl.missing, manifest: man, files: z.files, zip64: z.zip64 };
  }
  return { excludeFiles, subTitle, TZ, COL, STATUS, STATUS_ORDER, DOC_STATE, DOC_COLS, FOLDER, CAT_LABEL, ALL_CATS, statusOf, realised, casaYmd, casaToday, casaStartMs, addDays, frDate, frDateTime, period, inPeriod, rowFilter, filterText, ouvKey, docCell, model, counts, missingRecs, reportPdf, statsPdf, fichePdf, workbook, plan, build, lat, humanSize };
});
