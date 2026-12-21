/* Tri d'affichage des tableaux de réception (V7). Réordonne seulement les <tr> dans le DOM : les données, les index
 * (data-i) et les gestionnaires restent ceux de l'ordre d'origine ; « Ordre d'origine » rétablit tout. */
(function (root, factory) { const m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.TableSort = m; })(typeof self !== 'undefined' ? self : this, function () {
  const ST_ORDER = { reserve: 0, pending: 1, progress: 2, ok: 3 };
  const collator = typeof Intl !== 'undefined' ? new Intl.Collator('fr', { numeric: true, sensitivity: 'base' }) : { compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0) };
  /** Ordre (tableau d'index) de lignes {i, zone, niv, el, st, empty} selon key ∈ zone|niv|el|st et dir ±1 ; lignes vides toujours à la fin ; stable. */
  function order(rows, key, dir, niveaux) {
    const d = dir < 0 ? -1 : 1, lv = (niveaux || []).map(x => String(x).toLowerCase());
    const val = r => key === 'st' ? (ST_ORDER[r.st] ?? 9) : key === 'niv' ? (lv.indexOf(String(r.niv || '').trim().toLowerCase()) + 1 || 999) : String(r[key] || '').trim();
    return rows.map((r, n) => ({ r, n })).sort((a, b) => {
      if (a.r.empty !== b.r.empty) return a.r.empty ? 1 : -1;
      const x = val(a.r), y = val(b.r), c = typeof x === 'number' ? x - y : collator.compare(x, y);
      return c ? c * d : a.n - b.n;
    }).map(o => o.r.i);
  }
  // vue compacte : le tri « Ouvrage » lit la désignation seule (<b>), sans la ligne Zone · Niveau
  const KEYS = [['Zone', 'zone'], ['NIV', 'niv'], [null, 'el'], ['Statut', 'st']];
  /** Branche le tri sur un <table class="rec"> ; état conservé dans `state` {key, dir} (objet fourni par l'appelant). */
  function attach(table, state, niveaux, onChange) {
    const tb = table && table.tBodies[0]; if (!tb) return;
    const ths = [...table.querySelectorAll('thead tr:first-child th')];
    const idx = { zone: ths.findIndex(t => t.textContent.trim() === 'Zone'), niv: ths.findIndex(t => ['NIV', 'Niveau'].includes(t.textContent.trim())), el: ths.findIndex(t => t.classList.contains('el')), st: ths.findIndex(t => t.textContent.trim() === 'Statut') };
    const trs = () => [...tb.querySelectorAll(':scope > tr[data-i]')];
    const apply = () => {
      const list = trs(); const rows = list.map(tr => { const c = tr.children; const el = idx.el >= 0 ? ((c[idx.el].querySelector('b') || c[idx.el]).textContent || '').trim() : ''; return { i: +tr.dataset.i, zone: idx.zone >= 0 ? c[idx.zone].textContent : '', niv: idx.niv >= 0 ? c[idx.niv].textContent : '', el, st: (tr.className.match(/\bst-(\w+)/) || [])[1] || 'pending', empty: !el }; });
      const ord = state.key ? order(rows, state.key, state.dir, niveaux) : rows.map(r => r.i).sort((a, b) => a - b), by = new Map(list.map(tr => [+tr.dataset.i, tr]));
      ord.forEach(i => tb.appendChild(by.get(i)));
      ths.forEach((th, n) => { const k = Object.keys(idx).find(k => idx[k] === n); th.removeAttribute('aria-sort'); th.classList.remove('ts-asc', 'ts-desc'); if (k && k === state.key) { th.setAttribute('aria-sort', state.dir > 0 ? 'ascending' : 'descending'); th.classList.add(state.dir > 0 ? 'ts-asc' : 'ts-desc'); } });
    };
    Object.entries(idx).forEach(([k, n]) => { const th = ths[n]; if (!th) return; th.classList.add('ts-h'); th.tabIndex = 0; th.setAttribute('role', 'columnheader');
      const go = () => { if (state.key === k) { if (state.dir > 0) state.dir = -1; else { state.key = null; state.dir = 1; } } else { state.key = k; state.dir = 1; } apply(); if (onChange) onChange(); };
      th.onclick = go; th.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }; });
    apply();
  }
  /** Changement de statut en lot (même règles que le sélecteur ligne à ligne) : ok / pending / progress directs ; reserve (motif obligatoire) ;
   *  report (motif + nouvelle date obligatoires). Chaque ligne garde son historique stHist. Retourne {ok, n} ou {ok:false, why}. */
  function applyStatus(rows, v, f, ctx) {
    const by = (ctx && ctx.by) || '', at = (ctx && ctx.at) || Date.now(); f = f || {};
    if (!rows || !rows.length) return { ok: false, why: 'Aucune ligne sélectionnée' };
    if (v === 'reserve' && !String(f.motif || '').trim()) return { ok: false, why: 'Le motif de la réserve est obligatoire' };
    if (v === 'report' && (!String(f.motif || '').trim() || !/^\d{4}-\d{2}-\d{2}$/.test(String(f.date || '')))) return { ok: false, why: 'Motif et nouvelle date obligatoires' };
    if (!['ok', 'pending', 'progress', 'reserve', 'report'].includes(v)) return { ok: false, why: 'Statut inconnu' };
    rows.forEach(r => {
      const from = r.status, log = (to, note) => { r.stHist = r.stHist || []; r.stHist.push({ from, to, by, at, note: note || '' }); if (r.stHist.length > 100) r.stHist = r.stHist.slice(-100); };
      if (v === 'reserve') { r.status = 'reserve'; r.liftedAt = null; r.reserve = { motif: f.motif, echeance: f.echeance || '', resp: f.resp || '', by, at }; if (!r.obs) r.obs = f.motif; if (f.resp && !r.resp) r.resp = f.resp; log('reserve', f.motif); }
      else if (v === 'report') { r.status = 'pending'; r.report = { motif: f.motif, date: f.date, by, at }; log('report', f.motif + ' → ' + f.date); }
      else { r.status = v; if (v === 'ok' || v === 'pending') delete r.report; if (v === 'ok') r.liftedAt = r.liftedAt || null; log(v); }
    });
    return { ok: true, n: rows.length };
  }
  return { order, attach, applyStatus };
});
