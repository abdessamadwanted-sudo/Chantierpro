/* SiteTeam — compteur d'usage Firestore (1.0.379) : mesure sans rien modifier.
 * Enveloppe passivement lectures, écritures, suppressions, écouteurs et erreurs « quota » du SDK ; chiffres du jour gardés
 * sur l'appareil (localStorage « st.fsMeter ») et affichés dans les réglages de synchronisation. Aucun appel réseau, aucune donnée envoyée. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.FsMeter = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const KEY = 'st.fsMeter';
  const today = () => new Date().toISOString().slice(0, 10);
  let m = null, timer = null, listeners = 0;
  const load = () => { try { const x = JSON.parse(root.localStorage.getItem(KEY) || 'null'); if (x && x.day === today()) return x; } catch (e) { /* neuf */ } return { day: today(), reads: 0, writes: 0, deletes: 0, listens: 0, snapshots: 0, errors: 0, quota: 0, byCol: {} }; };
  const save = () => { clearTimeout(timer); timer = setTimeout(() => { try { root.localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) { /* plein */ } }, 3000); };
  const cur = () => { if (!m || m.day !== today()) m = load(); return m; };
  const col = (ref) => { try { const p = (ref && (ref.path || (ref._query && ref._query.path && ref._query.path.canonicalString && ref._query.path.canonicalString()))) || ''; return String(p).split('/').filter((_, i) => i % 2 === 0).slice(-1)[0] || '?'; } catch (e) { return '?'; } };
  const bump = (k, n, c) => { const x = cur(); x[k] += n; if (c) x.byCol[c] = (x.byCol[c] || 0) + n; save(); };
  const isQuota = e => !!e && (String(e.code || '').split('/').pop() === 'resource-exhausted' || /quota exceeded|resource exhausted/i.test(String(e.message || e)));
  const fail = e => { const x = cur(); x.errors++; if (isQuota(e)) x.quota++; save(); };
  function wrap(proto, name, onOk) {
    if (!proto || typeof proto[name] !== 'function' || proto[name].__fsm) return;
    const orig = proto[name];
    proto[name] = function () {
      let r; try { r = orig.apply(this, arguments); } catch (e) { fail(e); throw e; }
      if (r && typeof r.then === 'function') r.then(v => { try { onOk(this, v); } catch (e) { /* mesure seulement */ } return v; }, e => { try { fail(e); } catch (x) { /* ignore */ } }).catch(() => {});
      return r;
    };
    proto[name].__fsm = true;
  }
  function install(fs) {
    const F = fs || (root.firebase && root.firebase.firestore); if (!F) return false;
    const D = F.DocumentReference && F.DocumentReference.prototype, Q = F.Query && F.Query.prototype, B = F.WriteBatch && F.WriteBatch.prototype;
    wrap(D, 'get', (t) => bump('reads', 1, col(t)));
    wrap(Q, 'get', (t, snap) => bump('reads', Math.max(1, (snap && snap.size) || 0), col(t)));
    wrap(D, 'set', (t) => bump('writes', 1, col(t))); wrap(D, 'update', (t) => bump('writes', 1, col(t))); wrap(D, 'delete', (t) => bump('deletes', 1, col(t)));
    if (B) { for (const n of ['set', 'update', 'delete']) { const o = B[n]; if (typeof o === 'function' && !o.__fsm) { B[n] = function (ref) { this.__fsmOps = (this.__fsmOps || 0) + 1; this.__fsmDel = (this.__fsmDel || 0) + (n === 'delete' ? 1 : 0); return o.apply(this, arguments); }; B[n].__fsm = true; } } wrap(B, 'commit', (t) => { const ops = t.__fsmOps || 0, del = t.__fsmDel || 0; bump('writes', ops - del); bump('deletes', del); t.__fsmOps = 0; t.__fsmDel = 0; }); }
    for (const P of [D, Q]) if (P && typeof P.onSnapshot === 'function' && !P.onSnapshot.__fsm) { const o = P.onSnapshot; P.onSnapshot = function () { bump('listens', 1, col(this)); listeners++; const args = Array.from(arguments); const i = args.findIndex(a => typeof a === 'function' || (a && typeof a.next === 'function')); if (i >= 0) { const cb = typeof args[i] === 'function' ? args[i] : args[i].next.bind(args[i]); const wrapped = (snap) => { try { bump('snapshots', 1); bump('reads', Math.max(1, (snap && snap.docChanges ? snap.docChanges().length : 1)), col(this)); } catch (e) { /* mesure */ } return cb(snap); }; if (typeof args[i] === 'function') args[i] = wrapped; else args[i] = Object.assign({}, args[i], { next: wrapped }); } const un = o.apply(this, args); return typeof un === 'function' ? function () { listeners = Math.max(0, listeners - 1); return un.apply(this, arguments); } : un; }; P.onSnapshot.__fsm = true; }
    return true;
  }
  const snapshot = () => { const x = cur(); const top = Object.entries(x.byCol).sort((a, b) => b[1] - a[1]).slice(0, 5); return { ...x, activeListeners: listeners, top }; };
  const line = () => { const s = snapshot(); return `Aujourd’hui : ${s.reads} lectures · ${s.writes} écritures · ${s.deletes} suppressions · ${s.activeListeners} écouteur(s) actif(s)${s.quota ? ` · ${s.quota} refus « quota »` : ''}`; };
  const reset = () => { m = { day: today(), reads: 0, writes: 0, deletes: 0, listens: 0, snapshots: 0, errors: 0, quota: 0, byCol: {} }; try { root.localStorage.removeItem(KEY); } catch (e) {} };
  return { install, snapshot, line, reset, isQuota, _fail: fail };
});
