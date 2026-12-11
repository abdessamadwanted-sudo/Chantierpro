/* SiteTeam — contexte d'accès et projet actif (1.0.382, P0 « disparition du projet actif »).
 * Cause réelle (reproduite dans ci/access.test.mjs) : Team.projectIds() remplaçait en bloc S.projectTeams par le résultat de la dernière
 * lecture Firestore ; canProject() renvoyait alors false pour tout projet absent de ce résultat (lecture servie par le cache hors ligne,
 * erreur transitoire avalée, projet créé ici et pas encore envoyé, réponse arrivée en retard après un changement d'espace) et openProject()
 * / renderSection() renvoyaient aussitôt à l'accueil : le projet actif « disparaissait » alors que ses données étaient intactes dans IndexedDB.
 * Ce module sépare « erreur de transport » de « révocation confirmée », garde le dernier état connu par (environnement, uid, organisation),
 * ignore les réponses obsolètes (génération de contexte) et mémorise le projet actif pour le restaurer sans action manuelle.
 * Brique pure (navigateur + Node) : aucun accès réseau, stockage injecté. Aucun jeton ni contenu sensible dans les journaux. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Access = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const STATES = ['loading', 'ready', 'offline', 'syncing', 'transientError', 'accessRevoked'];
  const key = (env, uid, cid) => [env || 'app', uid || '-', cid || '-'].join('|');
  let gen = 0, curKey = '', state = 'loading';
  const ring = [];
  const log = (reason, o) => { ring.push({ at: Date.now(), reason, state, ...(o || {}) }); if (ring.length > 60) ring.shift(); };
  const setState = (s, reason) => { if (STATES.includes(s) && s !== state) { log('state:' + state + '>' + s + (reason ? ':' + reason : '')); state = s; } return state; };

  /** Démarre une lecture d'accès : renvoie un jeton ; toute réponse portant un jeton périmé (autre génération ou autre contexte) est ignorée. */
  const begin = (k) => { if (k !== curKey) { curKey = k; log('context-change'); } return { gen: ++gen, key: k }; };
  const valid = (t) => !!t && t.gen === gen && t.key === curKey;
  const stateNow = () => state;
  const history = () => ring.slice();

  /**
   * Réconciliation de la liste des projets accessibles.
   *  prev       : dernier état connu { pid: { teamEnabled, teamUids, srv?, local? } } (même contexte)
   *  fetched    : état lu sur le serveur
   *  ok         : true seulement si TOUTES les lectures sont des réponses serveur réussies (pas de cache, pas d'erreur)
   *  removed    : Set d'identifiants dont le retrait est CONFIRMÉ (permission-denied, document supprimé, retrait d'affectation)
   *  localIds   : Set des projets présents dans IndexedDB (créés ici, éventuellement pas encore envoyés)
   * Règles : une réponse non authentique ne retire jamais rien ; un projet créé ici et inconnu du serveur est conservé (« local ») ;
   * seul un retrait confirmé ou l'absence d'une liste serveur authentique d'un projet déjà vu sur le serveur le retire.
   */
  function reconcile({ prev, fetched, ok, removed, localIds }) {
    prev = prev || {}; fetched = fetched || {}; removed = removed || new Set(); localIds = localIds || new Set();
    const next = {}, kept = [], dropped = [];
    Object.keys(fetched).forEach(id => { next[id] = { ...fetched[id], srv: true }; });
    Object.keys(prev).forEach(id => {
      if (next[id]) return;
      if (removed.has(id)) { dropped.push(id); return; }
      const seenOnServer = !!prev[id].srv;
      if (ok && seenOnServer && !prev[id].local) { dropped.push(id); return; }     // liste serveur authentique sans ce projet : retrait
      next[id] = { ...prev[id], stale: !ok || undefined }; kept.push(id);          // sinon : conservé (erreur, cache, projet local)
    });
    localIds.forEach(id => { if (!next[id] && !removed.has(id)) { next[id] = { teamEnabled: false, teamUids: [], local: true }; kept.push(id); } });
    return { next, kept, dropped };
  }

  // ---------- projet actif : référence stable par (environnement, uid, organisation) ----------
  const akey = (k) => 'st.active.' + k;
  const setActive = (store, k, pid, section) => { try { store.setItem(akey(k), JSON.stringify({ pid, section: section || '', at: Date.now() })); } catch (e) {} };
  const getActive = (store, k) => { try { const v = JSON.parse(store.getItem(akey(k)) || 'null'); return v && v.pid ? v : null; } catch (e) { return null; } };
  const clearActive = (store, k) => { try { store.removeItem(akey(k)); } catch (e) {} };
  /** Déconnexion : efface toute référence de cet uid (aucune restauration automatique après logout). */
  const clearAll = (store, uid) => { try { const del = []; for (let i = 0; i < store.length; i++) { const n = store.key(i); if (n && n.startsWith('st.active.') && (n.split('|')[1] === uid || !uid)) del.push(n); } del.forEach(n => store.removeItem(n)); } catch (e) {} };
  /** Décision de restauration : la référence doit appartenir au contexte courant ET le projet doit être présent et autorisé. */
  function canRestore(ref, project, allowed, nowMs, maxAgeMs) {
    if (!ref || !project || project.id !== ref.pid) return { ok: false, why: 'absent' };
    if (project.deleted) return { ok: false, why: 'supprimé' };
    if (!allowed) return { ok: false, why: 'non-autorisé' };
    if (nowMs - ref.at > (maxAgeMs || 30 * 864e5)) return { ok: false, why: 'périmé' };
    return { ok: true };
  }
  return { STATES, key, begin, valid, stateNow, setState, history, log, reconcile, setActive, getActive, clearActive, clearAll, canRestore };
});
