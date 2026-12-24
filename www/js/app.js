// ---------- Thèmes ----------
const THEMES = [
  ['siteteam', '🏗️ SiteTeam (clair)', 'linear-gradient(160deg,#F2F5F9,#E3EAF3)', '#2164A8'],
  ['siteteam-dark', '🌙 SiteTeam (sombre)', 'linear-gradient(160deg,#132238,#0B1422)', '#4C8DDB'],
  ['dark', 'Classique', 'linear-gradient(160deg,#2c313a,#1b1e24)', '#5b8def'],
  ['glass', 'Verre', 'radial-gradient(60% 40% at 0 0,#3b82f6aa,transparent),radial-gradient(50% 40% at 100% 40%,#a855f7aa,transparent),#0e1430', 'linear-gradient(135deg,#4f8cff,#a855f7)'],
  ['sakura', '🌸 Sakura', 'radial-gradient(60% 40% at 0 0,#ff6faecc,transparent),radial-gradient(50% 40% at 100% 40%,#ffb6d5aa,transparent),#2a0f22', 'linear-gradient(135deg,#ff6fae,#c084fc)'],
  ['lavande', '💜 Lavande', 'radial-gradient(60% 40% at 0 0,#a78bfacc,transparent),radial-gradient(50% 40% at 100% 40%,#f0abfc88,transparent),#1b1533', 'linear-gradient(135deg,#a78bfa,#f0abfc)'],
  ['peche', '🍑 Pêche', 'radial-gradient(60% 40% at 0 0,#fb923ccc,transparent),radial-gradient(50% 40% at 100% 40%,#fda4afaa,transparent),#2a1514', 'linear-gradient(135deg,#fb923c,#f472b6)'],
  ['ocean', '🌊 Océan', 'radial-gradient(60% 40% at 0 0,#06b6d4cc,transparent),radial-gradient(50% 40% at 100% 40%,#3b82f6aa,transparent),#061a26', 'linear-gradient(135deg,#06b6d4,#3b82f6)'],
  ['foret', '🌿 Forêt', 'radial-gradient(60% 40% at 0 0,#22c55ebb,transparent),radial-gradient(50% 40% at 100% 40%,#14b8a688,transparent),#0b1a12', 'linear-gradient(135deg,#22c55e,#14b8a6)'],
  ['sunset', '🌅 Sunset', 'radial-gradient(60% 40% at 0 0,#f97316cc,transparent),radial-gradient(50% 40% at 100% 40%,#ec4899bb,transparent),#1f0f24', 'linear-gradient(135deg,#f97316,#8b5cf6)'],
  ['pro', '💼 Pro sobre', 'linear-gradient(160deg,#20242a,#15171b)', '#4b6584'],
  ['net', '📄 Net clair', 'linear-gradient(160deg,#ffffff,#eef1f5)', '#334155'],
  ['noir-or', '🖤 Noir & Or', 'radial-gradient(60% 40% at 0 0,#d4a53766,transparent),#0a0a0a', 'linear-gradient(135deg,#d4a537,#f5d77a)'],
];
const themeInt = () => { try { return localStorage.getItem('theme.int') || 'compact'; } catch (e) { return 'compact'; } };
function applyTheme(t) {
  const h = document.documentElement;
  h.className = h.className.split(' ').filter(c => c && c !== 'glass' && c !== 'sober' && !c.startsWith('th-') && !c.startsWith('gi-')).join(' ');
  if (t === 'siteteam') h.classList.add('sober', 'th-net', 'th-st');   // SiteTeam UI Kit : clair, Navy / Blue / Amber / Green
  else if (t === 'siteteam-dark') h.classList.add('sober', 'th-pro', 'th-st', 'th-std');   // v1.0.34 : SiteTeam sombre professionnel
  else if (t === 'pro' || t === 'net') h.classList.add('sober', 'th-' + t);   // thèmes professionnels : sobres, sans effets
  else if (t && t !== 'dark') { h.classList.add('glass'); if (t !== 'glass') h.classList.add('th-' + t); h.classList.add('gi-' + themeInt()); }
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = ({ dark: '#1b1e24', glass: '#0e1430', pro: '#15171b', net: '#ffffff', siteteam: '#ffffff', 'siteteam-dark': '#101C2E' })[t] || getComputedStyle(h).getPropertyValue('--base').trim() || '#1b1e24';
}
// v1.0.30 : le thème SiteTeam (UI Kit) devient le thème par défaut ; un thème choisi auparavant (autre que « Classique ») est conservé
try { if (!localStorage.getItem('theme.v30')) { const t0 = localStorage.getItem('theme'); if (!t0 || t0 === 'dark') localStorage.setItem('theme', 'siteteam'); localStorage.setItem('theme.v30', '1'); } } catch (e) {}
const dsMode = () => { try { return localStorage.getItem('st.design') === 'riche' ? 'riche' : 'sobre'; } catch (e) { return 'sobre'; } };
const curTheme = () => { try { return localStorage.getItem('theme') || 'siteteam'; } catch (e) { return 'siteteam'; } };
try { applyTheme(curTheme()); } catch (e) {}
function chooseTheme(after) {
  const s = sheet(`<div style="padding:0 16px 14px"><h3 style="margin:0 0 10px">Apparence</h3><div class="thm-grid">${THEMES.map(([k, l, bg, fab]) => `<button class="thm ${curTheme() === k ? 'on' : ''}" data-t="${k}"><i style="background:${bg};--fab:${fab}"><u></u></i>${l}</button>`).join('')}</div>
    <div class="thm-int"><span>Rendu</span><button data-int="compact" class="${themeInt() === 'compact' ? 'on' : ''}">Net (compact)</button><button data-int="verre" class="${themeInt() === 'verre' ? 'on' : ''}">Verre (transparent)</button></div>
    <div class="thm-int"><span>Design</span><button data-ds="sobre" class="${dsMode() === 'sobre' ? 'on' : ''}">Sobre (lisible)</button><button data-ds="riche" class="${dsMode() === 'riche' ? 'on' : ''}">Riche (icônes 3D)</button></div>
    <small style="color:var(--muted)">Le thème s'applique tout de suite, sur tous les écrans.</small></div>`, {});
  // 1.0.409 : design « sobre » par défaut (demande du propriétaire) ; « riche » rétablit les icônes 3D — rechargement pour redessiner les icônes
  $$('[data-ds]', s.el).forEach(b => b.onclick = () => { if (b.dataset.ds === dsMode()) return; try { localStorage.setItem('st.design', b.dataset.ds); } catch (e) {} location.reload(); });
  $$('[data-int]', s.el).forEach(b => b.onclick = () => { try { localStorage.setItem('theme.int', b.dataset.int); } catch (e) {} applyTheme(curTheme()); $$('[data-int]', s.el).forEach(x => x.classList.toggle('on', x === b)); after && after(); });
  $$('[data-t]', s.el).forEach(b => b.onclick = () => { const t = b.dataset.t; try { localStorage.setItem('theme', t); } catch (e) {} applyTheme(t); $$('.thm', s.el).forEach(x => x.classList.toggle('on', x === b)); after && after(); });
}
// Application principale : écrans et navigation
const CATEGORIES = ['Gros œuvre', 'Coffrage', 'Ferraillage', 'Béton', 'Maçonnerie', 'Étanchéité', 'Électricité', 'Plomberie', 'Menuiserie', 'Finitions', 'Sécurité', 'Qualité'];
const LINK_CATS = [
  { key: 'coffrage', label: 'Plan coffrage', icon: 'plans', type: 'doc' },
  { key: 'ferraillage', label: 'Plan ferraillage', icon: 'layers', type: 'doc' },
  { key: 'coupe', label: 'Coupe', icon: 'ruler', type: 'doc' },
  // PV / photos / notes : maintenant dans les tableaux de réception et de bétonnage (affichés seulement s'il en reste d'anciens)
  { key: 'pv', label: 'PV', icon: 'report', type: 'pv', legacy: true },
  { key: 'photo', label: 'Photos', icon: 'camera', type: 'photo', legacy: true },
  { key: 'note', label: 'Notes', icon: 'edit', type: 'note', legacy: true },
];
const EXTRA_CAT_SUGGEST = ['Maçonnerie', 'Plâtrerie', 'Charpente', 'Façade', 'Étanchéité', 'Électricité', 'Plomberie', 'Menuiserie', 'Carrelage', 'Peinture', 'Escalier', 'Fondations'];
const FORM_TEMPLATES = [
  { id: 'ferraillage', title: 'Réception ferraillage', items: ['Diamètres conformes au plan', 'Espacement des armatures', 'Nombre de barres', 'Longueurs de recouvrement', 'Enrobage (cales en place)', 'Ligatures / stabilité de la cage', 'Propreté des armatures', 'Attentes en place', 'Cadres et épingles'] },
  { id: 'coffrage', title: 'Réception coffrage', items: ['Implantation / axes', 'Dimensions conformes', 'Aplomb / verticalité', 'Niveau / altimétrie', 'Étanchéité des joints', 'Huile de décoffrage', 'Étaiement et stabilité', 'Réservations en place', 'Propreté du fond'] },
  { id: 'betonnage', title: 'Contrôle bétonnage', items: ['Bon de livraison conforme', 'Classe de béton conforme', 'Slump test (affaissement)', 'Prélèvement éprouvettes', 'Vibration correcte', 'Hauteur de chute respectée', 'Cure du béton', 'Météo compatible'] },
  { id: 'maconnerie', title: 'Contrôle maçonnerie', items: ['Implantation', 'Aplomb', 'Niveau', 'Épaisseur des joints', 'Chaînages', 'Linteaux', 'Harpage / liaison', 'Propreté'] },
  { id: 'etancheite', title: 'Contrôle étanchéité', items: ['Support propre et sec', 'Primaire appliqué', 'Recouvrement des lés', 'Relevés', 'Évacuations EP', 'Essai d\'eau (mise en eau)', 'Protection'] },
  { id: 'vide', title: 'Formulaire vide', items: [] },
];
const WEATHER = ['Ensoleillé', 'Nuageux', 'Pluie', 'Vent fort', 'Chaleur', 'Froid'];

const APP_VERSION = '__APP_VERSION__';
const App = { project: null, section: 'dashboard', taskFilter: 'all', companyFilter: 'all', search: '' };

// ---------- Helpers données ----------
async function fileURL(fileId) {
  const f = await DB.get('files', fileId);
  return f ? BlobURL.get(f.id, f.blob) : '';
}
// liens stables (Global Fix) : chaque pièce garde organisation / projet / module / enregistrement / champ ; jamais le numéro de ligne affiché
function captureLink(projectId, role, extra) {
  try { if (typeof Capture === 'undefined') { delete extra.link; return; }
    if (!extra.capture) extra.capture = Capture.scopeFor(projectId, { ...extra, role }); delete extra.link; } catch (e) { delete extra.link; }
}
function captureTrack(rec) { try { if (typeof Capture !== 'undefined' && rec) Capture.trackExisting(rec); } catch (e) {} return rec; }
async function saveImageFile(projectId, file, role = 'photo', extra = {}) {
  const hq = extra.hq; delete extra.hq; captureLink(projectId, role, extra);
  if (file._w && /jpe?g/i.test(file.type || '')) return captureTrack(await DB.put('files', { projectId, blob: file, mime: 'image/jpeg', name: file.name, role, w: file._w, h: file._h, ...extra }));   // déjà recadrée et compressée
  const { blob, w, h } = await compressImage(file, role === 'plan' ? 5000 : hq ? 2200 : 1600, role === 'plan' ? 0.93 : hq ? 0.86 : 0.82);
  return captureTrack(await DB.put('files', { projectId, blob, mime: 'image/jpeg', name: file.name, role, w, h, ...extra }));
}
async function addPhotos(projectId, extra = {}) {
  const src = await pickSource(extra.scan ? 'Ajouter un PV' : 'Ajouter des photos');
  if (!src) return [];
  let files = await pickImages(src);
  if (!files.length) return [];
  const scan = extra.scan; delete extra.scan;
  if (scan) { const sc = await scanDocuments(files); if (!sc || !sc.length) return []; files = sc; extra.hq = true; }
  // v1.0.44 : enregistrement immédiat (sans écran d'attente) ; réduction et envoi vers Drive en arrière-plan
  if (!scan && typeof PhotoQ !== 'undefined') { const ex2 = { ...extra }; captureLink(projectId, 'photo', ex2); const recs = await PhotoQ.save(projectId, files, ex2); recs.forEach(captureTrack); if (recs.length > 1) toast(`📷 ${recs.length} photos ajoutées — envoi en arrière-plan`); return recs; }
  const ld = loading('Enregistrement…');
  try {
    const out = [];
    for (const f of files) out.push(await saveImageFile(projectId, f, 'photo', { ...extra }));
    return out;
  } finally { ld.close(); }
}
function thumbsHTML(files, editable = true) {
  return `<div class="thumbs">${files.map(f => `<div class="t" data-id="${f.id}"><img src="${BlobURL.get(f.id, f.blob)}">${editable ? `<button class="x" data-del="${f.id}">×</button>` : ''}</div>`).join('')}
    ${editable ? `<button class="t add" data-a="addphoto">${icon('camera')}</button>` : ''}</div>`;
}
async function loadFiles(ids = []) {
  const out = [];
  for (const id of ids) { const f = await DB.get('files', id); if (f) out.push(f); }
  return out;
}
function shareWhatsApp(text) {
  openUrl('https://wa.me/?text=' + encodeURIComponent(text));
}

// ---------- Rappels : couleur selon l'échéance ----------
// late = aujourd'hui ou dépassé (rouge, reste jusqu'au ✓) · soon = demain (vert) · '' = plus tard
const rapDays = (x) => { if (!x.at) return 99; const d = new Date(x.at.slice(0, 10) + 'T00:00:00'), t = new Date(todayISO() + 'T00:00:00'); return Math.round((d - t) / 864e5); };
const rapState = (x) => { const d = rapDays(x); return d <= 0 ? 'late' : d === 1 ? 'soon' : ''; };
const rapRank = (x) => ({ late: 0, soon: 1 })[rapState(x)] ?? 2;
const rapLabel = (x) => { const d = rapDays(x); return d < 0 ? ` · en retard de ${-d} j` : d === 0 ? " · aujourd'hui" : d === 1 ? ' · demain' : ''; };

// ---------- Accueil : projets ----------
// v1.0.44 : ce que montre chaque projet sur l'accueil dépend du service (et se personnalise) — la réception / les PV ne concernent que la qualité
const HOME_BLOCKS = [['lots', '📊 Lots & niveaux (avancement, alertes)'], ['av', '🏗️ Avancement second œuvre'], ['rec', '🔩 Suivi technique (réception, bétonnage, suivis)'], ['pv', '📥 PV à récupérer'], ['pvv', '📋 PV à valider / à corriger'], ['res', '⚠️ Réserves ouvertes'], ['rap', '🔔 Rappels']];
const HOME_DEF = { qualite: ['rec', 'pv', 'pvv', 'res', 'rap'], labo: ['rec', 'pvv', 'rap'], centrale: ['rec', 'rap'], travaux: ['lots', 'av', 'res', 'rap'], ferraillage: ['lots', 'rec', 'res', 'rap'], methodes: ['lots', 'av', 'rap'], bim: ['lots', 'av', 'rap'],
  topo: ['av', 'rap'], hse: ['res', 'rap'], metre: ['lots', 'av', 'rap'], contrats: ['lots', 'rap'], direction: ['lots', 'pvv', 'res', 'rap'] };
function homeBlocks() {
  try { const c = JSON.parse(localStorage.getItem('home.blocks') || 'null'); if (Array.isArray(c)) return new Set(c); } catch (e) {}
  if (!Team.ready()) return new Set(HOME_BLOCKS.map(b => b[0]));
  const me = Team.me() || {}; let sv = me.service || (typeof tmRoleOf === 'function' ? tmRoleOf(me.role).s : '');
  if (me.admin && !Team.isPerso()) sv = sv && HOME_DEF[sv] && sv !== 'direction' ? sv : 'direction';
  if (Team.isPerso()) { const M = typeof metierOf === 'function' && metierOf(Team.profil().metier); sv = (M && M.s) || sv || 'qualite'; }
  return new Set(HOME_DEF[sv] || ['lots', 'res', 'rap']);
}
async function homeBlocksEdit() {
  for (;;) {
    const cur = homeBlocks();
    const v = await menu('Ce que je vois dans chaque projet', [...HOME_BLOCKS.map(([k, l]) => ({ label: l, value: k, checked: cur.has(k) })), { label: '↺ Revenir au choix de mon service', value: '__def' }, { label: '✓ Terminé', value: '__ok' }]);
    if (!v || v === '__ok') break;
    if (v === '__def') { try { localStorage.removeItem('home.blocks'); } catch (e) {} continue; }
    cur.has(v) ? cur.delete(v) : cur.add(v);
    try { localStorage.setItem('home.blocks', JSON.stringify([...cur])); } catch (e) {}
  }
  renderHome();
}
let homeRender = 0;
async function renderHome() {
  const revision = ++homeRender, company = Team.cid();
  const current = () => revision === homeRender && !App.project && Team.cid() === company;
  Quality360Route.unmount();
  Quality360Route.leave();   // retour à l'accueil des projets : on quitte le contexte du Service Qualité
  // v1.0.2xx : Qualité (aut_0) revient sur l'accueil standard (demande du propriétaire, capture à l'appui) — un
  // accueil « normal » comme n'importe quel espace Pro (barre du bas, bascule d'espace en haut), pas un écran
  // à part ; seul « Outils du projet » (ST.renderProjectTools) reste spécifique au service Qualité.
  // v1.0.3xx : Travaux (aut_2) avait eu, un temps, un accueil dédié (renderSvcTravaux) — retiré pour la même
  // raison : demande du propriétaire d'une interface standard pour TOUS les services, chacun gardant seulement
  // sa propre couleur sur ses volets dans « Outils du projet » (SVC_SHELLS). Son outil Matériaux (Ferraillage)
  // reste accessible, maintenant comme un volet normal (voir SVC_SHELLS « travaux », siteteam.js).
  App.fromBrief = null;
  $('#app').classList.remove('with-pnav', 'q-premium-shell', 'q-service-brand', 'q-pearl');
  const keepScroll = App.project ? 0 : (($('.h2-body') || {}).scrollTop || 0);
  $('#app').classList.remove('with-bnav');
  App.homeFocus = null;   // plus de page intermédiaire : la liste des chantiers, un toucher = on entre
  App.project = null;
  BackStack.length = 0;
  // v1.0.3xx (point 17) : une Entreprise toute neuve, sans aucun service débloqué, n'a aucun accès projet (demande
  // du propriétaire — « مايكون فيها والو حتا يشري service ») : accueil dédié avec seulement « Ajouter un service »,
  // plutôt que le tableau de bord standard (vide et sans droits, trompeur).
  if (Team.ready() && (Team.company() || {}).kind === 'entreprise' && !Team.entHasAll() && !(Team.entSvcKeys() || []).length) {
    // IMPORTANT : classe « home2 » obligatoire — c'est elle que l'écran de démarrage (index.html, MutationObserver)
    // attend pour se refermer après le chargement. Sans elle, l'application reste bloquée sur « Ouverture… » pour
    // tout compte dont l'espace actif est une Entreprise sans aucun service débloqué (bug v1.0.321, corrigé ici).
    $('#app').innerHTML = `<div class="home2"><div class="topbar dark"><h1>${esc((Team.company() || {}).name || 'Entreprise')}</h1><button class="iconbtn" data-a="ws">⇄</button></div>
      <div class="h2-body" style="padding:22px 16px;text-align:center">
        <div style="font-size:52px;margin-bottom:6px">🏢</div>
        <h2 style="margin:0 0 6px">Votre Entreprise est prête</h2>
        <p class="muted" style="max-width:320px;margin:0 auto 18px">Ajoutez votre premier service (Qualité, Travaux, HSE, Études…) pour commencer à créer des projets et inviter votre équipe.</p>
        <button class="btn" data-a="add">＋ Ajouter un service</button>
      </div></div>`;
    ($('[data-a=add]') || {}).onclick = () => MesEspaces.openEntAdd().then(() => renderHome());
    ($('[data-a=ws]') || {}).onclick = () => Team.openSwitcher(true);
    return;
  }
  const allP = await DB.all('projects');
  if (!current()) return;
  const projectsAll = allP.filter(p => Team.canProject(p.id)).sort((a, b) => b.updatedAt - a.updatedAt);
  // 1.0.376 : chaque service a ses projets — après un choix explicite de service, seuls ses projets sont listés (les anciens projets sans service = Qualité)
  const projects = ST.filterByService ? ST.filterByService(projectsAll) : projectsAll;
  if (!projectsAll.length && allP.length) {
    setTimeout(async () => {
      if (!current()) return;
      const choice = await menu('Vérifiez votre connexion pour confirmer votre accès aux projets de cet espace.', [
        { label: 'Réessayer la connexion', icon: 'refresh', value: 'retry' },
        { label: 'Envoyer le rapport (WhatsApp)', icon: 'share', value: 'diag' },
        { label: 'Fermer', icon: 'check', value: 'x' },
      ]);
      if (choice === 'retry') { try { await Team.boot(); } catch (e) {} renderHome(); }
      else if (choice === 'diag') safeModeInfo();
    }, 700);
  }
  const [allTasks, allRecs, allLinks, allForms] = await Promise.all([DB.all('tasks'), DB.all('receptions'), DB.all('links'), DB.all('forms').catch(() => [])]);
  if (!current()) return;
  const meUid = Team.ready() ? Team.uid() : '';
  const svcBar = Team.ready() && ST.homeSvcBarHTML ? ST.homeSvcBarHTML() : '';
  const HB = homeBlocks(), fRec = featOn('reception') && (HB.has('rec') || HB.has('pv')), fTasks = featOn('tasks') && HB.has('res'), fAv = featOn('avancement') && HB.has('av'), fLots = HB.has('lots') && typeof lsState === 'function', fPvv = HB.has('pvv'), fRap = HB.has('rap');
  const today = todayISO();
  const wk = new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10);
  const stats = (p) => {
    const t = allTasks.filter(x => x.projectId === p.id), r = allRecs.filter(x => x.projectId === p.id);
    const cnt = (kind, from) => r.filter(d => (d.type === 'Bétonnage') === (kind === 'B') && (!from || d.date >= from)).reduce((a, d) => a + (d.rows || []).filter(x => x.element && x.status !== 'pending').length, 0);
    const pvl = r.filter(d => d.type !== 'Bétonnage').flatMap(d => (d.rows || []).filter(pvMissing).map(x => d.date));
    return { open: t.filter(x => !isLifted(x)).length, late: t.filter(isLate).length, pv: pvl.length, pvOld: pvl.filter(dt => daysSince(dt) >= 3).length,
      today: cnt('F', today) + cnt('B', today), fT: cnt('F', today), fW: cnt('F', wk), fA: cnt('F'), bT: cnt('B', today), bW: cnt('B', wk), bA: cnt('B'),
      rap: (p.rappels || []).filter(x => !x.done).sort((a, b) => rapRank(a) - rapRank(b) || (a.at || '9').localeCompare(b.at || '9')),
      av: fAv ? avHomeStats(p, allLinks) : null,
      // v1.0.43 : la validation des PV se lit dans chaque projet (plus de bloc global sur l'accueil)
      lots: fLots ? (() => { const ids = Object.keys(p.lotSuivi || {}).filter(id => { const D = p.lotSuivi[id] || {}; return (D.eq || []).length || Object.keys(D.parts || {}).length || D.deb; }); if (!ids.length) return null;
        const S = ids.map(id => lsState(p.lotSuivi[id])); return { n: ids.length, av: Math.round(S.reduce((a, x) => a + x.real, 0) / S.length), red: S.reduce((a, x) => a + x.al.filter(z => z[0] === 'r').length, 0), rec: S.reduce((a, x) => a + x.al.filter(z => /réception à faire/.test(z[1])).length, 0) }; })() : null,
      pva: Team.ready() && fPvv ? allForms.filter(f => f.projectId === p.id && f.vst === 'soumis' && Team.canValidateForm(f)).length : 0,
      pvc: Team.ready() && fPvv ? allForms.filter(f => f.projectId === p.id && f.aut === meUid && f.vst === 'refuse').length : 0 };
  };
  App.homeOpen = App.homeOpen || {};
  const HUES = [['#2563eb', '#1e3a8a'], ['#0d9488', '#134e4a'], ['#7c3aed', '#4c1d95'], ['#ea580c', '#7c2d12'], ['#db2777', '#831843'], ['#0891b2', '#164e63']];
  const hue = (s) => HUES[[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];
  const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const h = new Date().getHours(), hello = h < 5 ? 'Bonne nuit' : h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
  let uname = ''; try { uname = localStorage.getItem('userName') || ''; } catch (e) {}
  const PHR = h < 12 ? ['Bonne journée sur le chantier ☀️', 'Prêt pour les réceptions du jour ?', 'Un café, et on attaque 💪', 'Nouvelle journée, nouveaux niveaux 🏗️', 'La qualité commence dès le matin ✅']
    : h < 18 ? ['Bon courage pour l\'après-midi 💪', 'Pensez aux PV de la matinée 📋', 'Le bétonnage avance ? 🏗️', 'Encore un effort, la journée avance bien', 'Un point sur les réserves ?']
    : ['Belle soirée, bon travail aujourd\'hui 👏', 'Le temps de faire le bilan du jour 📊', 'Pensez à envoyer les tableaux du jour 📤', 'Reposez-vous, demain on continue 🌙', 'Merci pour cette journée de chantier'];
  const phrase = PHR[(new Date().getDate() + h) % PHR.length];
  const dateL = new Date().toLocaleDateString({ ar: 'ar-MA', en: 'en-GB' }[Lang.cur] || 'fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const detHTML = (p, st) => { const due = (x) => x.at && x.at.slice(0, 10) <= today, ropen = !!(App.homeRap || {})[p.id]; return `<div class="h2-det">
              ${st.lots ? `<div class="h2-kpi" style="grid-template-columns:1fr;margin:0 0 10px"><div class="${st.lots.red ? 'r' : 'g'}" data-go="${p.id}|lotsuivi"><b>${st.lots.av}%</b><span>Lots & niveaux · ${st.lots.n} lot(s) suivis ›</span>${st.lots.red || st.lots.rec ? `<small>${st.lots.red ? st.lots.red + ' alerte(s)' : ''}${st.lots.red && st.lots.rec ? ' · ' : ''}${st.lots.rec ? st.lots.rec + ' réception(s) à faire' : ''}</small>` : ''}</div></div>` : ''}
              ${fPvv && (st.pva || st.pvc) ? `<div class="h2-kpi"><div class="${st.pva ? 'o' : 'g'}" data-go="${p.id}|forms"><b>${st.pva}</b><span>PV à valider ›</span></div><div class="${st.pvc ? 'r' : 'g'}" data-go="${p.id}|forms"><b>${st.pvc}</b><span>PV à corriger ›</span></div></div>` : ''}
              ${st.av ? `<div class="h2-kpi" style="grid-template-columns:1fr;margin:0 0 10px"><div class="${st.av.late ? 'r' : 'g'}" data-go="${p.id}|avancement"><b>${st.av.pct}%</b><span>Avancement second œuvre · ${st.av.locs} locaux ›</span>${st.av.late ? `<small>${st.av.late} engagement(s) en retard</small>` : ''}</div></div>` : ''}
              ${fRec && HB.has('rec') ? `<table class="h2-tab"><tr><th></th><th>Aujourd'hui</th><th>7 jours</th><th>Total</th></tr>
                <tr data-go="${p.id}|reception"><td>Réception ferraillage ›</td><td><b>${st.fT}</b></td><td>${st.fW}</td><td>${st.fA}</td></tr>
                <tr data-go="${p.id}|beton"><td>Bétonnage ›</td><td><b>${st.bT}</b></td><td>${st.bW}</td><td>${st.bA}</td></tr></table>` : ''}
              ${(fRec && HB.has('pv')) || fTasks ? `<div class="h2-kpi" style="${fRec && HB.has('pv') && fTasks ? '' : 'grid-template-columns:1fr'}">${fRec && HB.has('pv') ? `<div class="${st.pv ? 'r' : 'g'}" data-go="${p.id}|pv"><b>${st.pv}</b><span>PV à récupérer ›</span>${st.pvOld ? `<small>dont ${st.pvOld} > 3 jours</small>` : ''}</div>` : ''}
                ${fTasks ? `<div class="${st.open ? 'o' : 'g'}" data-go="${p.id}|tasks"><b>${st.open}</b><span>Réserves ouvertes ›</span>${st.late ? `<small>${st.late} en retard</small>` : ''}</div>` : ''}</div>` : ''}
              ${fRap ? `<div class="h2-rh"><button class="h2-rt" data-raptog="${p.id}"><b>🔔 Rappels</b><span class="n">${st.rap.length}</span>${st.rap.some(due) ? '<span class="due">à faire</span>' : ''}<span class="chev" style="transform:rotate(${ropen ? 180 : 0}deg)">${icon('chevdown')}</span></button><button data-addrap="${p.id}">${icon('plus')} Ajouter</button></div>
              ${!ropen ? '' : st.rap.length ? st.rap.map(x => `<div class="h2-rap ${rapState(x)}"><button class="ck" data-rapok="${p.id}|${x.id}"></button><div class="grow" data-rapedit="${p.id}|${x.id}"><span>${esc(x.text)}</span>${x.at ? `<small>${fmtDate(x.at.slice(0, 10))}${x.at.length > 10 ? ' · ' + x.at.slice(11, 16) : ''}${rapLabel(x)}</small>` : ''}</div><button class="iconbtn sm" data-rapdel="${p.id}|${x.id}">${icon('close')}</button></div>`).join('') : '<div class="h2-none">Aucun rappel</div>'}` : ''}
              <button class="h2-cust" data-a="hblocks">${icon('settings')} Choisir ce que je vois ici</button>
            </div>`; };
  const fp = App.homeFocus && projects.find(x => x.id === App.homeFocus); if (!fp) App.homeFocus = null;
  const focusHTML = () => { const st = stats(fp), [c1, c2] = hue(fp.name); if (!fRec) { st.today = 0; st.pv = 0; } if (!fTasks) { st.open = 0; st.late = 0; }
    return `<div class="h2-focus"><div class="h2-band" style="--c1:${c1};--c2:${c2}"><button class="h2-bk" data-a="unfocus" aria-label="Mes chantiers">${icon('back')}</button>
      <span class="h2-bav">${esc(initials(fp.name))}</span><b class="grow">${esc(fp.name)}</b><button class="h2-bopen" data-open="${fp.id}">Ouvrir ${icon('chevright')}</button></div>
      <button class="h2-bbrief" data-brief="${fp.id}">☀️ Briefing du chantier</button>${detHTML(fp, st)}</div>`; };
  // 1.0.411 : vue d'ensemble « Bento » (chiffres réels des projets affichés, selon les blocs choisis et les droits)
  const btRows = projects.map(p => ({ p, st: stats(p) })), btAll = (() => { try { return !Array.isArray(JSON.parse(localStorage.getItem('home.blocks') || 'null')); } catch (e) { return true; } })(),   // sans choix personnel : tout ce que ses droits permettent
    btSee = (k, f, sec) => (btAll || HB.has(k)) && featOn(f) && Team.canSection(sec), btF = { rec: btSee('rec', 'reception', 'reception'), pv: btSee('pv', 'reception', 'reception'), tasks: btSee('res', 'tasks', 'tasks') };
  $('#app').innerHTML = `
    <div class="home2">
      <div class="h2-hero">
        <div class="h2-top"><div class="brand notr"><span class="logo st-lg">${stLogo()}</span><b class="bt">SITETEAM</b></div>
          <div class="h2-acts"><button class="h2-cloud ${Sync.enabled() ? 'on' : 'off'}" data-a="sync" title="Google Drive">${icon('drive')}<i data-syncdot></i></button>
          ${Sync.enabled() ? `<button class="iconbtn" data-a="syncnow" title="Synchroniser">${icon('undo')}</button>` : ''}
          ${featOn('career') && !(Team.ready() && !Team.isCollab()) ? `<button class="iconbtn h2-emo" data-a="career" title="Emploi & carrière">💼${(() => { try { return +localStorage.getItem('job.new') > 0 ? `<i class="h2-badge">${localStorage.getItem('job.new')}</i>` : ''; } catch (e) { return ''; } })()}</button>` : ''}
          ${svcBar ? `<button class="iconbtn h2-wsc" data-a="wsmenu" aria-haspopup="menu" title="${esc(ST.roleLabel ? ST.roleLabel() : 'Espace')} · changer d’espace" aria-label="Changer d’espace">${icon('team')}</button>` : ''}
          <button class="iconbtn h2-emo off" data-a="freeph" title="Stockage">🧹</button>
          <button class="iconbtn h2-quit" data-a="quit" title="Fermer (appui long : verrouiller)">${icon('power')}</button>
          <button class="iconbtn" data-a="homemore">${icon('more')}</button></div></div>
        <div class="h2-chiprow${svcBar ? ' has-svc' : ''}">${svcBar || (() => { if (Team.ready() && Team.isCollab()) return '<span class="h2-role">🤝 Collaborateur · projet partagé</span>'; if (ST.isPerso()) { if (Team.isFree()) return '<span class="h2-role" title="Pack Basic">🆓 Free</span>'; const M = metierOf(Team.profil().metier); Org.apply && Org.poste() && Org.apply(); return `<span class="h2-role" title="Votre métier (profil)">👷 ${esc(M ? M.l : 'Espace personnel')}</span>`; } if (Team.ready()) { const P = Org.poste(); if (P) Org.apply(); return `<span class="h2-role" title="Votre rôle dans cette organisation">${esc(ST.roleLabel())}</span>`; } const P = Org.poste(); if (P) { Org.apply(); return `<span class="h2-role" title="Votre poste local">${P.svc.e} ${esc(P.n)}</span>`; } const r = applyRoleColor(), R = r && roleOf(r); return Team.ready() ? '' : (R ? `<button class="h2-role" data-a="role">${R.e} ${esc(R.n.split(' / ')[0])}</button>` : ''); })()}${!svcBar && Team.ready() && ST.wsBtnHTML ? ST.wsBtnHTML() : ''}</div>
        <div class="h2-who"><div class="h2-whot">
        <div class="h2-hello" data-a="uname">${tr(hello)}${uname ? (Lang.cur === 'ar' ? '، ' : ', ') + esc(uname) : ''} 👷</div>
        <div class="h2-phrase">${phrase}</div>
        <div class="h2-date">${dateL.charAt(0).toUpperCase() + dateL.slice(1)}</div></div></div>
      </div>
      <div class="h2-body">
        ${(() => { const N = Team.ready() && (Team.appCfg().news || {})[Team.pack()]; let off = ''; try { off = localStorage.getItem('st.newsOff') || ''; } catch (e) {} return N && N.text && off !== String(N.id) ? `<div class="st-msg"><span>✨</span><p><b>Ce qui est nouveau</b><br>${esc(N.text)}</p><button class="iconbtn sm" data-a="newsoff" aria-label="Masquer">${icon('close')}</button></div>` : ''; })()}
        ${(() => { const M = Team.ready() && Team.appCfg().message; let off = ''; try { off = localStorage.getItem('st.msgOff') || ''; } catch (e) {}
          return M && M.on && M.text && off !== String(M.id || M.text) ? `<div class="st-msg ${M.level === 'alerte' ? 'al' : ''}"><span>${M.level === 'alerte' ? '⚠️' : '📣'}</span><p>${esc(M.text)}</p><button class="iconbtn sm" data-a="msgoff" aria-label="Masquer">${icon('close')}</button></div>` : ''; })()}
        ${(() => {
          // v1.0.32 : accueil en onglets (barre du bas) — Accueil · Projets · Outils ; chaque onglet est court, sans doublon
          const card = (p) => { p = p.name && String(p.name).trim() ? p : { ...p, name: p.address || p.pdfTitle || 'Projet sans nom' }; const st = stats(p), [c1, c2] = hue(p.name), open = !!App.homeOpen[p.id];
          const due = (x) => x.at && x.at.slice(0, 10) <= today;
          if (!fRec) { st.today = 0; st.pv = 0; } if (!HB.has('pv')) st.pv = 0; if (!fTasks) { st.open = 0; st.late = 0; }
          return `<div class="h2-proj ${open ? 'open' : ''}"><div class="h2-stick"><button class="h2-card" data-id="${p.id}">
            <span class="h2-av" style="background:linear-gradient(135deg,${c1},${c2})">${esc(initials(p.name))}</span>
            <span class="grow"><b>${esc(p.name)}</b>${p.address ? `<small>${icon('pin')} ${esc(p.address)}</small>` : ''}
              <span class="h2-chips">
                ${Team.ready() && Team.sharedOf(p.id) ? `<i class="c-b">🤝 ${esc(Team.sharedOf(p.id).ownerName || 'Projet partenaire')}</i>` : ''}
                ${st.today ? `<i class="c-b">${st.today} réception(s) aujourd'hui</i>` : ''}
                ${st.pv ? `<i class="c-r c-go" data-pvgo="${p.id}">${st.pv} PV à récupérer ›</i>` : ''}
                ${st.lots && st.lots.red ? `<i class="c-r">📊 ${st.lots.red} alerte(s) lots</i>` : ''}${st.lots && st.lots.rec ? `<i class="c-y">✓ ${st.lots.rec} réception(s) à faire</i>` : ''}
                ${fRap && st.rap.length ? `<i class="${st.rap.some(x => rapState(x) === 'late') ? 'c-r' : st.rap.some(x => rapState(x) === 'soon') ? 'c-g2' : 'c-y'}">🔔 ${st.rap.length} rappel(s)</i>` : ''}
                ${st.pva ? `<i class="c-b">📋 ${st.pva} PV à valider</i>` : ''}${st.pvc ? `<i class="c-r">✎ ${st.pvc} PV à corriger</i>` : ''}
                ${st.open ? `<i class="c-o">${st.open} réserve(s)</i>` : ''}
                ${st.av ? `<i class="${st.av.late ? 'c-r' : 'c-b'}">🏗️ ${st.av.pct}%${st.av.late ? ` · ${st.av.late} en retard` : ''}</i>` : ''}
                ${!st.today && !st.pv && !st.open && !st.pva && !st.pvc && !(fRap && st.rap.length) && !(st.av && st.av.late) && !(st.lots && (st.lots.red || st.lots.rec)) ? '<i class="c-g">À jour ✓</i>' : ''}
              </span></span>
            <span class="h2-chev" data-det="${p.id}" style="transform:rotate(${open ? 180 : 0}deg)">${icon('chevdown')}</span></button></div>
            ${open ? `<div class="h2-detw"><button class="h2-bbrief" data-brief="${p.id}">☀️ Briefing du chantier</button>${detHTML(p, st)}</div>` : ''}</div>`; };
          const empty = `<div class="h2-empty"><div class="ic">${icon('hard')}</div><b>Aucun chantier pour le moment</b><span>Créez votre premier projet avec le bouton <b>+</b>, ou récupérez vos données avec Google Drive.</span>
            <button class="btn ghost" data-a="restore2" style="flex:none">${icon('undo')} Restaurer une sauvegarde</button></div>`;
          const tabs = Team.ready() && !Team.isCollab(); if (App.homeTab !== 'tools') App.homeTab = 'home'; const T = tabs ? App.homeTab : '';
          const sec = (k, html) => tabs ? `<section class="h2-pane ${T === k ? 'on' : ''}" data-tab="${k}">${html}</section>` : html;
          const all = `<div class="h2-sec"><span>Mes chantiers</span><small>${projects.length}</small></div>${projects.length ? projects.map(card).join('') : empty}`;
          if (!tabs) return `${ST.directionHTML()}${ST.serviceHTML()}${ST.dashHTML()}${ST.isPerso() || (Team.ready() && Team.isCollab()) ? '' : espaceHome()}${fp ? focusHTML() : all}`;
          const recent = projects.slice(0, 2);
          void recent;
          // v1.0.43 : l'accueil = mes projets (chaque projet porte ses chiffres : PV, réserves, rappels…) ; tableau de bord dans « Plus »
          return sec('home', `${typeof DesignBento !== 'undefined' ? DesignBento.homeHTML(btRows, btF) : ''}<div class="h2-sec"><span>Mes projets</span><small>${projects.length}</small></div>${projects.length ? projects.map(card).join('') : empty}`)
            + sec('tools', ST.toolsHTML());   // v1.0.38 : plus d'onglet « Outils » dans la barre du bas (chaque projet s'ouvre sur ses outils) ; panneau gardé pour les tests
        })()}
      </div>
    </div>
    ${fp || Team.lvl('projet') < 3 ? '' : `<button class="fab" data-a="new">${icon('plus')}</button>`}`;
  const cb = $('[data-a=career]'); if (cb) cb.onclick = openCareer;
  const fpb = $('[data-a=freeph]'); fpb.onclick = () => openStorage();
  photoReminder().then(r => { if (!r || App.project || !fpb.isConnected) return; fpb.classList.remove('off'); fpb.title = `${r.n} photos déjà dans Drive · libérer ${r.mb.toFixed(0)} Mo`; fpb.insertAdjacentHTML('beforeend', `<i class="h2-badge y">${r.n > 99 ? '99+' : r.n}</i>`); }).catch(() => {});
  const cmp = $('[data-a=company]'); if (cmp) cmp.onclick = () => Team.openCompany();
  espaceBind($('#app'));
  ST.dashBind($('#app'));
  if (keepScroll) { const hb = $('.h2-body'); if (hb) hb.scrollTop = keepScroll; }
  // v1.0.35 : l'en-tête se resserre quand on fait défiler (le nom et le menu des espaces restent visibles)
  // v1.0.36 : sans effet « vibration » — on réduit au-delà de 64 px, on ré-agrandit seulement près du haut (< 6 px),
  // et jamais si la page est trop courte (sinon la réduction elle-même fait remonter la page et l'en-tête oscille)
  { const hb = $('.h2-body'), he = $('.h2-hero'); if (hb && he) { let mini = false, lock = 0;
      const f = () => { if (Date.now() < lock) return; const y = hb.scrollTop, room = hb.scrollHeight - hb.clientHeight;
        const want = mini ? y > 6 : (y > 64 && room > 200); if (want !== mini) { mini = want; he.classList.toggle('mini', mini); lock = Date.now() + 260; } };
      hb.addEventListener('scroll', f, { passive: true }); f(); } }
  const meb = $('.h2-hero [data-a=dossier]'); if (meb) meb.onclick = (e) => { e.stopPropagation(); openDossier(); };
  // toucher un chantier : son briefing, puis « Entrer » → la page du chantier
  const focusOn = async (id) => { App.homeFocus = id; await renderHome(); $('#app .h2-body') && ($('#app .h2-body').scrollTop = 0);
    if (typeof briefingShow === 'function') { const act = await briefingShow({ pid: id }).catch(e => { console.warn(e); return null; }); if (act) act(); } };
  // un toucher sur le chantier = on entre (page Plans) ; la flèche ⌄ déplie les chiffres et le briefing
  $$('.h2-card[data-id]').forEach(r => r.onclick = async (e) => { const pv = e.target.closest('[data-pvgo]'); if (pv) { await openProject(await DB.get('projects', pv.dataset.pvgo)); return goMissingPv(); }
    const dt = e.target.closest('[data-det]'); if (dt) { e.stopPropagation(); App.homeOpen[dt.dataset.det] = !App.homeOpen[dt.dataset.det]; return renderHome(); }
    openProject(await DB.get('projects', r.dataset.id), Team.ready() ? 'ptools' : null); });
  const unf = $('[data-a=unfocus]'); if (unf) { unf.onclick = () => { App.homeFocus = false; renderHome().then(() => { App.homeFocus = null; }); }; pushBack(() => unf.onclick()); }
  $$('[data-a=hblocks]').forEach(b => b.onclick = (e) => { e.stopPropagation(); homeBlocksEdit(); });
  $$('[data-brief]').forEach(bb => bb.onclick = async () => { const act = await briefingShow({ pid: bb.dataset.brief }); if (act) act(); });
  $$('[data-open]').forEach(b => b.onclick = async () => openProject(await DB.get('projects', b.dataset.open), Team.ready() ? 'ptools' : null));
  $$('[data-go]').forEach(b => b.onclick = async () => {
    const [pid, where] = b.dataset.go.split('|'); const p = await DB.get('projects', pid);
    await openProject(p);
    if (where === 'pv') return goMissingPv();
    App.section = where; App.search = ''; if (where === 'tasks') App.taskFilter = 'open'; renderSection();
  });
  if (typeof DesignBento !== 'undefined') DesignBento.bindHome($('#app'), btRows);
  $$('[data-raptog]').forEach(b => b.onclick = () => { App.homeRap = App.homeRap || {}; App.homeRap[b.dataset.raptog] = !App.homeRap[b.dataset.raptog]; renderHome(); });
  $$('[data-rapedit]').forEach(b => b.onclick = () => { const [pid, id] = b.dataset.rapedit.split('|'); addRappel(pid, id); });
  const q = $('[data-a=quit]'); { let t = null, lp = false;   // toucher = au revoir et fermer ; appui long = verrouiller / code PIN
    q.addEventListener('pointerdown', () => { lp = false; t = setTimeout(() => { lp = true; powerMenu(); }, 550); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => q.addEventListener(ev, () => clearTimeout(t)));
    q.onclick = async () => { if (!lp && await confirmBox('Fermer SiteTeam ?', 'Fermer')) Splash.bye(); }; }   // v1.0.100 : confirmation avant de fermer
  const sn = $('[data-a=syncnow]'); if (sn) sn.onclick = () => { sn.classList.add('spinning'); Sync.run({ force: true }).finally(() => sn.classList.remove('spinning')); };
  $$('[data-addrap]').forEach(b => b.onclick = () => addRappel(b.dataset.addrap));
  $$('[data-rapok]').forEach(b => b.onclick = async () => { const [pid, id] = b.dataset.rapok.split('|'); const p = await DB.get('projects', pid); const x = (p.rappels || []).find(r => r.id === id); if (x) { x.done = true; cancelNotif(x); await DB.put('projects', p); toast('Rappel terminé ✓'); renderHome(); } });
  $$('[data-rapdel]').forEach(b => b.onclick = async () => { const [pid, id] = b.dataset.rapdel.split('|'); const p = await DB.get('projects', pid); const x = (p.rappels || []).find(r => r.id === id); p.rappels = (p.rappels || []).filter(r => r.id !== id); if (x) cancelNotif(x); await DB.put('projects', p); renderHome(); });
  ($('[data-a=sync]')||{}).onclick = () => Sync.openSyncSettings();
  const askName = async () => { const r = await formSheet('Votre prénom', [{ name: 'n', label: 'Comment vous appeler ?', value: uname, placeholder: 'Ex : Abdessamad' }], { okLabel: 'Enregistrer' }); if (r) { try { localStorage.setItem('userName', (r.n || '').trim()); localStorage.setItem('askedName', '1'); } catch (e) {} renderHome(); } };
  ($('[data-a=uname]')||{}).onclick = askName;
  // 1.0.375 : barre des services compacte — le service actif seul ; un toucher ouvre le menu des autres ; choisir un service l'active (appliqué à l'ouverture d'un projet)
  const bindSvcBar = () => {
    const bar = $('.h2-svcbar'); if (!bar) return;
    const cur = $('[data-hcur]', bar), menu = $('.h2-svc-menu', bar);
    const closeMenu = () => { if (menu) menu.hidden = true; if (cur) cur.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', outside, true); };
    function outside(e) { if (!bar.contains(e.target)) closeMenu(); }
    if (cur && menu) cur.onclick = () => { const show = menu.hidden; menu.hidden = !show; cur.setAttribute('aria-expanded', String(show)); if (show) document.addEventListener('pointerdown', outside, true); else closeMenu(); };
    $$('[data-hsvc]', bar).forEach(b => b.onclick = () => {
      const label = (b.querySelector('span') || {}).textContent || '';
      if (b.dataset.locked) { closeMenu(); toast('« ' + label + ' » : service non souscrit'); return; }   // 1.0.376 : service fermé (pack)
      closeMenu(); ST.setHomeService(b.dataset.hsvc);
      bar.outerHTML = ST.homeSvcBarHTML(); bindSvcBar();
      toast('Service : ' + label);
    });
  };
  bindSvcBar();  const rb = $('[data-a=role]'); if (rb) rb.onclick = async () => { const v = await menu('Mon profil (couleur et titre)', ROLES.map(x => ({ label: `${x.e} ${x.n}`, value: x.k, swatch: ROLE_COLORS[x.k], checked: x.k === myRole() }))); if (v) { try { localStorage.setItem('myRole', v); } catch (e) {} renderHome(); } };
  try { if (!uname && !localStorage.getItem('askedName')) { localStorage.setItem('askedName', '1'); setTimeout(askName, 600); } } catch (e) {}
  { const no = $('[data-a=newsoff]'); if (no) no.onclick = () => { const N = (Team.appCfg().news || {})[Team.pack()] || {}; try { localStorage.setItem('st.newsOff', String(N.id)); } catch (e) {} renderHome(); }; }
  { const mo = $('[data-a=msgoff]'); if (mo) mo.onclick = () => { const M = Team.appCfg().message || {}; try { localStorage.setItem('st.msgOff', String(M.id || M.text)); } catch (e) {} mo.closest('.st-msg').remove(); }; }
  ($('[data-a=homemore]')||{}).onclick = async () => {
        // menu ⋮ : 6 groupes courts, sans doublon (déconnexion et prénom sont dans « Mon compte », la langue dans Réglages, la version ouvre la mise à jour)
        // v1.0.44 : profil en tête des Réglages ; l'espace se change par le menu « Sgtm ⌄ », l'organisation est dans l'onglet Équipe (pas de doublon)
        const v = await groupMenu('Réglages', [
      { title: Team.ready() && (Team.isAdmin() || Team.isSuper()) && !Team.isPerso() ? 'Administration' : '', color: '#3b82f6', items: Team.ready() ? [
        ...(Team.isAdmin() && !Team.isPerso() ? [ST.preview() ? { label: 'Quitter l\'aperçu', sub: 'revenir à mon interface', icon: 'eye', value: 'preview-off' } : { label: 'Tester une interface', sub: 'aperçu par poste et pack', icon: 'eye', value: 'preview' }] : []),
        ...(Team.isSuper() ? [{ label: 'Panneau d\'administration', sub: 'comptes · packs · codes · annonces', icon: 'settings', value: 'admin' }] : [])] : [
        { label: 'Mon prénom', sub: uname || 'pour les messages d\'accueil', icon: 'edit', value: 'name' }] },
      // v1.0.47 : Outils PDF / Studio photo / Tableau de dessin → Outils du projet ; Briefing → Équipe › Pilotage
      { title: 'Données', color: '#0ea5e9', items: [
        { label: 'Stockage & sauvegarde', sub: 'libérer · Google Drive · .zip', icon: 'cloud', value: 'stock' },
        { label: '☁ Sauvegarde complète dans Drive', sub: 'tous les projets, un seul fichier mis à jour', icon: 'drive', value: 'cloudsave' },
        ...(typeof BgUp !== 'undefined' && BgUp.available() ? [{ label: 'Envoi en arrière-plan', sub: 'photos vers Drive, même application fermée · Wi-Fi · batterie', icon: 'upload', value: 'bgup' }] : []),
        { label: 'Restaurer une sauvegarde', sub: 'fichier .zip ou .chantier', icon: 'undo', value: 'restore' },
        { label: 'Corbeille', sub: 'supprimés depuis 30 jours', icon: 'trash', value: 'trash' }] },
      { title: 'Réglages', color: '#a855f7', items: [
        { label: 'Apparence', sub: 'thèmes · sons et effets', icon: 'brush', value: 'look' },
        { label: 'Langue', sub: 'Français · العربية · English', icon: 'globe', value: 'lang' },
        { label: 'Code PIN et empreinte', icon: 'settings', value: 'pin' },
        { label: 'Fonctions affichées', sub: 'masquer ce qui ne sert pas', icon: 'grid', value: 'feat' },
        ...(Team.ready() && Team.isSuper() && typeof PackPick !== 'undefined' ? [{ label: 'Choisir le pack (écran)', sub: 'entrer comme Basic, Pro, Business ou Enterprise', icon: 'layers', value: 'packscr' }] : []),
        // v1.0.? : point d'entrée retrouvé pour « Pack de travail » (ST.quickPack) — la bannière d'accueil qui l'ouvrait a été
        // retirée (demande du propriétaire, voir FEATURES_INVENTORY), mais la fonction elle-même n'avait plus aucun moyen de
        // s'ouvrir depuis l'interface. Contrairement à « Choisir le pack (écran) » (compte réel, Super Admin voit TOUT, y
        // compris les fonctions des autres packs — pour construire leur contenu), ceci applique les VRAIES restrictions par
        // pack (flag()) : c'est ce qu'un client de ce pack verrait réellement.
        ...(Team.ready() && Team.isSuper() && typeof ST !== 'undefined' && ST.quickPack ? [{ label: 'Pack de travail (aperçu réel)', sub: 'voir ce pack avec ses vraies limites, comme un client', icon: 'eye', value: 'quickpack' }] : []),
        ...(Team.ready() && typeof MesEspaces !== 'undefined' ? [{ label: `Écran « Mes espaces » : ${MesEspaces.enabled() ? 'activé' : 'désactivé'}`, sub: 'toucher pour revenir à l\'ancien sélecteur ou le réactiver', icon: 'layers', value: 'espui' }] : []),
        { label: 'Alertes & automatisations', sub: 'workflows · canaux · simulation', icon: 'alert', value: 'autoalerts' }] },
      { title: 'Application', color: '#64748b', items: [
        ...(() => { try { const T = JSON.parse(localStorage.getItem('boot.t') || 'null'); return T ? [{ label: `⏱ Dernier démarrage : ${(T.total / 1000).toFixed(1)} s`, sub: `fichiers ${(T.scripts / 1000).toFixed(1)} s · connexion ${(T.team / 1000).toFixed(1)} s · accueil ${(T.home / 1000).toFixed(1)} s`, icon: 'calendar', value: 'boott' }] : []; } catch (e) { return []; } })(),
        { label: `Version ${APP_VERSION.startsWith('__') ? 'dev' : APP_VERSION}`, sub: 'mise à jour', icon: 'upload', value: 'ver' },
        { label: 'Signaler un problème', sub: 'décrire ce qui ne va pas → équipe SiteTeam', icon: 'alert', value: 'report' },
        { label: 'Stockage du téléphone', sub: 'place utilisée par SiteTeam', icon: 'disc', value: 'quota' },
        { label: 'Rapport de diagnostic', sub: 'démarrages, fermetures, erreurs → WhatsApp', icon: 'share', value: 'diag' }] },
    ], { head: Team.ready() ? ST.profileCardHTML() : '' });
    if (v === 'brief') { const act = await briefingShow(); if (act) act(); }
    if (v === 'trash') { const ps = (await DB.all('projects')).filter(p => (p.trash || []).length); if (!ps.length) toast('La corbeille est vide'); else { const id = ps.length === 1 ? ps[0].id : await menu('Corbeille de quel chantier ?', ps.map(p => ({ label: `${p.name} · ${p.trash.length}`, icon: 'trash', value: p.id }))); if (id) openTrash(id); } }
    if (v === 'packs') openPacks();
    if (v === 'restore') restoreBackup();
    if (v === 'stock') openStorage();
    if (v === 'cloudsave') cloudSaveAll(false);
    if (v === 'bgup') BgUp.openSettings();
    if (v === 'team') openMyTeam();
    if (v === 'pin') setPinDialog();
    if (v === 'feat') chooseMyFeatures();
    if (v === 'autoalerts' && typeof AutoAlerts !== 'undefined') AutoAlerts.open();
    if (v === 'upd') checkUpdate(true);
    if (v === 'ver') showVersion();
    if (v === 'diag') safeModeInfo();
    if (v === 'report') reportProblem();
    if (v === 'quota') storageInfo(true);
    if (v === 'admin') location.href = 'admin.html' + (/[?&]emu=1/.test(location.search) ? '?emu=1' : '');
    if (v === 'look') { const w = await menu('Apparence', [{ label: 'Thèmes', icon: 'brush', value: 'theme' }, { label: 'Sons et effets', icon: 'disc', value: 'fx' }, ...(typeof QuantumNav !== 'undefined' ? [{ label: 'Affichage du graphique', icon: 'layers', value: 'qgview' }] : [])]); if (w === 'theme') chooseTheme(() => {}); if (w === 'fx') fxSettings();
      if (w === 'qgview') {   // 1.0.375 : Radial (par défaut) ou Liste — appliqué tout de suite et mémorisé sur l'appareil
        const cur = QuantumNav.getView(), pick = await menu('Affichage du graphique', [{ label: 'Radial' + (cur === 'radial' ? ' ✓' : ''), icon: 'layers', value: 'radial' }, { label: 'Liste' + (cur === 'list' ? ' ✓' : ''), icon: 'tasks', value: 'list' }]);
        if (pick && QuantumNav.setView(pick)) toast('Affichage : ' + (pick === 'radial' ? 'Radial' : 'Liste'));
      } }
    if (v === 'pdf') openPdfTools();
    if (v === 'photo') photoStudioTool();
    if (v === 'name') askName();
    if (v === 'board') openBoardTool();
    if (v === 'company') Team.openCompany();
    if (v === 'profile') Team.openCompany('me');
    if (v === 'ws') Team.openSwitcher();
    if (v === 'packscr') PackPick.open();
    if (v === 'quickpack') ST.quickPack();
    if (v === 'espui') { const on = !(typeof MesEspaces !== 'undefined' && MesEspaces.enabled()); MesEspaces.setEnabled(on); toast(on ? 'Écran « Mes espaces » activé' : 'Ancien sélecteur d\'espace rétabli'); }
    if (v === 'preview') ST.startPreview();
    if (v === 'preview-off') ST.stopPreview();
    if (v === 'invite') Team.inviteFlow();
    if (v === 'logout') Team.logout();
    if (v === 'lang') chooseLang();
    if (v === 'theme') chooseTheme(() => {});
    if (v === 'splash') Splash.settings();
    if (v === 'fx') fxSettings();
  };
  const r2 = $('[data-a=restore2]'); if (r2) r2.onclick = restoreBackup;
  const nb = $('[data-a=new]'); if (nb) nb.onclick = () => newProjectDialog();
}


// 1.0.382 (P0) : sortie VOLONTAIRE du projet = on oublie le projet actif ; une redirection technique (accès temporairement inconnu) ne l'oublie pas
function leaveProject() { try { Access.clearActive(localStorage, Team.ctxKey()); } catch (e) {} }
// reprise après arrière-plan / redémarrage / mise à jour OTA : rouvre automatiquement le projet actif s'il est présent ET autorisé
async function restoreActiveProject() {
  try {
    if (App.project || document.querySelector('.sheet-bg, .fullpage, .viewer, .lock')) return false;
    const k = Team.ctxKey(), ref = Access.getActive(localStorage, k); if (!ref) return false;
    const p = await DB.get('projects', ref.pid), d = Access.canRestore(ref, p, !!p && Team.canProject(p.id), Date.now());
    if (!d.ok) { Access.log('restauration-refusee:' + d.why); if (d.why !== 'absent' || !p) { /* référence orpheline : on la garde si le projet n'est pas encore synchronisé */ } if (d.why === 'supprimé' || d.why === 'périmé') leaveProject(); return false; }
    Access.log('projet-actif-restaure'); await openProject(p, ref.section || undefined); return true;
  } catch (e) { console.warn('restauration projet actif', e); return false; }
}

async function openProject(p, sec) {
  if (!p?.id || !Team.canProject(p.id)) return renderHome();
  homeRender++;
  try { App._dueS = App._dueS || new Set(); if (p && !App._dueS.has(p.id) && typeof dueSchedule === 'function') { App._dueS.add(p.id); setTimeout(() => dueSchedule(p).catch(() => {}), 4000); } } catch (e) {}   // v1.0.67 : notifications des échéances reprogrammées à l'ouverture du projet
  App.project = p; App.section = sec || 'plans';   // on arrive directement sur les plans (dossiers) App.search = ''; App.companyFilter = 'all'; App.taskFilter = 'all';
  const section = App.section;
  try { Access.setActive(localStorage, Team.ctxKey(), p.id, section); } catch (e) {}   // 1.0.382 : référence stable (environnement, uid, organisation)
  p.updatedAt = Date.now(); await DB.put('projects', p);
  if (App.project !== p || App.section !== section) return;
  renderSection();
  const late = (await DB.byProject('tasks', p.id)).filter(isLate).length;
  if (late) setTimeout(() => { if (App.project === p) toast(`⚠ ${late} réserve(s) en retard`); }, 400);
  if (featOn('reception')) setTimeout(() => { if (App.project === p) pvReminder(p); }, 700);
}

// ---------- Structure d'un projet ----------
const SECTIONS = {
  dashboard: { label: 'Tableau de bord', icon: 'layers', render: (r) => renderDashboard(r) },
  avancement: { label: 'Avancement (lots · locaux)', icon: 'grid', render: (r) => renderAvancement(r), title: 'Avancement', subtitle: 'Lots · niveaux · locaux · engagements' },
  plans: { label: 'Plans', icon: 'plans', render: renderPlans, title: 'Plans', subtitle: 'Toutes les tâches sur les plans' },
  clauses: { label: 'Clauses techniques', icon: 'book', render: (r) => renderClauses(r) },
  tasks: { label: 'Réserves / Tâches', icon: 'tasks', render: renderTasks },
  reception: { label: 'Suivi technique', icon: 'layers', render: (r) => renderReceptions(r, 'Ferraillage'), title: 'Suivi technique', subtitle: 'Réception · bétonnage · suivis' },
  beton: { label: 'Programme de bétonnage', hidden: true, icon: 'calendar', render: (r) => renderReceptions(r, 'Bétonnage'), title: 'Suivi technique', subtitle: 'Réception · bétonnage · suivis' },
  photos: { label: 'Photos', icon: 'camera', render: (r) => (typeof renderPhotosV2 === 'function' ? renderPhotosV2 : renderPhotos)(r) },   // v1.0.47 : photos classées (av47.js)
  forms: { label: 'PV & contrôles', icon: 'form', render: renderForms },
  reports: { label: 'Rapports journaliers', icon: 'report', render: renderReports },
  constat: { label: 'Constats / NC', icon: 'report', render: (r) => renderConstats(r) },
  models3d: { label: 'Modèles 3D', icon: 'cube', render: (r) => renderModels3D(r) },
  maquette: { label: 'Maquette 3D', icon: 'cube', render: (r) => renderMaquettes(r) },
  calc: { label: 'Calculs & Topo', icon: 'ruler', render: (r) => renderCalcs(r) },
  gestion: { label: 'Gestion (stock · rendement · situations · labo)', icon: 'grid', render: (r) => renderGestion(r), title: 'Gestion du chantier', subtitle: 'Stock · rendement · attachements · labo' },
  finance: { label: 'Financier (marché · dépenses · factures · marge)', icon: 'grid', render: (r) => renderFinance(r), title: 'Financier', subtitle: 'Marché · dépenses · factures · marge' },
  tce: { label: 'TCE (tous corps d\'état)', icon: 'layers', render: (r) => renderTce(r), title: 'TCE', subtitle: 'Lots · entreprises · avancement' },
  planning: { label: 'Planning (Gantt)', icon: 'gantt', render: (r) => renderPlanning(r), title: 'Planning', subtitle: 'Prévu · réel · retards' },
  reunions: { label: 'Réunions de chantier', icon: 'meet', render: (r) => renderReunions(r), title: 'Réunions', subtitle: 'Comptes rendus · actions' },
  pointage: { label: 'Pointage main d\'œuvre', icon: 'clock', render: (r) => renderPointage(r), title: 'Pointage', subtitle: 'Présences · coût' },
  rfi: { label: 'RFI · demandes au BET', icon: 'ask', render: (r) => renderRfi(r), title: 'RFI', subtitle: 'Demandes d\'information' },
  visa: { label: 'Visas & bordereaux', icon: 'stamp', render: (r) => renderVisa(r), title: 'Visas', subtitle: 'Documents · bordereaux d\'envoi' },
  tb_alertes: { label: 'Alertes', hidden: true, icon: 'alert', render: async (r) => openAlertsTable(await pointAlertItems(), { total: true, embed: r }), title: 'Alertes', subtitle: 'Retards et échéances proches' },
  tb_points: { label: 'Points d\'intérêt', hidden: true, icon: 'pin', render: async (r) => openAlertsTable(await allPointItems(), { all: true, embed: r }), title: 'Points d\'intérêt', subtitle: 'État · avancement · retard' },
  tb_photos: { label: 'Photos (tableau)', hidden: true, icon: 'camera', render: (r) => openPhotoTable({ embed: r }), title: 'Photos', subtitle: 'Par niveau et par lot' },
  tb_anom: { label: 'Anomalies', hidden: true, icon: 'alert', render: (r) => openAnomalies(App.project, { embed: r }), title: 'Anomalies', subtitle: 'Réserves et anomalies' },
  tb_due: { label: 'Échéances', hidden: true, icon: 'calendar', render: (r) => openDueTable(App.project, { embed: r }), title: 'Échéances', subtitle: 'Tableau des échéances' },
  ptools: { label: 'Outils du projet', icon: 'grid', hidden: true, render: (r) => ST.renderProjectTools(r), title: 'Outils du projet' },
  lotsuivi: { label: 'Lots & équipes', icon: 'layers', render: (r) => renderLotSuivi(r), title: 'Lots & équipes', subtitle: 'Avancement · sous-traitants · rendement' },
  labo: { label: 'Laboratoire', icon: 'flask', render: (r) => renderLabo(r), title: 'Laboratoire', subtitle: 'Béton · slump · essais' },
  hse: { label: 'HSE · sécurité', icon: 'shield', render: (r) => renderHse(r), title: 'HSE', subtitle: 'Causeries · EPI · accidents · permis' },
  avenants: { label: 'Avenants & OS', icon: 'sign', render: (r) => renderAvenants(r), title: 'Avenants & OS', subtitle: 'Montants · délais' },
  st: { label: 'Sous-traitants', icon: 'hands', render: (r) => renderSt(r), title: 'Sous-traitants', subtitle: 'Contrats · situations · paiements' },
  tabproj: { get hidden() { try { return !Team.flag('tabproj'); } catch (e) { return true; } }, label: 'Table de projet', icon: 'layers', render: (r) => TabProj.render(r), title: 'Table de projet', subtitle: 'Réserves · RFI · visas, par intervenant' },
  suiviq: { label: 'Suivi quantitatif (BPU/DQE)', icon: 'layers', render: (r) => renderSuiviQ(r), title: 'Suivi quantitatif', subtitle: 'Articles BPU/DQE · quantités par zone · prévu vs réalisé' },
  // v1.0.? : module autonome « Matériaux » (volet Ferraillage), demandé par le propriétaire — hors de l'écran Plans, réservé Pro et plus (flag)
  materiaux: { get hidden() { try { return !Team.flag('materiaux'); } catch (e) { return true; } }, label: 'Matériaux (Ferraillage)', icon: 'box', render: (r) => renderMateriaux(r), title: 'Matériaux', subtitle: 'Ferraillage · tonnage théorique/réel · écarts · stock' },
  equipes: { label: 'Équipes & rendements', icon: 'org', render: (r) => OrgCrews.render(r), title: 'Équipes', subtitle: 'Dashboard · effectifs · rendements · casques par grade' },
  visio: { label: 'Réunion en ligne', icon: 'meet', render: (r) => Visio.render(r), title: 'Réunion en ligne', subtitle: 'Visio par service ou intervenant' },
  localisation: { label: 'Localisation', icon: 'pin', render: (r) => Localisation.render(r), title: 'Localisation', subtitle: 'Locaux · pin Localiser sur le plan' },
  monespace: { get hidden() { try { return !Team.flag('monespace'); } catch (e) { return true; } }, label: 'Mon espace', icon: 'user', render: (r) => MonEspace.render(r), title: 'Mon espace', subtitle: 'Mon rôle, mes missions, mes responsabilités' },
  org: { label: 'Organigramme', icon: 'org', render: (r) => renderOrg(r), title: 'Organigramme', subtitle: 'Hiérarchie du chantier' },
  team: { label: 'Équipe', icon: 'team', render: renderTeam },
  orgs: { label: 'Organisations du projet', icon: 'team', render: (r) => Team.openPartners(App.project, r), title: 'Organisations', subtitle: 'MOA · BET · architecte · groupement' },
  histo: { label: 'Historique', icon: 'history', render: (r) => Team.renderHistory(r), title: 'Historique', subtitle: 'qui a fait quoi, et quand' },
  hseplans: { label: 'Plans HSE', icon: 'plans', render: (r) => HsePlans.render(r), title: 'Plans', subtitle: 'Tous les niveaux · un plan par niveau' },
  fichiers: { label: 'Fichiers', icon: 'file', render: (r) => Fichiers.render(r), title: 'Fichiers', subtitle: 'Plans et documents · taille · par niveau / type' },
  docq: { label: 'Documentation & archives', icon: 'file', render: (r) => ST.renderDocs(r), title: 'Documentation', subtitle: 'PAQ · procédures · PV · essais · archives' },
  quality360: { label: 'Quality 360°', title: 'Quality 360°', icon: 'layers', hidden: true, available: () => Quality360Route.available(), render: r => Quality360Route.render(r) },
  settings: { label: 'Paramètres', icon: 'settings', render: renderSettings },
};

async function renderSection() {
  Quality360Route.unmount();
  if (!App.project || !Team.canProject(App.project.id)) return renderHome();
  BackStack.length = 0;
  if (App.recTab && App.section !== 'reception' && App.section !== 'beton') App.recTab = null;   // onglet « suivi personnalisé » : seulement dans Réception / Bétonnage
  if (App.section === 'reception' && !Team.canSection('reception') && Team.canSection('beton') && sectionOn('beton')) App.section = 'beton';   // v1.0.34 : bibliothèque du service
  if (SECTIONS[App.section]?.available?.() === false) App.section = 'ptools';
  if (!SECTIONS[App.section] || !sectionOn(App.section) || !Team.canSection(App.section)) App.section = Object.keys(SECTIONS).find(k => !SECTIONS[k].hidden && sectionOn(k) && Team.canSection(k)) || 'plans';
  try { Access.setActive(localStorage, Team.ctxKey(), App.project.id, App.section); } catch (e) {}   // V7 One Release (P0) : la rubrique courante est mémorisée → reprise au même endroit après arrêt / OTA
  pushBack(() => { if (App.fromBrief && typeof briefReopen === 'function') return briefReopen(); const home = Team.ready() ? 'ptools' : 'plans'; if (App.section !== home) { App.section = home; App.search = ''; renderSection(); } else { leaveProject(); renderHome(); } });
  // retour intelligent : chaque page du chantier retrouve sa position quand on y revient
  App.secScroll = App.secScroll || {};
  const c0 = $('#content'); if (c0 && App.lastSecKey) App.secScroll[App.lastSecKey] = [c0.scrollTop, (document.scrollingElement || {}).scrollTop || 0];
  const secKey = App.project.id + '|' + App.section; App.lastSecKey = secKey;
  const s = SECTIONS[App.section];
  const svcContext = Team.ready() && ['business','enterprise'].includes(ST.plan().k) ? `<span data-service-context>${esc([ST.plan().l, ST.projectServiceLabel()].filter(Boolean).join(' · '))}</span> › ` : '';
  $('#app').classList.remove('with-bnav', 'with-pnav', 'q-premium-shell', 'q-service-brand', 'q-pearl');
  $('#app').innerHTML = `
    <div class="topbar dark">
      <button class="iconbtn" data-a="drawer" aria-label="Menu du projet">${globalThis.DockIcons3D?.badge('menu') || icon('menu')}</button>
      ${s.title ? `<div class="tb-title"><b>${esc(s.title)}</b><span class="tb-crumb">${Team.ready() && (Team.company() || {}).name ? `<a data-a="crumb">${esc(Team.company().name)}</a> › ` : ''}${svcContext}${esc(App.project.name)}</span></div><div class="tb-actions" id="tbActions"></div>`
        : (Team.ready() && (Team.company() || {}).name ? `<div class="tb-title"><b>${esc(App.project.name)}</b><span class="tb-crumb"><a data-a="crumb">${esc(Team.company().name)}</a> › ${svcContext}${esc(s.label || '')}</span></div><button class="iconbtn" data-a="home">${icon('home')}</button>` : `<h1>${esc(App.project.name)}</h1><button class="iconbtn" data-a="home">${icon('home')}</button>`)}
    </div>
    <div class="content" id="content"></div>`;
  ($('[data-a=drawer]')||{}).onclick = openDrawer;
  const hb = $('[data-a=home]'); if (hb) hb.onclick = renderHome;
  const cr = $('[data-a=crumb]'); if (cr) cr.onclick = (e) => { e.stopPropagation(); leaveProject(); renderHome(); };
  // Application Shell : même en-tête et même barre générale sur toutes les pages du Service Qualité
  const inQualityShell = App.section !== 'ptools' && Quality360Route.decorate($('#app'));
  if (inQualityShell && $('#tbActions')) renderProjectHeader();
  if (inQualityShell || Quality360Adapters.destinations.includes(App.section)) {
    const shortcuts = document.createElement('nav');
    shortcuts.className = 'q-premium-shell q-crystal-fixed-tools';
    shortcuts.setAttribute('aria-label', 'Outils du projet');
    if (ST.renderProjectTools(shortcuts, { shortcutsOnly: true })) $('#content')?.before(shortcuts);
  }
  if (typeof DesignBento !== 'undefined') DesignBento.mountNav($('#app'));   // 1.0.411 : barre du bas du projet
  const content = $('#content'), project = App.project, section = App.section;
  const current = () => content.isConnected && App.project === project && App.section === section;
  await s.render(content);
  if (!current()) return;
  if (section === 'ptools' && !$('#tbActions')?.hasChildNodes()) renderProjectHeader();
  await renderPointAlerts(content);
  if (!current()) return;
  const sv = App.secScroll[secKey]; if (sv && !App.scrollFolder) requestAnimationFrame(() => { if (current()) { content.scrollTop = sv[0]; if (document.scrollingElement) document.scrollingElement.scrollTop = sv[1]; } });
  Team.decorateSection(section);
}

function renderProjectHeader() {
  const actions = $('#tbActions');
  if (!actions) return;
  if ($('#app').classList.contains('q-premium-shell')) {
    actions.innerHTML = `<button class="iconbtn q-alerts" data-a="alerts" aria-label="Alertes du projet">${globalThis.DockIcons3D?.badge('bell') || icon('alert')}<b hidden></b></button>
      <button class="iconbtn" data-a="profile" aria-label="Mon compte">${globalThis.DockIcons3D?.badge('profile') || icon('user')}</button>`;
    ($('[data-a=alerts]', actions) || {}).onclick = () => openDataFolder();
    ($('[data-a=profile]', actions) || {}).onclick = () => Team.openCompany('me');
  } else {
    actions.innerHTML = `<button class="tb-home" data-a="tbhome" title="Accueil : mes projets">${icon('home')}</button>
      <button class="iconbtn" data-a="tbset" title="Paramètres">${icon('settings')}</button>`;
    ($('[data-a=tbhome]', actions) || {}).onclick = renderHome;
    ($('[data-a=tbset]', actions) || {}).onclick = () => { App.section = 'settings'; renderSection(); };
  }
}

// alertes des points d'intérêt : restent affichées jusqu'à « Démarré » (rouge/vert) ou « Terminé » (demande de fin)
async function pointAlertItems(planId) {
  const L = (await DB.byProject('links', App.project.id)).filter(l => l.kind === 'local' && l.planId && l.x != null && (!planId || l.planId === planId));
  const ord = { red: 0, co: 1, client: 2, purple: 3, green: 4 };
  return L.map(l => ({ l, al: pointAlert(l) })).filter(x => x.al).sort((a, b) => ord[a.al] - ord[b.al]);
}
// page d'accueil du chantier : seulement un petit carré avec le total des alertes ; il ouvre le dossier Data
async function renderPointAlerts(c) {
  try {
    if (!c || !App.project || App.section !== 'ptools') return;
    const pid = App.project.id, items = await pointAlertItems();
    if (!c.isConnected || App.section !== 'ptools' || App.project?.id !== pid) return;
    const dockKeep = c.querySelector('.pt-bar > .sgd');
    c.querySelector('.pt-bar')?.remove();
    c.querySelectorAll('.qg-bell').forEach(b => b.remove());   // 1.0.365 : la 🔔 recréée ci-dessous sera de nouveau rangée dans le cadre
    const indicator = $('#tbActions .q-alerts b');
    if (indicator) {
      indicator.textContent = items.length;
      indicator.hidden = items.length === 0;
      pearlBell(c, items.length);
      return;
    }
    const bar = document.createElement('div'); bar.className = 'pt-bar';
    bar.innerHTML = `<button class="pt-sq" data-x="data" title="Data : alertes, points, photos">🔔 <b>${items.length}</b></button>`;
    c.prepend(bar);
    { const dk = [...c.querySelectorAll('.sgd')].find(d => !d.closest('.qg')) || dockKeep; if (dk) bar.append(dk); }
    bar.querySelector('[data-x=data]').onclick = () => openDataFolder();
    if (typeof CompactGlassServiceDock !== 'undefined' && CompactGlassServiceDock.adopt) CompactGlassServiceDock.adopt();
  } catch (e) {}
}
// 1.0.395 (rendu Perle) : la cloche des alertes vit en haut à droite du cadre du Service Qualité ; même action (dossier Data), compteur réel
function pearlBell(c, n) { if (typeof QEspaces !== 'undefined') QEspaces.bell(c, n, () => openDataFolder()); }
// tous les points d'intérêt du chantier (ou d'un plan) avec leur état
async function allPointItems(planId) {
  const L = (await DB.byProject('links', App.project.id)).filter(l => l.kind === 'local' && l.planId && l.x != null && (!planId || l.planId === planId));
  return L.map(l => ({ l, al: pillKey(l) }));
}
// v1.0.177 : ouverture directe d'un tableau depuis le groupe « Tableaux » (sans liste intermédiaire)
async function openTableTool(p, k) {
  const sec = { alertes: 'tb_alertes', points: 'tb_points', photos: 'tb_photos', anom: 'tb_anom', due: 'tb_due' }[k];
  if (!sec) return;
  App.section = sec; renderSection();   // le tableau s'affiche dans l'application (avec son en-tête et son menu), pas en feuille par-dessus
}
// v1.0.176 : « Tableaux » = petite application dédiée aux tableaux du chantier (carré 🔔 de l'accueil) : une carte par tableau, chacun s'ouvre en grand avec recherche et filtres
async function openDataFolder() {
  const items = await pointAlertItems(), pts = await allPointItems();
  const files = await DB.byProject('files', App.project.id);
  const nPh = files.filter(f => f.role === 'photo' && f.blob).length;
  // 1.0.375 : « Tableaux » = une page entière (plus de feuille posée sur le radial de la page) avec le même graphique Radial / Liste ;
  // libellés complets, type + chiffre, et retards (nombre · jours) en petit sous chaque catégorie ; un toucher ouvre la page de tableau.
  const lateOf = (rows, fn) => { let n = 0, days = 0; for (const r of rows) { const d = fn(r); if (d != null) { n++; days = Math.max(days, d); } } return n ? { n, days } : null; };
  const ptDays = l => { try { const lt = typeof ptLate === 'function' ? ptLate(l) : null; return lt ? lt.days : null; } catch (e) { return null; } };
  const anRows = typeof openAnomalies === 'function' ? await anCollect(App.project).catch(() => null) : null;
  const nodes = [
    { id: 'alerts', label: 'Alertes', hint: 'Retards et échéances proches', stat: items.length, late: lateOf(items.filter(x => x.al === 'red' || x.al === 'co'), x => ptDays(x.l) ?? 0), picture: 'alert' },
    { id: 'points', label: 'Points d\'intérêt', hint: 'Tous les points : état, avancement, retard', stat: pts.length, late: lateOf(pts, x => ptDays(x.l)), svg: domeIconSVG('#ffffff', 24).replace(/^<svg[^>]*>/, '<svg viewBox="-18 -26 36 32">') },
    { id: 'photos', label: 'Photos', hint: 'Par niveau et par lot', stat: nPh, picture: 'camera' },
    ...(anRows ? [{ id: 'anom', label: 'Anomalies', hint: 'Réserves et anomalies', stat: anRows.filter(r => r.st !== 'traitee').length, picture: 'alert' }] : []),
    ...(typeof openDueTable === 'function' ? [{ id: 'due', label: 'Échéances', hint: 'Tableau des échéances', stat: '', picture: 'calendar' }] : []),
  ];
  // 1.0.376 : les alertes s'affichent dans le radial principal de la page (plus de radial séparé) ; page entière seulement s'il n'y a pas de graphique à réutiliser
  if (typeof QuantumNav !== 'undefined' && QuantumNav.overlay && QuantumNav.overlay({ title: 'Tableaux', nodes, open: d => openTableTool(App.project, d === 'alerts' ? 'alertes' : d) })) return;
  const page = document.createElement('div'); page.className = 'fullpage tb-page';
  page.innerHTML = `<div class="topbar dark"><button class="iconbtn" data-a="x" aria-label="Retour">${icon('back')}</button><div class="tb-title" style="flex:1"><b>Tableaux</b><span>${esc(App.project.name || '')}</span></div></div><div class="tb-app" data-tbhost style="padding:8px 10px 14px"></div>`;
  document.body.appendChild(page);
  const unBack = pushBack(() => page.remove()), close = () => { unBack(); page.remove(); };
  ($('[data-a=x]', page) || {}).onclick = close;
  const go = d => { close(); openTableTool(App.project, d === 'alerts' ? 'alertes' : d); };
  if (typeof QuantumNav !== 'undefined') QuantumNav.mount($('[data-tbhost]', page), { title: 'Tableaux', nodes, icon, accent: '#42e4ff', open: go });
  else {   // repli sans le graphique
    $('[data-tbhost]', page).innerHTML = nodes.map(n => `<button class="tb-card" data-d="${n.id}"><span><b>${esc(n.label)}</b><small>${esc(n.hint)}</small></span><em>${n.stat}</em></button>`).join('');
    $$('[data-d]', page).forEach(b => b.onclick = () => go(b.dataset.d));
  }
}
// petit dôme (gyrophare) de la couleur de l'état, pour les tableaux
function domeIconSVG(c, size = 22) {
  return `<svg width="${size}" height="${size}" viewBox="-18 -26 36 32" style="vertical-align:middle"><ellipse cx="0" cy="0" rx="17" ry="5" fill="#000" fill-opacity=".25"/><path d="M-16,-3 L-16,-10 L16,-10 L16,-3 A16,5.5 0 0 1 -16,-3Z" fill="#111827"/><path d="M-12.5,-10 L-12.5,-21 A12.5,15 0 0 1 12.5,-21 L12.5,-10 A12.5,4.2 0 0 1 -12.5,-10Z" fill="${c}" stroke="#fff" stroke-opacity=".6"/><rect x="-5" y="-17" width="10" height="4" rx="2" fill="#fff" fill-opacity=".85"/></svg>`;
}

// tableau des photos du chantier : par niveau puis par lot, avec filtres
async function openPhotoTable(opts = {}) {
  const p = App.project;
  const files = (await DB.byProject('files', p.id)).filter(f => f.role === 'photo' && f.blob);
  const links = (await DB.byProject('links', p.id));
  const where = new Map();   // id photo -> lien (point / pin photos)
  for (const l of links) { for (const id of (l.photos || [])) where.set(id, l); for (const d of (l.folders || [])) for (const id of (d.photos || [])) where.set(id, { ...l, _dossier: d.name }); }
  const rows = [];
  for (const f of files) {
    const l = where.get(f.id) || (f.local ? links.find(x => x.id === f.local) : null) || null;
    const niv = l && l.nivId ? ((p.avNiveaux || []).find(n => n.id === l.nivId) || {}).name || '' : (f.grp && f.grp.niv) || '';
    const plan = l && l.planId ? await DB.get('plans', l.planId) : null;
    const lot = (l && l.lotId ? ptLotName(p, l, plan) : plan && plan.lotId ? ptLotName(p, {}, plan) : '') || (f.lot ? ((avLots(p).find(x => x.id === f.lot)) || {}).name || '' : '');
    rows.push({ f, niv: niv || '—', lot: lot || '—', pt: l ? (l.name || 'Point') : (f.source || '—'), dos: (l && l._dossier) || '—', date: new Date(f.createdAt || 0).toISOString().slice(0, 10) });
  }
  const uniq = (k) => [...new Set(rows.map(r => r[k]))].sort();
  const opt = (k, arr) => `<option value="">Tous</option>` + arr.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
  const s = (opts.embed ? embedSheet.bind(null, opts.embed) : sheet)(`<div class="form ptab">
    <div class="ptab-f"><select data-f="niv">${opt('niv', uniq('niv'))}</select><select data-f="lot">${opt('lot', uniq('lot'))}</select></div>
    <div class="ptab-w"><table class="ptab-t"><thead><tr><th>Photo</th><th>Niveau</th><th>Lot</th><th>Point</th><th>Dossier</th><th>Date</th></tr></thead><tbody></tbody></table></div></div>`, { title: `📷 Photos · ${rows.length}` });
  const paint = () => {
    const fn = $('[data-f=niv]', s.el).value, fl = $('[data-f=lot]', s.el).value;
    const sel = rows.filter(r => (!fn || r.niv === fn) && (!fl || r.lot === fl)).sort((a, b) => a.niv.localeCompare(b.niv) || a.lot.localeCompare(b.lot) || a.pt.localeCompare(b.pt));
    let last = '', html = '';
    for (const r of sel) {
      const g = r.niv + ' · ' + r.lot;
      if (g !== last) { html += `<tr class="ptab-g"><td colspan="6">${esc(g)}</td></tr>`; last = g; }
      html += `<tr><td><img class="ptab-img" data-ph="${r.f.id}" alt="" style="width:44px;height:44px;object-fit:cover;border-radius:8px"></td><td>${esc(r.niv)}</td><td>${esc(r.lot)}</td><td>${esc(r.pt)}</td><td>${esc(r.dos)}</td><td>${esc(r.date.split('-').reverse().join('/'))}</td></tr>`;
    }
    $('.ptab-t tbody', s.el).innerHTML = html || '<tr><td colspan="6" class="muted">Aucune photo avec ces filtres</td></tr>';
    $$('[data-ph]', s.el).forEach(async im => { const f = rows.find(r => r.f.id === im.dataset.ph); if (f) im.src = BlobURL.get(f.f.id, f.f.blob); });
  };
  $$('[data-f]', s.el).forEach(x => x.onchange = paint);
  paint();
}

// v1.0.176 : lot exact d'un point = lot choisi sur le point, sinon lot du plan (jamais « le premier lot » par défaut)
function ptLotName(p, l, pl) {
  if (l && l.lotId) { const a = avLots(p).find(x => x.id === l.lotId); if (a) return a.name; }
  if (pl && pl.lotId) { const L = planLots(p).find(x => x.id === pl.lotId); if (L) return L.name; }
  return '';
}
// tableau des points d'intérêt (alertes seulement, ou tous) : dôme de la couleur d'état → ouvre le plan sur le point ; filtres niveau, lot, plan, état
async function openAlertsTable(items, opts = {}) {
  const p = App.project;
  const lab = Object.fromEntries(PILL_KEYS.map(([k, l]) => [k, l])); lab.green = `Moins de ${ptAlertDays()} j`;
  const fd = (d) => d ? String(d).split('-').reverse().join('/') : '—';
  const tasks = typeof planData === 'function' ? (planData(p).tasks || []) : [];
  const rows = [];
  for (const { l } of items) {
    const al = pillKey(l);
    const pl = await DB.get('plans', l.planId);
    const lot = ptLotName(p, l, pl);
    let niv = l.nivId ? ((p.avNiveaux || []).find(n => n.id === l.nivId) || {}).name || '' : '';
    if (!niv && pl) niv = ((p.avNiveaux || []).find(n => n.name && String(pl.name || '').toLowerCase().includes(String(n.name).toLowerCase())) || {}).name || '';
    const lt = ptLate(l), dd = l.due ? ptDueDays(l) : null;
    const tk = l.taskId ? tasks.find(t => t.id === l.taskId) : null;
    const av = l.finished ? '100 %' : tk ? (+tk.av || 0) + ' %' : l.started ? 'En cours' : '0 %';
    rows.push({ l, al, lot, niv, plan: pl ? pl.name || '' : '', ret: lt ? (lt.al === 'red' ? `${lt.days} j de retard` : `Retard ${lt.kind} ${lt.days} j`) : dd != null && !l.finished ? `Reste ${dd} j` : '', av });
  }
  const order = PILL_KEYS.map(x => x[0]);
  const uniq = (k) => [...new Set(rows.map(r => r[k]).filter(Boolean))].sort();
  const opt = (k, arr, all) => `<option value="">${all}</option>` + arr.map(v => `<option value="${esc(v)}">${esc(k === 'al' ? lab[v] : v)}</option>`).join('');
  const s = (opts.embed ? embedSheet.bind(null, opts.embed) : sheet)(`<div class="form ptab">
    <input class="ptab-q" data-q type="search" placeholder="🔍 Rechercher (nom, niveau, lot, plan)…" style="width:100%;margin-bottom:8px">
    <div class="ptab-f">
      <select data-f="niv">${opt('niv', uniq('niv'), 'Tous les niveaux')}</select>
      <select data-f="lot">${opt('lot', uniq('lot'), 'Tous les lots')}</select>
      <select data-f="plan">${opt('plan', uniq('plan'), 'Tous les plans')}</select>
      <select data-f="al">${opt('al', order.filter(k => rows.some(r => r.al === k)), 'Tous les états')}</select>
    </div>
    <div class="ptab-w"><table class="ptab-t"><thead><tr><th></th><th>Nom</th><th>Niveau</th><th>Lot</th><th>Plan</th><th>Début</th><th>Fin</th><th>Échéance</th><th>État</th><th>Retard / reste</th><th>Avancement</th></tr></thead>
    <tbody></tbody></table></div></div>`, { title: `${opts.all ? '📍 Points d\'intérêt' : '🔔 Alertes'}${opts.planName ? ' · ' + opts.planName : ''} · ${rows.length}` });
  if (s.el) s.el.style.minHeight = '85vh';
  const paint = () => {
    const f = { niv: $('[data-f=niv]', s.el).value, lot: $('[data-f=lot]', s.el).value, plan: $('[data-f=plan]', s.el).value, al: $('[data-f=al]', s.el).value };
    const qv = true ? String(($('[data-q]', s.el) || {}).value || '').trim().toLowerCase() : '';
    const sel = rows.filter(r => (!f.niv || r.niv === f.niv) && (!f.lot || r.lot === f.lot) && (!f.plan || r.plan === f.plan) && (!f.al || r.al === f.al) && (!qv || [r.l.name, r.niv, r.lot, r.plan].some(x => String(x || '').toLowerCase().includes(qv))));
    // v1.0.176 : tableau des points = recherche d'abord (rien n'est listé tant qu'on n'a ni cherché ni filtré)
    const hid = false;   // v1.0.177 : « Tous » affiche tout, sans rien choisir de plus
    $('.ptab-t', s.el).style.display = hid ? 'none' : '';
    let hint = $('.ptab-hint', s.el); if (!hint) { hint = document.createElement('p'); hint.className = 'ptab-hint'; hint.style.cssText = 'opacity:.7;text-align:center;padding:18px 8px'; $('.ptab-w', s.el).prepend(hint); }
    hint.textContent = sel.length ? '' : 'Aucun résultat.';
    $('.ptab-t tbody', s.el).innerHTML = sel.map(r => { const i = rows.indexOf(r), c = pillColor(r.al); return `<tr data-i="${i}"><td><button class="ptab-pin" data-pin="${i}" title="Aller au point sur le plan">${domeIconSVG(c, 26)}</button></td><td><b>${esc(r.l.name || 'Point')}</b></td><td>${esc(r.niv || '—')}</td><td>${esc(r.lot || '—')}</td><td>${esc(r.plan || '—')}</td><td>${esc(fd(r.l.start))}</td><td>${esc(fd(r.l.dueCo))}</td><td>${esc(fd(r.l.due))}</td><td><span class="ptab-st" style="color:${c}">${esc(lab[r.al] || '')}</span></td><td>${esc(r.ret || '—')}</td><td>${esc(r.av)}</td></tr>`; }).join('') || '<tr><td colspan="11" class="muted">Aucun point avec ces filtres</td></tr>';
    $$('[data-pin]', s.el).forEach(b => b.onclick = async (e) => { e.stopPropagation(); const r = rows[+b.dataset.pin]; const pl = await DB.get('plans', r.l.planId); if (!pl) return toast('Plan supprimé'); s.close && s.close(); openPlanViewer(pl, { ...planCtx(() => renderSection()), focus: { x: r.l.x, y: r.l.y } }); });
    $$('.ptab-t tbody tr[data-i]', s.el).forEach(tr => tr.onclick = async () => { s.close && s.close(); await openLinkDetail(rows[+tr.dataset.i].l); renderSection(); });
  };
  $$('[data-f]', s.el).forEach(x => x.onchange = paint);
  const qi = $('[data-q]', s.el); if (qi) qi.oninput = paint;
  paint();
}

async function openDrawer(opts = {}) {
  // le menu s'affiche tout de suite (compteurs du dernier passage), les chiffres se mettent à jour juste après
  App.drawerCache = App.drawerCache || {};
  const dc = App.drawerCache[App.project.id] || { tasks: [], nPv: 0 };
  const tasks = dc.tasks, nPv = dc.nPv;
  if (typeof Fichiers !== 'undefined') Fichiers.size(App.project.id).then(t => { App.fichCache = App.fichCache || {}; App.fichCache[App.project.id] = t; const b = document.querySelector('.drawer [data-s=fichiers] .fsz'); if (b) b.textContent = t; });
  Promise.all([DB.byProject('tasks', App.project.id), missingPvs(App.project.id)]).then(([t, pv]) => {
    const changed = t.length !== tasks.length || pv.length !== nPv || JSON.stringify(t.map(x => x.status)) !== JSON.stringify(tasks.map(x => x.status));
    App.drawerCache[App.project.id] = { tasks: t, nPv: pv.length };
    if (!changed || !d.isConnected) return;
    const b = d.querySelector('.pvbadge'); if (b) b.textContent = pv.length + ' PV'; else if (pv.length) { const r = d.querySelector('[data-s=reception],[data-s=beton]'); if (r) r.insertAdjacentHTML('beforeend', `<span class="count pvbadge">${pv.length} PV</span>`); }
    if (b && !pv.length) b.remove();
    $$('[data-f]', d).forEach(x => { const k = x.dataset.f, c = x.querySelector('.count'); if (c) c.textContent = k === 'late' ? t.filter(isLate).length : t.filter(y => k === 'all' || y.status === k).length; });
  });
  const cnt = (st) => tasks.filter(t => st === 'all' || t.status === st).length;
  let resOpen = false; try { resOpen = localStorage.getItem('dr.res') === '1'; } catch (e) {}
  const resRows = [['all', 'Toutes'], ['late', 'En retard'], ['open', 'Ouvertes'], ['progress', 'En cours'], ['done', 'Levées (terminées)'], ['verified', 'Vérifiées']].map(([k, l]) =>
      `<button class="item sub" data-f="${k}">${k === 'all' ? icon('tasks') : k === 'late' ? icon('calendar') : `<span class="dot" style="background:${STATUS[k].color};margin:0 5px"></span>`}<span>${l}</span><span class="count">${k === 'late' ? tasks.filter(isLate).length : cnt(k)}</span></button>`).join('');
  const bg = document.createElement('div'); bg.className = 'drawer-bg';
  const d = document.createElement('div'); d.className = 'drawer';
  d.innerHTML = `
    <div class="drawer-head"><h3>${esc(App.project.name)}</h3><button class="iconbtn" data-home>${icon('home')}</button></div>
    ${Team.ready() ? `<button class="item tm-dr" data-company>${icon('team')}<span>${esc((Team.me() || {}).name || 'Mon entreprise')}</span><span class="count" style="font-size:11.5px;opacity:.7">${esc(tmRoleOf((Team.me() || {}).role).l)}</span></button>` : ''}
    <div class="dr-scroll">${drawerSections((k) => { const s = SECTIONS[k]; return `<button class="item ${App.section === k || (k === 'reception' && App.section === 'beton') ? 'active' : ''}" data-s="${k === 'reception' && App.section === 'beton' ? 'beton' : k}">${icon(s.icon)}<span>${s.label}</span>${k === 'fichiers' ? `<span class="count fsz" style="font-size:12px;opacity:.7">${esc((App.fichCache || {})[App.project.id] || '')}</span>` : ''}${k === 'reception' && nPv ? `<span class="count pvbadge">${nPv} PV</span>` : ''}${k === 'tasks' ? `<span class="count dr-rt" data-rtog>${tasks.filter(t => t.status === 'open').length || ''}<i style="display:inline-block;transform:rotate(${resOpen ? 180 : 0}deg)">${icon('chevdown', 'style="width:18px;height:18px"')}</i></span>` : ''}</button>${k === 'tasks' ? `<div class="dr-sub" style="${resOpen ? '' : 'display:none'}">${resRows}</div>` : ''}`; })}
    <div class="dr-g ${(() => { try { const v = localStorage.getItem('dr.g.tools'); return v === '1'; } catch (e) { return false; } })() ? 'open' : ''}" data-g="tools"><button class="group dr-gh" data-gt="tools"><span>🧰 Outils & liens</span><i>${6 + (App.project.quickLinks || [1]).length}</i>${icon('chevdown', 'style="width:16px;height:16px"')}</button><div class="dr-gb">
    <button class="item" data-tool="pdf">${icon('pdf')}<span>Outils PDF</span><span class="count" style="font-size:12px;opacity:.6">fusionner · pages · compresser</span></button>
    <button class="item" data-tool="poutre">🧱<span>Poutre 3D</span><span class="count" style="font-size:12px;opacity:.6">plan Arche → 3D</span></button>
    <button class="item" data-tool="photo">${icon('camera')}<span>Studio photo</span><span class="count" style="font-size:12px;opacity:.6">auto · document · netteté</span></button>
    <button class="item" data-tool="board">${icon('brush')}<span>Tableau de dessin</span><span class="count" style="font-size:12px;opacity:.6">${(App.project.boards || []).length || ''}</span></button>
    <button class="item" data-tool="bar">${icon('rows')}<span>Dessiner une barre</span><span class="count" style="font-size:12px;opacity:.6">façonnage</span></button>
    <button class="item" data-tool="rap">${icon('calendar')}<span>Rappels</span>${(App.project.rappels || []).filter(x => !x.done).length ? `<span class="count">${(App.project.rappels || []).filter(x => !x.done).length}</span>` : ''}</button>
    <div class="dr-sep">🔗 Liens rapides</div>
    ${(App.project.quickLinks || [{ id: 'reception', name: 'Tableau de réception (Drive)', url: '' }]).map(q => `<button class="item" data-q="${q.id}">${icon('grid')}<span>${esc(q.name)}</span>${q.url ? `<span class="count qe" data-qe="${q.id}">${icon('edit', 'style="width:18px;height:18px;opacity:.55"')}</span>` : '<span class="count" style="font-size:12px;opacity:.6">à lier</span>'}</button>`).join('')}
    <button class="item" data-q="__add" style="color:var(--muted)">${icon('plus')}<span>Ajouter un lien</span></button></div></div>
    </div><div class="dr-foot"><button class="item ${App.section === 'settings' ? 'active' : ''}" data-s="settings">${icon('settings')}<span>Paramètres</span></button><button class="dr-org" data-a="drorg" title="Organiser le menu">${icon('edit', 'style="width:18px;height:18px"')}</button></div>`;
  // Menu métier contextuel : dès qu'on est dans le service Qualité (menu actif), ≡ ouvre en priorité
  // la nouvelle barre Qualité ; les anciens outils restent disponibles, repliés dans un groupe secondaire
  // (« chemin autorisé » sans surcharger le menu — rien n'est supprimé).
  const qMenu = Quality360Route.menu();
  if (qMenu.length) {
    d.classList.add('q-premium-drawer');
    const scroll = d.querySelector('.dr-scroll');
    const legacy = document.createElement('details'); legacy.className = 'q-project-legacy';
    const summary = document.createElement('summary'); summary.textContent = 'Autres outils du projet';
    legacy.append(summary);
    while (scroll.firstChild) legacy.append(scroll.firstChild);
    const nav = document.createElement('nav'); nav.className = 'q-drawer-menu'; nav.setAttribute('aria-label', 'Service Qualité');
    for (const [key, label, picture] of qMenu) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'item'; b.dataset.qualityPage = key;
      const sub = { technical: 'Registre général', library: 'GED · Documents & archives', memberships: 'Membres · Accès · Abonnements', direction: 'Équipes et périmètres', administrative: 'Contrôles administratifs' }[key];
      b.innerHTML = icon(picture) + '<span class="q-item-t"><b>' + esc(label) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + icon('chevright');
      if (App.section === key) { b.classList.add('active'); b.setAttribute('aria-current', 'page'); }
      nav.append(b);
    }
    scroll.append(nav, legacy);
    const foot = document.createElement('div'); foot.className = 'q-drawer-foot';
    foot.innerHTML = '<button type="button" class="q-logout" data-qlogout>' + icon('logout') + '<span>Déconnexion</span></button><span class="q-ver">v' + esc(typeof APP_VERSION === 'string' && !APP_VERSION.startsWith('__') ? APP_VERSION : '') + '</span>';
    d.append(foot);
    const closeBtn = document.createElement('button'); closeBtn.type = 'button'; closeBtn.className = 'iconbtn q-drawer-x'; closeBtn.dataset.qclose = ''; closeBtn.setAttribute('aria-label', 'Fermer le menu'); closeBtn.innerHTML = icon('close');
    d.querySelector('.drawer-head').append(closeBtn);
    const title = d.querySelector('.drawer-head h3');
    title.classList.add('q-brand-title'); title.innerHTML = 'SITE<em>TEAM</em><span class="q-service-mark" aria-hidden="true">' + (typeof QEspaces !== 'undefined' && QEspaces.BRAND ? QEspaces.BRAND : icon('shield')) + '</span><small>' + esc(App.project.name) + '</small>';
  }
  document.body.append(bg, d);
  // style TikTok : le menu suit le doigt et pousse la page
  const appEl = $('#app'), W = () => d.offsetWidth || 300;
  const setP = (x, anim) => { const k = Math.max(0, Math.min(1, x / W())); [d, appEl, bg].forEach(e => e.style.transition = anim ? 'transform .22s ease-out, opacity .22s' : 'none');
    d.style.transform = `translateX(${(k - 1) * 100}%)`; bg.style.opacity = String(k); };   // le menu glisse seul, comme un rideau, par-dessus la page
  const remove = () => { bg.remove(); d.remove(); appEl.style.transform = ''; appEl.style.transition = ''; };
  const close = () => { unBack(); setP(0, true); setTimeout(remove, 230); };
  const unBack = pushBack(() => { setP(0, true); setTimeout(remove, 230); });
  d.style.animation = 'none'; bg.style.animation = 'none';
  if (opts.drag) { setP(0); opts.drag.ctl = { move: (dx) => setP(dx), end: (dx, v) => { if (dx > W() * 0.3 || v > 0.3) setP(W(), true); else close(); } }; }
  else { setP(0); requestAnimationFrame(() => setP(W(), true)); }
  bg.onclick = close;
  $$('[data-quality-page]', d).forEach(b => b.onclick = () => {
    const page = b.dataset.qualityPage;
    close();
    Quality360Route.navigate(page);
  });
  // glisser vers la gauche pour fermer (le menu suit le doigt)
  // glisser : on verrouille la direction (horizontal = fermer, vertical = défiler la liste), jamais les deux
  let dsx = 0, dsy = 0, dst = 0, dir = null;
  const ts = e => { dsx = e.touches[0].clientX; dsy = e.touches[0].clientY; dst = Date.now(); dir = null; };
  const tm = e => {
    const dx = e.touches[0].clientX - dsx, dy = e.touches[0].clientY - dsy;
    if (!dir && Math.hypot(dx, dy) > 8) dir = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
    if (dir === 'h') { e.preventDefault(); d.style.overflowY = 'hidden'; setP(W() + Math.min(0, dx)); }
  };
  const te = e => { d.style.overflowY = ''; if (dir !== 'h') return; const dx = e.changedTouches[0].clientX - dsx, v = -dx / Math.max(1, Date.now() - dst); if (-dx > W() * 0.25 || v > 0.3) close(); else setP(W(), true); };
  [d, bg].forEach(x => { x.addEventListener('touchstart', ts, { passive: true }); x.addEventListener('touchmove', tm, { passive: false }); x.addEventListener('touchend', te, { passive: true }); x.addEventListener('touchcancel', te, { passive: true }); });
  ($('[data-home]', d)||{}).onclick = () => { close(); leaveProject(); renderHome(); };
  ($('[data-qclose]', d)||{}).onclick = close;
  ($('[data-qlogout]', d)||{}).onclick = () => { close(); Team.logout(); };
  const dcb = $('[data-company]', d); if (dcb) dcb.onclick = () => { close(); Team.openCompany(); };
  drawerGroupsBind(d, close);
  const rt = $('[data-rtog]', d); if (rt) rt.onclick = (e) => { e.stopPropagation(); resOpen = !resOpen; try { localStorage.setItem('dr.res', resOpen ? '1' : '0'); } catch (x) {} $('.dr-sub', d).style.display = resOpen ? '' : 'none'; rt.querySelector('i').style.transform = `rotate(${resOpen ? 180 : 0}deg)`; };
  let lp = false;
  $$('[data-s]', d).forEach(b => { b.onclick = () => { if (lp) { lp = false; return; } close(); App.section = b.dataset.s; App.search = ''; renderSection(); };
    // appui long : monter / descendre / changer de groupe
    if (b.dataset.s !== 'settings') b.oncontextmenu = (e) => { e.preventDefault(); lp = true; setTimeout(() => { lp = false; }, 600); drMove(b.dataset.s === 'beton' ? 'reception' : b.dataset.s, () => { remove(); openDrawer(); }); }; });
  const dro = $('[data-a=drorg]', d); if (dro) dro.onclick = async () => { const k = await menu('Organiser le menu : quelle rubrique ?', [...$$('.dr-scroll [data-s]', d)].map(b => ({ label: b.querySelector('span').textContent, value: b.dataset.s === 'beton' ? 'reception' : b.dataset.s }))); if (k) drMove(k, () => { remove(); openDrawer(); }); };
  $$('[data-tool]', d).forEach(b => b.onclick = () => { close(); const t = b.dataset.tool; if (t === 'pdf') openPdfTools(); else if (t === 'photo') photoStudioTool(); else if (t === 'poutre') ptListPage(App.project); else if (t === 'board') openBoardTool(); else if (t === 'bar') openBarTool(); else if (t === 'lang') chooseLang(); else addRappel(App.project.id); });
  $$('[data-q]', d).forEach(b => b.onclick = (e) => { close(); quickLink(b.dataset.q, !!e.target.closest('[data-qe]')); });
  $$('[data-f]', d).forEach(b => b.onclick = () => { close(); App.section = 'tasks'; App.taskFilter = b.dataset.f; App.companyFilter = 'all'; renderSection(); });
}

function fab(root, onClick) {
  const b = document.createElement('button');
  b.className = 'fab'; b.setAttribute('aria-label', 'Ajouter'); b.innerHTML = globalThis.DockIcons3D?.badge('add') || icon('plus'); b.onclick = onClick;
  root.appendChild(b);
}

// ---------- Plans ----------
/** 1.0.402 — radial des niveaux (SVG vectoriel : tuiles 3D en dégradé, extrusion, reflet, glyphe blanc ; aucun flou) */
function planRadial(groups, cur, colOf, nOf, pick, opt = {}) {
  // 1.0.403 (demande du propriétaire) : UN cercle parfait, régulier, dont le diamètre grandit avec le nombre de niveaux / lots
  const n = groups.length, W = 420, H = 420, CX = 210, CY = 210, R = n <= 6 ? 128 : n <= 10 ? 150 : 166, T = n <= 8 ? 46 : n <= 12 ? 38 : 34, RC = n <= 8 ? 52 : 46;
  const pos = i => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [+(CX + R * Math.cos(a)).toFixed(1), +(CY + R * Math.sin(a)).toFixed(1)]; };
  const mix = (c, t, to) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(c).trim()); if (!m) return c; const v = [0, 2, 4].map(k => parseInt(m[1].slice(k, k + 2), 16)), w = to === 'w' ? 255 : 0; return '#' + v.map(x => Math.round(x + (w - x) * t).toString(16).padStart(2, '0')).join(''); };
  const glyph = '<path d="M4 5.5 9 4l6 2 5-1.5v14.5L15 20.5l-6-2-5 1.5z" /><path d="M9 4v14.5M15 6v14.5"/>';
  const total = groups.reduce((a, g) => a + nOf(g), 0), cc = opt.color || (cur ? colOf(cur, groups.indexOf(cur)) : '#0E8A9C');
  // tuile 3D franche : couleur saturée (peu éclaircie), extrusion épaisse, biseau clair en haut, ombre au sol
  const tile = (x, y, c, sz, id, emo) => `<defs><linearGradient id="prg${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(c, .16, 'w')}"/><stop offset=".5" stop-color="${c}"/><stop offset="1" stop-color="${mix(c, .3, 'k')}"/></linearGradient></defs>
    <ellipse cx="${x}" cy="${y + sz / 2 + 7}" rx="${sz * .46}" ry="3.4" fill="#000" fill-opacity=".35"/>
    <rect x="${x - sz / 2}" y="${y - sz / 2 + 5}" width="${sz}" height="${sz}" rx="${sz * .28}" fill="${mix(c, .5, 'k')}"/>
    <rect x="${x - sz / 2}" y="${y - sz / 2}" width="${sz}" height="${sz}" rx="${sz * .28}" fill="url(#prg${id})"/>
    <rect x="${x - sz / 2 + .8}" y="${y - sz / 2 + .8}" width="${sz - 1.6}" height="${sz - 1.6}" rx="${sz * .26}" fill="none" stroke="${mix(c, .55, 'w')}" stroke-width="1.2" stroke-opacity=".9"/>
    <path d="M${x - sz / 2 + sz * .2} ${y - sz / 2 + 2.6}h${sz * .6}" stroke="#fff" stroke-opacity=".75" stroke-width="1.6" stroke-linecap="round"/>
    ${emo ? `<circle cx="${x}" cy="${y + 1.2}" r="${(sz * .36).toFixed(1)}" fill="#000" opacity=".22"/><circle cx="${x}" cy="${y}" r="${(sz * .36).toFixed(1)}" fill="#fff" stroke="${mix(c, .25, 'k')}" stroke-opacity=".35" stroke-width="1.2" class="prad-ed"/><text x="${x}" y="${y + .5}" font-size="${(sz * .4).toFixed(1)}" text-anchor="middle" class="prad-e">${emo}</text>` : `<svg x="${x - sz * .3 + .8}" y="${y - sz * .3 + 1.6}" width="${sz * .6}" height="${sz * .6}" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-opacity=".38" stroke-width="2.3" stroke-linejoin="round">${glyph}</svg>
    <svg x="${x - sz * .3}" y="${y - sz * .3}" width="${sz * .6}" height="${sz * .6}" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.3" stroke-linejoin="round">${glyph}</svg>`}`;
  let html = `<svg class="prad-svg" viewBox="0 0 ${W} ${H}" role="group" aria-label="Niveaux du projet">`;
  groups.forEach((g, i) => { const [x, y] = pos(i), c = colOf(g, i);
    html += `<line x1="${CX}" y1="${CY}" x2="${x}" y2="${y}" stroke="${mix(c, .45, 'w')}" stroke-width="1.6" stroke-dasharray="2 4" stroke-linecap="round"/>`; });
  groups.forEach((g, i) => { const [x, y] = pos(i), c = colOf(g, i), on = cur === g, k = nOf(g);
    html += `<g class="prad-n${on ? ' on' : ''}" style="--i:${i}" data-fid="${esc(g.f.id)}" role="button" tabindex="0" aria-label="${esc(g.f.name)}, ${k} plan${k > 1 ? 's' : ''}" aria-pressed="${on}">
      ${on ? `<rect x="${x - T / 2 - 5}" y="${y - 4 - T / 2 - 5}" width="${T + 10}" height="${T + 13}" rx="${T * .34}" fill="${c}" fill-opacity=".14" stroke="${c}" stroke-width="2.2"/>` : ''}${tile(x, y - 4, c, T, i, g.e)}
      <text x="${x}" y="${y + T / 2 + 14}" class="prad-l">${esc(String(g.f.name).slice(0, 12))}</text>
      <g transform="translate(${x + T / 2 - 4} ${y - T / 2 - 6})"><rect x="-11" y="-9" width="22" height="18" rx="9" fill="#fff" stroke="${c}" stroke-width="1.2"/><text x="0" y="4" class="prad-c">${k}</text></g></g>`; });
  html += `<g class="prad-core" data-fid="${opt.coreId || '__all'}" role="button" tabindex="0" aria-label="${esc(opt.coreLabel || 'Tous les niveaux')}, ${total} plans">
    <defs><radialGradient id="prgc" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="${mix(cc, .45, 'w')}"/><stop offset=".6" stop-color="${cc}"/><stop offset="1" stop-color="${mix(cc, .3, 'k')}"/></radialGradient></defs>
    <circle cx="${CX}" cy="${CY + 5}" r="${RC}" fill="${mix(cc, .45, 'k')}"/><circle cx="${CX}" cy="${CY}" r="${RC}" fill="url(#prgc)" stroke="${mix(cc, .55, 'w')}" stroke-width="1.2"/>
    <svg x="${CX - 12}" y="${CY - RC * .66}" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round">${glyph}</svg>
    <text x="${CX}" y="${CY + RC * .2}" class="prad-k">${esc(opt.kicker || (cur ? 'NIVEAU' : 'PROJET'))}</text><text x="${CX}" y="${CY + RC * .2 + 16}" class="prad-t">${esc(String(opt.title || (cur ? cur.f.name : 'Plans')).slice(0, 10))}</text></g></svg>
    ${opt.back ? `<button type="button" class="prad-back" data-fid="${opt.back[0]}">↩ ${esc(opt.back[1])}</button>` : cur ? `<button type="button" class="prad-back" data-fid="__all">↩ Tous les niveaux</button>` : `<p class="prad-hint">${esc(opt.hint || 'Touchez un niveau : ses lots s’affichent')}</p>`}`;
  const el = document.createElement('section'); el.className = 'prad'; el.innerHTML = html;
  el.querySelectorAll('[data-fid]').forEach(nd => { const go = () => pick(nd.dataset.fid); nd.addEventListener('click', go); nd.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); });
  return el;
}
async function renderPlans(root) {
  if (!App.project) return;   // v1.0.248 : plus d'erreur « null.id » quand aucun projet n'est ouvert
  const pid = App.project.id;
  const [folders, plans, tasks] = await Promise.all([DB.byProject('folders', pid), DB.byProject('plans', pid), DB.byProject('tasks', pid)]);
  try { App._avLinks = (App.project.avNiveaux || []).length ? (await DB.byProject('links', pid)).filter(l => l.kind === 'local') : null; } catch (e) { App._avLinks = null; }   // v1.0.47 : pastilles d'alerte des lots
  folders.sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
  plans.sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
  const allPlans = plans.slice(); plans.length = 0; plans.push(...allPlans.filter(isCurrentPlan));   // seulement le dernier indice de chaque plan
  const indTag = (p) => p.indice && p.indice !== 'A' || p.prevId ? ` <span class="ind-tag">Ind. ${esc(planIndice(p))}</span>` : '';
  const q = App.search.toLowerCase();
  // v1.0.87 : recherche d'un lot (ex. « Chape ») = ses plans dans tous les niveaux ; un niveau (ex. « R+3 ») = son dossier
  const lotHit = q ? planLots(App.project).filter(l => fuzzyHas(l.name, q)).map(l => l.id) : [];
  const shown = plans.filter(p => !q || fuzzyHas(p.name, q) || (lotHit.length && lotHit.includes(p.lotId)));
  const openCount = (planId) => tasks.filter(t => t.planId === planId && t.status !== 'verified').length;
  App.openFolders = App.openFolders || {};

  // dossiers principaux (niveaux) + sous-dossiers (parentId)
  const tops = folders.filter(f => !f.parentId || !folders.find(x => x.id === f.parentId));
  const subsOf = (fid) => folders.filter(x => x.parentId === fid);
  const fMatch = (f) => q && fuzzyHas(f.name, q);
  const plansIn = (f) => (q && fMatch(f) ? plans : shown).filter(p => p.folderId === f.id);
  const groups = tops.map(f => ({ f, plans: plansIn(f), subs: subsOf(f.id).map(sf => ({ f: sf, plans: q && fMatch(f) ? plans.filter(p => p.folderId === sf.id) : plansIn(sf) })).filter(g => !q || fMatch(f) || fMatch(g.f) || g.plans.length) }))
    .filter(g => !q || fMatch(g.f) || g.plans.length || g.subs.length);
  const loose = shown.filter(p => !p.folderId || !folders.find(f => f.id === p.folderId));
  if (loose.length) groups.push({ f: { id: '_none', name: 'Sans dossier' }, plans: loose, subs: [] });

  App.planView = App.planView || (() => { try { return localStorage.getItem('planView') || 'grid'; } catch (e) { return 'grid'; } })();
  const anyOpen = groups.some(g => App.openFolders[g.f.id]);
  const tba = $('#tbActions');
  if (tba) tba.innerHTML = `
      <button class="iconbtn" data-a="fold" title="Tout ouvrir / fermer">${globalThis.DockIcons3D?.badge('collapse') || icon('collapse')}</button>
      <button class="iconbtn" data-a="view" title="Vue">${App.planView === 'grid' ? (globalThis.DockIcons3D?.badge('table') || icon('rows')) : (globalThis.DockIcons3D?.badge('dashboard') || icon('grid'))}</button>
      <button class="iconbtn" data-a="recent" title="Récents">${globalThis.DockIcons3D?.badge('history') || icon('history')}</button>`;
  root.innerHTML = `
    <div style="height:8px"></div>
    <div class="search">${globalThis.DockIcons3D?.badge('search') || icon('search')}<input placeholder="Rechercher des plans" value="${esc(App.search)}"></div>
    ${groups.length ? '' : `<div class="empty">Aucun plan.<br>Appuyez sur <b>+</b> pour importer un plan (PDF ou image).</div>`}
    ${typeof featOn === 'function' && featOn('reception') && sectionOn('reception') && !q && (() => { try { return localStorage.getItem('plans.daybox') === '1'; } catch (e) { return false; } })() ? `<button class="rb-card rb-mini" data-a="recbox" style="display:none"><span class="rb-ic">${globalThis.DockIcons3D?.badge('planstack') || '📚'}</span><span class="grow"><b>Plans des ouvrages du jour</b><small>Programme de réception d'aujourd'hui · <span class="rb-n">…</span></small></span>${icon('chevright')}</button>` : ''}
    <div id="folders"></div>`;
  const rbc = $('[data-a=recbox]', root);
  if (rbc) {
    rbc.onclick = () => openRecBox(pid);
    DB.byProject('receptions', pid).then(ds => { const n = ds.filter(d => d.date === todayISO() && kindOf(d) === 'Ferraillage').reduce((a, d) => a + d.rows.filter(r => r.element).length, 0); const x = $('.rb-n', rbc); if (x) x.textContent = n ? `${n} ouvrage(s) — touchez pour ajouter / ouvrir les plans` : 'aucun ouvrage aujourd\'hui'; if (n) rbc.style.display = ''; }).catch(() => {});   // v1.0.47 : seulement si activé et s'il y a des ouvrages
  }
  const box = $('#folders', root);
  const lotOf = (p) => { const L = p.lotId && planLots(App.project).find(l => l.id === p.lotId); return L ? `<span class="lot-dot" style="background:${L.c}" title="${esc(L.name)}">${globalThis.DockIcons3D?.lotBadge(L) ?? L.e}</span>` : ''; };
  // remplit une grille / liste de plans + la tuile « Ajouter un plan »
  const fillPlans = (grid, ps, f, lotF) => {
    const list = typeof lotFilter === 'function' && !q && lotF ? lotFilter(ps, lotF) : ps;
    for (const p of list) {
      const t = document.createElement('div');
      const n = openCount(p.id);
      if (App.planView === 'grid') { t.className = 'ptile'; t.innerHTML = `<div class="im"><img data-thumb="${p.fileId}"${p.pdfFileId && p.pdfFileId !== p.fileId ? ` data-thumb2="${p.pdfFileId}"` : ''} alt=""></div><div class="nm">${esc(p.name)}${indTag(p)}</div>${n ? `<span class="badge">${n}</span>` : ''}`; }
      else { t.className = 'prow'; t.innerHTML = `<span class="im"><img data-thumb="${p.fileId}"${p.pdfFileId && p.pdfFileId !== p.fileId ? ` data-thumb2="${p.pdfFileId}"` : ''} alt=""></span><div class="nm">${esc(p.name)}${indTag(p)}</div>${n ? `<span class="badge">${n}</span>` : ''}${icon('chevright')}`; }
      t.onclick = () => openPlanViewer(p, planCtx(() => renderPlans(root)));
      if (typeof planLotMenu === 'function') { t.oncontextmenu = (e) => { e.preventDefault(); planLotMenu(p, root); }; t.insertAdjacentHTML('beforeend', lotOf(p)); }
      grid.appendChild(t);
    }
    Thumbs.fill(grid);
    const add = document.createElement('div');
    add.className = App.planView === 'grid' ? 'ptile add' : 'prow';
    add.innerHTML = App.planView === 'grid' ? `${globalThis.DockIcons3D?.badge('add') || icon('plus')}<span>Ajouter un plan</span>` : `<span class="pic" style="color:var(--accent)">${icon('plus')}</span><div class="nm" style="color:var(--accent)">Ajouter un plan</div>`;
    add.onclick = async () => { const sel = lotF ? lotSelOf(lotF.id) : ''; App.newPlanLot = sel && sel !== '__none' && sel !== '__all' && !sel.startsWith('T:') ? sel : null; try { await addPlanTo(f.id === '_none' ? null : f.id, folders, root); } finally { App.newPlanLot = null; } if (sel) renderPlans(root); };   // le plan reste dans le lot ouvert
    if (lotF && lotSelOf(lotF.id) && !list.length && ps.length) grid.insertAdjacentHTML('afterbegin', `<div class="lot-empty">Aucun plan de ce lot ici.</div>`);
    grid.appendChild(add);
  };
  const gridHTML = () => App.planView === 'grid' ? `<div class="plan-grid fw"></div>` : `<div class="plan-rows"></div>`;
  // v1.0.98 : niveaux regroupés par type (ARCH, STR…), avec un titre à chaque changement de type
  const dRank = (g) => { const k = g.f.disc || ''; const i = DISCIPLINES.findIndex(d => d.k === k); return i >= 0 ? i : k ? 98 : 99; };
  groups.sort((a, b) => dRank(a) - dRank(b));
  let lastDk = null; const anyTyped = groups.some(g => g.f.disc);
  // 1.0.366 : niveaux = un seul bouton déroulant (comme le choix de service) + catégorie (type) à côté + repli ; alertes par niveau ; icônes colorées en verre
  // 1.0.398 : « Tous les niveaux » (App.planLevel = '__all') ou un niveau précis ; plus de « Types » : seulement les lots
  App.lotNoTypes = true;
  const allLv = !q && groups.length > 1 && App.planLevel === '__all';
  const lvl = !q && groups.length ? (allLv ? groups[0] : (groups.find(g => g.f.id === App.planLevel) || groups[0])) : null;
  let plvCat = null, plvClose = null;
  if (lvl) {
    App.planLevel = allLv ? '__all' : lvl.f.id; App.planFold = App.planFold || {};
    const LV_COL = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#fb7185', '#f472b6', '#60a5fa', '#fb923c', '#2dd4bf', '#c084fc'];
    const alertBy = {};
    try {
      const links = (await DB.byProject('links', pid)).filter(l => l.kind === 'local' && l.planId && typeof pointAlert === 'function');
      const planById = new Map(allPlans.map(pl => [pl.id, pl]));
      const topId = fid => { let ff = folders.find(x => x.id === fid); while (ff && ff.parentId && folders.find(x => x.id === ff.parentId)) ff = folders.find(x => x.id === ff.parentId); return ff ? ff.id : '_none'; };
      for (const l of links) { const pl = planById.get(l.planId); if (!pl) continue; const al = pointAlert(l); if (!al) continue; const k = topId(pl.folderId); const o = alertBy[k] = alertBy[k] || { n: 0, red: false }; o.n++; if (al === 'red') o.red = true; }
    } catch (e) { /* alertes facultatives */ }
    const nOf = g => g.plans.length + g.subs.reduce((a, s2) => a + s2.plans.length, 0);
    const colOf = (g, i) => (g.f.color && FOLDER_COLORS.find(x => x.k === g.f.color)?.c) || LV_COL[i % LV_COL.length];
    const badge = g => { const o = alertBy[g.f.id]; return o ? `<em class="plv-al${o.red ? ' red' : ''}" title="${o.n} alerte${o.n > 1 ? 's' : ''}">${globalThis.DockIcons3D?.badge('warning') || icon('alert')}<b>${o.n}</b></em>` : ''; };
    const idx = groups.indexOf(lvl), folded = !allLv && !!App.planFold[lvl.f.id];
    const nTot = groups.reduce((a, g) => a + nOf(g), 0);
    // 1.0.405 : l'icône du niveau est le plan 3D du rail (même dessin), à la couleur du niveau ; repli = icône historique
    const plvIc = fb => { const d3 = typeof DockIcons3D !== 'undefined' ? DockIcons3D.svg('plansqa', fb) : ''; return d3 ? `<i class="plv-ic ic3d">${d3}</i>` : `<i class="plv-ic">${icon(fb)}</i>`; };
    const bar = document.createElement('nav'); bar.className = 'plv'; bar.setAttribute('aria-label', 'Niveaux');
    bar.innerHTML = `<div class="plv-row"><div class="plv-sel"><button type="button" class="plv-cur" aria-haspopup="true" aria-expanded="false" style="--fc:${allLv ? '#087A90' : colOf(lvl, idx)}">${plvIc(allLv ? 'layers' : 'folder')}<span><b>${allLv ? 'Tous les niveaux' : esc(lvl.f.name)}</b><small>${allLv ? nTot : nOf(lvl)} plan${(allLv ? nTot : nOf(lvl)) > 1 ? 's' : ''}</small></span>${allLv ? '' : badge(lvl)}<u class="plv-chev">${globalThis.DockIcons3D?.badge('down') || icon('chevdown')}</u></button>`
      + (!allLv && lvl.f.id !== '_none' ? `<button type="button" class="plv-act plv-more" aria-label="Options du niveau : renommer, ordre, supprimer" title="Renommer · ordre · supprimer">${globalThis.DockIcons3D?.badge('options') || icon('more')}</button>` : '')
      + `<button type="button" class="plv-act plv-add" aria-label="Nouveau niveau" title="Nouveau niveau">${globalThis.DockIcons3D?.badge('add') || icon('plus')}</button></div>`   // 1.0.376 : ⋮ et + dans le cadre du niveau
      + `<button type="button" class="plv-fold" aria-label="${folded ? 'Déplier le niveau' : 'Replier le niveau'}" aria-expanded="${!folded}"><u>${globalThis.DockIcons3D?.badge('down') || icon('chevdown')}</u></button></div>`
      + `<div class="plv-menu" role="menu" hidden>${groups.length > 1 ? `<button type="button" class="plv-mi${allLv ? ' on' : ''}" role="menuitem" data-fid="__all" style="--fc:#087A90">${plvIc('layers')}<span><b>Tous les niveaux</b><small>${nTot} plan${nTot > 1 ? 's' : ''}</small></span></button>` : ''}${groups.map((g, i) => `<button type="button" class="plv-mi${!allLv && g === lvl ? ' on' : ''}" role="menuitem" data-fid="${esc(g.f.id)}" style="--fc:${colOf(g, i)}">${plvIc('folder')}<span><b>${esc(g.f.name)}</b><small>${nOf(g)} plan${nOf(g) > 1 ? 's' : ''}</small></span>${badge(g)}</button>`).join('')}</div>`
      + `<div class="plv-cat"></div>`;
    box.before(bar);
    // 1.0.402 (maquette du propriétaire) : Plans en radial — au centre « Projet · Plans », autour les NIVEAUX en tuiles 3D
    // (couleur du niveau, nombre de plans) ; toucher un niveau l'ouvre avec ses plans, toucher le centre = tous les niveaux.
    // 1.0.403 : toujours affiché (dès 1 niveau) ; au-delà de 11 niveaux, une tuile « + N » ouvre la liste complète des niveaux.
    // Niveau choisi → radial des LOTS de ce niveau (centre = le niveau, toucher un lot = ses plans juste en dessous).
    const SHOW_PLAN_RADIAL = false;   // 1.0.405 : graphique radial des Plans retiré de l'écran (demande du propriétaire)
    const goTop = () => renderPlans(root).then(() => { const r2 = root.querySelector('.prad'); if (r2) r2.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
    if (!allLv && lvl && lvl.f.id !== '_none' && typeof planLots === 'function') {
      const lvPlans = lvl.plans.concat(...lvl.subs.map(s2 => s2.plans)), lots = (typeof lotsVis === 'function' ? lotsVis(lvl.f, planLots(App.project)) : planLots(App.project)).filter(l => !l.up);
      const kids = l => (typeof lotIdsWithKids === 'function' ? lotIdsWithKids(App.project, l.id) : [l.id]);
      const lg = lots.map(l => ({ f: { id: 'L:' + l.id, name: l.name }, plans: lvPlans.filter(pl => kids(l).includes(pl.lotId)), subs: [], c: l.c, e: l.e })).filter(g => g.plans.length || lots.length <= 12);
      const curSel = (App.lotSel || {})[lvl.f.id], curG = lg.find(g => g.f.id === 'L:' + curSel) || null, lvIdx = groups.indexOf(lvl);
      if (SHOW_PLAN_RADIAL && lg.length) bar.before(planRadial(lg.slice(0, 12), curG, g => g.c || '#4E5B67', g => g.plans.length, fid => {
        if (fid === '__levels') { App.planLevel = '__all'; return goTop(); }
        App.lotSel = App.lotSel || {}; App.lotSel[lvl.f.id] = fid === '__lv' || (curG && curG.f.id === fid) ? '__all' : fid.slice(2); goTop();
      }, { kicker: 'NIVEAU', title: lvl.f.name, color: colOf(lvl, lvIdx), coreId: '__levels', coreLabel: 'Revenir aux niveaux', back: curG ? ['__lv', 'Tous les lots de ' + lvl.f.name] : ['__levels', 'Tous les niveaux'], hint: '' }));
    } else {
      const many = groups.length > 12, shown = many ? groups.slice(0, 11) : groups, more = many ? { f: { id: '__more', name: '+ ' + (groups.length - 11) + ' niveaux' }, plans: groups.slice(11).flatMap(g => g.plans.concat(...g.subs.map(s2 => s2.plans))), subs: [] } : null;
      if (SHOW_PLAN_RADIAL) bar.before(planRadial(more ? shown.concat(more) : shown, null, (g, i) => g.f.id === '__more' ? '#4E5B67' : colOf(g, i), nOf, fid => {
        if (fid === '__more') { const c = bar.querySelector('.plv-cur'); if (c) c.click(); return; }
        App.planLevel = fid; App.planFold = App.planFold || {}; if (fid !== '__all') App.planFold[fid] = false; goTop(); }, { hint: 'Touchez un niveau : ses lots s’affichent' }));
    }
    plvCat = bar.querySelector('.plv-cat');
    const cur = bar.querySelector('.plv-cur'), menu = bar.querySelector('.plv-menu');
    const closeMenu = () => { menu.hidden = true; cur.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', outside, true); };
    const outside = e => { if (!bar.querySelector('.plv-sel').contains(e.target) && !menu.contains(e.target)) closeMenu(); };
    plvClose = closeMenu;   // 1.0.371 : accordéon — ouvrir « Types » referme « Niveau » (et inversement)
    cur.onclick = () => { const show = menu.hidden; if (show) { const t = plvCat && plvCat.querySelector('.lot-tacc'); if (t) t.open = false; } menu.hidden = !show; cur.setAttribute('aria-expanded', String(show)); if (show) document.addEventListener('pointerdown', outside, true); else document.removeEventListener('pointerdown', outside, true); };
    bar.querySelectorAll('.plv-mi').forEach(b => { b.onclick = () => { document.removeEventListener('pointerdown', outside, true); const prevSel = App.planLevel === '__all' ? '' : lotSelOf(App.planLevel); App.planLevel = b.dataset.fid; App.planFold[b.dataset.fid] = false; if (prevSel && !String(prevSel).startsWith('T:')) { App.lotSel = App.lotSel || {}; App.lotSel[b.dataset.fid] = prevSel; }   /* 1.0.376 : le lot choisi suit d'un niveau à l'autre (lotSelDefault le remplace par « Tous » s'il n'existe pas dans ce niveau) */ renderPlans(root); }; });
    bar.querySelector('.plv-add').onclick = () => newFolder(root, null);
    { const mb = bar.querySelector('.plv-more'); if (mb) mb.onclick = () => folderMenu(lvl.f, root); }
    const fold = bar.querySelector('.plv-fold');
    if (allLv) fold.hidden = true;
    box.classList.toggle('plv-folded', folded); fold.classList.toggle('on', folded);
    fold.onclick = () => { const now = !App.planFold[lvl.f.id]; App.planFold[lvl.f.id] = now; box.classList.toggle('plv-folded', now); fold.classList.toggle('on', now); fold.setAttribute('aria-expanded', String(!now)); fold.setAttribute('aria-label', now ? 'Déplier le niveau' : 'Replier le niveau'); };
    $('[data-a=fold]')?.remove();
  }
  for (let { f, plans: ps, subs } of groups) {
    if (lvl && !allLv && f !== lvl.f) continue;
    // v1.0.99 : titre centré entre les groupes ; « Sans type » pour les niveaux sans type (si d'autres en ont un)
    // v1.0.100 : le type s'affiche dans la carte du niveau (plus de titres entre les groupes)
    // v1.0.85 : un sous-dossier créé dans un lot n'apparaît que dans ce lot (sans lot = partout)
    if (f.id !== '_none' && String((App.lotSel || {})[f.id] || '').startsWith('T:')) App.lotSel[f.id] = '__all';   // 1.0.398 : plus de filtre par type
    if (f.id !== '_none') { const cl = lotSelDefault(f, ps.concat(...subs.map(s => s.plans))); subs = subs.filter(s => !s.f.lotId || s.f.lotId === cl); }
    const open = q || lvl ? true : App.openFolders[f.id];
    const card = document.createElement('div');
    const fc = FOLDER_COLORS.find(x => x.k === f.color) || FOLDER_COLORS[0];
    const nAll = ps.length + subs.reduce((a, s) => a + s.plans.length, 0);
    card.className = 'card fcard' + (open ? ' open' : '') + (lvl && !allLv ? ' lvl-only' : '') + (allLv ? ' lvl-all' : ''); card.dataset.fid = f.id; card.style.setProperty('--fc', fc.c);
    card.innerHTML = `<div class="folder-head ${f.color ? '' : 'th-fold'}" style="${f.color || !document.documentElement.classList.contains('glass') ? `background:${fc.c}` : ''}"><span class="fh-ic">📁</span>
      <div class="grow"><div class="title">${esc(f.name)}${f.disc ? ` <span class="disc-tag">${esc(discLabel(f))}</span>` : ''}</div><div class="sub">${subs.length ? `${subs.length} dossier${subs.length > 1 ? 's' : ''} · ` : ''}${nAll} plan${nAll > 1 ? 's' : ''}</div></div>
      ${f.id !== '_none' ? `<button class="iconbtn" data-more>${icon('more')}</button>` : ''}
      <span class="fh-chev" style="transform:rotate(${open ? 180 : 0}deg)">${icon('chevdown')}</span></div>
      ${open ? `<div class="fbody">${subs.length ? '<div class="subfs"></div>' : ''}${ps.length || !subs.length ? gridHTML() : ''}${f.id !== '_none' && !q ? `<div class="fb-actions">${subs.length ? `<button class="fb-btn" data-a="addplan">${icon('plus')} Plan ici</button>` : ''}<button class="fb-btn" data-a="addsub">${icon('folder')} Sous-dossier</button></div>` : ''}</div>` : ''}`;
    box.appendChild(card);
    ($('.folder-head', card)||{}).onclick = (e) => {
      if (lvl || e.target.closest('[data-more]')) return;
      App.openFolders[f.id] = !open; renderPlans(root);
    };
    const more = $('[data-more]', card);
    if (more) more.onclick = () => folderMenu(f, root);
    if (!open) continue;
    if (f.id !== '_none' && !q && typeof lotBarInto === 'function') lotBarInto(card, f, ps.concat(...subs.map(s => s.plans)), root);
    { const tacc = card.querySelector('.lot-tacc'); if (tacc) tacc.remove(); }   // 1.0.398 : « Types » retiré de l'écran Plans (demande du propriétaire) — seuls les lots restent
    const lotF = f.id !== '_none' ? f : null;
    const grid = $('.fbody > .plan-grid, .fbody > .plan-rows', card);
    if (grid) fillPlans(grid, ps, f, lotF);
    const sb = $('[data-a=addsub]', card); if (sb) sb.onclick = () => { const cl = f.id !== '_none' ? lotSelDefault(f, ps.concat(...subs.map(s => s.plans))) : null; newFolder(root, f, cl); };
    const ap = $('[data-a=addplan]', card); if (ap) ap.onclick = async () => { const sel = lotSelOf(f.id); App.newPlanLot = sel && sel !== '__none' && sel !== '__all' && !sel.startsWith('T:') ? sel : null; try { await addPlanTo(f.id, folders, root); } finally { App.newPlanLot = null; } };   // « Plan ici » : même lot que le niveau ouvert
    const sbox = $('.subfs', card);
    for (const { f: sf, plans: sps } of subs) {
      const sopen = q ? true : App.openFolders[sf.id];
      const el = document.createElement('div');
      el.className = 'subf' + (sopen ? ' open' : ''); el.dataset.fid = sf.id;
      el.innerHTML = `<div class="subf-head"><span class="sf-ic">${icon('folder')}</span>
        <div class="grow"><div class="title">${esc(sf.name)}</div><div class="sub">${sps.length} plan${sps.length > 1 ? 's' : ''}</div></div>
        <button class="iconbtn sm" data-more>${icon('more')}</button>
        <span class="sf-chev" style="transform:rotate(${sopen ? 180 : 0}deg)">${icon('chevdown')}</span></div>
        ${sopen ? gridHTML() : ''}`;
      sbox.appendChild(el);
      ($('.subf-head', el)||{}).onclick = (e) => { if (e.target.closest('[data-more]')) return; App.openFolders[sf.id] = !sopen; renderPlans(root); };
      ($('[data-more]', el)||{}).onclick = () => folderMenu(sf, root);
      if (sopen) fillPlans($('.plan-grid, .plan-rows', el), sps, sf, lotF);
    }
  }
  if (App.keepScrollY != null) { const y = App.keepScrollY; App.keepScrollY = null; App.scrollFolder = null; const c0 = $('#content'); if (c0) { c0.scrollTop = y; requestAnimationFrame(() => { c0.scrollTop = y; }); } }   // v1.0.77 : garder la position quand on choisit un lot
  else if (App.scrollFolder) { const fid = App.scrollFolder; App.scrollFolder = null; const c = box.querySelector(`[data-fid="${fid}"]`); if (c) requestAnimationFrame(() => c.scrollIntoView({ block: 'start', behavior: 'smooth' })); }
  ($('[data-a=fold]')||{}).onclick = () => { groups.forEach(g => { App.openFolders[g.f.id] = !anyOpen; g.subs.forEach(sg => App.openFolders[sg.f.id] = !anyOpen); }); renderPlans(root); };
  ($('[data-a=view]')||{}).onclick = () => { App.planView = App.planView === 'grid' ? 'list' : 'grid'; try { localStorage.setItem('planView', App.planView); } catch (e) {} renderPlans(root); };
  ($('[data-a=recent]')||{}).onclick = async () => {
    const rec = plans.filter(p => p.lastOpened).sort((a, b) => b.lastOpened - a.lastOpened).slice(0, 8);
    if (!rec.length) return toast('Aucun plan ouvert récemment');
    const id = await menu('Plans récents', rec.map(p => ({ label: `${p.name} · ${fmtDateTime(p.lastOpened)}`, icon: 'plans', value: p.id })));
    if (id) openPlanViewer(rec.find(p => p.id === id), planCtx(() => renderPlans(root)));
  };
  const inp = $('.search input', root);
  inp.oninput = () => { App.search = inp.value; clearTimeout(inp._t); inp._t = setTimeout(() => { renderPlans(root).then(() => { const i = $('.search input', root); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }); }, 300); };

  fab(root, async () => {
    const v = await menu('Ajouter', [
      { label: 'Importer un plan (PDF / image / DWG / DXF)', icon: 'plans', value: 'plan' },
      { label: 'Importer depuis Google Drive (lien)', icon: 'drive', value: 'drive' },
      { label: 'Nouveau dossier (niveau)', icon: 'folder', value: 'folder' },
      ...(tops.length ? [{ label: 'Nouveau sous-dossier (dans un niveau)', icon: 'folder', value: 'subfolder' }] : []),
      { label: 'Outils : DWG → PDF / DXF, fusionner, diviser', icon: 'layers', value: 'tools' },
      { label: 'Comparer : deux niveaux · deux indices', icon: 'layers', value: 'lvl' },
    ]);
    if (v === 'lvl') { compareMenu(); return; }
    if (v === 'tools') return planToolsMenu(root);
    if (v === 'folder') newFolder(root, null);
    if (v === 'subfolder') {
      const pidF = await menu('Dans quel niveau ?', tops.map(f => ({ label: f.name, icon: 'folder', value: f.id })));
      if (pidF) newFolder(root, tops.find(f => f.id === pidF));
    }
    if (v === 'plan' || v === 'drive') importPlans(folders, root, v === 'drive');
  });
}

// chemin lisible d'un dossier : « R+3 › Plancher »
function folderPath(f, folders, sep = ' › ') {
  if (!f) return '';
  const par = f.parentId && (folders || []).find(x => x.id === f.parentId);
  return par ? `${par.name}${sep}${f.name}` : f.name;
}
async function newFolder(root, parent, lotId) {
  const pid = App.project.id;
  const r = await formSheet(parent ? `Sous-dossier dans « ${parent.name} »` : 'Nouveau dossier (niveau)', [{ name: 'name', label: parent ? 'Nom du sous-dossier' : 'Nom du dossier / niveau', placeholder: parent ? 'Ex : Plancher, Poteaux + voiles, Coffrage…' : 'Ex : NIV R+3, Sous-sol, Fondations…' }], { okLabel: 'Créer' });
  if (!r || !r.name) return;
  const lotOk = parent && lotId && planLots(App.project).some(l => l.id === lotId) ? lotId : null;   // v1.0.85 : sous-dossier limité au lot choisi
  const f = await DB.put('folders', { projectId: pid, name: r.name.trim(), parentId: parent ? parent.id : null, color: parent ? parent.color : undefined, ...(lotOk ? { lotId: lotOk } : {}) });
  App.openFolders = App.openFolders || {}; App.openFolders[f.id] = true; if (parent) App.openFolders[parent.id] = true;
  App.scrollFolder = f.id;
  await renderPlans(root);
  const v = await menu(`« ${r.name.trim()} » créé ✓`, [{ label: 'Ajouter un plan maintenant', icon: 'plus', value: 'add' }, ...(parent ? [] : [{ label: 'Créer un sous-dossier dedans', icon: 'folder', value: 'sub' }]), { label: 'Plus tard', icon: 'close', value: 'no' }]);
  if (v === 'add') addPlanTo(f.id, await DB.byProject('folders', pid), root);
  if (v === 'sub') newFolder(root, f);
}

async function addPlanTo(folderId, folders, root) {
  const v = await menu('Ajouter un plan', [
    { label: 'Depuis le téléphone (PDF / image)', icon: 'plans', value: 'phone' },
    { label: 'Depuis Google Drive (lien)', icon: 'drive', value: 'drive' },
  ]);
  if (v) return importPlans(folders, root, v === 'drive', folderId);
}

const FOLDER_COLORS = [
  { k: 'nuit', l: 'Bleu nuit', c: '#24344d' }, { k: 'ardoise', l: 'Ardoise', c: '#3a4452' }, { k: 'pin', l: 'Vert sapin', c: '#24493d' },
  { k: 'petrole', l: 'Bleu pétrole', c: '#1f4750' }, { k: 'bordeaux', l: 'Bordeaux', c: '#5a2a35' }, { k: 'prune', l: 'Prune', c: '#45304f' },
  { k: 'brun', l: 'Brun', c: '#4f3b2b' }, { k: 'olive', l: 'Olive', c: '#434a2c' },
];
async function folderMenu(f, root) {
  const all = await DB.byProject('folders', App.project.id);
  const isSub = !!(f.parentId && all.find(x => x.id === f.parentId)), hasSubs = all.some(x => x.parentId === f.id);
  const tops = all.filter(x => x.id !== f.id && (!x.parentId || !all.find(y => y.id === x.parentId)));
  const v = await menu(folderPath(f, all), [{ label: 'Ajouter un plan ici', icon: 'plus', value: 'add' },
    ...(typeof avCompareAnyPlans === 'function' ? [{ label: '⇄ Comparer deux plans', icon: 'swap', value: 'cmp' }] : []),
    ...(isSub ? [] : [{ label: 'Nouveau sous-dossier', icon: 'folder', value: 'sub' }]),
    { label: 'Renommer', icon: 'edit', value: 'rename' },
    ...(hasSubs ? [] : [{ label: isSub ? 'Déplacer vers un autre niveau…' : 'Mettre dans un niveau…', icon: 'layers', value: 'move' }]),
    ...(isSub ? [] : [{ label: 'Couleur', icon: 'fill', value: 'color' }]),
    ...(isSub ? [] : [{ label: 'Type de niveau' + (f.disc ? ' · ' + discLabel(f) : ''), icon: 'layers', value: 'disc' }]),
    { label: 'Supprimer le dossier', icon: 'trash', danger: true, value: 'del' }]);
  if (v === 'add') { App.openFolders[f.id] = true; if (f.parentId) App.openFolders[f.parentId] = true; return addPlanTo(f.id, all, root); }
  if (v === 'cmp') return avCompareAnyPlans(App.project, f.id);
  if (v === 'sub') return newFolder(root, f);
  if (v === 'move') {
    const to = await menu('Déplacer vers', [...(isSub ? [{ label: 'Dossier principal (niveau)', icon: 'folder', value: '_top' }] : []), ...tops.filter(x => x.id !== f.parentId).map(x => ({ label: x.name, icon: 'folder', value: x.id }))]);
    if (!to) return;
    f.parentId = to === '_top' ? null : to; await DB.put('folders', f);
    if (f.parentId) App.openFolders[f.parentId] = true; App.openFolders[f.id] = true;
    return renderPlans(root);
  }
  if (v === 'disc') {   // v1.0.97 : type de niveau (Architecture, Structure…) ; « Autre » = nom libre
    const k = await menu('Type de niveau', [...DISCIPLINES.map(d => ({ label: d.l, value: d.k, checked: f.disc === d.k })), { label: 'Autre (nom libre)…', value: '_free', checked: f.disc === '_free' }, { label: 'Aucun', value: '', checked: !f.disc }]);
    if (k === null || k === undefined) return;
    if (k === '_free') { const r = await formSheet('Type de niveau', [{ name: 'n', label: 'Nom du type', value: f.discName || '' }]); if (!r || !r.n) return; f.disc = '_free'; f.discName = r.n; }
    else { f.disc = k; f.discName = ''; }
    await DB.put('folders', f); renderPlans(root); return;
  }
  if (v === 'color') {
    const c = await menu('Couleur du dossier', FOLDER_COLORS.map(x => ({ label: x.l, value: x.k, swatch: x.c, checked: (f.color || 'nuit') === x.k })));
    if (c) { f.color = c; await DB.put('folders', f); renderPlans(root); }
  }
  if (v === 'rename') {
    const r = await formSheet('Renommer', [{ name: 'name', label: 'Nom du dossier', value: f.name }]);
    if (r && r.name) { f.name = r.name; await DB.put('folders', f); renderPlans(root); }
  }
  if (v === 'del' && await confirmBox(isSub ? `Supprimer le sous-dossier ? (ses plans iront dans « ${all.find(x => x.id === f.parentId).name} »)` : hasSubs ? 'Supprimer le dossier ? (les sous-dossiers deviennent des dossiers principaux, les plans vont dans « Sans dossier »)' : 'Supprimer le dossier ? (les plans iront dans « Sans dossier »)')) {
    const plans = await DB.byProject('plans', App.project.id);
    for (const p of plans.filter(p => p.folderId === f.id)) { p.folderId = isSub ? f.parentId : null; await DB.put('plans', p); }
    for (const x of all.filter(x => x.parentId === f.id)) { x.parentId = null; await DB.put('folders', x); }
    await DB.del('folders', f.id); renderPlans(root);
  }
}

// lot d'un dossier : le sien, sinon celui du dossier parent (un sous-dossier créé dans un lot garde ce lot)
function lotOfFolder(folderId, folders) {
  let x = (folders || []).find(f => f.id === folderId);
  while (x && !x.lotId && x.parentId) x = (folders || []).find(f => f.id === x.parentId);
  return x && x.lotId ? x.lotId : null;
}
async function importPlans(folders, root, fromDrive = false, presetFolder) {
  const pid = App.project.id;
  let folderId = presetFolder === undefined ? null : presetFolder;
  if (presetFolder === undefined && folders.length) {
    const fl = folders.map(f => ({ f, l: folderPath(f, folders) })).sort((a, b) => a.l.localeCompare(b.l, 'fr', { numeric: true }));
    folderId = await menu('Dans quel dossier ?', [...fl.map(({ f, l }) => ({ label: l, icon: 'folder', value: f.id })), { label: 'Sans dossier', icon: 'plans', value: '_none' }]);
    if (!folderId) return;
    if (folderId === '_none') folderId = null;
  }
  let files = [];
  if (fromDrive) {
    const r = await formSheet('Plan depuis Google Drive', [
      { name: 'url', label: 'Coller le lien du fichier (PDF ou image)', type: 'url', placeholder: 'https://drive.google.com/file/d/…' },
    ], { okLabel: 'Importer' });
    if (!r || !r.url) return;
    const ld0 = loading('Téléchargement depuis Drive…');
    try { files = [await downloadFromDrive(r.url)]; }
    catch (e) { ld0.close(); return alertBox(e.message); }
    ld0.close();
  } else {
    files = await pickFiles({ accept: '*/*', multiple: true });   // tout accepter : sinon Android grise les .dwg / .dxf
    const bad = files.filter(f => !/\.(pdf|dwg|dxf|jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(f.name) && !/^image\/|pdf/.test(f.type || ''));
    if (bad.length) { toast(`Ignoré : ${bad.map(f => f.name).join(', ')} (PDF, image, DWG ou DXF)`); files = files.filter(f => !bad.includes(f)); }
  }
  if (!files.length) return;
  // v1.1 : sans le lot ouvert (ex. « Ajouter un plan » depuis un sous-dossier), le plan prend le lot du dossier au lieu de rester sans lot
  const defLot = App.newPlanLot || lotOfFolder(folderId, folders) || null;
  const ld = loading('Import du plan…');
  try {
    for (const file of files) {
      const base = file.name.replace(/\.[^.]+$/, '');
      if (/\.(dwg|dxf)$/i.test(file.name)) {   // AutoCAD : DXF affiché comme plan (le DWG est expliqué)
        for (const im of await fileToPlanImages(file, pid, ld)) await DB.put('plans', { projectId: pid, folderId, lotId: defLot, fileId: im.fileId, dxfFileId: im.dxfFileId, dwgFileId: im.dwgFileId || null, w: im.w, h: im.h, name: im.name, annotations: [], indice: 'A' });
        continue;
      }
      if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf' && !isRasterImage(file)) { await alertBox(`Format non pris en charge : ${file.name}`); continue; }
      if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
        const pages = await pdfToImages(file, 5000, (p, n) => ld.set(`Conversion PDF… page ${p}/${n}`));
        // on garde le PDF original pour un affichage net quand on zoome
        const src = await DB.put('files', { projectId: pid, blob: file, mime: 'application/pdf', role: 'plansrc', name: file.name });
        for (const pg of pages) {
          const f = await DB.put('files', { projectId: pid, blob: pg.blob, mime: 'image/jpeg', role: 'plan', w: pg.w, h: pg.h, name: file.name });
          await DB.put('plans', { projectId: pid, folderId, lotId: defLot, fileId: f.id, pdfFileId: src.id, pdfPage: pg.page, w: pg.w, h: pg.h, name: pages.length > 1 ? `${base} - p${pg.page}` : base, annotations: [] });
        }
      } else {
        const f = await saveImageFile(pid, file, 'plan');
        await DB.put('plans', { projectId: pid, folderId, lotId: defLot, fileId: f.id, w: f.w, h: f.h, name: base, annotations: [] });
      }
    }
    if (folderId) { App.openFolders[folderId] = true; const fo = folders.find(x => x.id === folderId); if (fo && fo.parentId) App.openFolders[fo.parentId] = true; } else App.openFolders._none = true;
    toast('Plan importé ✓');
  } catch (e) {
    console.error(e); toast('Erreur d\'import : ' + e.message);
  } finally { ld.close(); renderPlans(root); }
}

function planCtx(onClose) {
  return {
    onClose,
    openTask: (t) => openTaskDetail(t),
    createTask: async (pos) => { const t = await newTask(pos); return openTaskDetail(t); },
    openLink: (l) => openLinkDetail(l),
  };
}

// ---------- Lien / élément d'ouvrage ----------
function fileKind(f) {
  const n = (f && (f.name || '')).toLowerCase(), m = (f && f.mime) || '';
  if (n.endsWith('.dwg') || n.endsWith('.dxf') || /dwg|dxf|acad/.test(m)) return 'cad';
  if (m.startsWith('image/')) return 'image';
  if (m === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
  if (n.endsWith('.dwg') || n.endsWith('.dxf')) return 'cad';
  return 'other';
}
async function openFileRecord(f, title) {
  const k = fileKind(f);
  if (k === 'image') return showImage(BlobURL.get(f.id, f.blob), title);
  if (k === 'pdf') return showPdf(f.blob, title);
  return openExternal(f);
}
// Ouvre un fichier (DWG/DXF…) avec une autre application du téléphone (AutoCAD, DWG FastView…)
async function openExternal(f) {
  const P = window.Capacitor?.Plugins || {};
  if (!P.Filesystem) { const u = URL.createObjectURL(f.blob); const a = document.createElement('a'); a.href = u; a.download = f.name || 'fichier'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); toast('Fichier téléchargé — ouvrez-le avec AutoCAD'); return; }
  const name = (f.name || 'fichier').replace(/[^\w.\- ]+/g, '_');
  const ext = name.split('.').pop().toLowerCase();
  const mime = { dwg: 'application/acad', dxf: 'application/dxf', pdf: 'application/pdf' }[ext] || f.mime || 'application/octet-stream';
  const ld = loading('Ouverture…');
  try {
    const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(f.blob); });
    await P.Filesystem.writeFile({ path: name, data: b64, directory: 'CACHE' });
    const { uri } = await P.Filesystem.getUri({ path: name, directory: 'CACHE' });
    ld.close();
    if (P.FileOpener) {
      try { await P.FileOpener.open({ filePath: uri, contentType: mime, openWithDefault: false }); return; } catch (e) { console.warn(e); }
    }
    if (P.Share) { await P.Share.share({ title: name, files: [uri], dialogTitle: 'Ouvrir avec…' }); return; }
    toast('Aucune application pour ouvrir ce fichier');
  } catch (e) {
    ld.close();
    if (!/cancel/i.test(String(e?.message))) alertBox(ext === 'dwg' || ext === 'dxf'
      ? 'Installez une application AutoCAD (ex : AutoCAD, DWG FastView) pour ouvrir ce fichier.' : 'Impossible d\'ouvrir : ' + (e.message || e));
  }
}

// tableau de la fiche d'un point d'intérêt : état, dates, retard, arrêt client, documents
function localTableHTML(link) {
  const fd = (iso) => iso ? String(iso).split('-').reverse().join('/') : '—';
  const al = pointAlert(link);
  const sc = (k) => pillColor(k);
  const lt = ptLate(link);
  const st = link.finished ? ['Terminé', sc('done')] : link.endReq ? ['Demande de fin du propriétaire', sc('purple')] : link.hold ? ['Attente client (arrêt)', sc('client')] : lt && lt.al === 'red' ? [`Retard : échéance du maître d'ouvrage dépassée de ${lt.days} j${link.started ? ' (démarré, pas terminé)' : ''}`, sc('red')] : lt ? [`Retard ${lt.kind} : ${lt.days} j${link.started ? ' (démarré, pas terminé)' : ''}`, sc('co')] : link.started ? ['Démarré', sc('blue')] : !link.due && !link.dueCo && !link.start ? ['Sans échéance', sc('grey')] : al === 'green' ? [`Échéance dans moins de ${ptAlertDays()} jours`, sc('green')] : ['Pas encore démarré', sc('grey')];
  let late = '—';
  if (link.due && !link.finished) { const d = ptDueDays(link); late = d < 0 ? `<b style="color:${sc('red')}">${-d} j de retard</b>` : `Reste ${d} j`; }
  const ht = holdTotal(link);
  const hold = link.hold ? `<b style="color:${sc('client')}">En cours depuis le ${fd(link.hold)}</b> · ${ht} j au total` : ht ? `${ht} j cumulés` : '—';
  const last = (link.dueLog || []).slice(-1)[0];
  const rows = [['Statut', `<b style="color:${st[1]}">${st[0]}</b>`], ['Début', fd(link.start)], ['Démarré le', fd(link.started)],
    ['Échéance <small>(maître d\'ouvrage)</small> ✎', `<span data-a="due" style="text-decoration:underline dotted">${fd(link.due)}</span>${last ? `<div class="muted" style="font-size:11px">modifiée le ${fd(last.at)} (avant : ${fd(last.from)})${last.note ? ' · ' + esc(last.note) : ''}</div>` : ''}`],
    ['Échéance société', link.dueCo ? fd(link.dueCo) + (link.dueCoTime ? ' ' + link.dueCoTime : '') : '—'],
    ...(ht ? [['Échéance ajustée', fd(dueEff(link))]] : []),
    ['Arrêt client', hold], ['Retard / reste', late],
    ['Retard échéance', lt ? `<b style="color:${sc(lt.al === 'red' ? 'red' : 'co')}">${lt.days} j · ${lt.kind === 'échéance' ? 'maître d\'ouvrage' : lt.kind === 'fin' ? 'fin société' : 'début société'}</b>` : '—'],
    ['Documents', (link.items || []).length]];
  return `<table class="lk-tb">${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table>` + ptFrise(link, fd);
}
// frises : société (début → fin objectif) et maître d'ouvrage (début → échéance), repère « aujourd'hui » et jours de retard
function ptFrise(link, fd) {
  const D = (iso) => iso ? new Date(iso + 'T00:00:00').getTime() : null, day = 864e5, now = D(todayISO());
  const bar = (lab, a, b, col, done) => {
    const A = D(a), B = D(b); if (B == null) return '';
    const s0 = A != null ? A : B - 14 * day, span = Math.max(day, B - s0), pr = Math.max(0, Math.min(1, (now - s0) / span)) * 100, late = !done && now > B ? Math.round((now - B) / day) : 0;
    const left = !done && now <= B ? Math.round((B - now) / day) : 0;
    return `<div class="fr"><div class="fr-h"><b style="color:${col}">${lab}</b><span class="${late ? 'bad' : ''}">${done ? '✓ terminé' : late ? late + ' j de retard' : 'reste ' + left + ' j'}</span></div>
      <div class="fr-b"><i class="fr-f" style="width:${done ? 100 : pr}%;background:${late ? '#dc2626' : col}"></i>${done ? '' : `<u class="fr-t" style="left:${pr}%" title="Aujourd'hui"></u>`}</div>
      <div class="fr-d"><span>${A != null ? fd(a) : '—'}</span><span>${fd(b)}</span></div></div>`;
  };
  const h = bar('Société', link.start, link.dueCo, '#0ea5e9', !!link.finished) + bar('Maître d\'ouvrage', link.start, link.due, '#f97316', !!link.finished);
  return h ? `<div class="fr-w">${h}</div>` : '';
}
// l'échéance est la date demandée par le maître d'ouvrage : on la modifie depuis la fiche, l'historique est gardé
async function editLocalDue(link, save) {
  const r = await formSheet('Échéance (ordre du maître d\'ouvrage)', [
    { name: 'due', label: 'Nouvelle échéance (date)', type: 'date', value: link.due || '' },
    { name: 'dueTime', label: 'Heure limite (optionnel)', type: 'time', value: link.dueTime || '' },
    { name: 'note', label: 'Référence / motif (optionnel)', value: '', placeholder: 'ex : OS n°4, demande du maître d\'ouvrage' },
  ], { okLabel: 'Enregistrer' });
  if (!r) return false;
  const nd = r.due || null, nt = r.dueTime || null;
  if (nd === (link.due || null) && nt === (link.dueTime || null)) return false;
  link.dueTime = nt;
  link.dueLog = [...(link.dueLog || []), { at: todayISO(), from: link.due || null, to: nd, note: r.note || '' }].slice(-20);
  link.due = nd; await save(); if (link.taskId && typeof taskPatchFromPin === 'function') await taskPatchFromPin(link, { ech: nd || '' }); return true;
}
// arrêt / attente du client : le retard n'est plus compté sur nous ; à la reprise les jours d'arrêt repoussent l'échéance
async function toggleLocalHold(link, save) {
  if (link.hold) { link.holdDays = (+link.holdDays || 0) + Math.max(0, -avDaysTo(link.hold)); link.hold = null; toast('Reprise — ' + link.holdDays + ' j d\'arrêt client ajoutés à l\'échéance'); }
  else { link.hold = todayISO(); toast('Attente client : la pastille change de couleur'); }
  await save();
}
function openLinkDetail(link) {
  return new Promise(async (resolve) => {
    const pid = link.projectId;
    if (!link.items) link.items = [];
    let project = await DB.get('projects', pid);
    const openCats = new Set();
    const s = sheet('<div id="lk"></div>', {});
    s.onClose = () => resolve();
    const save = () => DB.put('links', link);
    const cats = () => {
      const list = [...LINK_CATS.filter(c => !c.legacy || link.items.some(i => i.cat === c.key)), ...(project.extraCats || []).map(c => ({ ...c, icon: 'hard', type: 'doc', custom: true }))];
      if (link.items.some(i => i.cat === 'autre')) list.push({ key: 'autre', label: 'Autre', icon: 'file', type: 'doc' });
      return list;
    };

    async function render() {
      const box = $('#lk', s.el);
      const files = {}, plansById = {};
      for (const it of link.items) {
        if (it.fileId && !files[it.fileId]) files[it.fileId] = await DB.get('files', it.fileId);
        if (it.planId && !plansById[it.planId]) {
          const pl = await DB.get('plans', it.planId);
          if (pl) { plansById[pl.id] = pl; files[pl.fileId] = await DB.get('files', pl.fileId); }
        }
      }
      const itemHTML = (it) => {
        const pl = it.kind === 'plan' ? plansById[it.planId] : null;
        const f = pl ? files[pl.fileId] : files[it.fileId];
        const fk = it.kind === 'file' ? fileKind(f) : null;
        const th = it.kind === 'note' ? icon('edit') : it.kind === 'url' ? icon('drive')
          : (fk === 'image' || (it.kind === 'plan' && f)) ? `<img src="${BlobURL.get(f.id, f.blob)}">` : icon(fk === 'cad' ? 'cad' : it.kind === 'plan' ? 'plans' : 'pdf');
        const nm = it.kind === 'note' ? it.text : it.kind === 'plan' ? (it.name || (pl ? pl.name : 'Plan supprimé')) : (it.name || 'Fichier');
        const tag = { url: 'Lien Drive', plan: 'Plan du projet', note: 'Note' }[it.kind] || { pdf: 'PDF', image: 'Image', cad: 'AutoCAD', other: 'Fichier' }[fk];
        return `<div class="lk-item" data-it="${it.id}"><div class="th">${th}</div>
          <div class="grow"><div class="nm">${esc(nm)}</div><div class="meta">${tag} · ${fmtDate(it.date)}</div></div>
          <button class="iconbtn sm" data-m="${it.id}">${icon('more')}</button></div>`;
      };
      const all = cats();
      const filled = all.filter(c => link.items.some(i => i.cat === c.key));
      const empty = all.filter(c => !link.items.some(i => i.cat === c.key));
      const subOf = (it) => {
        const pl = it.kind === 'plan' ? plansById[it.planId] : null, f = pl ? files[pl.fileId] : files[it.fileId];
        const fk = it.kind === 'file' ? fileKind(f) : null;
        return { url: 'Lien Drive', plan: 'Plan du projet', note: 'Note' }[it.kind] || { pdf: 'PDF', image: 'Image', cad: 'AutoCAD', other: 'Fichier' }[fk] || '';
      };
      box.innerHTML = `
        <div class="lk2-band" style="--c:${link.color}">
          <span class="lk2-ic">${pinLook(link).e ? `<span style="font-size:22px">${pinLook(link).e}</span>` : icon('link')}</span>
          <div class="grow"><div class="lk2-name">${esc(link.name)}</div><div class="lk2-sub">${link.items.length ? link.items.length + ' document(s)' : 'Aucun document'}</div></div>
          <button class="iconbtn" data-a="more">${icon('more')}</button>
        </div>
        ${link.kind === 'local' ? localTableHTML(link) + `<div class="lk2-chips" style="margin:0 12px 10px"><button class="lk2-chip" data-a="lphoto"><span>📁 Dossiers photos &amp; ✅ Tâches</span></button></div>` : ''}
        ${link.driveFolder ? `<button class="lk2-drive" data-a="opendf">${icon('drive')}<span class="grow"><b>Dossier Drive</b><small>${esc(link.driveFolderName || 'Ouvrir le dossier')}</small></span>${icon('external')}</button>` : ''}
        ${filled.length ? `<div class="lk2-list">${filled.map(c => {
          const items = link.items.filter(i => i.cat === c.key), one = items.length === 1, open = openCats.has(c.key);
          return `<div class="lk2-cat ${open ? 'open' : ''}" data-c="${c.key}">
            <div class="lk2-row" data-row="${c.key}">
              <span class="lk2-ci">${icon(c.icon)}</span>
              <div class="grow"><div class="lk2-l">${esc(c.label)}</div><div class="lk2-s">${one ? esc((items[0].kind === 'note' ? items[0].text : items[0].name) || '') + ' · ' + subOf(items[0]) : items.length + ' documents'}</div></div>
              ${one ? `<button class="iconbtn sm" data-m="${items[0].id}">${icon('more')}</button>` : `<span class="lk2-n">${items.length}</span><span class="chev">${icon('chevdown')}</span>`}
            </div>
            ${open && !one ? `<div class="lk2-items">${items.map(it => `<div class="lk2-it" data-it="${it.id}"><span class="dot"></span><div class="grow"><div class="nm">${esc((it.kind === 'note' ? it.text : it.name) || 'Document')}</div><div class="mt">${subOf(it)} · ${fmtDate(it.date)}</div></div><button class="iconbtn sm" data-m="${it.id}">${icon('more')}</button></div>`).join('')}
              ${c.legacy ? '' : `<button class="lk2-more" data-add="${c.key}">${icon('plus')} Ajouter dans ${esc(c.label)}</button>`}</div>` : ''}
          </div>`;
        }).join('')}</div>` : (link.kind === 'local' ? '' : `<div class="lk2-empty">Ajoutez le plan de coffrage, de ferraillage ou une coupe pour les ouvrir d'un seul appui.</div>`)}
        ${link.kind === 'local' ? '' : `<div class="lk2-addh">Ajouter</div>
        <div class="lk2-chips">
          ${all.filter(c => !c.legacy).map(c => `<button class="lk2-chip" data-add="${c.key}">${icon(c.icon)}<span>${esc(c.label)}</span></button>`).join('')}
          <button class="lk2-chip" data-a="dfolder">${icon('drive')}<span>${link.driveFolder ? 'Changer le dossier Drive' : 'Dossier Drive'}</span></button>
          <button class="lk2-chip m3" data-a="m3d">${icon('box')}<span>Modèle 3D</span></button>
          <button class="lk2-chip ghost" data-a="newcat">${icon('plus')}<span>Rubrique</span></button>
        </div>`}
        ${empty.some(c => c.custom) ? `<div class="lk2-rmrow">${empty.filter(c => c.custom).map(c => `<button data-rmcat="${c.key}">Retirer « ${esc(c.label)} »</button>`).join('')}</div>` : ''}`;

      const openItem = async (it) => {
        if (it.kind === 'url') {
          // lien Drive : on télécharge une fois, puis le fichier s'ouvre directement dans l'application
          if (driveFileId(it.url) && isNative()) {
            const ld = loading('Ouverture…');
            try {
              const file = await downloadFromDrive(it.url);
              const rec = isRasterImage(file) ? await saveImageFile(pid, file, 'doc', { source: link.name, name: file.name })
                : await DB.put('files', { projectId: pid, blob: file, mime: mimeFromName(file.name, file.type), name: file.name, role: 'doc' });
              it.kind = 'file'; it.fileId = rec.id; files[rec.id] = rec; await save(); ld.close();
              return openFileRecord(rec, it.name);
            } catch (e) { ld.close(); toast(e.message); }
          }
          return openUrl(it.url);
        }
        if (it.kind === 'note') return itemMenu(it);
        if (it.kind === 'plan') { const pl = plansById[it.planId]; if (!pl) return toast('Ce plan a été supprimé'); s.close(); return openPlanViewer(pl, planCtx(() => {})); }
        const f = files[it.fileId]; if (f) openFileRecord(f, it.name); else toast('Fichier en cours de téléchargement…');
      };
      $$('[data-row]', box).forEach(r => r.onclick = (e) => {
        const key = r.dataset.row, items = link.items.filter(i => i.cat === key);
        if (e.target.closest('[data-m]')) return itemMenu(link.items.find(i => i.id === e.target.closest('[data-m]').dataset.m));
        if (items.length === 1) return openItem(items[0]);
        openCats.has(key) ? openCats.delete(key) : openCats.add(key); render();
      });
      $$('.lk2-it', box).forEach(a => a.onclick = (e) => {
        const it = link.items.find(i => i.id === a.dataset.it);
        if (e.target.closest('[data-m]')) return itemMenu(it);
        openItem(it);
      });
      const dueEl = $('[data-a=due]', box); if (dueEl) dueEl.onclick = async () => { if (await editLocalDue(link, save)) render(); };
      const lpb = $('[data-a=lphoto]', box); if (lpb) lpb.onclick = async () => { await openPhotoNote(link, { noForms: true }); render(); };
      const dfb = $('[data-a=dfolder]', box); if (dfb) dfb.onclick = async () => {
        const r = await formSheet('Dossier Google Drive', [{ name: 'url', label: 'Lien du dossier Drive', type: 'url', value: link.driveFolder || '', placeholder: 'https://drive.google.com/drive/folders/…' }, { name: 'name', label: 'Nom (optionnel)', value: link.driveFolderName || '' }], { okLabel: 'Enregistrer' });
        if (!r) return; link.driveFolder = (r.url || '').trim(); link.driveFolderName = r.name || ''; await save(); render();
      };
      const odf = $('[data-a=opendf]', box); if (odf) odf.onclick = () => openUrl(link.driveFolder);
      const m3b = $('[data-a=m3d]', box); if (m3b) m3b.onclick = async () => {
        const pr = await DB.get('projects', pid), mine = (pr.models3d || []).filter(x => x.linkId === link.id);
        let m = null;
        if (mine.length) { const v = await menu('Modèles 3D de cet ouvrage', [...mine.map(x => ({ label: x.name, icon: 'box', value: x.id })), { label: 'Nouveau modèle…', icon: 'plus', value: '__new' }]); if (!v) return; m = v === '__new' ? null : mine.find(x => x.id === v); if (m) return openModel(m); }
        m = await newModelFlow({ name: link.name, linkId: link.id, planId: link.planId }); if (m) openModel(m);
      };
      $$('[data-add]', box).forEach(b => b.onclick = () => addItem(cats().find(c => c.key === b.dataset.add)));
      $$('[data-rmcat]', box).forEach(b => b.onclick = async () => { project.extraCats = (project.extraCats || []).filter(c => c.key !== b.dataset.rmcat); await DB.put('projects', project); render(); });
      ($('[data-a=newcat]', box)||{}).onclick = async () => {
        const existing = new Set(cats().map(c => c.label));
        const v = await menu('Nouvelle rubrique', [...EXTRA_CAT_SUGGEST.filter(x => !existing.has(x)).map(x => ({ label: x, icon: 'hard', value: x })), { label: 'Autre nom…', icon: 'edit', value: '__other' }]);
        let label = v;
        if (v === '__other') { const r = await formSheet('Nouvelle rubrique', [{ name: 'label', label: 'Nom (ex : Plâtrerie, Charpente…)' }], { okLabel: 'Ajouter' }); label = r && r.label; }
        if (!label) return;
        const key = 'x_' + DB.uid();
        project.extraCats = [...(project.extraCats || []), { key, label }];
        await DB.put('projects', project); openCats.add(key); render();
      };
      ($('[data-a=more]', box)||{}).onclick = async () => {
        const isLoc = link.kind === 'local';
        let v = await menu(link.name, isLoc ? [
          { label: 'Renommer', icon: 'edit', value: 'rename' },
          { label: 'Dates et Planning  ›', icon: 'calendar', value: 'g_dates' },
          { label: 'État  ›', icon: 'check', value: 'g_state' },
          { label: 'Lot et niveau', icon: 'layers', value: 'lotniv' },
          { label: 'Couleurs des états (dôme)', icon: 'pin', value: 'pillcol' },
          { label: 'Supprimer l\'élément', icon: 'trash', danger: true, value: 'del' },
        ] : [
          { label: 'Renommer', icon: 'edit', value: 'rename' },
          { label: 'Icône et couleur du pin', icon: 'pin', value: 'look' },
          { label: 'Supprimer l\'élément', icon: 'trash', danger: true, value: 'del' },
        ], { compact: isLoc });
        if (v === 'g_dates') {   // sous-menu : dates, lien avec le Planning
          const linkedT = link.taskId && typeof planData === 'function' ? (planData(project).tasks || []).find(t => t.id === link.taskId) : null;
          v = await menu('Dates et Planning', [
            { label: 'Début · Fin · Échéance', icon: 'calendar', value: 'dates' },
            { label: linkedT ? `Lié au Planning : ${linkedT.nom || 'tâche'} (changer)` : 'Lier à une tâche du Planning', icon: 'gantt', value: 'plan' },
            ...(linkedT ? [{ label: 'Délier du Planning', icon: 'trash', value: 'unplan' }] : []),
          ]);
        } else if (v === 'g_state') {   // sous-menu : état du point
          v = await menu('État', [
            { label: link.started ? 'Démarré ✓ (annuler)' : 'Démarré', icon: 'check', value: 'started' },
            { label: link.hold ? 'Reprise (fin d\'attente client)' : 'Attente client (arrêt)', icon: 'alert', value: 'hold' },
            { label: link.endReq ? 'Retirer la demande de fin' : 'Demande de fin (propriétaire)', icon: 'alert', value: 'endreq' },
            { label: link.finished ? 'Rouvrir' : 'Terminé', icon: 'check', value: 'finished' },
          ]);
        }
        if (v === 'rename') {
          const r = await formSheet('Renommer', [{ name: 'name', label: 'Nom', value: link.name }]);
          if (r && r.name) { link.name = r.name; await save(); render(); }
        }
        if (v === 'lotniv') {
          const r = await formSheet('Lot et niveau du point', [
            { name: 'lot', label: 'Lot', type: 'select', value: link.lotId || '', options: [{ value: '', label: '— (lot du plan)' }, ...avLots(project).map(x => ({ value: x.id, label: x.name }))] },
            { name: 'niv', label: 'Niveau', type: 'select', value: link.nivId || '', options: [{ value: '', label: '—' }, ...(project.avNiveaux || []).map(x => ({ value: x.id, label: x.name }))] }]);
          if (r) { link.lotId = r.lot || null; link.nivId = r.niv || link.nivId || null; await save(); render(); }
        }
        if (v === 'due') { if (await editLocalDue(link, save)) render(); }
        if (v === 'hold') { await toggleLocalHold(link, save); render(); }
        if (v === 'pillcol') { await choosePillColors(() => render()); }
        if (v === 'dates') {   // début, fin (objectif société) et échéance du maître d'ouvrage : la pastille change de couleur selon ces dates
          const lk = !!link.taskId;
          const r = await formSheet('Dates du local', [
            ...(lk ? [{ type: 'info', label: 'Lié au Planning', value: 'Début et Fin viennent de la tâche du Planning ; les modifier ici les modifie aussi dans le Planning.' }] : []),
            { name: 'start', label: 'Début', type: 'date', value: link.start || '' },
            { name: 'dueCo', label: 'Fin (objectif société)', type: 'date', value: link.dueCo || '' },
            { name: 'due', label: 'Échéance (maître d\'ouvrage)', type: 'date', value: link.due || '' },
          ], { okLabel: 'Enregistrer' });
          if (r) {
            const nd = r.due || null;
            if (nd !== (link.due || null)) link.dueLog = [...(link.dueLog || []), { at: todayISO(), from: link.due || null, to: nd, note: '' }].slice(-20);
            link.start = r.start || null; link.dueCo = r.dueCo || null; link.due = nd; link.startTime = link.dueCoTime = link.dueTime = null;
            await save();
            if (lk) await taskPatchFromPin(link, { deb: link.start || '', fin: link.dueCo || '', ech: link.due || '' });
            render();
          }
        }
        if (v === 'plan') {   // lier ce point à une tâche du Planning
          const pr = await DB.get('projects', pid), ts = (typeof planData === 'function' ? planData(pr).tasks : []) || [];
          if (!ts.length) { toast('Aucune tâche dans le Planning'); }
          else {
            const tid = await menu('Tâche du Planning', ts.map(t => ({ label: `${t.nom || 'Tâche'}${t.deb ? ' · ' + t.deb.split('-').reverse().join('/') : ''}`, icon: 'gantt', value: t.id, checked: t.id === link.taskId })));
            if (tid) { await linkPinToTask(link, tid); render(); toast('Lié au Planning : début, fin et avancement suivent la tâche'); }
          }
        }
        if (v === 'unplan') { await unlinkPinFromTask(link); render(); }
        if (v === 'shape') { const sh = await menu('Forme du point', [{ label: 'Gyrophare 3D (dôme)', value: 'beacon', checked: (link.look || 'beacon') === 'beacon' }, { label: 'Panneau avec dates', value: 'board', checked: link.look === 'board' }, { label: 'Rond (sans dates)', value: 'disc', checked: link.look === 'disc' }]); if (sh) { link.look = sh; await save(); render(); } }
        if (v === 'started') { link.started = link.started ? null : todayISO(); await save(); if (link.taskId) await taskPatchFromPin(link, { debR: link.started || '' }); render(); toast(link.started ? 'Démarré ✓ — le signal continue avec le retard jusqu\'à « Terminé »' : 'Démarrage annulé'); }
        if (v === 'endreq') { link.endReq = link.endReq ? null : todayISO(); await save(); render(); toast(link.endReq ? 'Demande de fin envoyée — visible dans les alertes' : 'Demande retirée'); }
        if (v === 'finished') { link.finished = link.finished ? null : todayISO(); link.endReq = null; await save(); if (link.taskId) await taskPatchFromPin(link, link.finished ? { av: '100', finR: link.finished } : { finR: '', av: '90' }); render(); }
        if (v === 'look') { if (await choosePinLook(link)) render(); }
        if (v === 'color') {
          const c = await menu('Couleur', PALETTE.filter(c => c !== '#ffffff').map(c => ({ label: c, value: c, checked: c === link.color })));
          if (c) { link.color = c; await save(); render(); }
        }
        if (v === 'del' && await confirmBox('Supprimer cet élément et tous ses documents ?')) {
          for (const it of link.items) if (it.fileId) await DB.del('files', it.fileId);
          await DB.del('links', link.id); s.close();
        }
      };
    }

    async function itemMenu(it) {
      const f = it.fileId ? await DB.get('files', it.fileId) : null;
      const v = await menu(it.kind === 'note' ? 'Note' : (it.name || 'Document'), [
        ...(it.kind === 'note' ? [{ label: 'Modifier la note', icon: 'edit', value: 'editnote' }] : [{ label: 'Renommer', icon: 'edit', value: 'rename' }]),
        ...(f ? [{ label: 'Ouvrir avec une autre application', icon: 'external', value: 'ext' }] : []),
        ...(it.url ? [{ label: 'Ouvrir le lien Drive', icon: 'drive', value: 'url' }] : []),
        { label: 'Supprimer', icon: 'trash', danger: true, value: 'del' },
      ]);
      if (v === 'rename') { const r = await formSheet('Renommer', [{ name: 'name', label: 'Nom du document', value: it.name || '' }]); if (r && r.name) { it.name = r.name; await save(); } }
      if (v === 'editnote') { const r = await formSheet('Note', [{ name: 'text', label: 'Note', type: 'textarea', value: it.text }]); if (r && r.text) { it.text = r.text; await save(); } }
      if (v === 'ext') openExternal(f);
      if (v === 'url') openUrl(it.url);
      if (v === 'del' && await confirmBox('Supprimer ce document ?')) {
        link.items = link.items.filter(i => i !== it);
        if (it.fileId) await DB.del('files', it.fileId);
        await save();
      }
      render();
    }

    async function askName(def) {
      const r = await formSheet('Nom du document', [{ name: 'name', label: 'Nom (ex : Coffrage poteaux R+2 indice B)', value: def }], { okLabel: 'Enregistrer' });
      return r ? (r.name || def) : null;
    }
    async function storeFile(cat, file, name) {
      let rec;
      if (isRasterImage(file)) rec = await saveImageFile(pid, file, cat.type === 'photo' ? 'photo' : 'doc', { source: link.name, name: file.name });
      else rec = await DB.put('files', { projectId: pid, blob: file, mime: mimeFromName(file.name, file.type), name: file.name, role: 'doc' });
      link.items.push({ id: DB.uid(), cat: cat.key, kind: 'file', fileId: rec.id, name, date: Date.now() });
    }

    async function addItem(cat) {
      openCats.add(cat.key);
      if (cat.type === 'note') {
        const r = await formSheet('Nouvelle note', [{ name: 'text', label: 'Note', type: 'textarea', placeholder: 'Ex : Enrobage insuffisant côté axe C, à reprendre avant coulage' }], { okLabel: 'Ajouter' });
        if (r && r.text) { link.items.push({ id: DB.uid(), cat: cat.key, kind: 'note', text: r.text, date: Date.now() }); await save(); }
        return render();
      }
      const opts = cat.type === 'photo' ? [['cam', 'camera', 'Prendre une photo'], ['gal', 'image', 'Galerie']]
        : cat.type === 'pv' ? [['cam', 'camera', 'Prendre une photo'], ['gal', 'image', 'Galerie'], ['phone', 'phone', 'Fichier du téléphone (PDF…)'], ['drive', 'drive', 'Google Drive (lien)']]
        : [['phone', 'phone', 'Depuis le téléphone (PDF, image, AutoCAD DWG/DXF)'], ['drive', 'drive', 'Depuis Google Drive (lien)'], ['plan', 'plans', 'Lier un plan du projet']];
      const how = await menu(`Ajouter · ${cat.label}`, opts.map(([v, i, l]) => ({ value: v, icon: i, label: l })));
      if (!how) return render();

      if (how === 'plan') {
        const [plans, folders] = await Promise.all([DB.byProject('plans', pid), DB.byProject('folders', pid)]);
        const others = plans.filter(p => p.id !== link.planId);
        if (!others.length) { toast('Importez d\'abord ce plan dans « Plans »'); return render(); }
        const fname = (id) => folderPath(folders.find(f => f.id === id), folders);
        others.sort((a, b) => `${fname(a.folderId) || ''} ${a.name}`.localeCompare(`${fname(b.folderId) || ''} ${b.name}`, 'fr', { numeric: true }));
        const planId = await menu('Choisir le plan', others.map(p => ({ label: (fname(p.folderId) ? fname(p.folderId) + ' / ' : '') + p.name, icon: 'plans', value: p.id })));
        if (!planId) return render();
        const name = await askName(others.find(p => p.id === planId).name);
        if (name === null) return render();
        link.items.push({ id: DB.uid(), cat: cat.key, kind: 'plan', planId, name, date: Date.now() }); await save();
        return render();
      }
      if (how === 'drive') {
        const r = await formSheet('Google Drive', [
          { name: 'url', label: 'Coller le lien du fichier', type: 'url', placeholder: 'https://drive.google.com/file/d/…' },
          { name: 'name', label: 'Nom du document', placeholder: cat.label },
        ], { okLabel: 'Ajouter' });
        if (!r || !r.url) return render();
        if (driveFileId(r.url) && isNative()) {
          const ld = loading('Téléchargement depuis Drive…');
          try {
            const file = await downloadFromDrive(r.url);
            await storeFile(cat, file, r.name || file.name.replace(/\.[^.]+$/, ''));
            link.items[link.items.length - 1].url = r.url;
            await save(); toast('Fichier Drive enregistré ✓'); ld.close(); return render();
          } catch (e) { ld.close(); toast(e.message); }
        }
        link.items.push({ id: DB.uid(), cat: cat.key, kind: 'url', url: r.url, name: r.name || cat.label, date: Date.now() }); await save();
        return render();
      }
      const accept = how === 'phone' ? '*/*' : 'image/*';
      const files = await pickFiles({ accept, multiple: how !== 'cam', capture: how === 'cam' });
      if (!files.length) return render();
      for (const file of files) {
        const def = file.name.replace(/\.[^.]+$/, '');
        const name = cat.type === 'photo' || how === 'cam' ? def : await askName(def);
        if (name === null) continue;
        const ld = loading('Enregistrement…');
        try { await storeFile(cat, file, name); } finally { ld.close(); }
      }
      await save(); render();
    }
    render();
  });
}

// ---------- Tâches ----------
async function newTask(extra = {}) {
  const tasks = await DB.byProject('tasks', App.project.id);
  const num = tasks.reduce((m, t) => Math.max(m, t.num || 0), 0) + 1;
  return DB.put('tasks', { projectId: App.project.id, num, kind: 'reserve', companyId: App.companyFilter && !['all', 'none'].includes(App.companyFilter) ? App.companyFilter : '', title: '', status: 'open', priority: 2, assignee: '', category: '', due: '', description: '', photoIds: [], log: [{ t: Date.now(), msg: 'Créée' }], ...extra });
}

async function renderTasks(root) {
  const pid = App.project.id; const p = App.project;
  root.classList.toggle('qv-work', QualityReceptions.glass(p));
  const [tasks, plans] = await Promise.all([DB.byProject('tasks', pid), DB.byProject('plans', pid)]);
  const planName = (id) => (plans.find(x => x.id === id) || {}).name || '';
  const q = App.search.toLowerCase();
  const comps = p.companies || [];
  const byCo = (t) => App.companyFilter === 'all' || (App.companyFilter === 'none' ? !t.companyId : t.companyId === App.companyFilter);
  const bySt = (t, k) => k === 'all' || (k === 'late' ? isLate(t) : k === 'toLift' ? !isLifted(t) : k === 'lifted' ? isLifted(t) : t.status === k);
  const base = tasks.filter(byCo);
  const list = base.filter(t => bySt(t, App.taskFilter) &&
    (!q || fuzzyHas(`${t.num} ${t.title} ${t.assignee} ${t.category} ${(companyOf(p, t.companyId) || {}).name || ''}`, q)))
    .sort((a, b) => (isLate(b) - isLate(a)) || b.num - a.num);
  const stChips = [['all', 'Toutes'], ['late', 'En retard'], ...Object.entries(STATUS).map(([k, v]) => [k, v.label])];
  if (!stChips.find(c => c[0] === App.taskFilter)) stChips.splice(1, 0, [App.taskFilter, { toLift: 'À lever', lifted: 'Levées' }[App.taskFilter] || App.taskFilter]);
  root.innerHTML = `
    <div class="pagehead"><h2>Réserves / Tâches</h2><p>${base.length} élément(s)${App.companyFilter !== 'all' ? ' · ' + esc(App.companyFilter === 'none' ? 'Sans entreprise' : (companyOf(p, App.companyFilter) || {}).name || '') : ''}</p></div>
    <div class="search">${icon('search')}<input placeholder="Rechercher" value="${esc(App.search)}"></div>
    ${comps.length ? `<div class="chips">${[['all', 'Toutes entreprises', '#5b8def'], ...comps.map(c => [c.id, c.name, c.color]), ['none', 'Sans entreprise', '#64748b']].map(([k, l, col]) =>
      `<button class="chip ${App.companyFilter === k ? 'on' : ''}" data-co="${k}" ${App.companyFilter === k ? `style="background:${col};border-color:${col}"` : ''}>${k !== 'all' ? `<span class="dot" style="background:${col};width:9px;height:9px;margin-right:5px"></span>` : ''}${esc(l)}</button>`).join('')}</div>` : ''}
    <div class="chips" style="padding-top:0">${stChips.map(([k, l]) =>
      `<button class="chip ${App.taskFilter === k ? 'on' : ''}" data-f="${k}">${l} (${base.filter(t => bySt(t, k)).length})</button>`).join('')}</div>
    <div style="padding:0 16px 10px"><button class="btn ghost small" data-a="pdf">${icon('report')} Rapport PDF</button></div>
    ${list.length ? `<div class="list">${list.map(t => { const c = companyOf(p, t.companyId); const late = isLate(t); return `
      <div class="row" data-id="${t.id}"><span class="tasknum" style="background:${STATUS[t.status].color}">${t.num}</span>
        <div class="grow"><div class="title">${esc(t.title || 'Sans titre')}</div>
        <div class="sub">${c ? `<span class="dot" style="background:${c.color};width:8px;height:8px"></span> ${esc(c.name)} · ` : ''}${[KINDS[t.kind || 'reserve'], planName(t.planId) && '📍 ' + planName(t.planId), t.due && '⏰ ' + fmtDate(t.due)].filter(Boolean).map(esc).join(' · ')}</div></div>
        ${late ? `<span class="late-badge">Retard</span>` : `<span style="color:${['', '#ef4444', '#f59e0b', '#9aa3b2'][t.priority || 2]};font-weight:700;font-size:13px">P${t.priority || 2}</span>`}</div>`; }).join('')}</div>`
    : `<div class="empty">Rien ici.<br>Créez une réserve avec <b>+</b> ou placez un pin sur un plan.</div>`}`;
  $$('[data-f]', root).forEach(b => b.onclick = () => { App.taskFilter = b.dataset.f; renderTasks(root); });
  $$('[data-co]', root).forEach(b => b.onclick = () => { App.companyFilter = b.dataset.co; renderTasks(root); });
  ($('[data-a=pdf]', root)||{}).onclick = () => reservesReportDialog({ company: App.companyFilter });
  $$('.row[data-id]', root).forEach(r => r.onclick = async () => { await openTaskDetail(tasks.find(t => t.id === r.dataset.id)); renderTasks(root); });
  const inp = $('.search input', root);
  inp.oninput = () => { App.search = inp.value; clearTimeout(inp._t); inp._t = setTimeout(() => renderTasks(root).then(() => { const i = $('.search input', root); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }), 300); };
  fab(root, async () => { const t = await newTask(); await openTaskDetail(t); renderTasks(root); });
}

function openTaskDetail(task) {
  return new Promise(async (resolve) => {
    const pid = task.projectId;
    let project = await DB.get('projects', pid);
    const team = (project.team || []).map(m => m.name);
    const plan = task.planId ? await DB.get('plans', task.planId) : null;
    if (!task.kind) task.kind = 'reserve';
    const el = document.createElement('div');
    el.className = 'fullpage';
    document.body.appendChild(el);
    const done = () => { el.remove(); resolve(); };
    const unBack = pushBack(async () => { await flush(); done(); });

    let saveT;
    const save = () => { clearTimeout(saveT); saveT = setTimeout(() => DB.put('tasks', task), 400); };
    const flush = async () => { clearTimeout(saveT); if (!task.title) task.title = 'Nouvelle tâche'; await DB.put('tasks', task); };
    const log = (msg) => { task.log = task.log || []; task.log.push({ t: Date.now(), msg }); };

    async function render() {
      const photos = await loadFiles(task.photoIds);
      el.innerHTML = `
        <div class="topbar">
          <button class="iconbtn" data-a="back">${icon('back')}</button>
          <span class="tasknum" style="background:${STATUS[task.status].color};margin-left:6px">${task.num}</span>
          <h1>${KINDS[task.kind]} #${task.num}</h1>
          <button class="iconbtn" data-a="share">${icon('share')}</button>
          <button class="iconbtn" data-a="more">${icon('more')}</button>
        </div>
        <div class="content"><div class="form" style="padding-top:16px">
          <div class="fld">Type<div class="seg seg3">${Object.entries(KINDS).map(([k, l]) => `<button data-kind="${k}" class="${task.kind === k ? 'on' : ''}" style="${task.kind === k ? 'background:var(--accent)' : ''}">${l}</button>`).join('')}</div></div>
          <label>Titre<input name="title" value="${esc(task.title)}" placeholder="Ex : Reprise enrobage poteau P12"></label>
          <label>Entreprise (lot)<select name="_company"><option value="">— Aucune —</option>${(project.companies || []).map(c => `<option value="${c.id}" ${task.companyId === c.id ? 'selected' : ''}>${esc(c.name)} · ${esc(c.lot)}</option>`).join('')}<option value="__new">+ Nouvelle entreprise…</option></select></label>
          <div class="fld">Statut<div class="seg">${Object.entries(STATUS).map(([k, v]) => `<button data-st="${k}" class="${task.status === k ? 'on' : ''}" style="${task.status === k ? `background:${v.color}` : ''}">${v.label}</button>`).join('')}</div></div>
          <div class="fld">Priorité<div class="seg seg3">${[1, 2, 3].map(p => `<button data-pr="${p}" class="${task.priority === p ? 'on' : ''}" style="${task.priority === p ? `background:${['', '#ef4444', '#f59e0b', '#6b7280'][p]}` : ''}">Priorité ${p}</button>`).join('')}</div></div>
          <div class="kv">
            <label>Responsable<input name="assignee" list="dl-team" value="${esc(task.assignee)}" placeholder="Nom"></label>
            <label>Échéance${isLate(task) ? ' <b style="color:var(--orange)">· en retard</b>' : ''}<input name="due" type="date" value="${esc(task.due)}"></label>
          </div>
          <label>Catégorie<input name="category" list="dl-cat" value="${esc(task.category)}" placeholder="Gros œuvre, Ferraillage…"></label>
          <label>Description<textarea name="description" placeholder="Détails, localisation, axe…">${esc(task.description)}</textarea></label>
          ${plan ? `<button class="btn ghost" data-a="plan">${icon('pin')} Voir sur le plan : ${esc(plan.name)}</button>` : ''}
          <label>Photos</label>${thumbsHTML(photos)}
          <div class="fld">Commentaire<div style="display:flex;gap:8px"><input name="_comment" placeholder="Ajouter un commentaire…"><button class="btn small" data-a="comment">OK</button></div></div>
          <div class="log">${(task.log || []).slice().reverse().map(l => `<div><b>${fmtDateTime(l.t)}</b> — ${esc(l.msg)}</div>`).join('')}</div>
        </div></div>
        <datalist id="dl-team">${team.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        <datalist id="dl-cat">${CATEGORIES.map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;

      ($('[data-a=back]', el)||{}).onclick = async () => { unBack(); await flush(); done(); };
      $$('input[name]:not([name=_comment]), textarea[name]', el).forEach(i => i.oninput = () => { task[i.name] = i.value; save(); });
      $$('[data-kind]', el).forEach(b => b.onclick = (e) => { e.preventDefault(); task.kind = b.dataset.kind; save(); render(); });
      $('[name=_company]', el).onchange = async (e) => {
        if (e.target.value === '__new') {
          const c = await editCompany(project);
          project = await DB.get('projects', pid);
          if (c) { task.companyId = c.id; log(`Entreprise : ${c.name}`); }
          save(); return render();
        }
        const c = companyOf(project, e.target.value);
        task.companyId = e.target.value; log(`Entreprise : ${c ? c.name : 'aucune'}`); save();
      };
      $$('[data-st]', el).forEach(b => b.onclick = (e) => {
        e.preventDefault(); if (task.status === b.dataset.st) return;
        log(`Statut : ${STATUS[task.status].label} → ${STATUS[b.dataset.st].label}`); task.status = b.dataset.st; save(); render();
      });
      $$('[data-pr]', el).forEach(b => b.onclick = (e) => { e.preventDefault(); task.priority = +b.dataset.pr; save(); render(); });
      ($('[data-a=addphoto]', el)||{}).onclick = async (e) => {
        e.preventDefault();
        const recs = await addPhotos(pid, { source: `Tâche #${task.num}` });
        if (recs.length) { task.photoIds.push(...recs.map(r => r.id)); log(`${recs.length} photo(s) ajoutée(s)`); await DB.put('tasks', task); render(); }
      };
      $$('.thumbs .t[data-id]', el).forEach(t => t.onclick = async (e) => {
        const id = t.dataset.id;
        if (e.target.closest('[data-del]')) {
          e.preventDefault();
          if (await confirmBox('Supprimer cette photo ?')) { task.photoIds = task.photoIds.filter(x => x !== id); await DB.del('files', id); await DB.put('tasks', task); render(); }
          return;
        }
        showGallery(photos.map(f => ({ src: BlobURL.get(f.id, f.blob), caption: `Tâche #${task.num}` })), photos.findIndex(p => p.id === id));
      });
      ($('[data-a=comment]', el)||{}).onclick = (e) => {
        e.preventDefault(); const i = $('[name=_comment]', el);
        if (i.value.trim()) { log('💬 ' + i.value.trim()); save(); render(); }
      };
      const pb = $('[data-a=plan]', el);
      if (pb) pb.onclick = async (e) => { e.preventDefault(); await flush(); openPlanViewer(await DB.get('plans', plan.id), planCtx(() => {})); };
      ($('[data-a=share]', el)||{}).onclick = () => shareWhatsApp(
        `*${project.name}*\n${KINDS[task.kind]} #${task.num} : ${task.title}\n` + (companyOf(project, task.companyId) ? `Entreprise : ${companyOf(project, task.companyId).name}\n` : '') + `Statut : ${STATUS[task.status].label} · Priorité ${task.priority}\n` +
        (task.assignee ? `Responsable : ${task.assignee}\n` : '') + (task.due ? `Échéance : ${fmtDate(task.due)}\n` : '') +
        (plan ? `Plan : ${plan.name}\n` : '') + (task.description ? `\n${task.description}` : ''));
      ($('[data-a=more]', el)||{}).onclick = async () => {
        const v = await menu(`Tâche #${task.num}`, [{ label: 'Supprimer la tâche', icon: 'trash', danger: true, value: 'del' }]);
        if (v === 'del' && await confirmBox('Supprimer cette tâche ?')) {
          clearTimeout(saveT);
          for (const id of task.photoIds) await DB.del('files', id);
          await DB.del('tasks', task.id); unBack(); done();
        }
      };
      if (!task.title) setTimeout(() => $('[name=title]', el)?.focus(), 200);
    }
    render();
  });
}

// ---------- Photos ----------
async function renderPhotos(root) {
  const pid = App.project.id;
  const files = (await DB.byProject('files', pid)).filter(f => f.role === 'photo').sort((a, b) => b.createdAt - a.createdAt);
  root.innerHTML = `<div class="pagehead"><h2>Photos</h2><p>${files.length} photo(s)</p></div>
    ${files.length ? `<div class="photo-grid">${files.map(f => `<div class="ph" data-id="${f.id}"><img src="${BlobURL.get(f.id, f.blob)}" loading="lazy">${f.source ? `<span class="tag">${esc(f.source)}</span>` : ''}</div>`).join('')}</div>`
    : `<div class="empty">Aucune photo.<br>Prenez des photos du chantier avec <b>+</b>.</div>`}`;
  $$('.ph', root).forEach(p => p.onclick = () => showGallery(files.map(f => ({ src: BlobURL.get(f.id, f.blob), caption: `${f.source || 'Photo'} · ${fmtDateTime(f.createdAt)}` })), files.findIndex(x => x.id === p.dataset.id)));
  fab(root, async () => { const r = await addPhotos(pid); if (r.length) { toast(`${r.length} photo(s) ajoutée(s)`); renderPhotos(root); } });
}

// ---------- Formulaires (contrôle qualité) ----------
function formStats(f) {
  const n = f.items.length, ok = f.items.filter(i => i.res === 'ok').length, nok = f.items.filter(i => i.res === 'nok').length, na = f.items.filter(i => i.res === 'na').length;
  const answered = ok + nok + na;
  // v1.0.42 : « Réserve » + mesures hors tolérance (PV intelligents)
  const res = f.items.filter(i => i.res === 'res').length, mb = typeof pvMesOk === 'function' ? (f.mes || []).filter(m => pvMesOk(m) === false).length : 0;
  const answered2 = answered + res;
  const status = n && answered2 === n ? (nok || mb ? 'Non conforme' : res ? 'Conforme avec réserves' : 'Conforme') : 'En cours';
  return { n, ok, nok, na, res, mb, answered: answered2, status, color: status === 'Conforme' ? 'var(--green)' : status === 'Non conforme' ? 'var(--red)' : status === 'Conforme avec réserves' ? '#d97706' : 'var(--orange)' };
}
async function renderForms(root) {
  const all = (await DB.byProject('forms', App.project.id)).sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);
  const S = all.map(f => [f, formStats(f)]), flt = App.pvFilt || 'all';
  const cnt = { all: S.length, cours: S.filter(([, s]) => s.status === 'En cours').length, res: S.filter(([, s]) => s.status === 'Conforme avec réserves').length, nc: S.filter(([, s]) => s.status === 'Non conforme').length, ok: S.filter(([, s]) => s.status === 'Conforme').length };
  const keep = S.filter(([, s]) => flt === 'all' || (flt === 'cours' && s.status === 'En cours') || (flt === 'res' && s.status === 'Conforme avec réserves') || (flt === 'nc' && s.status === 'Non conforme') || (flt === 'ok' && s.status === 'Conforme'));
  const lotN = (id) => ((typeof lsLots === 'function' ? lsLots(App.project) : []).find(l => l.id === id) || {}).name;
  root.innerHTML = `<div class="pagehead"><h2>PV & contrôles</h2><p>PV de réception par service : check-list, mesures, verdict, réserves</p></div>
    ${S.length ? `<div class="pv-kpi">${[['all', 'Tous', ''], ['cours', 'En cours', 'b'], ['res', 'Réserves', 'o'], ['nc', 'Non conf.', 'r'], ['ok', 'Conformes', 'g']].map(([k, l, c]) => `<button class="${c} ${flt === k ? 'on' : ''}" data-pf="${k}"><b>${cnt[k]}</b><small>${l}</small></button>`).join('')}</div>` : ''}
    ${keep.length ? `<div class="list">${keep.map(([f, s]) => { const T = typeof pvTpl === 'function' && pvTpl(f.templateId); return `
      <div class="row" data-id="${f.id}"><span class="pv-ic" style="color:${s.color}">${T ? T.e : icon('form')}</span>
        <div class="grow"><div class="title">${f.ref ? `<small class="pv-ref">${esc(f.ref)}</small> ` : ''}${esc(f.title)}</div>
        <div class="sub">${[f.niv, f.location, lotN(f.lotId)].filter(Boolean).map(esc).join(' · ')}${f.niv || f.location ? '<br>' : ''}<span style="color:${s.color};font-weight:600">${s.status}</span> · ${s.answered}/${s.n} · ${fmtDate(f.date)} ${Team.ready() && !ST.isPerso() ? ST.vChip(f) : ''}</div>
        <div class="progress"><div style="width:${s.n ? s.answered / s.n * 100 : 0}%;background:${s.color}"></div></div></div></div>`; }).join('')}</div>`
    : `<div class="empty">${S.length ? 'Aucun PV dans ce filtre.' : 'Aucun PV.<br>Appuyez sur <b>+</b> : les PV de votre service (ferraillage, coffrage, bétonnage, implantation, essais…) sont proposés en premier.'}</div>`}`;
  $$('[data-pf]', root).forEach(b => b.onclick = () => { App.pvFilt = b.dataset.pf; renderForms(root); });
  $$('.row[data-id]', root).forEach(r => r.onclick = async () => { await openFormDetail(all.find(f => f.id === r.dataset.id)); renderForms(root); });
  fab(root, async () => {
    const f = await pvCreate(App.project); if (!f) return;
    await openFormDetail(f); renderForms(root);
  });
}

function openFormDetail(form) {
  if (form && form.v2 && typeof openPvDetail === 'function') return openPvDetail(form);
  return new Promise(async (resolve) => {
    const project = await DB.get('projects', form.projectId);
    const el = document.createElement('div'); el.className = 'fullpage'; document.body.appendChild(el);
    let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => DB.put('forms', form), 400); };
    const finish = async () => { clearTimeout(saveT); await DB.put('forms', form); el.remove(); resolve(); };
    const unBack = pushBack(finish);
    if (!form.photoIds) form.photoIds = [];

    async function render() {
      const s = formStats(form);
      const photos = await loadFiles(form.photoIds);
      el.innerHTML = `
        <div class="topbar"><button class="iconbtn" data-a="back">${icon('back')}</button><h1>${esc(form.title)}</h1>
          <button class="iconbtn" data-a="share">${icon('share')}</button><button class="iconbtn" data-a="more">${icon('more')}</button></div>
        <div class="content"><div class="form" style="padding-top:16px">
          <div style="color:${s.color};font-weight:600">${s.status} · ✔ ${s.ok} · ✘ ${s.nok} · N/A ${s.na}</div>
          ${ST.vBox(form)}
          <label>Localisation (ouvrage / axe / niveau)<input name="location" value="${esc(form.location)}" placeholder="Ex : Poteaux SSL axes C10–C15"></label>
          <div class="kv"><label>Date<input name="date" type="date" value="${esc(form.date)}"></label>
          <label>Contrôlé par<input name="inspector" value="${esc(form.inspector)}"></label></div>
          <label>Entreprise contrôlée<select name="companyId"><option value="">— Aucune —</option>${(project.companies || []).map(c => `<option value="${c.id}" ${form.companyId === c.id ? 'selected' : ''}>${esc(c.name)} · ${esc(c.lot)}</option>`).join('')}</select></label>
          <div>${form.items.map((it, i) => `<div class="check-item" data-i="${i}"><div class="lbl">${i + 1}. ${esc(it.label)}</div>
            <div class="seg seg3">${[['ok', 'Conforme'], ['nok', 'Non conf.'], ['na', 'N/A']].map(([k, l]) => `<button data-r="${k}" class="${it.res === k ? 'on ' + k : ''}">${l}</button>`).join('')}</div>
            ${it.res === 'nok' || it.comment ? `<input data-c value="${esc(it.comment)}" placeholder="Commentaire / réserve">` : ''}</div>`).join('')}</div>
          <button class="btn ghost" data-a="additem">${icon('plus')} Ajouter un point de contrôle</button>
          <label>Observations<textarea name="notes">${esc(form.notes)}</textarea></label>
          <label>Photos</label>${thumbsHTML(photos)}
          <div class="fld">Signature du contrôleur<div class="sigbox" data-sig="sigCtrl"></div></div>
          <div class="fld">Signature de l'entreprise<div class="sigbox" data-sig="sigEnt"></div></div>
          <button class="btn" data-a="pdf">${icon('report')} Générer le PV (PDF)</button>
        </div></div>`;
      ($('[data-a=back]', el)||{}).onclick = () => { unBack(); finish(); };
      $$('input[name], textarea[name], select[name]', el).forEach(i => i.oninput = i.onchange = () => { form[i.name] = i.value; save(); });
      ST.vBind(el, form, async () => { clearTimeout(saveT); await DB.put('forms', form); render(); });
      $$('.sigbox', el).forEach(b => signaturePad(b, form[b.dataset.sig], (v) => { form[b.dataset.sig] = v; save(); }));
      ($('[data-a=pdf]', el)||{}).onclick = async () => { clearTimeout(saveT); await DB.put('forms', form); formPdf(form); };
      $$('.check-item', el).forEach(ci => {
        const it = form.items[+ci.dataset.i];
        $$('[data-r]', ci).forEach(b => b.onclick = () => { it.res = it.res === b.dataset.r ? null : b.dataset.r; save(); render(); });
        const c = $('[data-c]', ci); if (c) c.oninput = () => { it.comment = c.value; save(); };
      });
      ($('[data-a=additem]', el)||{}).onclick = async () => {
        const r = await formSheet('Point de contrôle', [{ name: 'label', label: 'Libellé' }], { okLabel: 'Ajouter' });
        if (r && r.label) { form.items.push({ label: r.label, res: null, comment: '' }); save(); render(); }
      };
      ($('[data-a=addphoto]', el)||{}).onclick = async () => {
        const recs = await addPhotos(form.projectId, { source: form.title });
        if (recs.length) { form.photoIds.push(...recs.map(r => r.id)); save(); render(); }
      };
      $$('.thumbs .t[data-id]', el).forEach(t => t.onclick = async (e) => {
        const id = t.dataset.id;
        if (e.target.closest('[data-del]')) { if (await confirmBox('Supprimer cette photo ?')) { form.photoIds = form.photoIds.filter(x => x !== id); await DB.del('files', id); save(); render(); } return; }
        showGallery(photos.map(f => ({ src: BlobURL.get(f.id, f.blob), caption: form.title })), photos.findIndex(p => p.id === id));
      });
      ($('[data-a=share]', el)||{}).onclick = () => {
        const mark = { ok: '✅', nok: '❌', na: '➖' };
        shareWhatsApp(`*${project.name}*\n*${form.title}*${form.location ? ' — ' + form.location : ''}\nDate : ${fmtDate(form.date)}${form.inspector ? ' · ' + form.inspector : ''}\nRésultat : *${s.status}*\n\n` +
          form.items.map((it, i) => `${mark[it.res] || '⬜'} ${i + 1}. ${it.label}${it.comment ? ' — ' + it.comment : ''}`).join('\n') +
          (form.notes ? `\n\nObservations : ${form.notes}` : ''));
      };
      ($('[data-a=more]', el)||{}).onclick = async () => {
        const v = await menu(form.title, [{ label: 'Générer le PV (PDF)', icon: 'report', value: 'pdf' }, { label: 'Supprimer le formulaire', icon: 'trash', danger: true, value: 'del' }]);
        if (v === 'pdf') { clearTimeout(saveT); await DB.put('forms', form); return formPdf(form); }
        if (v === 'del' && await confirmBox('Supprimer ce formulaire ?')) {
          clearTimeout(saveT); for (const id of form.photoIds) await DB.del('files', id);
          await DB.del('forms', form.id); unBack(); el.remove(); resolve();
        }
      };
    }
    render();
  });
}

// ---------- Rapports journaliers ----------
async function renderReports(root) {
  const reports = (await DB.byProject('reports', App.project.id)).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  root.innerHTML = `<div class="pagehead"><h2>Rapports journaliers</h2><p>Suivi quotidien du chantier</p></div>
    ${reports.length ? `<div class="list">${reports.map(r => `
      <div class="row" data-id="${r.id}"><span class="icon-muted">${icon('calendar')}</span>
        <div class="grow"><div class="title">${fmtDate(r.date)}</div>
        <div class="sub">${[r.weather, r.workers && `${r.workers} ouvriers`, (r.works || '').split('\n')[0]].filter(Boolean).map(esc).join(' · ')}</div></div></div>`).join('')}</div>`
    : `<div class="empty">Aucun rapport.<br>Appuyez sur <b>+</b> pour le rapport d'aujourd'hui.</div>`}`;
  $$('.row[data-id]', root).forEach(r => r.onclick = async () => { await openReportDetail(reports.find(x => x.id === r.dataset.id)); renderReports(root); });
  fab(root, async () => {
    const r = await DB.put('reports', { projectId: App.project.id, date: todayISO(), weather: 'Ensoleillé', temp: '', workers: '', equipment: '', works: '', deliveries: '', issues: '', photoIds: [] });
    await openReportDetail(r); renderReports(root);
  });
}

function openReportDetail(rep) {
  return new Promise(async (resolve) => {
    const project = await DB.get('projects', rep.projectId);
    const el = document.createElement('div'); el.className = 'fullpage'; document.body.appendChild(el);
    let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => DB.put('reports', rep), 400); };
    const finish = async () => { clearTimeout(saveT); await DB.put('reports', rep); el.remove(); resolve(); };
    const unBack = pushBack(finish);
    async function render() {
      const photos = await loadFiles(rep.photoIds);
      el.innerHTML = `
        <div class="topbar"><button class="iconbtn" data-a="back">${icon('back')}</button><h1>Rapport du ${fmtDate(rep.date)}</h1>
          <button class="iconbtn" data-a="share">${icon('share')}</button><button class="iconbtn" data-a="more">${icon('more')}</button></div>
        <div class="content"><div class="form" style="padding-top:16px">
          <div class="kv"><label>Date<input name="date" type="date" value="${esc(rep.date)}"></label>
            <label>Météo<select name="weather">${WEATHER.map(w => `<option ${w === rep.weather ? 'selected' : ''}>${w}</option>`).join('')}</select></label></div>
          <div class="kv"><label>Effectif (ouvriers)<input name="workers" type="number" inputmode="numeric" value="${esc(rep.workers)}"></label>
            <label>Température (°C)<input name="temp" type="number" inputmode="numeric" value="${esc(rep.temp)}"></label></div>
          <label>Engins / matériel<input name="equipment" value="${esc(rep.equipment)}" placeholder="Grue, pompe à béton…"></label>
          <label>Travaux réalisés<textarea name="works" placeholder="- Coulage poteaux SSL axes C10–C15&#10;- Ferraillage voiles V3">${esc(rep.works)}</textarea></label>
          ${typeof avDayText === 'function' && (project.avNiveaux || []).length ? `<button class="btn small ghost" data-a="avday" type="button">📊 Ajouter l'avancement du jour</button>` : ''}
          <label>Livraisons<textarea name="deliveries" style="min-height:60px" placeholder="Béton 24 m³, acier HA12…">${esc(rep.deliveries)}</textarea></label>
          <label>Problèmes / observations<textarea name="issues" style="min-height:60px">${esc(rep.issues)}</textarea></label>
          <label>Photos</label>${thumbsHTML(photos)}
        </div></div>`;
      ($('[data-a=back]', el)||{}).onclick = () => { unBack(); finish(); };
      // v1.0.47 : les saisies d'avancement du jour (lots, %, équipes, effectif) sont reprises dans le rapport
      const avd = $('[data-a=avday]', el); if (avd) avd.onclick = async () => { const t = await avDayText(project, rep.date); if (!t) return toast('Aucune saisie d\'avancement ce jour'); rep.works = (rep.works ? rep.works.trim() + '\n\n' : '') + t;
        const { locaux } = await avData(project); const eff = {}; for (const l of locaux) for (const e of l.journal || []) if (e.d === rep.date && e.eq) eff[e.eq] = Math.max(eff[e.eq] || 0, +e.eff || 0); const n = Object.values(eff).reduce((a, b) => a + b, 0); if (n && !+rep.workers) rep.workers = String(n);
        save(); render(); toast('Avancement du jour ajouté ✓'); };
      $$('[name]', el).forEach(i => i.oninput = i.onchange = () => { rep[i.name] = i.value; save(); if (i.name === 'date') $('h1', el).textContent = 'Rapport du ' + fmtDate(rep.date); });
      ($('[data-a=addphoto]', el)||{}).onclick = async () => {
        const recs = await addPhotos(rep.projectId, { source: 'Rapport ' + fmtDate(rep.date) });
        if (recs.length) { rep.photoIds.push(...recs.map(r => r.id)); save(); render(); }
      };
      $$('.thumbs .t[data-id]', el).forEach(t => t.onclick = async (e) => {
        const id = t.dataset.id;
        if (e.target.closest('[data-del]')) { if (await confirmBox('Supprimer cette photo ?')) { rep.photoIds = rep.photoIds.filter(x => x !== id); await DB.del('files', id); save(); render(); } return; }
        showGallery(photos.map(f => ({ src: BlobURL.get(f.id, f.blob), caption: 'Rapport' })), photos.findIndex(p => p.id === id));
      });
      ($('[data-a=share]', el)||{}).onclick = () => shareWhatsApp(
        `*${project.name}*\n*Rapport journalier du ${fmtDate(rep.date)}*\nMétéo : ${rep.weather}${rep.temp ? ` (${rep.temp}°C)` : ''}\n` +
        (rep.workers ? `Effectif : ${rep.workers} ouvriers\n` : '') + (rep.equipment ? `Engins : ${rep.equipment}\n` : '') +
        (rep.works ? `\n*Travaux réalisés :*\n${rep.works}\n` : '') + (rep.deliveries ? `\n*Livraisons :*\n${rep.deliveries}\n` : '') +
        (rep.issues ? `\n*Problèmes :*\n${rep.issues}` : ''));
      ($('[data-a=more]', el)||{}).onclick = async () => {
        const v = await menu('Rapport', [{ label: 'Rapport PDF', icon: 'report', value: 'pdf' }, { label: 'Supprimer le rapport', icon: 'trash', danger: true, value: 'del' }]);
        if (v === 'pdf') { clearTimeout(saveT); await DB.put('reports', rep); return dailyPdf(rep); }
        if (v === 'del' && await confirmBox('Supprimer ce rapport ?')) {
          clearTimeout(saveT); for (const id of rep.photoIds) await DB.del('files', id);
          await DB.del('reports', rep.id); unBack(); el.remove(); resolve();
        }
      };
    }
    render();
  });
}

// ---------- Équipe ----------
async function renderTeam(root) {
  const p = App.project; p.team = p.team || []; p.companies = p.companies || [];
  const tasks = await DB.byProject('tasks', p.id);
  root.innerHTML = `<div class="pagehead"><h2>Équipe</h2><p>Entreprises (lots) et intervenants</p></div>
    ${Affectations.active() && !Team.sharedOf(p.id) ? '<button class="btn ghost" data-a="affectations">Équipe projet & affectations</button>' : ''}
    <div class="section-label" style="display:flex;align-items:center">Entreprises / lots<button class="btn small ghost" data-a="addco" style="margin-left:auto">${icon('plus')} Ajouter</button></div>
    ${p.companies.length ? `<div class="list">${p.companies.map(c => { const ts = tasks.filter(t => t.companyId === c.id); return `
      <div class="row" data-co="${c.id}"><span class="tasknum" style="background:${c.color}">${esc((c.name || '?')[0].toUpperCase())}</span>
        <div class="grow"><div class="title">${esc(c.name)}</div><div class="sub">${[c.lot, c.contact].filter(Boolean).map(esc).join(' · ')}</div></div>
        <span class="sub" style="color:var(--muted)">${ts.filter(t => !isLifted(t)).length} à lever</span></div>`; }).join('')}</div>`
    : `<div class="empty" style="padding:20px 24px">Ajoutez les entreprises du chantier (gros œuvre, électricité, plomberie…) pour leur affecter des réserves.</div>`}
    <div class="section-label" style="display:flex;align-items:center">Intervenants<button class="btn small ghost" data-a="addm" style="margin-left:auto">${icon('plus')} Ajouter</button></div>
    ${p.team.length ? `<div class="list">${p.team.map((m, i) => `
      <div class="row" data-i="${i}"><span class="tasknum" style="background:var(--accent)">${esc((m.name || '?')[0].toUpperCase())}</span>
        <div class="grow"><div class="title">${esc(m.name)}</div><div class="sub">${[m.role, m.phone].filter(Boolean).map(esc).join(' · ')}</div></div></div>`).join('')}</div>`
    : `<div class="empty" style="padding:20px 24px">Ajoutez les personnes (chef de chantier, contrôleur…) pour les nommer responsables.</div>`}
    ${Team.ready() ? `<div class="section-label" style="display:flex;align-items:center">Organisations du projet<button class="btn small ghost" data-a="partners" style="margin-left:auto">${icon('team')} Gérer</button></div>
    <div class="empty" style="padding:20px 24px">Maître d'ouvrage, BET, architecte, laboratoire, membres du groupement… Chaque organisation travaille dans ce projet avec ses propres comptes et ne voit que les modules accordés.</div>` : ''}
    ${Team.ready() && !Team.sharedOf(p.id) ? `<div class="section-label" style="display:flex;align-items:center">Partage simple (sans compte)<button class="btn small ghost" data-a="extshare" style="margin-left:auto">${icon('share')} Partager</button></div>
    <div class="empty" style="padding:20px 24px">Donnez à un maître d'ouvrage, un BET, un sous-traitant… un accès limité à ce projet, sans l'ajouter à votre entreprise.</div>` : ''}`;
  const af = $('[data-a=affectations]', root); if (af) af.onclick = () => Affectations.open(p);
  const edit = async (m, i) => {
    const r = await formSheet(m ? 'Modifier' : 'Nouvel intervenant', [
      { name: 'name', label: 'Nom', value: m?.name }, { name: 'role', label: 'Fonction / entreprise', value: m?.role }, { name: 'phone', label: 'Téléphone', type: 'tel', value: m?.phone },
    ], { danger: m ? 'Retirer de l\'équipe' : null });
    if (!r) return;
    if (r.__danger) p.team.splice(i, 1);
    else if (r.name) { if (m) p.team[i] = r; else p.team.push(r); }
    await DB.put('projects', p); renderTeam(root);
  };
  $$('.row[data-i]', root).forEach(r => r.onclick = () => edit(p.team[+r.dataset.i], +r.dataset.i));
  $$('.row[data-co]', root).forEach(r => r.onclick = async () => {
    const c = p.companies.find(x => x.id === r.dataset.co);
    const v = await menu(c.name, [{ label: 'Voir ses réserves', icon: 'tasks', value: 'list' }, { label: 'Rapport PDF de l\'entreprise', icon: 'report', value: 'pdf' }, { label: 'Modifier', icon: 'edit', value: 'edit' }]);
    if (v === 'list') { App.section = 'tasks'; App.taskFilter = 'all'; App.companyFilter = c.id; renderSection(); }
    if (v === 'pdf') reservesReportDialog({ company: c.id });
    if (v === 'edit') { await editCompany(p, c); renderTeam(root); }
  });
  ($('[data-a=addco]', root)||{}).onclick = async () => { await editCompany(p); renderTeam(root); };
  ($('[data-a=addm]', root)||{}).onclick = () => edit(null);
  const extsh = $('[data-a=extshare]', root); if (extsh) extsh.onclick = () => Team.openProjectShares(p);
  const ptn = $('[data-a=partners]', root); if (ptn) ptn.onclick = () => Team.openPartners(p);
  fab(root, async () => {
    const v = await menu('Ajouter', [{ label: 'Entreprise / lot', icon: 'hard', value: 'co' }, { label: 'Intervenant', icon: 'team', value: 'm' }]);
    if (v === 'co') { await editCompany(p); renderTeam(root); } if (v === 'm') edit(null);
  });
}

// ---------- Paramètres ----------
// localisation du projet : lien Google Maps (ou coordonnées GPS / adresse) à ouvrir ou à partager sur WhatsApp
function projectMapUrl(p) {
  if (p.mapsUrl && /^https?:\/\//i.test(p.mapsUrl.trim())) return p.mapsUrl.trim();
  const g = String(p.gps || '').match(/(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)/);
  if (g) return `https://www.google.com/maps?q=${g[1]},${g[2]}`;
  return p.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.address)}` : '';
}
function shareProjectWhatsApp(p) {
  const u = projectMapUrl(p); if (!u && !p.address) return toast('Ajoutez d\'abord l\'adresse ou le lien Google Maps');
  const text = ['📍 ' + p.name, p.address || '', u].filter(Boolean).join('\n');
  openUrl('https://wa.me/?text=' + encodeURIComponent(text));
}
// intervenants du projet : maître d'ouvrage, architecte, bureau de contrôle, topographe, BET… (plusieurs par rôle possibles)
const IV_ROLES = [['mo', 'Maître d\'ouvrage', '🏛️'], ['archi', 'Bureau d\'architecture', '📐'], ['controle', 'Bureau de contrôle', '🔍'], ['topo', 'Bureau topographique', '🧭'], ['bet', 'BET (bureau d\'études)', '🧮'], ['autre', 'Autre intervenant', '👤']];
function ivPanel(box) {
  const p = App.project; if (!box) return;
  const save = async () => { const mos = (p.intervenants || []).filter(x => x.role === 'mo').map(x => x.name).filter(Boolean); if (mos.length) p.mo = mos.join(' / '); await DB.put('projects', p); };
  const edit = async (role, cur) => {
    const rl = IV_ROLES.find(x => x[0] === role) || IV_ROLES[5];
    const r = await formSheet(cur ? cur.name || rl[1] : rl[1], [
      { name: 'name', label: role === 'autre' ? 'Nom de l\'organisme / personne' : 'Nom (société ou bureau)', value: cur ? cur.name || '' : '' },
      ...(role === 'autre' ? [{ name: 'fn', label: 'Fonction', value: cur ? cur.fn || '' : '', placeholder: 'Ex : laboratoire, géotechnicien' }] : []),
      { name: 'contact', label: 'Contact (personne)', value: cur ? cur.contact || '' : '' },
      { name: 'phone', label: 'Téléphone', type: 'tel', value: cur ? cur.phone || '' : '' },
      { name: 'email', label: 'E-mail', type: 'email', value: cur ? cur.email || '' : '' },
    ], { okLabel: 'Enregistrer', danger: cur ? 'Supprimer' : null });
    if (!r) return;
    p.intervenants = p.intervenants || [];
    if (r.__danger) p.intervenants = p.intervenants.filter(x => x.id !== cur.id);
    else if (!String(r.name || '').trim()) return toast('Le nom est obligatoire');
    else if (cur) Object.assign(cur, { name: r.name.trim(), fn: r.fn || '', contact: r.contact || '', phone: r.phone || '', email: r.email || '' });
    else p.intervenants.push({ id: DB.uid(), role, name: r.name.trim(), fn: r.fn || '', contact: r.contact || '', phone: r.phone || '', email: r.email || '' });
    await save(); draw();
  };
  const draw = () => {
    const L = p.intervenants || [];
    box.innerHTML = `<div style="font-weight:600;margin-bottom:8px">Intervenants du projet</div>` + IV_ROLES.map(([k, l, e]) => {
      const rows = L.filter(x => x.role === k);
      return `<div class="iv-r"><div class="iv-h"><span>${e} ${esc(l)}${rows.length > 1 ? ` <small>· ${rows.length}</small>` : ''}</span><button class="iv-add" data-add="${k}" title="Ajouter">＋</button></div>${rows.map(x => `<button class="iv-i" data-id="${x.id}"><b>${esc(x.name)}</b><small>${esc([x.fn, x.contact, x.phone].filter(Boolean).join(' · '))}</small></button>`).join('') || '<div class="iv-n">— à renseigner</div>'}</div>`;
    }).join('');
    $$('[data-add]', box).forEach(b => b.onclick = () => edit(b.dataset.add, null));
    $$('[data-id]', box).forEach(b => b.onclick = async () => {
      const cur = (p.intervenants || []).find(x => x.id === b.dataset.id); if (!cur) return;
      const v = await menu(cur.name, [{ label: 'Modifier', icon: 'edit', value: 'e' }, ...(cur.phone ? [{ label: 'Appeler ' + cur.phone, icon: 'phone', value: 'tel' }] : []), ...(cur.email ? [{ label: 'Écrire un e-mail', icon: 'mail', value: 'mail' }] : [])]);
      if (v === 'e') edit(cur.role, cur);
      if (v === 'tel') location.href = 'tel:' + cur.phone.replace(/\s+/g, '');
      if (v === 'mail') location.href = 'mailto:' + cur.email;
    });
  };
  draw();
}
async function renderSettings(root) {
  const p = App.project;
  root.innerHTML = `<div class="pagehead"><h2>Paramètres</h2></div>
    <div class="form" style="padding-top:12px">
      <label>Nom du projet<input name="name" value="${esc(p.name)}"></label>
      <label>Adresse / ville<input name="address" value="${esc(p.address)}"></label>
      <label>Titre complet sur les tableaux / PDF (optionnel)<input name="pdfTitle" value="${esc(p.pdfTitle || '')}" placeholder="Ex : Projet de construction du Grand stade Benslimane"></label>
      <label>Lien Google Maps<input name="mapsUrl" type="url" value="${esc(p.mapsUrl || '')}" placeholder="Collez le lien Google Maps du chantier"></label>
      <div style="display:flex;gap:8px;margin:-4px 0 8px"><button class="btn ghost" data-a="mapopen" style="flex:1">📍 Ouvrir dans Maps</button><button class="btn ghost" data-a="mapwa" style="flex:1">💬 Partager sur WhatsApp</button></div>
      <label>Maître d'ouvrage<input name="mo" value="${esc(p.mo || '')}" placeholder="Ex : SONARGES, ONEE, Commune…"></label>
      <button class="btn" data-a="save">Enregistrer</button>
      <div class="card" style="margin:12px 0 0;padding:14px" data-ivbox></div>
      <div style="height:12px"></div>
      <div class="card" style="margin:0 0 12px;padding:14px" data-fxbox></div>
      ${Org.owner() ? `<button class="btn ghost" data-a="welcome" style="margin-bottom:12px">👋 Revoir l'écran de bienvenue (service et poste)</button>` : ''}
      <div class="sync-card" data-a="sync" style="margin:0 0 12px"><div class="cl">☁</div><div class="grow"><b>Synchronisation Google Drive</b><div data-syncstate>${Sync.statusLine()}</div></div>${icon('chevright')}</div>
      <div class="card" style="margin:0;padding:16px">
        <div style="font-weight:600;margin-bottom:6px">Sauvegarde manuelle (fichier)</div>
        <div style="color:var(--muted);font-size:14px;line-height:1.5;margin-bottom:12px">Crée un fichier <b>.chantier</b> avec tout le projet (plans, pins, tâches, photos, formulaires, rapports). Enregistrez-le dans Google Drive ou envoyez-le sur WhatsApp. Pour le récupérer : accueil → ⋮ → Restaurer une sauvegarde.</div>
        <button class="btn" data-a="backupdrive" style="width:100%">${icon('share')} Sauvegarder ce projet dans Drive</button>
        <button class="btn ghost" data-a="backup" style="width:100%;margin-top:8px">${icon('share')} Envoyer / enregistrer le fichier</button>
        <button class="btn ghost" data-a="pfiche" style="width:100%;margin-top:8px">${icon('file')} Fiche projet (essentiel + avancé)</button>
        ${Team.ready() && Team.isPerso() ? `<button class="btn ghost" data-a="pcollab" style="width:100%;margin-top:8px">${icon('team')} Inviter un collaborateur${Team.plan().k === 'pro' ? '' : ' · avec Pro'}</button>` : ''}
        <button class="btn ghost" data-a="pfeat" style="width:100%;margin-top:8px">${icon('grid')} Type de projet & fonctions du projet${p.type && projTypeOf(p.type) ? ' · ' + projTypeOf(p.type).e : ''}</button>
        <button class="btn ghost" data-a="stock" style="width:100%;margin-top:8px">${icon('cloud')} Stockage du téléphone · libérer de l'espace</button>
      </div>
      <div style="height:20px"></div>
      <button class="btn danger" data-a="del">${icon('trash')} Supprimer le projet</button>
      <p style="color:var(--muted);font-size:13px;line-height:1.5">Les données sont enregistrées sur l'appareil (fonctionne sans internet). Avec Google Drive connecté, tout est aussi copié dans votre Drive et partagé entre téléphone et PC : après une réinstallation, reconnectez Drive avec votre code de connexion pour tout récupérer.<br>Version ${APP_VERSION.startsWith('__') ? 'dev' : APP_VERSION}</p>
    </div>`;
  ($('[data-a=sync]', root)||{}).onclick = () => Sync.openSyncSettings();
  ($('[data-a=stock]', root)||{}).onclick = () => openStorage();
  ($('[data-a=pfeat]', root)||{}).onclick = () => projectFeaturesDialog(p);
  ($('[data-a=pfiche]', root)||{}).onclick = () => ST.projectFiche(p);
  const pcb = $('[data-a=pcollab]', root); if (pcb) pcb.onclick = () => Team.collabFlow(p);
  const wb = $('[data-a=welcome]', root); if (wb) wb.onclick = () => orgOnboard(true);
  fxPanel($('[data-fxbox]', root));
  ivPanel($('[data-ivbox]', root));
  const mapNow = () => { const m = $('[name=mapsUrl]', root); if (m) p.mapsUrl = m.value.trim(); const ad = $('[name=address]', root); if (ad) p.address = ad.value.trim(); };
  ($('[data-a=mapopen]', root)||{}).onclick = () => { mapNow(); const u = projectMapUrl(p); if (u) openUrl(u); else toast('Ajoutez l\'adresse ou le lien Google Maps'); };
  ($('[data-a=mapwa]', root)||{}).onclick = () => { mapNow(); shareProjectWhatsApp(p); };
  ($('[data-a=save]', root)||{}).onclick = async () => { p.name = $('[name=name]', root).value.trim() || p.name; p.address = $('[name=address]', root).value.trim(); p.pdfTitle = $('[name=pdfTitle]', root).value.trim(); p.mo = $('[name=mo]', root).value.trim(); p.mapsUrl = ($('[name=mapsUrl]', root) || {}).value ? $('[name=mapsUrl]', root).value.trim() : ''; await DB.put('projects', p); toast('Enregistré ✓'); renderSection(); };
  ($('[data-a=backup]', root)||{}).onclick = async () => {
    const ld = loading('Préparation de la sauvegarde…');
    try {
      await Backup.exportProject(p.id, (i, n) => ld.set(`Sauvegarde… ${i}/${n}`));
      p.lastBackup = Date.now(); await DB.put('projects', p);
    } catch (e) { console.error(e); alertBox('Erreur de sauvegarde : ' + (e.message || e)); }
    finally { ld.close(); }
  };
  // v1.0.79 : sauvegarde Drive d'un projet → toujours le même fichier (mis à jour, jamais dupliqué)
  ($('[data-a=backupdrive]', root)||{}).onclick = async () => {
    if (!GDrive.available()) { alertBox('Connectez d\'abord Google Drive (Paramètres › Google Drive).'); return; }
    const ld = loading('Préparation de la sauvegarde…');
    try {
      await Backup.exportProject(p.id, (i, n) => ld.set(`Sauvegarde… ${i}/${n}`), {
        drive: async (blob, proj) => {
          ld.set('Envoi vers Drive…');
          await GDrive.projectBackupSave(proj.name, blob);
          toast(`Sauvegarde « ${proj.name} » envoyée dans Drive ✓`);
        } });
      p.lastBackup = Date.now(); await DB.put('projects', p);
    } catch (e) { console.error(e); alertBox('Erreur de sauvegarde Drive : ' + (e.message || e)); }
    finally { ld.close(); }
  };
  ($('[data-a=del]', root)||{}).onclick = async () => {
    if (await confirmBox(`Supprimer « ${p.name} » et toutes ses données ?`)) { await DB.deleteProject(p.id); renderHome(); }
  };
}

// ---------- Liens rapides (ex : tableau de réception Excel dans Drive) ----------
async function quickLink(id, editOnly = false) {
  const p = App.project;
  p.quickLinks = p.quickLinks || [{ id: 'reception', name: 'Tableau de réception (Drive)', url: '' }];
  const edit = async (q) => {
    const r = await formSheet(q ? `Lien : ${q.name}` : 'Nouveau lien rapide', [
      { name: 'name', label: 'Nom dans le menu', value: q?.name || '', placeholder: 'Ex : Tableau de réception, Planning…' },
      { name: 'url', label: 'Lien Google Drive / Sheets du fichier Excel', type: 'url', value: q?.url || '', placeholder: 'https://docs.google.com/spreadsheets/…' },
    ], { okLabel: 'Enregistrer', danger: q ? 'Supprimer ce lien' : null });
    if (!r) return null;
    if (r.__danger) { p.quickLinks = p.quickLinks.filter(x => x !== q); await DB.put('projects', p); return null; }
    if (!r.url) { toast('Collez le lien du fichier'); return null; }
    if (q) Object.assign(q, { name: r.name || q.name, url: r.url });
    else { q = { id: DB.uid(), name: r.name || 'Lien', url: r.url }; p.quickLinks.push(q); }
    await DB.put('projects', p);
    return q;
  };
  if (id === '__add') { const q = await edit(null); if (q) toast('Lien ajouté au menu ✓'); return; }
  const q = p.quickLinks.find(x => x.id === id);
  if (!q) return;
  if (!q.url || editOnly) { const r = await edit(q); if (r && !editOnly) openUrl(r.url); return; }
  openUrl(q.url); // ouverture directe (Google Sheets / Drive)
}

// ---------- Restauration ----------
async function restoreBackup() {
  const v = await menu('Restaurer', [{ label: '☁ Depuis Google Drive (choisir une sauvegarde)', icon: 'drive', value: 'drive' }, { label: 'Depuis un fichier (.zip / .chantier)', icon: 'undo', value: 'file' }]);
  if (v === 'drive') return restoreFromDrive();
  if (v !== 'file') return;
  const files = await pickFiles({ accept: '*/*', multiple: false });
  if (!files.length) return;
  const ld = loading('Restauration…');
  try {
    const p = await Backup.importFile(files[0], (n) => ld.set(`Restauration… ${n} éléments`));
    ld.close();
    if (p) { toast('Projet restauré ✓'); openProject(await DB.get('projects', p.id)); }
  } catch (e) {
    ld.close(); console.error(e); alertBox('Restauration impossible : ' + (e.message || e));
  }
}

// v1.0.74 : sauvegarde complète unique dans Google Drive (SiteTeam / Sauvegardes) — mise à jour, jamais dupliquée
// nom de l'espace courant (sert de nom au dossier et au fichier de sauvegarde Drive)
function espaceNameNow() { const C = (Team.company && Team.company()) || {}; return (C.name || 'Espace').trim() || 'Espace'; }
function cloudKey() { return 'bk.cloud:' + espaceNameNow(); }
async function cloudSaveAll(auto = false) {
  if (!GDrive.available() || !Sync.enabled()) { if (!auto) alertBox('Connectez d\'abord Google Drive (Paramètres › Google Drive).'); return false; }
  // garde-fou : on n'écrase jamais la sauvegarde Drive de CET espace avec MOINS de projets sans confirmation
  const n = (await DB.all('projects')).length, prev = (() => { try { return (JSON.parse(localStorage.getItem(cloudKey()) || 'null') || {}).n || 0; } catch (e) { return 0; } })();
  if (n < prev) { if (auto) return false; const ok = await confirmBox(`Ce téléphone a ${n} projet(s), la sauvegarde Drive en a ${prev}. La remplacer quand même ?`, 'Remplacer'); if (!ok) return false; }
  const ld = auto ? null : loading('Sauvegarde Drive…');
  try {
    const blob = await Backup.buildAllBlob((i, n2) => ld && ld.set(`Sauvegarde Drive… ${i}/${n2}`));
    const manifest = { app: 'chantier', v: 1, at: Date.now(), projects: (await DB.all('projects')).map(x => ({ id: x.id, name: x.name })) };
    const r = await GDrive.backupSaveDated(blob, manifest, espaceNameNow());
    try { localStorage.setItem(cloudKey(), JSON.stringify({ at: Date.now(), size: blob.size, id: r.id, n })); } catch (e) {}
    ld && ld.close(); if (!auto) toast('☁ Sauvegarde complète mise à jour dans Drive ✓');
    return true;
  } catch (e) {
    ld && ld.close(); console.warn('cloud save', e);
    if (!auto) alertBox('Sauvegarde Drive impossible : ' + (e.message || e));
    return false;
  }
}
// sauvegarde automatique : au plus une fois par jour, seulement si Drive est connecté et qu'il y a des projets
function cloudAutoCheck() {
  try { const L = JSON.parse(localStorage.getItem(cloudKey()) || 'null'); if (L && Date.now() - L.at < 24 * 3600e3) return; } catch (e) {}
  if (!window.__safe) cloudSaveAll(true);
}
// choix de projets (cases à cocher) dans une feuille du bas ; renvoie les identifiants choisis ou null
function pickProjects(projs) {
  return new Promise((resolve) => {
    let done = null;
    const s = sheet(`<div class="pk-list">${projs.map((p, i) => `<label class="pk-row"><input type="checkbox" data-i="${i}" checked><span>${esc(p.name)}</span></label>`).join('')}</div>
      <button class="btn" data-a="go" style="width:100%;margin-top:12px">Restaurer la sélection</button>`, {
      title: 'Projets à restaurer',
      onMount: (el) => { const b = el.querySelector('[data-a=go]'); if (b) b.onclick = () => { done = [...el.querySelectorAll('input[type=checkbox]')].filter(c => c.checked).map(c => projs[+c.dataset.i].id); s.close(); }; },
    });
    s.onClose = () => resolve(done);
  });
}
// v1.1 : Restaurer depuis Drive = choisir un projet, puis une de ses sauvegardes (ZIP), voir son contenu, puis restaurer ce projet seul
const CONTENT_LABEL = { folders: 'dossiers', plans: 'plans', tasks: 'tâches', links: 'liens', files: 'fichiers', forms: 'formulaires', reports: 'rapports', receptions: 'réceptions' };
function contentText(counts) {
  const parts = Object.keys(CONTENT_LABEL).filter(k => counts[k]).map(k => `${counts[k]} ${CONTENT_LABEL[k]}`);
  return parts.length ? parts.join(' · ') : 'vide';
}
async function restoreFromDrive() {
  if (!GDrive.available() || !Sync.enabled()) return alertBox('Connectez d\'abord Google Drive (Paramètres › Google Drive), puis réessayez.');
  const ld = loading('Recherche des sauvegardes…');
  let perProject = [], full = [];
  let espaces = [];
  try { [perProject, full, espaces] = await Promise.all([GDrive.projectBackupList(), GDrive.backupList(), GDrive.espaceBackupList()]); }
  catch (e) { ld.close(); return alertBox('Drive inaccessible : ' + (e.message || e)); }
  ld.close();
  const groups = new Map();
  for (const z of perProject) { if (!groups.has(z.project)) groups.set(z.project, []); groups.get(z.project).push(z); }
  for (const g of groups.values()) g.sort((x, y) => (x.stamp < y.stamp ? 1 : -1));
  const names = [...groups.keys()].sort((x, y) => x.localeCompare(y, 'fr'));
  const items = names.map(n => ({ label: `${n} · ${groups.get(n).length} sauvegarde(s)`, icon: 'drive', value: 'p:' + n }));
  const espGroups = new Map();
  for (const z of espaces) { if (!espGroups.has(z.espace)) espGroups.set(z.espace, []); espGroups.get(z.espace).push(z); }
  for (const [en, L] of espGroups) items.unshift({ label: `🏢 ${en} · ${L.length} sauvegarde(s)`, icon: 'drive', value: 'e:' + en });
  if (full.length) items.push({ label: '☁ Sauvegarde complète (ancienne)', icon: 'drive', value: 'full' });
  if (!items.length) return alertBox('Aucune sauvegarde dans Drive (dossier SiteTeam / projects / Sauvegardes) pour ce compte Google.');
  const v = await menu('Restaurer quel projet ?', items);
  if (v == null) return;
  if (v === 'full') return restoreFullBackup(full);
  if (v.startsWith('e:')) {
    const en = v.slice(2);
    // une sauvegarde d'espace ne se restaure que dans SON espace (jamais mélangée à un autre)
    if (en !== espaceNameNow()) return alertBox(`Cette sauvegarde appartient à l'espace « ${en} ». Ouvrez cet espace (menu de l'espace en haut), puis restaurez-la.`);
    return restoreFullBackup(espGroups.get(en));
  }
  const name = v.slice(2), versions = groups.get(name);
  const k = await menu(`Quelle sauvegarde de « ${name} » ?`, versions.map((z, i) => ({ label: `${z.previous ? '↩ précédente · ' : ''}${fmtDateTime(Date.parse(z.modifiedTime))} · ${Math.round((+z.size || 0) / 1048576)} Mo`, icon: 'drive', value: i })));
  if (k == null) return;
  const info = versions[k];
  const ld2 = loading('Téléchargement… 0%');
  let blob;
  try { blob = await GDrive.downloadProgress(info.id, +info.size || 0, (p) => ld2.set(`Téléchargement de « ${name} »… ${p}%`)); }
  catch (e) { ld2.close(); console.error(e); return alertBox('Téléchargement impossible : ' + (e.message || e)); }
  ld2.set('Lecture du contenu…');
  let insp = { name: '', counts: {} };
  try { insp = await Backup.inspect(blob); } catch (e) { console.warn('inspect', e); }
  ld2.close();
  const ok = await confirmBox(`Restaurer « ${insp.name || name} » du ${fmtDateTime(Date.parse(info.modifiedTime))} ?\n\nContenu : ${contentText(insp.counts)}\n\nCe projet remplacera celui qui est déjà sur ce téléphone. Les autres projets ne changent pas.`, 'Restaurer');
  if (!ok) return;
  const ld3 = loading('Restauration… 0%');
  try {
    await Backup.importFile(blob, (n) => ld3.set(`Restauration… ${n} éléments`), { replaceAll: true });
    ld3.close(); toast('✓ Projet restauré depuis Drive'); renderHome();
  } catch (e) { ld3.close(); console.error(e); alertBox('Restauration impossible : ' + (e.message || e)); }
}
// ancienne sauvegarde complète (tous les projets) : choix de la version puis des projets
async function restoreFullBackup(all) {
  const k = await menu('Quelle sauvegarde complète ?', all.map((z, i) => ({ label: `${fmtDateTime(Date.parse(z.modifiedTime))} · ${Math.round((+z.size || 0) / 1048576)} Mo`, icon: 'drive', value: i })));
  if (k == null) return;
  const info = all[k];
  let only = null;
  if (info.manifestId) {
    let projs = null;
    try { projs = (await GDrive.backupManifest(info.manifestId)).projects || null; } catch (e) { console.warn('manifest', e); }
    if (projs && projs.length) {
      only = await pickProjects(projs);
      if (!only || !only.length) return;
    }
  }
  const ok = await confirmBox(`Restaurer ${only ? only.length + ' projet(s)' : 'tous les projets'} de la sauvegarde du ${fmtDateTime(Date.parse(info.modifiedTime))} ? Les projets déjà présents sur ce téléphone seront remplacés.`, 'Restaurer');
  if (!ok) return;
  const ld2 = loading('Téléchargement de la sauvegarde… 0%');
  try {
    const blob = await GDrive.downloadProgress(info.id, +info.size || 0, (p) => ld2.set(`Téléchargement de la sauvegarde… ${p}%`));
    ld2.set('Restauration…');
    await Backup.importFile(blob, (n) => ld2.set(`Restauration… ${n} éléments`), { replaceAll: true, only: only ? new Set(only) : null });
    ld2.close(); toast('✓ Projets restaurés depuis Drive'); renderHome();
  } catch (e) { ld2.close(); console.error(e); alertBox('Restauration impossible : ' + (e.message || e)); }
}

// ---------- Retour : bouton Android + glisser du bord gauche vers la droite ----------
// Ordre : fermer la fenêtre ouverte → revenir au tableau de bord du projet → revenir à l'accueil (dernière page)
function navBack() {
  if (goBack()) return true;
  if (App.project && App.section !== 'plans') { App.section = 'plans'; App.search = ''; renderSection(); return true; }
  if (App.project) { renderHome(); return true; }
  return false;
}
function initSwipeBack() {
  // Bande invisible le long du bord DROIT : glisser légèrement vers la gauche = retour.
  // touch-action:none → le navigateur ne « vole » pas le geste (sinon il annule le glissement).
  const TRIGGER = 32;
  const strip = document.createElement('div'); strip.id = 'swipeEdge'; document.body.appendChild(strip);
  let sx = 0, sy = 0, t0 = 0, on = false, fired = false, ind = null;
  const allowed = () => !document.querySelector('.viewer, .sketch, .lightbox') && (App.project || BackStack.length);
  const show = (d) => {
    if (!ind) { ind = document.createElement('div'); ind.className = 'swipe-back right'; ind.innerHTML = icon('chevright'); document.body.appendChild(ind); }
    ind.style.top = sy + 'px';
    ind.style.transform = `translate(${44 - Math.min(d * 1.4, 60)}px, -50%) rotate(180deg)`; ind.style.opacity = String(0.4 + Math.min(1, d / TRIGGER) * 0.6);
    ind.classList.toggle('ready', d >= TRIGGER);
  };
  const hide = () => { if (ind) { ind.remove(); ind = null; } };
  const passTap = (x, y) => {
    const pointerEvents = strip.style.pointerEvents;
    let target;
    try { strip.style.pointerEvents = 'none'; target = document.elementFromPoint(x, y); }
    finally { strip.style.pointerEvents = pointerEvents; }
    if (!target) return;
    if (typeof target.click === 'function') target.click();
    else target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y }));
    if (target.matches('input, textarea, select')) target.focus();
  };
  strip.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; t0 = Date.now(); on = true; fired = false; try { strip.setPointerCapture(e.pointerId); } catch (er) {} });
  strip.addEventListener('pointermove', (e) => {
    if (!on || fired) return;
    const d = sx - e.clientX;
    if (!allowed()) return;
    if (d > 4) show(d);
    if (d >= TRIGGER && Math.abs(e.clientY - sy) < 80) { fired = true; hide(); try { navigator.vibrate && navigator.vibrate(12); } catch (er) {} navBack(); }
  });
  const end = (e) => {
    if (!on) return; on = false; hide();
    const d = sx - e.clientX, moved = Math.abs(d) + Math.abs(e.clientY - sy);
    if (!fired && moved < 8 && Date.now() - t0 < 500) passTap(e.clientX, e.clientY);   // simple appui → transmis à l'élément dessous
  };
  strip.addEventListener('pointerup', end); strip.addEventListener('pointercancel', (e) => { on = false; hide(); });
}

// ---------- Bouton « Plans » accessible partout ----------
function initPlansButton() {
  const b = document.createElement('button'); b.id = 'plansFab'; b.title = 'Plans'; b.innerHTML = globalThis.DockIcons3D?.badge('dashboard') || icon('plans');
  document.body.appendChild(b);
  b.onclick = () => {
    if (document.body.classList.contains('pq-on')) { for (let i = 0; i < 12 && document.querySelector('.plansq'); i++) if (!navBack()) break; return; }
    openPlansQuick();
  };
  let was = null;
  const upd = () => { b.style.display = App.project && !document.querySelector('.av-page') ? '' : 'none';
    const on = !!document.querySelector('.plansq'); document.body.classList.toggle('pq-on', on);
    if (on !== was) { was = on; b.innerHTML = on ? icon('close') : (globalThis.DockIcons3D?.badge('dashboard') || icon('plans')); b.classList.toggle('on', on); } };
  setInterval(upd, 300); upd();
}
async function openPlansQuick() {
  if (!App.project || document.querySelector('.plansq')) return;
  const pid = App.project.id;
  const [plans, folders] = await Promise.all([DB.byProject('plans', pid), DB.byProject('folders', pid)]);
  const el = document.createElement('div'); el.className = 'fullpage plansq'; document.body.appendChild(el);
  const close = () => { unBack(); el.remove(); };
  const unBack = pushBack(() => el.remove());
  let q = '';
  const groups = [...folders.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'fr', { numeric: true })).map(f => ({ id: f.id, name: folderPath(f, folders) })).sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true })), { id: null, name: 'Sans dossier' }];
  async function render() {
    const match = (p) => !q || fuzzyHas(p.name, q);
    const html = [];
    for (const g of groups) {
      const ps = plans.filter(p => (p.folderId || null) === g.id && match(p)).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'fr', { numeric: true }));
      if (!ps.length) continue;
      const shut = !q && (App.pqShut || {})[g.id || '_'];
      html.push(`<button class="pq-h ${shut ? 'shut' : ''}" data-g="${g.id || '_'}">${icon('folder')} ${esc(g.name)} <span>${ps.length}</span><i class="grow"></i>${icon('chevdown')}</button><div class="pq-grid" style="${shut ? 'display:none' : ''}">${ps.map(p => `<button class="pq-t" data-p="${p.id}"><span class="pq-img"><img data-thumb="${p.fileId}" alt=""></span><span class="pq-n">${esc(p.name)}</span></button>`).join('')}</div>`);
    }
    $('.pq-body', el).innerHTML = html.join('') || `<div class="empty">${plans.length ? 'Aucun plan trouvé' : 'Aucun plan dans ce projet.<br>Ajoutez-les dans « Plans ».'}</div>`;
    Thumbs.fill(el);
    $$('[data-g]', el).forEach(h => h.onclick = () => { App.pqShut = App.pqShut || {}; const k = h.dataset.g, sh = !App.pqShut[k]; App.pqShut[k] = sh; h.classList.toggle('shut', sh); h.nextElementSibling.style.display = sh ? 'none' : ''; });
    $$('[data-p]', el).forEach(t => t.onclick = () => { const pl = plans.find(p => p.id === t.dataset.p); openPlanViewer(pl, planCtx(() => {})); });
  }
  el.innerHTML = `<div class="topbar dark"><button class="iconbtn" data-a="x">${icon('close')}</button><h1 style="flex:1">Plans</h1></div>
    <div class="search" style="margin:10px 16px 4px">${icon('search')}<input placeholder="Rechercher un plan…"></div>
    <div class="pq-tools"><button class="btn ghost" data-a="pqfold">${icon('chevright')} Replier tout</button><button class="btn ghost" data-a="pqunfold">${icon('chevdown')} Déplier tout</button></div>
    <div class="pq-body"></div>`;
  ($('[data-a=x]', el)||{}).onclick = close;
  // v1.0.189 : replier / déplier tous les niveaux d'un coup (même état que le toggle d'un niveau)
  const setAll = (sh) => { App.pqShut = App.pqShut || {}; $$('[data-g]', el).forEach(h => { App.pqShut[h.dataset.g] = sh; h.classList.toggle('shut', sh); if (h.nextElementSibling) h.nextElementSibling.style.display = sh ? 'none' : ''; }); };
  ($('[data-a=pqfold]', el)||{}).onclick = () => setAll(true);
  ($('[data-a=pqunfold]', el)||{}).onclick = () => setAll(false);
  $('.search input', el).oninput = (e) => { q = e.target.value.trim().toLowerCase(); render(); };
  render();
}

// ---------- Démarrage ----------
(function init() {
  // Bouton retour Android
  const capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  let backArmed = 0;   // v1.0.100 : sans rien à annuler, il faut deux appuis rapprochés pour fermer
  if (capApp) capApp.addListener('backButton', () => { if (navBack()) return; if (Date.now() - backArmed < 2000) return capApp.exitApp(); backArmed = Date.now(); toast('Appuyez encore pour fermer'); });
  initSwipeBack();
  initPlansButton();
  // glisser depuis le bord gauche vers la droite = ouvrir le menu
  const de = document.createElement('div'); de.id = 'drawerEdge'; document.body.appendChild(de);
  let esx = 0, esy = 0, est = 0, eon = false, drag = null;
  de.addEventListener('touchstart', e => { const t = e.touches[0]; esx = t.clientX; esy = t.clientY; est = Date.now(); drag = null; eon = !!App.project && !document.querySelector('.fullpage, .viewer, .sheet-bg, .drawer, .lightbox'); }, { passive: true });
  de.addEventListener('touchmove', e => { if (!eon) return; const t = e.touches[0], dx = t.clientX - esx, dy = t.clientY - esy;
    if (!drag && dx > 6 && Math.abs(dx) > Math.abs(dy)) { drag = {}; openDrawer({ drag }); }
    if (drag) { e.preventDefault(); if (drag.ctl) drag.ctl.move(dx); } }, { passive: false });
  de.addEventListener('touchend', e => { if (drag && drag.ctl) { const dx = e.changedTouches[0].clientX - esx; drag.ctl.end(dx, dx / Math.max(1, Date.now() - est)); } eon = false; drag = null; }, { passive: true });
  // glisser vers la droite n'importe où sur la page (sauf zones qui défilent horizontalement) = ouvrir le menu
  const hScroll = (el) => { for (let x = el; x && x !== document.body; x = x.parentElement) { if (/^(INPUT|TEXTAREA|SELECT|CANVAS)$/.test(x.tagName)) return true; const cs = getComputedStyle(x); if (/(auto|scroll)/.test(cs.overflowX) && x.scrollWidth > x.clientWidth + 2) return true; } return false; };
  let gx = 0, gy = 0, gt = 0, gon = false, gdrag = null;
  document.addEventListener('touchstart', e => { gon = false; gdrag = null; if (e.target === de || e.touches.length > 1) return; const t = e.touches[0]; gx = t.clientX; gy = t.clientY; gt = Date.now();
    gon = !!App.project && gx < innerWidth * 0.6 && !document.querySelector('.fullpage, .viewer, .sheet-bg, .drawer, .lightbox, .sketch, .lock') && !!e.target.closest('#app') && !hScroll(e.target) && !(e.target.closest('.lot-swipe') && !e.target.closest('.lot-pick, .lot-panel, .lot-chips')); }, { passive: true });   // dans un dossier de plans, glisser = changer de type (le menu reste au bord gauche et au bouton ☰)
  document.addEventListener('touchmove', e => { if (!gon) return; const t = e.touches[0], dx = t.clientX - gx, dy = t.clientY - gy;
    if (!gdrag) { if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { gon = false; return; } if (dx > 22 && dx > Math.abs(dy) * 1.8) { gdrag = { off: dx }; openDrawer({ drag: gdrag }); } else return; }
    e.preventDefault(); if (gdrag.ctl) gdrag.ctl.move(dx - gdrag.off + 20); }, { passive: false });
  const gend = e => { if (gdrag && gdrag.ctl) { const dx = e.changedTouches[0].clientX - gx; gdrag.ctl.end(dx, dx / Math.max(1, Date.now() - gt)); } gon = false; gdrag = null; };
  document.addEventListener('touchend', gend, { passive: true }); document.addEventListener('touchcancel', gend, { passive: true });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  try { Splash.boot(); } catch (e) {}
  // v1.0.48 : mode secours — si l'application s'est fermée 2 fois de suite pendant le démarrage (moins de 30 s),
  // la prochaine ouverture se fait sans synchro ni envoi des photos, et montre les dernières étapes / erreurs pour le diagnostic
  let crashN = 0; try { crashN = +localStorage.getItem('boot.crash') || 0; localStorage.setItem('boot.crash', String(crashN + 1)); } catch (e) {}
  window.__safe = crashN >= 3; /* v1.0.116 : 3 redémarrages rapprochés (au lieu de 2) */ bootTrail('démarrage' + (window.__safe ? ' (mode secours)' : ''));
  // v1.0.51 : dernier plantage côté Android (Java ou moteur web) → journal des erreurs
  setTimeout(async () => { try { const G = window.Capacitor?.Plugins?.GDriveAuth; if (!G || !G.lastCrash) return; const r = await G.lastCrash({ clear: true }); if (r && r.last) { const L = JSON.parse(localStorage.getItem('err.log') || '[]'); L.push('ANDROID ' + r.last.slice(0, 400)); localStorage.setItem('err.log', JSON.stringify(L.slice(-20))); } } catch (e) {} }, 1500);
  setTimeout(() => { try { localStorage.setItem('boot.crash', '0'); } catch (e) {} bootTrail('ouvert depuis 30 s ✓'); }, 30000);
  // v1.0.248 : quitter l'application volontairement (accueil, mise à jour, changement d'appli) n'est pas un plantage au démarrage : le compteur repart de 0
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { try { localStorage.setItem('boot.crash', '0'); } catch (e) {} } });
  try { const LN = window.Capacitor?.Plugins?.LocalNotifications; if (LN) LN.cancel({ notifications: [{ id: 1999000301 }, { id: 1999000101 }] }).catch(() => {}); } catch (e) {}   // anciens rappels « on » (boucle) retirés
  setTimeout(() => { try { const C = typeof Career !== 'undefined' && Career.get(); if (C && C.robot && C.robot.on) careerRobotNotif(C.robot); } catch (e) {} }, 4000);   // robot emploi : reprogrammé (notification datée)
  // v1.0.36 : temps de démarrage mesuré (fichiers · connexion · accueil), visible dans le menu ⋮ › Application
  const tTeam0 = Date.now();
  Team.boot().catch(e => console.error('team', e)).finally(() => { const tTeam1 = Date.now(); Promise.resolve(renderHome()).catch(e => { bootFail(e); throw e; }).then(() => restoreActiveProject()).then(() => { try { if (typeof Capture !== 'undefined') Capture.resumeAll(); } catch (e) {} }).finally(() => { try { if (typeof PackPick !== 'undefined') PackPick.maybe(); } catch (e) {} try { const t0 = window.__t0 || tTeam0, ts = window.__tScripts || tTeam0, now = Date.now();
      localStorage.setItem('boot.t', JSON.stringify({ total: now - t0, scripts: Math.max(0, ts - t0), team: tTeam1 - tTeam0, home: now - tTeam1, at: now })); } catch (e) {} bootTrail('accueil affiché'); if (window.__safe) setTimeout(safeModeInfo, 900); else setTimeout(storageWatch, 20000); }); if (!window.__safe) Sync.start(); setTimeout(() => checkUpdate(false).catch(() => {}), 2500); try { dwgCrashCheck(); } catch (e) {} setTimeout(showWhatsNew, 1800); setTimeout(() => otaBoot().catch(() => {}), 1200); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(false).catch(() => {}); });
  setTimeout(() => { try { cloudAutoCheck(); } catch (e) {} }, 120000);   // v1.0.74 : sauvegarde complète Drive (au plus toutes les 12 h)
  // hors ligne : petite pastille en haut
  const net = () => { let b = document.getElementById('offBadge'); if (navigator.onLine) { if (b) b.remove(); return; } if (!b) { b = document.createElement('div'); b.id = 'offBadge'; b.textContent = '⚡ Hors ligne'; b.onclick = () => toast('Pas d\'internet : les photos et fichiers de Drive se chargeront au retour du réseau'); document.body.appendChild(b); } };
  window.addEventListener('online', () => { net(); toast('✓ Connexion rétablie'); try { Sync.schedule(1500); } catch (e) {} }); window.addEventListener('offline', net); net();
  // sauvegarde : rappel chaque semaine (fichier .zip) ; la synchro Drive tourne en continu
  setTimeout(async () => { try {
    const ps = await DB.all('projects'), old = ps.filter(p => !p.lastBackup || Date.now() - p.lastBackup > 7 * 864e5);
    const k = 'bkRemind', last = +(localStorage.getItem(k) || 0);
    if (old.length && Date.now() - last > 3 * 864e5) { localStorage.setItem(k, Date.now()); toast(`💾 ${old.length} projet(s) sans sauvegarde depuis 7 jours`, { action: 'Sauvegarder', onAction: () => openStorage() }); }
  } catch (e) {} }, 9000);
  // photos partagées depuis la galerie (Partager → Chantier)
  setTimeout(() => checkSharedIntent().catch(e => console.warn('share', e)), 300);
  // toucher la notification « photos sauvegardées » → proposer de libérer l'espace
  try { const LN = window.Capacitor?.Plugins?.LocalNotifications; if (LN) LN.addListener('localNotificationActionPerformed', (a) => { if (a?.notification?.extra?.action === 'freephotos') setTimeout(freeOldPhotos, 600); if (a?.notification?.extra?.action === 'jobrobot') setTimeout(() => openCareer({ robot: true }), 600);
    if (a?.notification?.extra?.action === 'due') setTimeout(async () => { const p = await DB.get('projects', a.notification.extra.pid); if (p && typeof openDueTable === 'function') { await openProject(p, 'plans'); openDueTable(p); } }, 900); /* v1.0.67 : toucher la notification → tableau des échéances */ }); } catch (e) {}
  // message après une mise à jour
  try {
    const prev = localStorage.getItem('appVersion');
    if (!APP_VERSION.startsWith('__') && prev !== APP_VERSION) {
      localStorage.setItem('appVersion', APP_VERSION);
      if (prev) setTimeout(() => toast(`✓ Mise à jour ${APP_VERSION} installée`), 600);
    }
  } catch (e) {}
})();

// ---------- Rappels (avec notification sur le téléphone si possible) ----------
const notifId = (x) => Math.abs([...x.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) % 2000000000;
async function scheduleNotif(p, x) {
  const LN = window.Capacitor?.Plugins?.LocalNotifications; if (!LN || !x.at || x.at.length <= 10) return;
  try {
    const perm = await LN.requestPermissions(); if (perm.display !== 'granted') return;
    const at = new Date(x.at); if (at < new Date()) return;
    try { await LN.createChannel({ id: 'rappels', name: 'Rappels de chantier', description: 'Sonnerie des rappels', importance: 5, visibility: 1, vibration: true, lights: true }); } catch (e) {}
    await LN.schedule({ notifications: [{ id: notifId(x), title: `🔔 ${p.name}`, body: x.text, channelId: 'rappels', schedule: { at, allowWhileIdle: true } }] });
  } catch (e) { console.warn('notif', e); }
}
function cancelNotif(x) { const LN = window.Capacitor?.Plugins?.LocalNotifications; if (LN) LN.cancel({ notifications: [{ id: notifId(x) }] }).catch(() => {}); }
async function addRappel(pid, editId) {
  const p0 = await DB.get('projects', pid), old = editId ? (p0.rappels || []).find(x => x.id === editId) : null;
  const r = await formSheet(old ? 'Modifier le rappel' : 'Nouveau rappel', [
    { name: 'text', label: 'Rappel', value: old ? old.text : '', placeholder: 'Ex : Relancer SGTM pour les PV du 10/10' },
    { name: 'date', label: 'Date', type: 'date', value: old ? (old.at || '').slice(0, 10) : todayISO() },
    { name: 'time', label: 'Heure — sonnerie sur le téléphone (optionnel)', type: 'time', value: old && old.at && old.at.length > 10 ? old.at.slice(11, 16) : '' },
  ], { okLabel: old ? 'Enregistrer' : 'Ajouter' });
  if (!r || !r.text) return;
  const p = await DB.get('projects', pid);
  const at = r.date ? r.date + (r.time ? 'T' + r.time : '') : '';
  let x;
  if (old) { x = (p.rappels || []).find(y => y.id === editId); cancelNotif(x); Object.assign(x, { text: r.text, at }); }
  else { x = { id: DB.uid(), text: r.text, at, done: false, createdAt: Date.now() }; p.rappels = [...(p.rappels || []), x]; }
  await DB.put('projects', p);
  await scheduleNotif(p, x);
  toast(r.time ? 'Rappel enregistré — sonnerie programmée 🔔' : 'Rappel enregistré ✓');
  if (!App.project) { App.homeOpen = App.homeOpen || {}; App.homeOpen[pid] = true; renderHome(); }
  else App.project = p;
}

// ---------- Maquette 3D (lien Autodesk Viewer / BIM 360 / autre) ----------
const DEFAULT_3D = 'https://viewer.autodesk.com/id/dXJuOmFkc2sub2JqZWN0czpvcy5vYmplY3Q6YTM2MHZpZXdlci1wcm90ZWN0ZWQvdDE3Nzg0ODUwMDNfYzc1ZGQ5ODYtMGExYy00YmVkLWI4ZWItNDg2NTg0ZDM1ODc2LnJ2dA?sheetId=OTgyNDM4NzgtOGNiYy02MTJkLTA5Y2QtNzY5YmVjNjI4NTkz';
async function renderMaquettes(root) {
  const p = await DB.get('projects', App.project.id);
  const list = p.maquettes || [];
  root.innerHTML = `<div class="pagehead"><h2>Maquette 3D</h2><p>Liens Autodesk Viewer, BIM 360, Trimble…</p></div>
    ${list.length ? `<div class="list">${list.map(m => `<div class="row" data-id="${m.id}"><span class="m3-ic">${icon('box')}</span>
      <div class="grow"><div class="title">${esc(m.name)}</div><div class="sub">${esc(new URL(m.url).hostname)} · ajouté le ${fmtDate(m.date)}</div></div>
      <button class="iconbtn sm" data-m="${m.id}">${icon('more')}</button></div>`).join('')}</div>`
    : `<div class="empty">Aucune maquette liée.<br>Appuyez sur <b>+</b> pour ajouter le lien de la maquette 3D.</div>`}
    <div class="muted" style="font-size:12.5px;line-height:1.5;padding:12px 18px">Le lien reste celui du propriétaire : s'il le désactive, le fait expirer ou publie une nouvelle version, demandez-lui le nouveau lien et remplacez-le ici (⋮ → Modifier le lien).</div>`;
  const save = async (fn) => { const cur = await DB.get('projects', p.id); cur.maquettes = fn(cur.maquettes || []); await DB.put('projects', cur); renderMaquettes(root); };
  $$('.row[data-id]', root).forEach(r => r.onclick = (e) => {
    const m = list.find(x => x.id === r.dataset.id);
    if (e.target.closest('[data-m]')) return (async () => {
      const v = await menu(m.name, [{ label: 'Ouvrir dans l\'application', icon: 'box', value: 'in' }, { label: 'Ouvrir dans le navigateur', icon: 'external', value: 'out' }, { label: 'Modifier le lien', icon: 'edit', value: 'edit' }, { label: 'Supprimer', icon: 'trash', danger: true, value: 'del' }]);
      if (v === 'in') openMaquette(m); if (v === 'out') openUrl(m.url);
      if (v === 'edit') { const f = await formSheet('Modifier', [{ name: 'name', label: 'Nom', value: m.name }, { name: 'url', label: 'Lien', type: 'url', value: m.url }]); if (f && f.url) save(l => l.map(x => x.id === m.id ? { ...x, name: f.name || x.name, url: f.url.trim(), date: Date.now() } : x)); }
      if (v === 'del' && await confirmBox('Retirer ce lien ?')) save(l => l.filter(x => x.id !== m.id));
    })();
    openMaquette(m);
  });
  fab(root, async () => {
    const f = await formSheet('Ajouter une maquette 3D', [{ name: 'name', label: 'Nom', value: list.length ? '' : 'Maquette structure', placeholder: 'Ex : Maquette structure' }, { name: 'url', label: 'Lien (Autodesk Viewer…)', type: 'url', value: list.length ? '' : DEFAULT_3D }], { okLabel: 'Ajouter' });
    if (!f || !f.url) return;
    save(l => [...l, { id: DB.uid(), name: f.name || 'Maquette 3D', url: f.url.trim(), date: Date.now() }]);
  });
}
function openMaquette(m) {
  const el = document.createElement('div'); el.className = 'fullpage m3page';
  el.innerHTML = `<div class="topbar dark"><button class="iconbtn" data-a="x">${icon('close')}</button><h1 style="flex:1;font-size:17px">${esc(m.name)}</h1>
      <button class="iconbtn" data-a="reload" title="Recharger">${icon('undo')}</button><button class="iconbtn" data-a="out" title="Navigateur">${icon('external')}</button></div>
    <div class="m3-wrap"><div class="m3-load">Chargement de la maquette…<br><small>Si rien ne s'affiche, utilisez le bouton <b>↗ Navigateur</b> en haut.</small></div>
    <iframe src="${esc(m.url)}" allow="fullscreen; xr-spatial-tracking" allowfullscreen referrerpolicy="no-referrer-when-downgrade"></iframe></div>`;
  document.body.appendChild(el);
  const unBack = pushBack(() => el.remove());
  ($('[data-a=x]', el)||{}).onclick = () => { unBack(); el.remove(); };
  ($('[data-a=out]', el)||{}).onclick = () => openUrl(m.url);
  ($('[data-a=reload]', el)||{}).onclick = () => { const f = $('iframe', el); f.src = m.url; };
  $('iframe', el).onload = () => { const l = $('.m3-load', el); if (l) l.style.display = 'none'; };
}

// ---------- v1.0.48 : journal de démarrage et des erreurs (diagnostic des fermetures) ----------
// v1.0.393 : l'accueil n'a pas pu s'afficher (base locale du téléphone indisponible…) → écran clair avec « Réessayer »
// au lieu de l'écran « Ouverture… » sans fin. Ne remplace rien si l'accueil est déjà visible.
function bootFail(e) {
  const msg = String((e && (e.message || e.name)) || e || '?').slice(0, 200);
  bootTrail('accueil impossible : ' + msg);
  try { const L = JSON.parse(localStorage.getItem('err.log') || '[]'); L.push(new Date().toISOString().slice(5, 19).replace('T', ' ') + ' accueil : ' + msg); localStorage.setItem('err.log', JSON.stringify(L.slice(-20))); } catch (x) {}
  if (document.querySelector('.home2, .st-gate, .tm-login')) return;
  const el = document.createElement('div'); el.className = 'fullpage st-gate';
  el.innerHTML = `<div class="st-gate-in"><h1>Ouverture impossible</h1><p>Les données locales du téléphone n'ont pas pu être lues.<br><br>Vérifiez l'espace libre du téléphone (Paramètres › Stockage), puis touchez « Réessayer ».<br>N'effacez pas les données de l'application : vos saisies non synchronisées y sont gardées.</p><p class="muted" style="font-size:12px">${esc(msg)}</p><div class="st-gate-b"><button class="btn" data-g="retry">Réessayer</button></div></div>`;
  document.body.appendChild(el);
  const b = el.querySelector('[data-g=retry]'); if (b) b.onclick = () => location.reload();
}
function bootTrail(step) { try { const L = JSON.parse(localStorage.getItem('boot.trail') || '[]'); const mem = performance.memory ? ' [JS ' + Math.round(performance.memory.usedJSHeapSize / 1048576) + ' Mo]' : ''; L.push(new Date().toTimeString().slice(0, 8) + ' ' + String(step).slice(0, 120) + mem); localStorage.setItem('boot.trail', JSON.stringify(L.slice(-40))); } catch (e) {} }
(() => {
  const keep = (m) => { try { const L = JSON.parse(localStorage.getItem('err.log') || '[]'); L.push(new Date().toISOString().slice(5, 19).replace('T', ' ') + ' ' + String(m).slice(0, 220)); localStorage.setItem('err.log', JSON.stringify(L.slice(-20))); } catch (e) {} };
  window.addEventListener('error', (e) => keep((e.message || 'erreur') + (e.filename ? ' @' + String(e.filename).split('/').pop() + ':' + e.lineno : '')));
  window.addEventListener('unhandledrejection', (e) => keep('promesse : ' + ((e.reason && (e.reason.message || e.reason)) || '?') + (e.reason && e.reason.stack ? ' | ' + String(e.reason.stack).split('\n').slice(0, 2).join(' / ').slice(0, 240) : '')));   // v1.0.177 : pile d'appels ajoutée
})();
// v1.0.53 : « Signaler un problème » — envoyé au panneau d'administration avec le diagnostic (aucune donnée de chantier)
async function diagText() {
  let T = [], E = []; try { T = JSON.parse(localStorage.getItem('boot.trail') || '[]'); E = JSON.parse(localStorage.getItem('err.log') || '[]'); } catch (e) {}
  try { const G = window.Capacitor?.Plugins?.GDriveAuth; if (G && G.lastCrash) { const r = await G.lastCrash({}); if (r && r.last) E.push('ANDROID ' + r.last); } } catch (e) {}
  const q = await storageInfo(false).catch(() => null);
  return `${navigator.userAgent}\nÉcran ${screen.width}×${screen.height} · mémoire ${navigator.deviceMemory || '?'} Go${q ? ` · stockage ${q.txt}` : ''}\nSection : ${App.section || '—'}${App.project ? ' · projet ' + App.project.name : ''}\n\nÉtapes :\n${T.slice(-12).join('\n')}\n\nErreurs :\n${E.slice(-10).join('\n') || '—'}`;
}
async function reportProblem() {
  const r = await formSheet('Signaler un problème', [{ name: 't', label: 'Que se passe-t-il ? (écran, ce que vous faisiez)', type: 'textarea', placeholder: 'Ex : en ouvrant les plans du niveau R+2, l\'application se ferme…' }], { okLabel: 'Envoyer' });
  if (!r || !String(r.t || '').trim()) return;
  const ld = loading('Envoi…');
  try { await Team.reportIssue(r.t.trim(), await diagText()); ld.close(); toast('Merci, c\'est envoyé ✓'); }
  catch (e) { ld.close(); const v = await menu('Envoi impossible (pas de connexion ?)', [{ label: 'Envoyer par WhatsApp', icon: 'share', value: 'wa' }, { label: 'Annuler', icon: 'close', value: 'x' }]); if (v === 'wa') shareWhatsApp(`SiteTeam ${APP_VERSION} — problème :\n${r.t}\n\n${await diagText()}`); }
}
// v1.0.53 : alerte stockage — place utilisée par l'application (plans A0, photos) ; prévient une fois par jour au-delà de 80 %
async function storageInfo(show) {
  if (!navigator.storage || !navigator.storage.estimate) { if (show) alertBox('Information non disponible sur cet appareil.'); return null; }
  const { usage = 0, quota = 0 } = await navigator.storage.estimate(), mo = (b) => b >= 1e9 ? (b / 1e9).toFixed(1) + ' Go' : Math.round(b / 1e6) + ' Mo', pct = quota ? Math.round(usage / quota * 100) : 0;
  const o = { usage, quota, pct, txt: `${mo(usage)} / ${mo(quota)} (${pct} %)` };
  if (show) { const v = await menu(`Stockage SiteTeam : ${o.txt}`, [{ label: pct >= 80 ? '⚠️ Presque plein : libérez de la place' : '✓ Place suffisante', sub: 'Les photos envoyées sur Drive peuvent être retirées du téléphone (Réglages › Photos › Libérer de la place)', icon: 'disc', value: 'x' }, ...(typeof openStorage === 'function' ? [{ label: 'Gérer le stockage et la synchro', icon: 'settings', value: 'st' }] : [])]); if (v === 'st') openStorage(); }
  return o;
}
async function storageWatch() {
  try { const k = 'quota.warn.' + new Date().toISOString().slice(0, 10); if (localStorage.getItem(k)) return; const o = await storageInfo(false); if (!o || o.pct < 80) return; localStorage.setItem(k, '1');
    const v = await menu(`⚠️ Stockage presque plein : ${o.txt}`, [{ label: 'Voir le stockage', icon: 'disc', value: 'st' }, { label: 'Plus tard', icon: 'close', value: 'x' }]); if (v === 'st') storageInfo(true); } catch (e) {}
}
async function safeModeInfo() {
  let T = [], E = []; try { T = JSON.parse(localStorage.getItem('boot.trail') || '[]'); E = JSON.parse(localStorage.getItem('err.log') || '[]'); } catch (e) {}
  try { const G = window.Capacitor?.Plugins?.GDriveAuth; if (G && G.lastCrash) { const r = await G.lastCrash({}); if (r && r.last) E.push('ANDROID ' + r.last); } } catch (e) {}
  // v1.0.3xx : dernier fichier chargé avec succès avant un blocage éventuel (index.html, boot.lastOk) — si l'appli
  // se ferme pendant « Ouverture… X % », ceci montre exactement où elle s'est arrêtée.
  let lastOk = ''; try { lastOk = localStorage.getItem('boot.lastOk') || ''; } catch (e) {}
  const txt = `SiteTeam ${typeof APP_VERSION !== 'undefined' ? APP_VERSION : ''} — ${window.__safe ? 'mode secours' : 'diagnostic'}\n${navigator.userAgent}\n${lastOk ? 'Dernier fichier chargé : ' + lastOk + '\n' : ''}\nDernières étapes :\n${T.slice(-30).join('\n')}\n\nErreurs :\n${E.slice(-10).join('\n') || '—'}`;
  const v = await menu(window.__safe ? '🛟 Mode secours' : 'Rapport de diagnostic', [{ label: window.__safe ? 'L\'application s\'est fermée plusieurs fois au démarrage : synchro et envoi des photos sont arrêtés pour cette ouverture. Vos données sont intactes.' : 'Dernières étapes et erreurs de l\'application (aucune donnée de chantier).', value: 'x' },
    { label: 'Envoyer le rapport (WhatsApp)', icon: 'share', value: 'wa' }, { label: 'Continuer', icon: 'check', value: 'ok' }]);
  if (v === 'wa') shareWhatsApp(txt);
}
