// SiteTeam — Quality Collaboration : fusion par champ, opérations idempotentes, conflits explicites, périmètre.
// UMD : testable dans Node (require) et utilisable dans l'application (global « Collab »).
//
// Pourquoi : la synchronisation historique réécrivait l'enregistrement entier (par exemple un jour de réception avec toutes
// ses lignes) sans lire le serveur : le dernier appareil qui envoie écrasait les modifications des autres.
// Ici, chaque envoi relit l'enregistrement distant dans une transaction et fusionne à trois voies (base, local, distant) :
//   - champs différents  → tout est conservé ;
//   - même champ modifié des deux côtés → conflit explicite (valeur actuelle gardée, la valeur de l'autre est mise de côté) ;
//   - listes d'identifiants (photos, pièces) → fusion d'ensembles (ajouts des deux côtés conservés) ;
//   - lignes (rows[]) → fusion par identifiant stable, jamais par position.
// Aucune règle Firestore n'est modifiée : l'enregistrement reste le même document ; seule la façon de l'écrire change.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Collab = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const IGNORED = new Set(['updatedAt']);          // bookkeeping : recalculé à la fin
  const KEYED = new Set(['rows']);                 // listes d'objets identifiés par `id`
const ATOMIC = new Set(['report', 'reserve']);   // objets modifiés d'un bloc (motif + date + auteur…) : jamais fusionnés champ par champ
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const isPrim = v => v === null || ['string', 'number', 'boolean'].includes(typeof v);

  function canon(v) {
    if (Array.isArray(v)) return v.map(canon);
    if (isObj(v)) { const o = {}; for (const k of Object.keys(v).sort()) if (v[k] !== undefined) o[k] = canon(v[k]); return o; }
    return v;
  }
  const same = (a, b) => JSON.stringify(canon(a === undefined ? null : a)) === JSON.stringify(canon(b === undefined ? null : b));
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));

  // Empreinte stable (cyrb53) : suffisante pour dédupliquer des opérations, pas une garantie cryptographique.
  function hash(str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }

  // ---------------------------------------------------------------- fusion à trois voies
  // ctx = { conflicts:[], notes:[], noBase:boolean, newer:'local'|'remote' }
  function mergeValue(b, l, r, path, ctx) {
    if (same(l, r)) return clone(l);
    if (same(l, b)) return clone(r);
    if (same(r, b)) return clone(l);
    const key = path[path.length - 1];
    const atomic = ATOMIC.has(key) || path[path.length - 2] === 'ctl' || path[path.length - 2] === 'coll' || path[path.length - 2] === 'docMeta' || path[path.length - 2] === 'prelev' || path[path.length - 2] === 'livr';   // chaque contrôle (ctl[k]) est un tout : état + empreinte + auteur
    if (isObj(l) && isObj(r) && !atomic) {
      const out = {};
      const keys = new Set([...Object.keys(l), ...Object.keys(r)]);
      for (const k of keys) {
        if (path.length === 0 && IGNORED.has(k)) continue;
        const v = mergeValue(isObj(b) ? b[k] : undefined, l[k], r[k], path.concat(k), ctx);
        if (v !== undefined) out[k] = v;
      }
      return out;
    }
    if (Array.isArray(l) && Array.isArray(r)) {
      const bb = Array.isArray(b) ? b : [];
      if (KEYED.has(key) && [...l, ...r].every(x => isObj(x) && x.id != null)) return mergeKeyed(bb, l, r, path, ctx);
      if ([...l, ...r, ...bb].every(isPrim)) return mergeSet(bb, l, r);
      if ([...l, ...r, ...bb].every(x => isObj(x) && x.id != null)) return mergeKeyed(bb, l, r, path, ctx);
      return mergeUnion(bb, l, r);
    }
    // scalaires (ou types incompatibles) modifiés des deux côtés
    if (ctx.noBase) return clone(ctx.newer === 'local' ? l : r);   // sans base : même comportement qu'avant (le plus récent gagne)
    ctx.conflicts.push({ path: path.slice(), base: clone(b), mine: clone(l), theirs: clone(r) });
    return clone(r);                                              // la valeur actuelle est gardée, la mienne est mise de côté
  }

  // ensembles de valeurs primitives : ajouts des deux côtés conservés, suppression appliquée si l'un des deux l'a faite
  function mergeSet(b, l, r) {
    const removed = new Set([...b.filter(x => !l.includes(x)), ...b.filter(x => !r.includes(x))]);
    const out = [];
    for (const x of [...r, ...l]) if (!removed.has(x) && !out.includes(x)) out.push(x);
    return out;
  }
  // listes d'objets sans identifiant (historiques) : union des entrées distinctes, ordre d'origine préservé
  function mergeUnion(b, l, r) {
    const seen = new Set(), out = [];
    for (const x of [...r, ...l]) { const s = JSON.stringify(canon(x)); if (!seen.has(s)) { seen.add(s); out.push(clone(x)); } }
    return out;
  }
  function mergeKeyed(b, l, r, path, ctx) {
    const by = a => new Map(a.map(x => [String(x.id), x]));
    const B = by(b), L = by(l), R = by(r);
    const ids = [];
    for (const x of [...r, ...l]) { const id = String(x.id); if (!ids.includes(id)) ids.push(id); }
    const out = [];
    for (const id of ids) {
      const bb = B.get(id), ll = L.get(id), rr = R.get(id);
      if (ll && rr) { out.push(mergeValue(bb, ll, rr, path.concat(id), ctx)); continue; }
      const only = ll || rr, mineSide = !!ll;
      if (!bb) { out.push(clone(only)); continue; }                      // ajout d'un seul côté
      if (same(only, bb)) { ctx.notes.push({ path: path.concat(id), kind: 'supprimé' + (mineSide ? ' par l\'autre' : ' ici') }); continue; }  // suppression d'un côté, l'autre n'a pas touché
      ctx.notes.push({ path: path.concat(id), kind: 'modifié_et_supprimé' });
      out.push(clone(only));                                             // modification contre suppression : la modification est conservée
    }
    return out;
  }

  // base : dernier état commun connu (ou null) ; local : mon état ; remote : état actuellement sur le serveur
  function merge3(base, local, remote) {
    const noBase = !base;
    base = base && normalizeRows(clone(base)); local = normalizeRows(clone(local)); remote = normalizeRows(clone(remote));   // lignes historiques sans id : même id partout
    const ctx = { conflicts: [], notes: [], noBase, newer: (local.updatedAt || 0) >= (remote.updatedAt || 0) ? 'local' : 'remote' };
    const merged = mergeValue(base || undefined, local, remote, [], ctx);
    merged.updatedAt = Math.max(local.updatedAt || 0, remote.updatedAt || 0, base ? base.updatedAt || 0 : 0);
    const changed = !same(withoutStamp(merged), withoutStamp(remote));
    return { merged, conflicts: ctx.conflicts, notes: ctx.notes, noBase, changed };
  }
  function withoutStamp(o) { if (!isObj(o)) return o; const { updatedAt, ...rest } = o; return rest; }

  // ---------------------------------------------------------------- diff minimisé (audit)
  function pathLabel(path) { return path.map((p, i) => (i > 0 && path[0] === 'rows' && i === 1) ? '[' + String(p).slice(0, 8) + ']' : (i === 0 ? p : '.' + p)).join('').replace('.[', '['); }
  function short(v) { const s = typeof v === 'string' ? v : JSON.stringify(v === undefined ? null : v); return s.length > 80 ? s.slice(0, 77) + '…' : s; }
  function diff(before, after, limit = 12) {
    const out = [];
    (function walk(b, a, path) {
      if (out.length >= limit || same(b, a)) return;
      if (isObj(b) && isObj(a)) { for (const k of new Set([...Object.keys(b), ...Object.keys(a)])) { if (path.length === 0 && IGNORED.has(k)) continue; walk(b[k], a[k], path.concat(k)); } return; }
      if (Array.isArray(a) && Array.isArray(b) && [...a, ...b].every(x => isObj(x) && x.id != null) && KEYED.has(path[path.length - 1])) {
        const B = new Map(b.map(x => [String(x.id), x])), A = new Map(a.map(x => [String(x.id), x]));
        for (const id of new Set([...B.keys(), ...A.keys()])) { if (!B.has(id)) out.push({ path: pathLabel(path.concat(id)), before: null, after: 'ligne ajoutée' }); else if (!A.has(id)) out.push({ path: pathLabel(path.concat(id)), before: 'ligne', after: null }); else walk(B.get(id), A.get(id), path.concat(id)); }
        return;
      }
      out.push({ path: pathLabel(path), before: short(b), after: short(a) });
    })(before || {}, after || {}, []);
    return out.slice(0, limit);
  }

  // adresse d'un champ dans un enregistrement : ['rows', rowId, 'status']
  function getPath(rec, path) {
    let cur = rec;
    for (const p of path) { if (cur == null) return undefined; cur = Array.isArray(cur) ? cur.find(x => x && String(x.id) === String(p)) ?? cur[p] : cur[p]; }
    return cur;
  }
  function setPath(rec, path, value) {
    let cur = rec;
    for (let i = 0; i < path.length - 1; i++) {
      const p = path[i];
      let nx = Array.isArray(cur) ? (cur.find(x => x && String(x.id) === String(p)) ?? cur[p]) : cur[p];
      if (nx == null) { nx = {}; cur[p] = nx; }
      cur = nx;
    }
    cur[path[path.length - 1]] = value;
    return rec;
  }

  // ---------------------------------------------------------------- opérations idempotentes
  const opId = (scope, store, id, local, base) => 'op_' + hash([scope, store, id, JSON.stringify(canon(local)), base || ''].join('|'));
  const OPS_KEPT = 20;   // en production, des clés d'idempotence bornées (ici : les 20 dernières, portées par le document)

  // Envoi d'un enregistrement : lecture + fusion + écriture dans UNE transaction (jamais d'écriture aveugle).
  // fsx = { runTransaction } (Firestore compat ou double de test) ; refs = { doc, audit } ; ctx = { scope, uid, name, org, base (chaîne|null), ts(), now() }
  async function pushRecord(fsx, refs, rec, ctx) {
    const localStr = JSON.stringify(rec), baseStr = ctx.base || null;
    const id = opId(ctx.scope, ctx.store, rec.id, rec, baseStr);
    return fsx.runTransaction(async tx => {
      // une seule lecture par enregistrement : l'enregistrement et son audit sont écrits dans la même transaction (atomiques),
      // donc si l'identifiant d'opération figure déjà dans `ops`, l'audit correspondant existe aussi.
      const snap = await tx.get(refs.doc);
      const remoteDoc = snap.exists ? snap.data() : null;
      const ops = remoteDoc && Array.isArray(remoteDoc.ops) ? remoteDoc.ops : [];
      if (ops.includes(id)) return { status: 'duplicate', id };
      let merged = rec, conflicts = [], notes = [], status = 'applied', before = null, noBase = false;
      let remoteRec = null;
      if (remoteDoc && !remoteDoc.deleted && remoteDoc.data) { try { remoteRec = JSON.parse(remoteDoc.data); } catch (e) { remoteRec = null; } }
      if (remoteRec) {
        before = remoteRec;
        if (remoteDoc.data === baseStr || same(withoutStamp(remoteRec), withoutStamp(rec))) { merged = rec; }       // rien de neuf sur le serveur : écriture directe
        else {
          const r = merge3(baseStr ? JSON.parse(baseStr) : null, rec, remoteRec);
          merged = r.merged; conflicts = r.conflicts; notes = r.notes; noBase = r.noBase; status = 'merged';
          merged.updatedAt = Math.max(merged.updatedAt, ctx.now()) + 0;
        }
      }
      const data = JSON.stringify(merged);
      if (remoteDoc && remoteDoc.data === data) return { status: 'unchanged', id, merged, conflicts, notes, data };   // le serveur a déjà exactement cet état : ni écriture ni audit
      {
        tx.set(refs.doc, { ...(ctx.extra ? ctx.extra(merged) : {}), store: ctx.store, id: rec.id, projectId: rec.projectId || ctx.pid, kind: rec.kind || null, updatedAt: merged.updatedAt || ctx.now(),
          deleted: false, data, by: ctx.uid, srv: ctx.ts(), ops: [...ops, id].slice(-OPS_KEPT) });
      }
      {
        const fields = diff(before, merged);
        tx.set(refs.audit(id), { ...(ctx.auditBase || {}), op: id, rid: rec.id, store: ctx.store, act: before ? 'modif' : 'ajout', fields, conflicts: conflicts.length, merged: status === 'merged', noBase, motif: ctx.motif || '', by: ctx.uid, srv: ctx.ts() });
      }
      return { status, id, merged, conflicts, notes, data };
    });
  }

  // Contention : une transaction Firestore est rejouée 5 fois par le SDK puis échoue (« aborted »). On rejoue alors avec un recul
  // exponentiel borné + jitter ; si tout échoue, l'enregistrement reste « à envoyer » (rien n'est perdu, reprise à la prochaine synchro).
  const contended = e => !!e && (/aborted|contention|too much contention|transaction trop contest/i.test(String(e.code || '') + ' ' + String(e.message || '')));
  async function withRetry(fn, { tries = 6, base = 400, cap = 8000, sleep = ms => new Promise(r => setTimeout(r, ms)), rand = Math.random } = {}) {
    let last;
    for (let i = 0; i < tries; i++) {
      try { return await fn(); } catch (e) { if (!contended(e)) throw e; last = e; await sleep(Math.min(cap, base * 2 ** i) * (0.5 + rand())); }
    }
    throw last;
  }

  // ---------------------------------------------------------------- périmètre et permissions (politique pure)
  // Rôles métier de la collaboration. Un membre peut cumuler plusieurs missions (union explicite, limitée au projet).
  const ACTIONS = ['read', 'create', 'update', 'verify', 'export', 'archive'];
  const FIELDS_TERRAIN = ['element', 'zone', 'niv', 'partie', 'classe', 'status', 'repFrom', 'obs', 'resp', 'avec', 'photoIds', 'retourIds', 'anomIds', 'croquisId', 'report', 'reserve'];
  const FIELDS_ADMIN = ['pvIds', 'pvFiles', 'pvPdfId', 'topoFiles', 'implFiles', 'laboFiles', 'listingFiles', 'pvRecu', 'ctl', 'coll', 'collHist', 'docMeta', 'prelev', 'livr', 'livrHist', 'pvLivre', 'pvLivreAt'];
  const ROLE_RULES = {
    admin:        { actions: ACTIONS, fields: '*' },
    resp_terrain: { actions: ['read', 'create', 'update', 'verify', 'export'], fields: FIELDS_TERRAIN },
    resp_admin:   { actions: ['read', 'update', 'verify', 'export'], fields: FIELDS_ADMIN },
    terrain:      { actions: ['read', 'create', 'update', 'export'], fields: FIELDS_TERRAIN },
    administratif:{ actions: ['read', 'update', 'export'], fields: FIELDS_ADMIN },
    lecteur:      { actions: ['read', 'export'], fields: [] },
  };
  // missions actives d'un membre sur un projet à une date : [{role, zones:null|[…]}]
  function missions(project, uid, at = Date.now()) {
    const iso = new Date(at).toISOString().slice(0, 10);
    return ((project && project.affectations) || []).filter(a => a.uid === uid && (!a.debut || a.debut <= iso) && (!a.fin || a.fin > iso) && ROLE_RULES[a.collab || a.role])
      .map(a => ({ role: a.collab || a.role, zones: Array.isArray(a.zones) && a.zones.length ? a.zones.map(String) : null }));
  }
  // action sur un champ dans une zone : permis si AU MOINS une mission le permet (union), sinon refus par défaut
  function can(list, action, { field = null, zone = null } = {}) {
    return list.some(m => {
      const rule = ROLE_RULES[m.role]; if (!rule || !rule.actions.includes(action)) return false;
      if (m.zones && zone != null && !m.zones.includes(String(zone))) return false;
      if (m.zones && zone == null && action !== 'read') return false;
      if (field != null && rule.fields !== '*' && !rule.fields.includes(field)) return false;
      return true;
    });
  }
  const inPerimeter = (list, zone) => list.some(m => !m.zones || m.zones.includes(String(zone || '')));

  // ---------------------------------------------------------------- pièces requises et complétude (calcul dérivé, aucune écriture)
  const DEFAULT_MATRIX = { Ferraillage: ['pv', 'topo', 'listing'], 'Bétonnage': ['pv', 'labo', 'listing'] };
  function requiredDocs(day, row, matrix) {
    const m = matrix || DEFAULT_MATRIX, req = (m[day.type] || []).slice();
    return req.filter(k => !(row.exempt && row.exempt[k]));
  }
  const DOC_FIELD = { pv: 'pvFiles', topo: 'topoFiles', impl: 'implFiles', labo: 'laboFiles', listing: 'listingFiles' };
  function docCount(day, row, k) { const v = k === 'pv' ? ((row.pvFiles && row.pvFiles.length) ? row.pvFiles : (row.pvIds && row.pvIds.length) ? row.pvIds : day.pvIds || []) : row[DOC_FIELD[k]]; return Array.isArray(v) ? v.length : 0; }
  // accepté = pièce présente ET contrôlée sur la même empreinte (voir QD.docState) ; zéro exigence = non applicable (jamais 100 %)
  function completeness(day, row, matrix, stateOf) {
    // « non applicable » (posé par un contrôleur habilité) sort de l'exigence ; sinon seule une pièce contrôlée conforme compte
    const req = requiredDocs(day, row, matrix).filter(k => stateOf(row, k) !== 'na');
    if (!req.length) return { accepted: 0, required: 0, percent: null, missing: [] };
    const accepted = req.filter(k => stateOf(row, k) === 'ok'), missing = req.filter(k => stateOf(row, k) !== 'ok');
    return { accepted: accepted.length, required: req.length, percent: Math.round(100 * accepted.length / req.length), missing };
  }
  // dossiers à compléter pour le bureau administratif ; clé déterministe : une seule « tâche » par ouvrage et pièce, jamais de doublon
  function todo(days, matrix, stateOf, zones = null) {
    const out = [];
    for (const day of days) for (const row of day.rows || []) {
      if (!row.element || (zones && !zones.includes(String(row.zone || '')))) continue;
      for (const k of completeness(day, row, matrix, stateOf).missing) out.push({ key: hash([day.projectId, row.zone, row.niv, row.element, day.type, k].join('|')), dayId: day.id, rowId: row.id, zone: row.zone || '', niv: row.niv || '', element: row.element, type: day.type, doc: k, date: day.date });
    }
    const seen = new Set();
    return out.filter(t => (seen.has(t.key) ? false : seen.add(t.key)));
  }

  // ---------------------------------------------------------------- identifiants de ligne stables (migration additive)
  // Les lignes historiques sans identifiant reçoivent un identifiant DÉTERMINISTE (jour + zone + niveau + élément + n° d'occurrence) :
  // deux appareils qui migrent chacun de leur côté obtiennent le même identifiant, donc aucune ligne en double après fusion.
  const detId = (day, r, n, tag) => 'lg_' + hash([day.id || '', r.zone || '', r.niv || '', r.element || '', tag, n].join('|'));
  function ensureRowIds(day, makeId = null) {
    const seen = {}; let n = 0;
    for (const r of day.rows || []) {
      if (!r || (r.id != null && r.id !== '')) continue;
      const k = [r.zone, r.niv, r.element].join('|'); seen[k] = (seen[k] || 0) + 1;
      r.id = makeId ? makeId(r, seen[k]) : detId(day, r, seen[k], 'a'); n++;
    }
    return n;
  }
  // doublons d'identifiant dans un même jour : les exemplaires suivants sont renommés (sinon la fusion confondrait deux lignes)
  function dedupeRowIds(day, makeId = null) {
    const ids = new Set(); let n = 0, k = 0;
    for (const r of day.rows || []) { if (ids.has(String(r.id))) { k++; r.id = makeId ? makeId(r, k) : detId(day, r, k, 'd' + String(r.id)); n++; } ids.add(String(r.id)); }
    return n;
  }
  const normalizeRows = rec => { if (isObj(rec) && Array.isArray(rec.rows)) { ensureRowIds(rec); dedupeRowIds(rec); } return rec; };

  return { merge3, mergeValue, diff, getPath, setPath, same, canon, hash, opId, pushRecord, withRetry, contended, OPS_KEPT,
    missions, can, inPerimeter, ROLE_RULES, ACTIONS, FIELDS_TERRAIN, FIELDS_ADMIN,
    DEFAULT_MATRIX, requiredDocs, completeness, todo, docCount, ensureRowIds, dedupeRowIds, normalizeRows };
}));
