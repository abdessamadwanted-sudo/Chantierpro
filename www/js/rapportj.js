/* SiteTeam — Rapport journalier de chantier (1.0.406).
 * Brique pure (navigateur + Node) : calculs (activités, effectifs, matériel), PDF A4 portrait et classeur Excel, avec les mêmes chiffres partout.
 * Données additives dans le magasin existant « reports » : rep.activities[], rep.crews[], rep.engins[], rep.rj{} — les anciens rapports restent lisibles.
 * Palette : celle du Service Qualité (marine 123047, cyan 089BD0) pour rester homogène avec le Suivi technique. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.RJ = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STATUTS = ['Prévu', 'En cours', 'Terminé', 'Bloqué', 'Reporté'];
  const SCOL = { 'Prévu': '94A3B8', 'En cours': '089BD0', 'Terminé': '16B981', 'Bloqué': 'E5484D', 'Reporté': '8B5CF6' };
  const COL = { navy: '123047', cyan: '089BD0', alt: 'EAF5FA', text: '52677A', line: 'C9DCE8', purple: '7B2FBE', amber: 'F59E0B' };
  const TYPES_ENGIN = ['Grue', 'Nacelle', 'Pompe à béton', 'Aiguille vibrante', 'Pelle', 'Chargeuse', 'Camion', 'Compresseur', 'Groupe électrogène', 'Autre'];
  const rgb = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  const lat = s => String(s == null ? '' : s).normalize('NFC').replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[  ]/g, ' ').replace(/→/g, '>').replace(/[^\x20-\xff]/g, '?');
  const num = v => { if (v == null || v === '') return null; const n = parseFloat(String(v).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : null; };
  const fmtN = v => v == null ? '—' : String(Math.round(v * 100) / 100).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, m => m);
  const fmtD = d => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(d || ''); };
  const norm = s => String(s == null ? '' : s).trim().toLowerCase();
  const ids = s => String(s || '').split(/[,;\s]+/).map(x => x.trim().toUpperCase()).filter(Boolean);
  const pad = n => String(n).padStart(2, '0');
  const slug = s => String(s || 'Projet').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'Projet';
  const PRIO = { 'Bloqué': 4, 'En cours': 3, 'Reporté': 2, 'Prévu': 1, 'Terminé': 0 };

  /** Taux de production d'une ligne : réalisé / prévu (même unité), dépassement autorisé. */
  function rate(a) {
    const p = num(a.prevu), r = num(a.realise);
    if (r == null && p == null) return { v: null, label: '—' };
    if (p == null || r == null) return { v: null, label: '—' };
    if (p === 0) return r > 0 ? { v: null, label: 'Non planifié', np: true } : { v: null, label: '—' };
    const v = Math.round(r * 100 / p); return { v, label: v + ' %', over: v > 100 };
  }
  const rev = rep => (rep.rj && rep.rj.rev) || 1;
  const fileName = (rep, project, ext) => `SiteTeam_Rapport_Journalier_${slug(project && project.name)}_${rep.date || ''}_R${pad(rev(rep))}.${ext}`;

  /** Calcul unique pour l'écran, le PDF et l'Excel. f = { zone, niv, lot } (périmètre filtré) ; vide = périmètre complet. */
  function compute(rep, f = {}) {
    const filt = !!(f.zone || f.niv || f.lot), allActs = (rep.activities || []).filter(a => a && (a.desc || a.ouvrage || a.id));
    const inF = a => (!f.zone || norm(a.zone) === norm(f.zone)) && (!f.niv || norm(a.niv) === norm(f.niv)) && (!f.lot || norm(a.lot) === norm(f.lot));
    const acts = allActs.filter(inF), inIds = new Set(acts.map(a => String(a.id || '').toUpperCase()).filter(Boolean));
    // activités uniques par identifiant : une activité à plusieurs lignes garde UN statut de synthèse (le plus contraignant : Bloqué > En cours > Reporté > Prévu > Terminé)
    const uniq = new Map(); acts.forEach((a, i) => { const k = String(a.id || '').toUpperCase() || '#' + i, st = STATUTS.includes(a.statut) ? a.statut : 'Prévu', cur = uniq.get(k); if (!cur || PRIO[st] > PRIO[cur]) uniq.set(k, st); });
    const byStatus = Object.fromEntries(STATUTS.map(s => [s, 0])); uniq.forEach(s => byStatus[s]++);
    const rows = acts.map(a => Object.assign({}, a, { taux: rate(a) }));
    const units = {}; acts.forEach(a => { const p = num(a.prevu), r = num(a.realise), u = String(a.unite || '').trim(); if (u && p > 0 && r != null) { const o = units[u] || (units[u] = { prevu: 0, realise: 0 }); o.prevu += p; o.realise += r; } });
    const byUnit = Object.entries(units).map(([u, o]) => ({ unite: u, prevu: o.prevu, realise: o.realise, taux: Math.round(o.realise * 100 / o.prevu) }));
    // équipes (effectifs déclarés) : une personne affectée à deux lignes se déclare dans « dont déjà comptés »
    const crewActs = c => allActs.filter(a => norm(a.team) && norm(a.team) === norm(c.team));
    const crews = (rep.crews || []).filter(c => c && (c.team || c.company)).map(c => {
      const ch = num(c.chefChantier) || 0, ce = num(c.chefEquipe) || 0, ou = num(c.ouvriers) || 0, n = ch + ce + ou, h = num(c.hours), sh = num(c.shared) || 0, mine = crewActs(c);
      const inScope = !filt || mine.some(inF), whole = !filt || mine.every(inF);
      return { c, ch, ce, ou, n, shared: Math.min(sh, n), hp: h == null ? null : (whole ? Math.round(n * h * 100) / 100 : null), hpNA: h != null && !whole, inScope, label: [c.company, c.team].filter(Boolean).join(' · ') };
    }).filter(x => x.inScope);
    const sum = k => crews.reduce((a, x) => a + x[k], 0), hps = crews.filter(x => x.hp != null);
    const people = { equipes: crews.length, chefsChantier: sum('ch'), chefsEquipe: sum('ce'), ouvriers: sum('ou'), declare: sum('n'), unique: Math.max(0, sum('n') - sum('shared')), overlap: sum('shared') > 0,
      hp: hps.length ? Math.round(hps.reduce((a, x) => a + x.hp, 0) * 100) / 100 : null, hpNA: crews.some(x => x.hpNA) };
    // matériel : un engin = un code ; heures additionnées entre engins, jamais entre périodes sans mesure
    const eng = new Map(), dups = [];
    (rep.engins || []).filter(e => e && (e.code || e.name)).forEach(e => {
      const key = norm(e.code) || norm(e.name), linked = ids(e.acts), inScope = !filt || linked.some(x => inIds.has(x)), whole = !filt || (linked.length && linked.every(x => inIds.has(x)));
      if (!inScope) return;
      const run = num(e.run), idle = num(e.idle), cur = eng.get(key);
      const val = { code: e.code || '', name: e.name || '', type: e.type || 'Autre', company: e.company || '', acts: linked, run: whole ? run : null, idle: whole ? idle : null, na: !whole && (run != null || idle != null), motif: e.motif || '' };
      if (!cur) eng.set(key, val); else { dups.push(e.code || e.name); cur.acts = [...new Set([...cur.acts, ...linked])]; if (val.run != null) cur.run = (cur.run || 0) + val.run; if (val.idle != null) cur.idle = (cur.idle || 0) + val.idle; cur.motif = cur.motif || val.motif; cur.na = cur.na || val.na; }
    });
    const engins = [...eng.values()], sm = k => engins.some(e => e[k] != null) ? Math.round(engins.reduce((a, e) => a + (e[k] || 0), 0) * 100) / 100 : null;
    const typeMap = new Map(); engins.forEach(e => { const t = typeMap.get(e.type) || { type: e.type, n: 0, run: null, idle: null }; t.n++; if (e.run != null) t.run = (t.run || 0) + e.run; if (e.idle != null) t.idle = (t.idle || 0) + e.idle; typeMap.set(e.type, t); });
    const machine = { n: engins.length, run: sm('run'), idle: sm('idle'), na: engins.some(e => e.na), byType: [...typeMap.values()].sort((a, b) => b.n - a.n || a.type.localeCompare(b.type, 'fr')) };
    const blocked = rows.filter(a => a.statut === 'Bloqué');
    const rings = {
      activites: { total: uniq.size, seg: STATUTS.map(s => ({ label: s, n: byStatus[s], color: SCOL[s] })).filter(x => x.n) },
      effectif: { total: people.unique, seg: crews.filter(x => x.n).map((x, i) => ({ label: x.label || 'Non affecté', n: x.n, color: ['089BD0', '7B2FBE', '16B981', 'F59E0B', 'E5484D', '14B8A6'][i % 6] })), neutral: people.unique === 0 },
      machine: { total: (machine.run || 0), seg: [{ label: 'Fonctionnement', n: machine.run || 0, color: '16B981' }, { label: 'Attente / arrêt', n: machine.idle || 0, color: 'F59E0B' }].filter(x => x.n), neutral: !((machine.run || 0) + (machine.idle || 0)), n: machine.n },
    };
    return { filtered: filt, scope: filt ? 'Périmètre filtré : ' + [f.zone && 'Zone ' + String(f.zone).replace(/^zone\s*/i, ''), f.niv, f.lot].filter(Boolean).join(' · ') : 'Périmètre complet',
      rows, nActs: uniq.size, byStatus, byUnit, crews, people, engins, machine, rings, blocked, dups, draft: !(rep.rj && rep.rj.status === 'valide') };
  }

  // ------------------------------------------------------------------ PDF
  /** meta : { logo, project, company, user } ; photos : [{ url, w, h, caption }] ; f : filtre ; renvoie Uint8Array. */
  function pdf(rep, project, jsPDF, meta = {}, f = {}, photos = []) {
    const S = compute(rep, f), R = rep.rj || {}, doc = new jsPDF({ unit: 'mm', format: 'a4' }), W = 210, H = 297, M = 12, CW = W - 2 * M;
    const ref = `RJ-${String(rep.date || '').replace(/-/g, '')}-R${pad(rev(rep))}`;
    const head = (compact) => {
      const s = compact ? 8 : 11; doc.setFillColor(...rgb(COL.navy)); doc.rect(0, 0, W, compact ? 15 : 22, 'F');
      logo(doc, M, compact ? 3.5 : 5.5, s, true);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(compact ? 7 : 8); doc.setTextColor(255, 255, 255);
      const L = ['RAPPORT JOURNALIER', 'Projet : ' + lat(meta.project || project.name || ''), meta.company ? lat(meta.company) : ''].filter(Boolean), lg = meta.logo, lw = lg ? Math.min(22, 10 * (lg.ratio || 1)) : 0;
      if (lg) { try { doc.setFillColor(255, 255, 255); doc.roundedRect(W - M - lw - 2, compact ? 2.5 : 4, lw + 4, (lw / (lg.ratio || 1)) + 3, 1.5, 1.5, 'F'); doc.addImage(lg.dataUrl, lg.fmt || 'PNG', W - M - lw, compact ? 4 : 5.5, lw, lw / (lg.ratio || 1), undefined, 'FAST'); } catch (e) { /* logo illisible */ } }
      L.forEach((t, i) => { if (!i) doc.setFont('helvetica', 'bold'); else doc.setFont('helvetica', 'normal'); doc.text(lat(t), W - M - (lg ? lw + 6 : 0), (compact ? 6 : 9) + i * (compact ? 3.2 : 3.8), { align: 'right' }); });
      doc.setFillColor(...rgb(COL.cyan)); doc.rect(0, compact ? 15 : 22, W, 1.1, 'F');
      return (compact ? 15 : 22) + (compact ? 6 : 9);
    };
    let y = head(false);
    const ensure = h => { if (y + h > H - 16) { doc.addPage(); y = head(true); } };
    const text = (t, x, yy, o = {}) => { doc.setFont('helvetica', o.b ? 'bold' : 'normal'); doc.setFontSize(o.sz || 9); doc.setTextColor(...rgb(o.c || '1E293B')); doc.text(lat(t), x, yy, o.opt); };
    const section = (title, sub) => { ensure(14); doc.setFillColor(...rgb(COL.cyan)); doc.rect(M, y - 1, 1.8, 6.4, 'F'); text(title.toUpperCase(), M + 4.5, y + 3.8, { b: 1, sz: 10.5, c: COL.navy }); if (sub) text(sub, W - M, y + 3.8, { sz: 7.5, c: COL.text, opt: { align: 'right' } }); y += 9; };
    // bandeau titre
    doc.setFillColor(...rgb(COL.alt)); doc.roundedRect(M, y - 3, CW, 19, 2.5, 2.5, 'F');
    text('RAPPORT JOURNALIER DE CHANTIER', M + 5, y + 3.6, { b: 1, sz: 15, c: COL.navy });
    text(`${fmtD(rep.date)}  |  Révision R${pad(rev(rep))}  |  Réf. ${ref}`, M + 5, y + 9.6, { sz: 8.5, c: COL.text });
    const badge = S.draft ? 'BROUILLON' : 'VALIDE', bc = S.draft ? COL.amber : '16B981'; doc.setFillColor(...rgb(bc)); doc.roundedRect(W - M - 34, y - 0.5, 29, 7, 3.5, 3.5, 'F'); text(badge, W - M - 19.5, y + 4.2, { b: 1, sz: 8, c: 'FFFFFF', opt: { align: 'center' } });
    text(S.scope, W - M - 5, y + 11.5, { sz: 7.5, c: COL.text, opt: { align: 'right' } }); y += 21;
    // fiche d'en-tête
    const info = [['Projet', meta.project || project.name], ['Entreprise', meta.company || R.entreprise || ''], ['Marché / lot', R.lotMarche || ''], ['Rédacteur', R.redacteur || meta.user || ''], ['Poste', (R.posteDe || R.posteA) ? `${R.posteDe || '?'} - ${R.posteA || '?'}${R.posteDe && R.posteA && R.posteA < R.posteDe ? ' (+1 j)' : ''}` : 'Non renseigné'],
      ['Météo', `${rep.weather || 'Non renseignée'}${rep.temp ? ' (' + rep.temp + ' °C)' : ''}`], ['Impact intempéries', R.impact || 'Non renseigné'], ['Périmètre', R.perimetre || 'Chantier']];
    const cw2 = CW / 2; info.forEach(([k, v], i) => { const x = M + (i % 2) * cw2, yy = y + Math.floor(i / 2) * 6.2; text(k + ' :', x, yy, { sz: 8, c: COL.text }); text(String(v || '—'), x + 30, yy, { b: 1, sz: 8.5, c: COL.navy, opt: { maxWidth: cw2 - 33 } }); }); y += 4 * 6.2 + 3;
    // trois anneaux
    const donut = (cx, cy, r, seg, total, neutral, center, sub) => {
      doc.setLineWidth(3.4); doc.setDrawColor(226, 232, 240); doc.circle(cx, cy, r, 'S');
      const sum = seg.reduce((a, s) => a + s.n, 0);
      if (sum > 0 && !neutral) { let a0 = -Math.PI / 2; seg.forEach(s => { const sweep = 2 * Math.PI * s.n / sum, n = Math.max(2, Math.ceil(sweep * 14)); doc.setDrawColor(...rgb(s.color)); let px = cx + r * Math.cos(a0), py = cy + r * Math.sin(a0); for (let i = 1; i <= n; i++) { const a = a0 + sweep * i / n, x = cx + r * Math.cos(a), yy = cy + r * Math.sin(a); doc.line(px, py, x, yy); px = x; py = yy; } a0 += sweep; }); }
      text(center, cx, cy + 1.6, { b: 1, sz: 13, c: COL.navy, opt: { align: 'center' } }); if (sub) text(sub, cx, cy + 5.6, { sz: 6.5, c: COL.text, opt: { align: 'center' } });
    };
    const cw3 = CW / 3, A = S.rings.activites, E = S.rings.effectif, Mc = S.rings.machine;
    const legend = (x, y0, items) => items.slice(0, 5).forEach((s, i) => { doc.setFillColor(...rgb(s.color)); doc.circle(x + 1, y0 + i * 4.1 - 1, 1, 'F'); text(`${s.label} : ${s.n}`, x + 3.4, y0 + i * 4.1, { sz: 7.2, c: '334155', opt: { maxWidth: cw3 - 12 } }); });
    ensure(58); const ry = y + 14;
    [['Activités', A, a => donut(M + cw3 * .5, ry, 12, A.seg, A.total, !A.total, String(A.total), 'activité' + (A.total > 1 ? 's' : '')), 'activités'],
      ['Effectif', E, () => donut(M + cw3 * 1.5, ry, 12, E.seg, E.total, E.neutral, String(E.total), S.people.overlap ? 'uniques' : 'déclarés'), ''],
      ['Temps machine', Mc, () => donut(M + cw3 * 2.5, ry, 12, Mc.seg, Mc.total, Mc.neutral, Mc.neutral ? '0' : fmtN(Mc.total) + ' h', Mc.n + ' engin' + (Mc.n > 1 ? 's' : '')), '']].forEach(([lab, , draw], i) => { draw(); text(lab, M + cw3 * (i + .5), ry + 18.5, { b: 1, sz: 9, c: COL.navy, opt: { align: 'center' } }); });
    legend(M + 4, ry + 24, A.total ? A.seg : [{ label: 'Aucune activité', n: 0, color: '94A3B8' }]);
    legend(M + cw3 + 4, ry + 24, E.seg.length ? E.seg : [{ label: S.people.declare ? 'Effectif non réparti' : 'Aucun pointage', n: S.people.declare, color: '94A3B8' }]);
    legend(M + cw3 * 2 + 4, ry + 24, Mc.neutral ? [{ label: S.machine.na ? 'Heures filtrées indisponibles' : 'Aucune durée renseignée', n: 0, color: '94A3B8' }] : Mc.seg);
    y = ry + 24 + 5 * 4.1 + 2;
    // tableau générique : en-tête répété, lignes jamais coupées
    const table = (cols, data, o = {}) => {
      const widths = cols.map(c => c.w * CW / cols.reduce((a, c2) => a + c2.w, 0));
      const hdr = () => { doc.setFillColor(...rgb(COL.navy)); doc.rect(M, y, CW, 6.6, 'F'); let x = M; cols.forEach((c, i) => { text(c.h, c.a === 'r' ? x + widths[i] - 1.6 : c.a === 'c' ? x + widths[i] / 2 : x + 1.8, y + 4.4, { b: 1, sz: 7.6, c: 'FFFFFF', opt: c.a === 'r' ? { align: 'right' } : c.a === 'c' ? { align: 'center' } : {} }); x += widths[i]; }); y += 6.6; };
      ensure(20); hdr(); doc.setFontSize(8);
      data.forEach((row, ri) => {
        const lines = row.cells.map((t, i) => doc.splitTextToSize(lat(t == null ? '' : t), widths[i] - 3.4)), h = Math.max(...lines.map(l => l.length), 1) * 3.5 + 2.6;
        if (y + h > H - 16) { doc.addPage(); y = head(true); hdr(); }
        if (row.total) { doc.setFillColor(...rgb(COL.alt)); doc.rect(M, y, CW, h, 'F'); } else if (ri % 2) { doc.setFillColor(248, 251, 253); doc.rect(M, y, CW, h, 'F'); }
        let x = M; row.cells.forEach((t, i) => { const c = cols[i], sc = row.colors && row.colors[i]; doc.setFont('helvetica', row.total || (sc && c.status) ? 'bold' : 'normal'); doc.setFontSize(8); doc.setTextColor(...rgb(sc || (row.total ? COL.navy : '1E293B')));
          lines[i].forEach((ln, k) => doc.text(ln, c.a === 'r' ? x + widths[i] - 1.6 : c.a === 'c' ? x + widths[i] / 2 : x + 1.8, y + 4 + k * 3.5, c.a === 'r' ? { align: 'right' } : c.a === 'c' ? { align: 'center' } : {})); x += widths[i]; });
        doc.setDrawColor(...rgb(COL.line)); doc.setLineWidth(0.15); doc.line(M, y + h, W - M, y + h); y += h;
      });
      y += 5;
    };
    // travaux exécutés
    section('Travaux exécutés', `${S.nActs} activité${S.nActs > 1 ? 's' : ''}`);
    if (!S.rows.length) { text('Aucune activité saisie pour ce périmètre.', M, y + 2, { sz: 9, c: COL.text }); y += 9; }
    else table([{ h: 'ID', w: 7 }, { h: 'Activité / ouvrage', w: 34 }, { h: 'Localisation', w: 24 }, { h: 'Équipe', w: 14 }, { h: 'Prévu', w: 9, a: 'r' }, { h: 'Réalisé', w: 9, a: 'r' }, { h: 'Taux', w: 10, a: 'c' }, { h: 'État', w: 11, a: 'c', status: 1 }],
      S.rows.map(a => ({ cells: [a.id, [a.desc || a.ouvrage, a.ouvrage && a.desc ? '(' + a.ouvrage + (a.ref ? ' ' + a.ref : '') + ')' : ''].filter(Boolean).join(' '), [a.zone && 'Zone ' + String(a.zone).replace(/^zone\s*/i, ''), a.niv, a.axe && 'Axe ' + a.axe].filter(Boolean).join(' · '), a.team, a.prevu === '' || a.prevu == null ? '—' : fmtN(num(a.prevu)) + ' ' + (a.unite || ''), a.realise === '' || a.realise == null ? '—' : fmtN(num(a.realise)) + ' ' + (a.unite || ''), a.taux.label + (a.taux.over ? ' (+)' : ''), a.statut || 'Prévu'], colors: [null, null, null, null, null, null, null, SCOL[a.statut] || SCOL['Prévu']] })));
    if (S.byUnit.length) { text('Production cumulée par unité (jamais additionnée entre unités) : ' + S.byUnit.map(u => `${fmtN(u.realise)} / ${fmtN(u.prevu)} ${u.unite} = ${u.taux} %`).join('  |  '), M, y - 2, { sz: 7.5, c: COL.text, opt: { maxWidth: CW } }); y += 6; }
    // faits du jour et points ouverts
    section('Faits du jour et points ouverts');
    const faits = [['Intempéries', [rep.weather, R.impact].filter(Boolean).join(' - ') || 'Non renseigné'], ['Arrêts de production', R.arrets || 'Non renseigné'], ['Incidents HSE', R.hse === 'none' ? 'Aucun incident déclaré' : (R.hse || 'Non renseigné')], ['Essais / visites', [R.essais, R.visites].filter(Boolean).join(' / ') || 'Non renseigné'], ['Consignes', R.consignes || '—'], ['Actions pour demain', R.demain || '—'], ['Livraisons', rep.deliveries || '—'], ['Observations', rep.issues || '—']];
    table([{ h: 'Sujet', w: 26 }, { h: 'Constat', w: 74 }], faits.map(([k, v]) => ({ cells: [k, v] })));
    if (S.blocked.length) { text('Points bloquants', M, y, { b: 1, sz: 9, c: 'B91C1C' }); y += 3; table([{ h: 'ID', w: 7 }, { h: 'Zone', w: 14 }, { h: 'Motif', w: 30 }, { h: 'Mesure à prendre', w: 28 }, { h: 'Responsable', w: 14 }, { h: 'Échéance', w: 12 }],
      S.blocked.map(a => ({ cells: [a.id, [a.zone && 'Zone ' + String(a.zone).replace(/^zone\s*/i, ''), a.niv].filter(Boolean).join(' · '), a.motif || 'Non renseigné', a.mesure || 'À définir', a.respAction || '', fmtD(a.echeance)] }))); }
    // total équipes
    section('Total équipes', S.people.overlap ? 'personnes uniques ≠ somme des lignes' : '');
    if (!S.crews.length) { text('Aucun pointage d\'équipe pour ce périmètre.', M, y + 2, { sz: 9, c: COL.text }); y += 9; }
    else table([{ h: 'Entreprise / équipe', w: 34 }, { h: 'Chef chantier', w: 11, a: 'r' }, { h: 'Chef équipe', w: 11, a: 'r' }, { h: 'Ouvriers', w: 10, a: 'r' }, { h: 'Présents', w: 10, a: 'r' }, { h: 'h-personnes', w: 13, a: 'r' }],
      [...S.crews.map(x => ({ cells: [x.label + (x.c.trade ? ' (' + x.c.trade + ')' : ''), x.ch, x.ce, x.ou, x.n, x.hp == null ? (x.hpNA ? 'Indisponible' : '—') : fmtN(x.hp)] })),
        { total: 1, cells: ['TOTAL JOUR - ' + S.people.equipes + ' équipe' + (S.people.equipes > 1 ? 's' : '') + ' | ' + S.people.unique + ' personne' + (S.people.unique > 1 ? 's' : '') + ' unique' + (S.people.unique > 1 ? 's' : ''), S.people.chefsChantier, S.people.chefsEquipe, S.people.ouvriers, S.people.declare, S.people.hp == null ? (S.people.hpNA ? 'Indisponible' : '—') : fmtN(S.people.hp)] }]);
    if (S.people.overlap) { text('Effectif unique = effectif déclaré moins les personnes déjà comptées dans une autre ligne : la somme des lignes peut dépasser le nombre de personnes uniques.', M, y - 3, { sz: 7, c: COL.text, opt: { maxWidth: CW } }); y += 6; }
    // total matériel
    section('Total matériel', S.machine.n + ' engin' + (S.machine.n > 1 ? 's' : ''));
    if (!S.engins.length) { text('Aucun engin déclaré pour ce périmètre.', M, y + 2, { sz: 9, c: COL.text }); y += 9; }
    else table([{ h: 'Code', w: 8 }, { h: 'Désignation / type', w: 28 }, { h: 'Entreprise', w: 16 }, { h: 'Activités', w: 14 }, { h: 'Marche (h)', w: 10, a: 'r' }, { h: 'Attente (h)', w: 10, a: 'r' }, { h: 'Motif', w: 20 }],
      [...S.engins.map(e => ({ cells: [e.code, [e.name, e.type !== e.name ? e.type : ''].filter(Boolean).join(' - '), e.company, e.acts.join(', '), e.na ? 'Indisp.' : fmtN(e.run), e.na ? 'Indisp.' : fmtN(e.idle), e.motif] })),
        { total: 1, cells: ['TOTAL', S.machine.n + ' engin' + (S.machine.n > 1 ? 's' : ''), '', '', fmtN(S.machine.run), fmtN(S.machine.idle), ''] }]);
    if (S.machine.na) { text('Heures filtrées indisponibles pour les engins partagés entre plusieurs zones : le total du jour n\'est pas recopié dans le filtre.', M, y - 3, { sz: 7, c: COL.text, opt: { maxWidth: CW } }); y += 6; }
    // récapitulatif sous le matériel : effectifs par catégorie + engins par type
    section('Récapitulatif : effectifs et engins');
    table([{ h: 'Effectifs (déclarés)', w: 40 }, { h: 'Nombre', w: 14, a: 'r' }], [{ cells: ['Équipes', S.people.equipes] }, { cells: ['Chefs de chantier', S.people.chefsChantier] }, { cells: ['Chefs d\'équipe', S.people.chefsEquipe] }, { cells: ['Ouvriers', S.people.ouvriers] }, { total: 1, cells: ['Total présents', S.people.declare] }]);
    table([{ h: 'Engins par type', w: 40 }, { h: 'Nombre', w: 14, a: 'r' }, { h: 'Marche (h)', w: 14, a: 'r' }, { h: 'Attente (h)', w: 14, a: 'r' }],
      S.machine.byType.length ? [...S.machine.byType.map(t => ({ cells: [t.type, t.n, fmtN(t.run), fmtN(t.idle)] })), { total: 1, cells: ['Total engins', S.machine.n, fmtN(S.machine.run), fmtN(S.machine.idle)] }] : [{ cells: ['Aucun engin', 0, '—', '—'] }]);
    // visas
    ensure(34); section('Visas');
    const vw = CW / 3, V = [['Rédacteur', R.redacteur || meta.user || ''], ['Chef de chantier', ''], ['Conducteur de travaux', '']];
    V.forEach(([k, n], i) => { const x = M + i * vw; doc.setDrawColor(...rgb(COL.line)); doc.setLineWidth(0.3); doc.roundedRect(x + 1, y, vw - 2, 22, 2, 2, 'S'); text(k, x + 4, y + 5, { b: 1, sz: 8, c: COL.navy }); if (n) text(n, x + 4, y + 10, { sz: 8, c: '334155' }); });
    if (!S.draft && R.visa) text(`Validé le ${fmtD(String(R.visa.at || '').slice(0, 10))} par ${R.visa.by || '—'} (R${pad(R.visa.rev || rev(rep))})`, M + 2, y + 19, { sz: 7.5, b: 1, c: '047857' });
    y += 26;
    // annexes photos
    if (photos.length) {
      doc.addPage(); y = head(true); section('Annexes - photos', photos.length + ' photo' + (photos.length > 1 ? 's' : ''));
      const bw = (CW - 6) / 2, bh = 62; photos.forEach((ph, i) => { if (i % 2 === 0) { ensure(bh + 12); } const x = M + (i % 2) * (bw + 6); let w = bw, h = ph.h * (bw / ph.w); if (h > bh) { h = bh; w = ph.w * (bh / ph.h); }
        try { doc.addImage(ph.url, 'JPEG', x + (bw - w) / 2, y, w, h); } catch (e) { /* photo illisible */ } text(`P${i + 1} - ${ph.caption || 'Photo'}`, x, y + bh + 4, { sz: 7.5, c: COL.text, opt: { maxWidth: bw } }); if (i % 2 === 1 || i === photos.length - 1) y += bh + 9; });
    }
    const total = doc.getNumberOfPages(); for (let i = 1; i <= total; i++) { doc.setPage(i); doc.setDrawColor(...rgb(COL.cyan)); doc.setLineWidth(0.5); doc.line(M, H - 11, W - M, H - 11); text(`SiteTeam - Rapport journalier - ${meta.project || project.name || ''} - ${ref}${S.draft ? ' - BROUILLON' : ''}`, M, H - 6.5, { sz: 7, c: COL.text }); text(`Page ${i} / ${total}`, W - M, H - 6.5, { sz: 7, c: COL.text, opt: { align: 'right' } }); }
    return new Uint8Array(doc.output('arraybuffer'));
  }
  /** logo vectoriel SiteTeam (casque bleu) ; sur fond sombre le texte passe en blanc */
  function logo(doc, x, y, s, dark) {
    const cx = x + s / 2, cy = y + s / 2;
    const half = (ox, oy, rx, ry) => { const n = 18, pts = []; for (let i = 0; i <= n; i++) { const a = Math.PI + Math.PI * i / n; pts.push([ox + rx * Math.cos(a), oy + ry * Math.sin(a)]); } const seg = pts.slice(1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]]); doc.lines(seg, pts[0][0], pts[0][1], [1, 1], 'F', true); };
    doc.setFillColor(255, 255, 255); doc.circle(cx, cy, s / 2 + 0.6, 'F'); doc.setFillColor(37, 99, 235); doc.circle(cx, cy, s / 2, 'F'); doc.setFillColor(255, 255, 255);
    half(cx, y + s * 0.53, s * 0.26, s * 0.25); doc.roundedRect(x + s * 0.23, y + s * 0.505, s * 0.54, s * 0.07, s * 0.035, s * 0.035, 'F'); doc.setFillColor(37, 99, 235); doc.rect(cx - s * 0.023, y + s * 0.275, s * 0.046, s * 0.235, 'F'); doc.setFillColor(255, 255, 255);
    [-0.1, 0, 0.1].forEach(dx => { doc.circle(cx + s * dx, y + s * 0.64, s * 0.032, 'F'); half(cx + s * dx, y + s * 0.73, s * 0.052, s * 0.05); });
    doc.setFont('helvetica', 'bold'); doc.setFontSize(s * 1.7); const tx = x + s * 1.3, ty = y + s * 0.62; doc.setTextColor(255, 255, 255); doc.text('SITE', tx, ty); const w = doc.getTextWidth('SITE'); doc.setTextColor(...(dark ? [96, 190, 240] : [37, 99, 235])); doc.text('TEAM', tx + w, ty);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(s * 0.5); doc.setTextColor(200, 220, 235); doc.text('CONSTRUCTION MANAGEMENT', tx, y + s * 0.92);
  }

  // ------------------------------------------------------------------ Excel
  const XSTYLES = { title: { b: 1, sz: 13, color: 'FFFFFF', fill: COL.navy, v: 'center' }, sub: { b: 1, sz: 10, color: 'FFFFFF', fill: COL.cyan, v: 'center' }, meta: { sz: 9, color: COL.text, i: 1 }, head: { b: 1, sz: 10, color: 'FFFFFF', fill: COL.navy, h: 'center', wrap: 1, border: COL.line },
    kpiL: { sz: 10, color: '1E293B', fill: COL.alt, border: COL.line }, kpi: { b: 1, sz: 11, color: COL.navy, fill: COL.alt, border: COL.line, h: 'right', numFmt: '0.##' }, note: { sz: 9, color: COL.text, wrap: 1, i: 1 },
    t0: { sz: 10, color: '1E293B', border: COL.line, wrap: 1 }, t1: { sz: 10, color: '1E293B', fill: 'F8FBFD', border: COL.line, wrap: 1 }, n0: { sz: 10, color: '1E293B', border: COL.line, h: 'right', numFmt: '#,##0.##' }, n1: { sz: 10, color: '1E293B', fill: 'F8FBFD', border: COL.line, h: 'right', numFmt: '#,##0.##' },
    p0: { sz: 10, color: '1E293B', border: COL.line, h: 'center' }, p1: { sz: 10, color: '1E293B', fill: 'F8FBFD', border: COL.line, h: 'center' }, tot: { b: 1, sz: 10, color: COL.navy, fill: COL.alt, border: COL.line }, totn: { b: 1, sz: 10, color: COL.navy, fill: COL.alt, border: COL.line, h: 'right', numFmt: '#,##0.##' } };
  STATUTS.forEach(s => { XSTYLES['st_' + s] = { b: 1, sz: 10, color: 'FFFFFF', fill: SCOL[s], border: COL.line, h: 'center' }; });
  /** Classeur : Synthèse · Travaux · Équipes · Matériel · Faits. Les textes saisis sont écrits comme chaînes (neutralisés par QXlsx). */
  function xlsx(rep, project, fflate, QXlsx, f = {}) {
    const S = compute(rep, f), R = rep.rj || {}, ref = `RJ-${String(rep.date || '').replace(/-/g, '')}-R${pad(rev(rep))}`, used = [];
    const top = (t, w) => [[{ v: 'SITETEAM | RAPPORT JOURNALIER', s: 'title' }], [{ v: `${t} | ${project.name || ''} | ${fmtD(rep.date)} | R${pad(rev(rep))}${S.draft ? ' | BROUILLON' : ''}`, s: 'sub' }], [{ v: `${S.scope} | Réf. ${ref}`, s: 'meta' }], []];
    const foot = `&LSiteTeam - ${ref}&RPage &P / &N`;
    const syn = [...top('SYNTHÈSE'), [{ v: 'Indicateur', s: 'head' }, { v: 'Valeur', s: 'head' }, { v: 'Détail', s: 'head' }],
      [{ v: 'Activités (uniques)', s: 'kpiL' }, { v: S.nActs, s: 'kpi' }, { v: STATUTS.map(s => `${s} ${S.byStatus[s]}`).join(' · '), s: 'kpiL' }],
      ...STATUTS.map(s => [{ v: '   ' + s, s: 'st_' + s }, { f: `COUNTIF(Travaux!J5:J${Math.max(5, 4 + S.rows.length)},"${s}")`, v: S.rows.filter(a => (a.statut || 'Prévu') === s).length, s: 'kpi' }, { v: 'lignes de travaux', s: 'kpiL' }]),
      [{ v: 'Personnes uniques', s: 'kpiL' }, { v: S.people.unique, s: 'kpi' }, { v: S.people.overlap ? 'Somme des lignes ≠ personnes uniques' : 'Effectif déclaré', s: 'kpiL' }],
      [{ v: 'Équipes', s: 'kpiL' }, { v: S.people.equipes, s: 'kpi' }, { v: '', s: 'kpiL' }], [{ v: 'Heures-personnes', s: 'kpiL' }, S.people.hp == null ? { v: 'Indisponible', s: 'kpiL' } : { v: S.people.hp, s: 'kpi' }, { v: '', s: 'kpiL' }],
      [{ v: 'Engins distincts', s: 'kpiL' }, { v: S.machine.n, s: 'kpi' }, { v: '', s: 'kpiL' }],
      [{ v: 'Heures de fonctionnement', s: 'kpiL' }, S.machine.run == null ? { v: 'Non renseigné', s: 'kpiL' } : { v: S.machine.run, s: 'kpi' }, { v: '', s: 'kpiL' }],
      [{ v: 'Heures d\'attente / arrêt', s: 'kpiL' }, S.machine.idle == null ? { v: 'Non renseigné', s: 'kpiL' } : { v: S.machine.idle, s: 'kpi' }, { v: '', s: 'kpiL' }], [],
      [{ v: 'Production par unité', s: 'head' }, { v: 'Réalisé / prévu', s: 'head' }, { v: 'Taux', s: 'head' }], ...(S.byUnit.length ? S.byUnit.map(u => [{ v: u.unite, s: 'kpiL' }, { v: `${fmtN(u.realise)} / ${fmtN(u.prevu)}`, s: 'kpiL' }, { v: u.taux / 100, s: 'kpi' }]) : [[{ v: 'Aucune base homogène', s: 'kpiL' }, { v: '', s: 'kpiL' }, { v: '', s: 'kpiL' }]]), [],
      [{ v: 'Limite : les anneaux du PDF ne sont pas reproduits en graphiques Excel natifs ; leurs valeurs sont données ci-dessus (activités, effectif, temps machine).', s: 'note' }]];
    const sheets = [{ name: 'Synthèse', tab: COL.navy, rows: syn, widths: [34, 24, 46], merges: ['A1:C1', 'A2:C2', 'A3:C3'], heights: { 1: 22, 2: 18 }, portrait: true, paper: 9, footer: foot }];
    const hdr = (cols) => cols.map(h => ({ v: h, s: 'head' }));
    const tr = ['ID', 'Phase / nature', 'Lot', 'Ouvrage', 'Zone', 'Niveau', 'Axe', 'Description du réalisé', 'Équipe', 'État', 'Unité', 'Prévu', 'Réalisé', 'Taux', 'Commentaire d\'écart', 'État qualité', 'Pièces', 'Motif blocage', 'Mesure', 'Responsable', 'Échéance'];
    const TT = S.rows.map((a, i) => { const k = i % 2, r = a.taux; return [{ v: a.id || '', s: 't' + k }, { v: a.phase || '', s: 't' + k }, { v: a.lot || '', s: 't' + k }, { v: [a.ouvrage, a.ref].filter(Boolean).join(' '), s: 't' + k }, { v: a.zone || '', s: 't' + k }, { v: a.niv || '', s: 't' + k }, { v: a.axe || '', s: 't' + k }, { v: a.desc || '', s: 't' + k }, { v: a.team || '', s: 't' + k }, { v: a.statut || 'Prévu', s: 'st_' + (a.statut || 'Prévu') }, { v: a.unite || '', s: 'p' + k },
      num(a.prevu) == null ? { v: '', s: 'n' + k } : { v: num(a.prevu), s: 'n' + k }, num(a.realise) == null ? { v: '', s: 'n' + k } : { v: num(a.realise), s: 'n' + k }, r.v == null ? { v: r.label, s: 'p' + k } : { v: r.v / 100, s: 'p' + k, nf: 'pct' }, { v: a.ecart || '', s: 't' + k }, { v: a.etatQ || '', s: 'p' + k }, { v: a.pieces || '', s: 't' + k }, { v: a.motif || '', s: 't' + k }, { v: a.mesure || '', s: 't' + k }, { v: a.respAction || '', s: 't' + k }, a.echeance ? { d: a.echeance, s: 'p' + k } : { v: '', s: 'p' + k }]; });
    sheets.push({ name: 'Travaux', tab: COL.cyan, rows: [...top('TRAVAUX'), hdr(tr), ...TT], widths: [7, 16, 10, 22, 8, 9, 10, 40, 10, 11, 8, 9, 9, 9, 24, 12, 18, 22, 22, 14, 12], freeze: { row: 4 }, filter: `A4:U${Math.max(5, 4 + TT.length)}`, merges: ['A1:U1', 'A2:U2', 'A3:U3'], titleRows: '$4:$4', heights: { 1: 22, 2: 18, 4: 30 }, footer: foot });
    const ec = ['Entreprise', 'Équipe', 'Métier', 'Chefs de chantier', 'Chefs d\'équipe', 'Ouvriers', 'Présents', 'Heures par personne', 'h-personnes', 'Dont déjà comptés'];
    const CT = S.crews.map((x, i) => { const k = i % 2, r = 5 + i; return [{ v: x.c.company || '', s: 't' + k }, { v: x.c.team || '', s: 't' + k }, { v: x.c.trade || '', s: 't' + k }, { v: x.ch, s: 'n' + k }, { v: x.ce, s: 'n' + k }, { v: x.ou, s: 'n' + k }, { f: `SUM(D${r}:F${r})`, v: x.n, s: 'n' + k }, num(x.c.hours) == null ? { v: '', s: 'n' + k } : { v: num(x.c.hours), s: 'n' + k }, x.hp == null ? { v: x.hpNA ? 'Indisponible' : '', s: 'p' + k } : { f: `G${r}*H${r}`, v: x.hp, s: 'n' + k }, { v: x.shared, s: 'n' + k }]; });
    const cl = 4 + CT.length, last = Math.max(5, cl);
    CT.push([{ v: 'TOTAL JOUR', s: 'tot' }, { v: '', s: 'tot' }, { v: '', s: 'tot' }, ...['D', 'E', 'F', 'G'].map((c, j) => ({ f: `SUM(${c}5:${c}${last})`, v: [S.people.chefsChantier, S.people.chefsEquipe, S.people.ouvriers, S.people.declare][j], s: 'totn' })), { v: '', s: 'tot' }, S.people.hp == null ? { v: '', s: 'tot' } : { f: `SUM(I5:I${last})`, v: S.people.hp, s: 'totn' }, { f: `SUM(J5:J${last})`, v: CT.reduce((a, r, i) => a + S.crews[i].shared, 0), s: 'totn' }],
      [{ v: 'Personnes uniques', s: 'tot' }, { v: '', s: 'tot' }, { v: '', s: 'tot' }, { v: '', s: 'tot' }, { v: '', s: 'tot' }, { v: '', s: 'tot' }, { f: `G${last + 1}-J${last + 1}`, v: S.people.unique, s: 'totn' }, { v: '', s: 'tot' }, { v: '', s: 'tot' }, { v: '', s: 'tot' }]);
    sheets.push({ name: 'Équipes', tab: COL.purple, rows: [...top('ÉQUIPES'), hdr(ec), ...CT], widths: [22, 14, 14, 11, 11, 10, 10, 12, 12, 12], freeze: { row: 4 }, merges: ['A1:J1', 'A2:J2', 'A3:J3'], titleRows: '$4:$4', heights: { 1: 22, 2: 18, 4: 30 }, footer: foot });
    const mc = ['Code', 'Désignation', 'Type', 'Entreprise', 'Activités liées', 'Marche (h)', 'Attente / arrêt (h)', 'Motif'];
    const MT = S.engins.map((e, i) => { const k = i % 2; return [{ v: e.code, s: 't' + k }, { v: e.name, s: 't' + k }, { v: e.type, s: 't' + k }, { v: e.company, s: 't' + k }, { v: e.acts.join(', '), s: 't' + k }, e.run == null ? { v: e.na ? 'Indisponible' : '', s: 'p' + k } : { v: e.run, s: 'n' + k }, e.idle == null ? { v: e.na ? 'Indisponible' : '', s: 'p' + k } : { v: e.idle, s: 'n' + k }, { v: e.motif, s: 't' + k }]; });
    const ml = Math.max(5, 4 + MT.length);
    MT.push([{ v: 'TOTAL', s: 'tot' }, { v: S.machine.n + ' engin(s)', s: 'tot' }, { v: '', s: 'tot' }, { v: '', s: 'tot' }, { v: '', s: 'tot' }, S.machine.run == null ? { v: '', s: 'tot' } : { f: `SUM(F5:F${ml})`, v: S.machine.run, s: 'totn' }, S.machine.idle == null ? { v: '', s: 'tot' } : { f: `SUM(G5:G${ml})`, v: S.machine.idle, s: 'totn' }, { v: '', s: 'tot' }], [],
      [{ v: 'Engins par type', s: 'head' }, { v: 'Nombre', s: 'head' }, { v: 'Marche (h)', s: 'head' }, { v: 'Attente (h)', s: 'head' }], ...S.machine.byType.map((t, i) => [{ v: t.type, s: 't' + (i % 2) }, { v: t.n, s: 'n' + (i % 2) }, t.run == null ? { v: '', s: 'n' + (i % 2) } : { v: t.run, s: 'n' + (i % 2) }, t.idle == null ? { v: '', s: 'n' + (i % 2) } : { v: t.idle, s: 'n' + (i % 2) }]));
    sheets.push({ name: 'Matériel', tab: COL.amber, rows: [...top('MATÉRIEL'), hdr(mc), ...MT], widths: [10, 24, 18, 18, 16, 12, 14, 26], freeze: { row: 4 }, merges: ['A1:H1', 'A2:H2', 'A3:H3'], titleRows: '$4:$4', heights: { 1: 22, 2: 18, 4: 30 }, footer: foot });
    const faits = [['Météo', `${rep.weather || ''}${rep.temp ? ' ' + rep.temp + ' °C' : ''}`], ['Impact intempéries', R.impact || 'Non renseigné'], ['Arrêts de production', R.arrets || 'Non renseigné'], ['Incidents HSE', R.hse === 'none' ? 'Aucun incident déclaré' : (R.hse || 'Non renseigné')], ['Essais', R.essais || ''], ['Visites', R.visites || ''], ['Consignes', R.consignes || ''], ['Actions pour demain', R.demain || ''], ['Livraisons', rep.deliveries || ''], ['Observations', rep.issues || '']];
    sheets.push({ name: 'Faits du jour', tab: '14B8A6', rows: [...top('FAITS DU JOUR'), hdr(['Sujet', 'Constat']), ...faits.map(([k, v], i) => [{ v: k, s: 't' + (i % 2) }, { v, s: 't' + (i % 2) }])], widths: [26, 90], freeze: { row: 4 }, merges: ['A1:B1', 'A2:B2', 'A3:B3'], heights: { 1: 22, 2: 18, 4: 24 }, footer: foot });
    void used;
    return QXlsx.build(sheets, { fflate, styles: XSTYLES, title: 'Rapport journalier ' + (project.name || ''), now: Date.now() });
  }

  return { STATUTS, SCOL, COL, TYPES_ENGIN, compute, rate, pdf, xlsx, fileName, rev, fmtN, fmtD, num, ids, logo };
});
