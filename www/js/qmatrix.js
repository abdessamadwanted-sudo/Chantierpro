/* SiteTeam — Quality Matrix 360° (V7 One Release)
 * Partie pure (testée sous Node) : obligations documentaires réelles (PV, Topo 3 étapes, Labo par prélèvement et âge),
 * périodes Jour / Semaine / Mois / Période / Total, modes Cohorte (dues dans la période) et Cumul (état à la date de fin),
 * calculs reçus / livrés / à contrôler / conformes / N/A / non échus / en retard, matrice par dimension, courbes sur événements datés.
 * Partie interface (navigateur) : anneaux concentriques, matrice cliquable, liste exacte, transmission, export Excel.
 * Aucune donnée inventée : une obligation n'existe que si la ligne, le contrôle ou le prélèvement existe réellement. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.QM = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const CATS = ['PV', 'Topo', 'Labo', 'Listing'];
  // V9 : affichage et statistiques avec Labo 7J et Labo 28J distincts
  const VCATS = ['PV', 'Topo', 'Labo 7J', 'Labo 28J', 'Listing'];
  const catOf = o => o.cat === 'Labo' ? 'Labo ' + o.age : o.cat;
  const TOPO = [['impl', 'Implantation'], ['coffrage', 'Implantation du coffrage'], ['apres', 'Contrôle après coulage']];
  const AGES = { '7J': 7, '28J': 28 };
  const DIMS = { type: 'Type d’ouvrage', zone: 'Zone', niv: 'Niveau', partie: 'Partie', element: 'Ouvrage', resp: 'Responsable', tech: 'Réceptionné avec', cat: 'Catégorie' };
  const YMD = /^\d{4}-\d{2}-\d{2}$/;
  const okYmd = v => YMD.test(String(v || '')) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
  const addDays = (v, n) => new Date(Date.parse(v + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const utcYmd = ms => new Date(ms).toISOString().slice(0, 10);

  // ---------- lecture du modèle existant (mêmes règles que qdossier.js) ----------
  const docIds = (r, k) => (r[k + 'Files'] || []);
  const sig = ids => [...ids].sort().join(',');
  const ctlOf = (r, k) => ((r.ctl || {})[k] || {});
  // 1.0.398 : « Terminé » coché (avec ou sans pièce) compte comme reçu
  const doneOf = (r, k) => (((r.coll || {})[k]) || {}).state === 'closed';
  // 1.0.398 : type d'ouvrage déduit de la désignation (poteaux, voiles, semelles…) pour l'analyse et le filtre « Type »
  const TYPES = [['Voiles courbes', /voile[s]?\s+courbe|\bVC\s?\d/i], ['Poteaux', /poteau|\bpot\b|^P\s?\d/i], ['Voiles', /voile|^V\s?\d/i], ['Semelles', /semelle|^S\s?\d|^SF?\s?\d/i],
    ['Longrines', /longrine|^LG?\s?\d/i], ['Poutres', /poutre|^PT?\s?\d|^N\s?\d/i], ['Dalles', /dalle|plancher|hourdis|prédalle/i], ['Radiers', /radier/i], ['Escaliers', /escalier|palier|volée/i],
    ['Raidisseurs', /raidisseur|^R\s?\d/i], ['Chaînages', /cha[iî]nage/i], ['Acrotères', /acrot[eè]re/i], ['Murs', /\bmur\b|soutènement|voile périph/i], ['Fondations', /fondation|puits|pieu|massif/i]];
  const typeOf = el => { const t = String(el || '').trim(); const hit = TYPES.find(([, re]) => re.test(t)); return hit ? hit[0] : 'Autres'; };
  // 1.0.402 : type d'ouvrage saisi sur la ligne (colonne « Type d'ouvrage », ex. Poteau, Voile, Semelle isolée, Gradin) ;
  // sinon déduit du nom. Le libellé saisi est conservé tel quel (première lettre en capitale) : c'est le choix du chantier.
  const typeOfRow = r => { const t = String((r && r.otype) || '').trim().replace(/\s+/g, ' '); return t ? t.charAt(0).toUpperCase() + t.slice(1) : typeOf(r && r.element); };
  const OTYPES = ['Poteau', 'Voile', 'Voile courbe', 'Semelle isolée', 'Semelle filante', 'Longrine', 'Poutre', 'Dalle', 'Radier', 'Gradin', 'Escalier', 'Raidisseur', 'Chaînage', 'Acrotère', 'Mur', 'Corbeau', 'Plancher'];
  /** état de contrôle d'un sous-ensemble de fichiers : la décision ne vaut que pour la révision contrôlée */
  function ctlState(r, k, ids) {
    const c = ctlOf(r, k);
    if (c.state === 'na') return 'na';
    if (!ids.length) return 'absent';
    const all = docIds(r, k);
    if ((c.state === 'ok' || c.state === 'nc') && c.sig === sig(all)) return c.state;
    return 'todo';
  }
  const closedOf = (r, k) => { const c = (r.coll || {})[k]; return !!(c && c.state === 'closed'); };
  const realised = r => r.status === 'ok' || r.status === 'reserve';
  const pvRec = r => !!(r.pvRecu || r.pvExist);
  const norm = s => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ');
  const rowKey = r => [norm(r.zone), norm(r.niv), norm(r.element)].join('|');

  /** Livraison (transmission) : vaut pour la révision transmise ; une nouvelle pièce rend la livraison « antérieure ». */
  function delivery(r, key, ids) {
    const L = (r.livr || {})[key];
    if (L && L.at) {
      if (!L.sig || L.sig === sig(ids)) return { delivered: true, deliveredAt: L.at, to: L.to || '', ref: L.ref || '', stale: false };
      return { delivered: false, deliveredAt: null, stale: true, prevAt: L.at };
    }
    if (key === 'pv' && r.pvLivre) return { delivered: true, deliveredAt: r.pvLivreAt ? Date.parse(r.pvLivreAt + 'T12:00:00Z') : null, to: 'BET', ref: '', stale: false };
    return { delivered: false, deliveredAt: null, stale: false };
  }
  /** Enregistre une transmission (destinataire, référence, auteur, date) pour la révision courante ; l'historique est conservé. */
  function addTransmission(r, key, ids, { to = '', ref = '', by = '', at = Date.now(), note = '' } = {}) {
    to = String(to || '').trim().slice(0, 80); ref = String(ref || '').trim().slice(0, 60);
    if (!to) return { ok: false, why: 'Destinataire obligatoire.' };
    if (!ids || !ids.length) return { ok: false, why: 'Aucune pièce reçue : rien à transmettre.' };
    r.livr = r.livr || {}; r.livrHist = r.livrHist || [];
    r.livr[key] = { to, ref, by, at, sig: sig(ids), n: ids.length };
    r.livrHist.push({ key, to, ref, by, at, n: ids.length, note: String(note || '').slice(0, 200) }); if (r.livrHist.length > 300) r.livrHist = r.livrHist.slice(-300);
    return { ok: true };
  }

  /**
   * Obligations documentaires à partir des tableaux réels.
   * days : documents « receptions » (Ferraillage = obligations ; Bétonnage = date de coulage pour « Contrôle après coulage »).
   * opts.fileAt(id) → horodatage (ms) d'ajout du fichier, si connu ; opts.ymd(ms) → date du projet (défaut UTC).
   */
  function obligations(days, opts = {}) {
    const ymd = opts.ymd || utcYmd, fileAt = opts.fileAt || (() => null);
    const out = [], seen = new Set(); let dups = 0;
    const coulage = new Map();
    (days || []).filter(d => d && d.type === 'Bétonnage').forEach(d => (d.rows || []).forEach(r => {
      if (!r.element || r.status !== 'ok' || !okYmd(d.date)) return; const k = rowKey(r);
      if (!coulage.has(k) || d.date < coulage.get(k)) coulage.set(k, d.date);
    }));
    const firstAt = ids => { let m = null; ids.forEach(id => { const t = fileAt(id); if (t && (m == null || t < m)) m = t; }); return m; };
    const push = o => { if (seen.has(o.id)) { dups++; return; } seen.add(o.id); out.push(o); };
    const sorted = [...(days || [])].filter(d => d && d.type !== 'Bétonnage').sort((a, b) => String(a.date).localeCompare(String(b.date)));
    for (const d of sorted) {
      if (!okYmd(d.date)) continue;
      for (const r of d.rows || []) {
        if (!r.element) continue;
        const base = { rowId: r.id, dayId: d.id, date: d.date, type: typeOfRow(r), zone: String(r.zone || '').trim(), niv: String(r.niv || '').trim(), partie: String(r.partie || '').trim(), element: String(r.element).trim(), resp: String(r.resp || '').trim(), tech: String(r.avec || '').trim(), status: r.status, row: r };
        const real = realised(r);
        // PV de réception : dû quand le contrôle est réalisé (Validé / Réserve)
        { const ids = docIds(r, 'pv'), rec = pvRec(r) || ids.length > 0, at = r.pvRecuAt && okYmd(r.pvRecuAt) ? Date.parse(r.pvRecuAt + 'T12:00:00Z') : firstAt(ids);
          push(Object.assign({}, base, { id: `${r.id}|${d.date}|pv`, cat: 'PV', sub: 'PV de réception', key: 'pv', ids, due: real ? d.date : null, na: ctlOf(r, 'pv').state === 'na', received: rec, receivedAt: rec ? at : null,
            ctl: rec ? (ids.length ? ctlState(r, 'pv', ids) : 'todo') : 'absent', closed: closedOf(r, 'pv') }, delivery(r, 'pv', ids.length ? ids : (rec ? ['pv-recu'] : [])))); }
        // Topographie : trois étapes, chacune une obligation (plusieurs fiches = une seule obligation)
        const topo = docIds(r, 'topo'), meta = r.docMeta || {};
        TOPO.forEach(([k, label]) => {
          const ids = k === 'impl' ? docIds(r, 'impl') : topo.filter(id => (meta[id] || {}).sub === k), cat = k === 'impl' ? 'impl' : 'topo';
          const due = k === 'apres' ? (real ? (coulage.get(rowKey(r)) || null) : null) : (real ? d.date : null);
          push(Object.assign({}, base, { id: `${r.id}|${d.date}|topo:${k}`, cat: 'Topo', sub: label, key: 'topo:' + k, ids, due: due && due < d.date ? d.date : due, na: ctlOf(r, cat).state === 'na', received: ids.length > 0 || doneOf(r, cat), receivedAt: ids.length ? firstAt(ids) : null,
            ctl: ctlState(r, cat, ids), closed: closedOf(r, cat) }, delivery(r, 'topo:' + k, ids)));
        });
        // Listing (V9) : dû quand le contrôle est réalisé, comme le PV ; plusieurs fichiers = une obligation
        { const ids = docIds(r, 'listing');
          push(Object.assign({}, base, { id: `${r.id}|${d.date}|listing`, cat: 'Listing', sub: 'Listing', key: 'listing', ids, due: real ? d.date : null, na: ctlOf(r, 'listing').state === 'na', received: ids.length > 0 || doneOf(r, 'listing'), receivedAt: ids.length ? firstAt(ids) : null,
            ctl: ctlState(r, 'listing', ids), closed: closedOf(r, 'listing') }, delivery(r, 'listing', ids))); }
        // Laboratoire : une obligation par prélèvement réel et par âge (7J, 28J) — jamais déduite d'un simple PDF
        const lab = new Set(docIds(r, 'labo'));
        Object.entries(r.prelev || {}).sort((a, b) => String(a[1].date).localeCompare(String(b[1].date)) || a[0].localeCompare(b[0])).forEach(([pid, p]) => {
          if (!okYmd(p.date)) return;
          Object.keys(AGES).forEach(age => {
            const ids = Object.keys(meta).filter(id => lab.has(id) && meta[id].pid === pid && meta[id].age === age);
            push(Object.assign({}, base, { id: `${r.id}|${d.date}|labo:${pid}:${age}`, cat: 'Labo', sub: `Essais à ${AGES[age]} jours`, age, lot: p.lot || '', prelev: p.date, key: `labo:${pid}:${age}`, ids, due: addDays(p.date, AGES[age]), na: ctlOf(r, 'labo').state === 'na',
              received: ids.length > 0 || doneOf(r, 'labo'), receivedAt: ids.length ? firstAt(ids) : null, ctl: ctlState(r, 'labo', ids), closed: closedOf(r, 'labo') }, delivery(r, `labo:${pid}:${age}`, ids)));
          });
        });
      }
    }
    out.dups = dups; out.ymd = ymd;
    return out;
  }

  // ---------- périodes ----------
  /** view : jour | semaine | mois | periode | total ; ref = date de référence (AAAA-MM-JJ) ; renvoie bornes inclusives */
  function period(view, ref, from, to) {
    if (view === 'total') return { ok: true, view, from: null, to: ref, label: 'Total projet' };
    if (!okYmd(ref) && view !== 'periode') return { ok: false, why: 'Date invalide.' };
    if (view === 'jour') return { ok: true, view, from: ref, to: ref };
    if (view === 'semaine') { const dw = (new Date(ref + 'T00:00:00Z').getUTCDay() + 6) % 7, f = addDays(ref, -dw); return { ok: true, view, from: f, to: addDays(f, 6) }; }
    if (view === 'mois') { const f = ref.slice(0, 7) + '-01', n = new Date(Date.UTC(+ref.slice(0, 4), +ref.slice(5, 7), 0)).getUTCDate(); return { ok: true, view, from: f, to: ref.slice(0, 7) + '-' + String(n).padStart(2, '0') }; }
    if (!okYmd(from) || !okYmd(to)) return { ok: false, why: 'Dates Du / Au invalides.' };
    if (from > to) return { ok: false, why: 'La date de début est après la date de fin.' };
    return { ok: true, view: 'periode', from, to };
  }
  /**
   * Périmètre : cohorte = obligations dues dans [from, to] ; cumul = dues jusqu'à « to » ; futures (non échues) séparées.
   * today borne la notion de retard (aucun retard avant l'échéance).
   */
  function scope(obls, per, { mode = 'cohorte', today } = {}) {
    const to = per.to, ref = today && today < to ? today : to, inScope = [], futur = [];
    for (const o of obls) {
      if (!o.due || o.due > to) { if (per.from == null || !o.due || o.due >= per.from) futur.push(o); continue; }
      if (mode === 'cohorte' && per.from && o.due < per.from) continue;
      inScope.push(Object.assign({}, o, { late: !o.na && !o.received && o.due < ref }));
    }
    return { list: inScope, futur };
  }
  // ---------- calculs (taux pondérés par obligations, N/A exclu, dénominateur nul = null) ----------
  const rate = (a, b) => b ? a / b : null;
  function calc(list) {
    const ap = list.filter(o => !o.na), n = ap.length, r = ap.filter(o => o.received).length, l = ap.filter(o => o.received && o.delivered).length;
    const ok = ap.filter(o => o.ctl === 'ok').length, nc = ap.filter(o => o.ctl === 'nc').length;
    return { n, r, l, missing: n - r, notDelivered: r - l, toCtl: ap.filter(o => o.received && o.ctl === 'todo').length, ok, nc, na: list.length - n,
      late: ap.filter(o => o.late).length, closed: ap.filter(o => o.closed).length, stale: ap.filter(o => o.stale).length,
      rRate: rate(r, n), lRate: rate(l, n), missRate: rate(n - r, n), ndRate: rate(r - l, n), conf: rate(ok, ok + nc) };
  }
  const pct = v => v == null ? '—' : Math.round(v * 100) + ' %';
  /** Matrice : une ligne par valeur de dimension ; valeur absente = « — » (jamais inventée). */
  function group(list, dim) {
    const m = new Map();
    list.forEach(o => { const k = dim === 'cat' ? catOf(o) : (o[dim] || '—'); (m.get(k) || m.set(k, []).get(k)).push(o); });
    return [...m.entries()].map(([k, l]) => ({ key: k, all: calc(l), cats: Object.fromEntries(VCATS.map(c => [c, calc(l.filter(o => catOf(o) === c))])) }))
      .sort((a, b) => String(a.key).localeCompare(String(b.key), 'fr', { numeric: true }));
  }
  /** Courbes : événements datés réels (réception, livraison) ; les réceptions sans date connue sont comptées à part (couverture). */
  function curve(list, from, to, ymd = utcYmd) {
    if (!okYmd(to)) return { days: [], unknown: 0, coverage: null };
    let f = from && okYmd(from) ? from : null;
    const ev = list.filter(o => !o.na);
    if (!f) { const dates = ev.map(o => o.receivedAt).filter(Boolean).map(ymd).sort(); f = dates[0] && dates[0] < to ? dates[0] : to; }
    const span = Math.min(370, Math.round((Date.parse(to) - Date.parse(f)) / 864e5) + 1), days = [];
    for (let i = 0; i < span; i++) days.push({ d: addDays(f, i), rec: 0, liv: 0 });
    const idx = new Map(days.map((x, i) => [x.d, i]));
    let unknown = 0, known = 0;
    ev.forEach(o => {
      if (o.received) { if (o.receivedAt) { known++; const i = idx.get(ymd(o.receivedAt)); if (i != null) days[i].rec++; } else unknown++; }
      if (o.delivered && o.deliveredAt) { const i = idx.get(ymd(o.deliveredAt)); if (i != null) days[i].liv++; }
    });
    return { days, unknown, coverage: rate(known, known + unknown) };
  }
  /** Lignes exportables (liste exacte d'un indicateur) */
  const STATE_TXT = { absent: 'Absent', todo: 'À contrôler', ok: 'Conforme', nc: 'Non conforme', na: 'N/A' };
  const frD = v => v && okYmd(v) ? v.split('-').reverse().join('/') : '—';
  function listRows(list, ymd = utcYmd) {
    return list.map(o => ({ date: frD(o.date), zone: o.zone || '—', niv: o.niv || '—', partie: o.partie || '—', ouvrage: o.element, cat: o.cat, sub: o.sub + (o.lot ? ' · lot ' + o.lot : ''), due: frD(o.due),
      recu: o.na ? 'N/A' : o.received ? 'Reçu' : (o.late ? 'Non reçu (en retard)' : 'Non reçu'), recuLe: o.receivedAt ? frD(ymd(o.receivedAt)) : '', livre: o.delivered ? 'Livré' : (o.stale ? 'Révision non livrée' : (o.received ? 'Reçu non livré' : '')),
      dest: o.to || '', controle: STATE_TXT[o.ctl] || '', cloture: o.closed ? 'Terminé' : 'Ouvert', fichiers: o.ids.length }));
  }
  /** filtres de drill-down : indicateur cliqué → liste exacte */
  const FILTERS = {
    all: () => true, recu: o => !o.na && o.received, nonrecu: o => !o.na && !o.received, livre: o => !o.na && o.received && o.delivered,
    nonlivre: o => !o.na && o.received && !o.delivered, actl: o => !o.na && o.received && o.ctl === 'todo', ok: o => o.ctl === 'ok', nc: o => o.ctl === 'nc', na: o => o.na, retard: o => o.late
  };
  /** Complétude d'une ligne (V9) : pièces requises reçues ÷ pièces requises applicables et échues à « today » ; null si aucune (affiché N/A). */
  function rowCompletion(day, r, today, others) {
    const l = obligations([Object.assign({}, day, { rows: [r] }), ...((others || []).filter(d => d && d.type === 'Bétonnage'))]).filter(o => o.rowId === r.id && !o.na && o.due && (!today || o.due <= today));
    const n = l.length, got = l.filter(o => o.received).length;
    return { n, r: got, rate: n ? got / n : null, futur: obligations([Object.assign({}, day, { rows: [r] })]).filter(o => !o.na && o.due && today && o.due > today).length };
  }
  const core = { typeOf, typeOfRow, OTYPES, TYPES: TYPES.map(t => t[0]).concat('Autres'), doneOf, rowCompletion, VCATS, catOf, CATS, TOPO, AGES, DIMS, FILTERS, okYmd, addDays, obligations, period, scope, calc, group, curve, pct, listRows, addTransmission, delivery, sig };
  if (!(root && root.document)) return core;

  // =====================================================  INTERFACE  =====================================================
  const E = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => (root.QR && root.QR.casaToday) ? root.QR.casaToday() : utcYmd(Date.now());
  const ymdP = ms => (root.QR && root.QR.casaYmd) ? root.QR.casaYmd(ms) : utcYmd(ms);
  const VIEWS = [['jour', 'Jour'], ['semaine', 'Semaine'], ['mois', 'Mois'], ['periode', 'Période'], ['total', 'Total projet']];
  const meName = () => { try { const m = (typeof Team !== 'undefined' && Team.ready && Team.ready() && Team.me && Team.me()) || {}; return m.name || ''; } catch (e) { return ''; } };
  const canWrite = () => { try { return !(typeof Team !== 'undefined' && Team.lvl && Team.lvl('reception') < 2); } catch (e) { return true; } };
  function ring(c, label, cat) {
    const R1 = 40, R2 = 28, C1 = 2 * Math.PI * R1, C2 = 2 * Math.PI * R2, a = c.rRate || 0, b = c.lRate || 0;
    return `<button type="button" class="qm-ring" data-drill="${cat}|all" aria-label="${E(label)} : ${c.r} reçues sur ${c.n} attendues, ${c.l} livrées">
      <b class="qm-rt">${E(label)}</b>
      <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${R1}" class="qm-r-no"/>${c.n && a > 0 ? `<circle cx="50" cy="50" r="${R1}" class="qm-r-ok" stroke-dasharray="${(C1 * a).toFixed(1)} ${C1.toFixed(1)}" transform="rotate(-90 50 50)"/>` : ''}
        <circle cx="50" cy="50" r="${R2}" class="qm-r-bg"/>${c.n && b > 0 ? `<circle cx="50" cy="50" r="${R2}" class="qm-r-liv" stroke-dasharray="${(C2 * b).toFixed(1)} ${C2.toFixed(1)}" transform="rotate(-90 50 50)"/>` : ''}
        <text x="50" y="55" text-anchor="middle">${c.n ? Math.round(a * 100) + '%' : '—'}</text></svg>
      <span class="qm-rl"><i class="qm-d-ok"></i>Reçus <b>${c.r}/${c.n}</b></span><span class="qm-rl"><i class="qm-d-no"></i>Non reçus <b>${c.missing}</b></span><span class="qm-rl"><i class="qm-d-liv"></i>Livrés <b>${c.l}</b></span><span class="qm-rl"><i class="qm-d-nl"></i>Reçus non livrés <b>${c.notDelivered}</b></span></button>`;
  }
  const KPI = [['n', 'Attendues', 'all'], ['r', 'Reçues', 'recu'], ['missing', 'Non reçues', 'nonrecu'], ['l', 'Livrées', 'livre'], ['notDelivered', 'Reçues non livrées', 'nonlivre'], ['toCtl', 'À contrôler', 'actl'], ['ok', 'Conformes', 'ok'], ['nc', 'Non conformes', 'nc'], ['na', 'N/A', 'na'], ['late', 'En retard', 'retard'], ['closed', 'Terminées', 'all']];
  function svgCurve(cv) {
    if (!cv.days.length) return '';
    const W = 320, H = 90, n = cv.days.length, mx = Math.max(1, ...cv.days.map(x => Math.max(x.rec, x.liv))), bw = Math.max(1, (W - 20) / n);
    const bars = cv.days.map((x, i) => `<rect x="${(10 + i * bw).toFixed(1)}" y="${(H - 14 - (x.rec / mx) * (H - 24)).toFixed(1)}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${((x.rec / mx) * (H - 24)).toFixed(1)}" class="qm-c-rec"><title>${frD(x.d)} : ${x.rec} reçue(s), ${x.liv} livrée(s)</title></rect>`).join('');
    let acc = 0; const tot = cv.days.reduce((a, x) => a + x.liv, 0) || 1;
    const line = cv.days.map((x, i) => { acc += x.liv; return `${(10 + i * bw + bw / 2).toFixed(1)},${(H - 14 - (acc / tot) * (H - 24)).toFixed(1)}`; }).join(' ');
    return `<svg viewBox="0 0 ${W} ${H}" class="qm-curve" role="img" aria-label="Réceptions par jour et livraisons cumulées">${bars}<polyline points="${line}" class="qm-c-liv"/><text x="10" y="${H - 2}">${frD(cv.days[0].d)}</text><text x="${W - 10}" y="${H - 2}" text-anchor="end">${frD(cv.days[n - 1].d)}</text></svg>`;
  }
  async function loadDays(p) { return (typeof DB !== 'undefined') ? await DB.byProject('receptions', p.id) : []; }
  async function fileAtMap(days) {
    const ids = new Set(); days.forEach(d => (d.rows || []).forEach(r => ['pv', 'impl', 'topo', 'labo'].forEach(k => docIds(r, k).forEach(id => ids.add(id)))));
    const m = new Map(); for (const id of ids) { try { const f = await DB.get('files', id); if (f) m.set(id, f.at || f.createdAt || f.t || null); } catch (e) { /* fichier absent */ } }
    return m;
  }
  /** Ouvre la Matrix 360° du projet. opts.day : tableau de départ (date de référence). */
  async function open(p, opts = {}) {
    let days = await loadDays(p), fat = await fileAtMap(days);
    const st = { view: opts.day ? 'jour' : 'total', ref: (opts.day && opts.day.date) || today(), from: '', to: '', mode: 'cohorte', dim: 'zone', metric: 'r', fz: '', fn: '', ft: '' };
    st.from = st.ref; st.to = st.ref;
    const sh = sheet('<div class="qm"></div>', { title: 'Quality Matrix 360°' }); sh.el.classList.add('qm-sheet');
    const box = sh.el.querySelector('.qm');
    let last = null;
    const compute = () => {
      const per = period(st.view, st.view === 'total' ? today() : st.ref, st.from, st.to); if (!per.ok) return { err: per.why };
      // 1.0.398 : filtres Zone / Niveau / Type d'ouvrage appliqués à toute la Matrice
      const keep = o => (!st.fz || o.zone === st.fz) && (!st.fn || o.niv === st.fn) && (!st.ft || o.type === st.ft);
      const obls = obligations(days, { fileAt: id => fat.get(id) || null, ymd: ymdP }).filter(keep), sc = scope(obls, per, { mode: st.view === 'total' ? 'cumul' : st.mode, today: today() });
      return { per, obls, sc, all: calc(sc.list), cats: Object.fromEntries(VCATS.map(c => [c, calc(sc.list.filter(o => catOf(o) === c))])), futur: sc.futur.filter(o => !o.na && o.due).length, undated: sc.futur.filter(o => !o.na && !o.due).length };
    };
    const draw = () => {
      const R = last = compute();
      const perTxt = R.err ? '' : R.per.from ? (R.per.from === R.per.to ? frD(R.per.to) : `du ${frD(R.per.from)} au ${frD(R.per.to)}`) : `jusqu’au ${frD(R.per.to)}`;
      box.innerHTML = `<div class="qm-bar">${VIEWS.map(([k, l]) => `<button type="button" class="qm-tab ${st.view === k ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div>
        <div class="qm-f">${st.view === 'periode' ? `<label>Du<input type="date" data-f="from" value="${E(st.from)}"></label><label>Au<input type="date" data-f="to" value="${E(st.to)}"></label>` : st.view === 'total' ? '' : `<label>Date<input type="date" data-f="ref" value="${E(st.ref)}"></label>`}
          ${st.view === 'total' ? '' : `<label>Mode<select data-f="mode"><option value="cohorte" ${st.mode === 'cohorte' ? 'selected' : ''}>Cohorte (dues sur la période)</option><option value="cumul" ${st.mode === 'cumul' ? 'selected' : ''}>Cumul (état à la date de fin)</option></select></label>`}</div>
        ${(() => { const all0 = obligations(days); const opt = (f, lab, vals) => `<label>${lab}<select data-f="${f}"><option value="">Tous</option>${vals.map(v => `<option value="${E(v)}" ${st[f] === v ? 'selected' : ''}>${E(f === 'fz' ? 'Zone ' + v : v)}</option>`).join('')}</select></label>`;
          const uniq = k => [...new Set(all0.map(o => o[k]).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'fr', { numeric: true }));
          return `<div class="qm-f qm-ff">${opt('fz', 'Zone', uniq('zone'))}${opt('fn', 'Niveau', uniq('niv'))}${opt('ft', 'Type d’ouvrage', uniq('type'))}</div>`; })()}
        ${R.err ? `<p class="qm-err">${E(R.err)}</p>` : `<div class="qm-g"><b>${R.all.n} attendue(s)</b> · ${pct(R.all.rRate)} reçues · ${pct(R.all.lRate)} livrées · ${pct(R.all.missRate)} non reçues · ${pct(R.all.ndRate)} reçues non livrées<small>${perTxt} · conformité ${pct(R.all.conf)} (sur contrôlées) · ${R.futur} non échue(s) hors périmètre · ${R.undated} en attente du contrôle ou du coulage${R.obls.dups ? ` · ${R.obls.dups} doublon(s) ignoré(s)` : ''}</small></div>
        <div class="qm-leg"><span><i class="qm-d-ok"></i>Reçu</span><span><i class="qm-d-no"></i>Non reçu</span><span><i class="qm-d-liv"></i>Livré (anneau intérieur, inclus dans reçu)</span><span><i class="qm-d-nl"></i>Reçu non livré</span></div>
        <div class="qm-rings">${VCATS.map(c => ring(R.cats[c], c === 'Topo' ? 'Topo (3 étapes)' : c, c)).join('')}</div>
        <div class="qm-h"><b>Répartition</b></div>
        <div class="qm-dims" role="tablist">${[['zone', 'Zone'], ['niv', 'Niveau'], ['type', 'Type d’ouvrage']].map(([k, l]) => `<button type="button" role="tab" class="qm-tab ${st.dim === k ? 'on' : ''}" data-dim="${k}" aria-selected="${st.dim === k}">${l}</button>`).join('')}</div>
        <div class="qm-bars">${(() => { const gs = group(R.sc.list, st.dim); return gs.length ? gs.map((g, gi) => { const c = g.all, rr = c.n ? c.r / c.n : 0, ll = c.n ? c.l / c.n : 0;
          return `<button type="button" class="qm-brow" data-hm="${gi}|*"><span class="qm-bl"><b>${E(st.dim === 'zone' && g.key !== '—' ? 'Zone ' + g.key : g.key)}</b><small>${c.r}/${c.n} reçues · ${c.l} livrées${c.late ? ` · ${c.late} en retard` : ''}</small></span><span class="qm-bb" aria-hidden="true"><i class="qm-bb-r" style="width:${(rr * 100).toFixed(1)}%"></i><i class="qm-bb-l" style="width:${(ll * 100).toFixed(1)}%"></i></span><span class="qm-bp">${c.n ? Math.round(rr * 100) + '%' : '—'}</span></button>`; }).join('') : '<p class="qm-note">Aucune obligation due pour ces filtres.</p>'; })()}</div>
        <div class="btnrow"><button type="button" class="btn ghost" data-a="xlsx">Exporter Excel (même périmètre)</button></div>`}`;
      box.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { st.view = b.dataset.v; draw(); });
      box.querySelectorAll('[data-dim]').forEach(b => b.onclick = () => { st.dim = b.dataset.dim; draw(); });
      box.querySelectorAll('[data-f]').forEach(i => i.onchange = () => { st[i.dataset.f] = i.value; draw(); });
      box.querySelectorAll('[data-drill]').forEach(b => b.onclick = () => { const [c, f] = b.dataset.drill.split('|'); drill(R.sc.list.filter(o => (c === '*' || catOf(o) === c) && FILTERS[f](o)), `${c === '*' ? 'Toutes catégories' : c} · ${b.closest('.qm-kr') ? b.closest('.qm-kr').firstElementChild.textContent : 'Tout'}`); });
      const groups = R.err ? [] : group(R.sc.list, st.dim);
      box.querySelectorAll('[data-hm]').forEach(b => b.onclick = () => { const [gi, c] = b.dataset.hm.split('|'), g = groups[+gi]; drill(R.sc.list.filter(o => (st.dim === 'cat' ? catOf(o) : (o[st.dim] || '—')) === g.key && (c === '*' || catOf(o) === c)), `${DIMS[st.dim]} ${g.key} · ${c === '*' ? 'Total' : c}`); });
      const xb = box.querySelector('[data-a=xlsx]'); if (xb) xb.onclick = () => exportXlsx(R.sc.list, `Matrix_360_${perTxt.replace(/[^\w-]+/g, '_')}`, R);
    };
    function drill(list, title) {
      const can = canWrite(), rows = listRows(list, ymdP);
      const s2 = sheet(`<div class="qm-dl">${rows.length ? rows.map((x, i) => `<label class="qm-it"><span>${can && list[i].received && !list[i].delivered && !list[i].na ? `<input type="checkbox" data-k="${i}">` : ''}</span><span class="qm-itb"><b>${E(x.ouvrage)}</b><small>Zone ${E(x.zone)} · ${E(x.niv)} · ${E(x.partie)} · contrôle du ${E(x.date)}</small><small>${E(x.cat)} — ${E(x.sub)} · échéance ${E(x.due)}</small><small class="qm-st">${E(x.recu)}${x.recuLe ? ' le ' + E(x.recuLe) : ''}${x.livre ? ' · ' + E(x.livre) : ''}${x.dest ? ' → ' + E(x.dest) : ''} · ${E(x.controle)} · ${E(x.cloture)} · ${x.fichiers} fichier(s)</small></span></label>`).join('') : '<p class="qm-empty">Aucune obligation.</p>'}</div>
        <div class="btnrow">${can && list.some(o => o.received && !o.delivered && !o.na) ? '<button type="button" class="btn" data-a="tr" disabled>Enregistrer une transmission</button>' : ''}<button type="button" class="btn ghost" data-a="x">Exporter Excel</button></div>`, { title: `${title} · ${list.length}` });
      const sel = () => [...s2.el.querySelectorAll('[data-k]')].filter(c => c.checked).map(c => list[+c.dataset.k]);
      s2.el.querySelectorAll('[data-k]').forEach(c => c.onchange = () => { const b = s2.el.querySelector('[data-a=tr]'); if (b) b.disabled = !sel().length; });
      (s2.el.querySelector('[data-a=x]') || {}).onclick = () => exportXlsx(list, 'Matrix_liste', last);
      (s2.el.querySelector('[data-a=tr]') || {}).onclick = async () => {
        const L = sel(); if (!L.length) return;
        const f = await formSheet('Transmission', [{ name: 'to', label: 'Destinataire (ex : BET, MOE, Bureau de contrôle)', value: '' }, { name: 'ref', label: 'Référence / bordereau', value: '' }, { name: 'note', label: 'Note (facultatif)', type: 'textarea', value: '' }], { okLabel: 'Enregistrer' });
        if (!f) return; if (!f.to) return toast('Destinataire obligatoire');
        const byDay = new Map(), by = meName(), at = Date.now(); let n = 0, why = '';
        for (const o of L) { const d = byDay.get(o.dayId) || await DB.get('receptions', o.dayId); if (!d) continue; byDay.set(o.dayId, d); const r = (d.rows || []).find(x => x.id === o.rowId); if (!r) continue; const res = addTransmission(r, o.key, o.ids.length ? o.ids : ['pv-recu'], { to: f.to, ref: f.ref, note: f.note, by, at }); if (res.ok) n++; else why = res.why; }
        for (const d of byDay.values()) await DB.put('receptions', d);
        toast(n ? `Transmission enregistrée pour ${n} pièce(s) ✓` : (why || 'Rien à transmettre')); s2.close(); days = await loadDays(p); draw();
      };
    }
    async function exportXlsx(list, name, R) {
      if (typeof QXlsx === 'undefined') return toast('Export Excel indisponible');
      try { if (!root.fflate && typeof loadScript === 'function') await loadScript('vendor/fflate.min.js'); } catch (e) { /* hors ligne sans cache */ }
      if (!root.fflate) return toast('Export Excel indisponible');
      const fflate = root.fflate, rows = listRows(list, ymdP), H = ['Date contrôle', 'Zone', 'Niveau', 'Partie', 'Ouvrage', 'Catégorie', 'Sous-type', 'Échéance', 'Réception', 'Reçu le', 'Livraison', 'Destinataire', 'Contrôle', 'Clôture', 'Fichiers'];
      const S = { title: { b: 1, sz: 14, color: 'FFFFFF', fill: '0E5A6F' }, head: { b: 1, color: 'FFFFFF', fill: '087F98', border: '7FB8C6', wrap: 1, h: 'center' }, cell: { sz: 10, color: '103C4B', border: '7FB8C6', wrap: 1 } };
      const meta = [{ v: 'SITETEAM | QUALITY MATRIX 360°', s: 'title' }], info = [{ v: `${p.pdfTitle || p.name || ''} · ${R && !R.err ? (R.per.from ? `${frD(R.per.from)} → ${frD(R.per.to)}` : `jusqu’au ${frD(R.per.to)}`) : ''} · ${R && !R.err ? `${R.all.n} attendues, ${pct(R.all.rRate)} reçues, ${pct(R.all.lRate)} livrées` : ''}` }];
      const keys = ['date', 'zone', 'niv', 'partie', 'ouvrage', 'cat', 'sub', 'due', 'recu', 'recuLe', 'livre', 'dest', 'controle', 'cloture', 'fichiers'];
      const sheets = [{ name: 'Liste', rows: [meta, info, [], H.map(v => ({ v, s: 'head' })), ...rows.map(x => keys.map(k => ({ v: x[k], s: 'cell' })))], widths: [11, 7, 8, 8, 30, 8, 26, 11, 18, 11, 18, 16, 13, 10, 8], freeze: { row: 4 }, filter: `A4:O${Math.max(4, rows.length + 4)}`, titleRows: '$4:$4' }];
      if (R && !R.err) sheets.unshift({ name: 'Synthèse', portrait: true, rows: [meta, info, [], ['Indicateur', ...VCATS, 'Total'].map(v => ({ v, s: 'head' })), ...KPI.map(([k, l]) => [{ v: l, s: 'cell' }, ...VCATS.map(c => ({ v: R.cats[c][k], s: 'cell' })), { v: R.all[k], s: 'cell' }]), [{ v: 'Taux de réception', s: 'cell' }, ...VCATS.map(c => ({ v: pct(R.cats[c].rRate), s: 'cell' })), { v: pct(R.all.rRate), s: 'cell' }], [{ v: 'Taux de livraison', s: 'cell' }, ...VCATS.map(c => ({ v: pct(R.cats[c].lRate), s: 'cell' })), { v: pct(R.all.lRate), s: 'cell' }]], widths: [34, 12, 12, 12, 12] });
      try { const bytes = QXlsx.build(sheets, { fflate, styles: S, title: 'Quality Matrix 360°' }); await shareBlob(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name + '.xlsx'); }
      catch (e) { console.warn('matrix xlsx', e); toast('Export Excel impossible : ' + (e.message || e)); }
    }
    draw();
    return { close: () => sh.close(), state: st, compute: () => compute() };
  }
  return Object.assign(core, { open });
});
