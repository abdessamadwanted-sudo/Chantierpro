// Service Qualité · Espaces (1.0.395) : Organigramme → postes → espaces nominatifs → invitation → suivi commun.
// Source unique : l'organigramme du projet (project.team, synchronisé). Aucune liste d'exemples : les groupes
// Administratif / Terrain / Responsables sont calculés depuis les postes réels ; une personne qui occupe plusieurs postes
// apparaît dans chaque vue concernée sous la même identité (même compte lié : node.uid).
// La vue « Suivi » d'un profil est un filtre du tableau Réception partagé (aucune copie de lignes).
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.QEspaces = api;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const RESP_POSTES = ['dirq', 'ingq', 'respq'];
  const GROUPS = [['admin', 'Administratif'], ['chantier', 'Terrain'], ['resp', 'Responsables']];
  const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const list = v => (Array.isArray(v) ? v : String(v || '').split(/[,;\n]+/)).map(x => String(x || '').trim()).filter(Boolean).slice(0, 40);
  const isQual = m => !!m && typeof m.id === 'string' && (['qual', 'qualite'].includes(m.service) || RESP_POSTES.includes(m.poste) || ['tsq', 'ctrl'].includes(m.poste)
    || (typeof tmRoleOf === 'function' && typeof OrgQ !== 'undefined' && OrgQ.roleOfMember && tmRoleOf(OrgQ.roleOfMember(m)).s === 'qualite'));

  /** Groupes dynamiques de l'organigramme (fonction pure, testée en Node). */
  function groupsOf(team) {
    const people = (Array.isArray(team) ? team : []).filter(isQual);
    const out = { admin: [], chantier: [], resp: [], autres: [] };
    for (const m of people) {
      let placed = false;
      // 1.0.398 : un poste créé par le directeur dans l'organigramme apparaît aussitôt dans Espaces —
      // branche explicite, sinon volet choisi (Administratif / Terrain), sinon technicien et contrôleur rangés au Terrain.
      const br = m.branche || (m.volet === 'adm' ? 'admin' : m.volet === 'ter' ? 'chantier' : ['tsq', 'ctrl'].includes(m.poste) ? 'chantier' : '');
      if (br === 'admin') { out.admin.push(m); placed = true; }
      if (br === 'chantier') { out.chantier.push(m); placed = true; }
      if (RESP_POSTES.includes(m.poste)) { out.resp.push(m); placed = true; }
      if (!placed) out.autres.push(m);
    }
    return out;
  }
  /** Postes d'une même personne (même compte lié) : une identité, plusieurs postes. */
  const postesOf = (team, node) => node && node.uid ? (team || []).filter(x => x.uid === node.uid) : node ? [node] : [];
  /** Doublon : même nom dans la même branche, ou même compte déjà sur un poste de la même branche. */
  const duplicateOf = (team, { name, branche, uid }) => (team || []).find(x => isQual(x) && (x.branche || '') === (branche || '') && ((name && norm(x.name) === norm(name)) || (uid && x.uid === uid)));

  /** Statistiques réelles d'un ensemble de lignes (N/A exclus, futur séparé du retard). */
  function stats(rows, today) {
    const s = { total: 0, ok: 0, reserve: 0, pending: 0, report: 0, futur: 0, retard: 0, na: 0 };
    for (const r of rows || []) {
      if (!r || !r.element) continue;
      if (r.status === 'na' || r.na === true) { s.na++; continue; }
      s.total++;
      if ((r.repFrom || r.report) && r.status !== 'ok') s.report++;
      else if (r.status === 'ok') s.ok++;
      else if (r.status === 'reserve') s.reserve++;
      else { s.pending++; if (r._date && r._date > today) s.futur++; else s.retard++; }
    }
    s.taux = s.total ? Math.round(s.ok * 100 / s.total) : null;
    return s;
  }
  /** Lignes du tableau partagé qui concernent un profil (créées par le compte, ou dans ses zones / niveaux). */
  function rowsFor(days, { uid, zones = [], niveaux = [], name = '' }) {
    const zs = new Set(list(zones).map(norm)), nv = new Set(list(niveaux).map(norm)), nm = norm(name);
    const out = [];
    for (const d of days || []) {
      if (!d || d.deleted) continue;
      for (const r of d.rows || []) {
        if (!r || !r.element) continue;
        const mine = (uid && (r.qcCreatedBy === uid || r.qcBy === uid)) || (zs.size && zs.has(norm(r.zone)) && (!nv.size || nv.has(norm(r.niv)))) || (nm && norm(r.resp) === nm);
        if (mine) out.push({ ...r, _day: d.id, _date: d.date, _type: d.type || 'Ferraillage' });
      }
    }
    return out;
  }

  // ---- Pictogrammes bicolores (Perle) : vectoriels, nets, deux teintes chacun, sans reflet blanc ----
  const P = (a, b, body) => `<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body.replace(/\$A/g, a).replace(/\$B/g, b)}</svg>`;
  // 1.0.400 « Verre pastel » : pictogrammes bicolores aux teintes profondes, lisibles sur disque clair translucide
  const ICONS = {
    technical: P('#7E22A8', '#E8A400', '<rect x="3" y="4" width="18" height="16" rx="2.2" style="fill:$A;fill-opacity:.22;stroke:$A;stroke-width:1.7"/><path d="M3 8.5h18" style="stroke:$A;stroke-width:1.7"/><path d="M8 17v-3.5M12 17v-6M16 17v-4.5" style="stroke:$B;stroke-width:2.2"/>'),
    library: P('#E89A0C', '#1565B8', '<path d="M3 7.5a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" style="fill:$A;fill-opacity:.9;stroke:$A;stroke-width:1.4"/><path d="M6 11h12v7H6z" style="fill:$B;fill-opacity:.85;stroke:none"/>'),
    recolement: P('#2E7D1F', '#E3F5DC', '<path d="M3 9l2-4h14l2 4v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19z" style="fill:$B;stroke:$A;stroke-width:1.6"/><path d="M3 9h18" style="stroke:$A;stroke-width:1.8"/><rect x="9" y="12" width="6" height="3" rx="1" style="fill:$A;stroke:none"/>'),
    direction: P('#D98A00', '#D23A52', '<path d="M8 13l-2.5 8 3.5-1.6 1.8 2.6L12 15M16 13l2.5 8-3.5-1.6-1.8 2.6L12 15" style="fill:$B;stroke:$B;stroke-width:1.2"/><circle cx="12" cy="9" r="6" style="fill:$A;stroke:$A;stroke-width:1.4"/><path d="M12 6l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z" style="fill:#fff7d6;stroke:none"/>'),
    espaces: P('#0A6F8F', '#E8930C', '<rect x="3" y="8" width="18" height="12" rx="2.2" style="fill:$A;fill-opacity:.85;stroke:$A;stroke-width:1.4"/><path d="M9 8V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v2" style="stroke:$A;stroke-width:1.8"/><rect x="10" y="12" width="4" height="3" rx=".8" style="fill:$B;stroke:none"/><path d="M3 13h7M14 13h7" style="stroke:#0b4a5a;stroke-width:1.2;opacity:.5"/>'),
    spatial: P('#2E9E4A', '#D92D48', '<path d="M3 15l9 4.5 9-4.5-9-4.5z" style="fill:$A;fill-opacity:.55;stroke:$A;stroke-width:1.4"/><path d="M3 11.5l9 4.5 9-4.5" style="stroke:$A;stroke-width:1.4"/><path d="M12 2.5a3.5 3.5 0 0 1 3.5 3.5c0 2.6-3.5 6-3.5 6s-3.5-3.4-3.5-6A3.5 3.5 0 0 1 12 2.5z" style="fill:$B;stroke:$B;stroke-width:1"/><circle cx="12" cy="6" r="1.2" style="fill:#fff;stroke:none"/>'),
    planning: P('#C2416B', '#FDEBF1', '<rect x="3" y="5" width="18" height="16" rx="2.2" style="fill:$B;stroke:$A;stroke-width:1.7"/><path d="M3 9.5h18" style="stroke:$A;stroke-width:3"/><path d="M8 3v4M16 3v4" style="stroke:$A;stroke-width:1.8"/><path d="M7 13h2M11 13h2M15 13h2M7 17h2M11 17h2" style="stroke:$A;stroke-width:2"/>'),
    more: P('#00777D', '#2FAE87', '<path d="M12 3l9 4.5-9 4.5-9-4.5z" style="fill:$A;fill-opacity:.85;stroke:$A;stroke-width:1.3"/><path d="M3 12l9 4.5 9-4.5" style="stroke:$B;stroke-width:1.8"/><path d="M3 16.5l9 4.5 9-4.5" style="stroke:$A;stroke-width:1.8"/>'),
    admin: P('#1565B8', '#E89A0C', '<rect x="4" y="3" width="16" height="18" rx="2" style="fill:$A;fill-opacity:.3;stroke:$A;stroke-width:1.6"/><path d="M8 8h8M8 12h8M8 16h5" style="stroke:$B;stroke-width:1.8"/>'),
    chantier: P('#D98A00', '#0A6F8F', '<path d="M4 15a8 8 0 0 1 16 0z" style="fill:$A;stroke:$A;stroke-width:1.5"/><path d="M3 15h18v2.5H3z" style="fill:$A;stroke:$A;stroke-width:1.2"/><path d="M12 7v4" style="stroke:$B;stroke-width:2"/>'),
    resp: P('#D98A00', '#7E22A8', '<circle cx="12" cy="8" r="4" style="fill:$B;stroke:$B;stroke-width:1.4"/><path d="M4 21a8 8 0 0 1 16 0" style="fill:$B;fill-opacity:.4;stroke:$B;stroke-width:1.6"/><path d="M12 1.8l1 2 2.2.3-1.6 1.5.4 2.2-2-1" style="fill:$A;stroke:none"/>'),
    autres: P('#4d5b68', '#1565B8', '<circle cx="9" cy="8" r="3.4" style="fill:$A;stroke:$A"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0" style="fill:$A;fill-opacity:.4;stroke:$A;stroke-width:1.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6 6 0 0 1 3.5 5.5" style="stroke:$B;stroke-width:1.6"/>'),
    person: P('#0A6F8F', '#E8A400', '<circle cx="12" cy="8" r="4" style="fill:$A;fill-opacity:.9;stroke:$A;stroke-width:1.3"/><path d="M4 21a8 8 0 0 1 16 0" style="fill:$A;fill-opacity:.55;stroke:$A;stroke-width:1.4"/>'),
    vacant: P('#6b7885', '#E8A400', '<circle cx="12" cy="8" r="4" style="stroke:$A;stroke-width:1.6;stroke-dasharray:2.5 2"/><path d="M4 21a8 8 0 0 1 16 0" style="stroke:$A;stroke-width:1.6;stroke-dasharray:2.5 2"/><path d="M18 3v5M15.5 5.5h5" style="stroke:$B;stroke-width:2"/>'),
    add: P('#00777D', '#E8A400', '<circle cx="12" cy="12" r="9" style="fill:$A;fill-opacity:.15;stroke:$A;stroke-width:1.6"/><path d="M12 7.5v9M7.5 12h9" style="stroke:$B;stroke-width:2.4"/>'),
  };
  // couleurs des catégories (DESIGN.md) — contraste du libellé blanc ≥ 4,5:1 sur chaque disque
  // 1.0.399 « Perle brillant » : couleurs saturées (texte blanc ≥ 4,5:1 sur chaque teinte)
  const COLORS = { technical: '#7E22A8', library: '#1565B8', recolement: '#2E7D1F', direction: '#B35A0A', espaces: '#0A6F8F', spatial: '#B0244F', planning: '#A3236A', more: '#00777D',
    admin: '#1565B8', chantier: '#B35A0A', resp: '#7E22A8', autres: '#3c4a57', team: '#3c4a57', person: '#0A6F8F', vacant: '#4d5b68', add: '#00777D' };
  // pictogramme de l'en-tête Qualité : fiche de contrôle cochée + casque BTP
  const BRAND = '<svg class="q-pearl-mark" viewBox="0 0 32 32" aria-hidden="true"><rect x="5" y="4.5" width="17" height="22" rx="2.5" fill="#fff8e6" stroke="#2f4a5c" stroke-width="1.6"/><rect x="10" y="2.5" width="7" height="4" rx="1.4" fill="#2f4a5c"/><path d="M8.5 11l1.4 1.4 2.4-2.6M8.5 16.5l1.4 1.4 2.4-2.6" fill="none" stroke="#00865D" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 11.5h5M14 17h5M8.5 22h10" stroke="#7b8a97" stroke-width="1.5" stroke-linecap="round"/><path d="M16.5 26.5a7.5 7.5 0 0 1 15 0z" fill="#FFC536" stroke="#9a6a00" stroke-width="1.2"/><path d="M15.5 26.5h17v2.2h-17z" fill="#f0a800" stroke="#9a6a00" stroke-width="1"/><path d="M24 19.2v3.6" stroke="#9a6a00" stroke-width="1.4" stroke-linecap="round"/><circle cx="27" cy="9" r="4.2" fill="#00865D"/><path d="M25 9l1.4 1.4 2.6-2.8" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /** Décore une catégorie du radial Perle (couleur + pictogramme bicolore). */
  function decorate(node) {
    if (!node) return node;
    const k = ICONS[node.id] ? node.id : node.id === 'team' ? 'autres' : node.kind;
    if (COLORS[k]) node.color = COLORS[k];
    if (ICONS[k]) node.svg = ICONS[k];
    if (node.id === 'admin') node.short = 'Espaces admin.';
    return node;
  }

  // ================= Navigateur (application) =================
  const inApp = () => typeof window !== 'undefined' && typeof DB !== 'undefined' && typeof Team !== 'undefined';
  const project = pid => inApp() && App.project && App.project.id === pid ? App.project : null;
  const canManage = () => inApp() && Team.ready && Team.ready() && (Team.isAdmin() || (typeof Quality360Adapters !== 'undefined' && Quality360Adapters.isDirector())) && Team.lvl('projet') >= 2;
  const posteLabel = m => { try { const P = typeof memPoste === 'function' && memPoste(m); return P ? P.n : (m.role || ''); } catch (e) { return m.role || ''; } };
  const nameOfUid = uid => ((inApp() && Team.members ? Team.members() : []).find(x => x.uid === uid) || {}).name || '';
  const histPush = (m, what) => { m.hist = [...(Array.isArray(m.hist) ? m.hist : []), { at: Date.now(), by: inApp() ? Team.uid() : '', byName: inApp() && Team.me ? (Team.me() || {}).name || '' : '', what }].slice(-200); };

  /** Catégorie « Espaces » du radial : groupes → personnes (+ « Ajouter un poste » pour un responsable habilité). */
  function radialNode(p) {
    const g = groupsOf(p && p.team), manage = canManage();
    const kids = [];
    for (const [k, label] of [...GROUPS, ['autres', 'Non classés']]) {
      const people = g[k] || [];
      if (k === 'autres' && !people.length) continue;
      const children = people.map(m => decorate({ id: 'qesp:p:' + m.id, kind: m.vacant ? 'vacant' : 'person', label: m.name || posteLabel(m) || 'Poste', short: m.name || 'Poste', hint: [posteLabel(m), m.vacant ? 'Poste vacant' : ''].filter(Boolean).join(' · ') }));
      if (manage && k !== 'autres') children.push(decorate({ id: 'qesp:add:' + k, kind: 'add', label: 'Ajouter un poste', short: 'Ajouter un poste' }));
      kids.push(decorate({ id: 'qesp:g:' + k, kind: k, label, hint: people.length + (people.length > 1 ? ' membres' : ' membre'), stat: people.length, children }));
    }
    return decorate({ id: 'espaces', label: 'Espaces', short: 'Espaces', picture: 'briefcase', children: kids });
  }

  /** Ouverture d'une feuille Espaces depuis le radial ; true si la clé a été traitée. */
  function open(key, pid) {
    if (typeof key !== 'string' || !key.startsWith('qesp:')) return false;
    const p = project(pid || (inApp() && App.project && App.project.id)); if (!p) return true;
    const [, kind, arg] = key.split(':');
    if (kind === 'p') openProfile(p, arg);
    else if (kind === 'add') addPost(p, arg === 'resp' ? '' : arg, arg === 'resp');
    return true;
  }

  async function save(p) { await DB.put('projects', p); try { if (typeof Sync !== 'undefined' && Sync.run) Sync.run(); } catch (e) {} }
  const QPOSTES = () => { try { return (SERVICES.find(s => s.k === 'qual') || { postes: [] }).postes; } catch (e) { return []; } };

  /** Créer un poste (vacant) ou y placer un membre existant — sans doublon de compte ni d'espace. */
  async function addPost(p, branche = '', resp = false) {
    if (!canManage()) { toast('Réservé au directeur qualité ou à l’administrateur'); return; }
    const members = (Team.members() || []).filter(x => x.uid);
    const r = await formSheet('Ajouter un poste', [
      { name: 'name', label: 'Nom de la personne (vide = poste vacant)' },
      { name: 'uid', label: 'Ou membre déjà dans l’organisation', type: 'select', value: '', options: [{ value: '', label: '— aucun (inviter ensuite) —' }, ...members.map(x => ({ value: x.uid, label: x.name || x.email || x.uid }))] },
      { name: 'poste', label: 'Poste', type: 'select', value: resp ? 'respq' : 'tsq', options: QPOSTES().map(x => ({ value: x.k, label: x.n })) },
      { name: 'branche', label: 'Équipe', type: 'select', value: branche || (resp ? '' : 'chantier'), options: [{ value: 'chantier', label: 'Terrain' }, { value: 'admin', label: 'Administratif' }, { value: '', label: 'Responsables (sans équipe)' }] },
      { name: 'zones', label: 'Zones (ex. Est, 1, 2)' },
      { name: 'niveaux', label: 'Niveaux (ex. R+1, R+2)' },
      { name: 'parties', label: 'Parties d’ouvrage (ex. Bloc A)' },
    ], { okLabel: 'Créer le poste' });
    if (!r) return;
    const uid = r.uid || '', name = String(r.name || '').trim() || (uid ? nameOfUid(uid) : '');
    p.team = Array.isArray(p.team) ? p.team : [];
    const dup = duplicateOf(p.team, { name, branche: r.branche, uid });
    if (dup) { toast('Ce poste existe déjà : ouverture de son espace'); return openProfile(p, dup.id); }
    const P = QPOSTES().find(x => x.k === r.poste);
    const node = { id: DB.uid(), name: name || (P ? P.n : 'Poste vacant'), poste: r.poste, service: 'qual', branche: r.branche || '', vacant: !uid && !String(r.name || '').trim(),
      zones: list(r.zones), niveaux: list(r.niveaux), parties: list(r.parties), ...(uid ? { uid } : {}), missions: [] };
    if (!uid && String(r.name || '').trim()) node.vacant = false;
    histPush(node, 'Création du poste' + (uid ? ' · membre ' + (nameOfUid(uid) || uid) : node.vacant ? ' (vacant)' : ''));
    p.team.push(node);
    await save(p);
    toast('Poste créé ✓');
    // 1.0.398 : créer puis inviter dans la foulée (Administratif ou Terrain) ; « Plus tard » reste possible depuis le profil.
    if (!uid && typeof Team !== 'undefined' && Team.ready && Team.ready() && (!Team.canInviteNow || Team.canInviteNow())) {
      const go = await menu('Poste créé — envoyer l’invitation au titulaire ?', [{ label: 'Envoyer l’invitation', icon: 'mail', value: 'inv' }, { label: 'Plus tard', icon: 'clock', value: 'later' }]);
      if (go === 'inv') await invite(p, node);
    }
    openProfile(p, node.id);
  }

  /** Changer d'équipe (Terrain ↔ Administratif) : même identifiant, historique conservé. */
  async function move(p, m) {
    const v = await menu('Déplacer vers…', GROUPS.filter(([k]) => k !== 'resp' && k !== m.branche).map(([k, l]) => ({ label: l, icon: k === 'admin' ? 'file' : 'hardhat', value: k })));
    if (!v) return;
    const dup = duplicateOf(p.team, { name: m.name, branche: v, uid: m.uid });
    if (dup && dup.id !== m.id) { toast('Cette personne a déjà un poste dans cette équipe'); return; }
    const from = m.branche;
    m.branche = v; histPush(m, `Passation : ${from === 'admin' ? 'Administratif' : from === 'chantier' ? 'Terrain' : 'sans équipe'} → ${v === 'admin' ? 'Administratif' : 'Terrain'}`);
    await save(p); toast('Déplacé ✓');
  }

  /** Invitation du titulaire du poste : code à usage unique, 7 jours, révocable ; rôle, zones et accès explicites. */
  async function invite(p, m) {
    if (!canManage() || !Team.createInvite) return;
    const r = await formSheet('Inviter · ' + (m.name || 'poste'), [
      { name: 'collab', label: 'Rôle dans le suivi', type: 'select', value: m.branche === 'admin' ? 'administratif' : RESP_POSTES.includes(m.poste) ? 'responsable' : 'terrain', options: [
        { value: 'terrain', label: 'Technicien terrain' }, { value: 'administratif', label: 'Technicien administratif' }, { value: 'mixte', label: 'Mixte (terrain + administratif)' },
        { value: 'responsable', label: 'Responsable qualité' }, { value: 'consultation', label: 'Consultation' }] },
      { name: 'zones', label: 'Zones autorisées', value: (m.zones || []).join(', ') },
      { name: 'plans', label: 'Plans', type: 'select', value: '1', options: [{ value: '1', label: 'Autorisé (voir)' }, { value: '0', label: 'Refusé' }] },
      { name: 'maquette', label: 'Maquette 3D', type: 'select', value: '0', options: [{ value: '1', label: 'Autorisée' }, { value: '0', label: 'Refusée' }] },
      { name: 'files', label: 'Bibliothèque (documents)', type: 'select', value: '1', options: [{ value: '1', label: 'Voir' }, { value: '2', label: 'Ajouter / modifier' }, { value: '0', label: 'Refusée' }] },
    ], { okLabel: 'Créer le code' });
    if (!r) return;
    const role = (typeof OrgQ !== 'undefined' && OrgQ.roleOfMember) ? OrgQ.roleOfMember(m) : 'techqualite';
    const R = tmRoleOf(role), perms = { ...(R.perms || {}) };
    perms.reception = r.collab === 'consultation' ? 1 : Math.max(2, Math.min(3, +perms.reception || 2));
    perms.plans = +r.plans || 0; perms.files = +r.files || 0;
    const deny = +r.maquette ? [] : ['maquette', 'models3d'];
    const zones = list(r.zones);
    try {
      const code = await Team.createInvite({ name: m.name || '', role: R.k, perms, admin: false, allProjects: false, projects: [p.id], managerUid: null, zone: zones.join(', '), deny,
        qc: { pid: p.id, collab: r.collab, zones }, node: m.id });
      histPush(m, 'Invitation créée (' + code + ')'); await save(p);
      await shareCode(p, m, code);
    } catch (e) { alertBox((e && (e.code === 'permission-denied' ? 'Refus du serveur : droits insuffisants pour inviter.' : e.message)) || 'Invitation impossible'); }
  }
  async function shareCode(p, m, code) {
    const text = `Invitation SiteTeam — ${p.name || ''} · ${m.name || ''} (${posteLabel(m)}).\n1. Installez SiteTeam et connectez-vous avec VOTRE compte.\n2. « Rejoindre avec un code » : ${code}\nCode à usage unique, valable 7 jours.`;
    const SH = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Share;
    const v = await menu(`Code : ${code}`, [{ label: 'Copier le code', icon: 'file', value: 'cp' }, ...((SH || navigator.share) ? [{ label: 'Partager l’invitation…', icon: 'share', value: 'sh' }] : []), { label: 'Fermer', icon: 'check', value: 'ok' }]);
    if (v === 'cp' && Team.copyText) Team.copyText(code);
    if (v === 'sh') { try { if (SH) await SH.share({ title: 'Invitation SiteTeam', text }); else await navigator.share({ title: 'Invitation SiteTeam', text }); } catch (e) {} }
  }

  /** Invitations acceptées → poste lié au compte (une seule fois) + mission du suivi ; jamais recréé après une fin. */
  async function reconcile(p) {
    if (!p || !canManage() || !Team.invitesOf) return 0;
    let n = 0;
    try {
      const inv = (await Team.invitesOf()).filter(i => i && i.node && i.used && i.usedBy && (i.projects || []).includes(p.id));
      const team = p.team || [];
      for (const i of inv) {
        const m = team.find(x => x.id === i.node);
        if (!m || m.uid) continue;
        m.uid = i.usedBy; m.vacant = false; histPush(m, 'Invitation acceptée · compte lié (' + (nameOfUid(i.usedBy) || 'nouveau membre') + ')'); n++;
      }
      if (n) await save(p);
      if (Team.isAdmin() && Team.saveAffectations) {
        const add = inv.filter(i => i.qc && i.qc.pid === p.id && i.qc.collab && !(p.affectations || []).some(a => a.uid === i.usedBy) && (Team.members() || []).some(x => x.uid === i.usedBy));
        if (add.length) await Team.saveAffectations(p, [...(p.affectations || []), ...add.map(i => ({ id: DB.uid(), uid: i.usedBy, role: 'techqualite', collab: i.qc.collab, ...(i.qc.zones && i.qc.zones.length ? { zones: i.qc.zones } : {}), debut: new Date().toISOString().slice(0, 10), fin: null, de: 'invitation ' + i.code }))], 'collab_invitation', add[0].usedBy);
      }
    } catch (e) { console.warn('Espaces : rapprochement des invitations', e && (e.code || e.message)); }
    return n;
  }

  // ---------- Profil nominatif ----------
  const TABS = [['profil', 'Profil'], ['taches', 'Tâches'], ['suivi', 'Suivi'], ['docs', 'Documents'], ['acces', 'Accès'], ['hist', 'Historique']];
  async function openProfile(p, nodeId, tab = 'profil') {
    const m = (p.team || []).find(x => x.id === nodeId);
    if (!m) { toast('Poste introuvable'); return; }
    if (canManage()) reconcile(p).catch(() => {});
    const self = !!m.uid && m.uid === Team.uid(), manage = canManage(), full = manage || self;
    const s = sheet('<div class="qesp-prof"></div>', { title: m.vacant ? 'Poste vacant' : 'Espace de ' + (m.name || '') });
    s.el.classList.add('qesp-sheet');
    const host = s.el.querySelector('.qesp-prof');
    const draw = async () => {
      const L = p.team || [], par = typeof memParent === 'function' ? L.find(x => x.id === memParent(L, m)) : null;
      const postes = postesOf(L, m), member = m.uid ? (Team.members() || []).find(x => x.uid === m.uid) : null;
      const affs = (p.affectations || []).filter(a => m.uid && a.uid === m.uid), live = affs.filter(a => !a.fin);
      const zones = [...new Set([...(m.zones || []), ...live.flatMap(a => a.zones || [])])];
      const tabs = TABS.filter(([k]) => full || k === 'profil');
      const head = `<div class="qesp-id"><span class="qesp-av">${ICONS[m.vacant ? 'vacant' : 'person']}</span><div><b>${esc(m.name || 'Poste vacant')}</b><small>${esc(postes.map(posteLabel).filter(Boolean).join(' · ') || posteLabel(m))}${m.vacant ? ' · Poste vacant' : ''}</small>
        <small>${esc([m.branche === 'admin' ? 'Administratif' : m.branche === 'chantier' ? 'Terrain' : '', RESP_POSTES.includes(m.poste) ? 'Responsables' : ''].filter(Boolean).join(' · '))}${member ? ' · compte lié' : m.uid ? ' · compte lié (hors de votre liste)' : ' · aucun compte'}</small></div></div>
        <nav class="qesp-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" data-t="${k}" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</nav>`;
      let body = '';
      if (tab === 'profil') body = `<dl class="qesp-dl"><dt>Poste(s)</dt><dd>${esc(postes.map(posteLabel).join(', ') || '—')}</dd><dt>N+1</dt><dd>${esc(par ? par.name : '—')}</dd>
          <dt>Zones</dt><dd>${esc(zones.join(', ') || 'Tout le projet')}</dd><dt>Niveaux</dt><dd>${esc((m.niveaux || []).join(', ') || '—')}</dd><dt>Parties d’ouvrage</dt><dd>${esc((m.parties || []).join(', ') || '—')}</dd>
          ${full && m.phone ? `<dt>Téléphone</dt><dd>${esc(m.phone)}</dd>` : ''}${live.length ? `<dt>Mission du suivi</dt><dd>${esc(live.map(a => (a.collab || '') + (a.suspendu ? ' (suspendue)' : '')).join(', '))}</dd>` : ''}</dl>
        ${manage ? `<div class="btnrow">${!m.uid ? '<button class="btn" data-a="inv">Inviter</button><button class="btn ghost" data-a="link">Lier un membre existant</button>' : ''}<button class="btn ghost" data-a="edit">Modifier</button><button class="btn ghost" data-a="move">Déplacer</button></div>` : ''}`;
      else if (tab === 'taches') { const ms = Array.isArray(m.missions) ? m.missions : [];
        body = (ms.length ? ms.map(x => `<div class="qesp-row"><b>${esc(x.titre || '')}</b><small>${esc([x.partie, x.echeance ? 'échéance ' + x.echeance : '', ({ todo: 'À faire', doing: 'En cours', done: 'Terminée' })[x.statut || 'todo']].filter(Boolean).join(' · '))}</small></div>`).join('') : '<p class="muted">Aucune tâche.</p>')
          + (manage ? '<div class="btnrow"><button class="btn ghost" data-a="task">Ajouter une tâche</button></div>' : ''); }
      else if (tab === 'suivi') {
        const days = await DB.byProject('receptions', p.id).catch(() => []), rows = rowsFor(days, { uid: m.uid, zones, niveaux: m.niveaux, name: m.name });
        const st = stats(rows, new Date().toISOString().slice(0, 10));
        body = `<p class="muted">Vue filtrée du tableau partagé du projet (aucune copie).</p>
          <div class="qesp-kpi"><button type="button" data-a="taux"><b>${st.taux == null ? '—' : st.taux + ' %'}</b><small>validé (N/A exclus)</small></button><span><b>${st.total}</b><small>ouvrages</small></span><span><b>${st.retard}</b><small>en retard</small></span><span><b>${st.futur}</b><small>à venir</small></span></div>
          ${rows.slice(0, 60).map(r => `<button type="button" class="qesp-row" data-day="${esc(r._day)}"><b>${esc(r.element)}</b><small>${esc([r._type, r._date, r.zone && 'Zone ' + r.zone, r.niv, r.partie].filter(Boolean).join(' · '))} · ${esc(statusFr(r))}</small></button>`).join('') || '<p class="muted">Aucune ligne pour ce périmètre.</p>'}
          <div class="btnrow"><button class="btn" data-a="matrix">Ouvrir la Matrice générale</button></div>`;
      } else if (tab === 'docs') {
        body = `<p class="muted">Documents autorisés du périmètre (PV, topo, labo, listing, photos) : ils restent rattachés aux lignes du tableau partagé.</p>
          <div class="btnrow">${typeof QualityReceptions !== 'undefined' && QualityReceptions.officeEntry ? '<button class="btn ghost" data-a="office">Bureau nominatif</button>' : ''}<button class="btn ghost" data-a="lib">Bibliothèque</button></div>`;
      } else if (tab === 'acces') {
        const pm = (member && member.perms) || {}, deny = (member && member.deny) || [];
        const lv = k => ['Aucun', 'Voir', 'Modifier', 'Valider', 'Administrer'][+pm[k] || 0];
        body = member ? `<dl class="qesp-dl"><dt>Suivi technique</dt><dd>${lv('reception')}</dd><dt>Plans</dt><dd>${lv('plans')}</dd><dt>Maquette 3D</dt><dd>${(+pm.plans || 0) && !deny.includes('maquette') ? 'Autorisée' : 'Refusée'}</dd>
            <dt>Bibliothèque</dt><dd>${lv('files')}</dd><dt>Photos</dt><dd>${lv('photos')}</dd><dt>Zones</dt><dd>${esc(zones.join(', ') || 'Tout le projet')}</dd></dl>
            ${Team.isAdmin() && Team.setAccess ? '<div class="btnrow"><button class="btn ghost" data-a="access">Régler les accès</button>' + (typeof CollabApp !== 'undefined' ? '<button class="btn ghost" data-a="mission">Mission et zones</button>' : '') + '</div>' : ''}`
          : `<p class="muted">${m.uid ? 'Compte lié, accès visibles par l’administrateur.' : 'Aucun compte lié : invitez la personne pour lui donner des accès.'}</p>`;
      } else if (tab === 'hist') {
        const h = [...(m.hist || []).map(x => ({ at: x.at, t: x.what, by: x.byName })), ...affs.flatMap(a => [{ at: Date.parse(a.debut) || 0, t: 'Mission ' + (a.collab || a.role || '') + (a.zones ? ' · zones ' + a.zones.join(', ') : ''), by: '' }, ...(a.fin ? [{ at: Date.parse(a.fin) || 0, t: 'Fin de mission' + (a.motif ? ' · ' + a.motif : ''), by: '' }] : [])])].sort((a, b) => b.at - a.at);
        body = h.length ? h.map(x => `<div class="qesp-row"><b>${esc(x.t)}</b><small>${x.at ? new Date(x.at).toLocaleString('fr-FR') : ''}${x.by ? ' · ' + esc(x.by) : ''}</small></div>`).join('') : '<p class="muted">Aucun événement.</p>';
      }
      host.innerHTML = head + `<div class="qesp-body">${body}</div>`;
      host.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
      const on = (a, f) => { const b = host.querySelector('[data-a=' + a + ']'); if (b) b.onclick = f; };
      on('inv', () => invite(p, m).then(draw));
      on('link', async () => { const ms = (Team.members() || []).filter(x => x.uid && !(p.team || []).some(n => n.uid === x.uid && n.branche === m.branche));
        const u = await menu('Membre à lier', ms.map(x => ({ label: x.name || x.email, icon: 'user', value: x.uid }))); if (!u) return;
        m.uid = u; m.vacant = false; if (!m.name || m.name === posteLabel(m)) m.name = nameOfUid(u) || m.name; histPush(m, 'Compte lié (' + (nameOfUid(u) || u) + ')'); await save(p); draw(); });
      on('edit', async () => { const r = await formSheet('Modifier le poste', [{ name: 'name', label: 'Nom', value: m.name }, { name: 'zones', label: 'Zones', value: (m.zones || []).join(', ') }, { name: 'niveaux', label: 'Niveaux', value: (m.niveaux || []).join(', ') }, { name: 'parties', label: 'Parties d’ouvrage', value: (m.parties || []).join(', ') }, { name: 'phone', label: 'Téléphone', type: 'tel', value: m.phone || '' }], { okLabel: 'Enregistrer' });
        if (!r) return; Object.assign(m, { name: String(r.name || '').trim() || m.name, zones: list(r.zones), niveaux: list(r.niveaux), parties: list(r.parties), phone: r.phone || '' }); histPush(m, 'Poste modifié'); await save(p); draw(); });
      on('move', () => move(p, m).then(draw));
      on('task', async () => { const r = await formSheet('Nouvelle tâche', [{ name: 'titre', label: 'Tâche' }, { name: 'partie', label: 'Partie d’ouvrage', value: (m.parties || [])[0] || '' }, { name: 'echeance', label: 'Échéance', type: 'date' }], { okLabel: 'Ajouter' });
        if (!r || !String(r.titre || '').trim()) return; m.missions = [...(m.missions || []), { id: DB.uid(), titre: r.titre.trim(), partie: r.partie || '', statut: 'todo', echeance: r.echeance || '', creeLe: Date.now() }]; histPush(m, 'Tâche ajoutée : ' + r.titre.trim()); await save(p); draw(); });
      on('matrix', () => { s.close(); App.recScope = 'all'; App.recTech = { Ferraillage: m.uid || '' }; App.recZone = { Ferraillage: '' }; if (typeof Quality360Route !== 'undefined') Quality360Route.navigate('technical'); });
      on('taux', () => host.querySelector('.qesp-row') && host.querySelector('.qesp-row').scrollIntoView({ block: 'nearest' }));
      host.querySelectorAll('[data-day]').forEach(b => b.onclick = async () => { const d = await DB.get('receptions', b.dataset.day).catch(() => null); if (d && typeof openReceptionDay === 'function') { s.close(); openReceptionDay(d); } });
      on('office', () => { s.close(); try { QualityReceptions.open(p, m); } catch (e) { toast('Bureau indisponible'); } });
      on('lib', () => { s.close(); if (typeof Quality360Route !== 'undefined') Quality360Route.navigate('library'); });
      on('access', async () => { const pm = (member && member.perms) || {}, deny = (member && member.deny) || [];
        const r = await formSheet('Accès · ' + (m.name || ''), [
          { name: 'reception', label: 'Suivi technique', type: 'select', value: String(+pm.reception || 0), options: [0, 1, 2, 3].map(v => ({ value: String(v), label: ['Aucun', 'Voir', 'Modifier', 'Valider'][v] })) },
          { name: 'plans', label: 'Plans', type: 'select', value: String(+pm.plans ? 1 : 0), options: [{ value: '1', label: 'Autorisé' }, { value: '0', label: 'Refusé' }] },
          { name: 'maquette', label: 'Maquette 3D', type: 'select', value: deny.includes('maquette') ? '0' : '1', options: [{ value: '1', label: 'Autorisée' }, { value: '0', label: 'Refusée' }] },
          { name: 'files', label: 'Bibliothèque', type: 'select', value: String(+pm.files || 0), options: [0, 1, 2].map(v => ({ value: String(v), label: ['Refusée', 'Voir', 'Ajouter / modifier'][v] })) },
        ], { okLabel: 'Enregistrer' });
        if (!r) return;
        try { await Team.setAccess(m.uid, { perms: { ...pm, reception: +r.reception, plans: +r.plans ? Math.max(1, +pm.plans || 1) : 0, files: +r.files }, deny: +r.maquette ? deny.filter(k => k !== 'maquette' && k !== 'models3d') : [...new Set([...deny, 'maquette', 'models3d'])] }); histPush(m, 'Accès modifiés'); await save(p); draw(); }
        catch (e) { alertBox((e && e.message) || 'Enregistrement impossible'); } });
      on('mission', () => { s.close(); try { localStorage.setItem('collab.tab', 'team'); } catch (e) {} CollabApp.open(p); });
    };
    draw();
  }
  const statusFr = r => (r.repFrom || r.report) && r.status !== 'ok' ? '↪ Reporté' : r.status === 'ok' ? '✅ Validé' : r.status === 'reserve' ? '⚠ Réserve' : '⏳ Attente';

  /** Cloche des alertes dans le cadre Perle (en haut à droite) : compteur réel, action fournie par l'appelant. */
  function bell(c, n, onClick) {
    const nav = c && c.querySelector('.qg-pearl .qg-navrow');
    if (!nav) return null;
    let b = nav.querySelector('.qg-alert-bell');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'qg-pill qg-alert-bell';
      // 1.0.402 : cloche jaune réaliste 100 % vectorielle (dégradés or, reflet, battant), pastille rouge du nombre de notifications
      const u = 'qb' + Math.random().toString(36).slice(2, 7);
      b.innerHTML = `<svg class="qbell" viewBox="0 0 32 32" aria-hidden="true"><defs>
        <linearGradient id="${u}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE57A"/><stop offset=".45" stop-color="#FFC21A"/><stop offset="1" stop-color="#D98A00"/></linearGradient>
        <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9A800"/><stop offset="1" stop-color="#A86400"/></linearGradient>
        <linearGradient id="${u}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
        <ellipse cx="16" cy="29.2" rx="8" ry="1.4" fill="#7a4b00" fill-opacity=".22"/>
        <circle cx="16" cy="5" r="2.1" fill="url(#${u}b)"/>
        <path class="qbl" fill="url(#${u}a)" stroke="#B87400" stroke-width=".7" d="M16 5.6c-4.6 0-8 3.6-8 8.3v4.6c0 1.4-.7 2.7-1.9 3.6l-.9.7c-.6.5-.3 1.4.5 1.4h20.6c.8 0 1.1-.9.5-1.4l-.9-.7c-1.2-.9-1.9-2.2-1.9-3.6v-4.6c0-4.7-3.4-8.3-8-8.3z"/>
        <path d="M9.9 13.6c.3-3.2 2.5-5.6 5.6-6" fill="none" stroke="url(#${u}c)" stroke-width="1.8" stroke-linecap="round"/>
        <rect x="6" y="21.6" width="20" height="2.6" rx="1.3" fill="url(#${u}b)"/>
        <circle class="qbc" cx="16" cy="26.4" r="2.5" fill="url(#${u}b)"/></svg><b></b>`;
      nav.append(b);
    }
    b.onclick = onClick;
    const v = Math.max(0, +n || 0), badge = b.querySelector('b'); badge.textContent = v > 99 ? '99+' : String(v); badge.hidden = v === 0;
    const prev = +(b.dataset.n || 0); b.dataset.n = v; if (v > prev) { b.classList.remove('ring'); void b.offsetWidth; b.classList.add('ring'); }   // la cloche sonne quand le nombre augmente
    b.setAttribute('aria-label', v ? `Alertes du projet : ${v}` : 'Alertes du projet : aucune');
    return b;
  }

  return { bell, RESP_POSTES, GROUPS, ICONS, COLORS, BRAND, groupsOf, postesOf, duplicateOf, stats, rowsFor, decorate, radialNode, open, openProfile, addPost, invite, reconcile, move };
}));
