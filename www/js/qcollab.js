// SiteTeam — Quality Collaboration (source commune structurée par ouvrage) : moteur pur, testable dans Node (global « QCollab »).
//
// Pourquoi : les réceptions sont stockées sur le serveur en texte JSON opaque (champ `data`) ; les règles Firestore ne peuvent donc
// ni lire une zone, ni distinguer un champ terrain d'un champ administratif. Pour qu'un refus soit appliqué PAR LE SERVEUR,
// chaque ouvrage (ligne de réception) d'un projet « collaboratif » est aussi tenu dans `projects/{pid}/qualityRows/{rowId}` :
//   { id, dayId, date, type, zone, t: {champs terrain}, a: {champs administratifs}, rev, by, at, createdBy, createdAt, deleted }
// Les missions (rôle + zones) viennent des affectations du projet, écrites seulement par un administrateur, et sont résumées
// dans `project.qcollab[uid]` que les règles lisent. Le client n'est jamais cru sur son rôle.
// Les tableaux locaux restent les mêmes (jours + lignes) : les lignes reçues sont « projetées » dedans, sans doublon.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.QCollab = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Champs administratifs (structures documentaires complètes, jamais réduites à des booléens) ; tout autre champ de ligne est terrain.
  const ADMIN_KEYS = ['pvIds', 'pvFiles', 'pvPdfId', 'topoFiles', 'implFiles', 'laboFiles', 'listingFiles', 'pvRecu', 'pvRecuAt', 'pvExist', 'pvLivre', 'pvLivreAt',
    'ctl', 'coll', 'collHist', 'docMeta', 'prelev', 'livr', 'livrHist', 'topo', 'labo', 'listing'];
  const ADMIN = new Set(ADMIN_KEYS);
  const RESERVED = new Set(['id', 'zone']);                     // portés au premier niveau du document
  const LOCAL_ONLY = /^(qc[A-Z_]|_)/;                           // métadonnées de projection (qcBy, qcRev…) : jamais envoyées
  // Rôles serveur. Les missions historiques (collab-app) sont converties : resp_terrain → terrain, resp_admin → administratif, lecteur → consultation, admin → responsable.
  const ROLES = {
    responsable:   { t: true,  a: true,  create: true,  full: true,  label: 'Responsable' },
    mixte:         { t: true,  a: true,  create: true,  full: false, label: 'Mixte (terrain + administratif)' },
    terrain:       { t: true,  a: false, create: true,  full: false, label: 'Technicien terrain' },
    administratif: { t: false, a: true,  create: false, full: false, label: 'Technicien administratif' },
    consultation:  { t: false, a: false, create: false, full: false, label: 'Consultation' },
  };
  const LEGACY = { terrain: 'terrain', resp_terrain: 'terrain', administratif: 'administratif', resp_admin: 'administratif', mixte: 'mixte', lecteur: 'consultation', consultation: 'consultation', admin: 'responsable', responsable: 'responsable' };
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const canon = v => Array.isArray(v) ? v.map(canon) : isObj(v) ? Object.keys(v).sort().reduce((o, k) => { if (v[k] !== undefined) o[k] = canon(v[k]); return o; }, {}) : v;
  const same = (a, b) => JSON.stringify(canon(a === undefined ? null : a)) === JSON.stringify(canon(b === undefined ? null : b));
  const zoneOf = z => String(z == null ? '' : z).trim();

  /**
   * Missions actives → carte serveur { uid: { role, zones, state } }.
   * Plusieurs missions d'une même personne se cumulent (terrain + administratif = mixte ; une mission « tout le projet » = zones []).
   * Une personne dont toutes les missions sont terminées ou suspendues reste listée (state révoqué / suspendu) : sans entrée,
   * elle retrouverait l'accès complet historique d'un membre non affecté.
   */
  function missionsToMap(affectations, today) {
    const out = {}, iso = String(today || new Date().toISOString().slice(0, 10)).slice(0, 10);
    for (const a of affectations || []) {
      const role = LEGACY[a && (a.collab || '')]; if (!a || !a.uid || !role) continue;
      const live = (!a.debut || a.debut <= iso) && (!a.fin || a.fin > iso), cur = out[a.uid] || { role: null, zones: null, state: 'revoked', t: false, a: false, full: false };
      if (!live) { out[a.uid] = cur; continue; }
      if (a.suspendu) { if (cur.state !== 'active') cur.state = 'suspended'; out[a.uid] = cur; continue; }
      const R = ROLES[role]; cur.state = 'active'; cur.t = cur.t || R.t; cur.a = cur.a || R.a; cur.full = cur.full || R.full;
      const z = Array.isArray(a.zones) && a.zones.length ? a.zones.map(zoneOf).filter(Boolean) : [];
      cur.zones = cur.zones === null ? z : (cur.zones.length === 0 || z.length === 0 ? [] : [...new Set([...cur.zones, ...z])]);
      if (role === 'consultation' && !cur.t && !cur.a) cur.role = cur.role || 'consultation';
      out[a.uid] = cur;
    }
    const map = {};
    for (const [uid, c] of Object.entries(out)) {
      if (c.state !== 'active') { map[uid] = { role: 'consultation', zones: [], state: c.state }; continue; }
      const role = c.full ? 'responsable' : c.t && c.a ? 'mixte' : c.t ? 'terrain' : c.a ? 'administratif' : 'consultation';
      map[uid] = { role, zones: (c.zones || []).slice(0, 80).sort((x, y) => x.localeCompare(y, 'fr', { numeric: true })), state: 'active' };
    }
    return map;
  }

  /** Droits de l'utilisateur sur un projet (lecture de la carte serveur ; l'administrateur de l'organisation a tout). */
  function stateOf(project, uid, { companyAdmin = false } = {}) {
    const on = !!(project && project.qcollabOn), e = project && project.qcollab && uid ? project.qcollab[uid] : null;
    if (!on) return { on: false, full: true, restricted: false, role: null, zones: [], t: true, a: true, create: true };
    if (companyAdmin || !e) return { on: true, full: true, restricted: false, role: companyAdmin ? 'responsable' : null, zones: [], t: true, a: true, create: true, legacy: !companyAdmin };
    const active = e.state === 'active', R = active ? (ROLES[e.role] || ROLES.consultation) : ROLES.consultation;
    if (active && R.full) return { on: true, full: true, restricted: false, role: 'responsable', zones: [], t: true, a: true, create: true };
    return { on: true, full: false, restricted: true, role: active ? e.role : e.state, state: e.state, zones: active ? (e.zones || []).map(zoneOf) : [], t: active && R.t, a: active && R.a, create: active && R.create, none: !active };
  }
  const inZone = (st, zone) => !!st && (st.full || (!st.none && (st.zones.length === 0 || st.zones.includes(zoneOf(zone)))));

  /** Ligne locale → document structuré (sans métadonnées locales). */
  function split(row) {
    const t = {}, a = {};
    for (const [k, v] of Object.entries(row || {})) {
      if (RESERVED.has(k) || LOCAL_ONLY.test(k) || v === undefined) continue;
      (ADMIN.has(k) ? a : t)[k] = clone(v);
    }
    return { id: String(row.id), zone: zoneOf(row.zone), t, a };
  }
  /** Document structuré → ligne locale (avec auteur et révision pour l'affichage / la matrice). */
  function join(doc) {
    const row = { ...clone(doc.t || {}), ...clone(doc.a || {}), id: doc.id, zone: zoneOf(doc.zone) };
    row.qcRev = doc.rev || 0; row.qcBy = doc.by || ''; row.qcCreatedBy = doc.createdBy || doc.by || '';
    return row;
  }
  const strip = row => { const o = {}; for (const [k, v] of Object.entries(row || {})) if (!LOCAL_ONLY.test(k) && v !== undefined) o[k] = v; return o; };

  /**
   * Fusion par champ d'une ligne : base (dernier état serveur connu), mine (local), theirs (serveur maintenant).
   * Seuls les champs autorisés par le rôle partent ; un champ modifié des deux côtés avec des valeurs différentes est un conflit
   * (la valeur du serveur est gardée, la mienne est mise de côté). Renvoie l'état à écrire.
   */
  function mergeRow(base, mine, theirs, st) {
    const B = base ? split(base) : { t: {}, a: {}, zone: '' }, M = split(mine), T = theirs ? { t: clone(theirs.t || {}), a: clone(theirs.a || {}), zone: zoneOf(theirs.zone) } : { t: {}, a: {}, zone: M.zone };
    const out = { t: T.t, a: T.a, zone: T.zone }, conflicts = [], dropped = [];
    let changed = false;
    for (const part of ['t', 'a']) {
      const keys = new Set([...Object.keys(B[part]), ...Object.keys(M[part])]);
      for (const k of keys) {
        const b = B[part][k], m = M[part][k], th = T[part][k];
        if (same(b, m)) continue;                                   // pas de modification locale de ce champ
        if (!(part === 't' ? st.t : st.a)) { dropped.push(k); continue; }
        if (!same(b, th) && !same(m, th)) {
          if (Array.isArray(b || m || th) && [b, m, th].every(x => x == null || (Array.isArray(x) && x.every(y => typeof y !== 'object')))) {
            const add = (m || []).filter(x => !(b || []).includes(x)), del = (b || []).filter(x => !(m || []).includes(x));
            const n = [...new Set([...(th || []).filter(x => !del.includes(x)), ...add])]; if (!same(n, th)) { out[part][k] = n; changed = true; } continue;   // listes d'identifiants : fusion d'ensembles
          }
          conflicts.push({ key: k, mine: m, theirs: th, base: b }); continue;
        }
        if (m === undefined) delete out[part][k]; else out[part][k] = clone(m);
        if (!same(m, th)) changed = true;
      }
    }
    if (zoneOf(M.zone) !== zoneOf(B.zone) && zoneOf(M.zone) !== T.zone) { if (st.full) { out.zone = zoneOf(M.zone); changed = true; } else dropped.push('zone'); }
    return { t: out.t, a: out.a, zone: out.zone, conflicts, dropped, changed };
  }

  /** Lignes modifiées (ou nouvelles) d'un jour local par rapport aux états serveur connus (base par identifiant). */
  function changedRows(day, baseOf) {
    return (day.rows || []).filter(r => r && r.id && r.element).filter(r => { const b = baseOf(r.id); return !b || !same(strip(b), strip(r)); });
  }

  /**
   * Projection : documents serveur → jours locaux existants (même identifiant de jour, sinon même date et même type), jamais de doublon.
   * Une ligne modifiée localement et pas encore envoyée n'est pas écrasée (elle sera fusionnée à l'envoi).
   * days : jours locaux du projet ; pending(rowId) → vrai si la ligne a une modification locale non envoyée.
   * Renvoie { days: jours modifiés ou créés (copies), rows: n }.
   */
  function project(days, docs, { projectId, pending = () => false, makeId = null } = {}) {
    const byId = new Map(), byKey = new Map(), rowHome = new Map(), touched = new Map();
    for (const d of days || []) { if (!d || d.deleted) continue; byId.set(d.id, d); const k = d.date + '|' + (d.type || 'Ferraillage'); if (!byKey.has(k)) byKey.set(k, d); (d.rows || []).forEach(r => r && r.id && rowHome.set(String(r.id), d)); }
    const copy = d => { if (!touched.has(d.id)) touched.set(d.id, { ...d, rows: (d.rows || []).map(r => ({ ...r })) }); return touched.get(d.id); };
    let n = 0;
    for (const doc of docs || []) {
      if (!doc || !doc.id) continue;
      const id = String(doc.id), home = rowHome.get(id);
      if (home && pending(id)) continue;
      if (doc.deleted) { if (home) { const d = copy(home); d.rows = d.rows.filter(r => String(r.id) !== id); n++; } continue; }
      const row = join(doc);
      if (home) { const d = copy(home), i = d.rows.findIndex(r => String(r.id) === id); if (!same(strip(d.rows[i]), strip(row)) || d.rows[i].qcRev !== row.qcRev) { d.rows[i] = { ...d.rows[i], ...row }; n++; } continue; }
      let day = byId.get(doc.dayId) || byKey.get(doc.date + '|' + (doc.type || 'Ferraillage'));
      if (!day) { day = { id: doc.dayId || (makeId ? makeId() : 'qc' + doc.date + doc.type), projectId, date: doc.date, type: doc.type || 'Ferraillage', rows: [], qcProjected: true }; byId.set(day.id, day); byKey.set(doc.date + '|' + day.type, day); }
      const d = copy(day); d.rows.push(row); rowHome.set(id, day); n++;
    }
    return { days: [...touched.values()], rows: n };
  }

  /** Document complet à créer / écrire (horodatage serveur fourni par l'appelant). */
  function payload(day, merged, { uid, rev, ts, created }) {
    return { id: merged.id, dayId: day.id, date: day.date, type: day.type || 'Ferraillage', zone: zoneOf(merged.zone), t: merged.t, a: merged.a, rev, by: uid, at: ts,
      createdBy: created ? created.by : uid, createdAt: created ? created.at : ts, deleted: !!merged.deleted };
  }

  return { ADMIN_KEYS, ROLES, LEGACY, missionsToMap, stateOf, inZone, split, join, strip, mergeRow, changedRows, project, payload, same };
}));
