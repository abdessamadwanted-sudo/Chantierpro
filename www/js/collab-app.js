// SiteTeam — Quality Collaboration : couche application (stockage local, conflits, périmètre, panneau).
// Le moteur de fusion pur est dans collab.js ; ici : état de base de la fusion (IndexedDB), journal des opérations,
// conflits à résoudre, quarantaine, migration des identifiants de ligne, et le panneau « Collaboration ».
// Tout est local à l'appareil (jamais synchronisé) et isolé par compte (uid) et organisation (cid).
const CollabApp = (() => {
  const FLAG = 'st.collab', STORES = new Set(['receptions']), KEEP_OPS = 150;
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }, del(k) { try { localStorage.removeItem(k); } catch (e) {} } };
  const enabled = () => ls.get(FLAG) !== '0';                    // interrupteur de retour arrière : « 0 » = ancien envoi (sans fusion)
  const setEnabled = on => ls.set(FLAG, on ? '1' : '0');
  const handles = s => STORES.has(s);
  const who = () => ({ cid: (typeof Team !== 'undefined' && Team.cid && Team.cid()) || '', uid: (typeof Team !== 'undefined' && Team.uid && Team.uid()) || '' });
  const bkey = (cid, pid, store, id) => [cid, pid, store, id].join('|');
  const strip = r => { const { updatedAt, ...rest } = r || {}; return rest; };
  const C = () => (typeof window !== 'undefined' ? window.Collab : null);

  async function baseGet(k) { const b = await DB.get('collab_base', k); return b ? b.data : null; }
  async function baseSet(k, meta, data) { await DB.putRaw('collab_base', { id: k, ...meta, data, at: Date.now() }); }

  async function journal(entry) {
    await DB.putRaw('collab_ops', { kind: 'op', at: Date.now(), ...entry });
    const all = (await DB.all('collab_ops')).filter(o => o.kind === 'op' && o.cid === entry.cid && o.uid === entry.uid).sort((a, b) => b.at - a.at);
    for (const o of all.slice(KEEP_OPS)) await DB.delRaw('collab_ops', o.id);
  }
  const takeMotif = k => { const m = ls.get('collab.motif.' + k); if (m) ls.del('collab.motif.' + k); return m || ''; };

  // Envoi d'une réception : transaction + fusion à trois voies (Team.push fournit les références Firestore).
  async function push(rec, env) {
    const col = C(), { cid, uid } = env, store = rec._store, { _store, ...clean } = rec;
    const k = bkey(cid, clean.projectId, store, clean.id);
    const base = await baseGet(k);
    col.normalizeRows(clean);                                                   // identifiants de ligne déterministes avant l'envoi
    const ctx = { scope: cid + '|' + uid, store, pid: clean.projectId, uid, base, ts: env.ts, now: Date.now, motif: takeMotif(k), auditBase: env.auditBase };
    let res;
    try { res = await col.withRetry(() => col.pushRecord(env.fs, { doc: env.doc, audit: env.audit }, clean, ctx), { tries: 4 }); }
    catch (e) {
      await journal({ id: 'e_' + k + '_' + clean.updatedAt, cid, uid, pid: clean.projectId, store, rid: clean.id, state: col.contended(e) ? 'contention' : 'error', msg: String((e && e.message) || e).slice(0, 160) });
      if (col.contended(e)) { const err = new Error('Enregistrement très sollicité par d\'autres appareils : envoi repris à la prochaine synchronisation (rien n\'est perdu)'); err.code = 'aborted'; throw err; }
      throw e;
    }
    const meta = { cid, uid, pid: clean.projectId, store, rid: clean.id };
    if (res.status === 'duplicate') { await journal({ id: res.id, ...meta, state: 'duplicate' }); return res; }
    if (res.status === 'merged') {
      // appliquer la fusion localement seulement si l'enregistrement n'a pas bougé pendant l'envoi ; sinon la base reste ancienne
      const cur = await DB.get(store, clean.id);
      if (cur && cur.updatedAt === rec.updatedAt) { await DB.putRaw(store, res.merged); await baseSet(k, meta, res.data); }
    } else await baseSet(k, meta, res.data);
    for (const c of res.conflicts) await saveConflict(meta, clean, c);
    await journal({ id: res.id, ...meta, state: res.status === 'unchanged' ? 'synced' : res.status, conflicts: res.conflicts.length });
    return res;
  }

  const FIELD_FR = { status: 'Statut', obs: 'Observation', element: 'Élément', zone: 'Zone', niv: 'Niveau', classe: 'Classe', resp: 'Responsable', repFrom: 'Reporté du', photoIds: 'Photos', retourIds: 'Retours', croquisId: 'Croquis', topoFiles: 'Topo', laboFiles: 'Laboratoire', listingFiles: 'Listing', pvIds: 'PV', pvRecu: 'PV reçu', ctl: 'Contrôle', report: 'Report', reserve: 'Réserve' };
  const label = (rec, path) => {
    const row = path[0] === 'rows' ? (rec.rows || []).find(r => String(r.id) === String(path[1])) : null;
    return { where: row ? [row.zone && 'Zone ' + row.zone, row.niv, row.element].filter(Boolean).join(' · ') : 'Jour', field: path.slice(row ? 2 : 0).map(x => FIELD_FR[x] || x).join(' › ') };
  };
  async function saveConflict(meta, rec, c) {
    const id = 'cf_' + C().hash([meta.cid, meta.rid, JSON.stringify(c.path), JSON.stringify(c.mine), JSON.stringify(c.theirs)].join('|'));
    if (await DB.get('collab_ops', id)) return;
    await DB.putRaw('collab_ops', { id, kind: 'conflict', state: 'conflict', ...meta, path: c.path, mine: c.mine, theirs: c.theirs, base: c.base, ...label(rec, c.path), day: rec.date || '', type: rec.type || '', at: Date.now() });
  }

  // Réception d'un enregistrement distant alors qu'une modification locale n'est pas encore envoyée : fusionner, ne pas écraser.
  async function pullGuard(store, rec, raw) {
    if (!enabled() || !handles(store)) return false;
    const { cid, uid } = who(); if (!cid) return false;
    const col = C(), k = bkey(cid, rec.projectId, store, rec.id);
    const [local, base] = await Promise.all([DB.get(store, rec.id), baseGet(k)]);
    if (!local || !base) return false;                                      // pas de base : comportement historique
    const bRec = JSON.parse(base);
    if (col.same(strip(local), strip(bRec))) return false;                  // rien en attente localement : application normale
    const meta = { cid, uid, pid: rec.projectId, store, rid: rec.id };
    if (col.same(strip(local), strip(rec))) { await baseSet(k, meta, raw); return true; }
    if (raw === base) return true;                                          // le serveur n'a rien de neuf : conserver le local
    const r = col.merge3(bRec, local, rec);
    r.merged.updatedAt = Math.max(r.merged.updatedAt, Date.now());          // à renvoyer à la prochaine synchronisation
    await DB.putRaw(store, r.merged); await baseSet(k, meta, raw);
    for (const c of r.conflicts) await saveConflict(meta, r.merged, c);
    return true;
  }
  async function pulled(store, rec, raw) {
    if (!enabled() || !handles(store)) return;
    const { cid, uid } = who(); if (!cid) return;
    const local = await DB.get(store, rec.id);
    if (local && C().same(strip(local), strip(rec))) await baseSet(bkey(cid, rec.projectId, store, rec.id), { cid, uid, pid: rec.projectId, store, rid: rec.id }, raw);
  }

  // Droits retirés / projet hors périmètre au moment du rejeu : l'envoi est refusé, le brouillon reste sur l'appareil.
  async function quarantine(rec, cid, uid) {
    await journal({ id: 'q_' + rec.id + '_' + rec.updatedAt, cid, uid, pid: rec.projectId, store: rec._store, rid: rec.id, state: 'quarantine' });
  }
  // Retrait d'accès ou changement d'espace : plus d'état de fusion pour cet espace (les brouillons restent, rien n'est envoyé).
  async function purge(cid) {
    for (const b of await DB.all('collab_base')) if (!cid || b.cid === cid) await DB.delRaw('collab_base', b.id);
  }

  async function conflicts() { const { cid, uid } = who(); return (await DB.all('collab_ops')).filter(o => o.kind === 'conflict' && o.state === 'conflict' && o.cid === cid && o.uid === uid).sort((a, b) => b.at - a.at); }
  async function ops() { const { cid, uid } = who(); return (await DB.all('collab_ops')).filter(o => o.kind === 'op' && o.cid === cid && o.uid === uid).sort((a, b) => b.at - a.at); }
  // « Garder la valeur actuelle » ou « soumettre ma correction » (motif obligatoire, tracé dans le journal d'audit)
  async function resolve(id, mode, motif = '') {
    const c = await DB.get('collab_ops', id); if (!c) return false;
    if (mode === 'mine') {
      if (!String(motif).trim()) throw new Error('Motif obligatoire pour soumettre une correction');
      const rec = await DB.get(c.store, c.rid); if (!rec) throw new Error('Enregistrement introuvable');
      C().setPath(rec, c.path, c.mine); rec.updatedAt = Math.max(Date.now(), (rec.updatedAt || 0) + 1);
      await DB.putRaw(c.store, rec);
      ls.set('collab.motif.' + bkey(c.cid, c.pid, c.store, c.rid), String(motif).trim().slice(0, 200));
    }
    await DB.delRaw('collab_ops', id);
    return true;
  }

  // Migration des identifiants de ligne : à blanc (dry-run) puis application ; additive, idempotente, sans toucher updatedAt
  async function migrate(dry = true) {
    const col = C(), out = { jours: 0, lignesSansId: 0, doublons: 0, appliques: 0 };
    for (const day of await DB.all('receptions')) {
      const copy = JSON.parse(JSON.stringify(day)), a = col.ensureRowIds(copy), b = col.dedupeRowIds(copy);
      if (!a && !b) continue; out.jours++; out.lignesSansId += a; out.doublons += b;
      if (!dry) { await DB.putRaw('receptions', copy); out.appliques++; }
    }
    return out;
  }

  async function pending() {
    let since = 0; try { since = JSON.parse(ls.get('sync.pushAt') || '0') || 0; } catch (e) {}
    return (await DB.all('receptions')).filter(r => (r.updatedAt || 0) > since).length;
  }
  async function summary() {
    const [cf, op, pe] = await Promise.all([conflicts(), ops(), pending()]);
    return { enabled: enabled(), conflicts: cf.length, pending: pe, quarantine: op.filter(o => o.state === 'quarantine').length, errors: op.filter(o => o.state === 'error' || o.state === 'contention').length, last: op[0] || null };
  }

  // ---------------------------------------------------------------- panneau « Collaboration »
  const REC_ROLES = [['', 'Aucune mission'], ['terrain', 'Technicien terrain'], ['administratif', 'Administratif'], ['resp_terrain', 'Responsable terrain'], ['resp_admin', 'Responsable administratif'], ['lecteur', 'Lecteur'], ['admin', 'Administrateur']];
  const isAdmin = () => typeof Team !== 'undefined' && Team.isAdmin && Team.isAdmin();
  const stateOf = (r, k) => (typeof QD !== 'undefined' && QD.docState ? QD.docState(r, k) : 'todo');
  const ICO = { ok: '✅', reserve: '⚠️', pending: '⏳', progress: '🔄' };
  const zonesOf = txt => String(txt || '').split(/[,;]+/).map(x => x.trim()).filter(Boolean);

  async function open(project) {
    const col = C(), me = who();
    const days = (await DB.byProject('receptions', project.id)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const miss = col.missions(project, me.uid);
    const zones = miss.length && miss.every(m => m.zones) ? [...new Set(miss.flatMap(m => m.zones))] : null;   // null = tout le projet
    let tab = ls.get('collab.tab') || 'mine';
    const sh = sheet('<div class="collab-body"></div>', { title: 'Collaboration' });
    const body = $('.collab-body', sh.el);
    const tabs = [['mine', 'Mes ouvrages'], ['todo', 'À compléter'], ['conf', 'Conflits'], ['team', 'Missions'], ['hist', 'Historique'], ['sync', 'Synchro']];
    async function render() {
      const sm = await summary();
      const head = `<div class="collab-tabs">${tabs.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-tab="${k}">${l}${k === 'conf' && sm.conflicts ? ` <b class="cf">${sm.conflicts}</b>` : ''}</button>`).join('')}</div>`;
      let html = '';
      if (tab === 'mine') html = mine(days, miss, zones);
      else if (tab === 'todo') html = todoList(days, zones);
      else if (tab === 'conf') html = confList(await conflicts());
      else if (tab === 'team') html = teamTab(project);
      else if (tab === 'hist') html = histTab(days);
      else html = await syncTab(sm);
      body.innerHTML = head + `<div class="collab-pane">${html}</div>`;
      $$('[data-tab]', body).forEach(b => b.onclick = () => { tab = b.dataset.tab; ls.set('collab.tab', tab); render(); });
      wire();
    }
    function mine(days, miss, zones) {
      const rows = [];
      for (const d of days) for (const r of d.rows || []) if (r.element && (!zones || zones.includes(String(r.zone || '')))) rows.push({ d, r });
      const note = !miss.length ? '<p class="muted">Aucune mission collaborative n\'est définie pour vous : vous voyez tout le projet selon vos droits habituels (onglet « Missions »).</p>'
        : `<p class="muted">Vos missions : ${miss.map(m => esc((REC_ROLES.find(x => x[0] === m.role) || [0, m.role])[1] + (m.zones ? ' · zones ' + m.zones.join(', ') : ' · tout le projet'))).join(' ; ')}</p>`;
      const list = rows.slice(0, 80).map(({ d, r }) => { const c = col.completeness(d, r, project.docMatrix, stateOf);
        return `<button class="collab-row" data-day="${esc(d.id)}"><span>${ICO[r.status] || '⏳'}</span><b>${esc([r.zone && 'Z' + r.zone, r.niv, r.element].filter(Boolean).join(' · '))}</b><i>${esc(d.type)} · ${esc(d.date)}</i><em>${c.percent == null ? 'N/A' : c.accepted + '/' + c.required}</em></button>`; }).join('');
      return note + (list || '<p class="muted">Aucun ouvrage dans votre périmètre.</p>') + (rows.length > 80 ? `<p class="muted">${rows.length - 80} autres… affinez par zone.</p>` : '');
    }
    function todoList(days, zones) {
      const t = col.todo(days, project.docMatrix, stateOf, zones), names = { pv: 'PV', topo: 'Topo', impl: 'Implantation', labo: 'Laboratoire', listing: 'Listing' };
      if (!t.length) return '<p class="muted">Rien à compléter : toutes les pièces requises sont reçues et contrôlées (ou non applicables).</p>';
      return `<p class="muted">${t.length} pièce(s) à compléter ou à contrôler — une seule ligne par ouvrage et par pièce.</p>` + t.slice(0, 120).map(x => `<button class="collab-row" data-day="${esc(x.dayId)}"><span>📎</span><b>${esc([x.zone && 'Z' + x.zone, x.niv, x.element].filter(Boolean).join(' · '))}</b><i>${esc(names[x.doc] || x.doc)}</i><em>${esc(x.date)}</em></button>`).join('');
    }
    function confList(list) {
      if (!list.length) return '<p class="muted">Aucun conflit. Les modifications de champs différents se fusionnent automatiquement.</p>';
      return `<p class="muted">Même champ modifié par deux personnes : la valeur actuelle est conservée, la vôtre est mise de côté jusqu'à votre décision.</p>` + list.map(c => `<div class="collab-cf" data-cf="${esc(c.id)}"><b>${esc(c.where)}</b> <i>${esc(c.field)} · ${esc(c.type)} ${esc(c.day)}</i>
        <div class="cmp"><span>Valeur actuelle<br><b>${esc(show(c.theirs))}</b></span><span>Ma valeur<br><b>${esc(show(c.mine))}</b></span></div>
        <input placeholder="Motif (obligatoire pour soumettre ma correction)" data-motif><div class="btnrow"><button class="btn ghost small" data-keep>Garder l'actuelle</button><button class="btn small" data-mine>Soumettre ma correction</button></div></div>`).join('');
    }
    const show = v => v == null ? '—' : typeof v === 'object' ? JSON.stringify(v).slice(0, 60) : String(v).slice(0, 60);
    function teamTab(p) {
      const list = (p.affectations || []).filter(a => !a.fin), mem = (Team.members && Team.members()) || [], nm = u => (mem.find(m => m.uid === u) || {}).name || u;
      if (!list.length) return '<p class="muted">Aucune affectation sur ce projet. Créez l\'équipe dans « Équipe projet » (Business / Enterprise), puis définissez ici les missions et les zones.</p>';
      return `<p class="muted">Mission et zones de chaque membre (zones séparées par des virgules ; vide = tout le projet). Le droit d'accès des modules reste celui de l'organisation.${isAdmin() ? '' : ' Lecture seule : réservé à l\'administrateur.'}</p>` + list.map(a => `<div class="collab-m" data-aff="${esc(a.id)}"><b>${esc(nm(a.uid))}</b> <i>${esc(a.role || '')}</i>
        <select data-role ${isAdmin() ? '' : 'disabled'}>${REC_ROLES.map(([v, l]) => `<option value="${v}" ${(a.collab || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <input data-zones value="${esc((a.zones || []).join(', '))}" placeholder="Zones (ex. 1, 2, 3)" ${isAdmin() ? '' : 'disabled'}>${isAdmin() ? `<button class="btn ghost small" data-xfer>Transférer…</button>` : ''}</div>`).join('') + (isAdmin() ? '<div class="btnrow"><button class="btn" data-savem>Enregistrer les missions</button></div>' : '');
    }
    function histTab(days) {
      const ev = [];
      for (const d of days) for (const r of d.rows || []) { for (const h of r.stHist || []) ev.push({ at: h.at, by: h.by, t: `${[r.zone && 'Z' + r.zone, r.niv, r.element].filter(Boolean).join(' · ')} : statut ${h.from || '—'} → ${h.to}${h.note ? ' (' + h.note + ')' : ''}` }); for (const h of r.ctlHist || []) ev.push({ at: h.at, by: h.by, t: `${r.element} : pièce ${h.k || ''} ${h.from || ''} → ${h.to || h.state || ''}${h.note ? ' (' + h.note + ')' : ''}` }); }
      ev.sort((a, b) => (b.at || 0) - (a.at || 0));
      return (ev.length ? ev.slice(0, 60).map(e => `<div class="collab-h"><i>${e.at ? new Date(e.at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''}</i> ${esc(e.t)}</div>`).join('') : '<p class="muted">Aucun historique de statut ou de contrôle sur ce projet.</p>')
        + (isAdmin() ? '<div class="btnrow"><button class="btn ghost small" data-audit>Journal serveur (30 dernières modifications)</button></div><div data-auditbox></div>' : '');
    }
    async function syncTab(sm) {
      const mig = await migrate(true), q = (typeof FsMeter !== 'undefined' && FsMeter.line) ? FsMeter.line() : '';
      return `<div class="collab-s"><p><b>${sm.pending}</b> modification(s) en attente d'envoi · <b>${sm.conflicts}</b> conflit(s) · <b>${sm.quarantine}</b> en quarantaine · <b>${sm.errors}</b> envoi(s) différé(s)</p>
        <p class="muted">${esc(q)}</p>
        <label class="collab-sw"><input type="checkbox" data-flag ${sm.enabled ? 'checked' : ''}> Fusion par champ (recommandé). Décoché = ancien envoi, sans fusion.</label>
        <p class="muted">Identifiants de ligne : ${mig.jours ? `${mig.lignesSansId} ligne(s) sans identifiant et ${mig.doublons} doublon(s) dans ${mig.jours} jour(s) (migration additive, sans perte)` : 'tous présents, rien à migrer'}.</p>
        ${mig.jours ? '<div class="btnrow"><button class="btn ghost small" data-mig>Appliquer la migration</button></div>' : ''}</div>`;
    }
    function wire() {
      $$('[data-day]', body).forEach(b => b.onclick = () => { const d = days.find(x => x.id === b.dataset.day); if (d && typeof openReceptionDay === 'function') { sh.close(); openReceptionDay(d); } });
      $$('[data-cf]', body).forEach(box => { const id = box.dataset.cf;
        ($('[data-keep]', box) || {}).onclick = async () => { await resolve(id, 'keep'); toast('Valeur actuelle conservée'); render(); };
        ($('[data-mine]', box) || {}).onclick = async () => { try { await resolve(id, 'mine', $('[data-motif]', box).value); toast('Correction enregistrée, envoi à la prochaine synchro'); if (typeof Sync !== 'undefined' && Sync.run) Sync.run({ quiet: true }); render(); } catch (e) { toast(e.message); } }; });
      ($('[data-savem]', body) || {}).onclick = async () => {
        const list = (project.affectations || []).map(a => { const box = $(`[data-aff="${a.id}"]`, body); if (!box || a.fin) return a; const role = $('[data-role]', box).value, zs = zonesOf($('[data-zones]', box).value);
          const n = { ...a }; if (role) n.collab = role; else delete n.collab; if (zs.length) n.zones = zs; else delete n.zones; return n; });
        try { await Team.saveAffectations(project, list, 'collab_missions', me.uid); toast('Missions enregistrées'); sh.close(); open(project); } catch (e) { toast(e.message || 'Enregistrement impossible'); } };
      $$('[data-xfer]', body).forEach(b => b.onclick = async () => {
        const aff = (project.affectations || []).find(a => a.id === b.closest('[data-aff]').dataset.aff), mem = ((Team.members && Team.members()) || []).filter(m => m.uid !== aff.uid);
        const res = await formSheet('Transférer les zones', [{ name: 'to', label: 'Vers', type: 'select', options: mem.map(m => ({ value: m.uid, label: m.name || m.email || m.uid })) }, { name: 'motif', label: 'Motif (passation, remplacement…)' }], { okLabel: 'Transférer' });
        if (!res || !res.to) return; const today = new Date().toISOString().slice(0, 10);
        const list = (project.affectations || []).map(a => a.id === aff.id ? { ...a, fin: today } : a); list.push({ id: DB.uid(), uid: res.to, role: aff.role, collab: aff.collab, zones: aff.zones, debut: today, fin: null, de: aff.uid, motif: res.motif || '' });
        try { await Team.saveAffectations(project, list, 'collab_transfert', res.to); toast('Zones transférées — l\'historique et les données restent sur le projet'); sh.close(); open(project); } catch (e) { toast(e.message || 'Transfert impossible'); } });
      ($('[data-flag]', body) || {}).onchange = e => { setEnabled(e.target.checked); toast(e.target.checked ? 'Fusion par champ activée' : 'Ancien envoi rétabli'); render(); };
      ($('[data-mig]', body) || {}).onclick = async () => { const r = await migrate(false); toast(`${r.appliques} jour(s) migré(s)`); render(); };
      ($('[data-audit]', body) || {}).onclick = async () => {
        const box = $('[data-auditbox]', body); box.innerHTML = '<p class="muted">Chargement…</p>';
        try { const q = await Team.auditRead(project.id, 30); box.innerHTML = q.length ? q.map(a => `<div class="collab-h"><i>${a.srv ? new Date(a.srv).toLocaleString('fr-FR') : ''}</i> ${esc(a.byName || a.by)} · ${esc(a.t || a.rid)} — ${(a.fields || []).map(f => esc(f.path + ' : ' + f.before + ' → ' + f.after)).join(' ; ') || esc(a.act || '')}${a.motif ? ' · motif : ' + esc(a.motif) : ''}</div>`).join('') : '<p class="muted">Aucune entrée.</p>'; }
        catch (e) { box.innerHTML = `<p class="muted">Lecture refusée ou indisponible (${esc(e.code || e.message || '')}).</p>`; } };
    }
    await render();
  }

  return { enabled, setEnabled, handles, push, pullGuard, pulled, quarantine, purge, conflicts, ops, resolve, migrate, pending, summary, open, _bkey: bkey };
})();
