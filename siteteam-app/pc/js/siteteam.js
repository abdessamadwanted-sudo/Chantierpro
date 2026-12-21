// ================= SiteTeam : adaptation des outils de Chantier + interfaces par service, poste et formule =================
// Les outils viennent de l'application Chantier. Ici, tout est piloté par le compte SiteTeam :
//  - le POSTE (invitation SiteTeam) choisit l'interface : ordre du menu, tableau de bord, cartes du briefing ;
//  - les DROITS du poste (modules 0-4) décident de ce qui est visible / modifiable / validable ;
//  - le TYPE D'ORGANISATION (entreprise, BET, MOA, labo…) choisit l'interface : les outils hors métier sont masqués ;
//  - le PACK de l'organisation (Basic, Pro, Business, Enterprise) décide des outils disponibles (🔒 sinon).
// Limite connue (v1) : la formule est appliquée dans l'application ; la vérification côté serveur viendra avec la facturation.

// poste SiteTeam → service / poste de l'organisation Chantier (interface, ordre du menu, briefing)
const ST_POSTE = {
  patron: ['trav', 'dirproj'], dirprojet: ['trav', 'dirproj'],
  dirtravaux: ['trav', 'dirtrav'], conducteur: ['trav', 'conduct'], techtravaux: ['trav', 'ingtrav'], chefchantier: ['trav', 'chef'], chefequipe: ['trav', 'cheq'], caporal: ['trav', 'cheq'],
  condferraillage: ['trav', 'conduct'], techferraillage: ['trav', 'ingtrav'], chefchantierfer: ['trav', 'chef'], chefequipefer: ['trav', 'cheq'], caporalfer: ['trav', 'cheq'],
  respcentrale: ['log', 'dirlog'], pilotecentrale: ['log', 'logi'], laborantin: ['labo', 'techlab'], chefparc: ['log', 'logi'], chauffeur: ['log', 'logi'], pompiste: ['log', 'logi'],
  respmateriel: ['log', 'dirlog'], magmateriel: ['log', 'mag'], mecanicien: ['log', 'logi'], conducteurengin: ['log', 'logi'],
  cheftopo: ['etu', 'topo'], techtopo: ['etu', 'topo'], topoext: ['etu', 'topo'],
  dirqualite: ['qual', 'dirq'], ingqualite: ['qual', 'ingq'], respqualite: ['qual', 'respq'], techqualite: ['qual', 'tsq'], ctrlqualite: ['qual', 'ctrl'],
  resphse: ['hse', 'resphse'], animhse: ['hse', 'anim'],
  metreur: ['etu', 'metreur'], bimmanager: ['etu', 'meth'], projeteur: ['etu', 'proj'],
  magasinier: ['log', 'mag'], resppointage: ['log', 'logi'], pointeur: ['log', 'logi'],
  respachats: ['log', 'respach'], acheteur: ['log', 'ach'],
  chefmagasin: ['log', 'mag'], magasinierstock: ['log', 'mag'],
  responsablerh: ['fin', 'daf'], gestionnairepersonnel: ['fin', 'assist'],
  responsablepointage: ['log', 'logi'], agentpointage: ['log', 'logi'],
  chefmaintenance: ['log', 'dirlog'], technicienmaintenance: ['log', 'logi'],
  responsablemethodes: ['etu', 'meth'], planificateur: ['etu', 'meth'],
  ingetudes: ['etu', 'ingstr'], gestionnairecontrats: ['fin', 'gest'],
  responsabletransport: ['log', 'logi'],
  respdoc: ['etu', 'proj'], agentdoc: ['etu', 'proj'],
  resplabo: ['labo', 'resplab'], techlabo: ['labo', 'techlab'], respadmin: ['fin', 'daf'], comptable: ['fin', 'compta'],
  mo: ['mo', 'mo'], mod: ['mo', 'amo'], architecte: ['archi', 'archi'], bet: ['bet', 'bet'], bcontrole: ['bc', 'bc'], labo: ['labo', 'resplab'], soustraitant: ['ext', 'gerst'],
};
const ST_LEVELS = { see: 1, edit: 2, valid: 3 };

const ST = (() => {
  // ---------- aperçu « Tester une interface » (administrateur) : n'affecte que l'affichage ----------
  const PV = {
    get() { try { return JSON.parse(sessionStorage.getItem('st.preview') || 'null'); } catch (e) { return null; } },
    set(v) { try { v ? sessionStorage.setItem('st.preview', JSON.stringify(v)) : sessionStorage.removeItem('st.preview'); } catch (e) {} },
  };
  const ready = () => typeof Team !== 'undefined' && Team.ready();
  // espace personnel : c'est le MÉTIER (profil du compte) qui choisit l'interface — jamais un poste ni des droits
  const perso = () => !PV.get() && ready() && Team.isPerso();
  const roleKey = () => { const p = PV.get(); if (p) return p.role; if (perso()) return Team.isFree && Team.isFree() ? '' : (Team.profil().metier || ''); return ((ready() && Team.me()) || {}).role; };
  const planKey = () => { const p = PV.get(); return p ? p.plan : ((ready() && Team.company()) || {}).plan || PLAN_DEFAULT_COMPANY; };
  const plan = () => planOf(planKey());
  const isEnt = () => plan().k === 'enterprise';
  // Contexte d'affichage : les services choisis à la création, pas les postes hérités.
  function configuredServices(c = Team.company() || {}) {
    if (c.kind === 'perso') return [];
    if (c.kind === 'entreprise' && !c.allSvc && Array.isArray(c.svcKeys)) {
      const byCode = {aut_0:'qualite',aut_1:'hse',aut_2:'travaux',aut_3:'methodes',aut_4:'bim',aut_5:'etudes',aut_6:'materiel',aut_7:'achats',aut_8:'transport',aut_9:'rh',aut_10:'admin',aut_11:'metre',aut_12:'topo',aut_13:'labo'};
      return [...new Set(c.svcKeys.map(k=>byCode[k]).filter(Boolean))];
    }
    if (c.allSvc || !Array.isArray(c.services)) return [];
    return [...new Set(c.services.filter(k=>!['direction','externe','perso'].includes(k)))];
  }
  const serviceLabel = k => { const S = TM_SERVICES.find(x=>x.k===k); return S ? 'Service '+S.l.replace(/^Service\s+/i,'') : ''; };
  const roleLabel = () => tmRoleOf(roleKey()).l;
  const workspaceContext = () => { const keys=configuredServices(); return [plan().l,keys.length===1?serviceLabel(keys[0]):keys.length>1?keys.length+' services':''].filter(Boolean).join(' · '); };
  let currentProjectService = null;
  const serviceScope = () => JSON.stringify([Team.cid(),App.project && App.project.id]);
  // ---- 1.0.374 : barre des services de l'accueil — le service choisi s'applique à l'ouverture d'un projet ----
  const homeSvcStore = () => 'st.homeSvc.' + JSON.stringify([Team.uid && Team.uid() || '', Team.cid && Team.cid() || '']);
  function homeServices() {
    if (!ready() || perso() || (Team.isCollab && Team.isCollab()) || typeof ServiceRegistry === 'undefined') return [];
    const out = [], seen = new Set(), add = (raw, label) => { const d = ServiceRegistry.resolve(raw); if (d && !seen.has(d.key)) { seen.add(d.key); out.push({ key: d.key, label: label || d.short || d.name }); } };
    const cfg = configuredServices(Team.company() || {});
    if (cfg.length) cfg.forEach(k => add(k));
    else if (typeof SVC_SHELLS !== 'undefined') SVC_SHELLS.filter(S => { try { return Team.flag(S.flag); } catch (e) { return false; } }).forEach(S => add(S.k));
    return out;
  }
  const homeServiceChosen = () => { let k = ''; try { k = localStorage.getItem(homeSvcStore()) || ''; } catch (e) { /* préférence seulement */ } return homeServices().some(i => i.key === k) ? k : ''; };
  const homeService = homeServiceChosen;   // appliqué à l'ouverture d'un projet SEULEMENT après un choix explicite (sans choix : comportement inchangé)
  const setHomeService = k => { try { if (k) localStorage.setItem(homeSvcStore(), k); else localStorage.removeItem(homeSvcStore()); } catch (e) { /* préférence seulement */ } };
  const homeSvcBarHTML = () => { const L = homeServices(), c = homeServiceChosen(); return L.length ? CompactGlassServiceDock.barHTML(L, c || (L[0] && L[0].key), !!c) : ''; };
  // 1.0.376 : service d'un projet. Les projets existants (sans champ service) sont lus comme « Qualité » (ou comme le 1er service si l'entreprise n'a pas Qualité).
  const activeServiceKey = () => { const L = homeServices(); return homeServiceChosen() || (L[0] && L[0].key) || ''; };
  const projectService = (p) => {
    const L = homeServices(), r = p && p.service ? ServiceRegistry.resolve(p.service) : null;
    if (r) return r.key;
    return L.some(i => i.key === 'qual') ? 'qual' : ((L[0] && L[0].key) || '');
  };
  const filterByService = (list) => { const c = homeServiceChosen(); if (!c || homeServices().length < 2) return list; return list.filter(p => projectService(p) === c); };
  const prefSeen = new WeakMap();
  const projectServiceLabel = () => currentProjectService?.scope===serviceScope() && currentProjectService.label ? currentProjectService.label : (configuredServices().length===1 ? serviceLabel(configuredServices()[0]) : '');

  const svcq = () => Team.flag('svcqual');   // Service Qualité : fermé tant que la fonction n'est pas mise en service
  // v1.0.3xx (24/11/2026, nuit, demande du propriétaire, signalé sur son compte réel « Ghomari ») : un volet de
  // service dédié (Qualité/Travaux/HSE…) ne doit s'afficher QUE si CETTE Entreprise a elle-même choisi ce service
  // (onboarding stepSvcs, Team.companyServices()) — pas seulement parce que la fonction est globalement en service
  // (« pub ») pour tout le pack Business/Enterprise. Sinon une Entreprise qui n'a demandé que Qualité se retrouve
  // quand même avec Travaux et HSE en plus, dès que ces drapeaux sont ouverts pour tout le monde.
  // Ne s'applique PAS au Service autonome (point 17, company0.svcKey/autoSvc plus bas) : celui-ci a son propre
  // verrou par service (svcKeys/allSvc, Team.entHasSvc) et ne passe jamais par ce choix de services à l'onboarding.
  const SVC_TM_KEY = { qual: 'qualite', travaux: 'travaux', hse: 'hse', topo: 'topo', labo: 'labo', etu: 'etudes', fin: 'admin' };
  const svcChosen = (k) => { const tm = SVC_TM_KEY[k]; if (!tm) return true; try { return Team.companyServices().some(x => x.k === tm); } catch (e) { return true; } };
  const org = () => { const p = PV.get(); return p && p.org ? orgTypeOf(p.org) : (ready() ? Team.orgType() : orgTypeOf('entreprise')); };
  // interface de la jiha : un module hors du métier de l'organisation est masqué (pas verrouillé)
  const orgHas = (mod) => { const m = org().mods; return m === '*' || !mod || m.includes(mod); };
  // niveau (0-4) du poste courant sur un module SiteTeam ; avant connexion : rien n'est restreint
  const _lvl = Team.lvl, _canSection = Team.canSection;
  function lvl(mod) {
    const p = PV.get();
    if (p) { const R = tmRoleOf(p.role); return R.admin ? 4 : (R.perms[mod] || 0); }
    return _lvl(mod);
  }
  // v1.0.57 : outils réglés pour CET espace par le Super Admin (companies.modsOn / modsOff), au-dessus du pack
  const planHas = (mod) => { if (!mod) return true; const c = (Team.company && Team.company()) || {}; if (!(Team.isSuper && Team.isSuper())) { if ((c.modsOff || []).includes(mod)) return false; if ((c.modsOn || []).includes(mod)) return true; } const m = plan().modules; return m === '*' || m.includes(mod); };
  // fonction (Chantier) → module SiteTeam, d'après les rubriques
  const FEAT_MOD = {};
  for (const [sec, f] of Object.entries(SECTION_FEATURE)) if (!FEAT_MOD[f]) FEAT_MOD[f] = SECTION_MOD[sec] || 'projet';
  FEAT_MOD.career = null;   // emploi & carrière : hors SiteTeam

  function applyRole() {
    if (typeof Org === 'undefined') return;
    const k = roleKey(), m = ST_POSTE[k] || ST_POSTE[(tmRoleOf(k) || {}).like];
    // pas de correspondance (ex. collaborateur) : pas d'ancien poste d'un autre espace
    if (!m) { try { localStorage.removeItem('org.me'); } catch (e) {} Org.apply && Org.apply(); return; }
    const cur = Org.me(); if (!cur || cur.service !== m[0] || cur.poste !== m[1]) Org.set({ service: m[0], poste: m[1], at: todayISO(), st: roleKey() });
  }
  function banner() {
    let b = document.getElementById('stPreview'); const p = PV.get();
    if (!p || p.pk) { if (b) b.remove(); return; }   // « Pack de travail » (Super Admin) : pas de bandeau, le bouton « 🧭 Pack de travail » de l'accueil suffit pour changer ou revenir
    if (!b) { b = document.createElement('div'); b.id = 'stPreview'; document.body.appendChild(b); }
    b.innerHTML = `<span>👁 Aperçu : <b>${esc(tmRoleOf(p.role).l)}</b> · ${esc(planOf(p.plan).l)}${p.org ? ' · ' + esc(orgTypeOf(p.org).l) : ''}</span><button data-x>Quitter</button>`;
    b.querySelector('[data-x]').onclick = () => stopPreview();
  }
  function refresh() { banner(); try { App.project ? renderSection() : renderHome(); } catch (e) {} }

  async function startPreview() {
    if (!ready() || !Team.isAdmin()) return toast('Réservé aux administrateurs');
    const svc = await menu('Tester une interface : quel service ?', TM_SERVICES.filter(s => !SERVICES_LEGACY.includes(s.k)).map(s => ({ label: s.l, swatch: s.c, value: s.k })));
    if (!svc) return;
    const role = await menu(`${(TM_SERVICES.find(s => s.k === svc) || {}).l} : quel poste ?`, TM_ROLES.filter(r => r.s === svc && !ROLE_LEGACY[r.k]).map(r => ({ label: r.l, value: r.k })));
    if (!role) return;
    const pl = await menu('Avec quel pack ?', Object.values(PLANS).map(P => ({ label: `${P.e || ''} ${P.l} · ${planPrice(P)}`, value: P.k, checked: P.k === planOf((Team.company() || {}).plan || PLAN_DEFAULT_COMPANY).k })));
    if (!pl) return;
    const og = await menu('Dans quel type d\'organisation ?', ORG_TYPES.map(t => ({ label: `${t.e} ${t.l}`, value: t.k, checked: t.k === Team.orgType().k })));
    if (!og) return;
    PV.set({ role, plan: pl, org: og }); applyRole();
    toast('Aperçu : seul l\'affichage change, vos droits réels restent les mêmes');
    App.project = null; refresh();
  }
  // Super Admin : choisir le pack sur lequel on travaille (l'application se comporte alors comme ce pack)
  async function quickPack() {
    if (!ready() || !Team.isSuper()) return;
    const cur = PV.get(), pl = await menu('Pack de travail', [{ label: '👑 Tous les packs (Super Admin)', value: '__all', checked: !cur }, ...Object.values(PLANS).map(P => ({ label: `${P.e || ''} ${P.l}`, value: P.k, checked: !!cur && planOf(cur.plan).k === P.k }))]);
    if (!pl) return;
    if (pl === '__all') return stopPreview();
    const me = Team.me() || {}; PV.set({ role: me.role || (cur && cur.role) || '', plan: pl, org: (cur && cur.org) || Team.orgType().k, pk: 1 }); applyRole(); App.project = null; refresh();
  }
  // choix direct d'un pack (écran « Choisir le pack ») : '__all' = tous les packs
  function setPack(pl) {
    if (!ready() || !Team.isSuper() || !pl) return;
    if (pl === '__all') return stopPreview();
    const cur = PV.get(), me = Team.me() || {}; PV.set({ role: me.role || (cur && cur.role) || '', plan: pl, org: (cur && cur.org) || Team.orgType().k, pk: 1 }); applyRole(); App.project = null; refresh();
  }
  function stopPreview() { PV.set(null); applyRole(); refresh(); }

  // ---------- tableau de bord du poste (accueil) : les cartes du briefing, dans l'ordre du service ----------
  // ---------- tableau de bord de l'espace personnel : métier + pack, sans direction, service ni poste ----------
  const METIER_TOOLS = {
    travaux: ['reports', 'tasks', 'reception', 'calc', 'photos', 'planning'], ferraillage: ['reports', 'tasks', 'reception', 'calc', 'photos', 'planning'],
    topo: ['calc', 'plans', 'photos', 'reports', 'tasks', 'models3d'], qualite: ['forms', 'tasks', 'reception', 'constat', 'photos', 'reports'],
    hse: ['hse', 'tasks', 'photos', 'reports', 'forms', 'constat'], metre: ['calc', 'plans', 'finance', 'reports', 'photos', 'tasks'],
    bim: ['plans', 'models3d', 'maquette', 'calc', 'reports', 'photos'], centrale: ['reception', 'gestion', 'reports', 'photos', 'tasks', 'pointage'],
    materiel: ['gestion', 'reports', 'photos', 'tasks', 'pointage', 'plans'], logistique: ['gestion', 'pointage', 'reports', 'photos', 'tasks', 'plans'],
    doc: ['plans', 'reports', 'forms', 'photos', 'tasks', 'constat'], labo: ['labo', 'reception', 'forms', 'photos', 'reports', 'tasks'],
    admin: ['finance', 'pointage', 'reports', 'tasks', 'photos', 'plans'],
  };
  const DEF_TOOLS = ['reports', 'tasks', 'plans', 'photos', 'calc', 'forms'];
  function persoTools() {
    const M = Team.isFree && Team.isFree() ? null : metierOf(Team.profil().metier), L = [...(METIER_TOOLS[M ? M.s : ''] || DEF_TOOLS)];
    for (const k of ['plans', 'tasks', 'reports', 'photos', 'org']) if (!L.includes(k)) L.push(k);
    return L.filter(k => SECTIONS[k]).map(k => ({ k, on: Team.canSection(k), label: SECTIONS[k].label.split(' (')[0], icon: SECTIONS[k].icon }));
  }
  function persoHTML() {
    const free = Team.isFree && Team.isFree(), M = free ? null : metierOf(Team.profil().metier), P = Team.plan(), stt = Team.planState(), multi = Team.workspaces().length > 1;
    const T = persoTools().slice(0, 9);
    void multi; void stt;
    return `${!free && !M ? '<button class="st-pick" data-a="st-poste">👷 Choisir mon poste (métier) ›</button>' : ''}
      ${free ? `<div class="st-promo"><b>⭐ Passez à Pro</b><p>Choisissez votre service et votre poste : tableau de bord, outils et recommandations s'adaptent à votre métier.</p>
        <div class="btnrow" style="padding:0"><button class="btn small" data-a="st-pro">Demander Pro</button><button class="btn ghost small" data-a="st-code">🎟 Code pack</button></div></div>` : ''}
      <div class="st-pstats" data-pstats>${['Tâches à faire', 'Projets', 'Documents', 'Échéances 7 jours'].map(l => `<div class="st-ps"><b>…</b><small>${l}</small></div>`).join('')}</div>
      <div class="h2-sec"><span>Mes outils professionnels</span><small>${esc(M ? M.l : '')}</small></div>
      <div class="st-ptools">${T.map(t => `<button class="st-pt ${t.on ? '' : 'off'}" data-pt="${t.k}" ${t.on ? '' : 'data-locked="1"'} style="--c:${CAT_C[catOf(t.k)] || 'var(--accent)'}"><i class="st-ico">${icon(t.icon)}</i><span>${esc(t.label)}</span>${t.on ? '' : '<small>avec Pro</small>'}</button>`).join('')}</div>
      <div class="h2-sec"><span>Activité récente</span></div><div class="st-pact" data-pact><div class="st-ok">…</div></div>`;
  }
  async function pickPersoProject() {
    const L = (await DB.all('projects')).filter(p => !p.deleted).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    if (!L.length) { toast('Créez d\'abord un projet personnel'); newProject(); return null; }
    if (L.length === 1) return L[0];
    const id = await menu('Dans quel projet ?', L.map(p => ({ label: `${(projTypeOf(p.type) || {}).e || '🏗️'} ${p.name}`, value: p.id })));
    return L.find(p => p.id === id) || null;
  }
  async function persoBind(root) {
    const pro = root.querySelector('[data-a=st-pro]'); if (pro) pro.onclick = () => Team.requestPack('pro', true);
    const cd = root.querySelector('[data-a=st-code]'); if (cd) cd.onclick = () => Team.applyPackCode();
    const po = root.querySelector('[data-a=st-poste]'); if (po) po.onclick = () => Team.askPoste(true);
    $$('[data-pt]', root).forEach(b => b.onclick = async () => {
      if (b.dataset.locked) { const v = await menu(`« ${b.querySelector('span').textContent} » est inclus dans le pack Pro.`, [{ label: 'Voir mon abonnement', icon: 'settings', value: 'abo' }, { label: 'Fermer', icon: 'check', value: 'x' }]); if (v === 'abo') Team.openCompany('abo'); return; }
      const p = await pickPersoProject(); if (!p) return; await openProject(p); App.section = b.dataset.pt; App.search = ''; renderSection();
    });
    const [projects, tasks, files, reports, forms] = await Promise.all(['projects', 'tasks', 'files', 'reports', 'forms'].map(st => DB.all(st).catch(() => [])));
    const live = projects.filter(p => !p.deleted), pids = new Set(live.map(p => p.id)), P = Team.plan(), soon = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
    const open = tasks.filter(t => pids.has(t.projectId) && t.status !== 'done' && t.status !== 'closed');
    const vals = [open.length, `${live.length}${P.projects ? ' / ' + P.projects : ''}`, files.filter(f => pids.has(f.projectId)).length, open.filter(t => t.due && t.due <= soon).length];
    const box = root.querySelector('[data-pstats]'); if (box) $$('.st-ps b', box).forEach((b, i) => { b.textContent = vals[i]; });
    const pn = (id) => (live.find(p => p.id === id) || {}).name || '';
    const ev = [...reports.map(r => ({ t: r.updatedAt, l: `Rapport${r.date ? ' du ' + r.date : ''}`, p: r.projectId })), ...tasks.map(r => ({ t: r.updatedAt, l: r.title || 'Tâche', p: r.projectId })),
      ...files.map(r => ({ t: r.updatedAt, l: r.name || 'Fichier', p: r.projectId })), ...forms.map(r => ({ t: r.updatedAt, l: r.title || r.type || 'Formulaire', p: r.projectId }))]
      .filter(x => x.t && pids.has(x.p)).sort((a, b) => b.t - a.t).slice(0, 5);
    const ab = root.querySelector('[data-pact]'); if (ab && ab.isConnected) ab.innerHTML = ev.length ? ev.map(x => `<div class="st-pa"><span>${esc(x.l)}</span><small>${esc(pn(x.p))} · ${new Date(x.t).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}</small></div>`).join('')
      : '<div class="st-ok">Aucune activité pour le moment. Créez un projet avec le bouton +.</div>';
  }

  // ---------- Tableau de bord « Vue Direction » (organisation : administrateurs) — style SiteTeam UI Kit ----------
  // la taille d'entreprise suit le pack : Basic = petite · Business = moyenne · Enterprise = grande
  const TAILLE_L = { petite: 'Petite entreprise', moyenne: 'Entreprise moyenne', grande: 'Grande entreprise' };
  const dirOn = () => ready() && !perso() && !PV.get() && !Team.isCollab() && Team.isAdmin();
  function directionHTML() {
    if (!dirOn()) return '';
    const t = Team.taille(), P = plan(), title = t === 'grande' ? 'Vue Direction générale' : t === 'moyenne' ? 'Vue Direction' : 'Tableau de bord';
    const svcs = t === 'petite' ? [] : Team.companyServices().filter(x => x.k !== 'externe'), M = Team.members() || [];
    // v1.0.35 : accueil court — un titre, 4 chiffres sur une ligne, l'activité ; services et affectations passent dans le menu de l'espace
    return `<div class="st-dir" data-stdir>
      <div class="st-hd"><b>${title}</b><small>${esc(TAILLE_L[t] || '')} · ${esc(P.l)} · cette semaine</small></div>
      <div class="st-kpis k4">
        <button class="st-kpi" data-k="av"><span class="ic" style="--c:#2164A8">${icon('trend')}</span><b>…</b><small>Avancement</small></button>
        <button class="st-kpi" data-k="pj"><span class="ic" style="--c:#3D5A80">${icon('folder')}</span><b>…</b><small>Projets actifs</small></button>
        <button class="st-kpi" data-k="dec"><span class="ic" style="--c:#18866B">${icon('check')}</span><b>…</b><small>Décisions</small></button>
        <button class="st-kpi" data-k="al"><span class="ic" style="--c:#C2410C">${icon('alert')}</span><b>…</b><small>Alertes</small></button></div>
      <div class="st-perf"><div class="st-perf-h"><b>Activité des projets</b><small>8 dernières semaines</small></div><div class="st-perf-c" data-perf></div></div>
      ${svcs.length ? `<div class="st-dirsvc" data-dirsvc><div class="st-perf-h"><b>Par service</b><small>${svcs.length} actif${svcs.length > 1 ? 's' : ''}</small></div>
        ${svcs.map(s => `<div class="st-dsv" data-dsv="${esc(s.k)}" style="--c:${esc(s.c)}"><b>${esc(s.l)}</b><span data-dsv-av>…</span><span data-dsv-dec>…</span><span data-dsv-al>…</span></div>`).join('')}
      </div>` : ''}
    </div>`;
  }
  // v1.0.3xx (24/11/2026, demande du propriétaire : ventilation par service dans la Vue Direction) : attribution au mieux
  // (le modèle de données n'a pas de champ « service » direct sur les tâches) — tâche attribuée par correspondance du nom
  // saisi dans « Responsable » (task.assignee, texte libre) avec le nom d'un membre de ce service ; décision attribuée par
  // l'auteur du formulaire (f.aut, uid fiable) quand ce membre appartient au service.
  async function dirSvcBind(box, svcs, T, forms, ids) {
    if (!svcs.length) return;
    const M = Team.members() || [];
    const svcOfMember = (m) => m.service || tmRoleOf(m.role).s;
    const svcOfName = (name) => { if (!name) return ''; const n = String(name).trim().toLowerCase(); const m = M.find(x => (x.name || '').trim().toLowerCase() === n); return m ? svcOfMember(m) : ''; };
    const svcOfUid = (uid) => { const m = M.find(x => x.uid === uid); return m ? svcOfMember(m) : ''; };
    for (const s of svcs) {
      const row = box.querySelector(`[data-dsv="${s.k}"]`); if (!row) continue;
      const Ts = T.filter(t => svcOfName(t.assignee) === s.k);
      const av = Ts.length ? Math.round(100 * Ts.filter(isLifted).length / Ts.length) : null;
      const al = Ts.filter(isLate).length;
      const dec = forms.filter(f => ids.has(f.projectId) && f.vst === 'soumis' && svcOfUid(f.aut) === s.k).length;
      const av2 = row.querySelector('[data-dsv-av]'), dec2 = row.querySelector('[data-dsv-dec]'), al2 = row.querySelector('[data-dsv-al]');
      if (av2) av2.textContent = av == null ? '—' : av + '%'; if (av2) av2.title = 'Avancement';
      if (dec2) { dec2.textContent = String(dec); dec2.title = 'Décisions en attente'; dec2.classList.toggle('warn', dec > 0); }
      if (al2) { al2.textContent = String(al); al2.title = 'Alertes'; al2.classList.toggle('warn', al > 0); }
    }
  }
  async function dirBind(root) {
    const box = root && root.querySelector('[data-stdir]'); if (!box) return;
    const pj = box.querySelector('[data-a=dir-proj]'); if (pj) pj.onclick = () => { const n = document.querySelector('.st-bnav [data-n=proj]'); if (n) n.click(); else { const s = document.querySelector('.h2-sec'); if (s) s.scrollIntoView({ behavior: 'smooth' }); } };
    box.querySelectorAll('[data-a=dir-svc]').forEach(b => b.onclick = () => Team.openCompany('org'));
    const af = box.querySelector('[data-a=dir-aff]'); if (af) af.onclick = () => Affectations.open();
    try {
      const projects = (await DB.all('projects')).filter(p => !p.deleted && !p.archived && Team.canProject(p.id));
      const ids = new Set(projects.map(p => p.id));
      const [tasks, recs, forms, links, reps] = await Promise.all(['tasks', 'receptions', 'forms', 'links', 'reports'].map(k => DB.all(k).catch(() => [])));
      const T = tasks.filter(x => ids.has(x.projectId));
      // avancement : moyenne des projets suivis en « Avancement » ; sinon part des réserves levées
      const av = typeof avHomeStats === 'function' ? projects.map(p => { try { return avHomeStats(p, links); } catch (e) { return null; } }).filter(x => x && x.locs) : [];
      const pct = av.length ? Math.round(av.reduce((a, x) => a + x.pct, 0) / av.length) : T.length ? Math.round(100 * T.filter(isLifted).length / T.length) : null;
      const dec = forms.filter(f => ids.has(f.projectId) && f.vst === 'soumis' && Team.canValidateForm(f)).length;
      const pvOld = recs.filter(d => ids.has(d.projectId) && d.type !== 'Bétonnage').flatMap(d => (d.rows || []).filter(pvMissing).map(() => d.date)).filter(dt => daysSince(dt) >= 3).length;
      const al = T.filter(isLate).length + pvOld + projects.reduce((a, p) => a + (p.rappels || []).filter(x => !x.done && x.at && x.at.slice(0, 10) < todayISO()).length, 0);
      const set = (k, v, warn) => { const b = box.querySelector(`[data-k=${k}] b`); if (b) { b.textContent = v; b.closest('.st-kpi').classList.toggle('warn', !!warn); } };
      set('av', pct == null ? '—' : pct + '%'); set('pj', String(projects.length).padStart(2, '0')); set('dec', String(dec).padStart(2, '0'), dec > 0); set('al', String(al).padStart(2, '0'), al > 0);
      box.querySelector('[data-k=al]').onclick = box.querySelector('[data-k=dec]').onclick = async () => { if (typeof briefingShow === 'function') { const act = await briefingShow(); if (act) act(); } };
      box.querySelector('[data-k=pj]').onclick = () => { const n = document.querySelector('.st-bnav [data-n=proj]'); if (n) n.click(); };
      const dsv = box.querySelector('[data-dirsvc]'); if (dsv) await dirSvcBind(box, Team.taille() === 'petite' ? [] : Team.companyServices().filter(x => x.k !== 'externe'), T, forms, ids);
      // activité : éléments créés ou modifiés par semaine (réserves, réceptions, PV, rapports)
      const W = 8, now = Date.now(), wk = 7 * 864e5, bins = Array(W).fill(0);
      for (const x of [...T, ...recs, ...forms, ...reps]) { if (!ids.has(x.projectId)) continue; const i = W - 1 - Math.floor((now - (x.updatedAt || 0)) / wk); if (i >= 0 && i < W) bins[i]++; }
      const c = box.querySelector('[data-perf]'); if (c) c.innerHTML = perfSvg(bins);
    } catch (e) { console.warn('direction', e); }
  }
  function perfSvg(v) {
    const w = 320, h = 110, mx = Math.max(1, ...v), step = w / (v.length - 1), y = (n) => h - 12 - (n / mx) * (h - 28);
    const pts = v.map((n, i) => [Math.round(i * step), Math.round(y(n))]);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ');
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Activité par semaine : ${v.join(', ')}">
      ${[0.25, 0.5, 0.75].map(f => `<line x1="0" x2="${w}" y1="${Math.round(h * f)}" y2="${Math.round(h * f)}" class="gl"/>`).join('')}
      <path d="${d} L${w} ${h} L0 ${h} Z" class="ar"/><path d="${d}" class="ln"/>
      <circle cx="${pts[pts.length - 1][0] - 4}" cy="${pts[pts.length - 1][1]}" r="5" class="pt"/></svg>
      <div class="st-perf-x"><span>S-7</span><span>Cette semaine · ${v[v.length - 1]}</span></div>`;
  }
  // ---------- Tableau de bord du SERVICE (membres non administrateurs) : en-tête navy + 4 chiffres propres au service ----------
  const svcOn = () => ready() && !perso() && !PV.get() && !Team.isCollab() && !Team.isAdmin();
  const grpOf = () => { const P = typeof Org !== 'undefined' && Org.poste && Org.poste(); return (P && typeof SVC_GROUP !== 'undefined' && SVC_GROUP[P.svc.k]) || 'trav'; };
  const SVC_KPI = {
    qual: [['pvr', 'inbox', 'PV à récupérer', '#C2410C'], ['res', 'wrench', 'Réserves ouvertes', '#2164A8'], ['rec', 'layers', 'Réceptions (7 j)', '#5B4BA8'], ['lev', 'check', 'Levées (7 j)', '#18866B']],
    trav: [['res', 'wrench', 'Réserves ouvertes', '#2164A8'], ['late', 'clock', 'En retard', '#C2410C'], ['rap', 'report', 'Rapports (7 j)', '#5B4BA8'], ['lev', 'check', 'Levées (7 j)', '#18866B']],
  };
  function serviceHTML() {
    if (!svcOn()) return '';
    const P = Org.poste && Org.poste(), R = tmRoleOf(roleKey()), sv = serviceOf((Team.me() || {}).service || R.s), C = Team.company() || {};
    const uni = Team.taille() === 'petite', K = uni ? SVC_KPI.trav : SVC_KPI[grpOf()] || SVC_KPI.trav;
    // v1.0.34 : petite entreprise (Basic) = interface unique, sans service ; Business / Enterprise = tableau du service
    const [tone,ic] = stVisual(sv.k,sv.c);
    return `<div class="st-dir${uni?'':' st-svc-home'}" data-stsvc style="${stVisualStyle(tone)}">
      <div class="st-hd">${uni?'':`<span class="st-node-icon">${icon(ic)}</span>`}<b>${uni ? 'Mon entreprise' : `Service ${esc(sv.l)}`}</b><small>${esc([Team.me() && Team.me().role, ...((Team.me() || {}).postes || [])].filter(Boolean).map(k => tmRoleOf(k).l).join(' + ') || R.l)} · aujourd'hui</small></div>
      <div class="st-kpis k4">${K.map(([k, e, l, c]) => `<button class="st-kpi" data-k="${k}"><span class="ic" style="--c:${c}">${icon(e)}</span><b>…</b><small>${l}</small></button>`).join('')}</div>
    </div>`;
  }
  async function svcBind(root) {
    const box = root && root.querySelector('[data-stsvc]'); if (!box) return;
    const pj = box.querySelector('[data-a=dir-proj]'); if (pj) pj.onclick = () => { const n = document.querySelector('.st-bnav [data-n=proj]'); if (n) n.click(); else { const s = document.querySelector('.h2-sec'); if (s) s.scrollIntoView({ behavior: 'smooth' }); } };
    try {
      const projects = (await DB.all('projects')).filter(p => !p.deleted && Team.canProject(p.id)), ids = new Set(projects.map(p => p.id)), me = Team.uid();
      const [tasks, recs, forms, reps] = await Promise.all(['tasks', 'receptions', 'forms', 'reports'].map(k => DB.all(k).catch(() => [])));
      const T = tasks.filter(x => ids.has(x.projectId)), wk = new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10), w7 = Date.now() - 7 * 864e5;
      const V = {
        pvv: forms.filter(f => ids.has(f.projectId) && f.vst === 'soumis' && Team.canValidateForm(f)).length,
        pvr: recs.filter(d => ids.has(d.projectId) && d.type !== 'Bétonnage').reduce((a, d) => a + (d.rows || []).filter(pvMissing).length, 0),
        res: T.filter(x => !isLifted(x)).length, late: T.filter(isLate).length,
        rec: recs.filter(d => ids.has(d.projectId) && (d.date || '') >= wk).reduce((a, d) => a + (d.rows || []).filter(x => x.element).length, 0),
        rap: reps.filter(r => ids.has(r.projectId) && (r.date || '') >= wk).length, lev: T.filter(x => isLifted(x) && (x.updatedAt || 0) > w7).length,
      };
      box.querySelectorAll('.st-kpi').forEach(b => { const k = b.dataset.k, v = V[k] || 0; b.querySelector('b').textContent = String(v).padStart(2, '0'); b.classList.toggle('warn', ['pvv', 'pvr', 'late'].includes(k) && v > 0);
        b.onclick = async () => { if (typeof briefingShow === 'function') { const act = await briefingShow(); if (act) act(); } }; });
      const W = 8, now = Date.now(), bins = Array(W).fill(0);
      for (const x of [...T, ...recs, ...forms, ...reps]) { if (!ids.has(x.projectId)) continue; if (x.aut && x.aut !== me && x.by && x.by !== me) continue; const i = W - 1 - Math.floor((now - (x.updatedAt || 0)) / (7 * 864e5)); if (i >= 0 && i < W) bins[i]++; }
      const c = box.querySelector('[data-perf]'); if (c) c.innerHTML = perfSvg(bins);
    } catch (e) { console.warn('service', e); }
  }
  // ---------- couleurs professionnelles par famille d'outils (pictogrammes sur pastille teintée) ----------
  const CAT_C = { trav: '#2164A8', qual: '#18866B', etu: '#5B4BA8', fin: '#B7791F', org: '#3D5A80', all: '#2164A8' };
  const catOf = (k) => { const g = typeof DR_GROUPS !== 'undefined' && DR_GROUPS.find(x => x[2].includes(k)); return g ? g[0] : 'trav'; };
  const toolName = (k) => k.startsWith('x:') ? (({ anom: 'Tableau des anomalies', due: 'Tableau des échéances', bons: 'Bons & modèles à remplir', dwg: 'DWG → PDF · plans', pdf: 'Outils PDF', photo: 'Studio photo', board: 'Tableau de dessin' })[k.slice(2)] || k) : k === 'beton' ? 'Programme de bétonnage' : (SECTIONS[k].title || SECTIONS[k].label).split(' (')[0];
  // ---------- Mes outils par catégorie (Chantier · Qualité & sécurité · Études · Gestion · Projet & équipe) ----------
  // v1.0.35 : catégories en cartes (sans « Tous ») ; rien n'est déplié tant qu'on ne touche pas une catégorie.
  // L'ordre suit le service (membres) ou le type d'organisation (BET / architecte → Études ; labo / contrôle → Qualité).
  const ORG_FIRST = { bet: 'etu', archi: 'etu', labo: 'qual', bc: 'qual', moa: 'org' };
  const CAT_IC = { trav: 'hard', qual: 'shield', etu: 'ruler', fin: 'sheet', org: 'team', esp: 'grid', all: 'grid' };
  function stGroups(first) {
    const placed = new Set(DR_GROUPS.flatMap(g => g[2])), base = DR_GROUPS.map(g => g[0] === 'trav' ? [g[0], g[1], [...g[2], ...Object.keys(SECTIONS).filter(k => !placed.has(k))]] : g);
    const ordered = (() => { try { return !!localStorage.getItem('dr.ord'); } catch (e) { return false; } })();
    const L = typeof drLayout === 'function' ? drLayout(base) : base;
    return ordered ? L : L.slice().sort((a, b) => (b[0] === first) - (a[0] === first));
  }
  function toolsHTML() {
    if (!ready() || perso() || Team.isCollab() || typeof DR_GROUPS === 'undefined') return '';
    const first = Team.isAdmin() ? (ORG_FIRST[(Team.orgType() || {}).k] || 'trav') : grpOf(), ok = (k) => secShown(k) && k !== 'dashboard' && sectionOn(k) && Team.canSection(k);
    let G = stGroups(first).map(([g, l, ks]) => [g, l, ks.filter(ok)]).filter(g => g[2].length);
    if (Team.taille() === 'petite') G = G.length ? [['all', 'Outils essentiels', G.flatMap(g => g[2])]] : [];
    const esp = typeof espaceHome === 'function' ? espaceHome() : '';
    if (!G.length && !esp) return '';
    const open = App.toolCat || '';
    const cards = [...G.map(([g, l, ks]) => [g, g === 'qual' && svcq() ? 'Service Qualité' : l.replace(/^\S+\s/, ''), ks.length]), ...(esp ? [['esp', 'Espace métier', '']] : [])];
    return `<div class="st-tools" data-sttools><div class="h2-sec"><span>Mes outils</span><small>${G.reduce((a, g) => a + g[2].length, 0)}</small></div>
      <div class="st-tcats">${cards.map(([g, l, n]) => `<button class="${open === g ? 'on' : ''}" data-cat="${g}" style="--c:${CAT_C[g] || '#3D5A80'}"><i class="st-ico">${icon(CAT_IC[g] || 'grid')}</i><span><b>${esc(l)}</b>${n !== '' ? `<small>${n} outil${n > 1 ? 's' : ''}</small>` : '<small>Mon service</small>'}</span>${icon('chevdown')}</button>`).join('')}</div>
      ${G.map(([g, l, ks]) => `<div class="st-tcat" data-g="${g}" style="--c:${CAT_C[g] || 'var(--accent)'};${open === g ? '' : 'display:none'}"><div class="st-tgrid">${ks.map(k => `<button class="st-tool" data-tool="${k}" style="--c:${CAT_C[catOf(k)] || CAT_C[g] || 'var(--accent)'}"><i class="st-ico">${icon(SECTIONS[k].icon || 'grid')}</i><span>${esc(toolName(k))}</span></button>`).join('')}</div></div>`).join('')}
      ${esp ? `<div class="st-tcat st-esp" data-g="esp" style="--c:#3D5A80;${open === 'esp' ? '' : 'display:none'}">${esp}</div>` : ''}
      ${!open ? '<p class="st-thint">Touchez une catégorie pour afficher ses outils.</p>' : ''}</div>`;
  }
  // Les outils des volets métier gardent des pictogrammes sémantiques, indépendants de leur couleur.
  const ST_TOOL_ICONS={docq:'st_binders',clauses:'st_contract',visa:'st_stamp',rfi:'st_rfi',reception:'check',forms:'form',constat:'alert',labo:'flask',beton:'st_mixer',hse:'st_hse',hseplans:'plans',team:'team',org:'st_orgchart',reunions:'calendar',monespace:'user',models3d:'st_bim',maquette:'st_bim',calc:'st_calculator',materiaux:'st_rebar',materiel:'st_excavator',finance:'st_coins',avancement:'st_chart',lotsuivi:'layers',pointage:'clock',planning:'calendar'};
  const toolBtn = (k, g, tone) => `<button class="st-tool" data-tool="${k}" style="--c:${tone || CAT_C[catOf(k)] || CAT_C[g] || 'var(--accent)'}"><i class="st-ico">${icon((tone && ST_TOOL_ICONS[k]) || SECTIONS[k].icon || 'grid')}</i><span>${esc(toolName(k))}</span></button>`;
  // ---- Services en volets (Enterprise + Pro Service autonome) : un même gabarit pour chaque service — Administratif /
  // Terrain / Commun. Pour ajouter ou modifier un service ou ses outils : éditer SVC_SHELLS. Au niveau module (et non
  // dans renderProjectTools) pour que team.js/packpick.js puissent lister ces mêmes services via ST.SVC_SHELLS /
  // ST.INTERVENANTS (écran de choix du service, Pro Service autonome) sans dupliquer ces données.
  const COMMUN = { tabproj: 'com', localisation: 'com', visio: 'com', monespace: 'com', team: 'com', org: 'com', histo: 'com' };
  const SVC_SHELLS = [
    { k: 'qual', flag: 'svcqual', nom: 'Service Qualité', c: '#38d8d3', side: 'qual.side', tools: [], map: { docq: 'adm', clauses: 'adm', visa: 'adm', rfi: 'adm', reception: 'ter', forms: 'ter', constat: 'ter', labo: 'ter', beton: 'ter', ...COMMUN },
      ui: { adm: 'Documents, archives, clauses', ter: 'Réceptions, contrôles, PV, labo', com: 'Équipe, organigramme, mon espace' } },
    // v1.0.3xx : « Matériaux (Ferraillage) » ajouté au volet Terrain — c'était jusqu'ici l'unique outil mis en avant
    // sur l'ancien accueil dédié de Travaux (renderSvcTravaux, retiré) ; il reste donc accessible exactement comme
    // avant, maintenant via « Outils du projet » comme tous les autres outils du service (voir aussi FLAG_DEFAULT.materiaux, team.js).
    { k: 'travaux', flag: 'svctravaux', nom: 'Service Travaux', c: '#4ade80', tools: ['planning', 'reunions', 'gestion', 'pointage', 'avancement', 'suiviq', 'equipes', 'lotsuivi', 'beton', 'calc', 'models3d', 'materiaux'], map: { fichiers: 'adm', reports: 'adm', planning: 'adm', reunions: 'adm', gestion: 'adm', pointage: 'adm', plans: 'ter', tasks: 'ter', photos: 'ter', lotsuivi: 'ter', beton: 'ter', calc: 'ter', models3d: 'ter', suiviq: 'ter', equipes: 'ter', materiaux: 'ter', avancement: 'com', ...COMMUN },
      ui: { adm: 'Planning, réunions, gestion', ter: 'Suivi des lots, béton, avancement', com: 'Équipe, organigramme, mon espace' } },
    { k: 'hse', flag: 'svchse', nom: 'Service HSE', c: '#fb7185', tools: ['hse', 'hseplans', 'constat', 'forms', 'pointage', 'reunions'], map: { reunions: 'adm', forms: 'adm', pointage: 'adm', hseplans: 'ter', hse: 'ter', constat: 'ter', ...COMMUN },
      ui: { adm: 'Réunions, formulaires, effectifs', ter: 'Inspections, constats, sécurité', com: 'Équipe, organigramme, mon espace' } },
    { k: 'topo', flag: 'svctopo', nom: 'Service Topographique', c: '#0891b2', tools: ['calc', 'models3d', 'maquette', 'avancement'], map: { models3d: 'adm', maquette: 'adm', calc: 'ter', avancement: 'ter', ...COMMUN },
      ui: { adm: 'Plans, maquettes, modèles', ter: 'Calculs, implantation, relevés', com: 'Équipe, organigramme, mon espace' } },
    { k: 'labo', flag: 'svclabo', nom: 'Service Laboratoire', c: '#8b5cf6', tools: ['labo', 'beton', 'forms', 'docq'], map: { docq: 'adm', forms: 'adm', labo: 'ter', beton: 'ter', ...COMMUN },
      ui: { adm: 'Documents, formulaires', ter: 'Essais, prélèvements, béton', com: 'Équipe, organigramme, mon espace' } },
    // v1.0.2xx : Études (aut_5) et Finance (aut_10) — mêmes outils que les catégories génériques « Études & 3D »
    // et « Gestion & finance » (DR_GROUPS, org.js), simplement répartis en volets pour le Pro Service autonome.
    { k: 'etu', flag: 'svcetu', nom: 'Service Études', c: '#7c3aed', tools: ['rfi', 'visa', 'calc', 'models3d', 'maquette'], map: { rfi: 'adm', visa: 'adm', calc: 'ter', models3d: 'ter', maquette: 'ter', ...COMMUN },
      ui: { adm: 'RFI, visas', ter: 'Calculs, maquettes, 3D', com: 'Équipe, organigramme, mon espace' } },
    { k: 'fin', flag: 'svcfin', nom: 'Service Finance', c: '#16a34a', tools: ['finance', 'gestion', 'tce', 'avenants', 'pointage', 'st'], map: { finance: 'adm', gestion: 'adm', tce: 'adm', avenants: 'ter', pointage: 'ter', st: 'ter', ...COMMUN },
      ui: { adm: 'Finance, gestion, TCE', ter: 'Avenants, pointage, sous-traitants', com: 'Équipe, organigramme, mon espace' } },
  ];
  // ---- Niveau « Intervenants du projet » : l'Entreprise (ses services ci-dessus) + chaque intervenant externe = une organisation avec ses propres services, chacun en 3 volets. Structure seulement ; modifier ici pour ajuster les services d'un intervenant.
  const UI0 = { adm: 'Documents, plans, visas', ter: 'Terrain, contrôles, suivi', com: 'Équipe, organigramme, mon espace' };
  const mk = (k, nom, c, adm, ter, com) => ({ k, nom, c, tools: [...adm, ...ter], map: { ...Object.fromEntries(adm.map(t => [t, 'adm'])), ...Object.fromEntries(ter.map(t => [t, 'ter'])), ...(com ? Object.fromEntries(com.map(t => [t, 'com'])) : {}), ...COMMUN }, ui: UI0 });
  const INTERVENANTS = [
    { k: 'bet', e: '📐', nom: 'BET', c: '#7c3aed', flag: 'espbet', services: [
      mk('bet.struct', 'Structure', '#7c3aed', ['plans', 'docq', 'visa'], ['calc']), mk('bet.fluides', 'Fluides / Électricité', '#7c3aed', ['plans', 'docq', 'visa'], ['calc']),
      mk('bet.metre', 'Métré & estimation', '#7c3aed', ['gestion', 'docq'], ['calc']), mk('bet.exec', 'Suivi d\'exécution (visas)', '#7c3aed', ['visa', 'rfi', 'reunions'], ['constat'])] },
    { k: 'archi', e: '🏛️', nom: 'Architecte / MOE', c: '#db2777', flag: 'esparchi', services: [
      mk('archi.concep', 'Conception & plans', '#db2777', ['plans', 'clauses', 'docq'], ['models3d', 'maquette']), mk('archi.exec', 'Suivi d\'exécution', '#db2777', ['visa', 'rfi', 'reunions'], ['constat']),
      mk('archi.opc', 'Coordination (OPC)', '#db2777', ['planning', 'reunions'], ['avancement', 'lotsuivi'])] },
    { k: 'moa', e: '🏗️', nom: 'Maître d\'ouvrage / AMO', c: '#b45309', flag: 'espmoa', services: [
      mk('moa.budget', 'Programme & budget', '#b45309', ['gestion', 'docq', 'reunions'], []), mk('moa.valid', 'Validations & paiements', '#b45309', ['visa', 'gestion'], ['avancement']),
      mk('moa.tech', 'Suivi technique', '#b45309', ['reunions'], ['avancement', 'constat'])] },
    { k: 'bc', e: '🔍', nom: 'Bureau de contrôle', c: '#be123c', flag: 'espbc', services: [
      mk('bc.avis', 'Avis techniques', '#be123c', ['clauses', 'visa', 'docq'], []), mk('bc.ctrl', 'Contrôles chantier', '#be123c', ['forms'], ['constat', 'hse', 'reception']),
      mk('bc.recep', 'Réception', '#be123c', ['docq'], ['reception', 'constat'])] },
    { k: 'labo', e: '🧪', nom: 'Laboratoire (externe)', c: '#8b5cf6', flag: 'esplabo', services: [
      mk('labo.beton', 'Essais béton', '#8b5cf6', ['forms'], ['beton', 'labo']), mk('labo.sols', 'Sols / géotechnique', '#8b5cf6', ['forms', 'docq'], ['labo']),
      mk('labo.rapp', 'Rapports', '#8b5cf6', ['docq', 'forms'], [])] },
    { k: 'topo', e: '📍', nom: 'Topographe (externe)', c: '#0891b2', flag: 'esptopo', services: [
      mk('topo.impl', 'Implantation', '#0891b2', ['models3d'], ['calc']), mk('topo.rel', 'Relevés', '#0891b2', ['maquette'], ['calc', 'avancement']),
      mk('topo.asb', 'As-built', '#0891b2', ['plans', 'models3d', 'docq'], [])] },
    { k: 'at', e: '🤝', nom: 'Assistance technique / Délégué', c: '#4d7c0f', flag: 'espat', services: [
      mk('at.suivi', 'Suivi technique', '#4d7c0f', ['reunions', 'visa'], ['avancement', 'constat'])] },
  ];
  // Branches propres à une organisation titulaire, sans modifier le catalogue des partenaires invités.
  // Les boutons pointent exclusivement vers les sections natives et restent filtrés par ok().
  const OWN_BRANCH_SHELLS = [
    mk('bet.bim','BIM & coordination','#c084fc',['plans','docq'],['models3d','maquette']),
    mk('bet.doc','Documentation technique','#fbbf24',['docq','clauses','plans'],[]),
    mk('archi.bim','BIM & maquette','#c084fc',['plans'],['models3d','maquette']),
    mk('archi.finitions','Finitions & détails','#f472b6',['plans','clauses'],['constat']),
    mk('archi.doc','Documentation','#60a5fa',['docq','plans'],[]),
    mk('topo.ctrl','Contrôles géométriques','#60a5fa',['plans','docq'],['calc','constat']),
    mk('topo.calc','Calculs & coordonnées','#2dd4bf',['plans'],['calc']),
    mk('topo.mat','Instruments & matériel','#fbbf24',['docq'],['materiel']),
    mk('labo.prelev','Prélèvements','#c084fc',['forms'],['labo','beton']),
    mk('labo.trace','Traçabilité','#2dd4bf',['docq','forms'],['labo']),
    mk('labo.conf','Conformité matériaux','#4ade80',['docq','forms'],['labo','constat']),
    mk('opc.plan','Planning & jalons','#60a5fa',['planning'],['avancement']),
    mk('opc.coord','Coordination des lots','#22d3ee',['reunions','planning'],['lotsuivi','avancement']),
    mk('opc.rapp','Reporting & comptes rendus','#c084fc',['reunions','docq','rapports'],[]),
    mk('st.prod','Production & rendement','#4ade80',['planning','pointage'],['avancement','lotsuivi']),
    mk('st.fer','Armatures & suivi','#fb7185',['plans'],['materiaux','suiviq']),
    mk('st.mat','Matériel & affectations','#fbbf24',['docq'],['materiel']),
    mk('st.hse','Sécurité terrain','#fb7185',['forms'],['hse','constat'])
  ];
  const ALL_SHELLS = [...SVC_SHELLS, ...INTERVENANTS.flatMap(I => I.services), ...OWN_BRANCH_SHELLS];
  const ownBranchesOf = (orgKey, active) => Object.entries(ST_ORG_BRANCHES[orgKey] || {}).filter(([key])=>active.includes(key)).flatMap(([,branches])=>branches.map(([key,label])=>{const shell=ALL_SHELLS.find(S=>S.k===key);return shell?{...shell,nom:label}:null;}).filter(Boolean));
  // v1.0.2xx : Pro Service autonome — un intervenant (BET, Architecte, Bureau de contrôle, Laboratoire ou Topographe
  // externe, Assistance technique) peut aussi être choisi comme service autonome (demande du propriétaire : « même
  // principe pour les intervenants aussi ») — clé dédiée (iv_*, jamais dans le catalogue studio.json : Team.createService
  // accepte n'importe quelle clé) ; l'écran affiche alors TOUS les services de cet intervenant (déjà en 3 volets),
  // comme il les montre déjà aujourd'hui sous « Intervenants du projet » côté Entreprise.
  const IV_AUTO_KEY = { iv_bet: 'bet', iv_archi: 'archi', iv_moa: 'moa', iv_bc: 'bc', iv_labo: 'labo', iv_topo: 'topo', iv_at: 'at' };
  // ---------- v1.0.38 : accueil du projet — les outils de CE projet (type, fonctions du projet, service, pack), par catégorie ----------
  // Navigation locale uniquement : une sélection par espace/projet, jamais une autorisation.
  const serviceFocusByRoot = new WeakMap();
  function renderProjectTools(root, { shortcutsOnly = false } = {}) {
    const p = App.project; if (!p) return;
    const focusEnabled = ['enterprise','business'].includes(plan().k);
    const focusScope = JSON.stringify([Team.cid(),p.id]);
    const liveRoot = root.id === 'content' && root.isConnected;
    if (liveRoot && App.section === 'ptools') Quality360Route.unmount();
    let svcFocus = serviceFocusByRoot.get(root) || (liveRoot || shortcutsOnly ? currentProjectService : null) || null;
    if (!focusEnabled || (svcFocus && svcFocus.scope !== focusScope)) { svcFocus = null; serviceFocusByRoot.delete(root); }
    const ok = (k) => secShown(k) && k !== 'dashboard' && k !== 'ptools' && k !== 'settings' && sectionOn(k) && Team.canSection(k);
    const first = Team.isAdmin() ? (ORG_FIRST[(Team.orgType() || {}).k] || 'trav') : grpOf();
    // v1.0.63 : l'ordre et les groupes choisis par l'utilisateur (appui long sur un outil → déplacer vers une autre catégorie)
    const G0 = stGroups(first).map(([g, l, ks]) => [g, l, ks.filter(ok).filter(k => !(k === 'plans' && g === 'trav'))]).filter(g => g[2].length);   // v1.0.109 : « Plans » est dans le raccourci du haut
    // v1.0.112 : ordre des catégories choisi (appui long sur le titre : monter / descendre)
    let grpOrd = []; try { grpOrd = JSON.parse(localStorage.getItem('grp.ord') || '[]'); } catch (e) {}
    const gBase = G0.map(x => x[0]), gKeys = [...grpOrd.filter(g => gBase.includes(g)), ...gBase.filter(g => !grpOrd.includes(g))];
    // v1.0.2xx : Pro Service autonome — quand tout le pack correspond à un seul service du catalogue (ex. Service
    // Qualité, aut_0), demande du propriétaire : l'écran doit rester IDENTIQUE à celui de l'Entreprise (mêmes
    // raccourcis, mêmes « Intervenants du projet », mêmes volets Administratif/Terrain/Commun déjà construits —
    // voir plus bas, SVC_SHELLS/svcAcc), simplement sans les catégories génériques (Travaux/Études/Finance/
    // Organisation) qui n'ont pas de sens ici puisque la société EST ce service.
    // v1.0.2xx (suite) : généralisé aux autres services autonomes qui ont déjà un gabarit réel (SVC_SHELLS) —
    // HSE, Travaux, Études, Finance, Topographie, Laboratoire. Les services encore sans outils dédiés dans
    // l'appli (Méthodes, Planning, Matériel, Achats, Logistique, RH, Métré, Contrôle, OPC) gardent « Interface
    // standard » : leur donner de faux volets vides serait plus trompeur que de dire clairement qu'ils
    // attendent encore leurs outils.
    const AUTO_SHELL = { aut_0: 'qual', aut_1: 'hse', aut_2: 'travaux', aut_5: 'etu', aut_10: 'fin', aut_12: 'topo', aut_13: 'labo' };
    const company0 = Team.company() || {};
    // v1.0.3xx : demande du propriétaire — les volets dédiés (couleur + Administratif/Terrain/Commun) d'un Service
    // autonome ne sont offerts qu'à partir du pack Pro ; le pack Basic garde l'écran standard d'origine (catégories
    // génériques, sans volets) — même principe déjà appliqué à la barre de raccourcis rapides (qaOn, plus bas).
    // v1.0.3xx (24/11/2026) : « Pro Service autonome » (kind « service ») est retiré de l'onboarding et les comptes
    // déjà créés sont convertis en Entreprise normale (Team.migrateServiceKind, team.js) — mais leur svcKey est
    // conservé exprès pour que ce bypass continue de les reconnaître et de leur garder leurs volets dédiés, sans
    // aucun changement visible pour eux.
    const basicAutonomous = !!company0.svcKey && plan().k === 'basic';
    const proSvc = !!company0.svcKey && !basicAutonomous;
    const autoSvc = proSvc ? AUTO_SHELL[company0.svcKey] : null;
    // v1.0.2xx : même principe pour un intervenant choisi comme Pro Service autonome (voir IV_AUTO_KEY, module scope)
    const autoIv = (!autoSvc && proSvc) ? IV_AUTO_KEY[company0.svcKey] : null;
    const G = gKeys.map(g => G0.find(x => x[0] === g)).filter(Boolean).filter(g => !(autoSvc || autoIv) || g[0] === autoSvc);
    const T = projTypeOf(p.type) || {};
    // v1.0.46 : actions rapides en une rangée compacte, catégories dépliables (état mémorisé), rien sous le bouton « plans »
    let opened = null; try { opened = JSON.parse(localStorage.getItem('ptools.open') || 'null'); } catch (e) {}
    if (!Array.isArray(opened)) opened = G.length ? [G[0][0]] : [];
    // v1.0.109 : raccourcis du haut = ordre et masquage choisis (appui long) ; Plans en premier par défaut
    const configured = configuredServices(Team.company() || {});
    const focusedQuality = ['qual', 'sq'].includes(svcFocus?.service);
    const v6Bar = (liveRoot || shortcutsOnly) && Quality360Route.projectBarAvailable(p) &&
      (focusedQuality || !shortcutsOnly && configured.length === 1 && configured[0] === 'qualite');
    if (shortcutsOnly && !v6Bar) return false;
    const v6Shortcuts = {
      qhome: ['qhome', 'home', 'Principale', '#2058a6'],
      reception: ['reception', 'layers', 'Suivi technique', '#b72b48'],
      maquette: ['maquette', 'cube', 'Maquette 3D', '#2566ce'],
      models3d: ['models3d', 'cube', 'Modèles 3D', '#168447'],
      avancement: ['avancement', 'grid', 'Avancement', '#235eaa'],
      planning: ['planning', 'gantt', 'Planning', '#168447'],
    };
    const qaSpec = { ...(v6Bar ? v6Shortcuts : {}), plansqa: ['plansqa', (SECTIONS.plans || {}).icon || 'layers', 'Plans', v6Bar ? '#197EB0' : '#4f46e5'], avjour: ['avjour', 'trend', 'Avancement du jour', '#0d9488'], newpv: ['newpv', 'form', 'Nouveau PV', '#2563eb'], pbatch: ['pbatch', 'camera', 'Photos en masse', v6Bar ? '#158fbb' : '#7c3aed'] };
    const qaAvail = { plansqa: ok('plans'), avjour: typeof openAvJour === 'function' && ok('avancement'), newpv: typeof pvCreate === 'function' && Team.canSection('forms') !== false, pbatch: typeof openPhotoBatch === 'function' };
    if (v6Bar) Object.assign(qaAvail, Object.fromEntries(Object.keys(v6Shortcuts).map(k => [k, k === 'qhome' || ok(k)])));
    const qaKey = name => v6Bar ? 'qa.v6.' + JSON.stringify([Team.uid(), Team.cid(), p.id, name]) : 'qa.' + name;
    const qaRead = name => {
      try {
        const values = JSON.parse(localStorage.getItem(qaKey(name)) ?? localStorage.getItem('qa.' + name) ?? '[]');
        return Array.isArray(values) ? values : [];
      } catch { return []; }
    };
    const qaOrd = qaRead('ord'), qaHid = qaRead('hid');
    // v1.0.112 : sections ajoutées par l'utilisateur (bouton ＋) ; chaque raccourci garde son ordre
    const qaAdd = qaRead('add');
    // outils annexes (groupe « Outils ») utilisables aussi comme raccourcis : clés « x:… »
    const XT = { anom: ['alert', 'Tableau des anomalies'], due: ['calendar', 'Tableau des échéances'], bons: ['form', 'Bons & modèles à remplir'], dwg: ['layers', 'DWG → PDF · plans'], pdf: ['pdf', 'Outils PDF'], photo: ['camera', 'Studio photo'], board: ['brush', 'Tableau de dessin'] };
    const runX = (k) => { if (k === 'dwg' && typeof planToolsMenu === 'function') planToolsMenu(null); if (k === 'pdf') openPdfTools(); if (k === 'photo') photoStudioTool(); if (k === 'suivis' && typeof openSuivis === 'function') openSuivis(p); if (k === 'board') openBoardTool(); if (k === 'bons' && typeof openBons === 'function') openBons(p); if (k === 'due' && typeof openDueTable === 'function') openDueTable(p); if (k === 'anom' && typeof openAnomalies === 'function') openAnomalies(p); };
    const QA_PAL = ['#2563eb', '#0d9488', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#0891b2', '#b45309', '#4f46e5', '#be123c'];
    const qaCol = (k) => (v6Bar ? ['#2499d4','#168d7f','#187e80','#ac3858','#b7791f','#218850','#158fbb','#b45309','#197eb0','#be123c'] : QA_PAL)[[...String(k)].reduce((a, ch) => a + ch.charCodeAt(0), 0) % QA_PAL.length];
    const qaSpecOf = (k) => qaSpec[k] || (k.startsWith('x:') && XT[k.slice(2)] && qaAdd.includes(k) ? [k, XT[k.slice(2)][0], XT[k.slice(2)][1], '#B7791F'] : null) || (qaAdd.includes(k) && SECTIONS[k] ? [k, SECTIONS[k].icon || 'grid', toolName(k), qaCol(k)] : null);
    const qaAvailOf = (k) => (k in qaAvail) ? qaAvail[k] : k.startsWith('x:') ? qaAdd.includes(k) : (qaAdd.includes(k) && ok(k));
    const qaDefaults = v6Bar ? ['qhome', 'plansqa', ...Object.keys(qaSpec).filter(k => k !== 'plansqa' && k !== 'qhome')] : Object.keys(qaSpec);
    const qaKeys = [...new Set([...qaOrd.filter(k => qaSpecOf(k)), ...qaDefaults, ...qaAdd])];
    // 1.0.374 : raccourcis par service — outils communs (Plans, Maquette/Modèles 3D, Photos…) toujours présents ; outils métier (Avancement, rapports, PV…) seulement dans leur service.
    // Les raccourcis ajoutés à la main (＋) restent visibles partout.
    const QA_SVC = { reception: ['qual', 'travaux'], newpv: ['qual', 'labo', 'hse'], avjour: ['travaux', 'topo'], avancement: ['travaux', 'topo'], planning: ['travaux'], reports: ['travaux'], rapports: ['travaux'] };
    const qaSvc = (() => { const raw = (svcFocus && svcFocus.service) || (configured.length === 1 ? configured[0] : ''); const r = raw && typeof ServiceRegistry !== 'undefined' ? ServiceRegistry.resolve(raw) : null; return r ? r.key : ''; })();
    const qaForSvc = k => !qaSvc || qaAdd.includes(k) || !QA_SVC[k] || QA_SVC[k].includes(qaSvc);
    const QA = qaKeys.filter(k => qaAvailOf(k) && !qaHid.includes(k) && qaForSvc(k)).map(k => qaSpecOf(k)).filter(Boolean);
    const qaSave = (ord, hid, add) => { try { localStorage.setItem(qaKey('ord'), JSON.stringify(ord)); localStorage.setItem(qaKey('hid'), JSON.stringify(hid)); if (add) localStorage.setItem(qaKey('add'), JSON.stringify(add)); } catch (e) {} };
    const shortcutsMarkup = help => `<div class="st-qa ${Math.max(1, QA.length) <= 4 ? 'qa-l' : Math.max(1, QA.length) <= 8 ? 'qa-m' : 'qa-s'}" style="--n:${Math.max(1, QA.length)}">${QA.map(([k, ic, l, c]) => `<button class="st-qa-b" data-a="${k}" style="--c:${c}">${(() => { const d3 = typeof DockIcons3D !== 'undefined' ? DockIcons3D.svg(k, ic) : ''; return d3 ? `<i class="ic3d">${d3}</i>` : `<i>${icon(ic)}</i>`; })()}<span>${l}</span></button>`).join('')}${QA.length ? '' : `<button class="st-qa-b st-qa-add" data-a="qaadd" style="--c:#475569"><i>${icon('plus')}</i><span>Ajouter</span></button>`}</div>
      ${help ? '<p class="st-thint2" style="margin:-4px 0 6px">Appui long sur la barre : ajouter · réorganiser · retirer</p>' : ''}`;
    function bindShortcuts() {
      const npv = root.querySelector('[data-a=newpv]'); if (npv) npv.onclick = async () => { const f = await pvCreate(p); if (f) { await openFormDetail(f); } };
      const pb = root.querySelector('[data-a=pbatch]'); if (pb) pb.onclick = () => openPhotoBatch(p);
      const pl = root.querySelector('[data-a=plansqa]'); if (pl) pl.onclick = () => { App.section = 'plans'; App.search = ''; renderSection(); };
      // v1.0.112 : ＋ → choisir n'importe quelle section pour le raccourci du haut
      root.querySelectorAll('.st-qa-b').forEach(b => { const k = b.dataset.a;
        if (v6Bar && k === 'qhome') { b.onclick = () => { if (!Quality360Route.navigate('home')) {
          if (shortcutsOnly) { App.section = 'ptools'; App.search = ''; renderSection(); }
          else renderProjectTools(root);
        }
        root.scrollTop = 0; }; return; }
        if (k && (qaAdd.includes(k) || v6Bar && Object.prototype.hasOwnProperty.call(v6Shortcuts, k))) b.onclick = () => {
          if (k.startsWith('x:')) return runX(k.slice(2));
          if (!ok(k)) return;
          if (v6Bar && k === 'reception') { App.recTab = null; if (Quality360Route.navigate('technical')) return; }
          App.section = k; App.search = ''; renderSection();
        };
      });
      const qaAddFlow = async () => {
        const opts = [...Object.keys(SECTIONS).filter(k => k !== 'dashboard' && ok(k) && !QA.some(q => q[0] === k)).map(k => ({ value: k, label: toolName(k) })), ...Object.keys(XT).filter(x => !QA.some(q => q[0] === 'x:' + x)).map(x => ({ value: 'x:' + x, label: XT[x][1] + ' (outil)' }))];
        if (v6Bar) for (const k of ['qhome', 'plansqa', 'avjour', 'newpv', 'pbatch'])
          if (qaAvailOf(k) && !QA.some(q => q[0] === k)) opts.unshift({ value: k, label: qaSpec[k][2] });
        if (!opts.length) { toast('Toutes les sections sont déjà en raccourci'); return; }
        const r = await formSheet('Ajouter un raccourci', [{ name: 'k', label: 'Section', type: 'select', value: opts[0].value, options: opts }], { okLabel: 'Ajouter' });
        if (!r || !r.k) return; const add = qaAdd.includes(r.k) || qaSpec[r.k] ? qaAdd : [...qaAdd, r.k]; qaSave(qaKeys.includes(r.k) ? qaKeys : [...qaKeys, r.k], qaHid.filter(x => x !== r.k), add); renderProjectTools(root, { shortcutsOnly }); };
      const qaAddB = root.querySelector('[data-a=qaadd]'); if (qaAddB) qaAddB.onclick = qaAddFlow;
      // appui long sur un raccourci : gauche / droite / masquer / tout réafficher
      // v1.0.114 : appui long fiable (pointeur + menu contextuel natif) sur tous les raccourcis, y compris ceux ajoutés
      const qaMenu = async (k) => {
        const cur = qaKeys.filter(x => qaAvailOf(x) && !qaHid.includes(x)), i = cur.indexOf(k);
        const v = await menu((qaSpecOf(k) || [0, 0, toolName(k)])[2], [...(i > 0 ? [{ label: '← Déplacer à gauche', icon: 'back', value: 'l' }] : []), ...(i >= 0 && i < cur.length - 1 ? [{ label: 'Déplacer à droite →', icon: 'chevright', value: 'r' }] : []), { label: 'Ajouter un raccourci', icon: 'plus', value: 'add' }, { label: 'Retirer ce raccourci', icon: 'trash', danger: true, value: 'hide' }]);
        if (!v) return;
        if (v === 'add') return qaAddFlow();
        let ord = [...qaKeys], hid = [...qaHid];
        if (v === 'l' || v === 'r') { const j = v === 'l' ? i - 1 : i + 1, x = ord.indexOf(cur[i]), y = ord.indexOf(cur[j]); [ord[x], ord[y]] = [ord[y], ord[x]]; }
        if (v === 'hide') hid.push(k);
        qaSave(ord, hid); renderProjectTools(root, { shortcutsOnly });
      };
      root.querySelectorAll('.st-qa-b:not(.st-qa-add)').forEach(b => { const k = b.dataset.a; if (!qaSpecOf(k)) return;
        let tm = null, fired = false;
        b.style.userSelect = 'none'; b.style.webkitTouchCallout = 'none';
        b.addEventListener('pointerdown', () => { fired = false; clearTimeout(tm); tm = setTimeout(() => { fired = true; try { navigator.vibrate && navigator.vibrate(15); } catch (e) {} qaMenu(k); }, 500); });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => clearTimeout(tm)));
        b.addEventListener('contextmenu', (e) => { e.preventDefault(); clearTimeout(tm); if (!fired) { fired = true; qaMenu(k); } });
        b.addEventListener('click', (e) => { if (fired) { e.preventDefault(); e.stopImmediatePropagation(); fired = false; } }, true); });
      // appui long sur la barre : ajouter · réorganiser (choisir un raccourci à déplacer) · réafficher les masqués
      const qaBar = root.querySelector('.st-qa');
      if (qaBar) {
        const barMenu = async () => {
          const cur = qaKeys.filter(x => qaAvailOf(x) && !qaHid.includes(x));
          const v = await menu('Raccourcis', [{ label: 'Ajouter un raccourci', icon: 'plus', value: 'add' }, ...(cur.length > 1 ? [{ label: 'Réorganiser (choisir un raccourci à déplacer)', icon: 'rows', value: 'ord' }] : []),]);
          if (v === 'add') return qaAddFlow();
          if (v === 'ord') { const k = await menu('Quel raccourci déplacer ?', cur.map(x => ({ label: (qaSpecOf(x) || [0, 0, toolName(x)])[2], value: x }))); if (k) return qaMenu(k); }
        };
        let tb = null;
        qaBar.addEventListener('pointerdown', (e) => { if (e.target !== qaBar) return; clearTimeout(tb); tb = setTimeout(() => { try { navigator.vibrate && navigator.vibrate(15); } catch (er) {} barMenu(); }, 500); });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => qaBar.addEventListener(ev, () => clearTimeout(tb)));
        qaBar.addEventListener('contextmenu', (e) => { if (e.target === qaBar) { e.preventDefault(); barMenu(); } });
      }
    }
    if (shortcutsOnly) {
      root.innerHTML = '<div class="st-ptools-p">' + shortcutsMarkup(false) + '</div>';
      bindShortcuts();
      return true;
    }
    // v1.0.2xx : réservé au pack Enterprise (Basic et autres packs : liste d'origine) — le service Qualité se déplie en deux volets — Administratif (bureau) et Terrain (chantier) — plus un volet Commun ; la répartition se règle (⚙️)
    // organisation partenaire invitée (Team.sharedOf) : son rôle dans le projet (bet, architecte, bcontrole…) lui ouvre SON espace d'intervenant, et seulement lui — jamais l'Entreprise ni les autres intervenants ; ses outils restent bornés par les accès (voir / modifier) donnés à l'invitation
    const IV_OF_ROLE = { mo: 'moa', mod: 'moa', architecte: 'archi', bet: 'bet', bcontrole: 'bc', labo: 'labo', topoext: 'topo' };
    const partnerSh = () => { try { return Team.sharedOf(p.id) || null; } catch (e) { return null; } };
    const singleKey = focusEnabled && !partnerSh() && !Team.isPerso() && configured.length===1 ? configured[0] : '';
    const singleShell = singleKey ? SVC_SHELLS.find(S=>SVC_TM_KEY[S.k]===singleKey) : null;

    const ivMine = () => { const sh = partnerSh(); return sh ? INTERVENANTS.find(I => I.k === IV_OF_ROLE[sh.role]) || null : null; };
    const ivList = () => { const sh = partnerSh(); return sh ? [ivMine()].filter(I => I && Team.flag(I.flag)) : INTERVENANTS.filter(I => Team.flag(I.flag)); };
    const ivOn = () => ivList().length > 0;
    const ownType = ready() && !Team.isPerso() && !partnerSh() && ['business','enterprise'].includes(plan().k) ? Team.orgType() : null;
    // Préférence de navigation uniquement, jamais une autorisation. Les anciennes sociétés sans préférence gardent tous leurs pôles.
    const pref=company0.metierBranches;
    const ownBranches = ownType ? ownBranchesOf(ownType.k,Team.companyServices().filter(S=>Team.svcOpen(S.k)).map(S=>S.k)).filter(S=>!pref||pref.org!==ownType.k||!Array.isArray(pref.keys)||pref.keys.includes(S.k)) : [];
    const ownOn = !basicAutonomous && !!(ownType && ST_ORG_BRANCHES[ownType.k]);
    const entOn = () => ivOn() && !partnerSh() && !ownOn && !autoSvc && !autoIv;
    const QS_NAMES = { adm: ['📁', 'Administratif'], ter: ['🏗️', 'Terrain'], com: ['🔗', 'Commun'] };
    const QS_COL = { adm: ['folder', '#2563eb'], ter: ['hard', '#16a34a'], com: ['team', '#7c3aed'] };
    // volets autorisés à la personne : choisis par l'administrateur dans l'organigramme (vide = les deux) ; l'administrateur voit tout
    const qsAllowed = () => { try { if (!ready() || Team.isAdmin()) return ['adm', 'ter', 'com']; const m = window.MonEspace && MonEspace.meOf(p), v = m && m.volet; return v === 'adm' ? ['adm', 'com'] : v === 'ter' ? ['ter', 'com'] : ['adm', 'ter', 'com']; } catch (e) { return ['adm', 'ter', 'com']; } };
    const qsKey = (S) => S.side || ('svc.side.' + S.k);
    const qsMap = (S) => { let u = {}; try { u = JSON.parse(localStorage.getItem(qsKey(S)) || '{}') || {}; } catch (e) {} return { ...S.map, ...u }; };
    const qsMine = () => { try { const k = (typeof Org !== 'undefined' && Org.poste && (Org.poste() || {}).k) || ''; return ['tsq', 'ctrl'].includes(k) ? 'ter' : 'adm'; } catch (e) { return 'adm'; } };
    // Retirer uniquement le raccourci HSE du dossier Qualité, même s'il vient d'une catégorie héritée.
    const qsTools = (S, ks) => [...new Set([...(ks || []), ...S.tools, ...Object.keys(S.map)])].filter(k => SECTIONS[k] && ok(k) && !(S.k === 'qual' && k === 'hse'));
    const svcSplit = (S, ks) => {
      const M = qsMap(S), all = qsTools(S, ks), pre = S.k === 'qual' ? '' : S.k + '.', tone=stVisual(S.k,S.c)[0];
      let op = null; try { op = JSON.parse(localStorage.getItem('ptools.qs') || 'null'); } catch (e) {} if (!Array.isArray(op)) op = [pre + qsMine()];
      return qsAllowed().map(v => { const L = all.filter(k => (M[k] || 'ter') === v); if (!L.length) return '';
        return `<details class="st-qs" data-qs="${pre}${v}" ${op.includes(pre + v) ? 'open' : ''}><summary style="--c:${tone}"><i class="st-qs-ic">${icon(QS_COL[v][0])}</i><span><b>${QS_NAMES[v][1]}</b><small>${esc(S.ui[v])}</small></span><em>${L.length}</em><i class="st-chev">${icon('chevdown')}</i></summary><div class="st-tgrid">${L.map(k => toolBtn(k, 'qual', tone)).join('')}</div></details>`; }).join('')
        + `<button class="st-qs-set" data-a="qsset" data-svc="${S.k}">⚙️ Répartition Administratif / Terrain / Commun</button>`;
    };
    let subOp = null; try { subOp = JSON.parse(localStorage.getItem('ptools.sub') || 'null'); } catch (e) {} if (!Array.isArray(subOp)) subOp = [];
    const nodeTitle=(title,ic,sub)=>`<span class="st-node-icon">${icon(ic)}</span><span class="st-node-copy"><b>${esc(title)}</b><small>${esc(sub)}</small></span><i class="st-chev">${icon('chevdown')}</i>`;
    const svcAcc = (S, ks, sub) => {
      const qualityPanel = S.k === 'qual' && Quality360Route.available(p);
      const [serviceTone,ic]=stVisual(S.k,S.c), tone=S.k==='qual'?'#38d8d3':serviceTone, g=S.k==='qual'?'sq':'sv-'+S.k, openedNow=!focusEnabled&&(sub?subOp.includes(S.k):opened.includes(g));
      const label=qsAllowed().filter(v=>qsTools(S,ks).some(k=>(qsMap(S)[k]||'ter')===v)).length+' volets accessibles';
      return `<details class="st-tcat st-svc-node ${sub?'st-sub':'st-acc'}${(qualityPanel || Team.qualityV3() && S.k === 'qual') ? ' qv-service' : ''}" ${sub?'data-sg="'+S.k+'"':'data-g="'+g+'"'} style="--c:${tone};${stVisualStyle(tone)}" ${openedNow?'open':''}><summary class="st-tcat-h">${nodeTitle(S.nom,ic,label)}</summary><div class="st-volets"><div class="st-tree-connector" aria-hidden="true"></div>${qualityPanel && liveRoot ? '<div data-quality360-inline></div>' : svcSplit(S,ks)}</div></details>`;
    };
    // Organisation → services → volets → outils existants ; les filtres d'accès restent ceux de qsTools/ok.
    const orgAcc = (g, titre, c, inner, n) => { const [tone,ic]=stOrgVisual(g==='iv-ent'?'entreprise':g.slice(3));
      return `<details class="st-tcat st-acc st-org-node" data-g="${g}" style="--c:${tone};${stVisualStyle(tone)}" ${opened.includes(g)?'open':''}><summary class="st-tcat-h">${nodeTitle(titre,ic,n+' services')}</summary><div class="st-orgin"><div class="st-tree-connector" aria-hidden="true"></div>${inner}</div></details>`;
    };
    const entSvcs = () => [...(svcq() && svcChosen('qual') ? [svcAcc(SVC_SHELLS[0], (G.find(x => x[0] === 'qual') || [0, 0, []])[2], true)] : []), ...SVC_SHELLS.slice(1).filter(S => Team.flag(S.flag) && svcChosen(S.k)).map(S => svcAcc(S, [], true))];
    const ownHtml = () => {
      if(!ownOn)return '';
      const shells=ownBranches.filter(S=>qsTools(S,[]).some(k=>qsAllowed().includes(qsMap(S)[k]||'ter')));
      if(!shells.length)return '';
      const [tone,ic]=stOrgVisual(ownType.k);
      return `<div class="st-service-tree st-own-tree" data-own-org="${esc(ownType.k)}" style="${stVisualStyle(tone)}"><div class="st-tree-root"><span class="st-node-icon">${icon(ic)}</span><span><b>${esc(ownType.l)}</b><small>Mon organisation · ${shells.length} pôles métier accessibles</small></span></div><div class="st-tree-connector" aria-hidden="true"></div><div class="st-own-grid">${shells.map(S=>svcAcc(S,[],true)).join('')}</div></div>`;
    };
    const ivHtml = () => { if (basicAutonomous || !ivOn()) return ''; const E = entOn() ? entSvcs() : [];
      return `<div class="st-service-tree"><div class="st-tree-root"><span class="st-node-icon">${icon('layers')}</span><span><b>Intervenants du projet</b><small>Organisations · services · outils métier</small></span></div><div class="st-tree-connector" aria-hidden="true"></div>`
        + (entOn() ? orgAcc('iv-ent', 'Entreprise BTP', '#0d9488', E.join('') || '<p class="st-thint2" style="padding:8px">Aucun service activé</p>', E.length) : '')
        + ivList().filter(I=>!ownOn||I.k!==ownType.k).map(I => orgAcc('iv-' + I.k, I.nom, I.c, I.services.map(S => svcAcc(S, [], true)).join(''), I.services.length)).join('')+'</div>'; };
    const qsSet = async (S, ks) => {
      const M = qsMap(S), all = qsTools(S, ks);
      for (;;) { const v = await menu(`${S.nom} : où ranger chaque outil ?`, [...all.map(k => ({ label: `${toolName(k)} — ${QS_NAMES[M[k] || 'ter'][1]}`, value: k })), { label: 'Terminé', icon: 'check', value: '__ok' }]); if (!v || v === '__ok') break;
        const w = await menu(toolName(v), ['adm', 'ter', 'com'].map(x => ({ label: `${QS_NAMES[x][0]} ${QS_NAMES[x][1]}`, value: x, checked: (M[v] || 'ter') === x })));
        if (w) { M[v] = w; try { localStorage.setItem(qsKey(S), JSON.stringify(M)); } catch (e) {} } }
      renderProjectTools(root); };
    const qualKs = (G.find(x => x[0] === 'qual') || [0, 0, []])[2];
    // v1.0.? : raccourcis rapides (Plans, Photos en masse…) retirés du pack Basic (demande du propriétaire) —
    // Basic doit rester simple comme à l'origine ; la barre réapparaît à partir de Pro.
    const qaOn = plan().k !== 'basic';
    root.innerHTML = `<div class="st-ptools-p">
      <div class="st-hd"><b>${esc(T.e || '🏗️')} ${esc(p.name)}</b><small>${esc(T.n || 'Projet')}${p.address ? ' · ' + esc(p.address) : ''}</small></div>
      ${qaOn ? shortcutsMarkup(true) : ''}
      ${ownHtml()}
      ${ivHtml()}
      ${G.map(([g, l, ks]) => { const shellHere = autoSvc === g ? SVC_SHELLS.find(S => S.k === g) : (!basicAutonomous && g === 'qual' && svcq() && svcChosen('qual') ? SVC_SHELLS[0] : null);
        return (shellHere ? '' : `<details class="st-tcat st-acc" data-g="${g}" style="--c:${CAT_C[g] || 'var(--accent)'}" ${opened.includes(g) ? 'open' : ''}><summary class="st-tcat-h">${esc(l.replace(/^\S+\s/, ''))}<small>${ks.length}</small><i class="st-chev">${icon('chevdown')}</i></summary>
        <div class="st-tgrid">${ks.map(k => toolBtn(k, g)).join('')}</div></details>`) + `${shellHere && !entOn() ? svcAcc(shellHere, ks) : ''}`; }).join('')}
      ${basicAutonomous || entOn() || autoIv ? '' : SVC_SHELLS.slice(1).filter(S => autoSvc ? S.k === autoSvc && !G.some(x => x[0] === S.k) : Team.flag(S.flag) && svcChosen(S.k)).map(S => svcAcc(S, [])).join('')}
      ${autoIv ? (INTERVENANTS.find(I => I.k === autoIv) || { services: [] }).services.map(S => svcAcc(S, [], true)).join('') : ''}
      <details class="st-tcat st-acc" data-g="biblio" style="--c:#5B4BA8" ${opened.includes('biblio') ? 'open' : ''}><summary class="st-tcat-h">Bibliothèque métier<small>${esc(plan().l)}</small><i class="st-chev">${icon('chevdown')}</i></summary>
        <div class="st-tgrid" style="grid-template-columns:1fr"><button class="st-pb st-pb-lib" data-a="library" style="margin:0">${icon('grid')}<span><b>Ouvrir la bibliothèque</b><small>Outils réunis et classés selon votre service · pack ${esc(plan().l)}</small></span>${icon('chevright')}</button></div></details>
      <details class="st-tcat st-acc" data-g="tableaux" style="--c:#2563EB" ${opened.includes('tableaux') ? 'open' : ''}><summary class="st-tcat-h">Tableaux<small>5</small><i class="st-chev">${icon('chevdown')}</i></summary>
        <div class="st-tgrid">${[['alertes', 'alert', 'Alertes'], ['points', 'pin', 'Points d\'intérêt'], ['photos', 'camera', 'Photos'], ['anom', 'alert', 'Anomalies'], ['due', 'calendar', 'Échéances']].map(([k, ic, l]) => `<button class="st-tool" data-tabtool="${k}" style="--c:#2563EB"><i class="st-ico">${icon(ic)}</i><span>${l}</span></button>`).join('')}</div></details>
      <details class="st-tcat st-acc" data-g="outils" style="--c:#B7791F" ${opened.includes('outils') ? 'open' : ''}><summary class="st-tcat-h">Outils<small>6</small><i class="st-chev">${icon('chevdown')}</i></summary>
        <div class="st-tgrid">${[['bons', 'form', 'Bons & modèles à remplir'], ['dwg', 'layers', 'DWG → PDF · plans'], ['pdf', 'pdf', 'Outils PDF'], ['photo', 'camera', 'Studio photo'], ['board', 'brush', 'Tableau de dessin'], ['suivis', 'form', 'Suivis personnalisés']].map(([k, ic, l]) => `<button class="st-tool" data-xtool="${k}" style="--c:#B7791F"><i class="st-ico">${icon(ic)}</i><span>${l}</span></button>`).join('')}</div></details>
      <p class="st-thint2">Appui long sur un outil : le déplacer vers une autre catégorie</p>
      ${typeof espaceHome === 'function' && espaceHome() ? `<details class="st-tcat st-acc st-esp" style="--c:#3D5A80"><summary class="st-tcat-h">Espace métier<i class="st-chev">${icon('chevdown')}</i></summary>${espaceHome()}</details>` : ''}
    </div>`;
    // Ne réutiliser que les nœuds déjà filtrés par ok(), qsAllowed() et les services de l'organisation.
    const panel = root.querySelector('.st-ptools-p');
    const historicalProjectBar = liveRoot && Quality360Route.projectBarAvailable(p)
      ? [...panel.querySelectorAll(':scope > .st-hd, :scope > .st-qa, :scope > .st-qa + .st-thint2')] : [];
    // Un service configuré seul ouvre directement son dossier métier. Aucun groupe générique
    // ne remplace le dossier si le module est fermé. Les droits et flags restent inchangés.
    if (singleShell) {
      if (!Team.flag(singleShell.flag)) {
        panel.innerHTML = `<div class="st-focus-context">${esc(plan().l)} · ${esc(singleShell.nom)}</div><p class="st-thint2">Ce service est sélectionné, mais son interface n'est pas encore activée pour ce pack.</p>`;
        if(liveRoot) currentProjectService={scope:focusScope,label:singleShell.nom};
        return;
      }
      panel.innerHTML = svcAcc(singleShell, [], false);
    }
    const serviceNodes = [...panel.querySelectorAll('details.st-svc-node')];
    const mountServiceHub = (wrap, selected) => { if (typeof ServiceHub !== 'undefined') ServiceHub.mount(wrap, selected, icon); };
    const focusKey = d => JSON.stringify([d.closest('.st-org-node')?.dataset.g || d.closest('.st-own-tree')?.dataset.ownOrg || 'direct',d.dataset.sg || d.dataset.g]);
    // Service Dock (Quantum Glass 1.0.362) : services réellement accessibles, relevés AVANT que le panneau ne soit réduit au service ciblé.
    const dockItems = (() => {
      if (!focusEnabled || typeof CompactGlassServiceDock === 'undefined') return [];
      const real = serviceNodes.map(d => ({ id: focusKey(d), key: d.dataset.sg || d.dataset.g || '', service: d.dataset.sg || d.dataset.g, label: d.querySelector('.st-node-copy b')?.textContent || '', available: true }));
      const seen = new Set(real.map(i => (ServiceRegistry.resolve(i.key) || { key: i.key }).key));
      // Services du catalogue pas encore activés dans l'organisation : visibles (mêmes couleurs, sans cadenas) ; un appui explique comment les activer.
      const rest = ServiceRegistry.all().filter(def => !seen.has(def.key)).map(def => ({ id: 'off:' + def.key, key: def.key, label: def.name, available: false }));
      return [...real, ...rest];
    })();
    if (focusEnabled && !svcFocus && !singleShell) {   // 1.0.374 : service choisi sur l'accueil → appliqué une fois par projet
      const pref = homeService(), stamp = focusScope + '|' + pref;
      if (pref && prefSeen.get(root) !== stamp) {
        prefSeen.set(root, stamp);
        const d = serviceNodes.find(n => { const r = ServiceRegistry.resolve(n.dataset.sg || n.dataset.g || ''); return r && r.key === pref; });
        if (d) { svcFocus = { scope: focusScope, key: focusKey(d), label: d.querySelector('.st-node-copy b')?.textContent || '', service: d.dataset.sg || d.dataset.g }; serviceFocusByRoot.set(root, svcFocus); }
      }
    }
    if (focusEnabled) {
      panel.classList.add('st-service-directory');
      const selected = singleShell ? serviceNodes[0] : svcFocus && serviceNodes.find(d => focusKey(d) === svcFocus.key);
      const publishContext = label => {
        if (!liveRoot) return;
        currentProjectService = label ? {...svcFocus,scope:focusScope,label} : null;
        const crumb=document.querySelector('[data-service-context]');
        if(crumb) crumb.textContent=[plan().l,label].filter(Boolean).join(' · ');
      };
      if (selected) {
        const wrap = document.createElement('section'); wrap.className = 'st-service-focus'; wrap.style.cssText = selected.style.cssText;
        wrap.dataset.serviceFocus = selected.dataset.sg || selected.dataset.g;
        const serviceName=selected.querySelector('.st-node-copy b')?.textContent || '';
        svcFocus={scope:focusScope,key:focusKey(selected),label:serviceName,service:selected.dataset.sg || selected.dataset.g};
        serviceFocusByRoot.set(root,svcFocus); publishContext(serviceName);
        wrap.innerHTML = `<button class="st-focus-back" type="button" data-a="svcback">${icon('back')}<span>${singleShell?'Retour aux projets':'Retour aux services'}</span></button><div class="st-focus-context">${esc(p.name)} · ${esc(plan().l)} · ${esc(serviceName)}</div>`;
        selected.open = true; wrap.appendChild(selected);
        mountServiceHub(wrap, selected);
        const qaKeep = panel.querySelector(':scope > .st-qa');   // 1.0.365 : la barre d'accès rapide reste visible quand un service est choisi
        panel.replaceChildren(...(qaKeep ? [qaKeep] : []), ...(selected.querySelector('[data-quality360-inline]') ? historicalProjectBar : []), wrap);
        panel.classList.remove('st-service-directory');
        wrap.querySelector('[data-a=svcback]').onclick = () => { svcFocus = null; serviceFocusByRoot.delete(root); publishContext(''); if(singleShell) return renderHome(); renderProjectTools(root); };
        // Le titre du service est un en-tête, pas un accordéon dans cet espace.
        selected.querySelector('summary').addEventListener('click', e => { e.preventDefault(); e.stopImmediatePropagation(); }, true);
      } else {
        svcFocus = null; serviceFocusByRoot.delete(root); publishContext('');
        serviceNodes.forEach(d => {
          const sum = d.querySelector('summary');
          if (!sum) return;
          sum.addEventListener('click', e => { e.preventDefault(); e.stopImmediatePropagation(); svcFocus = {scope:focusScope,key:focusKey(d),label:d.querySelector('.st-node-copy b')?.textContent || '',service:d.dataset.sg || d.dataset.g}; serviceFocusByRoot.set(root,svcFocus); publishContext(svcFocus.label); renderProjectTools(root); root.scrollTop=0; }, true);
        });
      }
      if (dockItems.length) {
        if (typeof CompactGlassServiceDock !== 'undefined' && CompactGlassServiceDock.watch) CompactGlassServiceDock.watch();
        const holder = document.createElement('div');
        CompactGlassServiceDock.mount(holder, { items: dockItems, active: svcFocus ? svcFocus.key : null,
          onInactive: async item => {
            if (!Team.isAdmin()) { toast('Service « ' + item.label + ' » non activé pour votre organisation : demandez à l’administrateur.'); return; }
            const v = await menu('Service ' + item.label + ' non activé', [{ label: 'Activer dans Organisation › Services', icon: 'team', value: 'org' }]);
            if (v === 'org') { App.section = 'org'; App.search = ''; renderSection(); }
          },
          onSelect: item => { svcFocus = { scope: focusScope, key: item.id, label: item.label, service: item.service }; serviceFocusByRoot.set(root, svcFocus); publishContext(item.label); renderProjectTools(root); } });
        const anchor = panel.querySelector('.st-service-focus, details.st-svc-node, .st-org-node');
        const dockBar = root.querySelector(':scope > .pt-bar');
        if (dockBar) { dockBar.querySelector('.sgd')?.remove(); dockBar.append(holder.firstChild); }
        else if (anchor && anchor.parentElement === panel) anchor.before(holder.firstChild); else panel.prepend(holder.firstChild);
      }
    }
    const quality = root.querySelector('[data-quality360-inline]');
    if (liveRoot) {
      const premium = (!!quality && !!quality.closest('details')?.open) || Quality360Route.shellActive();
      const shell = root.closest('#app');
      const changed = shell?.classList.contains('q-premium-shell') !== premium;
      shell?.classList.toggle('q-premium-shell', premium);
      const serviceIcon = root.querySelector('.st-service-focus .st-svc-node > summary .st-node-icon svg');
      const branded = premium || !!serviceIcon;
      shell?.classList.toggle('q-service-brand', branded);
      const title = shell?.querySelector('.tb-title b');
      if (title) {
        // 1.0.364 : « Outils du projet » remplacé par SITETEAM (toujours) + l'icône du service choisi, quand il y en a un.
        title.classList.add('q-brand-title');
        {
          title.innerHTML = 'SITE<em>TEAM</em>';
          if (branded) {
            const mark = document.createElement('span');
            mark.className = 'q-service-mark';
            mark.setAttribute('aria-label', premium ? 'Service Qualité' : svcFocus.label);
            if (premium) mark.innerHTML = globalThis.DockIcons3D?.badge('quality', '', 'q-pearl-mark') || (typeof QEspaces !== 'undefined' && QEspaces.BRAND ? QEspaces.BRAND : icon('shield'));   // 1.0.399 : marque Qualité partout
            else mark.append(serviceIcon.cloneNode(true));
            title.append(mark);
          }
          const crumb = title.parentElement.querySelector('.tb-crumb');
          if (crumb && branded) {
            const organization = crumb.querySelector('a');
            crumb.replaceChildren(...(organization ? [organization, ' › '] : []), p.name + ' › ' + (premium ? 'Service Qualité' : svcFocus.label));
          }
        }
      }
      if (changed && shell?.querySelector('#tbActions')?.hasChildNodes()) {
        renderProjectHeader();
        renderPointAlerts(root);
      }
    }
    if (quality) {
      const syncQuality = () => Quality360Route.syncInline(quality);
      quality.closest('details').addEventListener('toggle', syncQuality);
      syncQuality();
    }
    root.querySelectorAll('details.st-acc[data-g]').forEach(d => d.addEventListener('toggle', () => { if (svcFocus) return; const L = [...root.querySelectorAll('details.st-acc[data-g][open]')].map(x => x.dataset.g); try { localStorage.setItem('ptools.open', JSON.stringify(L)); } catch (e) {} }));
    const avj = root.querySelector('[data-a=avjour]'); if (avj) avj.onclick = () => openAvJour(p);
    root.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => { App.section = b.dataset.tool; App.search = ''; renderSection(); });
    root.querySelectorAll('[data-xtool]').forEach(b => b.onclick = () => runX(b.dataset.xtool));
    root.querySelectorAll('details.st-sub').forEach(d => d.addEventListener('toggle', () => { if (focusEnabled) return; const L = [...root.querySelectorAll('details.st-sub[open]')].map(x => x.dataset.sg); try { localStorage.setItem('ptools.sub', JSON.stringify(L)); } catch (e) {} }));
    root.querySelectorAll('details.st-qs').forEach(d => d.addEventListener('toggle', () => { const L = [...root.querySelectorAll('details.st-qs[open]')].map(x => x.dataset.qs); try { const current = JSON.parse(localStorage.getItem('ptools.qs') || '[]'); const scope = new Set([...root.querySelectorAll('details.st-qs')].map(x=>x.dataset.qs)); localStorage.setItem('ptools.qs', JSON.stringify([...new Set([...(Array.isArray(current)?current:[]).filter(k=>!scope.has(k)),...L])])); } catch (e) {} }));
    root.querySelectorAll('[data-a=qsset]').forEach(b => b.onclick = () => { const S = ALL_SHELLS.find(x => x.k === b.dataset.svc) || SVC_SHELLS[0]; qsSet(S, S.k === 'qual' ? qualKs : []); });
    root.querySelectorAll('[data-tabtool]').forEach(b => b.onclick = () => openTableTool(p, b.dataset.tabtool));
    // v1.0.63 : appui long (ou ⋮) sur un outil → monter, descendre, déplacer vers une autre catégorie
    root.querySelectorAll('[data-tool]').forEach(b => { let t = null, lp = false;
      b.addEventListener('pointerdown', () => { lp = false; clearTimeout(t); t = setTimeout(() => { lp = true; try { navigator.vibrate && navigator.vibrate(15); } catch (e) {} if (typeof drMove === 'function') drMove(b.dataset.tool, () => renderProjectTools(root)); }, 550); });
      ['pointerup', 'pointerleave', 'pointercancel', 'pointermove'].forEach(ev => b.addEventListener(ev, (e) => { if (ev === 'pointermove' && Math.abs(e.movementX) + Math.abs(e.movementY) < 4) return; clearTimeout(t); }));
      b.addEventListener('click', (e) => { if (lp) { e.stopImmediatePropagation(); e.preventDefault(); lp = false; } }, true);
      b.oncontextmenu = (e) => e.preventDefault(); });
    // v1.0.88 : appui long puis glisser pour réordonner les catégories et les outils (ordre gardé dans dr.ord)
    const dragBind = (el, handle, siblingsOf, keyOf, onDrop) => {
      let t = null, sx = 0, sy = 0, drag = false, suppress = false, pid = null;
      const end = () => { clearTimeout(t); t = null; if (drag) { drag = false; el.classList.remove('st-dragging'); el.style.transform = ''; el.style.opacity = ''; el.style.zIndex = ''; } };
      handle.style.webkitTouchCallout = 'none'; handle.style.userSelect = 'none'; handle.style.webkitUserSelect = 'none';
      handle.addEventListener('contextmenu', (e) => e.preventDefault());
      handle.addEventListener('pointerdown', (e) => {
        sx = e.clientX; sy = e.clientY; pid = e.pointerId; clearTimeout(t);
        t = setTimeout(() => { t = null; drag = true; suppress = true; try { handle.setPointerCapture(pid); } catch (er) {} el.classList.add('st-dragging'); el.style.opacity = '.7'; el.style.zIndex = '5'; try { navigator.vibrate && navigator.vibrate(15); } catch (er) {} }, 450);
      });
      handle.addEventListener('pointermove', (e) => {
        if (!drag) { if (t && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) { clearTimeout(t); t = null; } return; }
        el.style.transform = `translateY(${e.clientY - sy}px)`;
      });
      const up = (e) => {
        if (!drag) { clearTimeout(t); t = null; return; }
        const sib = siblingsOf(), me = sib.indexOf(el), cy = el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2;
        let idx = sib.filter((x, i) => i !== me && (() => { const r = x.getBoundingClientRect(); return r.top + r.height / 2 < cy; })()).length;
        end();
        if (idx !== me) { const keys = sib.map(keyOf), k = keys.splice(me, 1)[0]; keys.splice(idx, 0, k); onDrop(keys); }
        else renderProjectTools(root);
      };
      handle.addEventListener('pointerup', up);
      handle.addEventListener('pointercancel', () => { end(); clearTimeout(t); t = null; });
      handle.addEventListener('pointerleave', () => { if (!drag) { clearTimeout(t); t = null; } });
      handle.addEventListener('click', (e) => { if (suppress) { e.stopImmediatePropagation(); e.preventDefault(); suppress = false; } }, true);
    };
    const catEls = () => [...root.querySelectorAll('details.st-acc[data-g]')].filter(d => d.dataset.g !== 'outils' && !(focusEnabled && d.classList.contains('st-svc-node')));
    catEls().forEach(d => {
      const sum = d.querySelector('summary'); if (!sum) return;
      dragBind(d, sum, catEls, (x) => x.dataset.g, (keys) => { const O = drOrd() || {}; O.g = keys; drOrdSet(O); renderProjectTools(root); });
    });
    catEls().forEach(d => {
      const grid = d.querySelector('.st-tgrid'); if (!grid) return;
      const tools = () => [...grid.querySelectorAll('[data-tool]')];
      tools().forEach(btn => dragBind(btn, btn, tools, (x) => x.dataset.tool, (keys) => { const O = drOrd() || {}; O.k = O.k || {}; O.k[d.dataset.g] = keys; drOrdSet(O); renderProjectTools(root); }));
    });
    const lib = root.querySelector('[data-a=library]'); if (lib) lib.onclick = () => openServiceLibrary({ project: p });
    bindShortcuts();
    // v1.0.112 : appui long sur le titre d'une catégorie → monter / descendre
    root.querySelectorAll('details.st-acc[data-g] > summary').forEach(sm => { if (focusEnabled && sm.parentElement.classList.contains('st-svc-node')) return; const g = sm.parentElement.dataset.g; let tm = null, lp = false, last = 0;
      const grpMenu = async () => { const cur = G.map(x => x[0]), i = cur.indexOf(g); const v = await menu(String(sm.textContent || g).replace(/\d+$/, '').trim(), [...(i > 0 ? [{ label: '↑ Monter', icon: 'back', value: 'u' }] : []), ...(i >= 0 && i < cur.length - 1 ? [{ label: '↓ Descendre', icon: 'chevdown', value: 'd' }] : [])]);
        if (!v) return; const o = [...cur], j = v === 'u' ? i - 1 : i + 1; [o[i], o[j]] = [o[j], o[i]];
        try { localStorage.setItem('grp.ord', JSON.stringify(o)); } catch (e) {} renderProjectTools(root); };
      sm.style.userSelect = 'none'; sm.style.webkitTouchCallout = 'none';
      sm.addEventListener('pointerdown', () => { lp = false; clearTimeout(tm); tm = setTimeout(() => { lp = true; try { navigator.vibrate && navigator.vibrate(15); } catch (e) {} grpMenu(); }, 550); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => sm.addEventListener(ev, () => clearTimeout(tm)));
      sm.addEventListener('contextmenu', (e) => { e.preventDefault(); clearTimeout(tm); lp = true; grpMenu(); });
      // deux tapes rapprochées : on ignore la seconde (sinon le navigateur ouvre puis referme la catégorie)
      sm.addEventListener('click', (e) => { const now = Date.now(); if (lp) { e.preventDefault(); e.stopImmediatePropagation(); lp = false; return; } if (now - last < 350) { e.preventDefault(); e.stopImmediatePropagation(); return; } last = now; }, true);
      sm.addEventListener('dblclick', (e) => e.preventDefault()); });
    if (typeof espaceBind === 'function') espaceBind(root);
  }

  // ---------- bibliothèque unifiée : même écran pour tous, contenu adapté au pack, au service et aux droits ----------
  const LIB_SKIP = new Set(['ptools', 'dashboard', 'settings', 'histo']);
  const libServiceKey = () => {
    if (perso()) { const M = metierOf(Team.profil().metier); return (M && M.s) || 'travaux'; }
    const me = Team.me() || {}, r = tmRoleOf(roleKey()); return me.service || r.s || 'travaux';
  };
  const libKeys = (svc) => {
    // Basic reste volontairement commun et lisible. À partir de Pro, la même bibliothèque se spécialise par métier.
    const P = plan();
    const base = ['plans', 'tasks', 'photos', 'reports', 'team', 'org'];
    const métier = [...LIB_CORE, ...(SVC_LIB[svc] || [])];
    return [...new Set(P.k === 'basic' ? base : métier)].filter(k => SECTIONS[k] && !LIB_SKIP.has(k));
  };
  const libModule = (k) => SECTION_MOD[k] || (SECTION_FEATURE[k] ? FEAT_MOD[SECTION_FEATURE[k]] : 'projet') || 'projet';
  const libGroups = (svc) => {
    const keys = libKeys(svc), used = new Set(), groups = [];
    if (typeof DR_GROUPS !== 'undefined') for (const [g, l, ks] of DR_GROUPS) {
      const list = ks.filter(k => keys.includes(k)); list.forEach(k => used.add(k)); if (list.length) groups.push([g, l, list]);
    }
    const rest = keys.filter(k => !used.has(k)); if (rest.length) groups.push(['org', '📁 Projet & équipe', rest]);
    return groups;
  };
  async function libProject(cur) {
    if (cur && !cur.deleted && Team.canProject(cur.id)) return cur;
    const L = (await DB.all('projects')).filter(p => !p.deleted && Team.canProject(p.id)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    if (!L.length) { toast('Créez ou rejoignez d\'abord un projet'); return null; }
    if (L.length === 1) return L[0];
    const id = await menu('Dans quel projet ?', L.map(p => ({ label: `${(projTypeOf(p.type) || {}).e || '🏗️'} ${p.name}`, value: p.id })));
    return L.find(p => p.id === id) || null;
  }
  function openServiceLibrary(opt = {}) {
    const el = document.createElement('div'); el.className = 'fullpage st-libpage'; document.body.appendChild(el);
    const unBack = pushBack(() => el.remove()); let svc = opt.service || libServiceKey();
    const close = () => { unBack(); el.remove(); };
    const services = (() => {
      if (perso()) { const s = serviceOf(svc); return s ? [s] : []; }
      if (Team.isAdmin()) return Team.companyServices().filter(s => s.k !== 'direction' && s.k !== 'externe');
      const me = Team.me() || {}, ks = [...new Set([me.service, ...(me.postes || []).map(k => tmRoleOf(k).s)].filter(Boolean))];
      return ks.map(serviceOf).filter(s => s && s.k !== 'direction' && s.k !== 'externe');
    })();
    if (!services.some(s => s.k === svc) && services[0]) svc = services[0].k;
    const draw = () => {
      const P = plan(), S = serviceOf(svc), G = libGroups(svc);
      const all = G.flatMap(g => g[2]), available = all.filter(k => orgHas(libModule(k)) && planHas(libModule(k)) && lvl(libModule(k)) >= 1 && Team.canSection(k));
      const upgrade = perso() ? 'Pro' : 'Business';
      el.innerHTML = `<div class="topbar dark"><button class="iconbtn" data-a="back">${icon('back')}</button><h1>Bibliothèque métier</h1><span class="st-lib-pack">${esc(P.e || '')} ${esc(P.l)}</span></div>
        <div class="content st-libcontent">
          <section class="st-libhero" style="--svc:${esc(S.c || '#2563eb')}"><div class="st-libhero-ic">${esc(P.k === 'basic' ? '🌱' : '📚')}</div><div><small>${P.k === 'basic' ? 'BIBLIOTHÈQUE COMMUNE' : 'BIBLIOTHÈQUE DU SERVICE'}</small><h2>${esc(P.k === 'basic' ? 'Les essentiels SiteTeam' : S.l)}</h2><p>${P.k === 'basic' ? 'Une base simple et identique pour démarrer : plans, tâches, photos, rapports et équipe.' : 'Une seule bibliothèque, organisée automatiquement selon votre service, votre poste et vos droits.'}</p></div></section>
          ${services.length > 1 ? `<div class="st-libservices" aria-label="Choisir un service">${services.map(s => `<button data-svc="${s.k}" class="${s.k === svc ? 'on' : ''}" style="--svc:${s.c}">${esc(s.l)}</button>`).join('')}</div>` : ''}
          <div class="st-libstats"><div><b>${available.length}</b><small>outils accessibles</small></div><div><b>${G.length}</b><small>catégories</small></div><div><b>${esc(P.l)}</b><small>pack actif</small></div></div>
          ${G.map(([g, l, ks]) => `<section class="st-libgroup" style="--c:${CAT_C[g] || '#3D5A80'}"><header><span>${esc(l.replace(/^\S+\s/, ''))}</span><small>${ks.filter(k => available.includes(k)).length}/${ks.length}</small></header><div class="st-libgrid">${ks.map(k => {
            const mod = libModule(k), packOk = planHas(mod), access = packOk && orgHas(mod) && lvl(mod) >= 1 && Team.canSection(k), title = toolName(k);
            return `<button class="st-libtool ${access ? '' : 'locked'}" data-lib="${k}" data-access="${access ? '1' : '0'}" data-pack="${packOk ? '1' : '0'}"><i>${icon(SECTIONS[k].icon || 'grid')}</i><span><b>${esc(title)}</b><small>${access ? 'Ouvrir dans un projet' : packOk ? 'Non inclus dans vos droits' : `Disponible avec ${upgrade}`}</small></span>${access ? icon('chevright') : '<em>🔒</em>'}</button>`;
          }).join('')}</div></section>`).join('')}
          ${P.k === 'basic' ? `<button class="st-libupgrade" data-a="upgrade"><span>⭐</span><span><b>Débloquer la bibliothèque par service</b><small>Avec ${upgrade}, les outils et recommandations s'adaptent à votre métier.</small></span>${icon('chevright')}</button>` : ''}
        </div>`;
      ($('[data-a=back]', el)||{}).onclick = close;
      $$('[data-svc]', el).forEach(b => b.onclick = () => { svc = b.dataset.svc; draw(); });
      const up = $('[data-a=upgrade]', el); if (up) up.onclick = () => Team.openCompany(perso() ? 'abo' : 'set');
      $$('[data-lib]', el).forEach(b => b.onclick = async () => {
        if (b.dataset.access !== '1') { if (b.dataset.pack !== '1') return Team.openCompany(perso() ? 'abo' : 'set'); return toast('Cet outil n\'est pas autorisé par votre poste.'); }
        const p = await libProject(opt.project || App.project); if (!p) return; close(); await openProject(p); App.section = b.dataset.lib; App.search = ''; renderSection();
      });
    };
    draw(); return el;
  }
  function toolsBind(root) {
    const box = root && root.querySelector('[data-sttools]'); if (!box) return;
    box.querySelectorAll('[data-cat]').forEach(c => c.onclick = () => { const g = App.toolCat === c.dataset.cat ? '' : c.dataset.cat; App.toolCat = g;
      box.querySelectorAll('[data-cat]').forEach(x => x.classList.toggle('on', x.dataset.cat === g));
      box.querySelectorAll('.st-tcat').forEach(t => { t.style.display = t.dataset.g === g ? '' : 'none'; });
      const h = box.querySelector('.st-thint'); if (h) h.style.display = g ? 'none' : '';
      const t = box.querySelector(`.st-tcat[data-g="${g}"]`); if (t) setTimeout(() => t.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30); });
    box.querySelectorAll('[data-tool]').forEach(b => b.onclick = async () => {
      const L = (await DB.all('projects')).filter(p => !p.deleted && Team.canProject(p.id)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      if (!L.length) return toast('Créez ou rejoignez d\'abord un projet');
      let p = L[0]; if (L.length > 1) { const id = await menu(`${SECTIONS[b.dataset.tool].label} — quel projet ?`, L.map(x => ({ label: `${(projTypeOf(x.type) || {}).e || '🏗️'} ${x.name}`, value: x.id }))); p = L.find(x => x.id === id); if (!p) return; }
      await openProject(p); App.section = b.dataset.tool; App.search = ''; renderSection();
    });
  }


  // ---------- v1.0.35 : menu déroulant de l'espace (en-tête) : changer d'espace + accès rapides ----------
  function wsBtnHTML() {
    if (!ready()) return '';
    const C = Team.company() || {}, T = org(), multi = Team.workspaces().length > 1;
    return `<button class="h2-ws" data-a="wsmenu" aria-haspopup="menu"><span>${esc(perso() ? '👷' : Team.isCollab() ? '🤝' : T.e)}</span><b>${esc(perso() ? 'Espace personnel' : C.name || 'Organisation')} · ${esc(workspaceContext())}</b>${multi ? '<i class="n">' + Team.workspaces().length + '</i>' : ''}${icon('chevdown')}</button>`;
  }
  function wsMenu(btn) {
    const old = document.querySelector('.ws-dd'); if (old) { old.remove(); return; }
    const C = Team.company() || {}, me = Team.me() || {}, R = tmRoleOf(roleKey()), cur = Team.company() && Team.company().id;
    const W = (Team.workspaces() || []).filter(w => w.cid !== cur && !w.pending);
    const spaceIcon = w => w.kind === 'perso' ? ['#4ade80','st_helmet'] : w.role === 'collaborateur' ? ['#22d3ee','team'] : stOrgVisual(w.org || 'entreprise');
    const [curTone,curIcon] = spaceIcon({...C,org:org().k,role:me.role});
    const item = (k, ic, l, sub) => `<button class="ws-it" data-wm="${k}"><span class="ws-ic">${icon(ic)}</span><span class="grow"><b>${l}</b>${sub ? `<small>${sub}</small>` : ''}</span></button>`;
    const el = document.createElement('div'); el.className = 'ws-dd';
    const r = btn.getBoundingClientRect();
    el.innerHTML = `<div class="ws-bg"></div><div class="ws-pn" role="menu" style="top:${Math.round(r.bottom + 6)}px">
      <div class="ws-cur" style="${stVisualStyle(curTone)}"><span class="ws-e">${icon(curIcon)}</span><span class="grow"><b>${esc(perso() ? 'Espace personnel' : C.name || '')}</b><small>${esc(workspaceContext())} · ${esc(perso() ? ((metierOf(Team.profil().metier) || {}).l || 'Indépendant') : roleLabel())}</small></span><i>✓</i></div>
      ${W.length ? `<div class="ws-h">Changer d'espace</div>${W.map(w => `<div class="ws-row"><button class="ws-it" data-wsw="${esc(w.cid)}" style="${stVisualStyle(spaceIcon(w)[0])}"><span class="ws-ic e">${icon(spaceIcon(w)[1])}</span><span class="grow"><b>${esc(w.name || '?')}</b><small>${w.kind === 'perso' ? 'Espace personnel' : `${esc(planOf(w.plan).l)} · ${esc(tmRoleOf(w.role).l)}`}</small></span>${icon('chevright')}</button>${w.kind !== 'perso' && w.role === 'patron' ? `<button class="ws-del" data-wsdel="${esc(w.cid)}" data-nm="${esc(w.name || '')}" title="Supprimer cet espace">${icon('trash')}</button>` : ''}</div>`).join('')}` : ''}
      ${item('switch', 'plus', 'Mes espaces', 'Créer, rejoindre et gérer vos espaces')}
      ${!perso() && Team.isOwner && Team.isOwner() ? item('delespace', 'trash', 'Supprimer cet espace', 'Définitif · propriétaire seulement') : ''}
    </div>`;
    document.body.appendChild(el);
    const close = () => { el.remove(); unB(); }, unB = pushBack(() => el.remove());
    ($('.ws-bg', el)||{}).onclick = close;
    $$('[data-wsw]', el).forEach(b => b.onclick = () => { close(); Team.switchTo(b.dataset.wsw); });
    $$('[data-wsdel]', el).forEach(b => b.onclick = (e) => { e.stopPropagation(); close(); Team.deleteEspace(b.dataset.wsdel, b.dataset.nm); });
    $$('[data-wm]', el).forEach(b => b.onclick = () => { const k = b.dataset.wm; close();
      if (k === 'switch') return Team.openSwitcher();
      if (k === 'delespace') return Team.deleteEspace();
      if (k === 'org' || k === 'inv' || k === 'set' || k === 'me') return Team.openCompany(k === 'org' ? 'org' : k);
      if (k === 'aff') return Affectations.open();
      if (k === 'dossier') return openDossier();
      if (k === 'look') return chooseTheme(() => renderHome()); });
  }
  // ---------- barre de navigation du bas — v1.0.44 : Projets · Pro · Équipe · Réglages (chaque chose à un seul endroit) ----------
  function bottomNav() {
    const app = document.getElementById('app'); if (!app || !ready() || Team.isCollab()) return;
    app.classList.add('with-bnav');
    const nav = document.createElement('nav'); nav.className = 'st-bnav st-bnav4';
    let jn = 0; try { jn = +localStorage.getItem('job.new') || 0; } catch (e) {}
    const d = typeof Dossier !== 'undefined' ? Dossier.score(Dossier.get()) : 100;
    nav.innerHTML = `<button data-n="home" class="on">${icon('folder')}<span>Projets</span></button>
      <button data-n="pro">${icon('bag')}<span>Pro</span>${jn ? `<i class="bn-b">${jn > 9 ? '9+' : jn}</i>` : d < 60 ? '<i class="bn-d"></i>' : ''}</button>
      <button data-n="team">${icon(perso() ? 'user' : 'team')}<span>${perso() ? 'Mon espace' : 'Équipe'}</span></button>
      <button data-n="set">${icon('settings')}<span>Réglages</span></button>`;
    app.appendChild(nav);
    const go = (t) => { App.homeTab = t; document.querySelectorAll('.h2-pane').forEach(x => x.classList.toggle('on', x.dataset.tab === t)); const b = document.querySelector('.h2-body'); if (b) b.scrollTop = 0; };
    nav.querySelector('[data-n=home]').onclick = () => go('home');
    document.querySelectorAll('[data-tabgo]').forEach(b => b.onclick = () => go(b.dataset.tabgo === 'proj' ? 'home' : b.dataset.tabgo));
    nav.querySelector('[data-n=pro]').onclick = () => openPro();
    nav.querySelector('[data-n=team]').onclick = () => openTeamHub();
    nav.querySelector('[data-n=set]').onclick = () => { const b = document.querySelector('[data-a=homemore]'); if (b) b.click(); else Team.openCompany(perso() ? 'me' : 'set'); };
  }
  // « Pro » : Mon dossier · Réseau · Emploi dans une seule page à onglets
  const PRO_TABS = [['cv', 'Mon dossier', 'idcard'], ['net', 'Réseau', 'net'], ['job', 'Emploi', 'bag']];
  function openPro(tab) {
    try { tab = tab || localStorage.getItem('pro.tab') || 'cv'; localStorage.setItem('pro.tab', tab); } catch (e) { tab = tab || 'cv'; }
    const fn = { cv: () => openDossier(), net: () => openReseau(), job: () => openCareer() }[tab];
    if (!fn || (tab === 'net' && typeof openReseau !== 'function') || (tab === 'job' && typeof openCareer !== 'function')) return;
    const before = new Set(document.querySelectorAll('.fullpage'));
    fn();
    const el = [...document.querySelectorAll('.fullpage')].find(x => !before.has(x)); if (!el) return;
    el.classList.add('pro-in'); el.dataset.pro = tab;
    const put = () => {
      if (!el.isConnected) { mo.disconnect(); return; }
      if (el.querySelector('.pro-tabs')) return; const tb = el.querySelector('.topbar'); if (!tb) return;
      tb.insertAdjacentHTML('afterend', `<div class="pro-tabs">${PRO_TABS.map(([k, l, ic]) => `<button data-pt="${k}" class="${k === tab ? 'on' : ''}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>`);
      el.querySelectorAll('[data-pt]').forEach(b => b.onclick = () => { if (b.dataset.pt === tab) return; mo.disconnect(); const x = el.querySelector('.topbar [data-a=x], .topbar [data-a=back]'); if (x) x.click(); else el.remove(); openPro(b.dataset.pt); });
    };
    const mo = new MutationObserver(put); mo.observe(el, { childList: true }); put();
    return el;
  }
  // « Équipe » : organisation (organigramme, codes, affectations, réglages) + tableau de bord
  async function openTeamHub() {
    if (perso()) {
      const v = await groupMenu('Mon espace', [{ title: 'Personnel', color: '#2563eb', items: [
        { label: 'Bibliothèque métier', sub: `Outils du pack ${plan().l}`, icon: 'grid', value: 'lib' },
        { label: 'Mon profil professionnel', sub: 'métier, compétences, expérience', icon: 'user', value: 'me' },
        { label: 'Mon abonnement', sub: `Pack ${plan().l}`, icon: 'bag', value: 'abo' }]}]);
      if (v === 'lib') openServiceLibrary(); if (v === 'me' || v === 'abo') Team.openCompany(v); return;
    }
    const C = Team.company() || {};
    const v = await groupMenu(C.name || 'Équipe', [
      { title: 'Équipe', color: '#2563eb', items: [
        { label: 'Organigramme & membres', sub: (Team.members() || []).length + ' membre(s)', icon: 'team', value: 'org' },
        ...(Team.canInvite() ? [{ label: 'Codes d\'accès', sub: Team.isAdmin() ? 'inviter, approuver' : 'pour les personnes sous votre responsabilité', icon: 'share', value: 'inv' }] : []),
        ...(typeof Affectations !== 'undefined' && Affectations.active && Affectations.active() ? [{ label: 'Affectations', sub: 'équipe de chaque projet', icon: 'layers', value: 'aff' }] : [])] },
      { title: 'Pilotage', color: '#0d9488', items: [{ label: 'Tableau de bord', sub: 'vue direction · service · à faire aujourd\'hui', icon: 'trend', value: 'dash' }, ...(typeof briefingShow === 'function' ? [{ label: 'Briefing du jour', sub: 'alertes, rappels, PV à livrer, tâches', icon: 'calendar', value: 'brief' }] : [])] },
      { title: 'Bibliothèque', color: '#5B4BA8', items: [{ label: 'Bibliothèque métier', sub: 'outils classés selon le service et le pack', icon: 'grid', value: 'lib' }] },
      { title: 'Organisation', color: '#64748b', items: Team.isAdmin() ? [{ label: 'Réglages de l\'organisation', sub: 'pack, services, Drive, sécurité', icon: 'settings', value: 'set' }] : [] },
    ]);
    if (v === 'brief') { const act = await briefingShow(); if (act) act(); }
    if (v === 'org' || v === 'inv' || v === 'set') Team.openCompany(v);
    if (v === 'aff') Affectations.open();
    if (v === 'dash') openDash();
    if (v === 'lib') openServiceLibrary();
  }
  // carte du profil (en tête des Réglages)
  function profileCardHTML() {
    const me = Team.me() || {}, R = tmRoleOf(roleKey()), C = Team.company() || {};
    const d = typeof Dossier !== 'undefined' ? Dossier.get() : {}, name = me.name || d.name || '';
    let mail = ''; try { mail = (firebase.auth().currentUser || {}).email || ''; } catch (e) {}
    return `<button class="pf-card" data-v="profile"><span class="pf-av">${d.photo ? `<img src="${esc(d.photo)}" alt="">` : esc(dpIni(name))}</span>
      <span class="grow"><b>${esc(name || 'Mon compte')}</b><small>${esc(perso() ? 'Espace personnel' : `${R.l} · ${C.name || ''}`)}</small>${mail ? `<small class="pf-m">${esc(mail)}</small>` : ''}</span>${icon('chevright')}</button>`;
  }
  // tableau de bord (vue direction / service / à faire) : sorti de l'accueil, ouvert depuis « Plus »
  function openDash() {
    const el = document.createElement('div'); el.className = 'fullpage st-dashp'; document.body.appendChild(el);
    const unBack = pushBack(() => el.remove());
    el.innerHTML = `<div class="topbar"><button class="iconbtn" data-a="back">${icon('back')}</button><h1>Tableau de bord</h1></div><div class="content st-dashc">${directionHTML()}${serviceHTML()}${dashHTML()}</div>`;
    el.querySelector('[data-a=back]').onclick = () => { unBack(); el.remove(); };
    const c = el.querySelector('.st-dashc');
    c.addEventListener('click', (e) => { if (e.target.closest('[data-a=dir-proj]')) { unBack(); el.remove(); } }, true);
    dirBind(c); svcBind(c); dashBind(c);
    return el;
  }

  function dashHTML() {
    if (!ready()) return '';
    if (perso()) return persoHTML();
    const R = tmRoleOf(roleKey()), T = org(), C = Team.company() || {}, me = Team.me() || {};
    const team = (Team.members() || []).filter(m => m.managerUid && m.managerUid === me.uid).length, multi = Team.workspaces().length > 1;
    // contexte : où l'on travaille (espace · service · poste · projet) — le Dashboard se lit à partir de là
    void multi; void C;
    return `      ${team ? `<button class="st-team" data-a="st-team"><b>Mon équipe : ${team} personne(s)</b><small>sous ma responsabilité</small></button>` : ''}
      ${(me.missions || []).length && !PV.get() ? `<div class="st-mbox"><b>Mes missions</b>${me.missions.map(x => `<div class="st-mis">• ${esc(x.t)}</div>`).join('')}</div>` : ''}
      ${R.s === 'qualite' || Team.lvl('forms') >= 2 ? `<div class="st-qual" data-stq><div class="h2-sec"><span>Validation des PV</span></div><div class="st-qtiles">${['À valider', 'À corriger', 'Brouillons', 'Validés (7 j)'].map(l => `<div class="st-ps"><b>…</b><small>${l}</small></div>`).join('')}</div></div>` : ''}
      <div class="st-dash" data-stdash><div class="h2-sec"><span>À faire aujourd'hui</span><small>${esc(T.e)} ${esc(R.l)}</small></div><div class="st-tiles"><div class="st-load">…</div></div></div>`;
  }
  async function dashBind(root) {
    if (root && root.id === 'app') { if (Team.secureApply) Team.secureApply(); dirBind(root); svcBind(root); toolsBind(root); if (!root.querySelector('.st-bnav')) bottomNav(); }
    if (root && root.id === 'app') { const wb = root.querySelector('[data-a=wsmenu]'); if (wb) wb.onclick = (e) => { e.stopPropagation(); wsMenu(wb); }; }
    if (root) root.querySelectorAll('[data-a=dossier]').forEach(b => b.onclick = () => openDossier());
    if (root && perso()) { const ws = root.querySelector('[data-a=st-ws]'); if (ws) ws.onclick = () => Team.openSwitcher(); return persoBind(root); }
    if (root) {
      const ws = root.querySelector('[data-a=st-ws]'); if (ws) ws.onclick = () => Team.openSwitcher();
      const tm = root.querySelector('[data-a=st-team]'); if (tm) tm.onclick = () => Team.openCompany('org');
      const pj = root.querySelector('[data-a=st-proj]'); if (pj) pj.onclick = async () => {
        const L = (await DB.all('projects')).filter(p => !p.deleted && Team.canProject(p.id)).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        if (!L.length) return toast('Aucun projet pour le moment');
        const id = await menu('Ouvrir un projet', L.map(p => ({ label: `${(projTypeOf(p.type) || {}).e || '🏗️'} ${p.name}`, value: p.id })));
        const p = L.find(x => x.id === id); if (p) openProject(p);
      };
    }
    // validation des PV : compteurs du poste (ce que je dois valider, corriger, envoyer)
    const qb = root && root.querySelector('[data-stq]');
    if (qb) { DB.all('forms').then(F => { const me = Team.uid(), wk = Date.now() - 7 * 864e5;
      const v = [F.filter(f => f.vst === 'soumis' && Team.canValidateForm(f)).length, F.filter(f => f.aut === me && f.vst === 'refuse').length, F.filter(f => f.aut === me && (!f.vst || f.vst === 'brouillon')).length, F.filter(f => f.vst === 'valide' && (f.vat || 0) > wk).length];
      $$('.st-ps b', qb).forEach((b, i) => { b.textContent = v[i]; }); }).catch(() => {}); }
    const box = root && root.querySelector('[data-stdash] .st-tiles'); if (!box || typeof briefingData !== 'function') return;
    let cards = [];
    try { cards = (await briefingData()).cards.filter(c => !c.sc); } catch (e) { console.warn('dash', e); }
    if (!box.isConnected) return;
    if (!cards.length) { box.innerHTML = '<div class="st-ok">✓ Rien d\'urgent pour votre poste aujourd\'hui</div>'; return; }
    box.innerHTML = cards.slice(0, 4).map((c, i) => `<button class="st-tile ${c.alert ? 'al' : ''}" data-i="${i}" style="--c:${c.c || '#3b82f6'}"><span class="e">${c.e || '•'}</span><b>${esc(String(c.n ?? ''))}</b><small>${esc(c.t)}</small></button>`).join('')
      + (cards.length > 4 ? `<button class="st-tile more" data-i="-1"><span class="e">＋</span><b>${cards.length - 4}</b><small>autres</small></button>` : '');
    box.querySelectorAll('[data-i]').forEach(b => b.onclick = async () => { if (typeof briefingShow !== 'function') return; const act = await briefingShow(); if (act) act(); });
  }

  // ---------- branchements sur le code de Chantier ----------
  // droits : le poste SiteTeam remplace les postes de Chantier (voir / modifier / valider = niveaux 1 / 2 / 3)
  if (typeof Org !== 'undefined') {
    Org.owner = () => false;
    Org.can = (f, lv = 'edit') => {
      if (!f) return true; if (!ready()) return true;
      if (!(f in FEAT_MOD)) return lvl('projet') >= (ST_LEVELS[lv] || 2);
      const m = FEAT_MOD[f]; if (!m) return false;
      if (Team.isOff && Team.isOff(m)) return false;   // fonction coupée depuis le panneau d'administration
      // menu de tous les jours : seulement les outils réellement autorisés (organisation + pack + poste) ; pas de 🔒 ici, le catalogue est à part
      if (!(orgHas(m) && planHas(m) && lvl(m) >= (ST_LEVELS[lv] || 2))) return false;
      // chaque poste a SON menu : les outils de son métier (sauf administrateur de l'organisation) — pour l'instant le service Qualité ;
      // les autres services gardent leur menu actuel jusqu'à leur ouverture
      if ((PV.get() || !Team.isAdmin()) && (tmRoleOf(roleKey()) || {}).s === 'qualite') { const P = Org.poste && Org.poste(); if (P && P.f !== '*' && Array.isArray(P.f) && !P.f.includes(f)) return false; }
      return true;
    };
  }
  // formule : une fonction hors formule apparaît avec 🔒 (si le poste y a droit), sinon elle est masquée
  window.featAllowed = (k) => !ready() || planHas(FEAT_MOD[k]);
  window.featLocked = async (f) => {
    const P = plan(), up = Object.values(PLANS).filter(x => x.modules === '*' || x.modules.includes(FEAT_MOD[f])).map(x => x.l);
    const admin = Team.isAdmin() && !PV.get();
    const v = await menu(`🔒 « ${typeof featName === 'function' ? featName(f) : f} » n'est pas inclus dans le pack ${P.l}.\nDisponible avec : ${up.join(', ') || '—'}.`,
      [...(admin ? [{ label: 'Voir les packs', icon: 'settings', value: 'plans' }] : []), { label: admin ? 'Fermer' : 'OK — demandez à votre administrateur', icon: 'check', value: 'ok' }]);
    if (v === 'plans') Team.openCompany('set');
  };
  // rubriques : droits du poste + formule + réglages du téléphone
  if (typeof sectionOn === 'function') {
    const so = sectionOn;
    window.sectionOn = (k) => so(k) && Team.canSection(k);
  }
  // espaces (topo, centrale, pointage…) et boutons : un outil hors du métier de l'organisation ou hors pack n'apparaît pas
  Team.lvl = (mod) => (orgHas(mod) && planHas(mod)) ? lvl(mod) : 0;
  // espace personnel : pas d'organigramme d'entreprise
  // organigramme du projet (personnes saisies à la main) : disponible partout, même en Free (v1.0.33)
  Team.canSection = (k) => (k === 'org' && (perso() || !ready())) || (PV.get() ? lvl(SECTION_MOD[k] || 'projet') >= 1 : _canSection(k)) && orgHas(SECTION_MOD[k]) && planHas(SECTION_FEATURE[k] ? FEAT_MOD[SECTION_FEATURE[k]] : null);
  // le poste est appliqué après la connexion (et à chaque démarrage)
  const _boot = Team.boot;
  Team.boot = async () => { await _boot(); applyRole(); banner(); };

  // 1er démarrage : pas d'écran « service → poste » de Chantier (le poste vient de l'invitation SiteTeam)
  if (typeof orgOnboard === 'function') { const ob = orgOnboard; window.orgOnboard = (force) => (force ? ob(force) : Promise.resolve()); }

  // identité : pas l'écran d'ouverture animé de Chantier ; verrouillage PIN / empreinte conservé ; « Fermer » quitte
  if (typeof Splash !== 'undefined') {
    Splash.boot = async () => { try { if (typeof AppLock !== 'undefined' && AppLock.get() && typeof lockScreen === 'function') await lockScreen(); } catch (e) { console.warn(e); } };
    Splash.bye = () => { try { if (typeof Sync !== 'undefined' && Sync.enabled()) Sync.run({ quiet: true }).catch(() => {}); } catch (e) {}
      const A = window.Capacitor?.Plugins?.App; if (A && A.exitApp) A.exitApp(); };
  }

  // ---------- nouveau projet : catalogue des types (cartes) puis fiche projet légère ----------
  const FAMILIES = [
    { k: 'route', e: '🛣️', l: 'Routes & Terrassement', d: 'Routes, autoroutes, pistes, terrassements', c: '#b45309', types: ['route'] },
    { k: 'bat', e: '🏢', l: 'Bâtiment', d: 'Villa, immeuble, hôpital, école, stade…', c: '#2563eb', types: ['bat', 'villa', 'equip', 'so'] },
    { k: 'vrd', e: '🚧', l: 'VRD & Réseaux', d: 'Assainissement, AEP, EP, réseaux secs', c: '#0891b2', types: ['vrd'] },
    { k: 'oa', e: '🌉', l: "Ouvrages d'art", d: 'Ponts, viaducs, passages…', c: '#475569', types: ['pont', 'ga'] },
    { k: 'hydro', e: '💧', l: 'Hydraulique', d: 'Barrages, réservoirs, stations', c: '#0284c7', types: ['hydro'] },
    { k: 'indus', e: '🏭', l: 'Projets industriels', d: 'Usines, hangars, charpente', c: '#7c3aed', types: ['indus'] },
    { k: 'reno', e: '🔧', l: 'Réhabilitation', d: 'Rénovation, renforcement', c: '#ca8a04', types: ['reno'] },
    { k: 'ext', e: '🌳', l: 'Aménagements extérieurs', d: 'Espaces verts, places, parcs', c: '#16a34a', types: ['ext'] },
  ];
  function pickType() {
    return new Promise((resolve) => {
      const s = sheet(`<div class="st-types">${FAMILIES.map(F => `<button data-f="${F.k}" style="--c:${F.c}"><span class="e">${F.e}</span><b>${esc(F.l)}</b><small>${esc(F.d)}</small></button>`).join('')}</div>`, { title: 'Créer un projet : quel type ?' });
      s.onClose = () => resolve(null);
      $$('[data-f]', s.el).forEach(b => b.onclick = async () => {
        const F = FAMILIES.find(x => x.k === b.dataset.f); let t = F.types[0];
        if (F.types.length > 1) { t = await menu(F.l, F.types.map(k => projTypeOf(k)).filter(Boolean).map(T => ({ label: `${T.e} ${T.n}`, value: T.k }))); if (!t) return; }
        s.onClose = null; s.close(); resolve(t);
      });
    });
  }
  async function newProject() {
    if (ready() && !(await Team.checkLimit('projects'))) return;
    const t = await pickType(); if (!t) return;
    const T = projTypeOf(t) || PROJ_TYPES[0];
    const r = await formSheet(`${T.e} Fiche projet · essentiel`, [
      { name: 'name', label: 'Nom du projet *', placeholder: 'Ex : Grand stade Hassan II Benslimane' },
      { name: 'address', label: 'Lieu / ville' },
      { name: 'moa', label: "Maître d'ouvrage (MOA)" },
      { name: 'debut', label: 'Date de début', type: 'date' },
      { name: 'duree', label: 'Durée (mois)', type: 'number' },
      { name: 'i', label: 'La suite', type: 'info', value: 'Intervenants, marché, lots et localisation : Paramètres du projet › Fiche projet (avancé), quand vous voulez.' },
    ], { okLabel: 'Créer le projet' });
    if (!r) return;
    if (!r.name) return toast('Le nom du projet est obligatoire');
    const svcKey = activeServiceKey();   // 1.0.376 : le projet appartient au service actif
    const p = await DB.put('projects', { ...(svcKey ? { service: svcKey } : {}), name: r.name, address: r.address || '', moa: r.moa || '', dateDebut: r.debut || '', dureeMois: +r.duree || null, type: T.k, featOff: Object.fromEntries(T.off.map(k => [k, true])), team: [] });
    Team.noteProject(p);
    openProject(p);
  }
  window.newProjectDialog = newProject;
  // fiche projet complète : essentiel + sections avancées (le marché seulement pour qui a accès au financier)
  const FICHE = [
    ['Essentiel', 'projet', [['name', 'Nom du projet'], ['address', 'Lieu / ville'], ['moa', "Maître d'ouvrage"], ['dateDebut', 'Date de début', 'date'], ['dureeMois', 'Durée (mois)', 'number']]],
    ['Intervenants', 'projet', [['moe', "Maître d'œuvre / architecte"], ['bet', 'BET'], ['bc', 'Bureau de contrôle'], ['labo', 'Laboratoire'], ['sousTraitants', 'Sous-traitants', 'textarea']]],
    ['Marché', 'finance', [['numMarche', 'N° de marché'], ['montantHT', 'Montant HT (MAD)', 'number'], ['avance', 'Avance (%)', 'number'], ['retenue', 'Retenue de garantie (%)', 'number'], ['delaiContractuel', 'Délai contractuel (mois)', 'number'], ['dateOS', "Date de l'ordre de service", 'date']]],
    ['Organisation', 'projet', [['lots', 'Lots (un par ligne)', 'textarea'], ['zones', 'Zones / blocs / niveaux', 'textarea'], ['responsable', 'Responsable du projet']]],
    ['Localisation', 'projet', [['mapsUrl', 'Lien Google Maps', 'url'], ['gps', 'Coordonnées GPS (lat, long)']]],
  ];
  async function projectFiche(p) {
    const secs = FICHE.filter(([, mod]) => lvl(mod) >= 1), ro = (mod) => lvl(mod) < 2;
    const filled = secs.flatMap(([, , F]) => F).filter(([k]) => p[k] != null && p[k] !== '').length, total = secs.flatMap(([, , F]) => F).length;
    const v = await menu(`Fiche projet · ${filled}/${total} renseignés`, secs.map(([t, mod, F]) => ({ label: t, sub: `${F.filter(([k]) => p[k] != null && p[k] !== '').length}/${F.length}${ro(mod) ? ' · lecture seule' : ''}`, icon: 'edit', value: t })));
    if (!v) return;
    const [t, mod, F] = secs.find(x => x[0] === v);
    if (ro(mod)) return alertBox(F.map(([k, l]) => `${l} : ${p[k] ?? '—'}`).join('\n'));
    const r = await formSheet(`${t} · ${p.name}`, F.map(([k, l, type]) => ({ name: k, label: l, type: type || 'text', value: p[k] ?? '' })));
    if (!r) return;
    F.forEach(([k, , type]) => { p[k] = type === 'number' ? (r[k] === '' ? null : +r[k]) : r[k]; });
    if (!p.name) p.name = 'Projet';
    await DB.put('projects', p); toast('Fiche projet enregistrée ✓'); return projectFiche(p);
  }

  // ---------- validation d'un PV : Brouillon → Soumis → Validé / Refusé (motif) → corrigé et renvoyé ----------
  const VST = { brouillon: ['Brouillon', '#94a3b8'], soumis: ['Soumis — à valider', '#f59e0b'], valide: ['Validé', '#22c55e'], refuse: ['Refusé — à corriger', '#ef4444'] };
  const nameOf = (uid) => ((Team.members() || []).find(m => m.uid === uid) || {}).name || '';
  function vChip(f) { const [l, c] = VST[f.vst || 'brouillon'] || VST.brouillon; return `<span class="st-state" style="--c:${c}">${l}</span>`; }
  function vBox(f) {
    if (!ready() || perso()) return '';
    const me = Team.uid(), st = f.vst || 'brouillon', mine = !f.aut || f.aut === me, canV = Team.canValidateForm(f);
    return `<div class="st-vbox">${vChip(f)}
      ${f.vst === 'valide' ? `<small>Validé par ${esc(nameOf(f.vby) || '—')} le ${f.vat ? new Date(f.vat).toLocaleDateString('fr-FR') : ''}</small>` : ''}
      ${f.vst === 'refuse' ? `<small>Refusé par ${esc(nameOf(f.vby) || '—')} : ${esc(f.vmotif || '')}</small>` : ''}
      ${f.aut ? `<small>Auteur : ${esc(nameOf(f.aut) || '—')}</small>` : ''}
      <div class="btnrow" style="padding:0">${mine && (st === 'brouillon' || st === 'refuse') ? '<button class="btn small" data-v="soumettre">Soumettre pour validation</button>' : ''}
        ${canV && st === 'soumis' ? '<button class="btn small" data-v="valider">Valider</button><button class="btn ghost small" data-v="refuser">Refuser</button>' : ''}</div></div>`;
  }
  function vBind(el, f, save) {
    if (!ready() || perso()) return;
    const me = Team.uid(), canV = Team.canValidateForm(f);
    // PV validé : en lecture seule pour qui ne peut pas valider
    if (f.vst === 'valide' && !canV) $$('.content input, .content select, .content textarea, .content [data-res], .content [data-r]', el).forEach(x => { x.disabled = true; x.style.pointerEvents = 'none'; });
    $$('[data-v]', el).forEach(b => b.onclick = async () => {
      const a = b.dataset.v; f.vhist = f.vhist || [];
      if (a === 'soumettre') { if (!f.aut) f.aut = me; f.vst = 'soumis'; f.vhist.push({ a: 'soumis', by: me, at: Date.now() }); }
      if (a === 'valider') { if (!(await confirmBox('Valider ce PV ?', 'Valider'))) return; f.vst = 'valide'; f.vby = me; f.vat = Date.now(); f.vmotif = ''; f.vhist.push({ a: 'valide', by: me, at: f.vat }); }
      if (a === 'refuser') { const r = await formSheet('Refuser le PV', [{ name: 'm', label: 'Motif (ce qu\'il faut corriger)', type: 'textarea' }], { okLabel: 'Refuser' }); if (!r || !r.m) return; f.vst = 'refuse'; f.vby = me; f.vat = Date.now(); f.vmotif = r.m; f.vhist.push({ a: 'refuse', by: me, at: f.vat, m: r.m }); }
      await save(); toast(a === 'soumettre' ? 'PV envoyé pour validation ✓' : a === 'valider' ? 'PV validé ✓' : 'PV refusé — renvoyé à l\'auteur');
      try { Sync.run({ quiet: true }).catch(() => {}); } catch (e) {}
    });
  }
  // ---------- Archive & Documentation (qualité) : classement des documents du projet ----------
  const DOC_CATS = [['paq', 'PAQ — Plan d\'assurance qualité', '📘'], ['proc', 'Procédures', '📑'], ['pc', 'Plans de contrôle', '🗂️'], ['ft', 'Fiches techniques et agréments', '🧾'],
    ['pv', 'PV de réception', '✅'], ['labo', 'Rapports d\'essais labo', '🧪'], ['nc', 'NC et actions correctives', '⚠️'], ['visa', 'Visas', '🖋️'], ['audit', 'Audits', '🔍'], ['autre', 'Divers', '📎'], ['archive', 'Archives', '🗄️']];
  async function renderDocs(root) {
    root.classList.toggle('qv-docs', QualityReceptions.glass(App.project));
    if (!App.docCat && App.docView !== 'type' && window.QualiteDocs && Team.flag('qdocs')) return QualiteDocs.render(root);   // v1.0.2xx : par partie d'ouvrage (par défaut)
    const pid = App.project.id, all = (await DB.byProject('files', pid)).filter(f => f.role === 'doc' && f.docCat), cat = App.docCat;
    const canW = Team.lvl('files') >= 2, inCat = (k) => all.filter(f => k === 'archive' ? f.archived : (!f.archived && f.docCat === k));
    if (!cat) {
      root.innerHTML = `<div class="pagehead"><h2>Documentation & archives</h2><p>Classement des documents du projet</p></div>
        ${window.QualiteDocs && Team.flag('qdocs') ? '<div class="qd-tabs"><button data-v="parties">🧱 Partie d\'ouvrage</button>' + (Team.flag('missionzone') ? '<button data-v="mz">🎯 Mission / zone</button>' : '') + '<button class="on" data-v="type">🗂️ Type</button></div>' : ''}
        <div class="st-docs">${DOC_CATS.map(([k, l, e]) => `<button class="st-doc" data-c="${k}"><span class="e">${e}</span><b>${esc(l)}</b><small>${inCat(k).length} document(s)</small></button>`).join('')}</div>`;
      $$('[data-c]', root).forEach(b => b.onclick = () => { App.docCat = b.dataset.c; renderDocs(root); });
      $$('[data-v]', root).forEach(b => b.onclick = () => { App.docView = b.dataset.v; renderSection(); });
      return;
    }
    const C = DOC_CATS.find(x => x[0] === cat) || DOC_CATS[0], L = inCat(cat).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    root.innerHTML = `<div class="pagehead"><button class="linkbtn" data-a="up">← Tous les classements</button><h2>${C[2]} ${esc(C[1])}</h2></div>
      ${L.length ? `<div class="list">${L.map(f => `<div class="row" data-id="${f.id}"><span>${icon('file')}</span><div class="grow"><div class="title">${esc(f.name || 'Document')}</div><div class="sub">${new Date(f.updatedAt || Date.now()).toLocaleDateString('fr-FR')}${f.archived ? ' · archivé' : ''}</div></div></div>`).join('')}</div>`
        : `<div class="empty">Aucun document ici.${canW && cat !== 'archive' ? '<br>Appuyez sur <b>+</b> pour ajouter un PDF, une photo, un Word ou un Excel.' : ''}</div>`}`;
    ($('[data-a=up]', root)||{}).onclick = () => { App.docCat = null; renderDocs(root); };
    $$('.row[data-id]', root).forEach(r => r.onclick = async () => { const f = L.find(x => x.id === r.dataset.id);
      const v = await menu(f.name || 'Document', [{ label: 'Ouvrir', icon: 'file', value: 'open' }, ...(canW ? [{ label: f.archived ? 'Sortir des archives' : 'Archiver', icon: 'folder', value: 'arc' }, { label: 'Changer de classement', icon: 'edit', value: 'mv' }, { label: 'Supprimer', icon: 'trash', danger: true, value: 'del' }] : [])]);
      if (v === 'open') return openFileRecord(f, f.name);
      if (v === 'arc') { f.archived = !f.archived; await DB.put('files', f); }
      if (v === 'mv') { const c = await menu('Classer dans', DOC_CATS.filter(x => x[0] !== 'archive').map(([k, l, e]) => ({ label: `${e} ${l}`, value: k, checked: k === f.docCat }))); if (c) { f.docCat = c; await DB.put('files', f); } }
      if (v === 'del' && await confirmBox(`Supprimer « ${f.name} » ?`, 'Supprimer')) await DB.del('files', f.id);
      renderDocs(root); });
    if (canW && cat !== 'archive') fab(root, async () => {
      const files = await pickFiles({ accept: '*/*', multiple: true }); if (!files || !files.length) return;
      for (const file of files) await DB.put('files', { projectId: pid, blob: file, mime: mimeFromName(file.name, file.type), name: file.name, role: 'doc', docCat: cat, by: Team.uid() });
      toast(`${files.length} document(s) ajouté(s) ✓`); renderDocs(root);
    });
  }

  function refreshRole() { applyRole(); try { App.project ? renderSection() : renderHome(); } catch (e) {} }
  return { families: FAMILIES, openDash, openPro, openTeamHub, openServiceLibrary, profileCardHTML, wsBtnHTML, wsMenu, homeServices, homeService, setHomeService, homeSvcBarHTML, filterByService, projectService, activeServiceKey, roleLabel, workspaceContext, configuredServices, projectServiceLabel, renderProjectTools, isEnt: () => plan().k === 'enterprise', svcq, quickPack, setPack, SVC_SHELLS, INTERVENANTS, bottomNav, ivKeyOfRole: (r) => ({ mo: 'moa', mod: 'moa', architecte: 'archi', bet: 'bet', bcontrole: 'bc', labo: 'labo', topoext: 'topo' })[r] || null, directionHTML, serviceHTML, toolsHTML, dashHTML, dashBind, startPreview, stopPreview, preview: () => PV.get(), plan, lvl, org, newProject, projectFiche, refreshRole, isPerso: perso, vBox, vBind, vChip, renderDocs };
})();
