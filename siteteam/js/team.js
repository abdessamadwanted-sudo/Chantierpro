// ================= SiteTeam : comptes, entreprise, organigramme, rôles et permissions (Firebase) =================
// Comptes et données partagées (projets, tableaux, réserves…) : Firebase (Auth + Firestore), protégés par les règles
// de sécurité côté serveur. Fichiers (plans, photos, PDF) : Google Drive de l'entreprise (script Apps Script).
const FB_CONFIG = {
  apiKey: 'AIzaSyAgrScRnLf1Itfnqpg8Z9Hs0cmmJQ_6yC0',
  authDomain: 'siteteam.firebaseapp.com',
  projectId: 'siteteam',
  storageBucket: 'siteteam.firebasestorage.app',
  messagingSenderId: '1060672691635',
  appId: '1:1060672691635:web:bfded73f3a1d10481a7fc6',
};

// ---------- Formules commerciales (séparées des rôles/permissions : la formule limite l'accès aux fonctionnalités et au nombre de comptes,
// le rôle/les droits limitent ce que chacun voit et peut faire une fois dans l'entreprise). Prix et quotas provisoires, à ajuster avant lancement.
const PLANS = {
  // modules inclus (voir MODS) : la formule limite les outils disponibles, le poste limite ce que chacun voit et fait
  // users / projects : quotas (0 = illimité) · storageGb : indicatif (pas encore mesuré) · hier : hiérarchie avancée · shares : groupements / partage externe
  // org : limites quand le pack sert à une organisation (petite entreprise) plutôt qu'à un espace personnel
  // v1.0.? : orgLabel retiré (demande du propriétaire) — « Basic Organisation » affichait mal pour les utilisateurs
  // gratuits ; planFor() retombe sur l.l ('Basic') quand orgLabel est absent, donc aucune autre ligne à changer.
  basic:      { k: 'basic', l: 'Basic', e: '🌱', open: true, price: 0, period: 'mois', users: 1, projects: 1, storageGb: 1, perso: true, org: { users: 5, projects: 2, services: 3, storageGb: 2 }, for: 'Fonctions essentielles, pour démarrer', orgFor: 'Petite entreprise : quelques utilisateurs, fonctions essentielles',
                modules: ['projet', 'plans', 'reserves', 'photos', 'rapports', 'equipe'] },
  pro:        { k: 'pro', l: 'Pro', e: '⭐', price: 99, period: 'mois', trialDays: 14, users: 1, projects: 0, storageGb: 30, perso: true, orgOffer: false, highlight: true, for: 'Professionnel indépendant — outils avancés',
                modules: ['projet', 'plans', 'reserves', 'photos', 'rapports', 'equipe', 'reception', 'forms', 'constats', 'calc', 'files', 'topo', 'centrale', 'materiel', 'pointage', 'hse', 'finance'] },
  business:   { k: 'business', l: 'Business', e: '🏢', dev: true, price: 990, period: 'mois', trialDays: 14, highlight: true, users: 15, extraUserPrice: 49, projects: 0, storageGb: 200, hier: true, for: 'Entreprise — plusieurs utilisateurs, services et projets', modules: '*' },
  enterprise: { k: 'enterprise', l: 'Enterprise', e: '🏛️', dev: true, price: null, period: 'mois', trialDays: 14, users: 0, projects: 0, storageGb: 1000, hier: true, shares: true, for: 'Grandes entreprises — hiérarchie et groupements avancés', modules: '*' },
};
// packs ouverts au public : Basic seulement par défaut ; les autres s'ouvrent depuis le panneau d'administration (config/plans.<pack>.open).
// Le Super Admin les voit et les choisit tous. Le serveur refuse la création d'un espace avec un pack fermé.
let ST_SUPER = false;
// v1.0.53 : date Firestore (Timestamp, ou copie du cache { seconds }) → millisecondes
const tsMs = (t) => !t ? 0 : typeof t === 'number' ? t : t.toMillis ? t.toMillis() : t.seconds ? t.seconds * 1000 : 0;
const planOpen = (P) => !!P && (P.k === 'basic' || (PLANS[P.k] || {}).open === true);
// anciennes formules (avant v1.0.14) : « personnel » → Pro, « entreprise » → Enterprise (aucun outil perdu)
const PLAN_ALIAS = { personnel: 'pro', entreprise: 'enterprise' };
const planOf = (k) => PLANS[PLAN_ALIAS[k] || k] || PLANS.basic;
// pack en cours de développement (dev) tant qu'il n'est pas ouvert depuis le panneau : aucun prix affiché (real = true : prix réel, pour l'administration)
const planDev = (P) => !!P && !!P.dev && !((PLANS[P.k] || {}).open === true);
const planPrice = (P, real) => !real && planDev(P) ? 'en cours de développement' : P.price == null ? 'sur devis' : P.price ? `${P.price} MAD/${P.period}` : 'gratuite';
const planUsers = (P) => P.users ? `${P.users} compte(s)` : 'comptes illimités';
// limites effectives selon l'espace : personnel (valeurs de base) ou organisation (valeurs « org » si le pack en a)
const planFor = (P, perso) => (!perso ? { ...P, ...(P.org || {}), l: P.orgLabel || P.l, for: P.orgFor || P.for } : P);
// listes séparées : l'abonnement personnel (Basic, Pro) et l'abonnement d'une organisation (Basic Organisation, Business, Enterprise)
const offersFor = (perso) => Object.values(PLANS).filter(P => P.visible !== false && (perso ? P.perso : P.orgOffer !== false)).map(P => planFor(P, perso));
const MOD_LABEL = (m) => ((MODS.find(x => x[0] === m) || [m, m])[1]).split(' (')[0];
const qty = (n, unit) => n ? `${n}${unit ? ' ' + unit : ''}` : 'Illimités';
const storageL = (g) => (g >= 1000 ? g / 1000 + ' To' : g + ' Go') + ' (indicatif)';
// carte d'offre : utilisateurs inclus, projets actifs, services, stockage, outils (liste détaillée), prix et essai
// opts (écran « Choisir le pack », Super Admin) : forceLock impose le visuel 🔒 indépendamment de ST_SUPER (cohérence avec
// ce que voit un client) ; canAct garde un bouton data-p actionnable malgré le verrou visuel (le Super Admin construit quand
// même) ; current ajoute le badge « espace actuel ». Sans opts : comportement strictement inchangé (onboarding, onglet Pro).
// Identité visuelle uniquement : aucune modification des droits, quotas ou clés métier.
const ST_PACK_THEME = { basic:'#4ade80', pro:'#60a5fa', business:'#22d3ee', enterprise:'#fbbf24' };
const ST_SERVICE_THEME = {
 direction:['#60a5fa','st_orgchart','Pilotage et décisions'], travaux:['#4ade80','st_helmet','Exécution et avancement'],
 qualite:['#c084fc','st_quality','Réceptions, contrôles, PV'], qual:['#c084fc','st_quality','Réceptions, contrôles, PV'],
 hse:['#fb7185','st_hse','Prévention et sécurité'], materiel:['#fbbf24','st_excavator','Parc et disponibilité'],
 topo:['#2dd4bf','st_station','Implantations et levés'], labo:['#38bdf8','st_flask','Essais et traçabilité'],
 admin:['#fbbf24','st_coins','Administration et finance'], fin:['#fbbf24','st_coins','Budget et contrats'],
 methodes:['#22d3ee','calendar','Méthodes et planning'], etudes:['#818cf8','st_compass','Études techniques'],
 etu:['#818cf8','st_compass','Études et visas'], bim:['#818cf8','st_bim','Maquettes et coordination'],
 achats:['#fb923c','bag','Approvisionnement'], magasin:['#eab308','st_inventory','Stocks et inventaire'],
 maintenance:['#f59e0b','wrench','Maintenance du parc'], transport:['#a3e635','st_truck','Transport et logistique'],
 pointage:['#2dd4bf','clock','Effectifs et pointage'], rh:['#f472b6','team','Personnel et RH'],
 contrats:['#a78bfa','st_contract','Marchés et métrés'], doc:['#38bdf8','st_binders','Documents et archives'],
 metre:['#a78bfa','st_calculator','Quantités et estimations'], ferraillage:['#f87171','st_rebar','Armatures et suivi'],
 centrale:['#94a3b8','st_mixer','Commandes et béton'], logistique:['#f59e0b','st_truck','Logistique']
};
const ST_ORG_THEME = {entreprise:['#fbbf24','st_building'],soustraitant:['#fb923c','st_subcontract'],bet:['#22d3ee','st_compass'],archi:['#c084fc','st_archi'],moa:['#4ade80','st_landmark'],bc:['#fb7185','st_inspection'],opc:['#60a5fa','st_coordination'],labo:['#38bdf8','st_flask'],topo:['#2dd4bf','st_station'],artisan:['#fb923c','st_craft'],fournisseur:['#fbbf24','st_supply'],loueur:['#eab308','st_rental'],promoteur:['#4ade80','st_property'],formation:['#a78bfa','st_training'],independant:['#4ade80','st_helmet']};
// Les sous-services externes gardent leurs clés et leurs droits existants.
const ST_EXTERNAL_THEME = {
 'bet.bim':['#c084fc','st_bim','Coordination BIM'], 'bet.doc':['#fbbf24','st_binders','Documentation'],
 'archi.bim':['#c084fc','st_bim','Maquettes'], 'archi.finitions':['#f472b6','pen','Détails'],
 'archi.doc':['#60a5fa','st_binders','Documentation'], 'topo.ctrl':['#60a5fa','st_triangle','Contrôles'],
 'topo.calc':['#2dd4bf','st_calculator','Calculs'], 'topo.mat':['#fbbf24','st_excavator','Matériel'],
 'labo.prelev':['#c084fc','st_sample','Prélèvements'], 'labo.trace':['#2dd4bf','st_barcode','Traçabilité'],
 'labo.conf':['#4ade80','st_quality','Conformité'], 'opc.plan':['#60a5fa','calendar','Planning'],
 'opc.coord':['#22d3ee','st_orgchart','Coordination'], 'opc.rapp':['#c084fc','st_chart','Reporting'],
 'st.prod':['#4ade80','st_helmet','Production'], 'st.fer':['#fb7185','st_rebar','Ferraillage'],
 'st.mat':['#fbbf24','st_excavator','Matériel'], 'st.hse':['#fb7185','st_hse','Sécurité'],
 'bet.struct':['#38bdf8','st_beam','Structure'], 'bet.fluides':['#2dd4bf','st_fan','Réseaux et installations'],
 'bet.metre':['#60a5fa','st_calculator','Quantités et estimation'], 'bet.exec':['#22d3ee','st_stamp','Visas et suivi'],
 'archi.concep':['#c084fc','st_archi','Conception et plans'], 'archi.exec':['#22d3ee','st_stamp','Suivi de chantier'],
 'archi.opc':['#60a5fa','st_orgchart','Coordination'], 'moa.budget':['#fbbf24','st_coins','Programme et budget'],
 'moa.valid':['#4ade80','st_stamp','Validations'], 'moa.tech':['#60a5fa','st_chart','Suivi technique'],
 'bc.avis':['#fb923c','st_contract','Avis techniques'], 'bc.ctrl':['#fb7185','shield','Contrôles'],
 'bc.recep':['#4ade80','check','Réceptions'], 'labo.beton':['#38bdf8','st_concrete','Essais béton'],
 'labo.sols':['#2dd4bf','st_soil','Sols et géotechnique'], 'labo.rapp':['#60a5fa','report','Rapports'],
 'topo.impl':['#22d3ee','st_station','Implantations'], 'topo.rel':['#4ade80','st_map','Relevés'],
 'topo.asb':['#38bdf8','layers','Récolement'], 'at.suivi':['#4ade80','st_chart','Suivi technique']
};
const stVisual = (k, fallback='#60a5fa') => {
  const theme = ST_SERVICE_THEME[k] || ST_EXTERNAL_THEME[k] || [fallback, 'grid', 'Outils métier'];
  return typeof Team !== 'undefined' && Team.qualityV3() &&
    (k === 'qualite' || k === 'qual') ? ['#0874ff', theme[1], theme[2]] : theme;
};
const stOrgVisual = (k) => ST_ORG_THEME[k] || (k==='at'?['#4ade80','net']:['#94a3b8','st_building']);
// Branches métier : sous-services de présentation rattachés aux clés d'abonnement existantes.
 // Ne crée ni droit, ni abonnement supplémentaire, ni nouvelle clé Firestore.
const ST_ORG_BRANCHES = {
 bet:{bim:[['bet.struct','Structure'],['bet.fluides','Fluides / Électricité'],['bet.bim','BIM & coordination']],metre:[['bet.metre','Métré & estimation']],doc:[['bet.exec','Visa & RFI'],['bet.doc','Documentation technique']]},
 archi:{bim:[['archi.concep','Conception & plans'],['archi.bim','BIM & maquette']],doc:[['archi.exec','Visa chantier'],['archi.finitions','Finitions & détails'],['archi.opc','Coordination'],['archi.doc','Documentation']]},
 topo:{topo:[['topo.impl','Implantation'],['topo.rel','Relevés terrain'],['topo.ctrl','Contrôles géométriques'],['topo.asb','Plans & récolement'],['topo.calc','Calculs & coordonnées']],materiel:[['topo.mat','Instruments & matériel']]},
 labo:{labo:[['labo.beton','Essais béton'],['labo.sols','Sols / géotechnique'],['labo.prelev','Prélèvements'],['labo.trace','Traçabilité'],['labo.conf','Conformité matériaux']],doc:[['labo.rapp','Rapports & résultats']]},
 bc:{qualite:[['bc.ctrl','Contrôles chantier'],['bc.recep','Réceptions & réserves']],doc:[['bc.avis','Avis techniques & rapports']]},
 moa:{direction:[['moa.budget','Programme & pilotage']],qualite:[['moa.tech','Suivi technique']],admin:[['moa.valid','Validations & paiements']]},
 opc:{methodes:[['opc.plan','Planning & jalons'],['opc.coord','Coordination des lots']],doc:[['opc.rapp','Reporting & comptes rendus']]},
 soustraitant:{travaux:[['st.prod','Production & rendement']],ferraillage:[['st.fer','Armatures & suivi']],materiel:[['st.mat','Matériel & affectations']],hse:[['st.hse','Sécurité terrain']]}
};
const stOrgBranches = (orgKey,svcKey) => (ST_ORG_BRANCHES[orgKey] || {})[svcKey] || [];
const ST_BRANCH_DESC={
 'bet.struct':'Études, calculs et plans d’exécution.', 'bet.fluides':'Études des réseaux CVC, plomberie et électricité.', 'bet.bim':'Maquettes et coordination multi-lots.', 'bet.exec':'Visa des documents et demandes d’information.', 'bet.metre':'Métrés, quantités et estimations.', 'bet.doc':'Dossiers techniques et livrables d’études.',
 'topo.impl':'Points, axes et repères sur le terrain.', 'topo.rel':'Mesures et relevés topographiques.', 'topo.ctrl':'Altimétries, alignements et tolérances.', 'topo.asb':'Plans topographiques et récolement.', 'topo.calc':'Surfaces, volumes et coordonnées XYZ.', 'topo.mat':'Instruments, disponibilité et entretien.',
 'labo.beton':'Essais et contrôles du béton frais et durci.', 'labo.sols':'Portance, granulométrie et classification.', 'labo.prelev':'Suivi des prélèvements et échantillons.', 'labo.trace':'Identification et chaîne de contrôle.', 'labo.rapp':'Rapports d’essais et résultats.', 'labo.conf':'Contrôle de la conformité des matériaux.',
 'archi.concep':'Conception, plans et dossiers architecturaux.', 'archi.bim':'Maquettes et coordination.', 'archi.exec':'Visa, visites et suivi d’exécution.', 'archi.finitions':'Détails, finitions et matériaux.', 'archi.opc':'Coordination et interfaces.', 'archi.doc':'Livrables et documentation.'
};
const ST_BRANCH_ORDER={bet:['bet.struct','bet.fluides','bet.bim','bet.exec','bet.metre','bet.doc'],topo:['topo.impl','topo.rel','topo.ctrl','topo.asb','topo.calc','topo.mat'],labo:['labo.beton','labo.sols','labo.prelev','labo.trace','labo.rapp','labo.conf']};
const stBranchCards=(orgKey,services)=>{const list=services.flatMap(s=>{const rows=stOrgBranches(orgKey,s.k);return rows.length?rows.map(([k,label])=>({k,parent:s.k,label,branch:true,desc:ST_BRANCH_DESC[k]||stVisual(k,s.c)[2]})):[{k:s.k,parent:s.k,label:s.l,branch:false,desc:stVisual(s.k,s.c)[2]}];});const order=ST_BRANCH_ORDER[orgKey]||[];return list.sort((a,b)=>(order.includes(a.k)?order.indexOf(a.k):99)-(order.includes(b.k)?order.indexOf(b.k):99));};
const stOrgServiceTitle = (orgKey, svc) => (({bet:{bim:'Études & BIM',doc:'Visa & documentation',metre:'Métré & quantités'},archi:{bim:'Conception & BIM',doc:'Suivi & documentation'},topo:{topo:'Missions topographiques'},labo:{labo:'Essais & analyses',doc:'Rapports & résultats'},bc:{qualite:'Contrôle technique'},opc:{methodes:'Planning & coordination'}}[orgKey] || {})[svc.k] || svc.l);
// Mélange opaque sur bleu nuit : aucune composante blanche de reflet.
// Palette métier opaque : couleurs choisies par famille, sans mélange avec le bleu ou le blanc.
const ST_CHROMA = {
  '#fbbf24':['#ffca19','#261a03','#392800','#4a3200','#aa7606'],
  '#eab308':['#f5d000','#252100','#393200','#4c4200','#a28a00'],
  '#f59e0b':['#ffad19','#281500','#3b2100','#4e2d00','#ad6907'],
  '#fb923c':['#ff861d','#281300','#3d1e03','#502600','#b75c11'],
  '#22d3ee':['#09e1ff','#031e2a','#00313e','#004454','#087e95'],
  '#38bdf8':['#24bfff','#041c30','#002b48','#003b61','#117eb8'],
  '#60a5fa':['#409dff','#071b36','#092a50','#103b69','#2266b1'],
  '#38d8d3':['#1fe6df','#041f21','#00333a','#004a50','#0b8a8d'],   // Crystal Cyan : service Qualité
  '#2dd4bf':['#00e3c2','#031f20','#00332d','#00483e','#098a77'],
  '#4ade80':['#31f278','#052414','#07381e','#0a4a26','#159b47'],
  '#a3e635':['#b7f52c','#1b2403','#293900','#384b00','#769e12'],
  '#c084fc':['#c078ff','#1e102e','#301348','#42185c','#8c43ca'],
  '#a78bfa':['#a18aff','#1a1436','#271e4e','#382967','#6d54ba'],
  '#818cf8':['#858bff','#131639','#202052','#2d2c69','#555ac1'],
  '#fb7185':['#ff527b','#2b0d1a','#420e22','#5a142d','#b62a51'],
  '#f87171':['#ff5555','#2b1010','#401515','#571919','#b33b3b'],
  '#f472b6':['#ff65bf','#2b1023','#421334','#591943','#b83586'],
  '#94a3b8':['#b0c5e4','#17202f','#202f43','#2b3b51','#6b85a7']
};
const stVisualStyle = (c) => {
  const p=ST_CHROMA[String(c).toLowerCase()]||ST_CHROMA['#60a5fa'];
  return '--st-tone:'+c+';--st-ink:'+p[0]+';--st-tint:'+c+'20'+';--st-edge:'+p[4]+';--st-matte:'+p[1]+';--st-matte-on:'+p[2]+';--st-matte-icon:'+p[3];
};
function offerCard(P, perso, btn = true, opts = null) {
  const dev = planDev(P), mods = P.modules === '*' ? MODS.map(([m]) => m) : P.modules, price = dev ? 'En cours de développement' : P.price == null ? 'Sur devis' : P.price ? `${P.price} MAD / ${P.period}` : 'Gratuit';
  const act = P.price == null ? 'Demander un devis · essai' : P.price ? `Démarrer l'essai ${P.trialDays || 14} jours` : 'Commencer gratuitement';
  const locked = opts && typeof opts.forceLock === 'boolean' ? opts.forceLock : (btn && !planOpen(P) && !ST_SUPER);
  const canAct = !!(opts && opts.canAct), current = !!(opts && opts.current);
  return `<div class="st-offer ${P.highlight && !locked ? 'hl' : ''} ${locked ? 'lk' : ''} ${current ? 'cur' : ''}" data-offer="${P.k}" style="${stVisualStyle(ST_PACK_THEME[P.k] || '#60a5fa')}"><div class="st-of-h"><b>${locked ? '🔒 ' : ''}${esc(P.e || '')} ${esc(P.l)}</b>${current ? '<i class="st-of-cur">✓ espace actuel</i>' : P.highlight && !locked ? '<i>Recommandé</i>' : ''}${locked ? `<i class="soon">${dev ? 'Bientôt' : 'Sur demande'}</i>` : ''}<em class="${P.price === 0 ? 'free' : ''}">${esc(price)}</em></div>
    ${P.price && P.trialDays && !dev ? `<small class="st-of-t">Essai gratuit ${P.trialDays} jours, sans paiement</small>` : ''}<small class="st-of-f">${esc(P.for || '')}</small>
    <div class="st-of-r"><span>Utilisateurs inclus</span><b>${P.users ? (perso && P.users === 1 ? '1 (vous)' : P.users) + (P.extraUserPrice && !dev ? ` (+${P.extraUserPrice} MAD / pers.)` : '') : 'Selon contrat'}</b></div>
    <div class="st-of-r"><span>Projets actifs</span><b>${qty(P.projects)}</b></div>
    ${perso ? '' : `<div class="st-of-r"><span>Services</span><b>${qty(P.services)}</b></div>`}
    <div class="st-of-r"><span>Stockage</span><b>${storageL(P.storageGb)}</b></div>
    <details class="st-of-d"><summary><span>Outils inclus</span><b>${mods.length} sur ${MODS.length}${P.hier ? ' + hiérarchie' : ''}${P.shares ? ' + groupements' : ''}</b></summary>
      <div>${MODS.map(([m]) => `<i class="${mods.includes(m) ? 'on' : ''}">${mods.includes(m) ? '✓' : '—'} ${esc(MOD_LABEL(m))}</i>`).join('')}</div></details>
    ${P.k === 'enterprise' && !perso ? '<div class="st-of-r st-of-srv"><span>🖥️ Serveur privé (vos données chez vous)</span><b>Contactez-nous</b></div>' : ''}
    ${btn ? ((locked && !canAct) ? `<button class="btn ghost" data-req="${P.k}">Demander l'accès</button>` : current ? '' : `<button class="btn ${P.highlight ? '' : 'ghost'}" data-p="${P.k}">${act}</button>`) : ''}</div>`;
}
// état de l'abonnement (la facturation n'existe pas encore : l'activation est faite par le Super Admin)
function planStateOf(c) {
  const st = (c || {}).planStatus, P = planOf((c || {}).plan || PLAN_DEFAULT_COMPANY), end = c && c.trialEndsAt && c.trialEndsAt.toMillis ? c.trialEndsAt.toMillis() : null;
  const days = end ? Math.ceil((end - Date.now()) / 864e5) : null;
  if (st === 'actif') return { k: 'actif', l: 'Actif', c: '#22c55e' };
  if (st === 'suspendu') return { k: 'expire', l: 'Suspendu', c: '#ef4444' };
  if (st === 'gratuit' || P.price === 0) return { k: 'gratuit', l: 'Gratuit', c: '#22c55e' };
  if (end && days <= 0) return { k: 'expire', l: 'Essai terminé', c: '#ef4444', days };
  if (end && days <= 7) return { k: 'paiement', l: `Paiement requis · ${days} j`, c: '#f59e0b', days };
  return { k: 'essai', l: end ? `Essai · ${days} j` : 'Essai', c: '#3b82f6', days };
}
// entreprises existantes sans formule : Enterprise (rien ne change pour elles) — facturation réelle à brancher avant tout lancement public
const PLAN_DEFAULT_COMPANY = 'enterprise';

// ---------- Type d'organisation (« jiha ») : choisit l'interface (outils mis en avant) et le modèle de services proposé ----------
// mods : modules affichés pour ce type d'organisation ('*' = tous) · svcs : services proposés à la création · owner : poste du créateur
const ORG_TYPES = [
  { k: 'entreprise', e: '🏗️', l: 'Entreprise BTP', d: 'Entreprise générale, gros œuvre, travaux', owner: 'patron', mods: '*',
    svcs: ['direction', 'travaux', 'hse', 'qualite', 'labo', 'topo', 'methodes', 'etudes', 'achats', 'magasin', 'materiel', 'maintenance', 'transport', 'pointage', 'rh', 'contrats', 'admin'] },
  { k: 'soustraitant', e: '🤝', l: 'Sous-traitant / tâcheron', d: 'Un lot : ferraillage, coffrage, finitions…', owner: 'soustraitant',
    mods: ['projet', 'plans', 'reserves', 'reception', 'photos', 'forms', 'rapports', 'constats', 'calc', 'equipe', 'files', 'materiel', 'pointage', 'hse', 'finance'],
    svcs: ['direction', 'travaux', 'ferraillage', 'materiel', 'hse'] },
  { k: 'bet', e: '🧮', l: "Bureau d'études (BET)", d: 'Structure, fluides, notes de calcul, visas', owner: 'bet',
    mods: ['projet', 'plans', 'reserves', 'photos', 'forms', 'rapports', 'constats', 'calc', 'equipe', 'files', 'finance'], svcs: ['direction', 'bim', 'metre', 'doc', 'admin'] },
  { k: 'archi', e: '🏛️', l: 'Architecte / MOE', d: 'Conception, plans, visas, suivi architectural', owner: 'architecte',
    mods: ['projet', 'plans', 'reserves', 'photos', 'forms', 'rapports', 'constats', 'calc', 'equipe', 'files'], svcs: ['direction', 'bim', 'doc', 'admin'] },
  { k: 'moa', e: '🏢', l: "Maître d'ouvrage", d: 'Client, AMO : suivi, validations, budget', owner: 'mo',
    mods: ['projet', 'plans', 'reserves', 'photos', 'forms', 'rapports', 'constats', 'equipe', 'files', 'finance'], svcs: ['direction', 'qualite', 'doc', 'admin'] },
  { k: 'bc', e: '🔍', l: 'Bureau de contrôle', d: 'Contrôle technique, visites, avis, PV', owner: 'bcontrole',
    mods: ['projet', 'plans', 'reserves', 'reception', 'photos', 'forms', 'rapports', 'constats', 'equipe', 'files'], svcs: ['direction', 'qualite', 'doc'] },
  // v1.0.3xx (demande du propriétaire, 22/11/2026, comparaison avec un kit d'architecture externe) : OPC n'existait
  // qu'en tant que service à l'intérieur d'une Entreprise (point 17, aut_15) — ajouté ici comme organisme à part
  // entière, au même niveau que BET/Architecte/MOA/Bureau de contrôle, sans toucher à aucun type existant.
  { k: 'opc', e: '🧭', l: 'OPC (Ordonnancement, Pilotage, Coordination)', d: 'Coordination des lots, planning général, réunions de chantier', owner: 'opc',
    mods: ['projet', 'plans', 'reserves', 'photos', 'forms', 'rapports', 'constats', 'equipe', 'files'], svcs: ['direction', 'methodes', 'doc'] },
  { k: 'labo', e: '🧪', l: 'Laboratoire', d: 'Essais béton, sols, granulats, aciers', owner: 'labo',
    mods: ['projet', 'plans', 'reception', 'photos', 'forms', 'rapports', 'constats', 'calc', 'equipe', 'files'], svcs: ['direction', 'labo', 'doc'] },
  { k: 'topo', e: '📍', l: 'Cabinet de topographie', d: 'Implantations, levés, récolements', owner: 'cheftopo',
    mods: ['projet', 'plans', 'photos', 'forms', 'rapports', 'calc', 'equipe', 'files', 'topo', 'materiel'], svcs: ['direction', 'topo', 'materiel'] },
];
// espace personnel (professionnel indépendant) : tous les outils de sa formule, interface de son métier
ORG_TYPES.push(
  { k: 'artisan', e: '🧰', l: 'Artisan', d: 'Maçon, électricien, plombier, peintre…', owner: 'patron',
    mods: ['projet', 'plans', 'reserves', 'photos', 'rapports', 'calc', 'equipe', 'files', 'pointage', 'finance'], svcs: ['direction', 'travaux'] },
  { k: 'fournisseur', e: '🧱', l: 'Fournisseur / commerçant', d: 'Matériaux, outillage, équipements', owner: 'patron',
    mods: ['projet', 'plans', 'photos', 'rapports', 'equipe', 'files', 'materiel', 'finance'], svcs: ['direction', 'logistique', 'admin'] },
  { k: 'loueur', e: '🏗', l: 'Loueur de matériel', d: 'Grues, engins, nacelles, coffrages', owner: 'patron',
    mods: ['projet', 'plans', 'photos', 'rapports', 'equipe', 'files', 'materiel', 'pointage', 'finance'], svcs: ['direction', 'materiel', 'logistique', 'admin'] },
  { k: 'promoteur', e: '🏘️', l: 'Promoteur immobilier', d: 'Programmes immobiliers et commerciaux', owner: 'mo',
    mods: ['projet', 'plans', 'reserves', 'reception', 'photos', 'forms', 'rapports', 'constats', 'equipe', 'files', 'finance'], svcs: ['direction', 'qualite', 'doc', 'admin'] },
  { k: 'formation', e: '🎓', l: 'Établissement de formation', d: 'Écoles, centres de formation BTP', owner: 'patron',
    mods: ['projet', 'plans', 'photos', 'rapports', 'calc', 'equipe', 'files'], svcs: ['direction', 'doc', 'admin'] },
);
const ORG_PERSO = { k: 'independant', e: '👷', l: 'Espace personnel', d: 'Professionnel indépendant', owner: null, mods: '*', svcs: [] };
const orgTypeOf = (k) => ORG_TYPES.find(t => t.k === k) || (k === 'independant' ? ORG_PERSO : ORG_TYPES[0]);
// contact à remplacer par l'adresse définitive (support@votredomaine) avant tout lancement public
const SUPPORT_EMAIL = 'contact@chantierpro.ma';

// ---------- Partage externe : donner à une entreprise/personne d'une AUTRE entreprise SiteTeam un accès limité à UN projet précis.
// L'intervenant garde son propre compte et sa propre entreprise (son « espace ») : il ne devient pas membre de l'entreprise qui partage,
// et ne voit que ce projet, selon les opérations cochées (consulter / répondre / télécharger). v1 : le périmètre exact (documents/lots) est
// décrit en texte libre par l'administrateur qui partage et consulté par l'intervenant — pas encore de restriction automatique document par
// document. Les échanges (réponses, avis, réserves) sont journalisés sur le partage lui-même.
const SHARE_ENTITIES = [
  ['mo', "Maître d'ouvrage"], ['mod', "Maître d'ouvrage délégué"], ['architecte', 'Architecte'], ['bet', "BET (bureau d'études)"],
  ['bcontrole', 'Bureau de contrôle'], ['labo', 'Laboratoire'], ['topoext', 'Topographe externe'], ['soustraitant', 'Sous-traitant'],
  ['entreprise', 'Entreprise (lot)'], ['opc', 'OPC (coordination)'], ['autre', 'Autre'],
];
const shareEntityLabel = (k) => (SHARE_ENTITIES.find(x => x[0] === k) || [k, k])[1];
// projet multi-organisations (v1.0.19) : rôle d'une organisation partenaire dans le projet
const PARTNER_ROLES = [['jv', 'Membre du groupement (JV)'], ...SHARE_ENTITIES.filter(x => x[0] !== 'autre'), ['fournisseur', 'Fournisseur'], ['loueur', 'Loueur de matériel'], ['autre', 'Autre']];
const partnerRoleLabel = (k) => (PARTNER_ROLES.find(x => x[0] === k) || [k, k || '—'])[1];
// accès proposés par défaut selon le rôle (le titulaire ajuste ; au plus « Modifier »)
const PARTNER_DEF = {
  jv: { plans: 2, reserves: 2, reception: 2, photos: 2, forms: 2, rapports: 2, constats: 2, calc: 1, files: 2, topo: 1, hse: 1 },
  mo: { plans: 1, reserves: 1, reception: 1, photos: 1, forms: 1, rapports: 1, files: 1 }, mod: { plans: 1, reserves: 2, reception: 1, photos: 1, forms: 1, rapports: 1, files: 1 },
  architecte: { plans: 2, reserves: 2, photos: 1, rapports: 1, files: 2 }, bet: { plans: 2, reserves: 2, photos: 1, forms: 1, rapports: 1, calc: 1, files: 2 },
  bcontrole: { plans: 1, reserves: 2, reception: 1, photos: 1, forms: 1, rapports: 1, constats: 2, files: 1 }, labo: { plans: 1, reception: 1, photos: 1, forms: 2, rapports: 1, files: 2 },
  topoext: { plans: 2, photos: 1, topo: 2, files: 1 }, soustraitant: { plans: 1, reserves: 2, photos: 2, rapports: 1, files: 1 }, entreprise: { plans: 1, reserves: 2, photos: 2, rapports: 1, files: 1 },
};
// liaison automatique service interne ↔ rôle de l'organisation partenaire, à l'acceptation de l'invitation (point 1 des demandes)
// toujours modifiable ensuite : menu « ⋯ sur l'organisation › Lier à un service interne… » (derrière flag('svclink'))
const PARTNER_SVC_AUTO = { bcontrole: 'qualite', bet: 'etudes', architecte: 'etudes', mo: 'direction', mod: 'direction', labo: 'labo', topoext: 'topo', soustraitant: 'travaux', entreprise: 'travaux', opc: 'methodes' };
const autoSvcForRole = (role) => { const k = PARTNER_SVC_AUTO[role]; return k && TM_SERVICES.some(z => z.k === k) ? k : ''; };

// ---------- Services, rôles, permissions ----------
const TM_SERVICES = [
  { k: 'direction', l: 'Direction', c: '#334155' }, { k: 'travaux', l: 'Travaux', c: '#2563eb' }, { k: 'ferraillage', l: 'Ferraillage', c: '#dc2626' },
  { k: 'centrale', l: 'Centrale à béton', c: '#64748b' }, { k: 'materiel', l: 'Matériel', c: '#ca8a04' }, { k: 'topo', l: 'Topographie', c: '#0d9488' },
  { k: 'qualite', l: 'Qualité', c: '#16a34a' }, { k: 'hse', l: 'HSE', c: '#ea580c' }, { k: 'metre', l: 'Métré', c: '#7c3aed' },
  { k: 'bim', l: 'Méthodes / Planning / BIM', c: '#0891b2' }, { k: 'logistique', l: 'Logistique', c: '#a16207' }, { k: 'doc', l: 'Documentation', c: '#0ea5e9' },
  { k: 'labo', l: 'Laboratoire', c: '#8b5cf6' }, { k: 'admin', l: 'Administration & finance', c: '#a855f7' },
  { k: 'achats', l: 'Achats & approvisionnement', c: '#b45309' },
  { k: 'magasin', l: 'Magasin & stocks', c: '#92400e' },
  { k: 'rh', l: 'Ressources humaines & personnel', c: '#7c3aed' },
  { k: 'pointage', l: 'Pointage & effectifs', c: '#0891b2' },
  { k: 'maintenance', l: 'Maintenance & parc matériel', c: '#ca8a04' },
  { k: 'methodes', l: 'Méthodes & planification', c: '#0e7490' },
  { k: 'etudes', l: 'Études techniques', c: '#0369a1' },
  { k: 'contrats', l: 'Marchés, métrés & contrats', c: '#6d28d9' },
  { k: 'transport', l: 'Transport & logistique', c: '#a16207' },
  { k: 'externe', l: 'Intervenants externes', c: '#db2777' },
];
// services remplacés par des services plus précis (v1.0.21) : gardés pour les membres existants, plus proposés aux nouvelles organisations
const SERVICES_LEGACY = ['logistique'];
// modules (= droits) : projet (infos, rappels, constats, 3D…), plans, réserves, réception & bétonnage, photos, formulaires, rapports, constats, calculs, équipe, fichiers
// v1.0.57 : fonctions premium, réglées par pack depuis le panneau (gratuites, payantes, période d'essai) et offertes à un espace
const PREMIUM = [['cmp', 'Comparer plans, niveaux et indices'], ['pdf', 'Outils PDF (fusionner, diviser, changer le format)'], ['dwg', 'DWG / DXF → PDF (tracer, plusieurs DWG)'],
  ['report', 'Générer les rapports PDF'], ['plansend', 'Envoyer un plan annoté'], ['plansendhq', 'Plan annoté haute précision (vectoriel, comme AutoCAD)'], ['photopdf', 'PDF des pins photos (4 photos / page)']];
const MODS = [['projet', 'Projet (infos, rappels, 3D)'], ['plans', 'Plans & maquettes'], ['reserves', 'Réserves / tâches'], ['reception', 'Suivi technique (réception, bétonnage, suivis)'], ['photos', 'Photos'],
  ['forms', 'Formulaires / PV'], ['rapports', 'Rapports journaliers'], ['constats', 'Constats / NC'], ['calc', 'Calculs & topo'], ['equipe', 'Équipe du projet'], ['files', 'Fichiers'],
  ['topo', 'Topographie (implantations, levés)'], ['centrale', 'Centrale à béton (commandes, BL)'], ['materiel', 'Matériel & stock'], ['pointage', 'Pointage & effectifs'], ['hse', 'HSE (sécurité)'],
  ['finance', 'Financier, TCE, avenants & sous-traitants']];
const LEVELS = ['Aucun accès', 'Voir', 'Modifier', 'Valider', 'Administrer'];
// droits par rôle : chiffres dans l'ordre de MODS (0 aucun · 1 voir · 2 modifier · 3 valider · 4 administrer)
const TM_ROLES = [
  ['patron', 'Patron / Gérant', 'direction', '4444444444444444', 1], ['dirprojet', 'Directeur de projet', 'direction', '4444444444444444', 1],
  ['dirtravaux', 'Directeur travaux', 'travaux', '3333333333333333'], ['conducteur', 'Conducteur de travaux', 'travaux', '2233223222222232'],
  ['techtravaux', 'Technicien travaux', 'travaux', '2122222221222222'], ['chefchantier', 'Chef de chantier', 'travaux', '2122212221222222'],
  ['chefequipe', "Chef d'équipe", 'travaux', '1111201011211121'], ['caporal', 'Caporal', 'travaux', '1111201011211121'],
  ['condferraillage', 'Conducteur travaux ferraillage', 'ferraillage', '2233223222222232'], ['techferraillage', 'Technicien ferraillage', 'ferraillage', '2122222221222222'],
  ['chefchantierfer', 'Chef de chantier ferraillage', 'ferraillage', '2122212221222222'], ['chefequipefer', "Chef d'équipe ferrailleurs", 'ferraillage', '1111201011211121'],
  ['caporalfer', 'Caporal ferraillage', 'ferraillage', '1111201011211121'],
  ['respcentrale', 'Responsable centrale à béton', 'centrale', '1102102020204221'], ['pilotecentrale', 'Pilote centrale', 'centrale', '1001201010203011'],
  ['laborantin', 'Laborantin centrale', 'centrale', '1002222010202011'], ['chefparc', 'Chef de parc toupies', 'centrale', '1001201010203021'],
  ['chauffeur', 'Chauffeur toupie', 'centrale', '1001200000202001'], ['pompiste', 'Pompiste', 'centrale', '1001200000202001'],
  ['respmateriel', 'Responsable matériel', 'materiel', '1100202010200421'], ['magmateriel', 'Magasinier matériel', 'materiel', '1000201000200311'],
  ['mecanicien', 'Mécanicien', 'materiel', '1000201000200201'], ['conducteurengin', "Conducteur d'engins", 'materiel', '1000201000200101'],
  ['cheftopo', 'Chef topographe', 'topo', '2211222030241011'], ['techtopo', 'Technicien topographe', 'topo', '2100222020231011'], ['topoext', 'Topographe extérieur', 'topo', '1100220020221001'],
  ['dirqualite', 'Directeur qualité', 'qualite', '3234343424311002'], ['ingqualite', 'Ingénieur qualité', 'qualite', '2233232323211001'],
  ['respqualite', 'Responsable qualité', 'qualite', '2233231310221112'], ['techqualite', 'Technicien qualité', 'qualite', '2133221210221111'],
  ['ctrlqualite', 'Contrôleur qualité', 'qualite', '1122220100100001'],
  ['resphse', 'Responsable HSE', 'hse', '2120231300211114'], ['animhse', 'Animateur HSE', 'hse', '2120220200211113'],
  ['metreur', 'Métreur', 'metre', '1211111130211110'], ['bimmanager', 'BIM manager', 'bim', '2300100020210000'], ['projeteur', 'Projeteur', 'bim', '1200000010210000'],
  ['respachats', 'Responsable achats', 'achats', '1100201000200311'],
  ['acheteur', 'Acheteur', 'achats', '1000201000200211'],
  ['chefmagasin', 'Chef magasin', 'magasin', '1100201000200311'],
  ['magasinierstock', 'Magasinier stock', 'magasin', '1000201000200211'],
  ['responsablerh', 'Responsable RH', 'rh', '1100102002200041'],
  ['gestionnairepersonnel', 'Gestionnaire du personnel', 'rh', '1000102002200031'],
  ['responsablepointage', 'Responsable pointage', 'pointage', '1000102002200041'],
  ['agentpointage', 'Pointeur chantier', 'pointage', '1000102002200031'],
  ['chefmaintenance', 'Responsable maintenance', 'maintenance', '1100202010200421'],
  ['technicienmaintenance', 'Technicien maintenance', 'maintenance', '1000201000200201'],
  ['responsablemethodes', 'Responsable méthodes', 'methodes', '2300100020210000'],
  ['planificateur', 'Planificateur', 'methodes', '1200100020210000'],
  ['ingetudes', 'Ingénieur études', 'etudes', '2300100020210000'],
  ['gestionnairecontrats', 'Gestionnaire contrats', 'contrats', '1211111130211110'],
  ['responsabletransport', 'Responsable transport', 'transport', '1100202010200421'],
  ['magasinier', 'Magasinier', 'logistique', '1000201000200311'], ['resppointage', 'Responsable pointage', 'logistique', '1000102002200041'], ['pointeur', 'Pointeur', 'logistique', '1000102002200031'],
  ['mo', "Maître d'ouvrage", 'externe', '1111111101111001'], ['mod', "Maître d'ouvrage délégué", 'externe', '1111111101111001'], ['architecte', 'Architecte', 'externe', '1221101101110000'],
  ['bet', "BET (bureau d'études)", 'externe', '1221111211111001'], ['bcontrole', 'Bureau de contrôle', 'externe', '1121111201111001'], ['labo', 'Laboratoire', 'externe', '1001220000102000'],
  ['soustraitant', 'Sous-traitant', 'externe', '1120201001211011'],
  // v1.0.3xx (22/11/2026) : organisme OPC — même service « externe » que les autres intervenants (bet, bcontrole, labo…)
  ['opc', 'OPC (Ordonnancement, Pilotage, Coordination)', 'externe', '1121111211111001'],
  ['respdoc', 'Responsable documentation', 'qualite', '2311131101300000'], ['agentdoc', 'Agent documentation', 'qualite', '1211121101200000'],
  ['resplabo', 'Responsable laboratoire', 'labo', '2113232221202001'], ['techlabo', 'Technicien laboratoire', 'labo', '1112221121201001'],
  ['respadmin', 'Responsable administratif & financier', 'travaux', '2110111012200131'], ['comptable', 'Comptable / RH', 'travaux', '1000011011200120'],
].map(([k, l, s, p, adm]) => ({ k, l, s, perms: Object.fromEntries(MODS.map(([m], i) => [m, +p[i] || 0])), admin: !!adm }));
// module « finance » (ajouté avec les outils de Chantier) : accès par défaut selon le poste (les administrateurs ont tout)
{ const FIN = { dirqualite: 1, respadmin: 3, comptable: 2, dirtravaux: 3, conducteur: 1, condferraillage: 1, metreur: 3, respmateriel: 1, resppointage: 1, mo: 1, mod: 1, bet: 1,
    respachats: 2, acheteur: 1, chefmagasin: 1, responsablerh: 2, responsablepointage: 1, chefmaintenance: 1, gestionnairecontrats: 3, responsabletransport: 1 };
  TM_ROLES.forEach(r => { r.perms.finance = r.admin ? 4 : (FIN[r.k] || 0); }); }
// rang hiérarchique dans le service (1 = le plus haut) : sert à l'organigramme, à la délégation et à la validation
const ROLE_RANK = { dirqualite: 1, ingqualite: 2, respqualite: 3, techqualite: 4, ctrlqualite: 5,
  respachats: 1, acheteur: 2, chefmagasin: 1, magasinierstock: 2, responsablerh: 1, gestionnairepersonnel: 2, responsablepointage: 1, agentpointage: 2,
  chefmaintenance: 1, technicienmaintenance: 2, responsablemethodes: 1, planificateur: 2, ingetudes: 1, gestionnairecontrats: 1, responsabletransport: 1 };
// postes remplacés par ceux des nouveaux services (même métier) : un membre existant garde son poste, mais ils ne sont plus proposés
const ROLE_LEGACY = { magasinier: 'magasinierstock', resppointage: 'responsablepointage', pointeur: 'agentpointage' };
TM_ROLES.forEach(r => { r.rank = ROLE_RANK[r.k] || (r.admin ? 1 : 3); });
// services ouverts : on travaille service par service, les autres restent fermés (🔒) — liste modifiable par le Super Admin (config/services)
let SERVICES_OPEN = ['direction', 'qualite', 'externe', 'perso'];
const svcOpen = (k) => SERVICES_OPEN.includes('*') || SERVICES_OPEN.includes(k);
// postes de l'organisation : postes de base (renommables, désactivables) + postes créés par l'organisation (companies/{cid}/postes)
let ROLE_CFG = {}, ROLE_CUSTOM = [];
const allRoles = () => [...TM_ROLES.filter(r => !(ROLE_CFG[r.k] || {}).disabled).map(r => (ROLE_CFG[r.k] && ROLE_CFG[r.k].l ? { ...r, l: ROLE_CFG[r.k].l } : r)), ...ROLE_CUSTOM.filter(r => !r.disabled)];
const ROLE_PROPRIO = { k: 'proprietaire', l: 'Propriétaire de l\'espace', s: 'perso', perms: {}, admin: true };
const ROLE_COLLAB = { k: 'collaborateur', l: 'Collaborateur (projet partagé)', s: 'perso', perms: {}, admin: false };
const tmRoleOf = (k) => { if (k === 'proprietaire') return ROLE_PROPRIO; if (k === 'collaborateur') return ROLE_COLLAB;
  const c = ROLE_CUSTOM.find(r => r.k === k); if (c) return c;
  const b = TM_ROLES.find(r => r.k === k); if (b) return ROLE_CFG[k] && ROLE_CFG[k].l ? { ...b, l: ROLE_CFG[k].l } : b;
  return { k, l: k, s: 'externe', perms: {}, admin: false, rank: 9 }; };
const metierOf = (k) => TM_ROLES.find(r => r.k === k) || null;
const serviceOf = (k) => TM_SERVICES.find(s => s.k === k) || TM_SERVICES[TM_SERVICES.length - 1];
// magasin local → module (sous-collection Firestore)
const STORE_MOD = { projects: 'projet', folders: 'plans', plans: 'plans', links: 'plans', tasks: 'reserves', receptions: 'reception', dsmodeles: 'reception', dsdossiers: 'reception', forms: 'forms', reports: 'rapports', files: 'files', items: '*' };
// éléments des espaces (store « items ») : module selon le type
const KIND_MOD = { impl: 'topo', leve: 'topo', cmd: 'centrale', bl: 'centrale', mat: 'materiel', stock: 'materiel', pt: 'pointage', hse: 'hse', rdt: 'rapports', sqa: 'projet', sqz: 'projet', sqe: 'projet', mta: 'projet', mtd: 'projet', mtm: 'projet', ogt: 'equipe', ogw: 'equipe', ogh: 'equipe', oga: 'equipe', ogm: 'equipe' };   // suivi quantitatif + Matériaux (ferraillage) : sans cette entrée un « kind » n'est jamais envoyé au serveur
Object.assign(KIND_MOD, { hseo: 'hse' });   // objets HSE dessinés sur les plans (calques)
Object.assign(KIND_MOD, { ogt: 'pointage', ogw: 'pointage', ogm: 'pointage', oga: 'pointage', ogh: 'pointage' });   // organisation : équipes, ouvriers, appartenances et affectations datées
const modOf = (store, rec) => store === 'items' ? KIND_MOD[(rec || {}).kind] : STORE_MOD[store];
// section de l'application → module
// rubriques issues de Chantier : rattachées au module SiteTeam le plus proche (visibilité selon le poste)
const SECTION_MOD = { fichiers: 'files', hseplans: 'plans', avancement: 'projet', suiviq: 'projet', materiaux: 'projet', equipes: 'pointage', clauses: 'forms', gestion: 'materiel', finance: 'finance', tce: 'finance', avenants: 'finance', st: 'finance',
  planning: 'projet', lotsuivi: 'projet', ptools: 'projet', quality360: 'projet', reunions: 'forms', pointage: 'pointage', rfi: 'forms', visa: 'forms', labo: 'reception', hse: 'hse', org: 'equipe',
  dashboard: 'projet', plans: 'plans', tasks: 'reserves', reception: 'reception', beton: 'reception', photos: 'photos', forms: 'forms', reports: 'rapports',
  constat: 'constats', models3d: 'plans', maquette: 'plans', calc: 'calc', team: 'equipe', settings: 'projet', docq: 'files', histo: 'projet', orgs: 'projet', monespace: 'projet', tabproj: 'projet', localisation: 'projet', visio: 'projet' };

// v1.0.34 : bibliothèque de chaque service. Socle commun + outils du métier. Les PV de réception (ferraillage) relèvent de la Qualité ;
// les Travaux gardent le programme de bétonnage. Les droits du poste (0 à 4) s'appliquent toujours en plus.
const LIB_CORE = ['ptools', 'dashboard', 'plans', 'fichiers', 'tasks', 'photos', 'reports', 'team', 'org', 'settings', 'histo', 'monespace', 'tabproj', 'localisation', 'visio'];
const SVC_LIB = {
  travaux: ['lotsuivi', 'avancement', 'suiviq', 'equipes', 'planning', 'reunions', 'beton', 'calc', 'models3d', 'pointage', 'gestion'],
  ferraillage: ['lotsuivi', 'avancement', 'planning', 'beton', 'calc', 'models3d', 'gestion'],
  centrale: ['beton', 'labo', 'gestion', 'pointage'],
  materiel: ['gestion', 'pointage', 'planning'], maintenance: ['gestion', 'pointage', 'planning'],
  logistique: ['gestion', 'pointage', 'planning'], transport: ['gestion', 'pointage', 'planning'],
  achats: ['gestion', 'finance', 'planning'], magasin: ['gestion', 'pointage'],
  topo: ['calc', 'models3d', 'maquette', 'avancement'],
  qualite: ['reception', 'beton', 'quality360', 'forms', 'constat', 'labo', 'docq', 'clauses', 'visa', 'rfi'],
  labo: ['labo', 'beton', 'forms', 'docq'],
  hse: ['hse', 'hseplans', 'constat', 'forms', 'pointage', 'reunions'],
  metre: ['calc', 'finance', 'tce', 'avenants', 'st', 'avancement', 'models3d'], contrats: ['finance', 'tce', 'avenants', 'st', 'clauses', 'docq'],
  bim: ['lotsuivi', 'planning', 'models3d', 'maquette', 'calc', 'avancement', 'rfi', 'visa', 'reunions'], methodes: ['lotsuivi', 'planning', 'models3d', 'maquette', 'calc', 'avancement', 'reunions'],
  etudes: ['calc', 'rfi', 'visa', 'models3d', 'maquette', 'docq'], doc: ['docq', 'forms', 'visa', 'rfi', 'clauses', 'reunions'],
  admin: ['finance', 'tce', 'avenants', 'st', 'pointage', 'clauses', 'docq'], rh: ['pointage', 'hse'], pointage: ['pointage'],
  externe: [],
};

const FIRESTORE_RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    function signed() { return request.auth != null; }
    function memPath(cid) { return /databases/$(db)/documents/companies/$(cid)/members/$(request.auth.uid); }
    // compte bloqué par le Super Admin (users/{uid}.blocked) : plus aucun accès aux organisations, projets et fichiers
    function okUser() { return !exists(/databases/$(db)/documents/users/$(request.auth.uid)) || get(/databases/$(db)/documents/users/$(request.auth.uid)).data.get('blocked', false) != true; }
    // v1.0.53 : accès d'un membre limité dans le temps (members.until, posé par l'administrateur ou le Super Admin) — passé la date, plus d'accès
    function memLive(cid) { return get(memPath(cid)).data.get('until', null) == null || get(memPath(cid)).data.until > request.time; }
    function isMem(cid) { return signed() && exists(memPath(cid)) && okUser() && memLive(cid); }
    function mem(cid) { return get(memPath(cid)).data; }
    function isAdmin(cid) { return isMem(cid) && mem(cid).admin == true; }
    function lvl(cid, m) { return mem(cid).perms.get(m, 0); }
    // organisation suspendue par le Super Admin : ses projets ne sont plus accessibles (rien n'est effacé)
    // v1.0.57 : … et espace dont l'accès a pris fin (accessUntil), ou espace personnel non autorisé quand l'accès est « sur code uniquement »
    function live(cid) { return !exists(/databases/$(db)/documents/companies/$(cid)) || coLive(get(/databases/$(db)/documents/companies/$(cid)).data); }
    function coLive(c) { return c.get('planStatus', '') != 'suspendu' && (c.get('accessUntil', null) == null || c.accessUntil > request.time)
      && (c.get('kind', '') != 'perso' || c.get('allowed', false) == true || licOwner() || !exists(/databases/$(db)/documents/config/app) || get(/databases/$(db)/documents/config/app).data.get('inviteOnly', false) != true); }
    function teamsOn(cid) { let c = co(cid); return c.get('teamsVersion', 0) == 1 && !(c.get('plan', 'basic') in ['basic', 'pro', 'personnel']); }
    function teamAllowed(cid, d) { return !teamsOn(cid) || isAdmin(cid) || d.get('teamEnabled', false) == false || request.auth.uid in d.get('teamUids', []); }
    function baseProj(cid, pid) { return (isAdmin(cid) || mem(cid).allProjects == true || pid in mem(cid).projects) && live(cid); }
    function canProj(cid, pid) { return baseProj(cid, pid) && (!exists(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)) || teamAllowed(cid, get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)).data)); }
    function inv(code) { return get(/databases/$(db)/documents/invites/$(code)).data; }
    function invLive(code) { return inv(code).used == false && inv(code).get('status', 'valide') == 'valide' && (inv(code).get('expiresAt', null) == null || inv(code).expiresAt > request.time); }
    function memOf(cid, u) { return get(/databases/$(db)/documents/companies/$(cid)/members/$(u)).data; }
    // validation des PV (module forms) : brouillon → soumis par l'auteur ; validé / refusé seulement par un responsable
    // (administrateur, niveau Administrer, ou niveau Valider ET responsable direct de l'auteur) — jamais par l'auteur lui-même
    function validator(cid, d) {
      return d.get('aut', '') != request.auth.uid && (isAdmin(cid) || lvl(cid, 'forms') >= 4
        || (lvl(cid, 'forms') >= 3 && d.get('aut', '') != '' && exists(/databases/$(db)/documents/companies/$(cid)/members/$(d.aut))
            && memOf(cid, d.aut).get('managerUid', '') == request.auth.uid));
    }
    function vOk(cid) {
      let d = request.resource.data;
      let n = d.get('vst', 'brouillon');
      let o = resource == null ? 'brouillon' : resource.data.get('vst', 'brouillon');
      return (resource == null || d.get('aut', '') == resource.data.get('aut', ''))
        && ((o != 'valide' && (n == o || n == 'brouillon' || n == 'soumis'))
          || (n in ['valide', 'refuse'] && d.get('vby', '') == request.auth.uid && validator(cid, d)));
    }
    function co(cid) { return get(/databases/$(db)/documents/companies/$(cid)).data; }
    // code pack (créé par le Super Admin) : ouvre un pack à la personne qui l'entre, une fois par personne, dans la limite des utilisations
    function pc(code) { return get(/databases/$(db)/documents/packCodes/$(code)).data; }
    function codeOk(code) {
      return code is string && exists(/databases/$(db)/documents/packCodes/$(code)) && pc(code).status == 'valide' && pc(code).uses < pc(code).maxUses
        && !(request.auth.uid in pc(code).usedBy) && (pc(code).get('expiresAt', null) == null || pc(code).expiresAt > request.time)
        && (!pc(code).get('beta', false) || request.auth.token.get('email_verified', false) == true);
    }
    // v1.0.3xx : accès par service autonome — un code lié à un service précis (packCodes.svc) n'ouvre QUE ce service
    // (companies.kind == 'service' && companies.svcKey == packCodes.svc) ; un code « pack » sans svc n'ouvre jamais
    // un service autonome (chaque service se verrouille à part) mais reste valable pour individuel/organisation comme avant
    // v1.0.3xx (suite) : anti-partage — un code créé avec packCodes.email (celui de la personne qui a demandé/payé)
    // n'est utilisable que par ce compte précis ; sans email sur le code (ancien code, ou code manuel générique
    // laissé vide), le comportement reste inchangé (n'importe quel compte peut l'utiliser, dans la limite de maxUses).
    // v1.0.3xx (point 17) : « Entreprise » (kind « entreprise ») — plusieurs services autonomes dans UN SEUL espace,
    // chacun verrouillé à part (packCodes.svc == une clé du catalogue, ajoutée à companies.svcKeys) OU débloqué en
    // un coup par un code « Entreprise complète » (packCodes.svc == 'ALL' → companies.allSvc). Seul companies/update
    // appelle cette branche (la création d'une Entreprise est toujours gratuite et vide, voir companies.create
    // ci-dessous) : resource existe donc toujours ici, jamais à la création.
    function codePlanOk(cid, d) {
      let used = getAfter(/databases/$(db)/documents/packCodes/$(d.packCode)).data;
      return codeOk(d.packCode) && used.lastUsedCid == cid
        && used.uses == pc(d.packCode).uses + 1 && used.usedBy == pc(d.packCode).usedBy.concat([request.auth.uid])
        && d.plan == pc(d.packCode).plan
        && (d.get('kind', 'org') == 'entreprise'
              ? (pc(d.packCode).get('svc', null) == 'ALL'
                    ? d.get('allSvc', false) == true && d.get('svcKeys', []) == resource.data.get('svcKeys', [])
                    : (d.get('allSvc', false) == resource.data.get('allSvc', false)
                        && pc(d.packCode).get('svc', null) != null && pc(d.packCode).svc != 'ALL'
                        && d.get('svcKeys', []) == resource.data.get('svcKeys', []).concat([pc(d.packCode).svc])))
              : (d.get('kind', 'org') != 'service'
                    ? pc(d.packCode).get('svc', null) == null
                    : pc(d.packCode).get('svc', null) == d.get('svcKey', null)))
        && (pc(d.packCode).get('email', null) == null || pc(d.packCode).email == request.auth.token.get('email', '').lower())
        && ((pc(d.packCode).days == 0 && d.planStatus == 'actif')
          || (pc(d.packCode).days > 0 && d.planStatus == 'essai' && d.trialEndsAt <= request.time + duration.value(pc(d.packCode).days + 1, 'd')));
    }
    function maxLvl2(p) { return p.keys().hasOnly(['projet', 'plans', 'reserves', 'reception', 'photos', 'forms', 'rapports', 'constats', 'calc', 'equipe', 'files', 'topo', 'centrale', 'materiel', 'pointage', 'hse', 'finance']) && p.get('projet', 0) <= 2 && p.get('plans', 0) <= 2 && p.get('reserves', 0) <= 2 && p.get('reception', 0) <= 2 && p.get('photos', 0) <= 2 && p.get('forms', 0) <= 2 && p.get('rapports', 0) <= 2 && p.get('constats', 0) <= 2 && p.get('calc', 0) <= 2 && p.get('equipe', 0) <= 2 && p.get('files', 0) <= 2 && p.get('topo', 0) <= 2 && p.get('centrale', 0) <= 2 && p.get('materiel', 0) <= 2 && p.get('pointage', 0) <= 2 && p.get('hse', 0) <= 2 && p.get('finance', 0) <= 2; }
    // espace personnel : seulement des « collaborateurs » sur UN projet, au plus « Modifier », jamais admin, et seulement en pack Pro
    function persoOK(d) { return co(d.cid).get('kind', 'org') != 'perso' || (d.admin == false && d.allProjects == false && d.projects.size() == 1
      && d.role == 'collaborateur' && co(d.cid).get('plan', '') == 'pro' && maxLvl2(d.perms)); }
    // personne autorisée à créer un code d'accès : administrateur, ou poste avec « Équipe » au niveau Valider (3) ou plus,
    // qui ne peut donner ni plus de droits ni plus de projets qu'elle n'en a, ni le statut d'administrateur
    function canInvite(cid) { return isMem(cid) && (mem(cid).admin == true || lvl(cid, 'equipe') >= 3 || mem(cid).get('canInvite', false) == true); }
    function permsWithin(cid, p) {
      let m = mem(cid).perms;
      return p.keys().hasOnly(['projet', 'plans', 'reserves', 'reception', 'photos', 'forms', 'rapports', 'constats', 'calc', 'equipe', 'files', 'topo', 'centrale', 'materiel', 'pointage', 'hse', 'finance'])
        && p.get('projet', 0) <= m.get('projet', 0) && p.get('plans', 0) <= m.get('plans', 0) && p.get('reserves', 0) <= m.get('reserves', 0)
        && p.get('reception', 0) <= m.get('reception', 0) && p.get('photos', 0) <= m.get('photos', 0) && p.get('forms', 0) <= m.get('forms', 0)
        && p.get('rapports', 0) <= m.get('rapports', 0) && p.get('constats', 0) <= m.get('constats', 0) && p.get('calc', 0) <= m.get('calc', 0)
        && p.get('equipe', 0) <= m.get('equipe', 0) && p.get('files', 0) <= m.get('files', 0) && p.get('topo', 0) <= m.get('topo', 0)
        && p.get('centrale', 0) <= m.get('centrale', 0) && p.get('materiel', 0) <= m.get('materiel', 0) && p.get('pointage', 0) <= m.get('pointage', 0)
        && p.get('hse', 0) <= m.get('hse', 0) && p.get('finance', 0) <= m.get('finance', 0);
    }
    function projWithin(cid, d) { return mem(cid).allProjects == true || (d.allProjects == false && d.projects.hasOnly(mem(cid).projects)); }
    // projet multi-organisations : une organisation partenaire (BET, MOA, architecte, labo, membre du groupement…) accède au projet
    // d'une autre organisation, seulement aux modules accordés (au plus « Modifier ») et seulement depuis son espace actif ;
    // chaque membre du partenaire garde en plus ses propres droits dans sa propre organisation (le plus petit des deux s'applique)
    function wsOf() { return get(/databases/$(db)/documents/users/$(request.auth.uid)).data.get('companyId', ''); }
    function partOf(cid, pid, o) { return get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/partners/$(o)).data; }
    function pOk(cid, pid, mod, n) {
      let o = wsOf();
      return signed() && o != '' && o != cid && exists(memPath(o)) && okUser() && partnerModule(cid, pid, o, mod, n);
    }
    function partnerModule(cid, pid, o, mod, n) {
      let member = mem(o);
      let partner = partOf(cid, pid, o);
      return (member.get('until', null) == null || member.until > request.time)
        && partner != null && partner.get('status', '') == 'actif' && partner.mods.get(mod, 0) >= n
        && member.perms.get(mod, 0) >= n && (member.allProjects == true || pid in member.projects)
        && live(o) && live(cid);
    }
    // groupement (JV) : l'administrateur de l'organisation « mandataire » gère aussi les partenaires du projet
    function mandAdmin(cid, pid) {
      let o = wsOf();
      return signed() && o != '' && o != cid && get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)).data.get('jv', {}).get('mand', '') == o
        && isAdmin(o) && exists(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/partners/$(o));
    }
    function projAcc(cid, pid) { return (isMem(cid) && canProj(cid, pid)) || pOk(cid, pid, 'projet', 1); }

    // profil : la personne elle-même ; le blocage (blocked) ne se change que par le Super Admin
    match /users/{uid} {
      allow read: if (signed() && request.auth.uid == uid) || licOwner();
      allow create: if signed() && request.auth.uid == uid && request.resource.data.get('blocked', false) == false;
      allow update: if (signed() && request.auth.uid == uid && !request.resource.data.diff(resource.data).affectedKeys().hasAny(['blocked', 'blockedAt', 'blockedWhy']))
        || (licOwner() && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['blocked', 'blockedAt', 'blockedWhy']))
        // v1.0.55 : le Super Admin ouvre à la personne l'espace personnel qu'il vient de lui créer (et seulement un espace dont elle est propriétaire)
        || (licOwner() && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['companyId', 'workspaces'])
          && get(/databases/$(db)/documents/companies/$(request.resource.data.companyId)).data.ownerUid == uid);
      // Le profil porte la décision de blocage. Une suppression par un compte bloqué la ferait disparaître.
      allow delete: if signed() && request.auth.uid == uid && resource.data.get('blocked', false) != true;
    }
    // panneau d'administration (Super Admin) : vues globales en lecture
    match /{path=**}/projects/{pid} { allow read: if licOwner(); }
    match /{path=**}/members/{uid} { allow read: if licOwner(); }
    // erreurs de l'application : chacun envoie les siennes (sans données personnelles), le Super Admin les lit
    // v1.0.53 : journal du Super Admin (Centre de contrôle) : lui seul l'écrit et le lit, sans modification ni suppression
    match /adminLog/{id} {
      allow read, create: if licOwner();
    }
    match /errors/{id} {
      allow create: if signed() && request.resource.data.uid == request.auth.uid && request.resource.data.msg is string && request.resource.data.msg.size() <= 300
        && request.resource.data.keys().hasOnly(['uid', 'cid', 'msg', 'src', 'stack', 'ver', 'platform', 'at']);
      allow read, delete: if licOwner();
    }
    // codes pack : lus un par un par tout compte connecté ; une utilisation = +1 et son propre identifiant, rien d'autre
    function consumesForCompany(code, cid) {
      let target = /databases/$(db)/documents/companies/$(cid);
      return getAfter(target).data.get('packCode', null) == code
        && (!exists(target) || get(target).data.get('packCode', null) != code)
        && codeOk(code)
        && (pc(code).get('email', null) == null || pc(code).email == request.auth.token.get('email', '').lower());
    }
    match /packCodes/{code} {
      allow get: if signed() && (licOwner() || resource == null || !resource.data.get('beta', false)
        || resource.data.email == request.auth.token.get('email', '').lower());
      allow list, delete: if licOwner();
      allow create: if licOwner() && (!request.resource.data.get('beta', false) ||
        (request.resource.data.get('email', '') is string && request.resource.data.email.matches('^[^ @]+@[^ @]+[.][^ @]+$')
          && request.resource.data.email == request.resource.data.email.lower()
          && request.resource.data.maxUses == 1 && request.resource.data.uses == 0
          && request.resource.data.usedBy == [] && request.resource.data.status == 'valide'
          && request.resource.data.expiresAt is timestamp && request.resource.data.expiresAt > request.time
          && request.resource.data.expiresAt <= request.time + duration.value(30, 'd')));
      allow update: if (licOwner() &&
        ((!resource.data.get('beta', false) && !request.resource.data.get('beta', false)) ||
          (resource.data.get('beta', false) && request.resource.data.status == 'revoque'
            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status']))))
        || (signed() && resource.data.status == 'valide' && resource.data.uses < resource.data.maxUses
        && !(request.auth.uid in resource.data.usedBy)
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['uses', 'usedBy', 'lastUsedAt', 'lastUsedCid'])
        && request.resource.data.lastUsedAt == request.time
        && request.resource.data.lastUsedCid is string
        && consumesForCompany(code, request.resource.data.lastUsedCid)
        && request.resource.data.uses == resource.data.uses + 1 && request.resource.data.usedBy == resource.data.usedBy.concat([request.auth.uid]));
    }
    // demandes de pack (la facturation n'est pas en ligne) : la personne dépose, le Super Admin traite
    match /packRequests/{id} {
      allow create: if signed() && request.resource.data.uid == request.auth.uid && request.resource.data.status == 'attente';
      allow read: if licOwner() || (signed() && resource.data.uid == request.auth.uid);
      allow update, delete: if licOwner();
    }
    // annonces du Super Admin : à tous (target = 'all') ou à une personne (target = uid)
    match /annonces/{id} {
      allow read: if licOwner() || (signed() && (resource.data.target == 'all' || resource.data.target == request.auth.uid));
      allow write: if licOwner();
    }

    match /invites/{code} {
      allow get: if signed();
      allow list: if signed() && (isAdmin(resource.data.cid) || resource.data.createdBy == request.auth.uid);
      // un code créé par une personne autorisée (non administrateur) passe toujours par l'approbation d'un administrateur
      allow create: if signed() && request.resource.data.createdBy == request.auth.uid
        && (request.resource.data.get('kind', '') != 'partner' || (request.resource.data.pid is string && request.resource.data.used == false
            && maxLvl2(request.resource.data.mods) && request.resource.data.mods.get('projet', 0) == 1
            && (isAdmin(request.resource.data.cid) || mandAdmin(request.resource.data.cid, request.resource.data.pid))))
        && (request.resource.data.get('kind', '') == 'partner' || persoOK(request.resource.data)) && (request.resource.data.get('kind', '') == 'partner' || isAdmin(request.resource.data.cid)
        || (canInvite(request.resource.data.cid) && request.resource.data.admin == false && request.resource.data.get('needsApproval', false) == true
            && permsWithin(request.resource.data.cid, request.resource.data.perms) && projWithin(request.resource.data.cid, request.resource.data)));
      allow update: if signed() && (isAdmin(resource.data.cid)
        || (resource.data.createdBy == request.auth.uid && request.resource.data.status == 'revoque'
            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'revokedAt']))
        || (invLive(code)
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['used', 'usedBy', 'usedAt'])
        && request.resource.data.usedBy == request.auth.uid));
      allow delete: if signed() && (isAdmin(resource.data.cid) || resource.data.createdBy == request.auth.uid);
    }

    // partage externe (projet précis, accès limité) : créé/géré par l'entreprise propriétaire du projet ; l'intervenant externe
    // (compte d'une autre entreprise, ou sans entreprise) le récupère par code puis ne peut qu'ajouter des réponses, pas modifier le périmètre.
    match /shares/{code} {
      allow get: if signed();
      allow list: if signed() && (isAdmin(resource.data.cid) || resource.data.usedBy == request.auth.uid);
      allow create: if signed() && isAdmin(request.resource.data.cid);
      allow update: if signed() && (isAdmin(resource.data.cid)
        || (resource.data.used == false
            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['used', 'usedBy', 'usedByName', 'usedAt'])
            && request.resource.data.usedBy == request.auth.uid)
        || (resource.data.usedBy == request.auth.uid && resource.data.ops.comment == true
            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['responses'])
            && request.resource.data.responses.size() == resource.data.responses.size() + 1
            && request.resource.data.responses[0:resource.data.responses.size()] == resource.data.responses));
      allow delete: if signed() && isAdmin(resource.data.cid);
    }

    // ---- Application Chantier (ma.chantier.app) : licences « CH- » et suivi, dans le MÊME projet Firebase.
    // Ces règles reproduisent exactement ce que fait www/js/licence.js (branche main) : les téléphones activés
    // par code n'ont pas de compte Firebase (le code sert de secret) ; seul le propriétaire crée et gère les licences.
    function licOwner() { return signed() && request.auth.token.get('email', '').lower() == 'abdessamad.daga94@gmail.com'; }
    function licOf(code) { return get(/databases/$(db)/documents/licences/$(code)).data; }
    match /licences/{code} {
      allow get: if true;
      allow list: if signed() && resource.data.ownerUid == request.auth.uid;
      allow create: if licOwner() && request.resource.data.ownerUid == request.auth.uid;
      allow update: if (signed() && resource.data.ownerUid == request.auth.uid)
        || (resource.data.status == 'active'
            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['device', 'accepted', 'lastSeen', 'version'])
            && (resource.data.get('device', null) == null || resource.data.device.id == request.resource.data.device.id));
      allow delete: if signed() && resource.data.ownerUid == request.auth.uid;
      match /suivi/{id} {
        allow read: if signed() && licOf(code).ownerUid == request.auth.uid;
        allow write: if (signed() && licOf(code).ownerUid == request.auth.uid) || licOf(code).status == 'active';
      }
    }

    // réglages globaux SiteTeam (packs et limites, catalogue) : lus par tous les comptes, modifiés par le Super Admin seulement
    match /config/{doc} {
      allow read: if signed();
      allow write: if licOwner();
    }

    function preservesPersonalIdentity(before, after) {
      return (before.get('kind', 'org') != 'perso' && after.get('kind', 'org') != 'perso')
        || (before.get('kind', 'org') == 'perso' && after.get('kind', 'org') == 'perso'
          && before.ownerUid == after.ownerUid);
    }

    match /companies/{cid} {
      // v1.0.45 : « accès sur code uniquement » (config/app.inviteOnly) — plus de nouvel espace sans le Super Admin ; « allowed » ne se donne que par lui
      // v1.0.55 : le Super Admin peut créer l'espace personnel d'un compte (Centre de contrôle › « Créer son espace »)
      allow create: if !request.resource.data.keys().hasAny(['qualityV3'])
        && (!cid.matches('^perso_.*') || (signed() && cid == 'perso_' + request.resource.data.ownerUid && request.resource.data.get('kind','') == 'perso'))
        && ((licOwner() && request.resource.data.get('kind', '') == 'perso') || signed() && request.resource.data.ownerUid == request.auth.uid
        && (licOwner() || (request.resource.data.get('allowed', false) == false
          && (!exists(/databases/$(db)/documents/config/app) || get(/databases/$(db)/documents/config/app).data.get('inviteOnly', false) != true)))
        && ((request.resource.data.get('planStatus', 'essai') in ['essai', 'gratuit']
            && (request.resource.data.get('plan', 'basic') == 'basic' || licOwner()
              || get(/databases/$(db)/documents/config/plans).data.get(request.resource.data.get('plan', 'basic'), {}).get('open', false) == true)
            // v1.0.3xx : ثغرة corrigée — un service autonome (kind « service », svcKey du catalogue payant) ne se
            // crée plus gratuitement (essai/gratuit, sans packCode) que pour le Super Admin (aperçu interne,
            // packpick.js). Tout autre compte doit passer par un code pack réservé à CE service (codePlanOk
            // ci-dessous, voir Team.obtainAutonomeSvc) — sinon n'importe qui obtenait, sans payer, le même service
            // (Qualité, Travaux, Planning…) que le parcours Pro verrouillé par service.
            && (request.resource.data.get('kind', 'org') != 'service' || licOwner())
            && (request.resource.data.get('svcKey', null) == null || licOwner())
            && (request.resource.data.get('packCode', null) == null || licOwner())
            // v1.0.3xx (point 17) : une « Entreprise » (kind « entreprise ») se crée toujours vide et gratuite
            // (aucun service débloqué d'emblée — demande du propriétaire : « مايكون فيها والو حتا يشري service »).
            // Débloquer un service (ou l'Entreprise complète) se fait ensuite UNIQUEMENT par companies/update +
            // un code pack valide (voir codePlanOk et la règle update ci-dessous) — jamais à la création.
            && (request.resource.data.get('kind', 'org') != 'entreprise'
                || (request.resource.data.get('svcKeys', []).size() == 0 && request.resource.data.get('allSvc', false) != true)))
          || (request.resource.data.get('packCode', null) != null && codePlanOk(cid, request.resource.data))));
      allow read: if isMem(cid) || licOwner();
      // Un espace personnel ne se supprime pas via la gestion des espaces.
      // La suppression explicite du compte Auth reste un parcours distinct.
      allow delete: if signed() && resource.data.ownerUid == request.auth.uid && resource.data.get('kind','org') != 'perso' && !cid.matches('^perso_.*');
      // la formule (pack) ne change que par le Super Admin SiteTeam (plus tard : la facturation)
      allow update: if preservesPersonalIdentity(resource.data, request.resource.data)
          && !request.resource.data.diff(resource.data).affectedKeys().hasAny(['qualityV3'])
          && ((isAdmin(cid) && request.resource.data.get('plan', null) == resource.data.get('plan', null)
          && request.resource.data.get('packCode', null) == resource.data.get('packCode', null)
          && request.resource.data.get('planStatus', null) == resource.data.get('planStatus', null)
          && request.resource.data.get('trialEndsAt', null) == resource.data.get('trialEndsAt', null)
          && request.resource.data.get('allowed', null) == resource.data.get('allowed', null)
          && request.resource.data.get('accessUntil', null) == resource.data.get('accessUntil', null)
          && request.resource.data.get('featGrant', null) == resource.data.get('featGrant', null)
          && request.resource.data.get('modsOn', null) == resource.data.get('modsOn', null)
          && request.resource.data.get('modsOff', null) == resource.data.get('modsOff', null)
          // v1.0.3xx (point 17) : les services débloqués d'une Entreprise (svcKeys, allSvc) ne changent que par un
          // code pack valide (branche codePlanOk ci-dessous), jamais par une modification « libre » de l'administrateur.
          && request.resource.data.get('svcKey', null) == resource.data.get('svcKey', null)
          && request.resource.data.get('svcKeys', []) == resource.data.get('svcKeys', [])
          && request.resource.data.get('allSvc', false) == resource.data.get('allSvc', false)) || licOwner()
        || (isAdmin(cid) && request.resource.data.get('packCode', null) != resource.data.get('packCode', null)
          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['plan', 'planStatus', 'trialEndsAt', 'packCode', 'svcKeys', 'allSvc'])
          && (resource.data.get('kind', 'org') == 'entreprise' ||
            !request.resource.data.diff(resource.data).affectedKeys().hasAny(['svcKeys', 'allSvc']))
          && codePlanOk(cid, request.resource.data)));

      match /members/{uid} {
        allow read: if isMem(cid) || licOwner() || (signed() && uid == request.auth.uid);   // v1.0.53 : on lit toujours sa propre fiche (accès expiré → écran clair)
        allow delete: if signed() && get(/databases/$(db)/documents/companies/$(cid)).data.ownerUid == request.auth.uid;   // v1.1 : le propriétaire retire les membres à la suppression de l'espace
        allow create: if (licOwner() && get(/databases/$(db)/documents/companies/$(cid)).data.ownerUid == uid) || signed() && (isAdmin(cid) || (uid == request.auth.uid && (
          (get(/databases/$(db)/documents/companies/$(cid)).data.ownerUid == request.auth.uid)
          || (request.resource.data.invite is string
              && inv(request.resource.data.invite).get('kind', '') != 'partner'
              && inv(request.resource.data.invite).cid == cid
              && invLive(request.resource.data.invite)
              && inv(request.resource.data.invite).get('needsApproval', false) == false
              && request.resource.data.role == inv(request.resource.data.invite).role
              && request.resource.data.perms == inv(request.resource.data.invite).perms
              && request.resource.data.admin == inv(request.resource.data.invite).admin
              && request.resource.data.allProjects == inv(request.resource.data.invite).allProjects
              && request.resource.data.projects == inv(request.resource.data.invite).projects
              && request.resource.data.get('deny', []) == inv(request.resource.data.invite).get('deny', [])
              && request.resource.data.keys().hasOnly(['name', 'email', 'role', 'service', 'perms', 'admin', 'allProjects', 'projects', 'managerUid', 'zone', 'deny', 'invite', 'createdAt'])
              && getAfter(/databases/$(db)/documents/invites/$(request.resource.data.invite)).data.get('usedBy', '') == request.auth.uid))));
        // délégation en cascade : le responsable direct ajuste les droits, projets, zone et missions de son équipe, sans dépasser les siens
        allow update: if isAdmin(cid) || (isMem(cid) && uid != request.auth.uid && resource.data.get('managerUid', '') == request.auth.uid
          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['perms', 'missions', 'projects', 'allProjects', 'zone'])
          && permsWithin(cid, request.resource.data.perms) && projWithin(cid, request.resource.data));
        // v1.0.63 : le Super Admin règle la durée d'accès et les outils visibles de n'importe quel membre (rien d'autre)
        allow update: if licOwner() && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['until', 'perms']);
        allow delete: if isAdmin(cid) || (signed() && uid == request.auth.uid);
      }
      // demandes d'accès (codes « avec approbation ») : la personne dépose sa demande, un administrateur accepte ou refuse
      match /requests/{uid} {
        allow create: if signed() && uid == request.auth.uid && request.resource.data.status == 'attente'
          && request.resource.data.code is string && inv(request.resource.data.code).cid == cid
          && invLive(request.resource.data.code) && inv(request.resource.data.code).get('needsApproval', false) == true;
        allow read: if signed() && (uid == request.auth.uid || isAdmin(cid));
        allow update, delete: if isAdmin(cid);
      }
      // postes de l'organisation : administrateur ou niveau « Administrer » sur l'équipe (ex. Directeur qualité)
      // annonces du Super Admin à une organisation
      match /annonces/{id} {
        allow read: if isMem(cid) || licOwner();
        allow write: if licOwner();
      }
      match /postes/{pk} {
        allow read: if isMem(cid);
        allow write: if isAdmin(cid) || (isMem(cid) && lvl(cid, 'equipe') >= 4);
      }
      match /private/{doc} {
        allow read: if doc != 'drive' && isMem(cid);
        allow write: if doc != 'drive' && isAdmin(cid);
      }
      // projets d'autres organisations auxquels cette organisation participe (liste locale, gérée par son administrateur)
      match /shared/{pid} {
        allow read: if isMem(cid);
        allow write: if isAdmin(cid);
      }
      // v1.0.280 : rattachement d'un service autonome (espace kind « service ») à une organisation, AVEC CONSENTEMENT.
      // L'organisation demande (statut « demande ») ; seul l'administrateur du service accepte (« actif ») ou refuse. Les deux côtés peuvent révoquer.
      // Ce document n'ouvre AUCUN accès aux données : aucune autre règle ne le lit.
      match /attachments/{svc} {
        allow read: if isAdmin(cid) || isAdmin(svc);
        allow create: if isAdmin(cid) && svc != cid && request.resource.data.status == 'demande' && request.resource.data.org == cid && request.resource.data.svc == svc
          && request.resource.data.by == request.auth.uid && exists(/databases/$(db)/documents/companies/$(svc)) && co(svc).get('kind', '') == 'service';
        allow update: if (isAdmin(svc) && resource.data.status == 'demande' && request.resource.data.status in ['actif', 'refuse']
            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'at']))
          || ((isAdmin(svc) || isAdmin(cid)) && resource.data.status == 'actif' && request.resource.data.status == 'revoque'
            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'at']));
        allow delete: if isAdmin(cid) || isAdmin(svc);
      }
      // miroir côté service : l'administrateur du service y voit les demandes reçues (sans requête sur plusieurs organisations). Même consentement.
      match /attachIn/{o} {
        allow read: if isAdmin(cid) || isAdmin(o);
        allow create: if isAdmin(o) && o != cid && request.resource.data.status == 'demande' && request.resource.data.org == o && request.resource.data.svc == cid
          && request.resource.data.by == request.auth.uid && co(cid).get('kind', '') == 'service';
        allow update: if (isAdmin(cid) && resource.data.status == 'demande' && request.resource.data.status in ['actif', 'refuse']
            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'at']))
          || ((isAdmin(cid) || isAdmin(o)) && resource.data.status == 'actif' && request.resource.data.status == 'revoque'
            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'at']));
        allow delete: if isAdmin(cid) || isAdmin(o);
      }
      // Journal de l'organisation : append-only, administrateurs seulement.
      match /audit/{aid} {
        allow read: if isAdmin(cid);
        allow create: if isAdmin(cid) && request.resource.data.by == request.auth.uid && request.resource.data.at == request.time;
      }
      match /projects/{pid} {
        allow get: if (isMem(cid) && baseProj(cid, pid) && (resource == null || teamAllowed(cid, resource.data))) || pOk(cid, pid, 'projet', 1);
        // liste : la requête doit elle-même se limiter aux projets ouverts ou à ceux où l'on est affecté (sinon refus)
        allow list: if isMem(cid) && live(cid) && (isAdmin(cid) || (mem(cid).allProjects == true && (!teamsOn(cid) || resource.data.teamEnabled == false || request.auth.uid in resource.data.teamUids)));
        allow create: if isMem(cid) && lvl(cid, 'projet') >= 3 && (isAdmin(cid) || (request.resource.data.get('teamEnabled', false) == false && request.resource.data.get('teamUids', []).size() == 0 && request.resource.data.get('affectations', []).size() == 0
          && !request.resource.data.keys().hasAny(['qcollab', 'qcollabOn'])));
        // le groupement (jv : nom, mandataire) ne change que par l'administrateur de l'organisation titulaire du projet
        allow update: if isMem(cid) && canProj(cid, pid) && lvl(cid, 'projet') >= 2
          && (!request.resource.data.diff(resource.data).affectedKeys().hasAny(['jv', 'teamEnabled', 'teamUids', 'affectations', 'qcollab', 'qcollabOn']) || isAdmin(cid));
        allow delete: if isAdmin(cid);
        match /m/{mod}/r/{rid} {
          // Une décision de synchronisation réutilise l'adhésion au lieu de relancer
          // le contrôle administrateur à chaque étape du périmètre et de l'équipe.
          function moduleMember(level) {
            let member = mem(cid);
            let path = /databases/$(db)/documents/companies/$(cid)/projects/$(pid);
            let project = get(path).data;
            return (member.get('until', null) == null || member.until > request.time)
              && member.perms.get(mod, 0) >= level
              && (member.admin == true || member.allProjects == true || pid in member.projects)
              && (project == null || !teamsOn(cid) || member.admin == true || project.get('teamEnabled', false) == false
                || request.auth.uid in project.get('teamUids', []))
              && live(cid);
          }
          function moduleAccess(level) {
            return signed() && ((exists(memPath(cid)) && okUser() && moduleMember(level)) || pOk(cid, pid, mod, level));
          }
          // Quality Collaboration : dans un projet collaboratif, un membre à mission restreinte (non responsable) ne lit ni n'écrit
          // les jours de réception opaques (toutes zones confondues) : il passe par qualityRows, filtré par zone et par champ.
          function qcRestrictedEntry(e) { return e != null && !(e.get('state', '') == 'active' && e.get('role', '') == 'responsable'); }
          function qcBlocked(data) {
            let path = /databases/$(db)/documents/companies/$(cid)/projects/$(pid);
            return mod == 'reception' && data.get('store', '') == 'receptions' && exists(path) && get(path).data.get('qcollabOn', false) == true
              && qcRestrictedEntry(get(path).data.get('qcollab', {}).get(request.auth.uid, null)) && !isAdmin(cid);
          }
          allow read: if moduleAccess(1) && !qcBlocked(resource.data);
          allow create, update: if moduleAccess(2) && (mod != 'forms' || vOk(cid)) && !qcBlocked(request.resource.data) && (resource == null || !qcBlocked(resource.data));
          allow delete: if moduleAccess(2) && !qcBlocked(resource.data);
        }
        // Quality Collaboration : source commune structurée par ouvrage (une ligne de réception = un document).
        // Rôle et zones lus dans project.qcollab (écrit seulement par l'administrateur, à partir des affectations) — jamais transmis par le client.
        // t = champs terrain, a = champs administratifs ; révision obligatoire (rev + 1) : aucune écriture aveugle ; aucune suppression.
        match /qualityRows/{rowId} {
          // Les instantanés (membre, projet, mission) sont lus une fois par évaluation (limite de 1000 expressions des règles).
          function qcP() { return get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)).data; }
          function qcBase(level, m, p) {
            return signed() && exists(memPath(cid)) && okUser() && live(cid)
              && (m.get('until', null) == null || m.until > request.time)
              && m.perms.get('reception', 0) >= level
              && (m.admin == true || m.get('allProjects', false) == true || pid in m.get('projects', []))
              && p.get('deleted', false) == false && p.get('qcollabOn', false) == true
              && (!teamsOn(cid) || m.admin == true || p.get('teamEnabled', false) == false || request.auth.uid in p.get('teamUids', []));
          }
          // mission lue dans project.qcollab : administrateur ou membre sans mission = accès complet ; sinon rôle, zones et état
          function qcR(m, p) {
            let e = p.get('qcollab', {}).get(request.auth.uid, null);
            return (m.admin == true || e == null) ? { 'full': true, 'live': true, 'role': 'responsable', 'zones': [] }
              : { 'full': e.get('state', '') == 'active' && e.get('role', '') == 'responsable', 'live': e.get('state', '') == 'active', 'role': e.get('role', ''), 'zones': e.get('zones', []) };
          }
          function qcZ(r, z) { return r.full || (r.live && (r.zones.size() == 0 || z in r.zones)); }
          function qcTr(r) { return r.full || (r.live && r.role in ['terrain', 'mixte']); }
          function qcAr(r) { return r.full || (r.live && r.role in ['administratif', 'mixte']); }
          function qcAdminKeys() { return ['pvIds', 'pvFiles', 'pvPdfId', 'topoFiles', 'implFiles', 'laboFiles', 'listingFiles', 'pvRecu', 'pvRecuAt', 'pvExist', 'pvLivre', 'pvLivreAt', 'ctl', 'coll', 'collHist', 'docMeta', 'prelev', 'livr', 'livrHist', 'topo', 'labo', 'listing']; }
          function qcShape(d) {
            return d.keys().hasOnly(['id', 'dayId', 'date', 'type', 'zone', 't', 'a', 'rev', 'by', 'at', 'createdBy', 'createdAt', 'deleted'])
              && d.id == rowId && d.dayId is string && d.dayId.size() > 0 && d.dayId.size() <= 120
              && d.date is string && d.date.matches('[0-9]{4}-[0-9]{2}-[0-9]{2}') && d.type in ['Ferraillage', 'Bétonnage']
              && d.zone is string && d.zone.size() <= 80 && d.t is map && d.a is map && d.rev is int && d.deleted is bool
              && !d.t.keys().hasAny(qcAdminKeys()) && d.a.keys().hasOnly(qcAdminKeys())
              && d.by == request.auth.uid && d.at == request.time;
          }
          function qcRead(z, none) { let m = mem(cid); let p = qcP(); let r = qcR(m, p); return qcBase(1, m, p) && (none || qcZ(r, z)); }
          function qcCreate(d) {
            let m = mem(cid); let p = qcP(); let r = qcR(m, p);
            return qcBase(2, m, p) && qcTr(r) && qcShape(d) && qcZ(r, d.zone)
              && d.rev == 1 && d.createdBy == request.auth.uid && d.createdAt == request.time && d.deleted == false && (qcAr(r) || d.a.size() == 0);
          }
          function qcUpdate(d, o) {
            let m = mem(cid); let p = qcP(); let r = qcR(m, p);
            return qcBase(2, m, p) && qcShape(d) && qcZ(r, o.zone) && qcZ(r, d.zone) && d.rev == o.rev + 1
              && d.diff(o).affectedKeys().hasOnly(['t', 'a', 'zone', 'rev', 'by', 'at', 'deleted'])
              && (d.t == o.t || qcTr(r)) && (d.a == o.a || qcAr(r)) && (d.zone == o.zone || r.full) && (d.deleted == o.deleted || r.full);
          }
          allow get: if qcRead(resource == null ? '' : resource.data.zone, resource == null);
          allow list: if qcRead(resource.data.zone, false);
          allow create: if qcCreate(request.resource.data);
          allow update: if qcUpdate(request.resource.data, resource.data);
          allow delete: if false;
          // historique : une entrée par écriture, créée dans la même transaction que la ligne (auteur et heure du serveur)
          match /h/{hid} {
            function qcRow() { return /databases/$(db)/documents/companies/$(cid)/projects/$(pid)/qualityRows/$(rowId); }
            allow get, list: if qcRead(get(qcRow()).data.zone, false);
            allow create: if qcHist(request.resource.data, getAfter(qcRow()).data);
            allow update, delete: if false;
            function qcHist(h, row) {
              let m = mem(cid); let p = qcP();
              return qcBase(2, m, p) && h.keys().hasOnly(['rev', 'by', 'at', 'fields', 'conflicts', 'motif'])
                && h.by == request.auth.uid && h.at == request.time && h.rev is int && h.fields is list && h.fields.size() <= 80
                && row.rev == h.rev && row.by == request.auth.uid;
            }
          }
        }
        // Qualité V3 : affectations nominatives et validation tracée des réceptions.
        function qualityProjectMember(mod) {
          // Réutiliser les instantanés : les contrôles imbriqués de canProj répètent les accès
          // et épuisent le budget d’évaluation des décisions déléguées.
          let member = mem(cid);
          let profile = get(/databases/$(db)/documents/users/$(request.auth.uid)).data;
          let company = co(cid);
          let project = get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)).data;
          return profile.get('companyId', '') == cid && profile.get('blocked', false) != true
            && project.get('deleted', false) == false
            && company.get('qualityV3', false) == true
            && company.get('plan', '') in ['business', 'enterprise'] && coLive(company)
            && member.get('service', '') == 'qualite'
            && (member.get('until', null) == null || member.until > request.time)
            && member.get('perms', {}).get(mod, 0) >= 1
            && !(mod in company.get('modsOff', []))
            && (member.get('admin', false) || (member.get('allProjects', false) || pid in member.get('projects', []))
              && (company.get('teamsVersion', 0) != 1 || project.get('teamEnabled', false) == false
                || request.auth.uid in project.get('teamUids', [])));
        }
        function qualityReceptionReader() { return qualityProjectMember('reception'); }
        function qualityScope(uid) {
          return get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/qualityReceptionScopes/$(uid)).data;
        }
        function qualityActiveColleague(uid) {
          let colleague = memOf(cid, uid);
          let profile = /databases/$(db)/documents/users/$(uid);
          let project = get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)).data;
          return colleague.get('service', '') == 'qualite'
            && (colleague.get('until', null) == null || colleague.until > request.time)
            && (!exists(profile) || get(profile).data.get('blocked', false) != true)
            && (colleague.get('allProjects', false) || pid in colleague.get('projects', []))
            && (co(cid).get('teamsVersion', 0) != 1 || project.get('teamEnabled', false) == false || uid in project.get('teamUids', []));
        }
        function qualityDelegation(uid) {
          let target = qualityScope(uid);
          return target.get('revision', 0) > 0
            ? (target.reviewerUid == request.auth.uid ? target : {})
            : qualityScope(request.auth.uid).get('supervised', {}).get(uid, {});
        }
        function qualityReceptionAccess(uid, zone) {
          return signed() && qualityReceptionReader()
            && ((uid == request.auth.uid && zone in qualityScope(uid).get('zones', []))
              || (uid != request.auth.uid && zone in qualityDelegation(uid).get('zones', [])
                && qualityActiveColleague(uid) && zone in qualityScope(uid).get('zones', [])));
        }
        function qualityTransition(uid, from, to) {
          return (uid == request.auth.uid && lvl(cid, 'reception') >= 2
                  && from in ['brouillon', 'a_corriger'] && to == 'soumis')
            || (uid != request.auth.uid && lvl(cid, 'reception') >= 3
                && qualityDelegation(uid).get('review', false) == true
                && from == 'soumis' && to in ['valide', 'a_corriger']);
        }
        function qualityWorkflowUpdate(uid) {
          let previous = resource.data.get('workflow', {});
          let current = previous.get('last', {});
          let next = request.resource.data.get('workflow', {});
          let event = next.get('last', {});
          return resource.data.get('deleted', false) == false
            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['workflow'])
            && next.keys().hasOnly(['last', 'history'])
            && event.keys().hasOnly(['uid', 'state', 'revision', 'at'])
            && event.uid == request.auth.uid && event.at == request.time
            && event.revision is int && event.revision == current.get('revision', 0) + 1
            && next.history == (current == {} ? [] : previous.history.concat([current]))
            && (event.state != 'soumis' || resource.data.rows.size() > 0)
            && qualityTransition(uid, current.get('state', 'brouillon'), event.state);
        }
        function qualityCreateDay(rid) {
          let day = request.resource.data;
          return day.keys().hasOnly(['id', 'projectId', 'date', 'type', 'rows', 'contentRev'])
            && day.projectId == pid && day.id == rid
            && day.date is string && day.date.matches('[0-9]{4}-[0-9]{2}-[0-9]{2}')
            && day.type in ['Ferraillage', 'Bétonnage']
            && rid == day.date + (day.type == 'Bétonnage' ? '-bet' : '-rec')
            && day.rows == [] && day.contentRev == 0;
        }
        function qualityRowFields() {
          return ['id', 'zone', 'niv', 'element', 'status', 'obs', 'avec', 'classe'];
        }
        function qualityText(text, limit) { return text is string && text.size() <= limit; }
        function qualityRowData(row, zone) {
          return qualityText(row.id, 80) && row.id.size() > 0 && row.zone == zone
            && qualityText(row.niv, 80) && qualityText(row.element, 160) && row.element.size() > 0
            && qualityText(row.obs, 2000) && qualityText(row.avec, 160) && qualityText(row.classe, 32)
            && row.status in ['pending', 'ok', 'reserve', 'progress'];
        }
        function qualityReplaceRow(rows, next, index, row) {
          let oldRow = rows[index];
          let unchanged = rows.removeAll([oldRow]);
          return oldRow.id == row.id && row.diff(oldRow).affectedKeys().hasOnly(qualityRowFields())
            && next.size() == rows.size() && unchanged.size() == rows.size() - 1
            && next.removeAll([row]) == unchanged && (next.removeAll([row])).size() == next.size() - 1;
        }
        function qualityContentUpdate(zone) {
          let current = resource.data;
          let next = request.resource.data;
          let index = next.contentIndex;
          let state = current.get('workflow', {}).get('last', {}).get('state', 'brouillon');
          return current.get('deleted', false) == false && state in ['brouillon', 'a_corriger']
            && next.diff(current).affectedKeys().hasOnly(['rows', 'contentRev', 'contentIndex'])
            && next.contentRev is int && next.contentRev == current.get('contentRev', 0) + 1
            && index is int && index >= 0 && index < next.rows.size()
            && qualityRowData(next.rows[index], zone)
            && ((index == current.rows.size() && next.rows[index].keys().hasOnly(qualityRowFields())
                 && next.rows == current.rows.concat([next.rows[index]]))
                || (index < current.rows.size() && qualityReplaceRow(current.rows, next.rows, index, next.rows[index])));
        }
        function qualityScopeAdmin() {
          let member = mem(cid);
          let profile = get(/databases/$(db)/documents/users/$(request.auth.uid)).data;
          let company = co(cid);
          let project = get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)).data;
          return member.admin == true && (member.get('until', null) == null || member.until > request.time)
            && profile.get('companyId', '') == cid && profile.get('blocked', false) != true
            && project.get('deleted', false) == false && company.get('qualityV3', false) == true
            && company.get('plan', '') in ['business', 'enterprise'] && coLive(company);
        }
        function qualityScopeWrite(uid, previous) {
          let next = request.resource.data;
          let history = previous.get('history', []);
          let event = next.last;
          return next.keys().hasOnly(['zones', 'nodeId', 'reviewerUid', 'review', 'revision', 'last', 'history', 'supervised', 'office'])
            && next.get('supervised', {}) == previous.get('supervised', {})
            && next.nodeId is string && next.nodeId.size() > 0 && next.nodeId.size() <= 128
            && next.zones is list && next.zones.size() <= 80 && next.zones.toSet().size() == next.zones.size()
            && next.reviewerUid is string && next.reviewerUid != uid && next.review is bool
            && next.get('office', false) is bool
            && (next.reviewerUid != '' || next.review == false)
            && (!next.review || next.zones.size() > 0)
            && (next.zones.size() == 0 && !next.get('office', false) ? next.reviewerUid == '' :
                qualityActiveColleague(uid) && (next.reviewerUid == '' || qualityActiveColleague(next.reviewerUid)
                  && (next.zones.size() == 0 || memOf(cid, next.reviewerUid).get('perms', {}).get('reception', 0) >= (next.review ? 3 : 1))
                  && (!next.get('office', false) || memOf(cid, next.reviewerUid).get('perms', {}).get('projet', 0) >= 1)))
            && next.revision is int && next.revision == previous.get('revision', 0) + 1
            && event.keys().hasOnly(['uid', 'at', 'zones', 'nodeId', 'reviewerUid', 'review', 'office'])
            && {'uid':request.auth.uid, 'at':request.time, 'zones':next.zones, 'nodeId':next.nodeId,
                         'reviewerUid':next.reviewerUid, 'review':next.review}.diff(event).affectedKeys().hasOnly(['office'])
            && event.get('office', false) == next.get('office', false)
            && next.history == (previous.get('revision', 0) == 0 ? [] : history.concat([previous.last]));
        }
        match /qualityReceptionScopes/{uid} {
          allow get: if signed() && (qualityScopeAdmin() || uid == request.auth.uid && (qualityReceptionReader() || qualityProjectMember('projet')));
          allow list: if signed() && (qualityScopeAdmin() || (qualityReceptionReader() || qualityProjectMember('projet'))
            && resource.data.reviewerUid == request.auth.uid);
          allow create: if signed() && qualityScopeAdmin() && qualityScopeWrite(uid, {});
          allow update: if signed() && qualityScopeAdmin() && qualityScopeWrite(uid, resource.data);
        }
        // Bibliothèque commune V6 : classement partagé, sans droit supplémentaire sur le fichier source.
        match /qualityLibrary/{folderId} {
          function libraryAccess(level, manager) {
            let actor = mem(cid);
            let profile = get(/databases/$(db)/documents/users/$(request.auth.uid)).data;
            let company = co(cid);
            let project = get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)).data;
            return profile.get('companyId', '') == cid && profile.get('blocked', false) != true
              && project.get('deleted', false) == false && company.get('qualityV3', false) == true
              && company.get('plan', '') == 'enterprise' && coLive(company)
              && (actor.get('until', null) == null || actor.until > request.time)
              && actor.get('perms', {}).get('files', 0) >= level && !('files' in company.get('modsOff', []))
              && (!manager || actor.get('admin', false) == true)
              && (actor.get('admin', false) || (actor.get('allProjects', false) || pid in actor.get('projects', []))
                && (company.get('teamsVersion', 0) != 1 || project.get('teamEnabled', false) == false
                  || request.auth.uid in project.get('teamUids', [])));
          }
          function libraryFolder() {
            let d = request.resource.data;
            return libraryFolderId(folderId)
              && d.keys().hasOnly(['parent', 'name', 'author', 'createdAt', 'by', 'at', 'revision', 'move', 'moves'])
              && qualityText(d.name, 100) && d.name.size() > 0
              && d.by == request.auth.uid && d.at == request.time && d.revision is int;
          }
          function libraryFolderId(id) {
            return id is string && id.matches('f_[A-Za-z0-9_-]{1,60}');
          }
          function libraryParentAt(path, index) {
            let id = path[index];
            return libraryFolderId(id) && id != folderId
              && getAfter(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/qualityLibrary/$(id)).data.parent
                == (index + 1 == path.size() ? '' : path[index + 1]);
          }
          // Le chemin est validé dans l'état futur de la transaction. La limite garde les accès
          // documentaires sous le plafond des règles, même avec les contrôles d'adhésion.
          function libraryMove() {
            let old = resource.data;
            let next = request.resource.data;
            let event = next.move;
            let path = event.path;
            return next.diff(old).affectedKeys().hasOnly(['parent', 'by', 'at', 'revision', 'move', 'moves'])
              && next.parent != old.parent
              && event.keys().hasOnly(['path', 'previousParent', 'by', 'at'])
              && event.previousParent == old.parent && event.by == request.auth.uid && event.at == request.time
              && next.moves == (old.keys().hasAny(['move']) ? old.moves.concat([old.move]) : [])
              && path is list && path.size() <= 5
              && (path.size() == 0 ? next.parent == '' : next.parent == path[0] && libraryParentAt(path, 0))
              && (path.size() < 2 || libraryParentAt(path, 1))
              && (path.size() < 3 || libraryParentAt(path, 2))
              && (path.size() < 4 || libraryParentAt(path, 3))
              && (path.size() < 5 || libraryParentAt(path, 4));
          }
          allow get, list: if signed() && libraryAccess(1, false);
          allow create: if signed() && libraryAccess(2, true) && libraryFolder()
            && !request.resource.data.keys().hasAny(['move', 'moves'])
            && request.resource.data.author == request.auth.uid && request.resource.data.createdAt == request.time
            && request.resource.data.revision == 1
            && (request.resource.data.parent == '' || (libraryFolderId(request.resource.data.parent)
              && request.resource.data.parent != folderId
              && exists(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/qualityLibrary/$(request.resource.data.parent))));
          allow update: if signed() && libraryAccess(2, true) && libraryFolder()
            && request.resource.data.revision == resource.data.revision + 1
            && (request.resource.data.diff(resource.data).affectedKeys().hasOnly(['name', 'by', 'at', 'revision']) || libraryMove());
          match /references/{fileId} {
            function libraryReference() {
              let d = request.resource.data;
              let rid = 'files__' + fileId;
              let source = get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/m/files/r/$(rid)).data;
              return fileId.matches('[A-Za-z0-9_-]{1,128}')
                && exists(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/qualityLibrary/$(folderId))
                && d.keys().hasOnly(['file', 'fileRevision', 'by', 'at'])
                && d.file == fileId && d.by == request.auth.uid && d.at == request.time
                && source.store == 'files' && source.id == fileId && source.projectId == pid && !source.get('deleted', false)
                && d.fileRevision is int && d.fileRevision > 0 && source.updatedAt == d.fileRevision;
            }
            // Une révision de classement conserve la référence précédente et le motif.
            // La corbeille porte sur le lien, jamais sur le binaire GED.
            function libraryChange() {
              let old = resource.data;
              let next = request.resource.data;
              let version = old.get('revision', 1);
              let event = next.event;
              return next.diff(old).affectedKeys().hasOnly(['fileRevision', 'archived', 'revision', 'event', 'history'])
                && next.revision is int && next.revision == version + 1
                && next.archived is bool
                && event.keys().hasOnly(['by', 'at', 'reason', 'fileRevision', 'archived', 'previousFileRevision', 'previousArchived'])
                && event.by == request.auth.uid && event.at == request.time
                && qualityText(event.reason, 240) && event.reason.size() > 0
                && event.fileRevision == next.fileRevision && event.archived == next.archived
                && event.previousFileRevision == old.fileRevision && event.previousArchived == old.get('archived', false)
                && next.history == (version == 1 ? [] : old.history.concat([old.event]))
                && ((next.fileRevision == old.fileRevision && next.archived != old.get('archived', false))
                  || (next.archived == false && old.get('archived', false) == false
                    && next.fileRevision != old.fileRevision && libraryCurrentRevision(next.fileRevision)));
            }
            function libraryCurrentRevision(revision) {
              let rid = 'files__' + fileId;
              let source = get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/m/files/r/$(rid)).data;
              return source.store == 'files' && source.id == fileId && source.projectId == pid
                && !source.get('deleted', false) && revision is int && revision > 0 && source.updatedAt == revision;
            }
            allow get, list: if signed() && libraryAccess(1, false);
            allow create: if signed() && libraryAccess(2, true) && libraryReference();
            allow update: if signed() && libraryAccess(2, true) && libraryChange();
          }
        }
        // Référentiel descriptif V6. Une position ne constitue jamais une autorisation.
        match /qualityStructure/{node} {
          function structureNode() {
            let next = request.resource.data;
            return node.matches('q_[A-Za-z0-9_-]{1,60}')
              && next.keys().hasOnly(['axis', 'parent', 'kind', 'name', 'by', 'at', 'revision'])
              && next.axis in ['location', 'technical']
              && next.kind is string && next.kind.size() > 0 && next.kind.size() <= 60
              && next.name is string && next.name.size() > 0 && next.name.size() <= 120
              && next.by == request.auth.uid && next.at == request.time && next.revision is int;
          }
          function structureParent() {
            let next = request.resource.data;
            return next.parent == '' || (next.parent is string && next.parent.matches('q_[A-Za-z0-9_-]{1,60}')
              && next.parent != node
              && get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/qualityStructure/$(next.parent)).data.axis == next.axis);
          }
          allow get, list: if signed() && (qualityProjectMember('projet') || qualityScopeAdmin());
          allow create: if signed() && qualityScopeAdmin() && structureNode() && structureParent()
            && request.resource.data.revision == 1;
          allow update: if signed() && qualityScopeAdmin() && structureNode()
            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['name', 'kind', 'by', 'at', 'revision'])
            && request.resource.data.revision == resource.data.revision + 1;
        }
        // Le mandat suit un périmètre stable. Les dossiers et leurs auteurs ne
        // changent pas de chemin lors d'une passation ou d'une révocation.
        match /qualityMandates/{scopeId} {
          function mandateAdmin() {
            return qualityScopeAdmin() && co(cid).get('plan', '') == 'enterprise';
          }
          function mandateMember(mod) {
            return qualityProjectMember(mod) && co(cid).get('plan', '') == 'enterprise';
          }
          function mandatePath() {
            return /databases/$(db)/documents/companies/$(cid)/projects/$(pid)/qualityMandates/$(scopeId);
          }
          function locationExists() {
            return scopeId.matches('q_[A-Za-z0-9_-]{1,60}')
              && get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/qualityStructure/$(scopeId)).data.axis == 'location';
          }
          function delegation() {
            return get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/qualityMandates/$(scopeId)/delegates/$(request.auth.uid)).data;
          }
          function delegated(action) {
            let mandate = get(mandatePath()).data;
            return mandate != null && delegateAt(mandate.revision, action);
          }
          function delegateAt(revision, action) {
            let grant = delegation();
            return grant != null && grant.epoch == revision && grant.get(action, false) == true;
          }
          function auditMandate(history, previous, previousRev) {
            let data = request.resource.data;
            return data.keys().hasOnly(['holder', 'revision', 'last', 'history'])
              && data.holder is string && data.holder.size() <= 128 && data.holder != previous
              && (data.holder == '' || qualityActiveColleague(data.holder))
              && data.revision == previousRev + 1 && data.last is map
              && data.last.keys().hasOnly(['from', 'to', 'by', 'at', 'reason'])
              && data.last.from == previous && data.last.to == data.holder
              && data.last.by == request.auth.uid && data.last.at == request.time
              && qualityText(data.last.reason, 240) && data.last.reason.size() > 0
              && data.history == history;
          }
          allow get: if signed() && (mandateAdmin() || mandateMember('projet')
            && (resource.data.holder == request.auth.uid || delegated('read')));
          allow create: if signed() && mandateAdmin() && locationExists() && auditMandate([], '', 0);
          allow update: if signed()
            && (mandateAdmin() || mandateMember('projet') && delegated('transfer')
              && request.resource.data.holder != request.auth.uid)
            && auditMandate(resource.data.history.concat([resource.data.last]), resource.data.holder, resource.data.revision);

          match /delegates/{uid} {
            function validDelegate() {
              let data = request.resource.data;
              let current = get(mandatePath()).data;
              return uid != request.auth.uid && uid != current.holder && qualityActiveColleague(uid)
                && data.keys().hasOnly(['read', 'edit', 'transfer', 'review', 'epoch', 'by', 'at'])
                && data.read is bool && data.edit is bool && data.transfer is bool
                && data.get('review', false) is bool
                && (!data.edit || data.read) && (!data.transfer || data.read) && (!data.get('review', false) || data.read)
                && (data.read || data.edit || data.transfer || data.get('review', false))
                && data.epoch == current.revision && data.by == request.auth.uid && data.at == request.time;
            }
            allow get: if signed() && (mandateAdmin() || uid == request.auth.uid && mandateMember('projet'));
            allow list: if signed() && mandateAdmin();
            allow create, update: if signed() && mandateAdmin() && validDelegate();
            allow delete: if signed() && mandateAdmin();
          }
          match /works/{workId} {
            // Un seul instantané par contrôle, même pour l’écriture ou le visa
            // d’une pièce. Les règles de lecture et d’écriture partagent les mêmes bornes.
            function workAccess(action, fileLevel) {
              let actor = mem(cid);
              let profile = get(/databases/$(db)/documents/users/$(request.auth.uid)).data;
              let company = co(cid);
              let project = get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)).data;
              let current = get(mandatePath()).data;
              let perms = actor.get('perms', {});
              let off = company.get('modsOff', []);
              return current != null && profile.get('companyId', '') == cid && profile.get('blocked', false) != true
                && company.get('qualityV3', false) == true && company.get('plan', '') == 'enterprise' && coLive(company)
                && project.get('deleted', false) == false && (actor.get('until', null) == null || actor.until > request.time)
                && (fileLevel == 0 || perms.get('files', 0) >= fileLevel && !('files' in off))
                && (actor.get('admin', false) == true || (
                  actor.get('service', '') == 'qualite' && perms.get('projet', 0) >= 1 && !('projet' in off)
                  && (actor.get('allProjects', false) || pid in actor.get('projects', []))
                  && (company.get('teamsVersion', 0) != 1 || project.get('teamEnabled', false) == false
                    || request.auth.uid in project.get('teamUids', []))
                  && (action != 'edit' || perms.get('reception', 0) >= 2 && !('reception' in off))
                  && (action != 'review' && current.holder == request.auth.uid || delegateAt(current.revision, action))
                ));
            }
            function workValues() {
              let data = request.resource.data;
              return workId.matches('w_[A-Za-z0-9_-]{1,60}')
                && data.keys().hasOnly(['ref', 'name', 'type', 'note', 'author', 'createdAt', 'by', 'at', 'revision'])
                && qualityText(data.ref, 80) && data.ref.size() > 0
                && qualityText(data.name, 160) && data.name.size() > 0
                && qualityText(data.type, 80) && qualityText(data.note, 2000)
                && data.by == request.auth.uid && data.at == request.time && data.revision is int;
            }
            allow get, list: if signed() && workAccess('read', 0);
            allow create: if signed() && workAccess('edit', 0) && workValues()
              && request.resource.data.author == request.auth.uid
              && request.resource.data.createdAt == request.time && request.resource.data.revision == 1;
            allow update: if signed() && workAccess('edit', 0) && workValues()
              && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['ref', 'name', 'type', 'note', 'by', 'at', 'revision'])
              && request.resource.data.revision == resource.data.revision + 1;
            // Récolement V6 : préparation persistante et demande de revue documentaire.
            // L'attestation documentaire est écrite exclusivement par le serveur de recette.
            match /recolement/{dossierId} {
              function dossierAccess(action, level) {
                return dossierId == 'current' && workAccess(action, level)
                  && exists(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/qualityMandates/$(scopeId)/works/$(workId));
              }
              function dossierValues() {
                let d = request.resource.data;
                let event = d.event;
                return d.keys().hasOnly(['requirements', 'state', 'author', 'createdAt', 'revision', 'event', 'history'])
                  && d.requirements is list && d.requirements.size() > 0 && d.requirements.size() <= 11
                  && d.requirements.toSet().size() == d.requirements.size()
                  && d.requirements.hasOnly(['reception', 'lab-frais', 'lab-7', 'lab-28', 'lab-sol', 'lab-proctor',
                    'lab-compactage', 'lab-autre', 'topo', 'listing-beton', 'autre'])
                  && d.state in ['brouillon', 'a-revoir', 'a-corriger']
                  && d.revision is int && event.keys().hasOnly(['by', 'at', 'reason', 'state', 'requirements'])
                  && event.by == request.auth.uid && event.at == request.time
                  && qualityText(event.reason, 240) && event.reason.size() > 0
                  && event.state == d.state && event.requirements == d.requirements;
              }
              function dossierNext() {
                let old = resource.data;
                let next = request.resource.data;
                return next.diff(old).affectedKeys().hasOnly(['requirements', 'state', 'revision', 'event', 'history'])
                  && next.revision == old.revision + 1 && next.history == old.history.concat([old.event]);
              }
              function dossierEdit() {
                let old = resource.data;
                let next = request.resource.data;
                return dossierAccess('edit', 2) && old.state in ['brouillon', 'a-corriger']
                  && (next.state == 'brouillon' || next.state == 'a-revoir' && old.state == 'brouillon'
                    && next.requirements == old.requirements);
              }
              function dossierReturn() {
                let old = resource.data;
                let next = request.resource.data;
                return dossierAccess('review', 3) && old.state == 'a-revoir'
                  && old.event.by != request.auth.uid && next.state == 'a-corriger'
                  && next.requirements == old.requirements;
              }
              allow get: if signed() && dossierAccess('read', 1);
              allow create: if signed() && dossierAccess('edit', 2) && dossierValues()
                && request.resource.data.state == 'brouillon' && request.resource.data.revision == 1
                && request.resource.data.author == request.auth.uid && request.resource.data.createdAt == request.time
                && request.resource.data.history == [];
              allow update: if signed() && dossierValues() && dossierNext() && (dossierEdit() || dossierReturn());
            }
            match /recolementAttestations/{attestationId} {
              allow get, list: if signed() && workAccess('read', 1);
            }
            match /evidence/{evidenceId} {
              function evidenceAccess(action, level) {
                return workAccess(action, level)
                  && get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/qualityMandates/$(scopeId)/works/$(workId)).data != null;
              }
              function evidenceFile(file, revision) {
                let rid = 'files__' + file;
                let doc = get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/m/files/r/$(rid)).data;
                return doc.store == 'files' && doc.id == file && doc.projectId == pid && !doc.get('deleted', false)
                  && revision is int && revision > 0 && doc.updatedAt == revision;
              }
              function addEvidence() {
                let data = request.resource.data;
                return data.keys().hasOnly(['kind', 'file', 'fileRevision', 'state', 'author', 'createdAt', 'event', 'history', 'revision'])
                  && data.kind in ['reception', 'lab-frais', 'lab-7', 'lab-28', 'lab-sol', 'lab-proctor', 'lab-compactage', 'lab-autre', 'topo', 'listing-beton', 'autre']
                  && data.file is string && data.file.matches('[A-Za-z0-9_-]{1,128}')
                  && evidenceId == data.kind + '__' + data.file && evidenceFile(data.file, data.fileRevision)
                  && data.state == 'recu' && data.author == request.auth.uid && data.createdAt == request.time
                  && data.event == {} && data.history == [] && data.revision == 1;
              }
              function reviewEvidence() {
                let next = request.resource.data;
                let previous = resource.data;
                return previous.author != request.auth.uid
                  && next.diff(previous).affectedKeys().hasOnly(['state', 'event', 'history', 'revision'])
                  && next.state in ['a-verifier', 'accepte', 'rejete'] && next.state != previous.state
                  && next.event.keys().hasOnly(['by', 'at', 'state', 'reason'])
                  && next.event.by == request.auth.uid && next.event.at == request.time && next.event.state == next.state
                  && qualityText(next.event.reason, 240) && (next.state != 'rejete' || next.event.reason.size() > 0)
                  && next.revision == previous.revision + 1
                  && next.history == (previous.event == {} ? previous.history : previous.history.concat([previous.event]))
                  && evidenceFile(previous.file, previous.fileRevision);
              }
              allow get, list: if signed() && evidenceAccess('read', 1);
              allow create: if signed() && evidenceAccess('edit', 2) && addEvidence();
              allow update: if signed() && evidenceAccess('review', 3) && reviewEvidence();
            }
          }
        }
        // Les références de bureau n'accordent jamais de droits sur les documents ou tâches d'origine.
        function qualityOfficeAccess(uid, mod) {
          let grant = qualityScope(uid);
          return qualityProjectMember(mod) && grant.get('office', false) == true
            && (uid == request.auth.uid || grant.get('reviewerUid', '') == request.auth.uid && qualityActiveColleague(uid));
        }
        function qualityOfficeTarget(mod, target) {
          let store = mod == 'reserves' ? 'tasks' : 'files';
          let rid = store + '__' + target;
          let record = get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/m/$(mod)/r/$(rid)).data;
          return record.store == store && record.id == target && record.projectId == pid && !record.get('deleted', false);
        }
        match /qualityOffice/{uid}/modules/{mod}/references/{target} {
          allow get, list: if signed() && mod in ['files', 'reserves'] && qualityOfficeAccess(uid, mod);
          allow create: if signed() && mod in ['files', 'reserves']
            && (uid == request.auth.uid && qualityOfficeAccess(uid, mod)
              || mod == 'reserves' && qualityScopeAdmin() && lvl(cid, mod) >= 2
                && !(mod in co(cid).get('modsOff', [])) && memOf(cid, uid).get('perms', {}).get(mod, 0) >= 1
                && qualityScope(uid).get('office', false) == true && qualityActiveColleague(uid))
            && target.matches('[a-zA-Z0-9_-]{1,128}') && qualityOfficeTarget(mod, target)
            && request.resource.data.keys().hasOnly(['by', 'at'])
            && request.resource.data.by == request.auth.uid && request.resource.data.at == request.time;
          allow delete: if signed() && uid == request.auth.uid && mod in ['files', 'reserves'] && qualityOfficeAccess(uid, mod);
        }
        function qualityRegisterModel(registerId) {
          let model = request.resource.data;
          return registerId.matches('s_[a-zA-Z0-9_-]{1,60}')
            && model.keys().hasOnly(['schema', 'by', 'at', 'rev'])
            && model.schema is string && model.schema.size() <= 18000
            && model.by == request.auth.uid && model.at == request.time
            && model.get('rev', 1) is int;
        }
        function qualityRegisterRow() {
          let row = request.resource.data;
          return row.keys().hasOnly(['values', 'day', 'rev', 'by', 'at'])
            && row.values is string && row.values.size() <= 18000 && row.day is string
            && row.day.matches('[0-9]{4}-[0-9]{2}-[0-9]{2}') && row.by == request.auth.uid
            && row.at == request.time && row.rev is int;
        }
        match /qualityOffice/{uid}/registers/{registerId} {
          function ownRegister() { return signed() && uid == request.auth.uid && qualityOfficeAccess(uid, 'projet'); }
          allow get, list: if signed() && qualityOfficeAccess(uid, 'projet');
          allow create: if ownRegister() && qualityRegisterModel(registerId) && request.resource.data.get('rev', 1) == 1;
          allow update: if ownRegister() && qualityRegisterModel(registerId) && request.resource.data.rev == resource.data.get('rev', 1) + 1;
          match /rows/{rowId} {
            allow get, list: if signed() && qualityOfficeAccess(uid, 'projet');
            allow create: if ownRegister() && rowId.matches('d_[a-zA-Z0-9_-]{1,60}') && qualityRegisterRow()
              && request.resource.data.rev == 1 && exists(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/qualityOffice/$(uid)/registers/$(registerId));
            allow update: if ownRegister() && qualityRegisterRow() && request.resource.data.rev == resource.data.rev + 1;
          }
        }
        match /qualityReceptionMembers/{uid}/zones/{zone}/registers/{registerId} {
          function ownTerrain() { return signed() && uid == request.auth.uid && qualityReceptionAccess(uid, zone); }
          function writeTerrain() { return ownTerrain() && lvl(cid, 'reception') >= 2; }
          allow get, list: if ownTerrain();
          allow create: if writeTerrain() && qualityRegisterModel(registerId) && request.resource.data.rev == 1;
          allow update: if writeTerrain() && qualityRegisterModel(registerId) && request.resource.data.rev == resource.data.rev + 1;
          match /rows/{rowId} {
            allow get, list: if ownTerrain();
            allow create: if writeTerrain() && rowId.matches('d_[a-zA-Z0-9_-]{1,60}') && qualityRegisterRow()
              && request.resource.data.rev == 1 && exists(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/qualityReceptionMembers/$(uid)/zones/$(zone)/registers/$(registerId));
            allow update: if writeTerrain() && qualityRegisterRow() && request.resource.data.rev == resource.data.rev + 1;
          }
        }
        function qualityShareWrite(uid) {
          let old = resource.data.get('sharing', {});
          let next = request.resource.data.get('sharing', {});
          let current = next.get('last', {});
          return uid == request.auth.uid && lvl(cid, 'reception') >= 2
            && resource.data.get('deleted', false) == false
            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['sharing'])
            && next.keys().hasOnly(['last', 'history']) && current.keys().hasOnly(['uid', 'by', 'at'])
            && current.by == request.auth.uid && current.at == request.time && current.uid is string && current.uid != uid
            && next.history == (old.get('last', {}) == {} ? [] : old.history.concat([old.last]))
            && (current.uid == '' || qualityActiveColleague(current.uid)
                && memOf(cid, current.uid).get('perms', {}).get('reception', 0) >= 1);
        }
        function qualitySharedReception(uid, zone) {
          return signed() && resource.data.get('deleted', false) == false
            && resource.data.get('sharing', {}).get('last', {}).get('uid', '') == request.auth.uid
            && qualityReceptionReader() && qualityActiveColleague(uid) && zone in qualityScope(uid).get('zones', []);
        }
        function qualityReferenceTarget(link) {
          let recordId = link.kind + '__' + link.target;
          let record = get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/m/$(link.kind)/r/$(recordId)).data;
          return record.get('deleted', false) == false && record.projectId == pid && record.store == link.kind && record.id == link.target;
        }
        function qualityReferenceCreate() {
          let link = request.resource.data;
          return link.keys().hasOnly(['kind', 'target', 'by', 'at', 'purpose'])
            && (link.get('purpose', '') == '' || link.kind == 'files' && link.purpose in ['pv', 'photo'])
            && link.kind in ['plans', 'files'] && lvl(cid, link.kind) >= 1
            && link.target is string && link.target.matches('[a-zA-Z0-9_-]{1,128}')
            && link.by == request.auth.uid && link.at == request.time && qualityReferenceTarget(link);
        }
        match /qualityReceptionMembers/{uid}/zones/{zone}/receptions/{rid} {
          allow get, list: if qualityReceptionAccess(uid, zone);
          allow get: if qualitySharedReception(uid, zone);
          allow create: if qualityReceptionAccess(uid, zone) && uid == request.auth.uid
            && lvl(cid, 'reception') >= 2 && qualityCreateDay(rid);
          allow update: if qualityReceptionAccess(uid, zone)
            && (qualityShareWrite(uid) || qualityWorkflowUpdate(uid)
              || (uid == request.auth.uid && lvl(cid, 'reception') >= 2 && qualityContentUpdate(zone)));
          match /qualityUploads/{uploadId} {
            allow get, list: if qualityReceptionAccess(uid, zone) && lvl(cid, 'files') >= 1
              && get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/qualityReceptionMembers/$(uid)/zones/$(zone)/receptions/$(rid)).data.get('deleted', false) == false;
          }
          match /qualityReferences/{linkId} {
            function activeDay(purpose) {
              let day = get(/databases/$(db)/documents/companies/$(cid)/projects/$(pid)/qualityReceptionMembers/$(uid)/zones/$(zone)/receptions/$(rid)).data;
              return day.get('deleted', false) == false && (purpose == ''
                || day.get('workflow', {}).get('last', {}).get('state', 'brouillon') in ['brouillon', 'a_corriger']);
            }
            allow get, list: if qualityReceptionAccess(uid, zone) && activeDay('');
            allow create: if qualityReceptionAccess(uid, zone) && uid == request.auth.uid
              && lvl(cid, 'reception') >= 2 && activeDay(request.resource.data.get('purpose', '')) && qualityReferenceCreate();
            allow update: if qualityReceptionAccess(uid, zone) && uid == request.auth.uid
              && lvl(cid, 'reception') >= 2 && activeDay(resource.data.get('purpose', '')) && !('removedAt' in resource.data)
              && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['removedAt', 'removedBy'])
              && request.resource.data.removedAt == request.time && request.resource.data.removedBy == request.auth.uid;
          }
        }
        // organisations partenaires du projet : entrée par code « partenaire » (administrateur du partenaire), gérées par le titulaire ou le mandataire
        match /partners/{o} {
          allow read: if projAcc(cid, pid) || isMem(o);
          allow create: if isAdmin(o) && o != cid && request.resource.data.code is string
            && inv(request.resource.data.code).get('kind', '') == 'partner' && inv(request.resource.data.code).cid == cid
            && inv(request.resource.data.code).pid == pid && invLive(request.resource.data.code)
            && request.resource.data.mods == inv(request.resource.data.code).mods && request.resource.data.role == inv(request.resource.data.code).prole
            && request.resource.data.status == 'actif';
          allow update: if (isAdmin(cid) || mandAdmin(cid, pid)) && maxLvl2(request.resource.data.mods) && request.resource.data.mods.get('projet', 0) == 1;
          allow delete: if isAdmin(cid) || mandAdmin(cid, pid) || isAdmin(o);
        }
        // historique du projet : on ajoute (qui, quoi, quand — heure du serveur), personne ne modifie ni n'efface
        match /audit/{aid} {
          allow read: if projAcc(cid, pid);
          allow create: if projAcc(cid, pid) && request.resource.data.by == request.auth.uid && request.resource.data.srv == request.time;
        }
      }
    }
  }
}`;

// Règles Cloud Storage (fichiers partagés : plans, photos, PDF). Elles lisent Firestore (membres, partenaires) : mêmes droits que les données.
// À publier dans la console Firebase › Storage › Règles (la console demande d'autoriser l'accès à Firestore : accepter).
const STORAGE_RULES = `rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    function signed() { return request.auth != null; }
    function memPath(cid) { return /databases/(default)/documents/companies/$(cid)/members/$(request.auth.uid); }
    function mem(cid) { return firestore.get(memPath(cid)).data; }
    function lv(p, n) { return p.get('files', 0) >= n || p.get('plans', 0) >= n || p.get('photos', 0) >= n; }
    // compte bloqué / organisation suspendue par le Super Admin : plus d'accès aux fichiers
    function okUser() { let u = /databases/(default)/documents/users/$(request.auth.uid); return !firestore.exists(u) || firestore.get(u).data.get('blocked', false) != true; }
    function live(cid) {
      let c = /databases/(default)/documents/companies/$(cid);
      let d = firestore.get(c).data;
      return firestore.exists(c) && d.get('planStatus', '') != 'suspendu'
        && (d.get('accessUntil', null) == null || d.accessUntil > request.time);
    }
    function memLive(cid) {
      let m = mem(cid);
      return m.get('until', null) == null || m.until > request.time;
    }
    function projectTeamOk(cid, pid) {
      let p = firestore.get(/databases/(default)/documents/companies/$(cid)/projects/$(pid)).data;
      return p.get('teamEnabled', false) == false || request.auth.uid in p.get('teamUids', []);
    }
    function teamAllowed(cid, pid) {
      let c = firestore.get(/databases/(default)/documents/companies/$(cid)).data;
      return c.get('teamsVersion', 0) != 1 || c.get('plan', 'basic') in ['basic', 'pro', 'personnel'] || mem(cid).admin == true || projectTeamOk(cid, pid);
    }
    function ownOk(cid, pid, n) {
      return signed() && firestore.exists(memPath(cid)) && okUser() && live(cid) && memLive(cid) && (mem(cid).admin == true || mem(cid).allProjects == true || pid in mem(cid).projects) && teamAllowed(cid, pid) && lv(mem(cid).perms, n);
    }
    function partOk(cid, pid, n) {
      let o = firestore.get(/databases/(default)/documents/users/$(request.auth.uid)).data.get('companyId', '');
      let pp = /databases/(default)/documents/companies/$(cid)/projects/$(pid)/partners/$(o);
      return signed() && o != '' && o != cid && okUser() && live(cid) && firestore.exists(memPath(o)) && memLive(o) && firestore.exists(pp)
        && firestore.get(pp).data.get('status', '') == 'actif' && lv(firestore.get(pp).data.mods, n) && lv(mem(o).perms, n)
        && (mem(o).allProjects == true || pid in mem(o).projects);
    }
    // fichiers d'un projet : lecture = « Voir », envoi / suppression = « Modifier » ; 50 Mo au plus par fichier
    match /companies/{cid}/projects/{pid}/files/{fid} {
      allow read: if ownOk(cid, pid, 1) || partOk(cid, pid, 1);
      allow create: if (!fid.matches('^vobj_[a-f0-9]{32}$') || resource == null)
        && (ownOk(cid, pid, 2) || partOk(cid, pid, 2)) && request.resource.size < 50 * 1024 * 1024;
      // Les références versionnées désignent un envoi précis. Les anciens chemins restent compatibles.
      allow update: if !fid.matches('^vobj_[a-f0-9]{32}$')
        && (ownOk(cid, pid, 2) || partOk(cid, pid, 2)) && request.resource.size < 50 * 1024 * 1024;
      allow delete: if ownOk(cid, pid, 2) || partOk(cid, pid, 2);
    }
  }
}`;

// v1.0.275 : la TAILLE de l'organisation (petite / moyenne / grande) est un champ à part (companies/{cid}.taille), indépendant du pack.
// Sans valeur choisie, elle se déduit du pack comme avant (Basic = petite · Business = moyenne · Enterprise = grande) : aucun changement pour l'existant.
const TAILLES = [['petite', 'Petite entreprise', 'structure légère, services regroupés'], ['moyenne', 'Moyenne entreprise', 'services structurés, plusieurs conducteurs'], ['grande', 'Grande entreprise', 'directions, départements, hiérarchie avancée']];
const tailleOf = (company, planKey) => { const c = company || {}; if (c.kind === 'perso') return 'perso'; if (TAILLES.some(t => t[0] === c.taille)) return c.taille; return planKey === 'enterprise' ? 'grande' : planKey === 'business' ? 'moyenne' : 'petite'; };

const Team = (() => {
  const LS = {
    get(k, d = null) { try { const v = localStorage.getItem('team.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('team.' + k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem('team.' + k); } catch (e) {} },
  };
  let fb = null, auth = null, fs = null, st = null;
  const S = { user: null, cid: LS.get('cid'), company: LS.get('company'), me: LS.get('me'), members: LS.get('members', []), ready: false };

  function init() {
    if (fb) return true;
    if (!window.firebase) return false;
    fb = firebase.apps.length ? firebase.app() : firebase.initializeApp(FB_CONFIG);
    auth = firebase.auth(); fs = firebase.firestore();
    const emu = /[?&]emu=1/.test(location.search);
    try { fs.settings(emu ? { experimentalForceLongPolling: true, merge: true } : { experimentalAutoDetectLongPolling: true, merge: true }); } catch (e) {}
    if (emu) { auth.useEmulator('http://127.0.0.1:9099'); fs.useEmulator('127.0.0.1', 8080); }
    try { if (firebase.storage) { st = firebase.storage(); if (emu) st.useEmulator('127.0.0.1', 9199); } } catch (e) { console.warn('storage', e); st = null; }
    return true;
  }
  const ts = () => firebase.firestore.FieldValue.serverTimestamp();
  const withTimeout = (p, ms = 30000, msg = 'Délai dépassé (connexion lente ?)') => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);
  // v1.0.3xx (24/11/2026, demande du propriétaire : délégation + audit formalisés) : journal d'organisation, append-only,
  // lu par les administrateurs seulement. La règle Firestore companies/{cid}/audit existait déjà (préparée, jamais utilisée) —
  // ce point l'exploite enfin : statut Administrateur donné/retiré, permissions modifiées, membre retiré.
  function logAudit(action, extra = {}) {
    try { fs.collection('companies').doc(S.cid).collection('audit').add({ by: S.user.uid, byName: (S.me || {}).name || S.user.displayName || '', at: ts(), action, ...extra }); } catch (e) { console.warn('logAudit', e); }
  }
  const errMsg = (e) => {
    const c = (e && e.code) || '';
    return ({ 'auth/invalid-email': 'Adresse e-mail invalide', 'auth/user-not-found': 'Compte introuvable', 'auth/wrong-password': 'Mot de passe incorrect',
      'auth/invalid-credential': 'E-mail ou mot de passe incorrect', 'auth/invalid-login-credentials': 'E-mail ou mot de passe incorrect',
      'auth/email-already-in-use': 'Un compte existe déjà avec cet e-mail — connectez-vous', 'auth/weak-password': 'Mot de passe trop court (6 caractères minimum)',
      'auth/network-request-failed': 'Pas de connexion internet', 'auth/too-many-requests': 'Trop d\'essais, réessayez dans quelques minutes',
      'permission-denied': 'Accès refusé (droits insuffisants ou règles Firestore non installées)', 'unavailable': 'Serveur injoignable (internet ?)',
      // v1.0.? : quota Firestore dépassé (ex. plan Spark) — message clair au lieu du « Quota exceeded. » brut renvoyé par Firebase
      'resource-exhausted': 'Quota Firestore dépassé (limite quotidienne atteinte) — réessayez plus tard ou passez au plan payant (Blaze)' })[c] || (e && e.message) || String(e);
  };

  // ---------- état ----------
  const lvl0 = (mod) => { if (!S.ready) return 4; if (!S.me) return 0; return (S.me.perms || {})[mod] ?? 0; };
  // projet d'une organisation partenaire : droits = le plus petit entre ce que le titulaire accorde et le poste de la personne
  const sharedOf = (pid) => pid ? (S.shared || []).find(x => x.pid === pid) || null : null;
  const lvlFor = (mod, pid) => { const sh = sharedOf(pid); return sh ? (sh.status && sh.status !== 'actif' ? 0 : Math.min(+((sh.mods || {})[mod]) || 0, lvl0(mod))) : lvl0(mod); };
  const curPid = () => { try { return (typeof App !== 'undefined' && App.project && App.project.id) || null; } catch (e) { return null; } };
  const lvl = (mod) => lvlFor(mod, curPid());
  // réglages généraux décidés dans le panneau d'administration (config/app) : version minimale, maintenance, message, fonctions coupées
  const appCfg = () => LS.get('appCfg') || {};
  const qualityV3 = () => S.ready && S.company?.id === S.cid && S.company.qualityV3 === true;
  // mises en service par pack : chaque fonction récente est rattachée à des packs, avec un niveau par pack —
  // « dev » : le Super Admin seul · « test » : comptes listés · « pub » : tous les comptes de ce pack ; absent = la fonction n'existe pas dans ce pack
  // réglées dans le Centre de contrôle (config/app.fp, config/app.testers), sans mise à jour de l'application
  const FLAG_DEFS = { svclink: 'Liaison service interne ↔ intervenant du projet (Pro et plus)', materiaux: 'Module Matériaux : suivi du ferraillage, tonnage théorique/réel, écarts, stock (Pro et plus)',svcqual: 'Service Qualité (volets Administratif / Terrain, organigramme géré par l\'admin)', monespace: 'Mon espace', missionzone: 'Documentation par mission / zone + alertes « À traiter »', terraindoc: 'Terrain → Documentation (bouton PV, envoi automatique)', qdocs: 'Documentation qualité par partie d\'ouvrage + rangement Drive', orgq: 'Organigramme Qualité (branches, missions, code d\'accès)', svctravaux: 'Service Travaux (volets)', svchse: 'Service HSE (volets)', svctopo: 'Service Topographique (volets)', svclabo: 'Service Laboratoire (volets)', tabproj: 'Table de projet (réserves · RFI · visas, tableau de bord interactif)', espbet: 'Espace BET (volets)', esparchi: 'Espace Architecte / MOE (volets)', esplabo: 'Espace Laboratoire externe (volets)', espmoa: 'Espace Maître d\'ouvrage / AMO (volets)', espbc: 'Espace Bureau de contrôle (volets)', esptopo: 'Espace Topographe externe (volets)', espat: 'Espace Assistance technique / Délégué (volets)' };
  // par défaut : Enterprise = tout en « dev » ; Business = Service Qualité + Travaux (et ce qui les accompagne) + Espaces des intervenants (la documentation Terrain reste Enterprise)
  FLAG_DEFS.qualityv6 = 'Qualité 360° V6 (recette Enterprise)';
  const BIZ_FLAGS = ['svcqual', 'svctravaux', 'monespace', 'missionzone', 'qdocs', 'orgq', 'tabproj', 'espbet', 'esparchi', 'esplabo', 'espmoa', 'espbc', 'esptopo', 'espat'];
  const FLAG_DEFAULT = Object.fromEntries(Object.keys(FLAG_DEFS).map(k => [k, BIZ_FLAGS.includes(k) ? { business: 'dev', enterprise: 'dev' } : { enterprise: 'dev' }]));
  FLAG_DEFAULT.svclink = { pro: 'dev', business: 'dev', enterprise: 'dev' };
  // v1.0.3xx : Matériaux (Ferraillage) était jusqu'ici accessible côté Travaux par un bouton de l'ancien accueil
  // dédié (renderSvcTravaux), en dehors de ce réglage de visibilité. Cet accueil est retiré (demande du
  // propriétaire : interface standard pour tous les services) ; l'outil est maintenant un volet normal du
  // service Travaux (voir SVC_SHELLS, siteteam.js) et doit donc rester visible pour les mêmes comptes qu'avant.
  FLAG_DEFAULT.materiaux = { pro: 'pub', business: 'pub', enterprise: 'pub' };
  // v1.0.3xx : demande du propriétaire — il veut faire travailler une vraie équipe (technicien·ne·s, responsables,
  // administration/documentation) sur Service Qualité en pack Entreprise : codes d'accès par poste + organigramme
  // Qualité (orgq), et en même temps le circuit de documentation (Terrain → Documentation automatique, rangement
  // par partie d'ouvrage et par mission/zone). Activés (« pub ») pour Entreprise seulement — Business reste « dev »,
  // ces fonctions restent réservées à l'Entreprise comme décidé précédemment.
  FLAG_DEFAULT.orgq = { business: 'dev', enterprise: 'pub' };
  FLAG_DEFAULT.missionzone = { business: 'dev', enterprise: 'pub' };
  FLAG_DEFAULT.terraindoc = { enterprise: 'pub' };
  FLAG_DEFAULT.qdocs = { business: 'dev', enterprise: 'pub' };
  // v1.0.3xx (24/11/2026, nuit) : signalé par le propriétaire (capture d'écran) — en entrant dans le service
  // Qualité d'une vraie Entreprise, il retombait sur l'interface standard (catégories génériques) au lieu des
  // volets dédiés Administratif/Terrain/Commun déjà construits (SVC_SHELLS, siteteam.js). Cause : le drapeau
  // MAÎTRE qui affiche ces volets (svcqual) était resté « dev » (réservé au Super Admin) alors que ses drapeaux
  // compagnons (orgq, missionzone, qdocs juste au-dessus) avaient déjà été activés en « pub » — l'organigramme
  // Qualité et la documentation automatique existaient donc sans que les volets eux-mêmes ne s'affichent jamais
  // pour un vrai compte. Corrigé pour les 3 services prioritaires confirmés par le propriétaire (Qualité, Travaux,
  // HSE — les autres restent fermés, voir config/services) : svcqual et svctravaux étaient déjà prévus pour
  // Business (commentaire ci-dessus, BIZ_FLAGS) mais figés à « dev » ; svchse n'avait même pas d'entrée Business.
  FLAG_DEFAULT.svcqual = { business: 'pub', enterprise: 'pub' };
  FLAG_DEFAULT.svctravaux = { business: 'pub', enterprise: 'pub' };
  FLAG_DEFAULT.svchse = { business: 'pub', enterprise: 'pub' };
  const flagCfg = (k) => (appCfg().fp || {})[k] || FLAG_DEFAULT[k] || {};
  // pack en vigueur : aperçu du Super Admin (« Pack de travail »), sinon pack de l'espace
  const packPreview = () => { try { const v = JSON.parse(sessionStorage.getItem('st.preview') || 'null'); return v && v.plan ? (PLAN_ALIAS[v.plan] || v.plan) : ''; } catch (e) { return ''; } };
  const packNow = () => packPreview() || planOf(((S.ready && S.company) || {}).plan || PLAN_DEFAULT_COMPANY).k;
  const flag = (k) => { try { const lv = flagCfg(k)[packNow()];
    if (isSuper()) return packPreview() ? !!lv : true;
    if (lv === 'pub') return true;
    if (lv === 'test') { const em = ((S.user && S.user.email) || '').toLowerCase(); return !!em && (appCfg().testers || []).some(x => String(x).trim().toLowerCase() === em); } return false; } catch (e) { return false; } };
  const allFlags = (lv) => Object.fromEntries(Object.keys(FLAG_DEFS).map(k => [k, { basic: lv, pro: lv, business: lv, enterprise: lv }]));
  const applyFlags = (fp, testers, news) => LS.set('appCfg', { ...appCfg(), fp: fp || {}, ...(testers ? { testers } : {}), ...(news ? { news } : {}) });
  // v1.0.45 : accès sur code uniquement — le Super Admin n'est jamais concerné
  const inviteOnly = () => !!appCfg().inviteOnly && !isSuper();
  // anti-capture d'écran (Android FLAG_SECURE) : option de l'organisation, ou imposée à tous par le Super Admin (config/app.secureAll)
  const secureOn = () => !!(appCfg().secureAll || (S.ready && (S.company || {}).secureScreen && !isPerso()));
  // appliqué à chaque fois (sans cache) : l'état du téléphone suit toujours le réglage, y compris au retour dans l'application
  function secureApply() { const on = secureOn(); const P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.SecureScreen; if (P && P.set) P.set({ on }).catch(() => {}); document.documentElement.classList.toggle('st-secure', on); return on; }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') try { secureApply(); } catch (e) {} });
  const isOff = (mod) => !!mod && Array.isArray(appCfg().off) && appCfg().off.includes(mod) && !isSuper();
  // v1.0.34 : bibliothèque du service (Business / Enterprise) — chacun ne voit que les outils de son métier (postes cumulés : union).
  // Direction, administrateurs, petite entreprise, espace personnel et projet partagé : aucune restriction.
  const svcLib = () => {
    if (!S.ready || !S.me || isPerso() || isCollab() || isAdmin() || taille() === 'petite' || sharedOf(curPid())) return null;
    const svs = [S.me.service || tmRoleOf(S.me.role).s, ...(S.me.postes || []).map(k => tmRoleOf(k).s)];
    if (svs.some(s => !s || s === 'direction' || !SVC_LIB[s])) return null;
    return new Set([...LIB_CORE, ...svs.flatMap(s => SVC_LIB[s])]);
  };
  // 1.0.395 : une section peut être refusée individuellement (member.deny, posé par l'administrateur ou par l'invitation)
  const canSection = (k) => { if (isOff(SECTION_MOD[k] || 'projet') || lvl(SECTION_MOD[k] || 'projet') < 1) return false; if (S.me && !S.me.admin && Array.isArray(S.me.deny) && S.me.deny.includes(k)) return false; const L = svcLib(); return !L || L.has(k); };
  const isAdmin = () => !S.ready || !!(S.me && S.me.admin);
  // v1.0.57 : fonction premium permise ? Super Admin : toujours · pack (config/plans.<k>.feats : '*' ou liste ; absent = tout permis)
  // · offerte à cet espace (companies.featGrant.<k> : true ou date de fin) · essai du pack (featTrial jours depuis la création de l'espace)
  function featInfo(k) {
    if (isSuper() || !S.company) return { ok: true };
    const P = myPlan(), F = P.feats, g = (S.company.featGrant || {})[k], now = Date.now();
    if (F == null || F === '*' || (Array.isArray(F) && F.includes(k))) return { ok: true };
    if (g === true || tsMs(g) > now) return { ok: true, grant: tsMs(g) || 0 };
    const tr = +P.featTrial || 0, born = tsMs(S.company.createdAt) || now, end = born + tr * 864e5;
    if (tr && end > now) return { ok: true, trial: end };
    return { ok: false, trialEnded: tr ? end : 0 };
  }
  let featAsk = 0;
  async function featGate(k) {
    const i = featInfo(k); if (i.ok) return true;
    if (Date.now() - featAsk < 1500) return false; featAsk = Date.now();
    const L = (PREMIUM.find(x => x[0] === k) || [k, k])[1], up = Object.values(PLANS).filter(P => P.feats == null || P.feats === '*' || (Array.isArray(P.feats) && P.feats.includes(k))).map(P => P.l);
    const v = await menu(`🔒 « ${L} » n'est pas inclus dans votre pack ${myPlan().l}${i.trialEnded ? ` (essai terminé le ${new Date(i.trialEnded).toLocaleDateString('fr-FR')})` : ''}.\nDisponible avec : ${up.join(', ') || '—'}.`,
      [...(isAdmin() ? [{ label: 'Voir mon abonnement / demander un pack', icon: 'settings', value: 'plans' }] : []), { label: isAdmin() ? 'Fermer' : 'OK — demandez à votre administrateur', icon: 'check', value: 'ok' }]);
    if (v === 'plans') openCompany(isPerso() ? 'abo' : 'set');
    return false;
  }
  const myPlan = () => planFor(planOf((S.company || {}).plan || PLAN_DEFAULT_COMPANY), (S.company || {}).kind === 'perso');
  // Super Admin SiteTeam (le même compte que le propriétaire des licences Chantier dans les règles)
  const SUPER_EMAIL = 'abdessamad.daga94@gmail.com';
  const isSuper = () => !!(S.user && (S.user.email || '').toLowerCase() === SUPER_EMAIL);
  const orgType = () => orgTypeOf((S.company || {}).orgType || ((S.company || {}).kind === 'perso' ? 'independant' : 'entreprise'));
  // espace personnel vu par son propriétaire ; un collaborateur invité sur un projet voit seulement ce projet
  const isPerso = () => (S.company || {}).kind === 'perso' && (S.me || {}).role !== 'collaborateur';
  // taille d'entreprise (décision du 27/10) : elle suit le pack — Basic = petite · Business = moyenne · Enterprise = grande
  // (v1.0.275) un champ « taille » choisi par l'administrateur prime ; l'aperçu de pack du Super Admin garde la déduction par le pack
  const taille = () => tailleOf(packPreview() ? { ...(S.company || {}), taille: '' } : S.company, myPlan().k);
  const isCollab = () => (S.me || {}).role === 'collaborateur';
  // services de l'organisation : ceux choisis à la création (+ externes + ceux déjà utilisés par un membre) ; anciennes entreprises : tous
  const companyServices = () => { const c = S.company || {}; if (!Array.isArray(c.services)) return TM_SERVICES.filter(x => !SERVICES_LEGACY.includes(x.k) || (S.members || []).some(m => m.service === x.k));
    const keep = new Set([...c.services, 'externe', ...(S.members || []).map(m => m.service)]); return TM_SERVICES.filter(x => keep.has(x.k)); };
  // créer un code d'accès : administrateur, ou poste avec « Équipe » au niveau Valider
  // v1.0.35 : un administrateur peut déléguer le partage de codes (personnes sous la responsabilité du membre, validation par un administrateur)
  const canInvite = () => S.ready && !!S.me && !isPerso() && (S.me.admin || lvl('equipe') >= 3 || S.me.canInvite === true);
  // packs modifiables par le Super Admin : config/plans (Firestore) remplace les valeurs par défaut du code
  function applyPlanCfg(cfg) { if (!cfg) return; for (const [k, v] of Object.entries(cfg)) { if (!v || typeof v !== 'object') continue; PLANS[k] = { ...(PLANS[k] || {}), ...v, k }; } }
  async function loadPlanCfg() {
    applyPlanCfg(LS.get('plansCfg'));
    const so = LS.get('svcOpen'); if (Array.isArray(so)) SERVICES_OPEN = so;
    try { const [d, sv, ap] = await withTimeout(Promise.all([fs.collection('config').doc('plans').get(), fs.collection('config').doc('services').get(), fs.collection('config').doc('app').get().catch(() => null)]), 10000);
      if (d.exists) { LS.set('plansCfg', d.data()); applyPlanCfg(d.data()); }
      if (ap) { LS.set('appCfg', ap.exists ? ap.data() : {}); LS.set('appCfgAt', Date.now()); }
      if (sv.exists && Array.isArray(sv.data().open)) { SERVICES_OPEN = sv.data().open; LS.set('svcOpen', SERVICES_OPEN); }
      if (sv.exists) LS.set('cloud', { on: sv.data().storage === true, maxMb: +sv.data().maxMb || 50 }); } catch (e) { console.warn('plans cfg', e); }
  }
  // postes de l'organisation (renommés, désactivés, créés)
  async function loadPostes() {
    const apply = (L) => { ROLE_CFG = {}; ROLE_CUSTOM = []; for (const x of L || []) { if (TM_ROLES.some(r => r.k === x.k)) ROLE_CFG[x.k] = x;
      else { const B = tmRoleOf(x.like) || {}; ROLE_CUSTOM.push({ k: x.k, l: x.l, s: x.s, rank: x.rank || 9, like: x.like, perms: x.perms || B.perms || {}, admin: false, disabled: !!x.disabled, custom: true }); } } };
    apply(LS.get('postes'));
    try { const q = await withTimeout(fs.collection('companies').doc(S.cid).collection('postes').get(), 10000); const L = q.docs.map(d => ({ k: d.id, ...d.data() })); LS.set('postes', L); apply(L); } catch (e) { console.warn('postes', e); }
  }
  // limites du pack (appliquées dans l'application ; la vérification serveur viendra avec la facturation)
  async function checkLimit(kind) {
    const P = myPlan();
    if (kind === 'users') {
      if (!P.users) return true;
      let pending = 0; try { const q = await fs.collection('invites').where('cid', '==', S.cid).get(); pending = q.docs.filter(d => !d.data().used).length; } catch (e) {}
      const n = S.members.length + pending; if (n < P.users) return true;
      if (P.extraUserPrice) return confirmBox(`Votre pack ${P.l} inclut ${P.users} comptes (${n} utilisés ou en attente).\nChaque compte supplémentaire : ${P.extraUserPrice} MAD/mois.`, 'Continuer');
      await limitBox(`Le pack ${P.l} est limité à ${P.users} compte(s) (${n} utilisés ou en attente).`); return false;
    }
    if (kind === 'projects') {
      if (!P.projects) return true;
      const n = (await DB.all('projects')).filter(p => !p.deleted).length; if (n < P.projects) return true;
      await limitBox(`Le pack ${P.l} est limité à ${P.projects} projet(s).`); return false;
    }
    return true;
  }
  async function limitBox(msg) {
    const up = Object.values(PLANS).filter(x => x.k !== myPlan().k && (x.price == null || x.price > (myPlan().price || 0))).map(x => x.l).join(', ');
    const v = await menu(`🔒 ${msg}\nPour aller plus loin : ${up || '—'}.`, [...(isAdmin() ? [{ label: 'Voir les packs', icon: 'settings', value: 'plans' }] : []), { label: 'Fermer', icon: 'check', value: 'ok' }]);
    if (v === 'plans') openCompany('set');
  }
  const ENVKEY = (typeof location !== 'undefined' && location.hostname) || 'app';
  const teamsOn = () => S.company && S.company.teamsVersion === 1 && taille() !== 'petite';
  const canProject = (pid) => {
    if (!S.ready) return true;
    if (!S.me || !(isAdmin() || S.me.allProjects || (S.me.projects || []).includes(pid))) return false;
    if (sharedOf(pid) || !teamsOn() || isAdmin()) return true;
    const p = (S.projectTeams || LS.get('projectTeams', {}))[pid];
    return !!p && (!p.teamEnabled || (p.teamUids || []).includes(S.user.uid));
  };
  const noteProject = p => { S.projectTeams = S.projectTeams || LS.get('projectTeams', {}); S.projectTeams[p.id] = { teamEnabled: false, teamUids: [], local: true }; LS.set('projectTeams', S.projectTeams); };
  // ---------- code pack : entré par la personne, il ouvre le pack choisi par le Super Admin (création d'espace ou changement de pack) ----------
  async function readPackCode(raw) {
    const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9-]/g, ''); if (!code) return null;
    const d = await withTimeout(fs.collection('packCodes').doc(code).get());
    if (!d.exists) throw new Error('Code introuvable — vérifiez les lettres et les chiffres');
    const C = { code, ...d.data() };
    if (C.status !== 'valide') throw new Error('Ce code a été annulé');
    if (C.expiresAt && C.expiresAt.toMillis && C.expiresAt.toMillis() < Date.now()) throw new Error('Ce code a expiré');
    if ((C.usedBy || []).includes(S.user.uid)) throw new Error('Vous avez déjà utilisé ce code');
    if ((C.uses || 0) >= (C.maxUses || 1)) throw new Error('Ce code a déjà été utilisé le nombre de fois prévu');
    // v1.0.3xx : anti-partage — code réservé à l'email de la personne qui l'a demandé/payé (vérifié aussi côté
    // serveur par codePlanOk, ceci n'est qu'un message clair avant d'essayer)
    if (C.email && C.email !== (S.user.email || '').toLowerCase()) throw new Error('Ce code est réservé à un autre compte');
    return C;
  }
  const codeSub = (C) => C.days > 0 ? { planStatus: 'essai', trialEndsAt: firebase.firestore.Timestamp.fromMillis(Date.now() + C.days * 864e5) } : { planStatus: 'actif' };
  const codeLabel = (C) => `${planOf(C.plan).e || ''} ${planOf(C.plan).l}${C.days > 0 ? ` pendant ${C.days} jours` : ' (sans limite de durée)'}`;
  function writeWithPackCode(ref, data, code, create = false) {
    const batch = fs.batch(), value = firebase.firestore.FieldValue;
    const payload = { ...data, packCode: code.code };
    if (create) batch.set(ref, payload);
    else batch.update(ref, payload);
    batch.update(fs.collection('packCodes').doc(code.code), {
      uses: value.increment(1), usedBy: value.arrayUnion(S.user.uid), lastUsedAt: ts(), lastUsedCid: ref.id,
    });
    return batch.commit();
  }
  async function askPackCode() {
    const r = await formSheet('Code pack', [{ name: 'code', label: 'Code reçu de SiteTeam', placeholder: 'Ex : PRO-7K2M9Q' }], { okLabel: 'Vérifier' });
    if (!r || !r.code) return null;
    const ld = loading('Vérification du code…');
    try {
      const C = await readPackCode(r.code);
      if (!C?.beta) { ld.close(); return C; }
      await withTimeout(S.user.reload());
      if (S.user.emailVerified) {
        await withTimeout(S.user.getIdToken(true));
        ld.close();
        return C;
      }
      ld.close();
      if (await confirmBox('Confirmez votre adresse e-mail avant d’activer ce code bêta.', 'Envoyer le lien de confirmation')) {
        await withTimeout(S.user.sendEmailVerification());
        await alertBox('Ouvrez le lien reçu par e-mail, puis saisissez de nouveau le code bêta.');
      }
      return null;
    } catch (e) { ld.close(); alertBox(e.message || errMsg(e)); return null; }
  }
  // espace déjà créé : l'administrateur passe au pack du code
  async function applyPackCode() {
    if (!S.cid || !isAdmin()) return alertBox('Seul un administrateur de l\'espace peut entrer un code pack.');
    const C = await askPackCode(); if (!C) return false;
    if (isPerso() && !['basic','pro'].includes(C.plan)) return alertBox('Business et Enterprise sont des organisations séparées. Créez un espace organisation pour utiliser ce code.');
    if (!(await confirmBox(`Activer ${codeLabel(C)} sur « ${S.company.name} » ?`, 'Activer'))) return false;
    const ld = loading('Activation…');
    try {
      const sub = codeSub(C);
      await withTimeout(writeWithPackCode(fs.collection('companies').doc(S.cid), { plan: C.plan, ...sub }, C));
      S.company = { ...S.company, plan: C.plan, ...sub, packCode: C.code }; LS.set('company', S.company); ld.close();
      await alertBox(`Pack ${planOf(C.plan).l} activé ✓`); location.reload(); return true;
    } catch (e) { ld.close(); alertBox(errMsg(e)); return false; }
  }
  // ---------- demande de pack (la facturation n'est pas en ligne : la demande arrive dans le panneau d'administration) ----------
  // v1.0.3xx : svcInfo ({ id, label }) optionnel — demande d'accès à UN service autonome précis (Pro Service autonome,
  // chaque service verrouillé séparément — demande du propriétaire), plutôt qu'au pack « Pro » en général. Sans svcInfo,
  // comportement strictement inchangé (demande de pack classique, Individuel/Organisation).
  async function requestPack(k, perso, svcInfo) {
    if (isPerso() && !['basic','pro'].includes(k)) return alertBox('Business et Enterprise nécessitent un espace organisation séparé.');
    // Super Admin : pas de demande, le pack s'applique tout de suite à l'espace ouvert (les règles l'autorisent pour lui seul)
    if (isSuper() && S.cid && S.company) {
      const P0 = planFor(planOf(k), (S.company || {}).kind === 'perso');
      if (!(await confirmBox(`Passer « ${S.company.name} » au pack ${P0.l} (actif) ?`, 'Activer'))) return false;
      try { await withTimeout(fs.collection('companies').doc(S.cid).update({ plan: k, planStatus: 'actif' })); S.company = { ...S.company, plan: k, planStatus: 'actif' }; LS.set('company', S.company);
        toast(`Pack ${P0.l} activé ✓`); setTimeout(() => location.reload(), 600); return true; } catch (e) { alertBox(errMsg(e)); return false; }
    }
    const P = planFor(planOf(k), perso), lbl = svcInfo ? `${svcInfo.label} (${P.l})` : P.l;
    const r = await formSheet(`Demander ${lbl}`, [{ name: 'msg', label: 'Message (optionnel)', type: 'textarea', placeholder: 'Ex : nombre d\'utilisateurs, besoin particulier…' }, { name: 'tel', label: 'Téléphone (optionnel)', type: 'tel' }], { okLabel: 'Envoyer la demande' });
    if (!r) return false;
    try {
      await withTimeout(fs.collection('packRequests').add({ uid: S.user.uid, email: S.user.email || '', name: (S.me || {}).name || S.user.displayName || '', cid: S.cid || '', cname: (S.company || {}).name || '',
        plan: k, perso: !!perso, ...(svcInfo ? { svc: svcInfo.id, svcLabel: svcInfo.label } : {}), msg: (r.msg || '').slice(0, 1000), tel: (r.tel || '').slice(0, 40), status: 'attente', at: ts() }));
      await alertBox(`Demande envoyée ✓\nSiteTeam vous répond et active ${lbl}.`); return true;
    } catch (e) { alertBox(errMsg(e)); return false; }
  }
  // ---------- fichiers partagés (Cloud Storage) : activés par le Super Admin (config/services.storage), jamais sans son accord ----------
  const cloudCfg = () => LS.get('cloud') || { on: false, maxMb: 50 };
  const transferEndpoint = null;  // renseigné uniquement dans un build de recette dédié
  async function cloudTransfer(method, path, body, headers = {}, endpoint = '/v1/objects/') {
    const user = auth?.currentUser, cid = S.cid;
    if (!user || !cid || S.user?.uid !== user.uid) throw new Error('Session de transfert absente');
    const current = () => auth.currentUser?.uid === user.uid && S.user?.uid === user.uid && S.cid === cid;
    const token = await user.getIdToken();
    if (!current()) throw new Error('Session de transfert modifiée');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 180000);
    try {
      const response = await fetch(transferEndpoint + endpoint + path, {
        method, body, headers: { ...headers, Authorization: 'Bearer ' + token }, redirect: 'error', signal: controller.signal,
      });
      if (!response.ok) {
        const error = new Error('Transfert refusé (' + response.status + ')');
        if (response.status === 404) error.code = 'storage/object-not-found';
        throw error;
      }
      let contents;
      if (method === 'GET') contents = await response.blob();
      if (method === 'POST') contents = await response.json();
      if (method === 'HEAD') contents = true;
      if (!current()) throw new Error('Session de transfert modifiée');
      return contents;
    } finally {
      clearTimeout(timer);
    }
  }
  const cloudOn = () => !!(S.ready && (st || transferEndpoint) && S.cid && cloudCfg().on && (myPlan().storageGb || 0) > 0);
  const qualityFilesAvailable = () => qualityV3() && !!transferEndpoint && cloudOn();
  const qualityReviewAvailable = () => qualityV3() && !!transferEndpoint && myPlan().k === 'enterprise';
  async function attestQualityRecolement(pid, scope, work, revision) {
    const key = /^[A-Za-z0-9_-]{1,128}$/;
    if (!qualityReviewAvailable() || !canProject(pid) || sharedOf(pid) || !canSection('docq') ||
        !key.test(S.cid || '') || typeof pid !== 'string' || !key.test(pid) ||
        typeof scope !== 'string' || !/^q_[A-Za-z0-9_-]{1,60}$/.test(scope) ||
        typeof work !== 'string' || !/^w_[A-Za-z0-9_-]{1,60}$/.test(work) ||
        !Number.isSafeInteger(revision) || revision < 1 || revision > 999999999) return false;
    const response = await cloudTransfer('POST', [S.cid, pid, scope, work, revision].join('/'),
      undefined, {}, '/v1/quality-recolement/');
    return response?.revision === revision + 1;
  }
  async function qualityLibraryArchive(method, pid, folderId, fileId, revision) {
    if (!qualityFilesAvailable() || !canProject(pid) || sharedOf(pid) || !canSection('docq') ||
        !['GET', 'HEAD', 'POST'].includes(method) || !/^[A-Za-z0-9_-]{1,128}$/.test(pid) ||
        !/^f_[A-Za-z0-9_-]{1,60}$/.test(folderId) || !/^[A-Za-z0-9_-]{1,128}$/.test(fileId) ||
        !Number.isSafeInteger(revision) || revision < 1) return null;
    return cloudTransfer(method, [S.cid, pid, folderId, fileId, revision].join('/'), undefined, {}, '/v1/quality-library-archive/');
  }
  function qualityFileBase(projectId, owner, zone, dayId) {
    const hex = Array.from(new TextEncoder().encode(zone), byte => byte.toString(16).padStart(2, '0')).join('');
    if (hex.length > 120) throw new Error('Le nom de zone est trop long pour les pièces privées.');
    return `companies/${S.cid}/projects/${projectId}/qualityReceptionFiles/${owner}/${hex}/${dayId}`;
  }
  async function qualityFileTransfer(method, target, fileOrRef) {
    if (!qualityFilesAvailable() || !canProject(target.projectId) || sharedOf(target.projectId)) {
      throw new Error('Le transfert privé est indisponible.');
    }
    const base = qualityFileBase(target.projectId, target.owner, target.zone, target.dayId);
    if (method === 'POST') {
      const file = fileOrRef;
      const filename = file.name.replace(/[\\/\x00-\x1f]/g, '-').trim().slice(0, 120);
      if (!filename || !file.size || file.size > cloudCfg().maxMb * 1048576) throw new Error('Nom ou taille de pièce invalide.');
      return cloudTransfer(method, base, file, { 'X-SiteTeam-Filename': encodeURIComponent(filename),
        ...(target.evidence ? { 'X-SiteTeam-Evidence': target.evidence } : {}) });
    }
    const id = fileOrRef?.slice(base.length + 1);
    if (!/^vobj_[a-f0-9]{32}$/.test(id || '') || fileOrRef !== base + '/' + id) throw new Error('Référence de pièce invalide.');
    return cloudTransfer(method, fileOrRef);
  }
  const canCloud = (f, n = 1) => !!(f && f.projectId && canProject(f.projectId) && lvlFor('files', f.projectId) >= n);
  function cloudPath(f) {
    const cid = sharedOf(f.projectId)?.cid || S.cid;
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const version = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    const scope = transferEndpoint && f.storageService;
    if (scope && !/^[A-Za-z0-9_-]{1,128}$/.test(scope)) throw new Error('Service de stockage invalide');
    return `companies/${cid}/projects/${f.projectId}${scope ? '/services/' + scope : ''}/files/vobj_${version}`;
  }
  async function cloudUpload(f) {
    if (!f.blob) throw new Error('fichier absent du téléphone');
    if (f.blob.size > cloudCfg().maxMb * 1048576) throw new Error(`fichier trop lourd (plus de ${cloudCfg().maxMb} Mo)`);
    const path = cloudPath(f);
    if (transferEndpoint) {
      const projectPath = path.slice(0, path.lastIndexOf('/'));
      const result = await cloudTransfer('POST', projectPath, f.blob);
      const fid = result?.sref?.slice(projectPath.length + 1);
      if (result?.sref !== projectPath + '/' + fid || !/^vobj_[a-f0-9]{32}$/.test(fid ?? '') || result.ssize !== f.blob.size) {
        throw new Error('Référence de transfert invalide');
      }
      return result;
    }
    const task = st.ref(path).put(f.blob, { contentType: f.mime || f.blob.type || 'application/octet-stream', customMetadata: { by: S.user.uid, name: String(f.name || '').slice(0, 200) } });
    let timedOut = false;
    const timer = setTimeout(() => {
      // Si Firebase a déjà terminé, cancel() renvoie false et son résultat reste valable.
      timedOut = task.cancel();
    }, 180000);
    try {
      await task;
    } catch (e) {
      if (timedOut && e.code === 'storage/canceled') throw new Error('Envoi trop long (connexion lente ?)');
      throw e;
    } finally {
      clearTimeout(timer);
    }
    return { sref: path, ssize: f.blob.size };
  }
  async function cloudDownload(f) {
    if (transferEndpoint) {
      const blob = await cloudTransfer('GET', f.sref);
      return new Blob([blob], { type: f.mime || 'application/octet-stream' });
    }
    const url = await withTimeout(st.ref(f.sref).getDownloadURL(), 20000), type = f.mime || 'application/octet-stream';
    const H = window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() && Capacitor.Plugins && Capacitor.Plugins.CapacitorHttp;
    if (H) {   // téléphone : requête native (pas de restriction CORS)
      const r = await withTimeout(H.request({ url, method: 'GET', responseType: 'blob' }), 180000);
      if (r.status && r.status >= 400) throw new Error('téléchargement refusé (' + r.status + ')');
      const bin = atob(String(r.data || '')), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return new Blob([u], { type });
    }
    const r = await withTimeout(fetch(url), 180000); if (!r.ok) throw new Error('téléchargement refusé (' + r.status + ')');
    const b = await r.blob(); return b.type ? b : new Blob([b], { type });
  }
  async function cloudRemove(sref) { if ((st || transferEndpoint) && sref) { try { if (transferEndpoint) await cloudTransfer('DELETE', sref); else await st.ref(sref).delete(); } catch (e) { if (e.code !== 'storage/object-not-found') console.warn('cloud del', e); } } }
  // projets partagés par d'autres organisations (companies/{moi}/shared)
  const isFirestoreQuota = e => !!e && (String(e.code || '').split('/').pop() === 'resource-exhausted' || /quota exceeded|resource exhausted/i.test(String(e.message || e)));
  async function loadShared(strictQuota = false) {
    S.shared = LS.get('shared') || [];
    try {
      const q = await withTimeout(fs.collection('companies').doc(S.cid).collection('shared').get(), 10000); const L = q.docs.map(d => ({ pid: d.id, ...d.data() }));
      // accès à jour (le titulaire peut changer les modules, suspendre ou retirer l'organisation)
      await Promise.all(L.map(async (x) => { try { const d = await fs.collection('companies').doc(x.cid).collection('projects').doc(x.pid).collection('partners').doc(S.cid).get();
        if (d.exists) { x.mods = d.data().mods || {}; x.status = d.data().status || 'actif'; x.role = d.data().role || x.role; } else { x.mods = {}; x.status = 'retire'; } } catch (e) { if (strictQuota && isFirestoreQuota(e)) throw e; } }));
      S.shared = L; LS.set('shared', S.shared);
    } catch (e) { if (strictQuota && isFirestoreQuota(e)) throw e; console.warn('shared', e); }
    return S.shared;
  }

  // ---------- démarrage : connexion obligatoire ----------
  async function boot() {
    if (!init()) { toast('Module de connexion absent — mode local'); return; }
    // v1.0.393 : le démarrage ne reste plus bloqué si la connexion ne répond pas (stockage interne du téléphone
    // indisponible — « The transaction was aborted » — ou saturé) : au bout de 15 s on continue avec le compte déjà en mémoire,
    // sinon un écran clair propose « Réessayer » au lieu de l'écran « Ouverture… » sans fin.
    const trail = (m) => { try { if (typeof bootTrail === 'function') bootTrail(m); } catch (e) {} };
    trail('connexion : lecture du compte');
    const user = await new Promise((res) => { let done = false; const fin = (u) => { if (!done) { done = true; res(u); } };
      let un = null; try { un = auth.onAuthStateChanged(u => { try { un && un(); } catch (e) {} fin(u || null); }, () => fin(auth.currentUser || null)); } catch (e) { fin(auth.currentUser || null); }
      setTimeout(() => { if (!done) { trail('connexion : pas de réponse après 15 s'); fin(auth.currentUser || undefined); } }, 15000); });
    if (user === undefined) { await gateScreen('Démarrage bloqué', 'Le compte n\'a pas pu être lu sur ce téléphone (stockage interne indisponible ou plein).\n\nVérifiez l\'espace libre du téléphone (Paramètres › Stockage), puis touchez « Réessayer ». N\'effacez pas les données de l\'application : vos saisies non synchronisées y sont gardées.', { retry: true }); }
    trail('connexion : ' + (user ? 'compte trouvé' : 'aucun compte'));
    if (!user) { await loginScreen(); }
    S.user = auth.currentUser; ST_SUPER = isSuper();
    await loadMembership(); trail('organisation chargée');
    await gate(); trail('contrôles passés');
    setTimeout(() => askPoste().catch(e => console.warn('poste', e)), 1500);
    setTimeout(() => checkAnnonces().catch(e => console.warn('annonces', e)), 3000);
    setInterval(() => { if (document.visibilityState === 'visible') checkAnnonces().catch(() => {}); }, 10 * 60000);
    auth.onAuthStateChanged(u => { if (!u && S.ready) { S.ready = false; location.reload(); } });
  }
  // ---------- espace personnel : Basic = Free (sans poste) ; Pro et plus = service + poste choisis une fois ----------
  const isFree = () => isPerso() && myPlan().k === 'basic';
  async function askPoste(force) {
    if (!S.ready || !isPerso() || isFree() || (!force && metierOf((S.profil || {}).metier))) return false;
    // poste verrouillé (v1.0.30) : une fois choisi, l'utilisateur ne le change plus lui-même (seul le Super Admin peut le refaire)
    if (metierOf((S.profil || {}).metier) && !isSuper()) { toast('Votre poste est fixé. Pour le changer, contactez SiteTeam.'); return false; }
    const opts = TM_SERVICES.filter(x => x.k !== 'direction' && x.k !== 'externe' && x.k !== 'perso' && !SERVICES_LEGACY.includes(x.k))
      .flatMap(sv => TM_ROLES.filter(r => r.s === sv.k && !ROLE_LEGACY[r.k]).map(r => ({ value: r.k, label: `${sv.l} › ${r.l}` })));
    const r = await formSheet('Votre service et votre poste', [{ name: 'info', type: 'info', label: `Pack ${myPlan().l}`, value: 'L\'application s\'adapte à votre poste : tableau de bord, outils et recommandations.' },
      { name: 'm', label: 'Service › poste', type: 'select', options: opts, value: (S.profil || {}).metier || 'conducteur' }], { okLabel: 'Enregistrer' });
    if (!r || !r.m) return false;
    S.profil = { ...(S.profil || {}), metier: r.m }; LS.set('profile', { ...(LS.get('profile') || {}), profil: S.profil });
    try { await withTimeout(fs.collection('users').doc(S.user.uid).set({ profil: S.profil }, { merge: true })); } catch (e) { console.warn('profil', e); }
    toast('Poste enregistré ✓'); try { ST.refreshRole(); } catch (e) {} return true;
  }
  // ---------- décisions du panneau d'administration appliquées dans l'application ----------
  // écran bloquant (compte bloqué, organisation suspendue, maintenance, version trop ancienne) : l'application s'arrête là
  function gateScreen(title, text, opts = {}) {
    Quality360Route.unmount();
    document.querySelectorAll('.st-gate').forEach(x => x.remove());
    const el = document.createElement('div'); el.className = 'fullpage st-gate';
    el.innerHTML = `<div class="st-gate-in"><div class="st-gate-logo">${typeof stLogo === 'function' ? stLogo() : ''}</div><h1>${esc(title)}</h1><p>${esc(text).replace(/\n/g, '<br>')}</p>
      <div class="st-gate-b">${opts && opts.update ? `<button class="btn" data-g="upd">${icon('upload')} Mettre à jour</button>` : ''}${opts && opts.switcher && (S.workspaces || []).length > 1 ? '<button class="btn ghost" data-g="ws">Changer d\'espace</button>' : ''}
      ${opts && opts.retry ? '<button class="btn ghost" data-g="retry">Réessayer</button>' : ''}<button class="btn ghost" data-g="out">Se déconnecter</button></div></div>`;
    document.body.appendChild(el);
    const on = (k, f) => { const b = $(`[data-g=${k}]`, el); if (b) b.onclick = f; };
    on('upd', () => { try { typeof PLAY_STORE_BUILD !== 'undefined' && PLAY_STORE_BUILD ? openUrl('https://play.google.com/store/apps/details?id=com.siteteam.app') : checkUpdate(true); } catch (e) {} });
    on('ws', () => openSwitcher()); on('retry', () => location.reload()); on('out', () => logout());
    return new Promise(() => {});
  }
  // écran « code d'accès obligatoire » : le seul bouton utile est « Entrer mon code d'accès »
  function gateCode() {
    gateScreen('🔑 Code d\'accès nécessaire', 'SiteTeam est accessible sur invitation.\nEntrez le code d\'accès donné par votre responsable pour ouvrir l\'application.', { switcher: true });
    const b = document.querySelector('.st-gate .st-gate-b');
    if (b) { b.insertAdjacentHTML('afterbegin', '<button class="btn" data-g="code">🔑 Entrer mon code d\'accès</button>'); b.querySelector('[data-g=code]').onclick = () => joinWithCode(); }
    return new Promise(() => {});
  }
  async function gate() {
    if (isSuper()) return;
    const C = appCfg(), V = typeof APP_VERSION === 'string' ? APP_VERSION : '';
    if (C.maintenance && C.maintenance.on) return gateScreen('🛠 Maintenance', C.maintenance.text || 'SiteTeam est en maintenance. Revenez dans quelques minutes.', { retry: true });
    if (C.minVersion && /^\d+\.\d+\.\d+$/.test(V) && typeof verCmp === 'function' && verCmp(V, C.minVersion) < 0)
      return gateScreen('⬆️ Mise à jour obligatoire', `Cette version (${V}) n'est plus prise en charge. Installez la version ${C.minVersion} ou plus récente pour continuer. Vos données restent sur le téléphone.`, { update: true });
    // accès sur code uniquement : un espace personnel n'ouvre plus l'application (sauf autorisation du Super Admin) ; une organisation se rejoint par code
    if (inviteOnly() && S.company && !S.company.allowed && isPerso()) return gateCode();
    // v1.0.53 : accès limité dans le temps — espace (Super Admin) ou membre (administrateur de l'organisation)
    const ce = S.company && tsMs(S.company.accessUntil), me = S.me && !S.me.admin && tsMs(S.me.until), nm = S.company && S.company.name || 'cette organisation';
    if (ce && Date.now() > ce) return gateScreen('⏳ Accès terminé', `L'accès à « ${nm} » a pris fin le ${new Date(ce).toLocaleDateString('fr-FR')}.\nVos données ne sont pas effacées. Pour prolonger : ${SUPPORT_EMAIL}`, { switcher: true, retry: true });
    if (me && Date.now() > me) return gateScreen('⏳ Accès terminé', `Votre accès à « ${nm} » a pris fin le ${new Date(me).toLocaleDateString('fr-FR')}.\nDemandez à l'administrateur de l'organisation de le prolonger.`, { switcher: true, retry: true });
    { const end = [ce, me].filter(x => x > Date.now()).sort((a, b) => a - b)[0];
      if (end) { const d = Math.ceil((end - Date.now()) / 864e5), k = 'acc.warn.' + new Date().toISOString().slice(0, 10);
        if (d <= 3) { try { if (!localStorage.getItem(k)) { localStorage.setItem(k, '1'); setTimeout(() => toast(`⏳ Votre accès à « ${nm} » se termine dans ${d} jour(s)`), 2500); } } catch (e) {} }
        if (end - Date.now() < 2 ** 31 - 1) { clearTimeout(gate._t); gate._t = setTimeout(() => gate(), end - Date.now() + 1500); } } }
    if (S.company && S.company.planStatus === 'suspendu')
      return gateScreen('⏸ Organisation suspendue', `L'accès à « ${S.company.name || 'cette organisation'} » est suspendu par SiteTeam.\nVos données ne sont pas effacées. Contact : ${SUPPORT_EMAIL}`, { switcher: true });
  }
  // présence : e-mail, dernière ouverture, version (pour le panneau d'administration), au plus une fois par heure
  function presence(prof) {
    try { if (Date.now() - (+localStorage.getItem('st.seenAt') || 0) < 3600e3 && prof.appVersion === APP_VERSION) return; localStorage.setItem('st.seenAt', String(Date.now())); } catch (e) {}
    fs.collection('users').doc(S.user.uid).set({ email: S.user.email || '', name: prof.name || S.user.displayName || '', lastSeen: ts(), appVersion: typeof APP_VERSION === 'string' ? APP_VERSION : '',
      platform: (window.Capacitor && Capacitor.getPlatform && Capacitor.getPlatform()) || 'web' }, { merge: true }).catch(e => console.warn('presence', e));
  }
  // annonces envoyées depuis le panneau : à tous, à une personne, ou à une organisation ; notification sur le téléphone
  async function checkAnnonces() {
    if (!S.ready || !S.user) return [];
    const seen = +(LS.get('annSeen') || 0), out = [];
    const q1 = await withTimeout(fs.collection('annonces').where('target', 'in', ['all', S.user.uid]).limit(50).get(), 15000).catch(e => { console.warn('annonces', e); return null; });
    if (q1) q1.forEach(d => out.push({ id: d.id, ...d.data() }));
    if (S.cid) { const q2 = await withTimeout(fs.collection('companies').doc(S.cid).collection('annonces').orderBy('at', 'desc').limit(10).get(), 15000).catch(() => null); if (q2) q2.forEach(d => out.push({ id: d.id, ...d.data() })); }
    const ms = (x) => (x.at && x.at.toMillis ? x.at.toMillis() : 0), fresh = out.filter(x => ms(x) > seen).sort((a, b) => ms(b) - ms(a));
    if (!fresh.length) return [];
    LS.set('annSeen', Math.max(...fresh.map(ms)));
    try { const N = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.LocalNotifications; if (N && N.schedule) await N.schedule({ notifications: [{ id: Math.floor(Math.random() * 1e6), title: fresh[0].title || 'SiteTeam', body: String(fresh[0].text || '').slice(0, 200) }] }); } catch (e) {}
    if (!document.querySelector('.st-gate')) sheet(`<div class="st-ann">${fresh.map(x => `<div class="tm-box"><b>📣 ${esc(x.title || 'SiteTeam')}</b><p>${esc(x.text || '').replace(/\n/g, '<br>')}</p><small class="muted">${new Date(ms(x)).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></div>`).join('')}</div>`, { title: 'Annonces SiteTeam' });
    return fresh;
  }
  // erreurs de l'application envoyées au panneau (sans données personnelles : message, fichier, version) — 10 au plus par ouverture
  const errSent = new Set();
  function logError(msg, src, stack) {
    try {
      msg = String(msg || '').slice(0, 300); if (!msg || /ResizeObserver|Script error|Load failed|NetworkError|Failed to fetch/i.test(msg)) return;
      if (!fs || !S.user || errSent.size >= 10 || errSent.has(msg)) return; errSent.add(msg);
      fs.collection('errors').add({ uid: S.user.uid, cid: S.cid || '', msg, src: String(src || '').slice(0, 200), stack: String(stack || '').split('\n').slice(0, 4).join('\n').slice(0, 600),
        ver: typeof APP_VERSION === 'string' ? APP_VERSION : '', platform: (window.Capacitor && Capacitor.getPlatform && Capacitor.getPlatform()) || 'web', at: ts() }).catch(() => {});
    } catch (e) {}
  }
  // v1.0.53 : « Signaler un problème » : texte de la personne + diagnostic (version, téléphone, étapes, erreurs) → panneau (Erreurs › Signalements)
  async function reportIssue(text, diag) {
    if (!fs || !S.user) throw new Error('Connexion nécessaire');
    await withTimeout(fs.collection('errors').add({ uid: S.user.uid, cid: S.cid || '', msg: String(text || '').slice(0, 300), src: 'signalement · ' + String((S.user.email || '') + ' ' + (S.company ? S.company.name || '' : '')).slice(0, 180),
      stack: String(diag || '').slice(0, 4000), ver: typeof APP_VERSION === 'string' ? APP_VERSION : '', platform: (window.Capacitor && Capacitor.getPlatform && Capacitor.getPlatform()) || 'web', at: ts() }));
  }
  window.addEventListener('error', (e) => logError(e.message, (e.filename || '') + ':' + (e.lineno || ''), e.error && e.error.stack));
  window.addEventListener('unhandledrejection', (e) => { const r = e.reason || {}; logError(r.message || String(r), 'promise', r.stack); });
  // ---------- validation des PV ----------
  function canValidateForm(f) {
    if (!S.ready || !S.me || !f || f.aut === S.user.uid || sharedOf(f.projectId)) return false;
    if (S.me.admin || lvl('forms') >= 4) return true;
    const a = (S.members || []).find(m => m.uid === f.aut);
    return lvl('forms') >= 3 && !!a && a.managerUid === S.user.uid;
  }
  // ---------- Workspace Switcher : un compte, plusieurs espaces (espace personnel, organisations) ----------
  // Sur le téléphone, chaque espace a sa propre base IndexedDB et ses propres repères de synchronisation (Drive, envoi, réception),
  // rangés à part quand on change d'espace : rien n'est déplacé, rien n'est mélangé.
  const WS = {
    get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    put: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} },
    dbFor(cid) { const leg = WS.get('st.wsLegacy'); return !leg || leg === cid ? 'chantier' : 'chantier_' + cid; },
    keys() { try { return Object.keys(localStorage).filter(k => k.startsWith('sync.') || k === 'team.pullAt'); } catch (e) { return []; } },
    save(cid) { if (!cid) return; const o = {}; WS.keys().forEach(k => { o[k] = WS.get(k); }); WS.put('ws.' + cid, JSON.stringify(o)); WS.keys().forEach(k => WS.put(k, null)); },
    restore(cid) { let o = {}; try { o = JSON.parse(WS.get('ws.' + cid) || '{}'); } catch (e) {} for (const [k, v] of Object.entries(o)) WS.put(k, v); },
    // v1.0.52 : espace quitté (retiré par l'organisation) : sa base est effacée au prochain démarrage (aucune connexion ouverte dessus)
    forget(cid) {
      if (!cid) return; let L = []; try { L = JSON.parse(WS.get('st.dbPurge') || '[]'); } catch (e) {}
      const n = WS.dbFor(cid); if (!L.includes(n)) L.push(n); WS.put('st.dbPurge', JSON.stringify(L)); WS.put('ws.' + cid, null);
      if (WS.get('st.wsCid') === cid) { WS.keys().forEach(k => WS.put(k, null)); ['company', 'me', 'members', 'postes', 'shared', 'projectTeams', 'projectTeamsFor'].forEach(LS.del); }
    },
    // vrai = on recharge l'application pour ouvrir la base de cet espace
    bind(cid) {
      if (!WS.get('st.wsLegacy')) { WS.put('st.wsLegacy', cid); WS.put('st.wsCid', cid); }   // 1re ouverture : les données déjà présentes appartiennent à cet espace
      const cur = WS.get('st.wsCid');
      try { const P = JSON.parse(WS.get('st.dbPurge') || '[]'), n = WS.dbFor(cid); if (P.includes(n)) WS.put('st.dbPurge', P.length > 1 ? JSON.stringify(P.filter(x => x !== n)) : null); } catch (e) {}   // espace rejoint à nouveau : on garde sa base
      if (cur !== cid) { try { Overlay.closeAll('changement d\'espace'); } catch (e) {} WS.save(cur); WS.restore(cid); WS.put('st.wsCid', cid); ['company', 'me', 'members', 'postes', 'shared', 'projectTeams', 'projectTeamsFor'].forEach(LS.del); }
      const want = WS.dbFor(cid);
      if ((WS.get('st.db') || 'chantier') !== want || (typeof DB !== 'undefined' && DB.name && DB.name() !== want)) {
        WS.put('st.db', want === 'chantier' ? null : want);
        if (typeof DB !== 'undefined' && DB.name && DB.name() === want) return false;
        location.reload(); return true;
      }
      return false;
    },
  };
  // Compte permanent : identifiant stable distinct de l'espace actif et de homeCid (comptes de test).
  const primaryOf = L => (L || []).find(w => w && w.kind === 'perso' && !w.pending && w.role !== 'collaborateur');
  const personalCid = () => S.personalCid || (primaryOf(S.workspaces) || {}).cid || (isPerso() ? S.cid : '') || '';
  let personalProvision = null;
  async function ensurePersonalHome(opts = {}) {
    if (inviteOnly() || !S.user) return null; // respecter le verrou global d'inscription par invitation
    if (personalProvision) return personalProvision;
    personalProvision = (async () => {
      const uid = S.user.uid, userRef = fs.collection('users').doc(uid), p = await withTimeout(userRef.get(), 12000);
      const prof = p.exists ? p.data() : {}, L = Array.isArray(prof.workspaces) ? prof.workspaces : [];
      if (prof.blocked === true && !isSuper()) return null;
      const verified = async cid => {
        if (!cid) return null;
        const ref = fs.collection('companies').doc(cid);
        const m = await withTimeout(ref.collection('members').doc(uid).get(), 10000);
        if (!m.exists) return null;
        const c = await withTimeout(ref.get(), 10000);
        return c.exists && c.data().kind === 'perso' && c.data().ownerUid === uid && !c.data().deleted ? c.data() : null;
      };
      const candidates = [...new Set([prof.personalCid, ...L.filter(w=>w.kind==='perso'&&!w.pending&&w.role!=='collaborateur').map(w=>w.cid), prof.companyId === S.cid && isPerso() ? S.cid : null].filter(Boolean))];
      let cid = '', c = null;
      for (const k of candidates) { const found = await verified(k); if (found) { cid=k; c=found; break; } }
      if (!cid) {
        cid = 'perso_' + uid;
        const ref = fs.collection('companies').doc(cid);
        c = await verified(cid);
        if (!c) {
          const name = opts.me || prof.name || S.user.displayName || 'Mon espace';
          const plan = opts.plan === 'pro' ? 'pro' : 'basic', P = planOf(plan);
          const viaCode = opts.code && opts.code.plan === plan;
          const sub = viaCode ? {...codeSub(opts.code),packCode:opts.code.code} : plan==='basic' ? {planStatus:'gratuit'} : {planStatus:'essai',trialEndsAt:firebase.firestore.Timestamp.fromMillis(Date.now()+(P.trialDays||14)*864e5)};
          // Un document par UID. Une réouverture ne remplace jamais les données d'un espace existant.
          const payload = {name:'Espace de '+name,ownerUid:uid,kind:'perso',orgType:'independant',services:[],plan,...sub,createdAt:ts()};
          try { await withTimeout(viaCode ? writeWithPackCode(ref, payload, opts.code, true) : ref.set(payload), 12000); }
          catch(e) { if (!denied(e)) throw e; }
          const member = ref.collection('members').doc(uid), m = await withTimeout(member.get(),10000);
          if (!m.exists) {
            const all = Object.fromEntries(MODS.map(([k])=>[k,4]));
            await withTimeout(member.set({name,email:S.user.email||'',role:ROLE_PROPRIO.k,service:'perso',perms:all,admin:true,allProjects:true,projects:[],managerUid:null,zone:'',createdAt:ts()}));
          }
          c = await verified(cid); if (!c) throw new Error('Espace personnel non vérifié');
        }
      }
      const w = {cid,name:c.name||'Mon espace',kind:'perso',org:'independant',role:'proprietaire',plan:planOf(c.plan).k};
      // Fusion transactionnelle : ne pas perdre les organisations ajoutées sur un autre appareil.
      let next = [];
      await withTimeout(fs.runTransaction(async tx => {
        const d = await tx.get(userRef), latest = d.exists ? d.data() : {};
        next = [w,...(Array.isArray(latest.workspaces)?latest.workspaces:[]).filter(x=>x.cid!==cid)];
        const patch = {personalCid:cid,workspaces:next};
        if (opts.activate) patch.companyId=cid;
        if (opts.metier) patch.profil={metier:opts.metier,specialites:opts.spec||''};
        tx.set(userRef,patch,{merge:true});
      }),15000);
      S.personalCid=cid; S.workspaces=next; LS.set('profile',{...(LS.get('profile')||{}),personalCid:cid,workspaces:next,...(opts.activate?{companyId:cid}:{})});
      return cid;
    })().finally(()=>{personalProvision=null;});
    return personalProvision;
  }
  // la liste des espaces du compte (users/{uid}.workspaces) est tenue à jour à chaque ouverture
  async function saveWorkspace() {
    const T = orgType(), w = { cid: S.cid, name: S.company.name || '', kind: S.company.kind || 'org', org: T.k, role: S.me.role || '', plan: myPlan().k };
    const cur = (S.workspaces || []).find(x => x.cid === S.cid);
    if (cur && JSON.stringify(cur) === JSON.stringify(w) && (S.workspaces || [])[0]?.cid === S.cid) return;
    try {
      const ref = fs.collection('users').doc(S.user.uid);
      let next = [];
      await withTimeout(fs.runTransaction(async tx => {
        const d = await tx.get(ref), current = d.exists ? d.data() : {};
        next = [w, ...(Array.isArray(current.workspaces)?current.workspaces:[]).filter(x=>x.cid!==w.cid)];
        tx.set(ref,{workspaces:next},{merge:true});
      }),15000);
      S.workspaces=next;
      LS.set('profile',{...(LS.get('profile')||{}),workspaces:next});
    } catch(e) { console.warn('ws',e); }
  }
  // v1.0.3xx (24/11/2026, demande du propriétaire : retirer « Pro Service autonome », tout passe par Entreprise) :
  // correspondance clé du catalogue (assets/studio.json, aut_X) → clé TM_SERVICES, pour migrateServiceKind ci-dessous.
  // « aut_14 » (Contrôle) et « aut_15 » (OPC) n'ont pas d'équivalent TM_SERVICES précis → repli sur 'direction' (toujours valide).
  const SVCKEY_TO_TM = { aut_0: 'qualite', aut_1: 'hse', aut_2: 'travaux', aut_3: 'methodes', aut_4: 'bim', aut_5: 'etudes', aut_6: 'materiel', aut_7: 'achats', aut_8: 'transport', aut_9: 'rh', aut_10: 'admin', aut_11: 'metre', aut_12: 'topo', aut_13: 'labo' };
  let svcMigrating = false;
  // migration automatique : une Entreprise autonome « kind: service » (créée avant le 24/11/2026) devient une
  // Entreprise normale (kind: entreprise) — mêmes données (projets, membres), rien de perdu. Son svcKey est conservé
  // (siteteam.js continue d'afficher ses volets dédiés grâce à lui) et son équivalent TM_SERVICES est ajouté à
  // `services` pour qu'elle apparaisse normalement partout où un service d'organisation est listé.
  async function migrateServiceKind() {
    if (svcMigrating || !S.company || S.company.kind !== 'service' || !S.me || !S.me.admin) return;
    svcMigrating = true;
    try {
      const tm = SVCKEY_TO_TM[S.company.svcKey] || 'direction';
      await withTimeout(fs.collection('companies').doc(S.cid).update({ kind: 'entreprise', services: firebase.firestore.FieldValue.arrayUnion(tm) }));
      S.company = { ...S.company, kind: 'entreprise', services: [...new Set([...(S.company.services || []), tm])] }; LS.set('company', S.company);
    } catch (e) { console.warn('migration service → entreprise', e); } finally { svcMigrating = false; }
  }
  // Service autonome (Étape 3, PR A) : espace à part (kind « service »), vide, avec son propre abonnement ; mêmes règles serveur que toute organisation (rien de nouveau).
  // Le rattachement ultérieur à une organisation (avec consentement) viendra séparément. Retourne l'id créé ou null.
  async function createService(label, key) {
    if (!S.user) return null;
    const ld = loading('Création du service…');
    try {
      const uid = S.user.uid, ref = fs.collection('companies').doc(), R = tmRoleOf(orgTypeOf('entreprise').owner || 'patron');
      await withTimeout(ref.set({ name: String(label || 'Service').slice(0, 80), ownerUid: uid, plan: 'basic', planStatus: 'gratuit', kind: 'service', orgType: 'entreprise', services: ['direction'], svcKey: String(key || ''), createdAt: ts() }));
      const all = Object.fromEntries(MODS.map(([m]) => [m, 4]));
      await withTimeout(ref.collection('members').doc(uid).set({ name: (S.me || {}).name || S.user.displayName || '', email: S.user.email, role: R.k, service: R.s || 'direction', perms: all, admin: true, allProjects: true, projects: [], managerUid: null, zone: '', createdAt: ts() }));
      ld.close(); return ref.id;
    } catch (e) { ld.close(); alertBox(errMsg(e) + (e.code === 'permission-denied' ? '\n\nCréation refusée par le serveur (accès sur code uniquement ?).' : '')); return null; }
  }
  // v1.0.3xx : ثغرة signalée par le propriétaire — « Mes espaces » (＋ Nouveau service autonome, mesespaces.js)
  // appelait createService() directement, ce qui permettait à n'importe quel utilisateur de créer, gratuitement et
  // sans limite, n'importe quel service du MÊME catalogue payant (Qualité, Travaux, Planning…) que le parcours Pro
  // verrouillé par service (stepAutonomeSvc). createService reste réservé au Super Admin (aperçu interne,
  // packpick.js, inchangé — lui seul atteint cet écran) ; tout autre utilisateur passe désormais par le même choix
  // « Demander l'accès » / « J'ai un code » qu'à l'inscription, pour CE service précis.
  async function obtainAutonomeSvc(svc) {
    if (!svc || !svc.id) return null;
    if (isSuper()) return createService(svc.label, svc.id);
    const ch = await menu(svc.label, [
      { label: 'Demander l\'accès', icon: 'mail', value: 'req' },
      { label: 'J\'ai un code', icon: 'lock', value: 'code' },
    ]);
    if (ch === 'req') { await requestPack('pro', false, { id: svc.id, label: svc.label }); return null; }
    if (ch === 'code') {
      const C = await askPackCode(); if (!C) return null;
      if (C.plan !== 'pro' || C.svc !== svc.id) { alertBox('Ce code ne correspond pas à ce service.'); return null; }
      return createAutonomePro(svc, C);
    }
    return null;
  }
  // création en pack Pro d'un service autonome (payé par le service lui-même, essai 14 jours, ou activé directement
  // par un code pack réservé à CE service) — même logique que createAutonome() dans l'onboarding (team.js,
  // stepAutonomeSvc), extraite ici pour être réutilisable depuis « Mes espaces ».
  async function createAutonomePro(svc, code) {
    if (!S.user || !svc) return null;
    const ld = loading('Création du service « ' + svc.label + ' »…');
    try {
      const uid = S.user.uid, ref = fs.collection('companies').doc(), P = PLANS.pro;
      const sub = code ? codeSub(code) : { planStatus: 'essai', trialEndsAt: firebase.firestore.Timestamp.fromMillis(Date.now() + (P.trialDays || 14) * 864e5) };
      const payload = { name: svc.label, ownerUid: uid, plan: 'pro', ...sub, kind: 'service',
        orgType: 'entreprise', services: ['direction'], svcKey: String(svc.id), createdAt: ts() };
      await withTimeout(code ? writeWithPackCode(ref, payload, code, true) : ref.set(payload));
      const all = Object.fromEntries(MODS.map(([m]) => [m, 4])), R = tmRoleOf(orgTypeOf('entreprise').owner || 'patron');
      await withTimeout(ref.collection('members').doc(uid).set({ name: (S.me || {}).name || S.user.displayName || '', email: S.user.email, role: R.k, service: R.s || 'direction', perms: all, admin: true, allProjects: true, projects: [], managerUid: null, zone: '', createdAt: ts() }));
      ld.close(); toast('Service créé ✓'); return ref.id;
    } catch (e) { ld.close(); alertBox(errMsg(e) + (e.code === 'permission-denied' ? '\n\nCréation refusée par le serveur (accès sur code uniquement ?).' : '')); return null; }
  }
  // ========= Point 17 (demande du propriétaire, 21/11/2026) : « Pro Service autonome » → une seule « Entreprise »
  // contenant plusieurs services, chacun verrouillé et présenté à part, + une option « Entreprise complète ». =========
  // Clé réservée (jamais dans studio.json) pour un code/une demande qui débloque TOUS les services d'un coup.
  const ENT_ALL = 'ALL';
  // v1.0.3xx : l'Entreprise se crée TOUJOURS vide et gratuite (aucun service débloqué, aucun accès projet — la
  // règle serveur l'impose). Un seul membre (l'administrateur), sans aucun droit tant qu'aucun service n'est acheté.
  async function createEntreprise(name) {
    if (!S.user) return null;
    const ld = loading('Création de l\'Entreprise…');
    try {
      const uid = S.user.uid, ref = fs.collection('companies').doc(), R = tmRoleOf(orgTypeOf('entreprise').owner || 'patron');
      await withTimeout(ref.set({ name: String(name || 'Mon Entreprise').slice(0, 80), ownerUid: uid, plan: 'basic', planStatus: 'gratuit',
        kind: 'entreprise', orgType: 'entreprise', services: ['direction'], svcKeys: [], allSvc: false, createdAt: ts() }));
      const none = Object.fromEntries(MODS.map(([m]) => [m, 0]));
      await withTimeout(ref.collection('members').doc(uid).set({ name: (S.me || {}).name || S.user.displayName || '', email: S.user.email, role: R.k, service: R.s || 'direction',
        perms: none, admin: true, allProjects: true, projects: [], managerUid: null, zone: '', createdAt: ts() }));
      ld.close(); return ref.id;
    } catch (e) { ld.close(); alertBox(errMsg(e) + (e.code === 'permission-denied' ? '\n\nCréation refusée par le serveur (accès sur code uniquement ?).' : '')); return null; }
  }
  // services déjà débloqués de l'Entreprise ouverte (ou n'importe quelle company passée) : toujours vrai si allSvc
  const entSvcKeys = (co) => (co || S.company || {}).svcKeys || [];
  const entHasAll = (co) => !!(co || S.company || {}).allSvc;
  const entHasSvc = (id, co) => entHasAll(co) || entSvcKeys(co).includes(id);
  // dès qu'un service (ou l'Entreprise complète) est débloqué : mêmes droits complets qu'un service autonome classique
  // (PLANS.pro.modules couvre déjà tout, svcKeys ne fait que piloter le catalogue « Ajouter », pas les droits eux-mêmes)
  async function entGrantFull() {
    if (!S.cid || !S.user) return;
    const all = Object.fromEntries(MODS.map(([m]) => [m, 4]));
    try { await withTimeout(fs.collection('companies').doc(S.cid).collection('members').doc(S.user.uid).update({ perms: all })); } catch (e) { console.warn('entGrantFull', e); }
  }
  // débloque UN service précis (svc = {id,label}) sur l'Entreprise ouverte, via un code pack reçu (réservé à ce
  // service, ou code « Entreprise complète » si svc.id === ENT_ALL) — même mécanique que applyPackCode, étendue au tableau svcKeys.
  async function unlockEntService(svc, code) {
    if (!S.cid || !S.company || S.company.kind !== 'entreprise') return false;
    const all = svc.id === ENT_ALL;
    if (code.plan !== 'pro' || (all ? code.svc !== ENT_ALL : code.svc !== svc.id)) { alertBox('Ce code ne correspond pas à ce service.'); return false; }
    const ld = loading('Activation « ' + svc.label + ' »…');
    try {
      const sub = codeSub(code);
      const patch = all ? { allSvc: true } : { svcKeys: [...entSvcKeys(), svc.id] };
      await withTimeout(writeWithPackCode(fs.collection('companies').doc(S.cid), { plan: 'pro', ...sub, ...patch }, code));
      S.company = { ...S.company, plan: 'pro', ...sub, packCode: code.code, ...patch }; LS.set('company', S.company);
      await entGrantFull();
      ld.close(); await alertBox(`« ${svc.label} » activé ✓`); location.reload(); return true;
    } catch (e) { ld.close(); alertBox(errMsg(e)); return false; }
  }
  // débloque instantanément (Super Admin seulement, aperçu interne — les règles l'autorisent via licOwner()).
  async function entUnlockSuper(svc) {
    if (!S.cid) return false;
    const all = svc.id === ENT_ALL, patch = all ? { allSvc: true } : { svcKeys: [...entSvcKeys(), svc.id] };
    try {
      await withTimeout(fs.collection('companies').doc(S.cid).update({ plan: 'pro', planStatus: 'actif', ...patch }));
      S.company = { ...S.company, plan: 'pro', planStatus: 'actif', ...patch }; LS.set('company', S.company);
      await entGrantFull(); toast(`« ${svc.label} » activé ✓`); setTimeout(() => location.reload(), 500); return true;
    } catch (e) { alertBox(errMsg(e)); return false; }
  }
  // écran « Demander l'accès » / « J'ai un code », scopé à UN service (ou à l'Entreprise complète), sur l'Entreprise déjà ouverte.
  async function requestEntService(svc) {
    if (isSuper()) return entUnlockSuper(svc);
    const ch = await menu(svc.label, [
      { label: 'Demander l\'accès', icon: 'mail', value: 'req' },
      { label: 'J\'ai un code', icon: 'lock', value: 'code' },
    ]);
    if (ch === 'req') { await requestPack('pro', false, { id: svc.id, label: svc.label }); return false; }
    if (ch === 'code') { const C = await askPackCode(); if (!C) return false; return unlockEntService(svc, C); }
    return false;
  }
  // Comptes de test par pack (écran « Choisir le pack », v1.0.? ) : sous l'identité du Super Admin.
  // Basic/Pro/Business : 3 organisations réelles, permanentes et VIDES, créées une seule fois, à la demande (jamais au
  // démarrage) ; leur id est mémorisé dans users/{uid}.packAccounts, jamais recréé une 2e fois.
  // Enterprise : PAS un nouveau compte — c'est le compte d'origine réel du Super Admin (celui où il travaillait déjà,
  // avec ses vrais projets). Son id est capturé une seule fois (users/{uid}.homeCid), à la toute première utilisation de
  // l'écran « Choisir le pack », avant toute création de compte pack — à ce moment-là S.cid est forcément le compte
  // d'origine, puisqu'aucun compte pack n'a encore été créé.
  // Aucune règle serveur nouvelle : la règle companies.create autorise déjà licOwner() à créer un pack fermé (dev:true) ;
  // users/{uid}.update autorise déjà l'écriture d'un champ libre comme homeCid (seuls les champs blocked* sont restreints).
  function packAccounts() { return { ...(S.packAccounts || {}), ...(S.homeCid ? { enterprise: S.homeCid } : {}) }; }
  async function ensurePackAccount(planKey) {
    if (!isSuper() || !PLANS[planKey]) return null;
    // mémorise le compte d'origine une seule fois, avant toute création de compte pack (quel que soit le pack demandé en premier)
    if (!S.homeCid) {
      try { await withTimeout(fs.collection('users').doc(S.user.uid).set({ homeCid: S.cid }, { merge: true })); S.homeCid = S.cid; }
      catch (e) { alertBox(errMsg(e)); return null; }
    }
    if (planKey === 'enterprise') return S.homeCid;
    const cur = S.packAccounts || {};
    if (cur[planKey]) return cur[planKey];
    const ld = loading('Création du compte ' + (PLANS[planKey].l || planKey) + '…');
    try {
      const uid = S.user.uid, ref = fs.collection('companies').doc();
      await withTimeout(ref.set({ name: 'Pack test · ' + (PLANS[planKey].l || planKey), ownerUid: uid, plan: planKey, planStatus: 'gratuit', kind: 'org', orgType: 'entreprise', services: ['direction'], testAccount: true, createdAt: ts() }));
      const all = Object.fromEntries(MODS.map(([m]) => [m, 4])), R = tmRoleOf(orgTypeOf('entreprise').owner || 'patron');
      await withTimeout(ref.collection('members').doc(uid).set({ name: (S.me || {}).name || S.user.displayName || '', email: S.user.email, role: R.k, service: R.s || 'direction', perms: all, admin: true, allProjects: true, projects: [], managerUid: null, zone: '', createdAt: ts() }));
      const next = { ...cur, [planKey]: ref.id };
      await withTimeout(fs.collection('users').doc(uid).set({ packAccounts: next }, { merge: true }));
      S.packAccounts = next; ld.close(); return ref.id;
    } catch (e) { ld.close(); alertBox(errMsg(e)); return null; }
  }
  // Rattachement service autonome ↔ organisation (consentement). Écrit côté organisation (attachments) et côté service (attachIn).
  // Nécessite les règles « attachments / attachIn » publiées par le Super Admin : sinon refus serveur → message clair.
  const att = {
    isSvc: () => !!S.company && S.company.kind === 'service',
    ok: () => !!S.ready && !!S.me && S.me.admin === true,
    async request(svcCid) {
      if (!att.ok() || att.isSvc()) throw new Error('Réservé à l\'administrateur d\'une organisation');
      const id = String(svcCid || '').trim(); if (!id || id === S.cid) throw new Error('Code de service invalide');
      const d = { org: S.cid, svc: id, status: 'demande', by: S.user.uid, orgName: S.company.name || '', at: ts() };
      const b = fs.batch();
      b.set(fs.collection('companies').doc(S.cid).collection('attachments').doc(id), d);
      b.set(fs.collection('companies').doc(id).collection('attachIn').doc(S.cid), d);
      await withTimeout(b.commit());
    },
    async listOrg() { const q = await withTimeout(fs.collection('companies').doc(S.cid).collection('attachments').get()); return q.docs.map(x => ({ id: x.id, ...x.data() })); },
    async listIn() { const q = await withTimeout(fs.collection('companies').doc(S.cid).collection('attachIn').get()); return q.docs.map(x => ({ id: x.id, ...x.data() })); },
    // côté service : accepter / refuser une demande reçue (ok) ; côté service ou organisation : révoquer (revoke)
    async answer(orgCid, yes) {
      const st = yes ? 'actif' : 'refuse', b = fs.batch(), u = { status: st, at: ts() };
      b.update(fs.collection('companies').doc(S.cid).collection('attachIn').doc(orgCid), u);
      b.update(fs.collection('companies').doc(orgCid).collection('attachments').doc(S.cid), u);
      await withTimeout(b.commit());
    },
    async revoke(orgCid, svcCid) {
      const b = fs.batch(), u = { status: 'revoque', at: ts() };
      b.update(fs.collection('companies').doc(orgCid).collection('attachments').doc(svcCid), u);
      b.update(fs.collection('companies').doc(svcCid).collection('attachIn').doc(orgCid), u);
      await withTimeout(b.commit());
    },
    async remove(orgCid, svcCid) {
      const b = fs.batch();
      b.delete(fs.collection('companies').doc(orgCid).collection('attachments').doc(svcCid));
      b.delete(fs.collection('companies').doc(svcCid).collection('attachIn').doc(orgCid));
      await withTimeout(b.commit());
    },
    label: (st) => ({ demande: 'En attente', actif: 'Rattaché', refuse: 'Refusé', revoque: 'Révoqué' }[st] || st),
  };
  // Ne pas laisser un écran de chargement bloquer l'accès au chantier si la synchro est lente.
  // Un délai dépassé n'annule pas la synchro : on reste donc dans l'espace courant.
  let switchingSpace = false;
  async function switchTo(cid) {
    if (cid === S.cid || switchingSpace) return;
    switchingSpace = true;
    let ld, pause, spaceWrite, writePending = false, reloading = false, failure = null;
    try {
      ld = loading('Changement d\'espace…');
      if (typeof Sync !== 'undefined') {
        pause = Sync.pauseForSpaceChange();
        await withTimeout(pause.done, 12000, 'Synchronisation trop longue. Vous restez dans votre espace actuel. Réessayez après la synchronisation.');
      }
      spaceWrite = fs.collection('users').doc(S.user.uid).set({ companyId: cid }, { merge: true });
      writePending = true;
      spaceWrite = Promise.resolve(spaceWrite).finally(() => { writePending = false; });
      await withTimeout(spaceWrite, 15000, 'Le serveur ne confirme pas le changement d\'espace. Vérifiez votre connexion et réessayez.');
      try { sessionStorage.removeItem('st.preview'); } catch (e) {}
      location.reload();
      reloading = true;   // garder les deux verrous jusqu'au déchargement de la page
    } catch (e) {
      failure = errMsg(e);
    } finally {
      if (ld) ld.close();
      if (!reloading) {
        const release = () => { if (pause) pause.release(); switchingSpace = false; };
        // Un timeout n'annule pas l'écriture : ne pas empiler une seconde bascule
        // tant que le serveur n'a pas réglé la première. Aucune reprise tardive du reload.
        if (writePending) spaceWrite.then(release, release); else release();
      }
    }
    if (failure) return alertBox(failure);
  }
  async function openCreateSpace() {
    if (!S.ready) return;
    const ok = await onboardScreen({ add: true });
    if (ok) { try { if (typeof Sync !== 'undefined' && Sync.enabled && Sync.enabled()) await Sync.run({ quiet: true }); } catch (e) {} location.reload(); }
  }
  function openSwitcher(old) {
    if (!S.ready) return;
    // « Mes espaces » (v1.0.274) : l'ancien sélecteur reste accessible (old = true) et rétabli par le réglage — retour arrière sans perte
    if (!old && typeof MesEspaces !== 'undefined' && MesEspaces.enabled()) return MesEspaces.open();
    const L = (S.workspaces || []).length ? S.workspaces : [{ cid: S.cid, name: S.company.name, kind: S.company.kind, org: orgType().k, role: S.me.role, plan: myPlan().k }];
    const row = (w) => { const T = orgTypeOf(w.org || (w.kind === 'perso' ? 'independant' : 'entreprise')), on = w.cid === S.cid;
      if (w.pending) return `<button class="st-ws pend" data-pend="${esc(w.cid)}"><span class="e">⏳</span><span class="grow"><b>${esc(w.name || '?')}</b><small>Demande en attente d'approbation · toucher pour vérifier</small></span></button>`;
      if (w.role === 'collaborateur') return `<button class="st-ws ${on ? 'on' : ''}" data-ws="${esc(w.cid)}"><span class="e">🤝</span><span class="grow"><b>${esc(w.name || '?')}${on ? ' ✓' : ''}</b><small>Projet partagé · Collaborateur</small></span></button>`;
      return `<button class="st-ws ${on ? 'on' : ''}" data-ws="${esc(w.cid)}"><span class="e">${T.e}</span><span class="grow"><b>${esc(w.name || '?')}${on ? ' ✓' : ''}</b><small>${w.kind === 'perso' ? 'Espace personnel' : esc(T.l)} · ${esc(tmRoleOf(w.role).l)} · ${esc(planOf(w.plan).l)}</small></span></button>`; };
    const sh = sheet(`<div class="st-wsl">${L.map(row).join('')}</div>
      <div class="st-wsa"><button class="linkbtn" data-a="join">＋ Rejoindre avec un code</button><button class="linkbtn" data-a="new">＋ Créer un espace personnel ou une organisation</button></div>
      <p class="muted" style="padding:0 16px 14px;font-size:12.5px">Chaque espace garde ses données à part sur ce téléphone. Pas besoin de se reconnecter.</p>`, { title: 'Changer d\'espace' });
    $$('[data-ws]', sh.el).forEach(b => b.onclick = () => { sh.close(); switchTo(b.dataset.ws); });
    $$('[data-pend]', sh.el).forEach(b => b.onclick = async () => { const cid = b.dataset.pend;
      try { const r = await withTimeout(fs.collection('companies').doc(cid).collection('requests').doc(S.user.uid).get()); const st = r.exists ? r.data().status : 'attente';
        if (st === 'acceptee') { sh.close(); return switchTo(cid); }
        if (st === 'refusee') { sh.close(); const L2 = (S.workspaces || []).filter(x => x.cid !== cid); await fs.collection('users').doc(S.user.uid).set({ workspaces: L2 }, { merge: true }); S.workspaces = L2; return alertBox('Votre demande a été refusée par l\'organisation.'); }
        toast('Toujours en attente d\'approbation'); } catch (e) { alertBox(errMsg(e)); } });
    ($('[data-a=join]', sh.el)||{}).onclick = async () => { sh.close(); const cid = await joinWithCode(); if (cid) switchTo(cid); };
    ($('[data-a=new]', sh.el)||{}).onclick = () => { sh.close(); return openCreateSpace(); };
  }

  // v1.1 : suppression DÉFINITIVE d'un espace (personnel ou organisation) par son propriétaire, avec double confirmation.
  // Le serveur perd l'espace et ses membres ; les autres membres sont sortis à leur prochaine ouverture (même logique que « retiré »).
  // Les sauvegardes Drive ne sont pas touchées.
  function isOwner() { return !!(S.company && S.user && S.company.ownerUid === S.user.uid); }
  // v1.0.3xx : cid optionnel — supprimer un AUTRE espace que celui actif (depuis « Changer d'espace », demande du
  // propriétaire : des espaces de test « Pro Service autonome » en double, sans avoir à basculer dedans d'abord —
  // ce qui forçait un rechargement complet juste pour en supprimer un). Sans cid : comportement inchangé (espace actif).
  async function deleteEspace(cid, nameArg) {
    cid = cid || S.cid; const isCur = cid === S.cid;
    const w = isCur ? null : (S.workspaces || []).find(x => x.cid === cid);
    const name = nameArg || (isCur ? ((S.company && S.company.name) || 'cet espace') : ((w && w.name) || 'cet espace'));
    if (!cid || !S.user) return;
    if (cid===personalCid() || (isCur ? isPerso() : w && w.kind==='perso')) return alertBox('Votre espace personnel principal est permanent. Vous pouvez gérer votre abonnement ou supprimer explicitement votre compte depuis Profil.');
    if (isCur) { if (!isOwner()) return alertBox('Seul le propriétaire de cet espace peut le supprimer.'); }
    else if (!w || w.role !== 'patron') return alertBox('Seul le propriétaire de cet espace peut le supprimer.');
    if (!await confirmBox(`Supprimer DÉFINITIVEMENT « ${name} » ?\n\nLes membres perdent l'accès, et les données de cet espace sont effacées de ce téléphone. Cette action est irréversible.\n\n(Les sauvegardes Drive restent dans votre Drive.)`, 'Continuer')) return;
    if (!await confirmBox(`Dernière confirmation : supprimer « ${name} » pour toujours ?`, 'Supprimer définitivement')) return;
    const ld = loading('Suppression de l\'espace…');
    try {
      const ref = fs.collection('companies').doc(cid);
      const mem = await withTimeout(ref.collection('members').get(), 30000);
      for (let i = 0; i < mem.docs.length; i += 400) {
        const b = fs.batch(); mem.docs.slice(i, i + 400).forEach(d => b.delete(d.ref)); await withTimeout(b.commit(), 30000);
      }
      await withTimeout(ref.delete(), 30000);
    } catch (e) { ld.close(); console.warn('suppression espace', e); return alertBox('Suppression impossible : ' + errMsg(e)); }
    ld.close();
    const rest = (S.workspaces || []).filter(x => x.cid !== cid).sort((a,b)=>Number(b.cid===personalCid())-Number(a.cid===personalCid()));
    const nextActive = rest.find(x=>!x.pending);
    try { await withTimeout(fs.collection('users').doc(S.user.uid).set({ companyId: isCur ? (nextActive ? nextActive.cid : null) : S.cid, workspaces: rest }, { merge: true })); } catch (e) { console.warn('liste espaces', e); }
    LS.set('profile', { ...(LS.get('profile') || {}), companyId: isCur ? (nextActive ? nextActive.cid : null) : S.cid, workspaces: rest });
    S.workspaces = rest;
    WS.forget(cid);
    await alertBox(`« ${name} » a été supprimé.`);
    if (!isCur) return;   // espace actif inchangé : pas besoin de recharger l'application
    if (!nextActive) WS.put('st.db', 'chantier_vide');
    location.reload();
  }
  // v1.0.52 : retiré d'une organisation → on quitte cet espace ET on efface ses données de ce téléphone (projets, plans, photos de l'organisation)
  let leaving = false;
  async function leftOrg(c) {
    if (leaving) return new Promise(() => {}); leaving = true;   // déjà en cours (retrait vu par deux chemins) : on laisse le premier finir
    const cid = S.cid, rest = (S.workspaces || []).filter(w => w.cid !== cid).sort((a,b)=>Number(b.cid===personalCid())-Number(a.cid===personalCid()));
    const nextActive = rest.find(w=>!w.pending);
    try { await withTimeout(fs.collection('users').doc(S.user.uid).set({ companyId: nextActive ? nextActive.cid : null, workspaces: rest }, { merge: true })); } catch (e) { console.warn('sortie', e); }
    const nc = nextActive ? nextActive.cid : null; LS.set('profile', { ...(LS.get('profile') || {}), companyId: nc, workspaces: rest });
    WS.forget(cid);
    S.workspaces = rest;
    await alertBox('Vous ne faites plus partie de « ' + ((c && c.exists && c.data().name) || (S.company && S.company.name) || 'cette organisation') + ' ».\nSes projets ont été retirés de ce téléphone.' + (nextActive ? '\nOuverture de « ' + nextActive.name + ' ».' : ''));
    if (!nc) { WS.put('st.db', 'chantier_vide'); location.reload(); return new Promise(() => {}); }   // plus aucun espace : base vide tout de suite, l'ancienne est effacée au redémarrage
    leaving = false;
  }
  // retiré = le document membre n'existe plus, ou les règles refusent sa lecture (on n'est plus membre) — vérifié une 2e fois auprès du serveur
  async function stillMember(cid) {
    for (let i = 0; i < 2; i++) {
      try { const m = await withTimeout(fs.collection('companies').doc(cid).collection('members').doc(S.user.uid).get({ source: 'server' }), 15000); return m.exists; }
      catch (e) { if (!e || e.code !== 'permission-denied') return true; if (!i) await new Promise(r => setTimeout(r, 1500)); }
    }
    return false;
  }
  const denied = (e) => !!e && e.code === 'permission-denied';
  async function refreshMe() { try { const m = await withTimeout(fs.collection('companies').doc(S.cid).collection('members').doc(S.user.uid).get({ source: 'server' }), 15000); if (!m.exists) return false;
    S.me = { uid: S.user.uid, ...m.data() }; LS.set('me', S.me); if (!S.company) S.company = LS.get('company') || { id: S.cid, name: '' }; return true; } catch (e) { return false; } }
  // pendant que l'application est ouverte : retrait, blocage ou suspension appliqués tout de suite (pas au prochain démarrage)
  let watched = null, watchOff = [];
  function watchAccess() {
    if (watched === S.cid || isSuper() || !fs.collection('users').doc(S.user.uid).onSnapshot) return;
    // changement d'espace : les 3 écouteurs de l'espace précédent sont arrêtés (sinon ils s'accumulent et consomment des lectures)
    for (const off of watchOff.splice(0)) { try { off(); } catch (e) {} }
    watched = S.cid;
    const cid = S.cid, uid = S.user.uid; window.__stWatch = cid;
    watchOff.push(fs.collection('companies').doc(cid).collection('members').doc(uid).onSnapshot(async (m) => {
      if (m.exists && !m.metadata.fromCache && S.cid === cid) { const was = tsMs(S.me && S.me.until); S.me = { uid, ...m.data() }; LS.set('me', S.me); if (tsMs(S.me.until) !== was) gate(); Quality360Route.revalidate(); return; }
      if (m.exists || m.metadata.fromCache || S.cid !== cid || leaving) return;
      let c = null; try { c = await fs.collection('companies').doc(cid).get(); } catch (e) {}
      await leftOrg(c); location.reload();
    }, async (e) => { console.warn('accès (membre)', e && e.code);
      if (denied(e) && S.cid === cid && !leaving && !(await stillMember(cid))) { await leftOrg(null); location.reload(); } }));
    // v1.0.130 : version minimale imposée par l'équipe SiteTeam (Centre de contrôle › utilisateur › Version minimale)
    const verLt = (a, b) => { const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const p = x[i] || 0, q = y[i] || 0; if (p !== q) return p < q; } return false; };
    watchOff.push(fs.collection('users').doc(uid).onSnapshot((d) => { if (d.metadata.fromCache || !d.exists) return; const v = d.data(); LS.set('profile', v);
      S.packAccounts = v.packAccounts || {}; S.homeCid = v.homeCid || '';
      if (v.blocked !== true && v.minVersion && typeof APP_VERSION === 'string' && !APP_VERSION.startsWith('__') && verLt(APP_VERSION, v.minVersion)) return gateScreen('⬆ Mise à jour requise', `Votre version (${APP_VERSION}) n'est plus autorisée. Installez la version ${v.minVersion} ou plus récente depuis les Releases GitHub.\nPour toute question : ${SUPPORT_EMAIL}`, false);
      if (v.blocked === true) gateScreen('⛔ Compte bloqué', `Ce compte a été bloqué par SiteTeam.${v.blockedWhy ? '\nMotif : ' + v.blockedWhy : ''}\nPour toute question : ${SUPPORT_EMAIL}`, false); }, (e) => console.warn('accès (profil)', e && e.code)));
    watchOff.push(fs.collection('companies').doc(cid).onSnapshot((c) => { if (c.metadata.fromCache || !c.exists || S.cid !== cid) return; const was = S.company && S.company.planStatus;
      S.company = { ...(S.company || {}), id: c.id, ...c.data(), qualityV3: c.data().qualityV3 === true }; LS.set('company', S.company); if (S.company.planStatus !== was || S.company.allowed === false) gate(); Quality360Route.revalidate(); }, (e) => console.warn('accès (organisation)', e && e.code)));
  }
  async function loadProfile(uid) {
    const cached = LS.get('profile');
    const ownCache = cached?.companyId && LS.get('me')?.uid === uid ? cached : null;
    const request = fs.collection('users').doc(uid).get();
    try {
      const doc = await withTimeout(request, ownCache ? 900 : 15000);
      const profile = doc.exists ? doc.data() : {};
      LS.set('profile', profile);
      return profile;
    } catch (e) {
      if (!ownCache || denied(e)) return null;
      request.then(doc => {
        if (!doc.exists || auth.currentUser?.uid !== uid) return;
        LS.set('profile', doc.data());
        if (doc.data().blocked === true && !isSuper()) location.reload();
      }).catch(() => {});
      return ownCache;
    }
  }

  async function loadMembership() {
    // Le mode hors ligne reprend uniquement le profil du compte authentifié.
    const prof = await loadProfile(S.user.uid);
    if (!prof) return gateScreen('📶 Connexion nécessaire', 'Ouvrez une connexion pour confirmer l’accès à votre espace.', { retry: true });
    if (prof.blocked === true && !isSuper()) return gateScreen('⛔ Compte bloqué', `Ce compte a été bloqué par SiteTeam.${prof.blockedWhy ? '\nMotif : ' + prof.blockedWhy : ''}\nPour toute question : ${SUPPORT_EMAIL}`, false);
    presence(prof);
    // v1.0.57 : nouveau compte — on ne propose de créer un espace qu'après avoir lu les réglages du Super Admin (« accès sur code uniquement ») :
    // réseau lent ou réglages illisibles → on ne laisse pas passer (avant : l'écran proposait « Espace personnel » et la personne entrait sans code)
    if (!prof.companyId) { await loadPlanCfg(); if (!LS.get('appCfgAt') && !isSuper()) { await gateScreen('📶 Connexion nécessaire', 'Impossible de lire les réglages de SiteTeam. Vérifiez internet puis touchez « Réessayer ».', { retry: true }); }
      await onboardScreen(); return loadMembership(); }
    S.workspaces = Array.isArray(prof.workspaces) ? prof.workspaces : [];
    S.personalCid = prof.personalCid || '';
    S.profil = prof.profil || {};
    S.packAccounts = prof.packAccounts || {}; S.homeCid = prof.homeCid || '';
    // espace de travail : chaque organisation a sa base locale ; si l'espace a changé (ici ou sur un autre téléphone), on bascule puis on recharge
    if (WS.bind(prof.companyId)) return new Promise(() => {});
    S.cid = prof.companyId; LS.set('cid', S.cid);
    const cC = LS.get('company'), mC = LS.get('me'), quickC = !!(cC && cC.id === S.cid && mC && mC.uid === S.user.uid);
    if (quickC && (!S.me || S.me.uid !== S.user.uid)) { S.company = cC; S.me = mC; }
    const cmReq = Promise.all([fs.collection('companies').doc(S.cid).get(), fs.collection('companies').doc(S.cid).collection('members').doc(S.user.uid).get()]);
    // v1.0.52 : même ouvert depuis le cache (réseau lent), un membre retiré est sorti dès que la réponse arrive
    if (quickC) cmReq.then(async ([c, m]) => { if (S.cid !== c.id) return; if (!m.exists) { await leftOrg(c); return location.reload(); }
      if (c.exists) { S.company = { id: c.id, ...c.data() }; S.me = { uid: S.user.uid, ...m.data() }; LS.set('company', S.company); LS.set('me', S.me); } })
      .catch(async (e) => { const cid = S.cid; if (!denied(e)) return; if (!(await stillMember(cid))) { if (S.cid === cid) { await leftOrg(null); location.reload(); } return; } if (await refreshMe()) gate(); });
    try {
      const [c, m] = await withTimeout(cmReq, quickC ? 900 : 15000);
      if (!m.exists) { await leftOrg(c); return loadMembership(); }
      S.company = { id: c.id, ...c.data() }; S.me = { uid: S.user.uid, ...m.data() };
      LS.set('company', S.company); LS.set('me', S.me);
    } catch (e) {
      if (denied(e) && !(await stillMember(S.cid))) { await leftOrg(null); return loadMembership(); }   // v1.0.52 : plus membre → les règles refusent la lecture
      if (denied(e)) await refreshMe();   // v1.0.53 : membre dont l'accès a expiré : sa fiche dit pourquoi (écran « Accès terminé »)
      if (!S.me || S.me.uid !== S.user.uid) { await alertBox('Connexion impossible : ' + errMsg(e)); return loadMembership(); } }
    S.ready = true;
    migrateServiceKind();   // v1.0.3xx : « Pro Service autonome » retiré — conversion automatique, silencieuse, sans perte de données
    watchAccess();
    // v1.0.35 : configuration en arrière-plan si déjà connue — v1.0.57 : puis contrôle d'accès refait (« accès sur code uniquement » activé entre-temps)
    if (LS.get('plansCfg')) loadPlanCfg().then(() => { try { gate(); } catch (e) {} }).catch(() => {}); else await loadPlanCfg();
    // v1.0.45 : postes, projets partagés, équipes projet et membres — depuis le cache tout de suite, puis réseau en arrière-plan
    const rest = async () => { await loadPostes(); await loadShared(); try { await projectIds(); } catch (e) { console.warn('équipes projet', e); } await refreshMembers(); await saveWorkspace(); if (!S.personalCid && !inviteOnly()) { try { await ensurePersonalHome(); } catch(e) { console.warn('espace personnel permanent',e); } } };
    const fast = quickC && Array.isArray(LS.get('members')) && LS.get('projectTeams') && (LS.get('projectTeamsFor') || Access.key(ENVKEY, S.user.uid, S.cid)) === Access.key(ENVKEY, S.user.uid, S.cid);   // cache jamais partagé entre comptes / organisations
    if (fast) {
      S.members = LS.get('members'); S.projectTeams = LS.get('projectTeams'); S.shared = LS.get('shared') || [];
      const snap = () => JSON.stringify([S.projectTeams, (S.members || []).map(m => m.uid + m.role), S.company && [S.company.plan, S.company.planStatus], (S.shared || []).map(x => x.pid + x.status)]), before = snap();
      rest().then(() => { if (snap() !== before) { try { gate(); if (typeof App !== 'undefined' && !App.project && document.querySelector('.home2') && !document.querySelector('.sheet-bg, .fullpage')) renderHome(); } catch (e) {} } })
        .catch(e => console.warn('actualisation', e));
    } else {
      // v1.0.3xx : premier démarrage sur cet appareil (pas de cache local) — projectIds() et la partie « projets
      // partagés » de loadShared() n'avaient aucun délai de sécurité ; sur un réseau lent/instable, une requête
      // Firestore qui ne se termine jamais (ni succès ni erreur) bloquait tout le démarrage indéfiniment, écran
      // « Ouverture… X % » qui ne bouge plus puis fermeture de l'application (diagnostic : tous les fichiers
      // chargés, aucune erreur JS — le blocage était ici, après le chargement des scripts). Filet de sécurité
      // supplémentaire : l'application démarre quand même après 20 s, avec ce qui a déjà pu être chargé ; une
      // nouvelle tentative se fera à la prochaine ouverture ou au prochain rafraîchissement.
      try { await withTimeout(rest(), 20000, 'chargement initial (projets/équipes) trop long'); }
      catch (e) { console.warn('chargement initial', e); }
    }
    try { if (!localStorage.getItem('userName') && S.me.name) localStorage.setItem('userName', S.me.name.split(' ')[0]); localStorage.setItem('askedName', '1'); } catch (e) {}
    // espaces personnels créés avant v1.0.16 : le métier était rangé comme « poste » ; on le recopie dans le profil (rien n'est effacé)
    if (isPerso() && !S.profil.metier && metierOf(S.me.role)) { S.profil = { ...S.profil, metier: S.me.role }; fs.collection('users').doc(S.user.uid).set({ profil: S.profil }, { merge: true }).catch(e => console.warn('profil', e)); }
    migratePerms();
    migrateCompanyPlan();
  }
  async function refreshMembers(strictQuota = false) {
    try { const q = await fs.collection('companies').doc(S.cid).collection('members').get(); S.members = q.docs.map(d => ({ uid: d.id, ...d.data() })); LS.set('members', S.members);
      const me = S.members.find(x => x.uid === S.user.uid); if (me) { const changed = JSON.stringify(me.perms) !== JSON.stringify(S.me.perms) || me.role !== S.me.role || me.allProjects !== S.me.allProjects || JSON.stringify(me.projects) !== JSON.stringify(S.me.projects); S.me = me; LS.set('me', me); if (changed && !document.querySelector('.fullpage, .sheet-bg')) { try { App.project ? renderSection() : renderHome(); } catch (e) {} } } }
    catch (e) { if (strictQuota && isFirestoreQuota(e)) throw e; console.warn('members', e); }
    return S.members;
  }
  // nouveaux modules (topo, centrale, matériel, pointage, HSE) : l'administrateur complète les droits de chacun selon son poste
  async function migratePerms() {
    if (!isAdmin()) return;
    for (const m of S.members) {
      const P = m.perms || {}, miss = MODS.filter(([k]) => !(k in P)).map(([k]) => k); if (!miss.length) continue;
      const R = tmRoleOf(m.role), np = { ...P }; miss.forEach(k => { np[k] = m.admin ? 4 : (R.perms[k] || 0); });
      try { await fs.collection('companies').doc(S.cid).collection('members').doc(m.uid).update({ perms: np }); m.perms = np; if (m.uid === S.user.uid) { S.me.perms = np; LS.set('me', S.me); } } catch (e) { console.warn('migrate', e); }
    }
    LS.set('members', S.members);
  }
  // entreprises créées avant l'ajout des formules : leur donner une formule par défaut (une seule fois, par l'administrateur)
  // anciennes entreprises sans formule, ou « entreprise » / « personnel » : lues comme Enterprise / Pro (planOf), sans écriture
  // (depuis v1.0.14 seul le Super Admin change la formule)
  function migrateCompanyPlan() {}
  // ---------- écran de connexion ----------
  function loginScreen() {
    return new Promise((resolve) => {
      const el = document.createElement('div'); el.className = 'fullpage tm-login tm-auth';
      let mode = 'in';
      const draw = () => {
        el.innerHTML = `<div class="tm-auth-shell">
          <section class="tm-auth-story" aria-label="Présentation de SiteTeam">
            <div class="tm-auth-brand"><div class="tm-logo st-lg">${stLogo()}</div><div><b>SiteTeam</b><span>Gestion de chantier collaborative</span></div></div>
            <div class="tm-auth-copy"><span class="tm-auth-kicker">LE CHANTIER, EN ÉQUIPE</span>
              <h1>Pilotez vos chantiers avec toute l'équipe.</h1>
              <p>Plans, réserves, PV, rapports et suivi terrain réunis dans un espace commun, adapté au poste de chacun.</p>
              <div class="tm-auth-points">
                <span><i>✓</i><b>Travail hors connexion</b><small>Les données synchronisées restent accessibles sur le terrain.</small></span>
                <span><i>✓</i><b>Droits par poste</b><small>Chaque membre voit les projets et les outils qui le concernent.</small></span>
                <span><i>✓</i><b>Fichiers sur Google Drive</b><small>Les documents de l'entreprise restent organisés et partagés.</small></span>
              </div>
            </div>
            <div class="tm-auth-trust"><span>🔒 Connexion sécurisée</span><span>☁️ Synchronisation maîtrisée</span></div>
          </section>
          <main class="tm-auth-panel"><div class="tm-auth-card">
            <div class="tm-auth-mobile-brand"><div class="tm-logo st-lg">${stLogo()}</div><div><b>SiteTeam</b><span>Toute l'équipe du chantier</span></div></div>
            <div class="tm-auth-heading"><small>${mode === 'up' ? 'NOUVEAU COMPTE' : 'BON RETOUR'}</small><h2>${mode === 'up' ? 'Créer votre accès' : 'Accéder à votre espace'}</h2><p>${mode === 'up' ? 'Créez votre compte, puis rejoignez votre organisation avec le code reçu.' : 'Retrouvez vos projets, votre équipe et votre travail en cours.'}</p></div>
            <div class="seg tm-seg" role="tablist" aria-label="Mode de connexion"><button data-m="in" role="tab" aria-selected="${mode === 'in'}" class="${mode === 'in' ? 'on' : ''}">Se connecter</button><button data-m="up" role="tab" aria-selected="${mode === 'up'}" class="${mode === 'up' ? 'on' : ''}">Créer un compte</button></div>
            <div class="form tm-auth-form">
              ${mode === 'up' ? `<label>Nom et prénom<input name="name" autocomplete="name" placeholder="Ex : Abdessamad El Amrani"></label>` : ''}
              <label>Adresse e-mail<input name="email" type="email" autocomplete="${mode === 'up' ? 'email' : 'off'}" autocapitalize="none" inputmode="email" placeholder="vous@entreprise.com"></label>
              <label>Mot de passe<div class="tm-pw"><input name="pw" type="password" autocomplete="${mode === 'up' ? 'new-password' : 'off'}" data-lpw="1" placeholder="6 caractères minimum"><button type="button" data-a="showpw" aria-label="Afficher le mot de passe">Afficher</button></div></label>
              <button class="btn tm-auth-submit" data-a="go">${mode === 'up' ? 'Créer mon compte' : 'Se connecter'} <span>→</span></button>
              ${mode === 'in' ? '<button class="linkbtn" data-a="reset">Mot de passe oublié ?</button>' : '<small class="tm-auth-note">En créant un compte, vous pourrez utiliser un code d’invitation pour rejoindre votre équipe.</small>'}
            </div>
            <div class="tm-auth-foot"><span>SiteTeam fonctionne sur téléphone, tablette et ordinateur.</span><span>Version ${APP_VERSION.startsWith('__') ? 'développement' : esc(APP_VERSION)}</span></div>
          </div></main>
        </div>`;
        $$('[data-m]', el).forEach(b => b.onclick = () => { mode = b.dataset.m; draw(); });
        ($('[data-a=go]', el)||{}).onclick = go;
        const pw = $('[name=pw]', el), show = $('[data-a=showpw]', el);
        show.onclick = () => { const visible = pw.type === 'text'; pw.type = visible ? 'password' : 'text'; show.textContent = visible ? 'Afficher' : 'Masquer'; show.setAttribute('aria-label', visible ? 'Afficher le mot de passe' : 'Masquer le mot de passe'); };
        $$('input', el).forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') go(); }));
        const r = $('[data-a=reset]', el); if (r) r.onclick = async () => { const em = $('[name=email]', el).value.trim(); if (!em) return toast('Tapez d\'abord votre e-mail');
          try { await auth.sendPasswordResetEmail(em); alertBox('Un e-mail de réinitialisation a été envoyé à ' + em); } catch (e) { alertBox(errMsg(e)); } };
      };
      async function go() {
        const em = $('[name=email]', el).value.trim(), pw = $('[name=pw]', el).value, nm = mode === 'up' ? $('[name=name]', el).value.trim() : '';
        if (mode === 'up' && !nm) return toast('Tapez votre nom');
        if (!em || !em.includes('@')) return toast('Tapez une adresse e-mail valide');
        if (!pw || pw.length < 6) return toast('Le mot de passe doit contenir au moins 6 caractères');
        const ld = loading(mode === 'up' ? 'Création du compte…' : 'Connexion…');
        try {
          if (mode === 'up') { const c = await auth.createUserWithEmailAndPassword(em, pw); await c.user.updateProfile({ displayName: nm }); await fs.collection('users').doc(c.user.uid).set({ name: nm, email: em, createdAt: ts() }, { merge: true }); }
          else await auth.signInWithEmailAndPassword(em, pw);
          ld.close(); el.remove(); resolve();
        } catch (e) { ld.close(); alertBox(errMsg(e)); }
      }
      draw(); document.body.appendChild(el);
    });
  }

  // ---------- rejoindre une organisation avec un code d'accès (parcours court : ni pack, ni création) ----------
  // l'écran de confirmation montre exactement où la personne entre ; retourne l'id de l'organisation, ou null
  function confirmJoin(I) {
    return new Promise((resolve) => {
      const T = orgTypeOf(I.orgType || 'entreprise'), P = I.perms || {}, lv = MODS.filter(([m]) => (P[m] || 0) > 0);
      const days = I.expiresAt && I.expiresAt.toMillis ? Math.max(0, Math.ceil((I.expiresAt.toMillis() - Date.now()) / 864e5)) : null;
      const sh = sheet(`<div class="st-join">
          <div class="st-join-h"><span class="e">${T.e}</span><div><b>${esc(I.companyName || 'Organisation')}</b><small>vous invite à rejoindre son espace</small></div></div>
          <div class="st-join-r"><span>Service</span><b>${esc(serviceOf(I.service).l)}</b></div>
          <div class="st-join-r"><span>Poste</span><b>${esc(tmRoleOf(I.role).l)}</b></div>
          <div class="st-join-r"><span>Projets</span><b>${I.allProjects ? 'Tous les projets' : (I.projects || []).length + ' projet(s)'}</b></div>
          <div class="st-join-r"><span>Outils</span><b>${lv.length} outil(s)${I.admin ? ' · administrateur' : ''}</b></div>
          <div class="st-join-l">${lv.map(([m, l]) => `<i>${esc(l.split(' (')[0])} · ${LEVELS[P[m]]}</i>`).join('')}</div>
          ${days != null ? `<small class="muted">Code valable encore ${days} jour(s), une seule fois.</small>` : ''}
          ${I.needsApproval ? '<small class="muted">⏳ Un administrateur de l\'organisation doit accepter votre demande avant l\'accès.</small>' : ''}
          <div class="btnrow" style="padding:0"><button class="btn ghost" data-a="no">Annuler</button><button class="btn" data-a="join-ok">Rejoindre</button></div></div>`, { title: 'Confirmer le code' });
      sh.onClose = () => resolve(false);
      ($('[data-a=no]', sh.el)||{}).onclick = () => sh.close();
      ($('[data-a=join-ok]', sh.el)||{}).onclick = () => { sh.onClose = null; sh.close(); resolve(true); };
    });
  }
  async function joinWithCode() {
    const r = await formSheet('Rejoindre avec un code', [{ name: 'code', label: 'Code d\'accès', placeholder: 'Ex : K7M2QX9P' }], { okLabel: 'Continuer' });
    if (!r || !r.code) return null;
    const code = r.code.toUpperCase().replace(/[^A-Z0-9]/g, ''); let ld = loading('Vérification du code…');
    try {
      const iv = await withTimeout(fs.collection('invites').doc(code).get());
      if (!iv.exists) throw new Error('Code introuvable');
      const I = iv.data(); if (I.used) throw new Error('Ce code a déjà été utilisé — demandez un nouveau code');
      if (I.expiresAt && I.expiresAt.toMillis && I.expiresAt.toMillis() < Date.now()) throw new Error('Ce code a expiré — demandez un nouveau code');
      if (I.status && I.status !== 'valide') throw new Error('Ce code a été révoqué — demandez un nouveau code');
      ld.close();
      if (I.kind === 'partner') { await joinPartner(code, I); return null; }
      if (!(await confirmJoin(I))) return null;
      const uid = auth.currentUser.uid;
      if (I.needsApproval) {
        // code « avec approbation » : on dépose une demande ; l'accès n'existe qu'après l'accord d'un administrateur
        ld = loading('Envoi de la demande…');
        await withTimeout(fs.collection('companies').doc(I.cid).collection('requests').doc(uid).set({ code, status: 'attente', name: auth.currentUser.displayName || I.name || '', email: auth.currentUser.email, role: I.role, at: ts() }));
        await withTimeout(fs.collection('invites').doc(code).update({ used: true, usedBy: uid, usedAt: ts() }));
        const W2 = [...(S.workspaces || []).filter(x => x.cid !== I.cid), { cid: I.cid, name: I.companyName || '', kind: 'org', org: I.orgType || 'entreprise', role: I.role, pending: true }];
        await withTimeout(fs.collection('users').doc(uid).set({ workspaces: W2 }, { merge: true })); S.workspaces = W2;
        ld.close(); await alertBox(`Demande envoyée à « ${I.companyName || 'l\'organisation'} ».\nVous aurez accès dès qu'un administrateur l'aura acceptée (Changer d'espace › toucher la demande).`); return null;
      }
      ld = loading('Connexion à l\'organisation…');
      // v1.0.394 : adhésion et code « utilisé » dans le même lot atomique — les règles exigent que le code passe à « utilisé par moi »
      // dans la même écriture : deux personnes qui valident le même code en même temps ne peuvent pas entrer toutes les deux.
      const jb = fs.batch();
      jb.set(fs.collection('companies').doc(I.cid).collection('members').doc(uid), { name: auth.currentUser.displayName || I.name || '', email: auth.currentUser.email, role: I.role, service: I.service, perms: I.perms, admin: I.admin, allProjects: I.allProjects, projects: I.projects, managerUid: I.managerUid || null, zone: I.zone || '', ...(Array.isArray(I.deny) && I.deny.length ? { deny: I.deny } : {}), invite: code, createdAt: ts() });
      jb.update(fs.collection('invites').doc(code), { used: true, usedBy: uid, usedAt: ts() });
      try { await withTimeout(jb.commit()); }
      catch (e) { if (e && e.code === 'permission-denied') throw new Error('Ce code vient d\'être utilisé, a été révoqué ou a expiré — demandez un nouveau code'); throw e; }
      await withTimeout(fs.collection('users').doc(uid).set({ companyId: I.cid }, { merge: true }));
      ld.close(); toast(`Bienvenue chez ${I.companyName || 'votre organisation'} ✓`); return I.cid;
    } catch (e) { ld.close(); alertBox(errMsg(e)); return null; }
  }

  // ---------- parcours d'entrée : espace → formule → type d'organisation → services → (projet → tableau de bord) ----------
  function onboardScreen(opt = {}) {
    return new Promise((resolve) => {
      const el = document.createElement('div'); el.className = 'fullpage tm-login st-onb';
      const nm = (auth.currentUser.displayName || '').split(' ')[0];
      const W = { espace: null, plan: null, org: null, svcs: [], branches: null };
      document.body.appendChild(el);
      const done = () => { el.remove(); resolve(true); };
      const brand = () => `<div class="st-entry-brand"><span class="st-entry-logo">${stLogo()}</span><span><b>SiteTeam</b><small>BTP · Chantiers · Collaboration</small></span></div>`;
      const steps = (n, tot) => `<div class="st-steps">${Array.from({ length: tot }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>`;
      const back = (fn) => { const b = $('[data-a=back]', el); if (b) b.onclick = fn; };
      const tot = () => W.espace === 'perso' ? 4 : 6;
      // 1 · choix de l'espace
      function stepEspace() {
        // v1.0.45 : « Accès sur code uniquement » (Panneau d'administration) — seul le code d'accès ouvre l'application
        const io = inviteOnly();
        el.innerHTML = `<div class="tm-lg-in st-architecture st-welcome">${brand()}<div class="st-entry-hero" style="${stVisualStyle('#fbbf24')}"><span class="st-node-icon">${icon('layers')}</span></div><h1>Bienvenue sur SiteTeam</h1><p>${io ? 'SiteTeam est accessible sur invitation. Entrez le code d\'accès donné par votre responsable.' : 'Comment voulez-vous utiliser SiteTeam ?'}</p>
          <div class="tm-choice">
            ${io ? '' : `<button data-a="perso" style="${stVisualStyle('#4ade80')}"><i class="st-node-icon">${icon('st_helmet')}</i><span><b>${opt.add && personalCid() ? 'Mon espace principal' : 'Espace personnel'}</b><small>Basic permanent · évolution vers Pro sans changer d’espace</small></span></button>
            <button data-a="create" style="${stVisualStyle('#22d3ee')}"><i class="st-node-icon">${icon('team')}</i><span><b>Créer une organisation</b><small>Entreprise BTP, BET, architecte, labo… services et équipe</small></span></button>`}
            <button data-a="join" style="${stVisualStyle('#60a5fa')}"><i class="st-node-icon">${icon('lock')}</i><span><b>${io ? 'Entrer mon code d\'accès' : 'Rejoindre avec un code'}</b><small>Accès donné par votre responsable</small></span></button></div>
          ${opt.add ? '<button class="linkbtn" data-a="cancel">← Retour à mon espace</button>' : `<button class="linkbtn" data-a="out">Se déconnecter (${esc(auth.currentUser.email || '')})</button>`}</div>`;
        const out = $('[data-a=out]', el); if (out) out.onclick = async () => { const uid0 = S.user && S.user.uid; await auth.signOut(); try { Access.clearAll(localStorage, uid0); } catch (e) {} try { Overlay.closeAll("déconnexion"); } catch (e) {} LS.del('me'); LS.del('cid'); location.reload(); };
        const cc = $('[data-a=cancel]', el); if (cc) cc.onclick = () => { el.remove(); resolve(false); };
        if (!io) { ($('[data-a=perso]', el)||{}).onclick = async () => { if(opt.add && personalCid()){ const cid=personalCid(); el.remove(); resolve(false); if(cid!==S.cid) return switchTo(cid); return openCompany('me'); } W.espace = 'perso'; W.org = 'independant'; stepPlan(); };
          ($('[data-a=create]', el)||{}).onclick = () => { W.espace = 'org'; stepPlan(); }; }
        ($('[data-a=join]', el)||{}).onclick = join;
      }
      // 2 · formule
      function stepPlan() {
        const perso = W.espace === 'perso', L = offersFor(perso);
        el.innerHTML = `<div class="tm-lg-in st-architecture st-pack-screen">${brand()}${steps(2, tot())}<div class="st-entry-hero" style="${stVisualStyle('#fbbf24')}"><span class="st-node-icon">${icon('layers')}</span></div><h1>Choisissez votre pack</h1><div class="st-entry-scope">${perso ? 'Espace personnel' : 'Organisation'}</div>
          <p>${perso ? 'Pour vous seul. Une organisation a son propre pack, payé par elle.' : 'Payé par l\'organisation, il couvre tous ses membres.'} La facturation n'est pas encore activée : rien n'est payé aujourd'hui.</p>
          <div class="st-offers">${L.map(P => offerCard(P, perso)).join('')}</div>
          <button class="btn ghost st-codebtn" data-a="pcode">🎟 J'ai un code pack</button>
          ${perso ? '<p class="st-of-n">Invité par une organisation ? Pas de pack : c\'est elle qui paie pour vous.</p>' : ''}
          <button class="linkbtn" data-a="back">← Retour</button></div>`;
        // v1.0.3xx (24/11/2026, demande du propriétaire) : « Pro Service autonome » retiré de l'inscription — Pro
        // redevient simplement l'upgrade individuel de Basic (comme avant le point 16). Pour un service à part,
        // l'organisation passe par « Mes espaces › Créer mon Entreprise » puis « Ajouter un service », inchangé.
        const afterPlan = () => W.espace === 'perso' ? stepMetier() : (planOf(W.plan).k === 'basic' ? stepOrgSimple() : stepOrg());
        $$('[data-p]', el).forEach(b => b.onclick = () => { W.plan = b.dataset.p; afterPlan(); });
        $$('[data-req]', el).forEach(b => b.onclick = () => requestPack(b.dataset.req, perso));
        ($('[data-a=pcode]', el)||{}).onclick = async () => { const C = await askPackCode(); if (!C) return; W.code = C; W.plan = C.plan; toast(`Code accepté : ${codeLabel(C)} ✓`); afterPlan(); };
        back(stepEspace);
      }
      // v1.0.3xx (24/11/2026, demande du propriétaire) : l'étape 2b/2c « Pro Service autonome » (stepProKind /
      // stepAutonomeSvc) est retirée d'ici — Pro va directement à stepMetier (ci-dessus, afterPlan), comme avant le
      // point 16. Elle restait de toute façon redondante avec « Mes espaces › Créer mon Entreprise » + « Ajouter un
      // service », qui remplaçait déjà sa variante côté Mes espaces depuis le point 17 (v1.0.3xx, mesespaces.js).
      // Historique conservé dans git (voir PR #299/#316/#317) si besoin de la retrouver.
      // 3 · Basic Organisation : parcours simplifié (demande explicite du propriétaire) — ni choix de type d'organisation
      // ni liste de services multiples (dont « Intervenants externes ») : Basic reste le pack simple qu'il était avant
      // l'ajout des étapes avancées (type d'organisation détaillé, organigramme par service) pensées pour Business/Enterprise.
      // Un seul service de base (« Direction ») à la création ; pour plus de services, l'organisation passe à un pack supérieur.
      function stepOrgSimple() {
        el.innerHTML = `<div class="tm-lg-in">${steps(3, 3)}<h1>🌱 Organisation Basic</h1><p>Pack Basic gratuit : les outils essentiels (projets, plans, tâches, photos, rapports), pour une petite équipe.<br>Pour les services multiples (Qualité, HSE, Intervenants externes…), passez à Pro ou Business.</p>
          <div class="form"><label>Nom de l'organisation<input name="cname" placeholder="Ex : Mon entreprise…"></label>
          <label>Votre nom<input name="me" value="${esc(auth.currentUser.displayName || '')}"></label>
          <button class="btn" data-a="go">Créer l'organisation</button></div>
          <button class="linkbtn" data-a="back">← Retour</button></div>`;
        back(stepPlan);
        // rôle du créateur : « patron » (owner de ORG_TYPES.entreprise) — sans ce champ, tmRoleOf(undefined) retombe
        // silencieusement sur { k: undefined, ... } et Firestore refuse côté client un champ « role » undefined (bug
        // trouvé en CI : l'erreur finissait dans alertBox, sans jamais atteindre .home2, avant ce correctif).
        ($('[data-a=go]', el)||{}).onclick = () => { const cn = $('[name=cname]', el).value.trim(); if (!cn) return toast('Tapez le nom de l\'organisation');
          W.org = 'entreprise'; W.svcs = ['direction']; create({ name: cn, me: $('[name=me]', el).value.trim(), role: 'patron' }); };
      }
      // 3 · type d'organisation (= interface)
      function stepOrg() {
        // Sélecteur graphique basé sur les types historiques ; aucune nouvelle clé persistée.
        const current = orgTypeOf(W.org || 'entreprise'), P = planOf(W.plan);
        el.innerHTML = `<div class="tm-lg-in st-architecture st-org-screen">${brand()}${steps(3, tot())}
          <h1>Choisissez votre organisation</h1><p>Un espace métier adapté à chaque acteur du BTP.</p>
          <div class="st-ent-head" style="${stVisualStyle(ST_PACK_THEME[P.k] || '#60a5fa')}"><small>SiteTeam · Pack ${esc(P.l)}</small>
            <div class="st-tree-root"><span class="st-node-icon">${icon('layers')}</span><span><b>Pack ${esc(P.l)}</b><small>Organisations · services · outils</small></span></div>
            <div class="st-tree-connector" aria-hidden="true"></div>
            <button class="st-ent-trigger" data-a="orgmenu" aria-expanded="true" aria-controls="st-ent-options" type="button">
              <span>${icon(stOrgVisual(current.k)[1])} ${esc(current.l)}</span><span aria-hidden="true">⌄</span></button>
            <div id="st-ent-options" class="st-ent-options st-orgs st-node-grid" role="group" aria-label="Types d'organisation">
              ${ORG_TYPES.map(t => { const [c,ic]=stOrgVisual(t.k); return `<button type="button" data-o="${t.k}" aria-pressed="${t.k === current.k}" style="${stVisualStyle(c)}"><span class="st-node-icon">${icon(ic)}</span><span class="st-node-copy"><b>${esc(t.k==='opc'?'OPC':t.l)}</b><small>${esc(t.d)}</small></span><span class="st-node-check" aria-hidden="true">${t.k === current.k ? '✓' : '○'}</span></button>`; }).join('')}
            </div>
          </div>
          <div class="st-ent-current"><strong>${current.e} ${esc(current.l)}</strong><p>${esc(current.d)}</p></div>
          <button class="btn" data-a="orgnext">Continuer avec cette organisation</button>
          <button class="linkbtn" data-a="back">← Retour</button></div>`;
        const menu = $('[data-a=orgmenu]', el), options = $('#st-ent-options', el);
        menu.onclick = () => { options.hidden = !options.hidden; menu.setAttribute('aria-expanded', String(!options.hidden)); };
        $$('[data-o]', el).forEach(b => b.onclick = () => { if(W.org!==b.dataset.o){W.org=b.dataset.o;W.svcs=[];W.branches=null;} stepOrg(); });
        ($('[data-a=orgnext]', el)||{}).onclick = () => { W.org = W.org || current.k; if(!W.svcs.length) W.svcs = [...orgTypeOf(W.org).svcs]; stepSvcs(); };
        back(stepPlan);
      }
      // 4 · services (modèle modifiable : on ne force pas 12 services à un petit entrepreneur)
      function stepSvcs() {
        const T = orgTypeOf(W.org), P = planOf(W.plan), L = TM_SERVICES.filter(s => s.k !== 'externe' && !SERVICES_LEGACY.includes(s.k) && (s.k === 'direction' || T.svcs.includes(s.k)));
        const priority = ['direction','travaux','materiel','topo','qualite','hse','labo','admin'];
        if(T.k==='entreprise') L.sort((a,b)=>(priority.includes(a.k)?priority.indexOf(a.k):99)-(priority.includes(b.k)?priority.indexOf(b.k):99));
        W.svcs = [...new Set(W.svcs.filter(k => (k === 'direction' || T.svcs.includes(k)) && svcOpen(k)))]; if (!W.svcs.includes('direction')) W.svcs.unshift('direction');
        const cards=stBranchCards(T.k,L), hasBranches=cards.some(c=>c.branch);
        const maxS = planFor(P,false).services || 0;
        if(maxS && W.svcs.length>maxS) W.svcs=W.svcs.slice(0,maxS);
        if(hasBranches && W.branches===null) W.branches=cards.filter(c=>c.branch&&W.svcs.includes(c.parent)&&svcOpen(c.parent)).map(c=>c.k);
        const isOn=c=>W.svcs.includes(c.parent)&&(!c.branch||W.branches.includes(c.k));
        el.innerHTML = `<div class="tm-lg-in st-architecture st-service-screen">${brand()}${steps(4, tot())}<h1>Pack ${esc(P.l)}</h1><p>Chaque service a ses propres outils. Configuration modifiable dans Réglages.</p>
          <div class="st-ent-head" style="${stVisualStyle(stOrgVisual(T.k)[0])}"><small>Pack ${esc(P.l)} › Organisation</small><div class="st-tree-root" aria-label="Organisation sélectionnée"><span class="st-node-icon">${icon(stOrgVisual(T.k)[1])}</span><span><b>${esc(T.l)}</b><small>Catalogue métier</small></span></div><div class="st-tree-connector" aria-hidden="true"></div></div>
          <div class="st-ent-modes" role="group" aria-label="Mode de sélection"><button type="button" data-tpl="petite" aria-pressed="false">À la carte · Services indépendants</button><button type="button" data-tpl="grande" aria-pressed="false">Tous les services</button></div>
          <p class="st-ent-count" aria-live="polite"></p>
          <div class="st-svcs st-node-grid">${cards.map(c=>{const parent=L.find(s=>s.k===c.parent),[tone,ic]=stVisual(c.k,parent.c),locked=!svcOpen(c.parent);return `<button type="button" ${locked?`class="lk" data-lk="${c.parent}"`:`${c.branch?`data-branch="${c.k}" data-parent="${c.parent}"`:`data-s="${c.k}"`} aria-pressed="${isOn(c)}" class="${isOn(c)?'on':''}"`} style="--c:${tone};${stVisualStyle(tone)}"><span class="st-node-icon st-ent-card-icon" aria-hidden="true">${icon(ic)}</span><span class="st-node-copy"><b class="st-ent-card-label">${esc(c.label)}</b><small>${esc(c.desc)}</small></span><span class="st-node-check st-ent-card-mark" aria-hidden="true">${locked?'🔒':isOn(c)?'✓':'○'}</span></button>`;}).join('')}</div>
          <small class="st-lknote">${hasBranches?'Pôles sélectionnables séparément pour organiser votre espace. Droits et abonnement gérés par service parent.':'Services sélectionnables indépendamment.'}</small>
          <div class="form"><label>Nom de l'organisation<input name="cname" placeholder="Ex : ${T.k === 'entreprise' ? 'Entreprise BTP …' : esc(T.l) + ' …'}"></label>
          <label>Votre nom<input name="me" value="${esc(auth.currentUser.displayName || '')}"></label>
          ${T.k === 'entreprise' ? `<label>Votre poste<select name="role">${TM_ROLES.filter(x => x.admin).map(x => `<option value="${x.k}">${esc(x.l)}</option>`).join('')}</select></label>` : ''}
          <button class="btn" data-a="go">Créer l'organisation</button></div>
          <button class="linkbtn" data-a="back">← Retour</button></div>`;

        const refresh = () => {
          $$('[data-s],[data-branch]', el).forEach(b => {
            const c=cards.find(c=>c.k===(b.dataset.branch||b.dataset.s)); const on=isOn(c);
            b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
            const mark = $('.st-ent-card-mark', b); if (mark) mark.textContent = on ? '✓' : '○';
          });
          const count = $('.st-ent-count', el);
          if (count) count.textContent = cards.filter(isOn).length + (hasBranches?' pôle(s) sélectionné(s)':' service(s) sélectionné(s)') + (maxS ? ' · limite : ' + maxS : '');
          const full = L.filter(s => svcOpen(s.k)).map(s => s.k);
          const all = full.length > 0 && cards.filter(c=>svcOpen(c.parent)).every(isOn);
          $$('[data-tpl]', el).forEach(b => { const on = b.dataset.tpl === 'grande' ? all : !all; b.classList.toggle('on',on); b.setAttribute('aria-pressed',String(on)); });
        };
        refresh();
        $$('[data-s]', el).forEach(b => { b.classList.toggle('on', W.svcs.includes(b.dataset.s)); b.onclick = () => { const k = b.dataset.s;
          if (!W.svcs.includes(k) && maxS && W.svcs.length >= maxS) return toast(`Pack ${planOf(W.plan).l} : ${maxS} services au maximum`);
          W.svcs = W.svcs.includes(k) ? W.svcs.filter(x => x !== k) : [...W.svcs, k]; refresh(); }; });
        $$('[data-branch]',el).forEach(b=>b.onclick=()=>{const c=cards.find(x=>x.k===b.dataset.branch);if(!c||!svcOpen(c.parent))return;
          if(isOn(c)){W.branches=W.branches.filter(k=>k!==c.k);if(!cards.some(x=>x.branch&&x.parent===c.parent&&W.branches.includes(x.k))&&c.parent!=='direction')W.svcs=W.svcs.filter(k=>k!==c.parent);}
          else {if(!W.svcs.includes(c.parent)&&maxS&&W.svcs.length>=maxS)return toast(`Pack ${P.l} : ${maxS} services au maximum`);W.svcs=[...new Set([...W.svcs,c.parent])];W.branches=[...new Set([...W.branches,c.k])];}refresh();});
        // modèles : petite entreprise (3 services de base) ou grande entreprise (tout le modèle du type d'organisation) — modifiables ensuite
        $$('[data-lk]', el).forEach(b => b.onclick = () => toast('🔒 Ce service ouvrira bientôt'));
        $$('[data-tpl]', el).forEach(b => b.onclick = () => { const full = orgTypeOf(W.org).svcs.filter(svcOpen); W.svcs = b.dataset.tpl === 'petite' ? full.filter(k => k === 'direction') : [...full]; if (maxS && W.svcs.length > maxS) { W.svcs = W.svcs.slice(0, maxS); toast(`Pack ${planOf(W.plan).l} : ${maxS} services au maximum`); }
          if(hasBranches)W.branches=b.dataset.tpl==='petite'?[]:cards.filter(c=>c.branch&&W.svcs.includes(c.parent)&&svcOpen(c.parent)).map(c=>c.k);
          refresh(); });
        back(stepOrg);
        ($('[data-a=go]', el)||{}).onclick = () => { const cn = $('[name=cname]', el).value.trim(); if (!cn) return toast('Tapez le nom de l\'organisation');
          const rs = $('[name=role]', el); create({ name: cn, me: $('[name=me]', el).value.trim(), role: rs ? rs.value : T.owner }); };
      }
      // espace personnel : le métier choisit l'interface
      function stepMetier() {
        // Basic = « Free » : interface générale, sans poste ; le service et le poste se choisissent avec Pro (l'application s'adapte au poste)
        if (planOf(W.plan).k === 'basic') {
          el.innerHTML = `<div class="tm-lg-in">${steps(3, tot())}<h1>Espace Free</h1><p>Pack Basic gratuit : les outils essentiels (projets, plans, tâches, photos, rapports), sans poste.<br>Avec Pro, vous choisissez votre service et votre poste, et l'application s'adapte à votre métier.</p>
            <div class="form"><label>Votre nom<input name="me" value="${esc(auth.currentUser.displayName || '')}"></label><button class="btn" data-a="go">Créer mon espace Free</button></div>
            <button class="linkbtn" data-a="back">← Retour</button></div>`;
          back(stepPlan);
          ($('[data-a=go]', el)||{}).onclick = () => { const me = $('[name=me]', el).value.trim() || auth.currentUser.displayName || ''; create({ name: `Espace de ${me || 'moi'}`, me, metier: '', spec: '' }); };
          return;
        }
        el.innerHTML = `<div class="tm-lg-in">${steps(3, tot())}<h1>Votre service et votre poste</h1><p>L'application s'adapte à votre poste : tableau de bord, outils et recommandations. Ce n'est pas un droit dans une organisation.</p>
          <div class="form"><label>Service › poste<select name="role">${TM_SERVICES.filter(s => s.k !== 'direction' && !SERVICES_LEGACY.includes(s.k) && TM_ROLES.some(r => r.s === s.k && !ROLE_LEGACY[r.k])).map(sv => `<optgroup label="${esc(sv.l)}">${TM_ROLES.filter(r => r.s === sv.k && !ROLE_LEGACY[r.k]).map(r => `<option value="${r.k}" ${r.k === 'conducteur' ? 'selected' : ''}>${esc(r.l)}</option>`).join('')}</optgroup>`).join('')}</select></label>
          <label>Spécialités (facultatif)<input name="spec" placeholder="Ex : ferraillage, gros œuvre"></label>
          <label>Votre nom<input name="me" value="${esc(auth.currentUser.displayName || '')}"></label>
          <button class="btn" data-a="go">Créer mon espace</button></div>
          <button class="linkbtn" data-a="back">← Retour</button></div>`;
        back(stepPlan);
        ($('[data-a=go]', el)||{}).onclick = () => { const me = $('[name=me]', el).value.trim() || auth.currentUser.displayName || ''; create({ name: `Espace de ${me || 'moi'}`, me, metier: $('[name=role]', el).value, spec: $('[name=spec]', el).value.trim() }); };
      }
      async function create(r) {
        const ld = loading(W.espace === 'perso' ? 'Création de votre espace…' : 'Création de l\'organisation…');
        try {
          const uid = auth.currentUser.uid, perso = W.espace === 'perso', R = perso ? ROLE_PROPRIO : tmRoleOf(r.role), P = planOf(W.plan);
          if (perso) { const cid = await ensurePersonalHome({me:r.me,plan:W.plan,code:W.code,activate:true,metier:r.metier,spec:r.spec}); if(!cid) throw new Error('Création de l’espace personnel indisponible'); ld.close(); toast('Espace principal prêt ✓'); return done(); }
          if (!inviteOnly()) await ensurePersonalHome({me:r.me});
          const ref = fs.collection('companies').doc();
          // nouvel espace : « gratuit » ou « essai » (avec date de fin) ; « actif » ne se donne que par le Super Admin
          const viaCode = W.code && W.code.plan === W.plan;
          const sub = viaCode ? { ...codeSub(W.code), packCode: W.code.code } : P.price === 0 ? { planStatus: 'gratuit' } : { planStatus: 'essai', trialEndsAt: firebase.firestore.Timestamp.fromMillis(Date.now() + (P.trialDays || 14) * 864e5) };
          const payload = { name: r.name, ownerUid: uid, plan: W.plan, ...sub, kind: W.espace, orgType: W.org, services: W.svcs,
            ...(Array.isArray(W.branches) ? { metierBranches: { org: W.org, keys: W.branches } } : {}), createdAt: ts() };
          await withTimeout(viaCode ? writeWithPackCode(ref, payload, W.code, true) : ref.set(payload));
          // espace personnel : « propriétaire » (pas un poste, pas de service) ; organisation : le créateur est l'administrateur initial, de CETTE organisation seulement
          const all = Object.fromEntries(MODS.map(([m]) => [m, 4]));
          await withTimeout(ref.collection('members').doc(uid).set({ name: r.me || auth.currentUser.displayName || '', email: auth.currentUser.email, role: R.k, service: perso ? 'perso' : (R.admin ? R.s : 'direction'), perms: all, admin: true, allProjects: true, projects: [], managerUid: null, zone: '', createdAt: ts() }));
          await withTimeout(fs.collection('users').doc(uid).set({ companyId: ref.id, name: r.me || '', ...(perso ? { profil: { metier: r.metier, specialites: r.spec || '' } } : {}) }, { merge: true }));
          ld.close(); toast(W.espace === 'perso' ? 'Espace créé ✓' : 'Organisation créée ✓'); done();
        } catch (e) { ld.close(); alertBox(errMsg(e) + (e.code === 'permission-denied' ? '\n\nLes règles de sécurité Firestore sont-elles installées ?' : '')); }
      }
      async function join() { const cid = await joinWithCode(); if (cid) done(); }
      stepEspace();
    });
  }

  // ---------- synchronisation des données (remplace db.json de Drive) ----------
  const projRef = (pid) => fs.collection('companies').doc((sharedOf(pid) || {}).cid || S.cid).collection('projects').doc(pid);
  // historique : une ligne par enregistrement envoyé (qui, quelle organisation, quoi, heure du serveur)
  const AUD_STORE = { projects: 'Projet', folders: 'Dossier', plans: 'Plan', links: 'Lien', tasks: 'Réserve / tâche', receptions: 'Réception', forms: 'Formulaire / PV', reports: 'Rapport', files: 'Document', items: 'Fiche' };
  function auditOf(r, pid) {
    const { _store, _deleted, ...rec } = r, t = rec.title || rec.name || rec.type || rec.ouvrage || rec.tache || rec.equipe || rec.label || '';
    const act = _deleted ? 'suppr' : (rec.createdAt && rec.updatedAt && rec.updatedAt - rec.createdAt < 3000 ? 'ajout' : (_store === 'forms' && rec.vst && rec.vst !== 'brouillon' ? 'pv_' + rec.vst : 'modif'));
    return { pid, store: _store, kind: rec.kind || null, rid: rec.id, t: String(t).slice(0, 120), act, by: S.user.uid, byName: (S.me || {}).name || S.user.email || '', org: S.cid, orgName: (S.company || {}).name || '', srv: ts() };
  }
  // ---------- Quality Collaboration : source commune structurée par ouvrage (qualityRows) ----------
  // Activé projet par projet par l'administrateur (project.qcollabOn). Les jours de réception opaques restent la copie historique
  // (écrite par les responsables) ; chaque ligne est aussi un document serveur filtré par zone et par champ (voir QCollab et les règles).
  const qcProject = pid => { const t = (S.projectTeams || {})[pid] || {}; return t.qcollabOn ? t : null; };
  const qcState = pid => { const pr = qcProject(pid); return pr && typeof QCollab !== 'undefined' ? QCollab.stateOf(pr, S.user && S.user.uid, { companyAdmin: isAdmin() }) : null; };
  const qcRows = pid => projRef(pid).collection('qualityRows');
  const qcKey = (pid, rid) => ['qc', S.cid, pid, rid].join('|');
  async function qcBaseGet(pid, rid) { try { const b = await DB.get('collab_base', qcKey(pid, rid)); return b ? b.data : null; } catch (e) { return null; } }
  async function qcBaseSet(pid, rid, row) { await DB.putRaw('collab_base', { id: qcKey(pid, rid), cid: S.cid, pid, store: 'qualityRows', rid, data: QCollab.strip(row), at: Date.now() }); }
  async function qcConflict(pid, day, rowId, c, row) {
    const id = 'cf_qc_' + [pid, rowId, c.key, JSON.stringify(c.theirs)].join('|').replace(/[^\w|-]/g, '').slice(0, 180);
    if (await DB.get('collab_ops', id)) return;
    await DB.putRaw('collab_ops', { id, kind: 'conflict', state: 'conflict', cid: S.cid, uid: S.user.uid, pid, store: 'receptions', rid: day.id, path: ['rows', rowId, c.key], mine: c.mine, theirs: c.theirs, base: c.base,
      where: [row.zone && 'Zone ' + row.zone, row.niv, row.element].filter(Boolean).join(' · '), field: c.key, day: day.date || '', type: day.type || '', at: Date.now() });
  }
  // modification locale refusée (mission révoquée / suspendue, zone retirée, rôle sans ce droit) : gardée sur le téléphone et signalée
  async function qcRefusal(pid, day, row, why) {
    const id = 'rf_qc_' + [pid, row.id, why].join('|').replace(/[^\w|-]/g, '').slice(0, 180);
    const old = await DB.get('collab_ops', id).catch(() => null);
    await DB.putRaw('collab_ops', { ...(old || {}), id, kind: 'refus', state: 'refus', cid: S.cid, uid: S.user.uid, pid, store: 'receptions', rid: day.id, path: ['rows', String(row.id)], why,
      where: [row.zone && 'Zone ' + row.zone, row.niv, row.element].filter(Boolean).join(' · '), day: day.date || '', type: day.type || '', at: (old && old.at) || Date.now(), last: Date.now() });
  }
  const QC_WHY = { create: 'création non autorisée pour votre mission', zone: 'zone hors de votre mission', denied: 'refusé par le serveur (mission révoquée, suspendue ou modifiée)' };
  /** Envoi des lignes modifiées d'un jour : une transaction par ligne (lecture + fusion par champ + révision), historique joint. */
  async function qcPushDay(day) {
    const st = qcState(day.projectId); if (!st) return { rows: 0 };
    const pid = day.projectId, uid = S.user.uid, bases = new Map();
    for (const r of day.rows || []) if (r && r.id) bases.set(String(r.id), await qcBaseGet(pid, String(r.id)));
    const todo = QCollab.changedRows(day, id => bases.get(String(id)));
    let n = 0, skipped = 0;
    for (const row of todo) {
      if (st.restricted && !QCollab.inZone(st, row.zone) && !bases.get(String(row.id))) { skipped++; await qcRefusal(pid, day, row, QC_WHY.zone); continue; }
      const ref = qcRows(pid).doc(String(row.id));
      let res;
      try { res = await withTimeout(fs.runTransaction(async tx => {
        const snap = await tx.get(ref), theirs = snap.exists ? snap.data() : null;
        if (!theirs && !st.create) return { skip: 'create' };
        if (theirs && !QCollab.inZone(st, theirs.zone)) return { skip: 'zone' };
        const m = QCollab.mergeRow(bases.get(String(row.id)), row, theirs, st);
        // rien à écrire (y compris quand ma seule modification est en conflit) : les conflits sont quand même gardés
        if (theirs && !m.changed) return { same: theirs, conflicts: m.conflicts, dropped: m.dropped };
        if (!theirs && !QCollab.inZone(st, m.zone)) return { skip: 'zone' };
        const rev = theirs ? (theirs.rev || 0) + 1 : 1, home = theirs ? { id: theirs.dayId, date: theirs.date, type: theirs.type } : day;
        const data = QCollab.payload(home, { id: String(row.id), zone: m.zone, t: m.t, a: theirs || st.a ? m.a : {}, deleted: theirs ? !!theirs.deleted : false },
          { uid, rev, ts: ts(), created: theirs ? { by: theirs.createdBy, at: theirs.createdAt } : null });
        tx.set(ref, data);
        const fields = [...new Set([...Object.keys(m.t).filter(k => !theirs || !QCollab.same(m.t[k], (theirs.t || {})[k])).map(k => 't.' + k), ...Object.keys(m.a).filter(k => !theirs || !QCollab.same(m.a[k], (theirs.a || {})[k])).map(k => 'a.' + k)])].slice(0, 80);
        tx.set(ref.collection('h').doc('h' + rev + '_' + uid.slice(0, 8)), { rev, by: uid, at: ts(), fields, conflicts: m.conflicts.length, motif: '' });
        return { data, conflicts: m.conflicts, dropped: m.dropped };
      }), 30000); }
      catch (e) { if (e && e.code === 'permission-denied') { skipped++; await qcRefusal(pid, day, row, QC_WHY.denied); continue; } throw e; }
      if (res.skip) { skipped++; await qcRefusal(pid, day, row, QC_WHY[res.skip] || res.skip); continue; }
      if (res.dropped && res.dropped.length) await qcRefusal(pid, day, row, 'colonnes non autorisées pour votre rôle : ' + res.dropped.slice(0, 6).join(', '));
      const written = res.same || res.data;
      await qcBaseSet(pid, String(row.id), QCollab.join(written));
      for (const c of res.conflicts || []) await qcConflict(pid, day, String(row.id), c, row);
      // conflit : le tableau local reprend la valeur serveur (la mienne reste dans « Conflits ») — sinon le prochain envoi l'écraserait
      if ((res.conflicts || []).length) {
        const cur = await DB.get('receptions', day.id).catch(() => null), srv = QCollab.join(written);
        if (cur && Array.isArray(cur.rows)) { cur.rows = cur.rows.map(r => r && String(r.id) === String(row.id) ? res.conflicts.reduce((o, c) => ({ ...o, [c.key]: srv[c.key] }), { ...r }) : r); await DB.putRaw('receptions', cur); }
      }
      if (res.data) n++;
    }
    return { rows: n, skipped };
  }
  /** Réception : lignes autorisées (zones de la mission ; tout le projet pour un responsable) projetées dans les tableaux locaux. */
  async function qcAfterPull() {
    if (!S.ready || typeof QCollab === 'undefined') return 0;
    let total = 0;
    for (const pid of Object.keys(S.projectTeams || {}).filter(qcProject)) {
      const st = qcState(pid); if (!st || st.none || !canProject(pid) || lvlFor('reception', pid) < 1) continue;
      let q = qcRows(pid);
      if (st.restricted && st.zones.length) q = q.where('zone', 'in', st.zones.slice(0, 30));
      let snap; try { snap = await withTimeout(q.limit(5000).get(), 45000); } catch (e) { console.warn('qualityRows', pid, e && e.code); continue; }
      const docs = snap.docs.map(d => d.data()), days = (await DB.byProject('receptions', pid)).filter(d => !d.deleted);
      const pendingIds = new Set();
      for (const d of days) for (const r of d.rows || []) { if (!r || !r.id) continue; const b = await qcBaseGet(pid, String(r.id)); if (b && !QCollab.same(QCollab.strip(b), QCollab.strip(r))) pendingIds.add(String(r.id)); }
      const res = QCollab.project(days, docs, { projectId: pid, pending: id => pendingIds.has(String(id)), makeId: () => DB.uid() });
      for (const d of res.days) { d.updatedAt = Math.max(Date.now(), (d.updatedAt || 0) + 1); await DB.putRaw('receptions', d); }
      for (const doc of docs) if (!pendingIds.has(String(doc.id))) await qcBaseSet(pid, String(doc.id), QCollab.join(doc));
      total += res.rows;
    }
    if (total && typeof DB !== 'undefined' && DB.changed) try { DB.changed('receptions'); } catch (e) {}
    return total;
  }
  /** Activation (administrateur) : missions serveur + migration non destructive et idempotente des lignes existantes. */
  async function qcActivate(p, on = true) {
    if (!isAdmin() || sharedOf(p.id)) throw new Error('Réservé à l’administrateur de l’organisation titulaire du projet');
    const ref = projRef(p.id), map = QCollab.missionsToMap(p.affectations || [], new Date().toISOString().slice(0, 10));
    const prev = { qcollabOn: p.qcollabOn === true, qcollab: p.qcollab || {} };
    await withTimeout(ref.update({ qcollabOn: !!on, qcollab: map }), 20000);
    if (on) {
      // les règles publiées connaissent-elles qualityRows ? (anciennes règles : refus) — sinon on remet l'état précédent
      try { await withTimeout(qcRows(p.id).limit(1).get(), 20000); }
      catch (e) { await withTimeout(ref.update(prev), 20000).catch(() => {}); const er = new Error('Règles Firebase de cette version non publiées : la collaboration reste fermée (rien n\'a changé).'); er.code = 'rules-missing'; throw er; }
    }
    Object.assign(p, { qcollabOn: !!on, qcollab: map }); await DB.putRaw('projects', p);
    S.projectTeams = S.projectTeams || {}; S.projectTeams[p.id] = { ...(S.projectTeams[p.id] || {}), qcollabOn: !!on, qcollab: map }; LS.set('projectTeams', S.projectTeams);
    let migrated = 0, existing = 0;
    if (on) try {
    for (const day of (await DB.byProject('receptions', p.id)).filter(d => !d.deleted)) {
      for (const row of (day.rows || []).filter(r => r && r.id && r.element)) {
        const rref = qcRows(p.id).doc(String(row.id));
        const done = await withTimeout(fs.runTransaction(async tx => {
          const snap = await tx.get(rref); if (snap.exists) return snap.data();
          const sp = QCollab.split(row), data = QCollab.payload(day, { id: sp.id, zone: sp.zone, t: sp.t, a: sp.a, deleted: false }, { uid: S.user.uid, rev: 1, ts: ts(), created: null });
          tx.set(rref, data); tx.set(rref.collection('h').doc('h1_' + S.user.uid.slice(0, 8)), { rev: 1, by: S.user.uid, at: ts(), fields: ['migration'], conflicts: 0, motif: 'Migration : ligne existante reprise dans la source commune' });
          return null;
        }), 30000);
        if (done) existing++; else migrated++;
        await qcBaseSet(p.id, String(row.id), done ? QCollab.join(done) : row);
      }
    }
    } catch (e) {
      // migration interrompue : la collaboration reste fermée ; les lignes déjà reprises restent (relance sans doublon)
      await withTimeout(ref.update(prev), 20000).catch(() => {});
      Object.assign(p, prev); await DB.putRaw('projects', p).catch(() => {}); S.projectTeams[p.id] = { ...(S.projectTeams[p.id] || {}), ...prev }; LS.set('projectTeams', S.projectTeams);
      const er = new Error(`Migration interrompue après ${migrated} ligne(s) : la collaboration reste fermée, rien n'est perdu. Relancez l'activation (${(e && (e.code || e.message)) || 'erreur'}).`); er.code = 'migration'; throw er;
    }
    await withTimeout(fs.collection('companies').doc(S.cid).collection('audit').doc().set({ action: on ? 'qcollab_activation' : 'qcollab_desactivation', uid: '', pid: p.id, migrated, existing, by: S.user.uid, byName: (S.me || {}).name || '', at: ts() }), 20000);
    return { migrated, existing };
  }
  /** État d'un tableau partagé : lignes en attente d'envoi, conflits et refus à traiter (données locales réelles). */
  async function qcDayStatus(day) {
    if (!day || !qcState(day.projectId)) return null;
    const bases = new Map(); for (const r of day.rows || []) if (r && r.id) bases.set(String(r.id), await qcBaseGet(day.projectId, String(r.id)));
    const pending = QCollab.changedRows(day, id => bases.get(String(id))).length;
    const ops = (await DB.all('collab_ops').catch(() => [])).filter(o => o.cid === S.cid && o.uid === S.user.uid && o.rid === day.id);
    return { pending, conflicts: ops.filter(o => o.kind === 'conflict' && o.state === 'conflict').length, refus: ops.filter(o => o.kind === 'refus').length };
  }
  /** Historique serveur d'un ouvrage (qui, quand, quels champs). */
  async function qcHistory(pid, rowId) {
    const q = await withTimeout(qcRows(pid).doc(String(rowId)).collection('h').get(), 20000);
    return q.docs.map(d => { const x = d.data(); return { ...x, at: x.at && x.at.toMillis ? x.at.toMillis() : 0 }; }).sort((a, b) => b.rev - a.rev);
  }

  async function push(records) {
    if (!S.ready) return;
    // Quality Collaboration : dans un projet collaboratif, les lignes partent dans la source commune structurée ; une mission
    // restreinte n'écrit jamais le jour opaque (refusé par le serveur), un responsable écrit les deux (copie historique complète).
    if (typeof QCollab !== 'undefined') {
      const qc = records.filter(r => r._store === 'receptions' && !r._deleted && qcState(r.projectId));
      for (const r of qc) { const { _store, ...day } = r; await qcPushDay(day); }
      const blocked = new Set(records.filter(r => r._store === 'receptions' && (qcState(r.projectId) || {}).restricted));
      if (blocked.size) records = records.filter(r => !blocked.has(r));
    }
    // un PV validé ne se renvoie que par un responsable (sinon le serveur refuserait tout le lot)
    const ok = records.filter(r => { const m = modOf(r._store, r), pid = r._store === 'projects' ? r.id : r.projectId;
      if (r._store === 'projects' && sharedOf(pid)) return false;   // la fiche du projet appartient au titulaire
      return m && lvlFor(m, pid) >= 2 && (r._store === 'projects' ? (canProject(r.id) || lvl0('projet') >= 3) : canProject(r.projectId))
      && !(r._store === 'forms' && (r.vst === 'valide' || r.vst === 'refuse') && r.vby !== S.user.uid && !canValidateForm(r)); });
    const skipped = records.length - ok.length;
    // Quality Collaboration : les réceptions sont envoyées par transaction avec fusion par champ (voir collab.js), jamais en écriture aveugle.
    const collab = typeof CollabApp !== 'undefined' && CollabApp.enabled();
    if (collab) {
      for (const r of records.filter(r => !ok.includes(r) && r._store === 'receptions' && !r._deleted)) { try { await CollabApp.quarantine(r, S.cid, S.user.uid); } catch (e) {} }
      const own = ok.filter(r => CollabApp.handles(r._store) && !r._deleted);
      const env = (r) => ({ fs, cid: S.cid, uid: S.user.uid, name: (S.me || {}).name || S.user.email || '', ts, pid: r.projectId,
        doc: projRef(r.projectId).collection('m').doc(modOf(r._store, r)).collection('r').doc(`${r._store}__${r.id}`),
        audit: (id) => projRef(r.projectId).collection('audit').doc(id), auditBase: auditOf(r, r.projectId) });
      let busy = 0, firstErr = null, next = 0;
      await Promise.all(Array.from({ length: Math.min(3, own.length) }, async () => {
        while (next < own.length && !firstErr) { const r = own[next++]; try { await withTimeout(CollabApp.push(r, env(r)), 60000); } catch (e) { if (e && !firstErr) { e.ctx = 'collaboration ' + r._store + ' ' + String(r.id).slice(0, 6); firstErr = e; } } }
      }));
      if (firstErr) throw firstErr;
      ok.splice(0, ok.length, ...ok.filter(r => !own.includes(r)));
    }
    for (let i = 0; i < ok.length; i += 150) {
      const b = fs.batch();
      for (const r of ok.slice(i, i + 150)) {
        const { _store, _deleted, ...rec } = r, mod = modOf(_store, r), pid = _store === 'projects' ? rec.id : rec.projectId;
        if (!pid) continue;
        const doc = projRef(pid).collection('m').doc(mod).collection('r').doc(`${_store}__${rec.id}`);
        b.set(doc, { store: _store, id: rec.id, projectId: pid, kind: rec.kind || null, updatedAt: rec.updatedAt || Date.now(), deleted: !!_deleted, data: _deleted ? '' : JSON.stringify(rec), by: S.user.uid, srv: ts(),
          ...(_store === 'forms' ? { vst: rec.vst || 'brouillon', vby: rec.vby || '', aut: rec.aut || '' } : {}) });
        if (_store === 'projects') {
          const data = { name: rec.name || '', address: rec.address || '', deleted: !!_deleted, updatedAt: rec.updatedAt || Date.now(), by: S.user.uid };
          await fs.runTransaction(async tx => { const doc = await tx.get(projRef(pid)); tx.set(projRef(pid), { ...(!doc.exists ? { teamEnabled: false, teamUids: [] } : {}), ...data }, { merge: true }); });
        }
        else b.set(projRef(pid).collection('audit').doc(), auditOf(r, pid));
      }
      try { await withTimeout(b.commit(), 45000); }
      catch (e) { try { const lot = ok.slice(i, i + 150); e.ctx = `projets ${[...new Set(lot.map(r => r._store === 'projects' ? r.id : r.projectId))].slice(0, 3).join(',')} · modules ${[...new Set(lot.map(r => modOf(r._store, r)))].join(',')} · ${lot.length} enreg.`; } catch (x) {} throw e; }
    }
    return { skipped };
  }
  // lecture du journal serveur d'un projet (administrateurs) : N dernières entrées, sans index composite
  async function auditRead(pid, n = 30) {
    const q = await withTimeout(projRef(pid).collection('audit').orderBy('srv', 'desc').limit(Math.min(50, n)).get(), 20000);
    return q.docs.map(d => { const x = d.data(); return { ...x, srv: x.srv && x.srv.toMillis ? x.srv.toMillis() : 0 }; });
  }
  async function projectIds() {
    // 1.0.382 (P0) : le résultat de cette lecture n'est plus appliqué en bloc. Réponse du cache, erreur, projet créé ici non encore envoyé
    // ou réponse arrivée après un changement d'espace ne retirent plus l'accès à un projet ; seule une révocation confirmée le fait.
    const tok = Access.begin(Access.key(ENVKEY, S.user && S.user.uid, S.cid)); Access.setState(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'syncing');
    let ok = true; const removed = new Set(), seen = s => { if (s && s.metadata && s.metadata.fromCache) ok = false; return s; };
    // Recharger aussi la politique : retrait de projet et changement de pack pris en compte à la prochaine synchro.
    const company = seen(await fs.collection('companies').doc(S.cid).get());
    if (company.exists) { S.company = { id: company.id, ...company.data() }; LS.set('company', S.company); }
    const ref = fs.collection('companies').doc(S.cid).collection('projects');
    let docs = [];
    if (isAdmin() || (S.me.allProjects && !teamsOn())) docs = seen(await ref.get()).docs;
    else if (S.me.allProjects) {
      const queries = await Promise.all([ref.where('teamEnabled', '==', false).get(), ref.where('teamUids', 'array-contains', S.user.uid).get()]);
      queries.forEach(seen); docs = [...new Map(queries.flatMap(q => q.docs).map(d => [d.id, d])).values()];
    } else {
      for (const id of S.me.projects || []) {
        try { const d = seen(await ref.doc(id).get()); if (d.exists) docs.push(d); else if (!(d.metadata && d.metadata.fromCache)) removed.add(id); }
        catch (e) { if (e.code !== 'permission-denied') { Access.setState('transientError', e.code || 'erreur'); throw e; } removed.add(id); }     // permission-denied = retrait confirmé par le serveur
      }
    }
    const fetched = {}, files = [];
    for (const d of docs) { const x = d.data(); if (x.deleted) { removed.add(d.id); continue; }
      fetched[d.id] = { teamEnabled: x.teamEnabled === true, teamUids: x.teamUids || [], affectations: x.affectations || [], qcollabOn: x.qcollabOn === true, qcollab: x.qcollab || {} }; files.push(d); }
    if (!Access.valid(tok)) { Access.log('stale-response-ignored'); return Object.keys(S.projectTeams || {}).filter(id => !(S.projectTeams[id] || {}).local); }   // espace ou compte changé pendant la lecture
    const prev = S.projectTeams || LS.get('projectTeams', {}) || {};
    const r = Access.reconcile({ prev, fetched, ok, removed });
    for (const d of files) { const m = fetched[d.id], x = d.data(); const p = await DB.get('projects', d.id); if (p) await DB.putRaw('projects', { ...p, ...(!String(p.name || '').trim() && x.name ? { name: x.name } : {}), ...m }); }
    S.projectTeams = r.next; LS.set('projectTeams', r.next); LS.set('projectTeamsFor', Access.key(ENVKEY, S.user && S.user.uid, S.cid));
    Access.setState(r.dropped.length ? 'accessRevoked' : !ok ? 'offline' : 'ready', r.dropped.length ? 'revocation-confirmee' : '');
    if (r.dropped.length) Access.log('retrait-confirme', { n: r.dropped.length }); if (r.kept.length && !ok) Access.log('conserve-hors-ligne', { n: r.kept.length });
    return Object.keys(r.next).filter(id => !r.next[id].local);
  }
  async function saveAffectations(p, list, action, who, target = null) {
    if (!isAdmin() || taille() === 'petite' || sharedOf(p.id)) throw new Error('Affectations réservées à l’administrateur de cette organisation');
    const ref = fs.collection('companies').doc(S.cid);
    // Initialisation unique : les projets historiques restent ouverts. Les nouveaux portent aussi teamEnabled:false.
    if (!S.company.teamsVersion) {
      const q = await ref.collection('projects').get();
      for (let i = 0; i < q.docs.length; i += 400) {
        const batch = fs.batch(); q.docs.slice(i, i + 400).forEach(d => { if (d.data().teamEnabled == null) batch.update(d.ref, { teamEnabled: false, teamUids: [] }); }); await batch.commit();
      }
      await ref.update({ teamsVersion: 1 }); S.company.teamsVersion = 1; LS.set('company', S.company);
    }
    const changed = [{ p, list }, ...(target ? [target] : [])];
    const changes = changed.map(x => ({ ...x, data: { teamEnabled: true, teamUids: [...new Set(x.list.filter(a => !a.fin).map(a => a.uid))], affectations: x.list,
      ...(typeof QCollab !== 'undefined' ? { qcollab: QCollab.missionsToMap(x.list, new Date().toISOString().slice(0, 10)) } : {}) } }));   // Quality Collaboration : missions lues par les règles
    // Transaction : deux appareils ne peuvent pas remplacer silencieusement une affectation concurrente.
    await fs.runTransaction(async tx => {
      const current = await Promise.all(changes.map(x => tx.get(ref.collection('projects').doc(x.p.id))));
      current.forEach((d, i) => {
        if (!d.exists) throw new Error('Synchronisez ce projet avant de définir son équipe');
        if (JSON.stringify(d.data().affectations || []) !== JSON.stringify(changes[i].p.affectations || [])) throw new Error('Équipe modifiée sur un autre appareil. Synchronisez puis réessayez.');
      });
      changes.forEach(x => tx.update(ref.collection('projects').doc(x.p.id), x.data));
      tx.set(ref.collection('audit').doc(), { action, uid: who, pid: p.id, targetPid: target ? target.p.id : '', by: S.user.uid, byName: S.me.name || '', at: ts() });
    });
    for (const x of changes) { Object.assign(x.p, x.data); await DB.putRaw('projects', x.p); }
    await projectIds();
  }
  async function pull() {
    if (!S.ready) return { records: [], now: Date.now() };
    // Ne pas poursuivre les requêtes de tous les projets si Firestore refuse déjà la première.
    await refreshMembers(true);
    const since = LS.get('pullAt') || LS.get('pullAt.' + (S.user && S.user.uid)) || {}, out = [];   // 1.0.406 : reprise du point gardé à la déconnexion (même compte)
    await loadShared(true);
    const own = await withTimeout(projectIds(), 30000), shp = (S.shared || []).filter(x => x.status === 'actif' && canProject(x.pid)).map(x => x.pid);
    const pids = [...own, ...shp.filter(x => !own.includes(x))];
    const allMods = [...new Set([...Object.values(STORE_MOD), ...Object.values(KIND_MOD)])].filter(m => m !== '*');
    for (const pid of pids) for (const mod of allMods.filter(m => lvlFor(m, pid) >= 1)) {
      const key = pid + '/' + mod, qcr = mod === 'reception' && (qcState(pid) || {}).restricted, t = qcr ? 0 : (since[key] || 0);
      let q = projRef(pid).collection('m').doc(mod).collection('r');
      if (qcr) q = q.where('store', 'in', ['dsmodeles', 'dsdossiers']);   // jours de réception : par qualityRows (zones autorisées)
      if (t) q = q.where('srv', '>', firebase.firestore.Timestamp.fromMillis(t));
      let snap; try { snap = await withTimeout(q.get(), 45000); }
      catch (e) { if (sharedOf(pid) && e.code === 'permission-denied') { console.warn('projet partagé retiré', pid); continue; } throw e; }
      let mx = t;
      snap.forEach(d => { const x = d.data(); const s = x.srv ? x.srv.toMillis() : 0; if (s > mx) mx = s;
        if (x.deleted) out.push({ _store: x.store, id: x.id, projectId: x.projectId, kind: x.kind, _deleted: true, updatedAt: x.updatedAt });
        else { try { out.push({ ...JSON.parse(x.data), ...(x.store === 'projects' ? (S.projectTeams || {})[x.id] || {} : {}), _store: x.store, ...(x.store === 'receptions' ? { _raw: x.data } : {}) }); } catch (e) {} } });
      since[key] = mx;
    }
    // le repère n'est enregistré qu'après l'écriture réussie des données dans le téléphone (commitPull),
    // sinon des enregistrements reçus mais non sauvegardés seraient sautés à la synchro suivante
    return { records: out, now: Date.now(), commit: () => LS.set('pullAt', since) };
  }
  function resetPull() { LS.del('pullAt'); }

  // ---------- invitations ----------
  const newCode = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(8)), b => A[b % A.length]).join(''); };
  const apkLink = () => `https://github.com/abdessamadwanted-sudo/Chantierpro/releases/download/siteteam-v${APP_VERSION.startsWith('__') ? '1.0.1' : APP_VERSION}/SiteTeam.apk`;
  async function createInvite(o) {
    const R = tmRoleOf(o.role), code = newCode();
    const inv = { cid: S.cid, companyName: S.company.name, name: o.name || '', role: R.k, service: R.s, perms: o.perms || R.perms, admin: !!o.admin, allProjects: !!o.allProjects, projects: o.allProjects ? [] : (o.projects || []),
      managerUid: isAdmin() ? (o.managerUid || null) : S.user.uid, zone: o.zone || '', orgType: orgType().k, used: false, status: 'valide', needsApproval: !isAdmin(), createdBy: S.user.uid, createdAt: ts(),
      expiresAt: firebase.firestore.Timestamp.fromMillis(Date.now() + 7 * 864e5) };
    // Quality Collaboration : simple proposition de mission (rôle + zones) ; elle n'accorde aucun droit par elle-même —
    // seul un administrateur l'applique ensuite au projet (affectations + qcollab, protégés par les règles).
    // 1.0.395 : sections refusées malgré le module (ex. Plans autorisés, Maquette refusée) et poste de l'organigramme à lier
    if (Array.isArray(o.deny) && o.deny.length) inv.deny = o.deny.filter(k => typeof k === 'string' && /^[a-z0-9_]{2,30}$/.test(k)).slice(0, 20);
    if (typeof o.node === 'string' && /^[\w-]{1,80}$/.test(o.node)) inv.node = o.node;
    if (o.qc && o.qc.pid && (o.projects || []).includes(o.qc.pid)) inv.qc = { pid: String(o.qc.pid), collab: String(o.qc.collab || ''), zones: (o.qc.zones || []).map(String).slice(0, 30) };
    await withTimeout(fs.collection('invites').doc(code).set(inv));
    return code;
  }
  // ---------- espace personnel Pro : inviter un collaborateur sur UN projet (au plus « Modifier », jamais admin) ----------
  async function collabFlow(p) {
    if (!isPerso()) return;
    const P = myPlan();
    if (P.k !== 'pro') return limitBox('Travailler à plusieurs sur un projet personnel est inclus dans le pack Pro.');
    let n = S.members.filter(m => m.role === 'collaborateur' && (m.projects || []).includes(p.id)).length;
    try { const q = await fs.collection('invites').where('cid', '==', S.cid).get(); n += q.docs.map(d => d.data()).filter(x => !x.used && (x.status || 'valide') === 'valide' && (x.projects || []).includes(p.id)).length; } catch (e) {}
    if (n >= 3) return alertBox('Ce projet a déjà 3 collaborateurs (ou codes en cours). Révoquez un code ou retirez un collaborateur.');
    const mods = (P.modules === '*' ? MODS.map(([m]) => m) : P.modules).filter(m => m !== 'equipe');
    const def = { projet: 1, plans: 1, reserves: 2, photos: 2, rapports: 1 };
    const r = await new Promise((resolve) => {
      const sh = sheet(`<div class="form tm-form"><p class="muted" style="margin:0;font-size:12.5px">La personne verra seulement « ${esc(p.name)} », avec les outils cochés. Elle ne pourra ni valider, ni administrer, ni voir vos autres projets.</p>
        <label>Nom (facultatif)<input data-f="name" placeholder="Ex : Youssef, chef d'équipe"></label>
        <div class="fld">Outils et niveau</div>${mods.map(m => `<label class="tm-pl"><span>${esc(MOD_LABEL(m))}</span><select data-cm="${m}"><option value="0">Aucun accès</option><option value="1" ${def[m] === 1 ? 'selected' : ''}>Voir</option><option value="2" ${def[m] === 2 ? 'selected' : ''}>Modifier</option></select></label>`).join('')}
        <div class="btnrow" style="padding:0"><button class="btn ghost" data-a="c">Annuler</button><button class="btn" data-a="ok">Créer le code</button></div></div>`, { title: 'Inviter un collaborateur' });
      sh.onClose = () => resolve(null);
      ($('[data-a=c]', sh.el)||{}).onclick = () => sh.close();
      ($('[data-a=ok]', sh.el)||{}).onclick = () => { const perms = Object.fromEntries(MODS.map(([m]) => [m, 0])); $$('[data-cm]', sh.el).forEach(x => { perms[x.dataset.cm] = Math.min(2, +x.value); });
        if (!perms.projet) perms.projet = 1; sh.onClose = null; sh.close(); resolve({ name: $('[data-f=name]', sh.el).value.trim(), perms }); };
    });
    if (!r) return;
    const ld = loading('Création du code…');
    try { const code = await createInvite({ name: r.name, role: 'collaborateur', perms: r.perms, admin: false, allProjects: false, projects: [p.id] }); ld.close();
      const v = await menu(`Code : ${code}`, [{ label: 'Envoyer par WhatsApp', icon: 'share', value: 'wa' }, { label: 'Copier le code', icon: 'file', value: 'cp' }, { label: 'Fermer', icon: 'check', value: 'ok' }]);
      if (v === 'wa') shareInvite(code, { name: r.name, role: 'collaborateur' }); if (v === 'cp') copyText(code); return code;
    } catch (e) { ld.close(); alertBox(errMsg(e) + (e.code === 'permission-denied' ? '\n\nLes règles Firestore v1.0.17 sont-elles publiées ?' : '')); }
  }
  function shareInvite(code, o, phone) {
    const R = tmRoleOf(o.role);
    const txt = `Bonjour${o.name ? ' ' + o.name : ''},\nRejoignez l'équipe *${S.company.name}* sur SiteTeam (${R.l}).\n\n1️⃣ Installez l'application : ${apkLink()}\n2️⃣ Créez votre compte\n3️⃣ « Rejoindre avec un code » → *${code}*\n(code valable 7 jours)`;
    const tel = String(phone || '').replace(/\D/g, '').replace(/^0/, '212');   // numéro de la personne (organigramme) : WhatsApp s'ouvre directement sur sa conversation
    openUrl('https://wa.me/' + tel + '?text=' + encodeURIComponent(txt));
  }
  // code d'accès créé depuis l'organigramme d'un projet : un poste, ce projet seulement (jamais administrateur)
  async function inviteFor({ name, role, pid }) {
    if (!canInvite()) { alertBox('Seuls les responsables autorisés (module Équipe) peuvent créer des codes d\'accès.'); return null; }
    if (!(await checkLimit('users'))) return null;
    const R = tmRoleOf(role), o = { name: name || '', role: R.k, perms: R.perms, admin: false, allProjects: false, projects: pid ? [pid] : [], managerUid: null, zone: '' };
    const on = MODS.filter(([m]) => (o.perms[m] || 0) > 0);
    if (!(await confirmBox(`${name || 'Nouveau'} — ${R.l} (${serviceOf(R.s).l})\nAccès : ce projet uniquement\nOutils (${on.length}) : ${on.map(([m, l]) => l.split(' (')[0]).join(', ')}`, 'Créer le code'))) return null;
    const ld = loading('Création du code…');
    try { const code = await createInvite(o); ld.close(); return { code, o }; } catch (e) { ld.close(); alertBox(errMsg(e)); return null; }
  }

  // ---------- partage externe (projet précis, accès limité) ----------
  async function createShare(p, o) {
    const code = newCode();
    const sh = { cid: S.cid, companyName: S.company.name, pid: p.id, projectName: p.name, entity: o.entity, label: o.label || '', contact: o.contact || '',
      scope: o.scope || '', ops: o.ops, dueDate: o.dueDate || '', used: false, createdBy: S.user.uid, createdByName: (S.me || {}).name || '', createdAt: ts(), responses: [] };
    await withTimeout(fs.collection('shares').doc(code).set(sh));
    return code;
  }
  function shareMsg(code, sh) {
    const opsTxt = [sh.ops.view && 'consulter', sh.ops.comment && 'répondre', sh.ops.download && 'télécharger'].filter(Boolean).join(', ');
    const txt = `Bonjour${sh.label ? ' ' + sh.label : ''},\n${S.company.name} vous donne un accès limité au projet *${sh.projectName}* sur SiteTeam (${shareEntityLabel(sh.entity)}).\n` +
      `Accès autorisé : ${opsTxt || '—'}${sh.scope ? `\nContenu partagé : ${sh.scope}` : ''}${sh.dueDate ? `\nJusqu'au : ${sh.dueDate}` : ''}\n\n` +
      `1️⃣ Installez l'application : ${apkLink()}\n2️⃣ Créez votre compte (ou connectez-vous avec le vôtre)\n3️⃣ Mon compte › « Accès externe reçu » → code *${code}*`;
    openUrl('https://wa.me/?text=' + encodeURIComponent(txt));
  }
  function shareForm(o = {}) {
    return new Promise((resolve) => {
      const ops0 = { view: true, comment: true, download: false, ...(o.ops || {}) };
      const s = sheet(`<div class="form tm-form">
        <label>Type d'intervenant<select data-f="entity">${SHARE_ENTITIES.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label>
        <label>Nom (entreprise / personne)<input data-f="label" value="${esc(o.label || '')}" placeholder="Ex : BET Structura"></label>
        <label>Téléphone / e-mail (optionnel)<input data-f="contact" value="${esc(o.contact || '')}"></label>
        <label>Contenu partagé (documents, lots…)<textarea data-f="scope" placeholder="Ex : Plans du lot gros œuvre, PV de réception du 3e étage">${esc(o.scope || '')}</textarea></label>
        <label>Date limite (optionnel)<input data-f="dueDate" type="date" value="${esc(o.dueDate || '')}"></label>
        <div class="fld">Opérations autorisées</div>
        <label class="tm-ck"><input type="checkbox" data-op="view"> Consulter le projet</label>
        <label class="tm-ck"><input type="checkbox" data-op="comment"> Répondre / commenter</label>
        <label class="tm-ck"><input type="checkbox" data-op="download"> Télécharger les fichiers</label>
        <p style="font-size:12.5px;color:var(--muted)">L'intervenant garde son propre compte SiteTeam : il ne devient pas membre de votre entreprise et ne voit que ce projet, selon ce qui est coché ici.</p>
        <div class="btnrow" style="padding:0"><button class="btn ghost" data-a="c">Annuler</button><button class="btn" data-a="ok">Créer le partage</button></div></div>`,
        { title: 'Partager avec un intervenant externe' });
      s.onClose = () => resolve(null);
      const E = s.el, f = (k) => $(`[data-f=${k}]`, E);
      f('entity').value = o.entity || 'entreprise';
      $$('[data-op]', E).forEach(c => c.checked = !!ops0[c.dataset.op]);
      ($('[data-a=c]', E)||{}).onclick = () => s.close();
      ($('[data-a=ok]', E)||{}).onclick = () => {
        const out = { entity: f('entity').value, label: f('label').value.trim(), contact: f('contact').value.trim(), scope: f('scope').value.trim(), dueDate: f('dueDate').value,
          ops: Object.fromEntries($$('[data-op]', E).map(c => [c.dataset.op, c.checked])) };
        if (!out.label) return alertBox('Indiquez le nom de l\'entreprise ou de la personne.');
        s.onClose = null; s.close(); resolve(out);
      };
    });
  }
  async function shareFlow(p) {
    if (!myPlan().shares) { await limitBox('Le partage avec d\'autres organisations (groupements, intervenants externes) est inclus dans le pack Enterprise.'); return null; }
    const o = await shareForm();
    if (!o) return null;
    const ld = loading('Création du partage…');
    try {
      const code = await createShare(p, o); ld.close();
      const v = await menu(`Code : ${code}`, [{ label: 'Envoyer par WhatsApp', icon: 'share', value: 'wa' }, { label: 'Copier le code', icon: 'file', value: 'cp' }, { label: 'Fermer', icon: 'check', value: 'ok' }]);
      if (v === 'wa') shareMsg(code, { ...o, projectName: p.name });
      if (v === 'cp') copyText(code);
      return code;
    } catch (e) { ld.close(); alertBox(errMsg(e)); return null; }
  }
  async function projectShares(pid) {
    try { const q = await fs.collection('shares').where('cid', '==', S.cid).where('pid', '==', pid).get(); return q.docs.map(d => ({ code: d.id, ...d.data() })); }
    catch (e) { console.warn('shares', e); return []; }
  }
  async function revokeShare(code) {
    if (!await confirmBox('Révoquer ce partage ? L\'intervenant externe perdra l\'accès.', 'Révoquer')) return false;
    await fs.collection('shares').doc(code).delete(); toast('Partage révoqué ✓'); return true;
  }
  function viewShareLog(x) {
    sheet(`<div class="tm-box"><b>${esc(x.label || shareEntityLabel(x.entity))}</b><small>${esc(shareEntityLabel(x.entity))}${x.contact ? ' · ' + esc(x.contact) : ''}</small></div>
      ${x.scope ? `<div class="tm-box"><b>Contenu partagé</b><p>${esc(x.scope)}</p></div>` : ''}
      <div class="tm-box"><b>Réponses / journal</b>${(x.responses || []).length ? (x.responses || []).map(r => `<p style="margin:6px 0"><b>${esc(r.byName || '?')}</b> — ${esc(r.text)}</p>`).join('') : '<p>Aucune réponse pour l\'instant.</p>'}</div>`,
      { title: 'Journal du partage' });
  }
  async function openProjectShares(p) {
    if (!isAdmin() && lvl('equipe') < 3) return alertBox('Droit insuffisant pour gérer le partage externe (niveau « Valider » sur Équipe du projet requis).');
    const s = sheet('<div class="shr-wrap"></div>', { title: 'Intervenants externes' });
    const wrap = $('.shr-wrap', s.el);
    const draw = async () => {
      const L = await projectShares(p.id);
      wrap.innerHTML = `<p style="font-size:13px;color:var(--muted);margin:0 0 10px">Donnez un accès limité et journalisé à ce projet à une entreprise ou personne externe (maître d'ouvrage, BET, sous-traitant…), sans l'ajouter à votre entreprise.</p>
        <button class="btn" data-a="add">${icon('plus')} Partager avec un intervenant</button>
        <div class="list" style="margin-top:12px">${L.map(x => `<div class="tm-inv" data-code="${esc(x.code)}"><b class="tm-code">${esc(x.code)}</b><span class="grow">${esc(x.label || shareEntityLabel(x.entity))}
          <small>${esc(shareEntityLabel(x.entity))}${x.dueDate ? ' · jusqu\'au ' + esc(x.dueDate) : ''}${x.used ? ' · utilisé par ' + esc(x.usedByName || '?') : ' · pas encore utilisé'}${(x.responses || []).length ? ' · ' + x.responses.length + ' réponse(s)' : ''}</small></span>
          <button class="iconbtn sm" data-sh="${esc(x.code)}">${icon('share')}</button><button class="iconbtn sm" data-del="${esc(x.code)}">${icon('trash')}</button></div>`).join('') || '<div class="empty">Aucun partage externe pour ce projet.</div>'}</div>`;
      ($('[data-a=add]', wrap)||{}).onclick = async () => { if (await shareFlow(p)) draw(); };
      $$('[data-sh]', wrap).forEach(b => b.onclick = () => { const x = L.find(i => i.code === b.dataset.sh); if (x) shareMsg(x.code, x); });
      $$('[data-del]', wrap).forEach(b => b.onclick = async () => { if (await revokeShare(b.dataset.del)) draw(); });
      $$('[data-code]', wrap).forEach(r => r.onclick = (e) => { if (e.target.closest('[data-sh],[data-del]')) return; const x = L.find(i => i.code === r.dataset.code); if (x) viewShareLog(x); });
    };
    await draw();
  }

  // ---------- accès externe reçu (soi-même intervenant sur le projet d'une autre entreprise) ----------
  async function claimShare() {
    const r = await formSheet('Accès externe reçu', [{ name: 'code', label: 'Code reçu (WhatsApp, e-mail…)', placeholder: 'Ex : AB3K9XYZ' }], { okLabel: 'Accéder' });
    if (!r || !r.code) return;
    const code = r.code.trim().toUpperCase();
    const ld = loading('Vérification…');
    let d; try { d = await withTimeout(fs.collection('shares').doc(code).get()); } catch (e) { ld.close(); return alertBox(errMsg(e)); }
    if (!d.exists) { ld.close(); return alertBox('Code introuvable.'); }
    const sh = d.data();
    if (sh.used && sh.usedBy !== S.user.uid) { ld.close(); return alertBox('Ce code a déjà été utilisé par quelqu\'un d\'autre.'); }
    try {
      if (!sh.used) { await fs.collection('shares').doc(code).update({ used: true, usedBy: S.user.uid, usedByName: (S.me || {}).name || S.user.email || '', usedAt: ts() }); sh.used = true; sh.usedBy = S.user.uid; }
      ld.close(); viewSharedAccess(code, sh);
    } catch (e) { ld.close(); alertBox(errMsg(e)); }
  }
  async function myShares() {
    try { const q = await fs.collection('shares').where('usedBy', '==', S.user.uid).get(); return q.docs.map(d => ({ code: d.id, ...d.data() })); }
    catch (e) { console.warn('myShares', e); return []; }
  }
  function viewSharedAccess(code, sh) {
    const opsTxt = [sh.ops.view && 'Consulter', sh.ops.comment && 'Répondre', sh.ops.download && 'Télécharger'].filter(Boolean).join(' · ');
    const s = sheet('<div class="shr-wrap"></div>', { title: sh.projectName || 'Projet partagé' });
    const wrap = $('.shr-wrap', s.el);
    const draw = () => {
      wrap.innerHTML = `<div class="tm-box"><b>${esc(sh.companyName || '')}</b><small>${esc(sh.projectName || '')} · ${esc(shareEntityLabel(sh.entity))}</small>
          <small>Opérations autorisées : ${opsTxt || '—'}</small>${sh.dueDate ? `<small>Jusqu'au ${esc(sh.dueDate)}</small>` : ''}</div>
        ${sh.scope ? `<div class="tm-box"><b>Contenu partagé</b><p>${esc(sh.scope)}</p></div>` : ''}
        <div class="tm-box"><b>Échanges</b>${(sh.responses || []).length ? sh.responses.map(r => `<p style="margin:6px 0"><b>${esc(r.byName || '?')}</b> — ${esc(r.text)}</p>`).join('') : '<p>Aucun échange pour l\'instant.</p>'}</div>
        ${sh.ops.comment ? `<div class="form"><label>Votre réponse<textarea data-reply placeholder="Écrire une réponse, un avis, une réserve…"></textarea></label><button class="btn" data-a="send">${icon('check')} Envoyer</button></div>`
          : '<p style="font-size:12.5px;color:var(--muted)">Vous ne pouvez que consulter ce projet (réponse non autorisée).</p>'}`;
      const send = $('[data-a=send]', wrap); if (send) send.onclick = async () => {
        const t = $('[data-reply]', wrap).value.trim(); if (!t) return;
        const entry = { byName: (S.me || {}).name || S.user.email || '', text: t, at: Date.now() };
        try { await fs.collection('shares').doc(code).update({ responses: firebase.firestore.FieldValue.arrayUnion(entry) }); sh.responses = [...(sh.responses || []), entry]; draw(); toast('Envoyé ✓'); }
        catch (e) { alertBox(errMsg(e)); }
      };
    };
    draw();
  }

  // ---------- projet multi-organisations : partenaires, groupement (JV), historique ----------
  const PMODS = () => MODS.filter(([k]) => k !== 'projet' && k !== 'equipe');
  const modsTxt = (m) => { const L = PMODS().filter(([k]) => (m || {})[k] > 0).map(([k, l]) => `${l.split(' (')[0].split(' / ')[0]} : ${m[k] >= 2 ? 'modifier' : 'voir'}`); return L.length ? L.join(' · ') : 'aucun module'; };
  function partnerForm(o = {}) {
    return new Promise((resolve) => {
      const M = { ...(o.mods || PARTNER_DEF[o.role || 'bet'] || {}) };
      const s = sheet(`<div class="form tm-form st-pform">
        <label>Rôle de l'organisation dans le projet<select data-f="role">${PARTNER_ROLES.map(([k, l]) => `<option value="${k}" ${k === (o.role || 'bet') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        ${o.edit ? '' : `<label>Nom de l'organisation (pour vous retrouver)<input data-f="label" value="${esc(o.label || '')}" placeholder="Ex : BET Structures Atlas"></label>`}
        <div class="fld">Ce qu'elle voit dans ce projet <small class="muted">(au plus « Modifier » ; elle ne voit jamais votre équipe ni vos autres projets)</small></div>
        <div class="st-pmods">${PMODS().map(([k, l]) => `<label class="tm-pl"><span>${esc(l)}</span><select data-pm="${k}">${['Aucun accès', 'Voir', 'Modifier'].map((x, i) => `<option value="${i}" ${(+M[k] || 0) === i ? 'selected' : ''}>${x}</option>`).join('')}</select></label>`).join('')}</div>
        <div class="btnrow" style="padding:0"><button class="btn ghost" data-a="c">Annuler</button><button class="btn" data-a="ok">${o.edit ? 'Enregistrer' : 'Créer le code'}</button></div></div>`, { title: o.edit ? `Accès · ${o.orgName || ''}` : 'Inviter une organisation' });
      s.onClose = () => resolve(null);
      const role = $('[data-f=role]', s.el);
      role.onchange = () => { const D = PARTNER_DEF[role.value] || {}; $$('[data-pm]', s.el).forEach(x => { x.value = String(D[x.dataset.pm] || 0); }); };
      ($('[data-a=c]', s.el)||{}).onclick = () => s.close();
      ($('[data-a=ok]', s.el)||{}).onclick = () => {
        const mods = { projet: 1 }; $$('[data-pm]', s.el).forEach(x => { const v = Math.min(2, +x.value || 0); if (v) mods[x.dataset.pm] = v; });
        if (Object.keys(mods).length < 2) return alertBox('Choisissez au moins un module à partager.');
        const lb = $('[data-f=label]', s.el); s.onClose = null; s.close(); resolve({ role: role.value, label: lb ? lb.value.trim() : '', mods });
      };
    });
  }
  async function partnerInvite(p, jv) {
    const sh = sharedOf(p.id), mand = !!(sh && jv && jv.mand === S.cid && isAdmin());
    if (!sh && !myPlan().shares) { await limitBox('Inviter d\'autres organisations dans un projet (BET, maître d\'ouvrage, groupement…) est inclus dans le pack Enterprise.'); return null; }
    const o = await partnerForm(); if (!o) return null;
    const code = newCode(), ld = loading('Création du code…');
    try {
      await withTimeout(fs.collection('invites').doc(code).set({ kind: 'partner', cid: sh ? sh.cid : S.cid, pid: p.id, pname: p.name || '', ownerName: sh ? (sh.ownerName || '') : (S.company.name || ''),
        prole: o.role, label: o.label, mods: o.mods, used: false, status: 'valide', needsApproval: false, createdBy: S.user.uid, createdByName: (S.me || {}).name || '', viaMand: mand,
        createdAt: ts(), expiresAt: firebase.firestore.Timestamp.fromMillis(Date.now() + 14 * 864e5) }));
      ld.close();
      const txt = `Bonjour${o.label ? ' ' + o.label : ''},\nVotre organisation est invitée sur le projet *${p.name || ''}* (${partnerRoleLabel(o.role)}) dans SiteTeam.\n\n1️⃣ Ouvrez SiteTeam dans l'espace de votre organisation (administrateur)\n2️⃣ Changer d'espace › Rejoindre avec un code : *${code}*\n\nAccès : ${modsTxt(o.mods)}. Code valable 14 jours, une seule fois.`;
      const v = await menu(`Code partenaire : ${code}`, [{ label: 'Envoyer par WhatsApp', icon: 'share', value: 'wa' }, { label: 'Copier le code', icon: 'file', value: 'cp' }, { label: 'Fermer', icon: 'check', value: 'ok' }]);
      if (v === 'wa') openUrl('https://wa.me/?text=' + encodeURIComponent(txt)); if (v === 'cp') copyText(code);
      return code;
    } catch (e) { ld.close(); alertBox(errMsg(e)); return null; }
  }
  // l'administrateur d'une organisation accepte l'invitation : son organisation devient partenaire du projet (ses données restent chez elle)
  async function joinPartner(code, I) {
    if (!S.ready || !S.cid || !S.company) return alertBox('Ce code invite une organisation sur un projet.\nCréez ou ouvrez d\'abord l\'espace de votre organisation, puis entrez le code.');
    if (I.cid === S.cid) return alertBox('Ce projet appartient déjà à « ' + S.company.name + ' ».');
    if (!isAdmin()) return alertBox(`Seul un administrateur de « ${S.company.name} » peut accepter cette invitation.`);
    if (sharedOf(I.pid)) return alertBox('Votre organisation participe déjà à ce projet.');
    const ok = await new Promise((resolve) => {
      const sh = sheet(`<div class="tm-box"><b>${esc(I.pname || 'Projet')}</b><small>Projet de « ${esc(I.ownerName || '')} »</small><small>Rôle de « ${esc(S.company.name)} » : <b>${esc(partnerRoleLabel(I.prole))}</b></small></div>
        <div class="tm-box"><b>Accès accordé</b><p>${esc(modsTxt(I.mods))}</p></div>
        <p class="muted" style="font-size:12.5px">Vos membres verront ce projet dans « ${esc(S.company.name)} », selon leurs propres droits. Votre équipe, votre organigramme et vos autres projets restent privés.</p>
        <div class="btnrow" style="padding:0"><button class="btn ghost" data-a="no">Annuler</button><button class="btn" data-a="pj-ok">Rejoindre le projet</button></div>`, { title: 'Projet partenaire' });
      sh.onClose = () => resolve(false);
      ($('[data-a=no]', sh.el)||{}).onclick = () => sh.close();
      ($('[data-a=pj-ok]', sh.el)||{}).onclick = () => { sh.onClose = null; sh.close(); resolve(true); };
    });
    if (!ok) return null;
    const ld = loading('Connexion au projet…');
    try {
      const b = fs.batch(), uid = S.user.uid;
      b.set(fs.collection('companies').doc(I.cid).collection('projects').doc(I.pid).collection('partners').doc(S.cid), { orgName: S.company.name || '', orgType: orgType().k, role: I.prole, mods: I.mods, status: 'actif', svc: autoSvcForRole(I.prole), code, by: uid, byName: (S.me || {}).name || '', at: ts() });
      b.set(fs.collection('companies').doc(S.cid).collection('shared').doc(I.pid), { cid: I.cid, ownerName: I.ownerName || '', name: I.pname || '', role: I.prole, mods: I.mods, status: 'actif', at: ts() });
      b.update(fs.collection('invites').doc(code), { used: true, usedBy: uid, usedAt: ts() });
      await withTimeout(b.commit());
      await loadShared(); ld.close(); toast(`Projet « ${I.pname || ''} » ajouté ✓`);
      try { if (typeof Sync !== 'undefined' && Sync.enabled && Sync.enabled()) { resetPullFor(I.pid); await Sync.run({ quiet: true }); } } catch (e) {}
      try { App.project = null; renderHome(); } catch (e) {}
      return I.pid;
    } catch (e) { ld.close(); alertBox(errMsg(e)); return null; }
  }
  function resetPullFor(pid) { const since = LS.get('pullAt', {}); Object.keys(since).filter(k => k.startsWith(pid + '/')).forEach(k => delete since[k]); LS.set('pullAt', since); }
  async function openPartners(p, root) {
    if (!S.ready && root) { root.innerHTML = '<div class="empty">Les organisations partenaires sont disponibles avec un compte SiteTeam.</div>'; return; }
    if (!S.ready) return alertBox('Connectez-vous à SiteTeam pour partager un projet avec d\'autres organisations.');
    const sh0 = sharedOf(p.id), ownerCid = sh0 ? sh0.cid : S.cid, ref = projRef(p.id);
    let s = null, wrap;
    if (root) { root.innerHTML = `<div class="pagehead"><h2>Organisations du projet</h2><p>Titulaire, partenaires et groupement</p></div><div class="st-pt" style="padding:0 16px 24px"><div class="empty">Chargement…</div></div>`; wrap = $('.st-pt', root); }
    else { s = sheet('<div class="st-pt"><div class="empty">Chargement…</div></div>', { title: 'Organisations du projet' }); wrap = $('.st-pt', s.el); }
    const draw = async () => {
      let L = [], jv = null;
      try { const [q, d] = await withTimeout(Promise.all([ref.collection('partners').get(), ref.get().catch(() => null)]), 15000); L = q.docs.map(x => ({ o: x.id, ...x.data() })); jv = (d && d.exists && d.data().jv) || null; }
      catch (e) { wrap.innerHTML = `<div class="empty">${esc(errMsg(e))}<br>Connexion internet nécessaire.</div>`; return; }
      const owner = !sh0 && isAdmin(), mand = !!(sh0 && jv && jv.mand === S.cid && isAdmin()), canManage = owner || mand;
      const ownerName = sh0 ? (sh0.ownerName || 'Titulaire') : (S.company.name || '');
      const nameOf = (cid) => cid === ownerCid ? ownerName : ((L.find(x => x.o === cid) || {}).orgName || '?');
      wrap.innerHTML = `<p class="muted" style="font-size:12.5px;margin:0 0 10px">Chaque organisation garde ses données privées (équipe, organigramme, autres projets). Ici, elle voit seulement les modules accordés sur ce projet.</p>
        <div class="tm-box st-jv"><b>🤝 Groupement d'entreprises (JV)</b>${jv && jv.name ? `<p><b>${esc(jv.name)}</b><br>Mandataire : ${esc(nameOf(jv.mand))}</p>` : '<p>Aucun groupement déclaré pour ce projet.</p>'}
          ${owner ? `<div class="btnrow" style="padding:0"><button class="btn ghost small" data-a="jv">${jv && jv.name ? 'Modifier le groupement' : 'Déclarer un groupement'}</button></div>` : ''}</div>
        <div class="section-label">Organisations (${L.length + 1})</div>
        <div class="list">
          <div class="tm-inv"><span class="grow"><b>${esc(ownerName)}${!sh0 ? ' (vous)' : ''}</b><small>👑 Titulaire du projet${jv && jv.mand === ownerCid ? ' · Mandataire' : ''}</small></span></div>
          ${L.map(x => `<div class="tm-inv" data-o="${esc(x.o)}"><span class="grow"><b>${esc(x.orgName || '?')}${x.o === S.cid ? ' (vous)' : ''}</b><small>${esc(partnerRoleLabel(x.role))}${x.svc && flag('svclink') ? ' · 🔗 ' + esc((TM_SERVICES.find(z => z.k === x.svc) || {}).l || x.svc) : ''}${jv && jv.mand === x.o ? ' · Mandataire' : ''}${x.status !== 'actif' ? ' · suspendu' : ''}</small><small>${esc(modsTxt(x.mods))}</small></span>${canManage ? icon('more') : ''}</div>`).join('')}
        </div>
        ${canManage ? `<button class="btn" data-a="inv" style="margin-top:12px">${icon('plus')} Inviter une organisation</button>` : ''}
        ${sh0 && isAdmin() ? `<button class="btn ghost danger" data-a="leave" style="margin-top:12px">Quitter ce projet</button>` : ''}
        ${!canManage && !isAdmin() ? '<small class="muted">Seul un administrateur gère les organisations du projet.</small>' : ''}`;
      const inv = $('[data-a=inv]', wrap); if (inv) inv.onclick = async () => { if (await partnerInvite(p, jv)) draw(); };
      const jb = $('[data-a=jv]', wrap); if (jb) jb.onclick = async () => {
        const opts = [{ value: ownerCid, label: ownerName + ' (titulaire)' }, ...L.map(x => ({ value: x.o, label: `${x.orgName || '?'} · ${partnerRoleLabel(x.role)}` }))];
        const r = await formSheet('Groupement d\'entreprises (JV)', [{ name: 'name', label: 'Nom du groupement', value: (jv && jv.name) || '', placeholder: 'Ex : Groupement Atlas – Sahara' },
          { name: 'mand', label: 'Mandataire (entreprise chef de file)', type: 'select', options: opts, value: (jv && jv.mand) || ownerCid }], { danger: jv && jv.name ? 'Supprimer le groupement' : null });
        if (!r) return;
        try { await withTimeout(ref.set({ jv: r.__danger ? { name: '', mand: '' } : { name: r.name || 'Groupement', mand: r.mand || ownerCid } }, { merge: true })); toast('Groupement enregistré ✓'); draw(); } catch (e) { alertBox(errMsg(e)); }
      };
      $$('[data-o]', wrap).forEach(row => row.onclick = async () => {
        if (!canManage) return; const x = L.find(i => i.o === row.dataset.o); if (!x || x.o === S.cid) return;
        const v = await menu(x.orgName || 'Organisation', [{ label: 'Modifier les accès', icon: 'edit', value: 'ed' }, ...(flag('svclink') ? [{ label: 'Lier à un service interne…', icon: 'layers', value: 'svc' }] : []), { label: x.status === 'actif' ? 'Suspendre l\'accès' : 'Rétablir l\'accès', icon: 'close', value: 'st' }, { label: 'Retirer du projet', icon: 'trash', danger: true, value: 'rm' }]);
        try {
          if (v === 'ed') { const o = await partnerForm({ ...x, edit: true }); if (o) { await withTimeout(ref.collection('partners').doc(x.o).update({ role: o.role, mods: o.mods })); toast('Accès mis à jour ✓'); } }
          if (v === 'svc') { const g = await menu('Service interne lié à « ' + (x.orgName || 'cet intervenant') + ' »', [{ label: '— aucun (liaison manuelle) —', value: '-' }, ...companyServices().filter(z => z.k !== 'externe').map(z => ({ label: z.l, swatch: z.c, value: z.k, checked: z.k === x.svc }))]); if (g) { await withTimeout(ref.collection('partners').doc(x.o).update({ svc: g === '-' ? '' : g })); toast('Liaison enregistrée ✓ — les plans, RFI, visas et tâches du service sont partagés ; RH, prix et finances restent privés'); } }
          if (v === 'st') { await withTimeout(ref.collection('partners').doc(x.o).update({ status: x.status === 'actif' ? 'suspendu' : 'actif' })); }
          if (v === 'rm' && await confirmBox(`Retirer « ${x.orgName} » du projet ? Elle perd l'accès tout de suite. L'historique reste.`, 'Retirer')) await withTimeout(ref.collection('partners').doc(x.o).delete());
          if (v) draw();
        } catch (e) { alertBox(errMsg(e)); }
      });
      const lv = $('[data-a=leave]', wrap); if (lv) lv.onclick = async () => {
        if (!await confirmBox(`« ${S.company.name} » quitte le projet « ${p.name || ''} » ? Vos membres n'y auront plus accès.`, 'Quitter')) return;
        try { await withTimeout(ref.collection('partners').doc(S.cid).delete()); await withTimeout(fs.collection('companies').doc(S.cid).collection('shared').doc(p.id).delete()); await loadShared(); if (s) s.close(); toast('Projet quitté'); try { App.project = null; renderHome(); } catch (e) {} }
        catch (e) { alertBox(errMsg(e)); }
      };
    };
    await draw();
  }
  // ---------- historique du projet (qui a fait quoi, quand, dans quelle organisation) ----------
  const ACT = { ajout: ['Ajout', '#22c55e'], modif: ['Modification', '#3b82f6'], suppr: ['Suppression', '#ef4444'], pv_soumis: ['PV soumis', '#f59e0b'], pv_valide: ['PV validé', '#22c55e'], pv_refuse: ['PV refusé', '#ef4444'] };
  async function renderHistory(root) {
    const p = App.project;
    root.innerHTML = `<div class="pagehead"><h2>Historique</h2><p>Qui a ajouté, modifié ou supprimé — et quand</p></div><div class="st-hist"><div class="empty">Chargement…</div></div>`;
    const box = $('.st-hist', root);
    if (!S.ready) { box.innerHTML = '<div class="empty">L\'historique partagé est disponible avec un compte SiteTeam.</div>'; return; }
    let L = [];
    try { const q = await withTimeout(projRef(p.id).collection('audit').orderBy('srv', 'desc').limit(200).get(), 15000); L = q.docs.map(d => d.data()); }
    catch (e) { box.innerHTML = `<div class="empty">${esc(errMsg(e))}<br>Connexion internet nécessaire pour l'historique.</div>`; return; }
    let f = 'all';
    const draw = () => {
      const R = L.filter(x => f === 'all' || (f === 'me' ? x.org === S.cid : x.org !== S.cid));
      let day = '';
      box.innerHTML = `<div class="st-hf">${[['all', 'Tout'], ['me', 'Mon organisation'], ['ext', 'Autres organisations']].map(([k, l]) => `<button data-hf="${k}" class="${f === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        ${R.length ? R.map(x => { const d = x.srv && x.srv.toDate ? x.srv.toDate() : new Date(), dl = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }), a = ACT[x.act] || ACT.modif;
          const head = dl !== day ? `<div class="section-label">${esc(dl)}</div>` : ''; day = dl;
          return `${head}<div class="st-hrow"><span class="st-state" style="--c:${a[1]}">${a[0]}</span><div class="grow"><b>${esc(AUD_STORE[x.store] || x.store || '')}${x.t ? ' · ' + esc(x.t) : ''}</b><small>${esc(x.byName || '?')} · ${esc(x.orgName || '')} · ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</small></div></div>`; }).join('')
        : '<div class="empty">Aucune opération enregistrée pour l\'instant.<br>Les ajouts et modifications apparaissent ici après la synchronisation.</div>'}`;
      $$('[data-hf]', box).forEach(b => b.onclick = () => { f = b.dataset.hf; draw(); });
    };
    draw();
  }

  // ---------- page « Mon entreprise » ----------
  async function openCompany(tab = 'org') {
    const membership = tab === 'membership';
    if (!S.ready || membership && !canInvite()) return;
    if (membership) tab = 'mem';
    const el = document.createElement('div'); el.className = 'fullpage tm-page';
    document.body.appendChild(el);
    const unBack = pushBack(() => el.remove());
    const projects = (await DB.all('projects')).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    const pname = (id) => (projects.find(p => p.id === id) || {}).name || '?';
    // espace personnel : ni organigramme, ni membres, ni codes — profil professionnel, abonnement, paramètres, compte
    const perso = isPerso(), collab = isCollab();
    let orgMode = 'tree', memberStatus = 'all', drawSequence = 0;
    const openedCompany = S.cid, openedUser = S.user.uid;
    if (perso && ['org', 'mem', 'inv'].includes(tab)) tab = 'prof';
    if (collab) tab = 'me';
    const draw = async () => {
      if (!el.isConnected || S.cid !== openedCompany || S.user?.uid !== openedUser) return;
      const renderId = ++drawSequence;
      if (membership && !canInvite()) { unBack(); el.remove(); return; }
      el.classList.toggle('crystal-memberships', membership);
      const M = S.members, byUid = Object.fromEntries(M.map(m => [m.uid, m]));
      // v1.0.3xx : « Mon abonnement » existait seulement pour l'espace personnel (Basic/Pro) — demande du propriétaire
      // (21/11/2026) : une Organisation (kind « org » : Basic/Business/Enterprise, l'assistant stepOrg/stepSvcs) doit
      // pouvoir, de la même façon, voir son pack actuel et demander/activer un pack supérieur depuis l'application —
      // pas seulement par code pack ou par le panneau d'administration. Réservé à l'administrateur de l'organisation
      // (c'est son abonnement, pas celui d'un membre) ; volontairement PAS ajouté pour une Entreprise « Pro Service
      // autonome » (kind « entreprise », point 17) — son modèle est différent (un service débloqué à la fois,
      // svcKeys/allSvc), pas un pack global unique à faire monter de gamme.
      const isRealOrg = (S.company || {}).kind === 'org';
      const organizationTabs = collab ? [['me', 'Mon compte']] : perso ? [['prof', 'Mon profil'], ['abo', 'Mon abonnement'], ['set', 'Paramètres'], ['me', 'Mon compte']]
        : [['org', 'Organigramme'], ['mem', 'Membres'], ...(canInvite() ? [['inv', 'Codes d\'accès']] : []), ...(isAdmin() && isRealOrg ? [['abo', 'Mon abonnement']] : []), ...(isAdmin() ? [['set', 'Réglages']] : []), ['me', 'Mon compte']];
      const tabs = membership
        ? [['mem', 'Membres'], ['inv', 'Invitations'], ['permissions', 'Permissions'],
          ...(isAdmin() ? [[isRealOrg ? 'abo' : 'set', 'Abonnement']] : [])]
        : organizationTabs;
      el.innerHTML = `<div class="topbar dark"><button class="iconbtn" data-a="x">${icon('back')}</button><h1 style="flex:1;font-size:17px">${perso ? 'Mon espace personnel' : esc(S.company.name)}</h1>
          ${canInvite() ? `<button class="btn small" data-a="invite" style="flex:none">${icon('plus')} Inviter</button>` : ''}</div>
        <div class="tm-tabs">${tabs.map(([k, l]) => `<button data-t="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="tm-body"></div>`;
      ($('[data-a=x]', el)||{}).onclick = () => { unBack(); el.remove(); };
      $$('[data-t]', el).forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
      const inv = $('[data-a=invite]', el); if (inv) inv.onclick = () => inviteFlow().then(c => { if (c) { tab = 'inv'; draw(); } });
      $$('[data-addsvc]', el).forEach(b => b.onclick = (e) => { e.stopPropagation(); inviteFlow(b.dataset.addsvc).then(c => { if (c) { tab = 'inv'; draw(); } }); });   // v1.0.93 : ajouter une personne directement dans un service
      const body = $('.tm-body', el);
      const av = (m) => `<span class="tm-av" style="background:${serviceOf(m.service).c}">${esc(String(m.name || m.email || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase())}</span>`;
      const card = (m, withService = false) => { const sv = serviceOf(m.service || tmRoleOf(m.role).s), reports = M.filter(x => x.managerUid === m.uid).length;
        return `<button class="tm-mem tm-orgcard" data-uid="${m.uid}" data-search="${esc(`${m.name || ''} ${m.email || ''} ${tmRoleOf(m.role).l} ${sv.l} ${m.zone || ''}`.toLowerCase())}">${av(m)}<span class="grow"><b>${esc(m.name || m.email)}</b><small>${esc([m.role, ...(m.postes || [])].map(k => tmRoleOf(k).l).join(' + '))}${m.zone ? ' · ' + esc(m.zone) : ''}</small>${withService ? `<em style="--c:${sv.c}">${esc(sv.l)}</em>` : ''}</span>${reports ? `<i class="tm-reports" title="${reports} personne(s) sous sa responsabilité">${reports}</i>` : ''}${m.admin ? '<i class="tm-admin">Admin</i>' : ''}${m.uid === S.user.uid ? '<i class="tm-me">moi</i>' : ''}</button>`; };
      if (tab === 'org') {
        const rIdx = (m) => (tmRoleOf(m.role).rank || 9) * 1000 + TM_ROLES.findIndex(r => r.k === m.role);
        const tree = (list, withService = false) => { const seen = new Set(), ids = new Set(list.map(x => x.uid));
          const branch = (parent, depth) => list.filter(m => !seen.has(m.uid) && (m.managerUid || null) === parent).sort((a, b) => rIdx(a) - rIdx(b)).map(m => { seen.add(m.uid); return `<div class="tm-node" style="--d:${Math.min(depth, 8)}">${card(m, withService)}</div>${branch(m.uid, depth + 1)}`; }).join('');
          let html = list.filter(m => !m.managerUid || m.managerUid === m.uid || !ids.has(m.managerUid)).sort((a, b) => rIdx(a) - rIdx(b)).map(m => { if (seen.has(m.uid)) return ''; seen.add(m.uid); return `<div class="tm-node" style="--d:0">${card(m, withService)}</div>${branch(m.uid, 1)}`; }).join('');
          // Données anciennes avec boucle de responsables : personne ne disparaît de l'organigramme.
          html += list.filter(m => !seen.has(m.uid)).sort((a, b) => rIdx(a) - rIdx(b)).map(m => { seen.add(m.uid); return `<div class="tm-node" style="--d:0">${card(m, withService)}</div>${branch(m.uid, 1)}`; }).join(''); return html;
        };
        const canPostes = isAdmin() || lvl('equipe') >= 4;
        const svcUsed = companyServices().filter(s => M.some(m => (m.service || tmRoleOf(m.role).s) === s.k));
        const nPostes = new Set(M.flatMap(m => [m.role, ...(m.postes || [])]).filter(Boolean)).size;
        const toolbar = `<div class="tm-orghead"><div class="tm-orgstats"><div><b>${M.length}</b><small>Membres</small></div><div><b>${svcUsed.length}</b><small>Services</small></div><div><b>${nPostes}</b><small>Postes actifs</small></div></div>
          <div class="tm-orgtools"><div class="seg"><button data-om="tree" class="${orgMode === 'tree' ? 'on' : ''}">Hiérarchie</button><button data-om="service" class="${orgMode === 'service' ? 'on' : ''}">Par service</button></div>
          <label class="tm-orgsearch">${icon('search')}<input data-orgq placeholder="Rechercher un membre, poste, service…"></label>
          ${canPostes && !perso ? `<button class="btn ghost small" data-a="postes">${icon('settings')} Gérer les postes</button>` : ''}</div></div>`;
        const content = orgMode === 'tree'
          ? `<div class="tm-orglegend"><span><i></i>Responsable</span><span>Le chiffre indique le nombre de collaborateurs directs</span></div><div class="tm-orgtree">${tree(M, true)}</div>`
          : svcUsed.map(s => { const L = M.filter(m => (m.service || tmRoleOf(m.role).s) === s.k); return `<section class="tm-svc"><div class="tm-svc-h" style="--c:${s.c}"><i></i>${esc(s.l)}<span>${L.length}</span>${canInvite() ? `<button class="tm-svc-add" data-addsvc="${s.k}" title="Ajouter une personne à ce service">＋</button>` : ''}</div>${tree(L)}</section>`; }).join('');
        body.innerHTML = M.length ? toolbar + content : '<div class="empty">Aucun membre.</div>';
        $$('[data-om]', body).forEach(b => b.onclick = () => { orgMode = b.dataset.om; draw(); });
        const q = $('[data-orgq]', body); if (q) q.oninput = () => { const s = q.value.trim().toLowerCase(); $$('.tm-node', body).forEach(n => { n.hidden = !!s && !($('[data-search]', n).dataset.search || '').includes(s); }); };
      }
      if (tab === 'mem' && !membership) body.innerHTML = `<div class="list">${M.slice().sort((a, b) =>
        (a.name || '').localeCompare(b.name || '')).map(m => `<div class="tm-row">${card(m)}
        <div class="tm-sub">${esc(m.allProjects ? 'Tous les projets' : (m.projects || []).map(pname).join(', ') || 'Aucun projet')}${m.managerUid && byUid[m.managerUid] ? ' · sous ' + esc(byUid[m.managerUid].name) : ''}</div></div>`).join('')}</div>`;
      if (tab === 'permissions' && membership) body.innerHTML = `<div class="list">${M.map(m =>
        `<div class="tm-row">${card(m, true)}</div>`).join('')}</div>`;
      if (tab === 'mem' && membership) {
        const pack = myPlan(), now = Date.now();
        const expired = member => tsMs(member.until) > 0 && tsMs(member.until) <= now;
        const suspended = M.filter(expired).length;
        let reserved = null;
        if (isAdmin() && pack.users) {
          try {
            const invitations = await fs.collection('invites').where('cid', '==', openedCompany).get({ source: 'server' });
            reserved = invitations.docs.filter(doc => !doc.data().used).length;
          } catch { /* Le nombre de codes réservés reste inconnu. */ }
        }
        if (!body.isConnected || renderId !== drawSequence || S.cid !== openedCompany || S.user?.uid !== openedUser) return;
        const statusLabels = [['all', 'Tous'], ['active', 'Actifs'], ['suspended', 'Accès terminés']];
        const available = pack.users && reserved !== null ? Math.max(0, pack.users - M.length - reserved) : null;
        body.innerHTML = `<div class="tm-box"><h2>Memberships</h2><b>Pack ${esc(pack.l)}</b>
          <div class="tm-orgstats"><div><b>${M.length - suspended}</b><small>Actifs</small></div>
          <div><b>${suspended}</b><small>Accès terminés</small></div>
          <div><b>${M.length}${pack.users ? ' / ' + pack.users : ''}</b><small>Sièges occupés</small></div></div>
          <p>${pack.users ? (available === null ? 'Sièges disponibles à vérifier dans les invitations.' : available + ' disponible(s) après prise en compte des codes réservés') : 'Sièges illimités'}</p>
          ${isAdmin() ? '<button class="btn ghost" data-a="membership-audit">Journal des accès</button>' : ''}</div>
          <div class="seg" aria-label="État des accès">${statusLabels.map(([key, label]) =>
            `<button data-membership-status="${key}" aria-pressed="${memberStatus === key}" class="${memberStatus === key ? 'on' : ''}">${label}</button>`).join('')}</div>
          <div class="list">${M.slice().sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(m => {
            const status = expired(m) ? 'suspended' : 'active';
            const scope = m.allProjects ? 'Tous les projets' : (m.projects || []).map(pname).join(', ') || 'Aucun projet';
            return `<div class="tm-row" data-membership-row="${status}"${memberStatus !== 'all' && memberStatus !== status ? ' hidden' : ''}>
              ${card(m, true)}<div class="tm-sub">${esc(scope)}${m.managerUid && byUid[m.managerUid] ? ' · sous ' + esc(byUid[m.managerUid].name) : ''}
              ${status === 'suspended' ? ' · Accès terminé' : ''}</div></div>`;
          }).join('')}</div>`;
        ($('[data-a=membership-audit]', body) || {}).onclick = openAuditLog;
        $$('[data-membership-status]', body).forEach(control => control.onclick = () => {
          memberStatus = control.dataset.membershipStatus;
          $$('[data-membership-status]', body).forEach(item => {
            const selected = item === control;
            item.classList.toggle('on', selected);
            item.setAttribute('aria-pressed', String(selected));
          });
          $$('[data-membership-row]', body).forEach(item => {
            item.hidden = memberStatus !== 'all' && item.dataset.membershipRow !== memberStatus;
          });
        });
      }
      if (tab === 'inv') {
        let L = [], Rq = []; try { const q = await (isAdmin() ? fs.collection('invites').where('cid', '==', S.cid) : fs.collection('invites').where('cid', '==', S.cid).where('createdBy', '==', S.user.uid)).get(); L = q.docs.map(d => ({ code: d.id, ...d.data() })).filter(x => !x.used && (x.status || 'valide') === 'valide');
          if (isAdmin()) { const rq = await fs.collection('companies').doc(S.cid).collection('requests').where('status', '==', 'attente').get(); Rq = rq.docs.map(d => ({ uid: d.id, ...d.data() })); } } catch (e) { body.innerHTML = `<div class="empty">${esc(errMsg(e))}</div>`; return; }
        const reqHTML = Rq.length ? `<div class="tm-box"><b>⏳ Demandes à approuver (${Rq.length})</b>${Rq.map(r => `<div class="tm-inv"><span class="grow">${esc(r.name || r.email || '?')}<small>${esc(r.email || '')} · ${esc(tmRoleOf(r.role).l)} · code ${esc(r.code)}</small></span>
          <button class="btn small" data-acc="${esc(r.uid)}">Accepter</button><button class="btn ghost small" data-ref="${esc(r.uid)}">Refuser</button></div>`).join('')}</div>` : '';
        body.innerHTML = reqHTML + (L.length ? `<div class="list">${L.map(x => `<div class="tm-inv"><b class="tm-code">${x.code}</b><span class="grow">${esc(x.name || '—')}<small>${esc(tmRoleOf(x.role).l)} · ${x.allProjects ? 'tous les projets' : (x.projects || []).map(pname).join(', ')}${x.expiresAt && x.expiresAt.toMillis ? (x.expiresAt.toMillis() < Date.now() ? ' · <b style="color:#ef4444">expiré</b>' : ` · expire dans ${Math.ceil((x.expiresAt.toMillis() - Date.now()) / 864e5)} j`) : ''}</small></span>
          <button class="iconbtn sm" data-sh="${x.code}">${icon('share')}</button><button class="iconbtn sm" data-del="${x.code}">${icon('trash')}</button></div>`).join('')}</div>`
          : '<div class="empty">Aucun code d\'accès en cours.<br>Touchez <b>Inviter</b> pour ajouter un membre.</div>');
        $$('[data-sh]', body).forEach(b => b.onclick = () => { const x = L.find(i => i.code === b.dataset.sh); shareInvite(x.code, x); });
        // révoquer : le code reste dans l'historique avec l'état « révoqué » et ne peut plus servir
        $$('[data-del]', body).forEach(b => b.onclick = async () => { if (await confirmBox('Révoquer ce code ? Il ne pourra plus servir.', 'Révoquer le code')) { try { await fs.collection('invites').doc(b.dataset.del).update({ status: 'revoque', revokedAt: ts() }); toast('Code révoqué ✓'); } catch (e) { alertBox(errMsg(e)); } draw(); } });
        $$('[data-acc]', body).forEach(b => b.onclick = async () => { const r = Rq.find(x => x.uid === b.dataset.acc); try {
            const iv = await fs.collection('invites').doc(r.code).get(); const I = iv.data();
            if (!(await confirmBox(`Accepter ${r.name || r.email} comme ${tmRoleOf(I.role).l} ?`, 'Accepter'))) return;
            await fs.collection('companies').doc(S.cid).collection('members').doc(r.uid).set({ name: r.name || I.name || '', email: r.email || '', role: I.role, service: I.service, perms: I.perms, admin: false, allProjects: I.allProjects, projects: I.projects, managerUid: I.managerUid || null, zone: I.zone || '', invite: r.code, createdAt: ts() });
            await fs.collection('companies').doc(S.cid).collection('requests').doc(r.uid).update({ status: 'acceptee', by: S.user.uid, at: ts() }); toast('Accès accordé ✓'); await refreshMembers(); draw(); } catch (e) { alertBox(errMsg(e)); } });
        $$('[data-ref]', body).forEach(b => b.onclick = async () => { if (!(await confirmBox('Refuser cette demande ?', 'Refuser'))) return; try { await fs.collection('companies').doc(S.cid).collection('requests').doc(b.dataset.ref).update({ status: 'refusee', by: S.user.uid, at: ts() }); toast('Demande refusée'); draw(); } catch (e) { alertBox(errMsg(e)); } });
      }
      if (tab === 'set') {
        const c = Sync.cfg(), P = myPlan(), nUsers = S.members.length, over = P.users && nUsers > P.users, T = orgType();
        const nProj = projects.filter(p => !p.deleted).length;
        body.innerHTML = `<div class="form">
          ${isSuper() ? `<div class="tm-box st-super"><b>🛡 Super Admin SiteTeam</b><p>Panneau d'administration : utilisateurs, organisations, packs, demandes, annonces, version, erreurs.</p><div class="btnrow" style="padding:0"><button class="btn small" data-a="admin">Panneau d'administration</button><button class="btn ghost small" data-a="super">Console rapide</button></div></div>` : ''}
          <div class="tm-box"><b>📦 Pack ${esc(P.e || '')} ${esc(P.l)}</b>
            <p>${esc(planPrice(P))} · ${esc(planUsers(P))}${P.extraUserPrice ? ` (puis ${P.extraUserPrice} MAD/mois par compte)` : ''} · ${P.projects ? P.projects + ' projet(s)' : 'projets illimités'} · ${P.storageGb} Go${P.modules === '*' ? ' · tous les outils' : ` · ${P.modules.length} outils`}${P.hier ? ' · hiérarchie' : ''}${P.shares ? ' · groupements' : ''}</p>
            <div style="color:${over ? '#ef4444' : 'var(--muted)'}">${nUsers}${P.users ? ' / ' + P.users : ''} compte(s) · ${nProj}${P.projects ? ' / ' + P.projects : ''} projet(s)${over ? ' — au-delà du pack' : ''}</div>
            <p style="font-size:12.5px;color:var(--muted)">Essai — la facturation n'est pas encore activée. Un membre invité par code n'a pas besoin de pack : seule l'organisation est facturée.</p>
            <div class="btnrow" style="padding:0"><button class="btn ghost small" data-a="catalog">Catalogue des outils</button><button class="btn ghost small" data-a="planchange">Demander un changement de pack</button><button class="btn ghost small" data-a="pcode">🎟 Code pack</button></div></div>
          ${(S.company || {}).kind === 'service' && P.k !== 'pro' ? `<div class="tm-box"><b>⭐ Passer ce service en Pro</b><p>Outils avancés, projets illimités, 30 Go — réservé à ce service précis (chaque service se demande à part).</p>
            <div class="btnrow" style="padding:0"><button class="btn small" data-a="svcpro-req">Demander l'accès</button></div></div>` : ''}
          ${isPerso() ? '' : `<div class="tm-box"><b>${T.e} Type d'organisation : ${esc(T.l)}</b><p>Le type choisit l'interface (outils mis en avant). Services actifs : ${companyServices().filter(x => x.k !== 'externe').map(x => esc(x.l)).join(', ')}.</p>
            <div class="btnrow" style="padding:0"><button class="btn ghost small" data-a="otype">Changer le type</button><button class="btn ghost small" data-a="otaille">Taille : ${esc((TAILLES.find(t => t[0] === taille()) || [0, '—'])[1].split(' ')[0])}</button><button class="btn ghost small" data-a="svcs">Services…</button></div></div>`}
          ${!isPerso() && isAdmin() ? `<div class="tm-box"><b>📜 Journal d'audit</b><p>Historique des changements de statut Administrateur, de permissions et des retraits de membres — lecture réservée aux administrateurs.</p>
            <button class="btn ghost small" data-a="auditlog">Consulter le journal</button></div>` : ''}
          <div class="tm-box"><b>☁ Google Drive de l'entreprise</b><p>Les plans, photos et PDF de toute l'équipe sont rangés dans ce Drive. Les membres le reçoivent automatiquement.</p>
            <div>${c && c.mode === 'g' ? `<span style="color:#22c55e">✓ Connecté avec Google${c.email ? ' (' + esc(c.email) + ')' : ''}</span><br><span style="font-size:12.5px;color:var(--muted)">Drive personnel de ce compte (chaque membre peut connecter le sien).</span>` : c && c.url ? '<span style="color:#22c55e">✓ Connecté</span>' : '<span style="color:#f59e0b">Non connecté — les fichiers restent sur chaque téléphone</span>'}</div>
            <div class="btnrow" style="padding:0"><button class="btn ghost small" data-a="drive">${c && (c.url || c.mode === 'g') ? 'Réglages Drive' : 'Connecter Google Drive'}</button></div></div>
          <div class="tm-box"><b>📥 Importer depuis l'application Chantier</b><p>Récupère vos projets (tableaux, réserves, plans, photos…) depuis le code de connexion Drive de Chantier.</p>
            <button class="btn ghost small" data-a="import">Importer des projets</button></div>
          ${!isSuper() ? '' : `<div class="tm-box"><b>🔒 Règles de sécurité Firestore</b><p>À coller une seule fois dans la console Firebase › Firestore Database › Règles › Publier.</p>
            <button class="btn ghost small" data-a="rules">Copier les règles</button></div>
          <div class="tm-box"><b>🗂 Règles Cloud Storage (fichiers partagés)</b><p>À coller dans la console Firebase › Storage › Règles › Publier (accepter l'accès à Firestore si la console le demande).</p>
            <button class="btn ghost small" data-a="srules">Copier les règles Storage</button></div>`}
          <div class="tm-box"><b>🔒 Confidentialité de l'écran</b><p>Interdire les captures et l'enregistrement de l'écran pour tous les membres (l'application apparaît noire dans les applications récentes). Une photo de l'écran avec un autre téléphone reste possible.</p>
            <label class="tm-ck"><input type="checkbox" data-a="secure" ${(S.company || {}).secureScreen ? 'checked' : ''} ${appCfg().secureAll ? 'disabled' : ''}> Anti-capture d'écran${appCfg().secureAll ? ' (imposé par SiteTeam)' : ''}</label>
            <small data-secstate style="color:var(--muted)">Sur ce téléphone : ${secureOn() ? '🔒 activé' : '🔓 désactivé'}</small>
            ${appCfg().secureAll && isSuper() ? '<button class="btn ghost small" data-a="secall-off">Lever l\'anti-capture imposé à tous</button>' : ''}</div>
          <div class="tm-box"><b>🏢 Entreprise</b><button class="btn ghost small" data-a="ren">Renommer l'entreprise</button></div></div>`;
        ($('[data-a=drive]', body)||{}).onclick = () => Sync.openSyncSettings();
        const sc = $('[data-a=secure]', body); if (sc) sc.onchange = async () => { try { await fs.collection('companies').doc(S.cid).update({ secureScreen: sc.checked }); S.company.secureScreen = sc.checked; LS.set('company', S.company); secureApply(); const ss = $('[data-secstate]', body); if (ss) ss.textContent = 'Sur ce téléphone : ' + (secureOn() ? '🔒 activé' : '🔓 désactivé'); toast(sc.checked ? 'Anti-capture activé ✓' : 'Anti-capture désactivé ✓'); } catch (e) { sc.checked = !sc.checked; alertBox(errMsg(e)); } };
        const so = $('[data-a=secall-off]', body); if (so) so.onclick = async () => { try { await fs.collection('config').doc('app').set({ secureAll: false }, { merge: true }); LS.set('appCfg', { ...appCfg(), secureAll: false }); secureApply(); toast('Anti-capture levé pour tous ✓'); draw(); } catch (e) { alertBox(errMsg(e)); } };
        const sup = $('[data-a=super]', body); if (sup) sup.onclick = () => superConsole();
        const adm = $('[data-a=admin]', body); if (adm) adm.onclick = () => { location.href = 'admin.html' + (/[?&]emu=1/.test(location.search) ? '?emu=1' : ''); };
        ($('[data-a=catalog]', body)||{}).onclick = () => openCatalogue();
        const ot = $('[data-a=otype]', body); if (ot) ot.onclick = async () => {
          const k = await menu('Type d\'organisation', ORG_TYPES.map(t => ({ label: `${t.e} ${t.l}`, value: t.k, checked: t.k === T.k })));
          if (!k || k === T.k) return; try { await fs.collection('companies').doc(S.cid).update({ orgType: k }); S.company.orgType = k; LS.set('company', S.company); toast('Interface mise à jour ✓'); draw(); } catch (e) { alertBox(errMsg(e)); } };
        const ota = $('[data-a=otaille]', body); if (ota) ota.onclick = async () => {
          const k = await menu('Taille de l\'organisation', [...TAILLES.map(t => ({ label: `${t[1]} — ${t[2]}`, value: t[0], checked: t[0] === taille() })), ...(S.company.taille ? [{ label: 'Revenir au calcul automatique (selon le pack)', icon: 'undo', value: 'auto' }] : [])]);
          if (!k) return; const v = k === 'auto' ? firebase.firestore.FieldValue.delete() : k;
          try { await fs.collection('companies').doc(S.cid).update({ taille: v }); if (k === 'auto') delete S.company.taille; else S.company.taille = k; LS.set('company', S.company); toast('Taille enregistrée ✓'); draw(); } catch (e) { alertBox(errMsg(e)); } };
        { const alb = $('[data-a=auditlog]', body); if (alb) alb.onclick = () => openAuditLog(); }
        const sv = $('[data-a=svcs]', body); if (sv) sv.onclick = async () => { const L = await pickServices(Array.isArray(S.company.services) ? S.company.services : TM_SERVICES.map(x => x.k));
          if (!L) return; try { await fs.collection('companies').doc(S.cid).update({ services: L }); S.company.services = L; LS.set('company', S.company); toast('Services enregistrés ✓'); draw(); } catch (e) { alertBox(errMsg(e)); } };
        ($('[data-a=import]', body)||{}).onclick = () => importChantier();
        // v1.0.57 : règles de sécurité visibles par le Super Admin seulement
        { const r1 = $('[data-a=rules]', body), r2 = $('[data-a=srules]', body); if (r1) r1.onclick = () => copyText(FIRESTORE_RULES); if (r2) r2.onclick = () => copyText(STORAGE_RULES); }
        ($('[data-a=ren]', body)||{}).onclick = async () => { const r = await formSheet('Entreprise', [{ name: 'n', label: 'Nom', value: S.company.name }]); if (r && r.n) { await fs.collection('companies').doc(S.cid).update({ name: r.n }); S.company.name = r.n; LS.set('company', S.company); draw(); } };
        { const pcb = $('[data-a=pcode]', body); if (pcb) pcb.onclick = () => applyPackCode(); }
        ($('[data-a=planchange]', body)||{}).onclick = async () => { const L = offersFor(false).filter(x => x.k !== myPlan().k); const k = await menu('Quel pack demander ?', L.map(x => ({ label: `${x.e || ''} ${x.l} · ${planPrice(x)}`, value: x.k }))); if (k) requestPack(k, false); };
        // v1.0.3xx : upgrade Pro d'un service autonome Basic — exclu de « Demander un changement de pack » (Pro n'est
        // pas une offre d'organisation générique) mais demandable ici, rattaché au service précis (svcKey de cet espace).
        { const spr = $('[data-a=svcpro-req]', body); if (spr) spr.onclick = () => requestPack('pro', false, { id: (S.company || {}).svcKey || '', label: S.company.name }); }
      }
      if (tab === 'prof') {
        const F = S.profil || {}, M2 = metierOf(F.metier);
        body.innerHTML = `<div class="form st-prof">
          <p class="muted" style="margin:0;font-size:12.5px">Votre métier personnalise vos outils et vos recommandations. Ce n'est pas un poste : il ne donne aucun droit dans une organisation.</p>
          <label>Métier principal<select data-f="metier">${TM_SERVICES.filter(x => x.k !== 'direction' && (!SERVICES_LEGACY.includes(x.k) || tmRoleOf(F.metier).s === x.k)).map(sv => `<optgroup label="${esc(sv.l)}">${TM_ROLES.filter(r => r.s === sv.k && (!ROLE_LEGACY[r.k] || r.k === F.metier)).map(r => `<option value="${r.k}" ${r.k === F.metier ? 'selected' : ''}>${esc(r.l)}</option>`).join('')}</optgroup>`).join('')}</select></label>
          <label>Spécialités<input data-f="specialites" value="${esc(F.specialites || '')}" placeholder="Ex : ferraillage, gros œuvre"></label>
          <label>Expérience (années)<input data-f="experience" type="number" min="0" value="${esc(F.experience ?? '')}"></label>
          <label>Compétences<textarea data-f="competences" placeholder="Une par ligne">${esc(F.competences || '')}</textarea></label>
          <label>Diplômes et certifications<textarea data-f="diplomes" placeholder="Une par ligne">${esc(F.diplomes || '')}</textarea></label>
          <label>Langues<input data-f="langues" value="${esc(F.langues || '')}" placeholder="Ex : arabe, français"></label>
          <label>Téléphone (facultatif)<input data-f="telephone" type="tel" value="${esc(F.telephone || '')}"></label>
          <label>Confidentialité<select data-f="visibilite"><option value="prive" ${F.visibilite !== 'orgs' ? 'selected' : ''}>Privé : visible par moi seulement</option><option value="orgs" ${F.visibilite === 'orgs' ? 'selected' : ''}>Visible par les organisations dont je suis membre</option></select></label>
          <button class="btn" data-a="psave">Enregistrer mon profil</button></div>`;
        ($('[data-a=psave]', body)||{}).onclick = async () => {
          const v = {}; $$('[data-f]', body).forEach(x => { v[x.dataset.f] = x.value.trim(); }); v.experience = v.experience === '' ? null : +v.experience;
          try { await withTimeout(fs.collection('users').doc(S.user.uid).set({ profil: v }, { merge: true })); S.profil = { ...S.profil, ...v }; LS.set('profile', { ...(LS.get('profile') || {}), profil: S.profil }); toast('Profil enregistré ✓'); try { if (typeof ST !== 'undefined') ST.refreshRole(); } catch (e) {} } catch (e) { alertBox(errMsg(e)); }
        };
      }
      if (tab === 'abo') {
        // v1.0.3xx : perso était codé en dur ici (offersFor(true)/offerCard(…, true, …)) — l'onglet n'existait alors
        // que pour l'espace personnel. Maintenant ouvert aussi aux Organisations (Business/Enterprise) : on utilise
        // le vrai « perso » de cet espace, sinon une Organisation verrait les packs Basic/Pro personnels au lieu de
        // Basic/Business/Enterprise Organisation.
        const P = myPlan(), stt = planStateOf(S.company), nProj = projects.filter(p => !p.deleted).length, up = offersFor(perso).filter(x => x.k !== P.k);
        body.innerHTML = `<div class="form">
          <div class="tm-box"><b>${perso ? 'Mon abonnement' : 'Abonnement de l\'organisation'} <span class="st-state" style="--c:${stt.c}">${esc(stt.l)}</span></b>
            <div class="st-of-r"><span>Projets actifs</span><b>${nProj}${P.projects ? ' / ' + P.projects : ''}</b></div></div>
          ${offerCard(P, perso, false)}
          ${up.length ? `<div class="tm-box"><b>Passer à un autre pack</b>${up.map(x => offerCard(x, perso, false)).join('')}<button class="btn" data-a="askup">${isSuper() ? 'Activer' : 'Demander'} ${esc(up[0].l)}</button><button class="btn ghost" data-a="pcode">🎟 J'ai un code pack</button>
            <small class="muted">La facturation n'est pas encore en ligne : la demande part à SiteTeam, qui active le pack.</small></div>` : ''}
          <div class="tm-box"><b>Besoin d'un autre type de pack ?</b>
            <p class="muted" style="margin:4px 0 10px">${perso ? '« Entreprise » (Pro Service autonome) et « Business » (Organisation, avec organigramme) sont des espaces à part — pas une suite de ce pack.' : '« Entreprise » (Pro Service autonome, un service à la fois) est un espace à part, différent d\'une Organisation.'} Créez-le à côté : « ${esc((S.company||{}).name || 'cet espace')} » reste tel quel, accessible à tout moment depuis « Changer d'espace ».</p>
            <button class="btn ghost" data-a="newesp">＋ Créer un autre espace</button></div></div>`;
        const pcb = $('[data-a=pcode]', body); if (pcb) pcb.onclick = () => applyPackCode();
        const a = $('[data-a=askup]', body); if (a) a.onclick = async () => { const k = isSuper() && up.length > 1 ? await menu('Quel pack ?', up.map(x => ({ label: `${x.e || ''} ${x.l} · ${planPrice(x)}`, value: x.k }))) : up[0].k; if (k) requestPack(k, perso); };
        // v1.0.3xx : « Mon abonnement » ne change que le pack DE CET espace (demande/code) — pour un type différent
        // (Entreprise ↔ Organisation), c'est un autre espace (onboardScreen({add:true}), déjà utilisé par « Changer
        // d'espace ») : l'espace actuel n'est jamais supprimé, demande du propriétaire (22/11/2026).
        const ne = $('[data-a=newesp]', body); if (ne) ne.onclick = async () => { const ok = await onboardScreen({ add: true }); if (ok) { try { if (typeof Sync !== 'undefined' && Sync.enabled && Sync.enabled()) await Sync.run({ quiet: true }); } catch (e) {} location.reload(); } };
      }
      if (tab === 'me') {
        const R = tmRoleOf(S.me.role), mine = await myShares();
        body.innerHTML = `<div class="tm-box tm-mecard">${av(S.me)}<div><b>${esc(S.me.name || '')}</b><small>${esc(S.user.email || '')}</small><small>${perso ? 'Propriétaire de cet espace personnel' + (metierOf((S.profil || {}).metier) ? ' · ' + esc(metierOf(S.profil.metier).l) + ' (métier)' : '') : esc(R.l) + ' · ' + esc(serviceOf(S.me.service).l)}</small></div></div>
          ${perso ? `<div class="tm-box"><b>Mes outils</b><p>Tous les outils de votre pack ${esc(myPlan().l)}, dans vos projets personnels. Dans une organisation, vos droits viennent de votre poste.</p></div>` : `<div class="tm-box"><b>Mes droits</b>${permTable(S.me.perms)}</div>`}
          <div class="tm-box"><b>📨 Accès externe reçu</b><p>Un client, un BET ou une autre entreprise vous a envoyé un code pour accéder à un seul de leurs projets ? Entrez-le ici — cela ne touche pas à « ${esc(S.company.name)} ».</p>
            <div class="btnrow" style="padding:0"><button class="btn ghost small" data-a="claim">Entrer un code</button></div>
            ${mine.length ? `<div class="list" style="margin-top:4px">${mine.map(x => `<div class="tm-inv" data-shcode="${esc(x.code)}"><span class="grow">${esc(x.projectName || '?')}<small>${esc(x.companyName || '')} · ${esc(shareEntityLabel(x.entity))}</small></span></div>`).join('')}</div>` : ''}</div>
          <button class="btn ghost" data-a="name">${icon('edit')} Modifier mon nom</button>
          <button class="btn danger" data-a="out">Se déconnecter</button>
          <button class="linkbtn tm-delacc" data-a="delacc">Supprimer mon compte…</button>`;
        ($('[data-a=out]', body)||{}).onclick = logout;
        ($('[data-a=delacc]', body)||{}).onclick = deleteAccount;
        ($('[data-a=claim]', body)||{}).onclick = async () => { await claimShare(); draw(); };
        $$('[data-shcode]', body).forEach(r => r.onclick = () => { const x = mine.find(i => i.code === r.dataset.shcode); if (x) viewSharedAccess(x.code, x); });
        ($('[data-a=name]', body)||{}).onclick = async () => { const r = await formSheet('Mon nom', [{ name: 'n', label: 'Nom et prénom', value: S.me.name || '' }]); if (r && r.n) { try { await auth.currentUser.updateProfile({ displayName: r.n }); if (isAdmin()) await fs.collection('companies').doc(S.cid).collection('members').doc(S.user.uid).update({ name: r.n }); S.me.name = r.n; LS.set('me', S.me); toast('Enregistré ✓'); draw(); } catch (e) { alertBox(errMsg(e)); } } };
      }
      const pb = $('[data-a=postes]', body); if (pb) pb.onclick = () => managePostes().then(draw);
      $$('[data-uid]', body).forEach(b => b.onclick = async () => {
        const m = S.members.find(x => x.uid === b.dataset.uid);
        // responsable direct (pas administrateur) : délégation de droits, missions
        if (!isAdmin()) { if (m.managerUid !== S.user.uid) return showMember(m);
          const v2 = await menu(m.name || m.email, [{ label: 'Missions', sub: 'ce dont la personne est chargée', icon: 'file', value: 'mis' }, { label: 'Droits et projets (délégation)', sub: 'sans dépasser les vôtres', icon: 'edit', value: 'del' }, { label: 'Voir', icon: 'team', value: 'see' }]);
          if (v2 === 'see') showMember(m); if (v2 === 'mis' && await editMissions(m)) draw(); if (v2 === 'del' && await delegate(m, projects)) { await refreshMembers(); draw(); } return; }
        const v = m.uid === S.user.uid ? 'edit' : await menu(m.name || m.email, [{ label: 'Poste, projets et droits', icon: 'edit', value: 'edit' }, { label: 'Missions', icon: 'file', value: 'mis' }, { label: 'Voir ses droits', icon: 'team', value: 'see' }, ...(m.admin ? [] : [{ label: 'Durée d\'accès', sub: tsMs(m.until) ? (tsMs(m.until) > Date.now() ? 'jusqu\'au ' + new Date(tsMs(m.until)).toLocaleDateString('fr-FR') : 'terminé') : 'illimitée', icon: 'calendar', value: 'dur' }]), { label: 'Retirer de l\'entreprise', icon: 'trash', danger: true, value: 'del' }]);
        if (v === 'see') showMember(m);
        if (v === 'mis' && await editMissions(m)) draw();
        if (v === 'edit' && await editMember(m, projects)) { await refreshMembers(); draw(); }
        if (v === 'del' && await removeMember(m)) { await refreshMembers(); draw(); }
        if (v === 'dur' && await memberDuration(m)) { await refreshMembers(); draw(); }
      });
    };
    await refreshMembers(); draw();
  }
  const permTable = (P = {}) => `<div class="tm-perms">${MODS.filter(([m]) => m !== 'files').map(([m, l]) => `<div><span>${l}</span><b class="lv${P[m] || 0}">${LEVELS[P[m] || 0]}</b></div>`).join('')}</div>`;
  const missionsHTML = (m) => (m.missions || []).length ? `<div class="tm-box"><b>Missions</b>${m.missions.map(x => `<div class="st-mis">• ${esc(x.t)}${x.by ? `<small>${esc((S.members.find(y => y.uid === x.by) || {}).name || '')}</small>` : ''}</div>`).join('')}</div>` : '';
  function showMember(m) { const R = tmRoleOf(m.role), boss = S.members.find(x => x.uid === m.managerUid); sheet(`<div class="tm-box tm-mecard"><div><b>${esc(m.name || '')}</b><small>${esc(m.email || '')}</small><small>${esc(R.l)} · ${esc(serviceOf(m.service).l)}${m.zone ? ' · ' + esc(m.zone) : ''}</small>${boss ? `<small>Sous la responsabilité de ${esc(boss.name || boss.email)}</small>` : ''}</div></div>${missionsHTML(m)}${permTable(m.perms)}`, { title: m.name || 'Membre' }); }
  // missions confiées par le responsable direct (ou un administrateur)
  async function editMissions(m) {
    let L = [...(m.missions || [])];
    for (;;) {
      const v = await menu(`Missions de ${m.name || m.email}`, [...L.map((x, i) => ({ label: x.t, icon: 'check', value: 'i' + i })), { label: 'Ajouter une mission', icon: 'plus', value: 'add' }, { label: 'Terminé', icon: 'close', value: 'ok' }]);
      if (!v || v === 'ok') break;
      if (v === 'add') { const r = await formSheet('Nouvelle mission', [{ name: 't', label: 'Mission', placeholder: 'Ex : Réception ferraillage Bloc A, suivi des essais labo…' }]); if (r && r.t) L.push({ t: r.t.trim(), by: S.user.uid, at: Date.now() }); continue; }
      const i = +v.slice(1); if (await confirmBox(`Retirer « ${L[i].t} » ?`, 'Retirer')) L.splice(i, 1);
    }
    if (JSON.stringify(L) === JSON.stringify(m.missions || [])) return false;
    try { await withTimeout(fs.collection('companies').doc(S.cid).collection('members').doc(m.uid).update({ missions: L })); m.missions = L; toast('Missions enregistrées ✓'); return true; } catch (e) { alertBox(errMsg(e)); return false; }
  }
  // délégation : le responsable ajuste les droits et projets de son équipe, sans dépasser les siens (le serveur vérifie)
  async function delegate(m, projects) {
    const mine = S.me.perms || {}, P = { ...(m.perms || {}) };
    const r = await new Promise((resolve) => {
      const sh = sheet(`<div class="form tm-form"><p class="muted" style="margin:0;font-size:12.5px">Vous pouvez donner jusqu'à votre propre niveau. Le poste ne change pas.</p>
        ${MODS.map(([k, l]) => `<label class="tm-pl"><span>${esc(l)}</span><select data-dm="${k}">${LEVELS.map((x, i) => `<option value="${i}" ${(+P[k] || 0) === i ? 'selected' : ''} ${i > (mine[k] || 0) ? 'disabled' : ''}>${x}</option>`).join('')}</select></label>`).join('')}
        <div class="fld">Projets</div>${projects.filter(p => S.me.allProjects || (S.me.projects || []).includes(p.id)).map(p => `<label class="tm-ck"><input type="checkbox" data-dp="${p.id}" ${m.allProjects || (m.projects || []).includes(p.id) ? 'checked' : ''}> ${esc(p.name)}</label>`).join('')}
        <div class="btnrow" style="padding:0"><button class="btn ghost" data-a="c">Annuler</button><button class="btn" data-a="ok">Enregistrer</button></div></div>`, { title: `Délégation · ${m.name || m.email}` });
      sh.onClose = () => resolve(null);
      ($('[data-a=c]', sh.el)||{}).onclick = () => sh.close();
      ($('[data-a=ok]', sh.el)||{}).onclick = () => { const np = { ...P }; $$('[data-dm]', sh.el).forEach(x => { np[x.dataset.dm] = Math.min(+x.value, mine[x.dataset.dm] || 0); });
        sh.onClose = null; sh.close(); resolve({ perms: np, projects: $$('[data-dp]', sh.el).filter(x => x.checked).map(x => x.dataset.dp) }); };
    });
    if (!r) return false;
    try { await withTimeout(fs.collection('companies').doc(S.cid).collection('members').doc(m.uid).update({ perms: r.perms, allProjects: false, projects: r.projects })); toast('Droits mis à jour ✓'); return true; } catch (e) { alertBox(errMsg(e)); return false; }
  }
  // postes : renommer / désactiver les postes de base, créer des postes (sous un poste existant) — services ouverts seulement
  async function managePostes() {
    for (;;) {
      const L = [...TM_ROLES.filter(r => svcOpen(r.s) && r.s !== 'externe' && companyServices().some(x => x.k === r.s)).map(r => ({ ...r, ...(ROLE_CFG[r.k] || {}), base: true })), ...ROLE_CUSTOM.filter(r => svcOpen(r.s))]
        .sort((a, b) => (a.s || '').localeCompare(b.s || '') || (a.rank || 9) - (b.rank || 9));
      const v = await menu('Postes de l\'organisation', [...L.map(r => ({ label: `${'· '.repeat(Math.max(0, (r.rank || 3) - 1))}${r.l}${r.disabled ? ' (désactivé)' : ''}`, sub: `${serviceOf(r.s).l} · niveau ${r.rank || '—'}${r.custom ? ' · créé' : ''}`, icon: 'edit', value: r.k })), { label: 'Ajouter un poste', icon: 'plus', value: '__add' }, { label: 'Terminé', icon: 'close', value: '__ok' }]);
      if (!v || v === '__ok') return;
      const ref = (k) => fs.collection('companies').doc(S.cid).collection('postes').doc(k);
      try {
        if (v === '__add') {
          const svs = companyServices().filter(x => svcOpen(x.k) && x.k !== 'externe' && x.k !== 'perso');
          const r = await formSheet('Nouveau poste', [{ name: 'l', label: 'Nom du poste', placeholder: 'Ex : Chef de brigade qualité' },
            { name: 's', label: 'Service', type: 'select', value: svs.some(x => x.k === 'qualite') ? 'qualite' : (svs[0] || {}).k, options: svs.map(x => ({ value: x.k, label: x.l })) },
            { name: 'like', label: 'Sous le poste / interface de', type: 'select', value: 'respqualite', options: allRoles().filter(x => svcOpen(x.s) && !x.admin).map(x => ({ value: x.k, label: `${x.l} (niveau ${x.rank || '—'})` })) }], { okLabel: 'Créer le poste' });
          if (!r || !r.l) continue;
          const B = tmRoleOf(r.like), k = 'cp_' + Date.now().toString(36);
          const perms = Object.fromEntries(MODS.map(([m]) => [m, Math.min((B.perms || {})[m] || 0, 3)]));
          await ref(k).set({ l: r.l.trim(), s: r.s, like: r.like, rank: (B.rank || 3) + 1, perms, by: S.user.uid, at: ts() }); toast('Poste créé ✓');
        } else {
          const R = L.find(x => x.k === v), used = S.members.some(m => m.role === v);
          const a = await menu(R.l, [{ label: 'Renommer', icon: 'edit', value: 'ren' }, { label: R.disabled ? 'Réactiver' : 'Désactiver (plus proposé aux invitations)', icon: 'eye', value: 'dis' }, ...(R.custom && !used ? [{ label: 'Supprimer', icon: 'trash', danger: true, value: 'rm' }] : [])]);
          if (a === 'ren') { const r = await formSheet('Renommer le poste', [{ name: 'l', label: 'Nom', value: R.l }]); if (r && r.l) await ref(v).set({ l: r.l.trim() }, { merge: true }); }
          if (a === 'dis') await ref(v).set({ disabled: !R.disabled }, { merge: true });
          if (a === 'rm' && await confirmBox(`Supprimer le poste « ${R.l} » ?`, 'Supprimer')) await ref(v).delete();
        }
        await loadPostes();
      } catch (e) { alertBox(errMsg(e)); }
    }
  }
  function copyText(t) { navigator.clipboard.writeText(t).then(() => toast('Copié ✓'), () => alertBox(t)); }

  // formulaire commun : rôle, responsable, projets, zone, droits
  function memberForm(title, o, projects, okLabel) {
    return new Promise((resolve) => {
      const lim = !isAdmin(), P = myPlan(), svcs = companyServices().filter(x => !o.scopeSvc || x.k === o.scopeSvc), mine = S.me || {};
      const cap = (pp) => lim ? Object.fromEntries(MODS.map(([m]) => [m, Math.min(+pp[m] || 0, (mine.perms || {})[m] || 0)])) : pp;
      if (lim && !mine.allProjects) { projects = projects.filter(p => (mine.projects || []).includes(p.id)); if (o.allProjects) { o = { ...o, allProjects: false }; } }
      const roles = allRoles().filter(r => !(lim && r.admin) && (!ROLE_LEGACY[r.k] || r.k === o.role) && (!o.scopeSvc || r.s === o.scopeSvc));   // v1.0.93 : depuis un service, on ne propose que les postes de ce service
      // le poste PROPOSE des droits, plafonnés à « Valider » : « Administrer » et le statut d'administrateur se donnent à part, avec confirmation
      const tpl = (k) => cap(Object.fromEntries(MODS.map(([m]) => [m, Math.min(tmRoleOf(k).perms[m] || 0, 3)])));
      if (!o.role) o = { ...o, role: (roles.find(r => svcOpen(r.s) && svcs.some(x => x.k === r.s) && r.k === 'techqualite') || roles.find(r => svcOpen(r.s) && svcs.some(x => x.k === r.s) && !r.admin) || roles[0]).k };
      if (lim && o.managerUid == null) o = { ...o, managerUid: mine.uid };
      const st = { role: o.role || 'conducteur', managerUid: o.managerUid || '', allProjects: o.allProjects !== false && !(o.projects || []).length, projects: [...(o.projects || [])], zone: o.zone || '', name: o.name || '', admin: !lim && !!o.admin, perms: o.perms ? cap({ ...o.perms }) : tpl(o.role || 'conducteur'), custom: false, postes: [...(o.postes || [])] };
      // plusieurs postes (v1.0.30) : poste principal + postes supplémentaires ; les droits proposés = le maximum de chaque poste
      const tplAll = () => [st.role, ...st.postes].reduce((a, k) => { const t = tpl(k); for (const m in t) a[m] = Math.max(a[m] || 0, t[m] || 0); return a; }, {});
      const s = sheet(`<div class="form tm-form">
        ${o.withName ? '<label>Nom (optionnel)<input data-f="name" placeholder="Ex : Youssef (chef de chantier zone 11)"></label>' : ''}
        <label>Poste<select data-f="role">${svcs.map(sv => `<optgroup label="${svcOpen(sv.k) ? '' : '🔒 '}${esc(sv.l)}">${roles.filter(r => r.s === sv.k).sort((a, b) => (a.rank || 9) - (b.rank || 9)).map(r => `<option value="${r.k}" ${!svcOpen(sv.k) && r.k !== o.role ? 'disabled' : ''}>${esc(r.l)}</option>`).join('')}</optgroup>`).join('')}</select></label>
        ${o.uid ? '<div class="fld">Postes supplémentaires</div><div class="tm-extra" data-extra></div><button type="button" class="btn ghost small" data-a="addposte">＋ Ajouter un poste</button>' : ''}
        <div ${P.hier ? '' : 'hidden'}><label>Responsable direct<select data-f="managerUid"><option value="">— aucun —</option>${S.members.filter(m => m.uid !== o.uid).map(m => `<option value="${m.uid}">${esc(m.name || m.email)} · ${esc(tmRoleOf(m.role).l)}</option>`).join('')}</select></label>
        <label>Zone / lot / niveau (périmètre)<input data-f="zone" placeholder="Ex : Zone 11, Lot gros œuvre…"></label></div>
        <div class="fld">Projets</div><label class="tm-ck" ${lim && !mine.allProjects ? 'hidden' : ''}><input type="checkbox" data-all> Tous les projets (actuels et futurs)</label>
        <div class="tm-projs">${projects.map(p => `<label class="tm-ck"><input type="checkbox" data-p="${p.id}"> ${esc(p.name)}</label>`).join('') || '<small class="muted">Aucun projet pour le moment</small>'}</div>
        <label class="tm-ck" ${lim ? 'hidden' : ''}><input type="checkbox" data-admin> Administrateur (gère les membres et les invitations)</label>
        <label class="tm-ck" ${lim ? 'hidden' : ''}><input type="checkbox" data-caninv> 🔑 Peut partager des codes d'accès aux personnes sous sa responsabilité (validés par un administrateur)</label>
        ${lim ? '<small class="muted">Vous ne pouvez pas donner plus de droits ni plus de projets que les vôtres.</small>' : ''}
        <button type="button" class="btn ghost small" data-a="perms">Droits détaillés…</button><div class="tm-pedit" hidden></div>
        <div class="btnrow" style="padding:0"><button class="btn ghost" data-a="c">Annuler</button><button class="btn" data-a="ok">${esc(okLabel)}</button></div></div>`, { title });
      s.onClose = () => resolve(null);
      const E = s.el, f = (k) => $(`[data-f=${k}]`, E);
      if (f('name')) f('name').value = st.name;
      f('role').value = st.role; f('managerUid').value = st.managerUid; f('zone').value = st.zone;
      $('[data-admin]', E).checked = st.admin; $('[data-caninv]', E).checked = !!o.canInvite;
      const syncP = () => { $('[data-all]', E).checked = st.allProjects; $$('[data-p]', E).forEach(c => { c.checked = st.allProjects || st.projects.includes(c.dataset.p); c.disabled = st.allProjects; }); };
      syncP();
      $('[data-all]', E).onchange = (e) => { st.allProjects = e.target.checked; syncP(); };
      $$('[data-p]', E).forEach(c => c.onchange = () => { st.projects = $$('[data-p]', E).filter(x => x.checked).map(x => x.dataset.p); });
      const pedit = () => { const pe = $('.tm-pedit', E); pe.innerHTML = MODS.map(([m, l]) => `<label class="tm-pl"><span>${l}</span><select data-pm="${m}">${LEVELS.map((x, i) => `<option value="${i}" ${+st.perms[m] === i ? 'selected' : ''}>${x}</option>`).join('')}</select></label>`).join('');
        $$('[data-pm]', pe).forEach(sel => sel.onchange = async () => { const m = sel.dataset.pm, v = +sel.value, was = +st.perms[m] || 0;
          if (v === 4 && was < 4 && !(await confirmBox(`Donner « Administrer » sur « ${(MODS.find(x => x[0] === m) || [m, m])[1]} » ?\nLa personne pourra tout modifier et supprimer dans cet outil.`, 'Donner Administrer'))) { sel.value = was; return; }
          st.perms[m] = v; st.perms = cap(st.perms); sel.value = st.perms[m]; st.custom = true; }); };
      const drawX = () => { const x = $('[data-extra]', E); if (!x) return; x.innerHTML = st.postes.length ? st.postes.map(k => `<span class="tm-xp">${esc(tmRoleOf(k).l)}<button type="button" data-xrm="${k}">✕</button></span>`).join('') : '<small class="muted">Aucun — la personne n\'a que son poste principal</small>';
        $$('[data-xrm]', x).forEach(b => b.onclick = () => { st.postes = st.postes.filter(k => k !== b.dataset.xrm); if (!st.custom) st.perms = tplAll(); drawX(); pedit(); }); };
      drawX();
      const ap = $('[data-a=addposte]', E); if (ap) ap.onclick = async () => { const L = roles.filter(r => !r.admin && r.k !== st.role && !st.postes.includes(r.k) && svcOpen(r.s) && svcs.some(x => x.k === r.s));
        const k = await menu('Poste supplémentaire', L.map(r => ({ label: `${(svcs.find(x => x.k === r.s) || {}).l || ''} › ${r.l}`, value: r.k }))); if (!k) return; st.postes.push(k); if (!st.custom) st.perms = tplAll(); drawX(); pedit(); };
      f('role').onchange = () => { st.role = f('role').value; st.postes = st.postes.filter(k => k !== st.role); st.perms = tplAll(); drawX(); pedit(); };
      $('[data-admin]', E).onchange = async (e) => { if (e.target.checked && !st.admin) { const ok = await confirmBox('Donner le statut Administrateur ?\nLa personne pourra gérer les membres, les codes d\'accès, les droits et les réglages de l\'organisation.', 'Donner le statut'); e.target.checked = ok; } st.admin = e.target.checked; };
      ($('[data-a=perms]', E)||{}).onclick = () => { const pe = $('.tm-pedit', E); pe.hidden = !pe.hidden; pedit(); };
      ($('[data-a=c]', E)||{}).onclick = () => s.close();
      ($('[data-a=ok]', E)||{}).onclick = () => {
        const out = { name: f('name') ? f('name').value.trim() : undefined, role: f('role').value, managerUid: f('managerUid').value || null, zone: f('zone').value.trim(), allProjects: st.allProjects, projects: st.allProjects ? [] : st.projects, admin: !lim && $('[data-admin]', E).checked, canInvite: !lim && $('[data-caninv]', E).checked, perms: cap(st.perms), postes: st.postes };
        if (!out.allProjects && !out.projects.length && !confirm('Aucun projet coché : la personne ne verra aucun projet. Continuer ?')) return;
        s.onClose = null; s.close(); resolve(out);
      };
    });
  }
  async function inviteFlow(service = '') {
    if (!canInvite()) return null;
    if (!(await checkLimit('users'))) return null;
    const projects = (await DB.all('projects')).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    const o = await memberForm('Inviter un membre', { withName: true, allProjects: true, scopeSvc: service || '' }, projects, 'Continuer');
    if (!o) return null;
    // récapitulatif : ce que la personne pourra voir et faire, avant de créer le code
    const R = tmRoleOf(o.role), on = MODS.filter(([m]) => (o.perms[m] || 0) > 0), pn = (id) => (projects.find(p => p.id === id) || {}).name || '?';
    const recap = `${o.name ? o.name + ' — ' : ''}${R.l} (${serviceOf(R.s).l})\nProjets : ${o.allProjects ? 'tous' : o.projects.map(pn).join(', ') || 'aucun'}\n${o.admin ? '⚠ Administrateur de l\'organisation\n' : ''}Outils (${on.length}) : ${on.map(([m, l]) => `${l.split(' (')[0]} ${['', 'voir', 'modifier', 'valider', 'ADMINISTRER'][o.perms[m]]}`).join(' · ') || 'aucun'}\nCode valable 7 jours, une seule fois.`;
    if (!(await confirmBox(recap, 'Créer le code'))) return null;
    const ld = loading('Création de l\'invitation…');
    try { const code = await createInvite(o); ld.close();
      const v = await menu(`Code : ${code}`, [{ label: 'Envoyer par WhatsApp', icon: 'share', value: 'wa' }, { label: 'Copier le code', icon: 'file', value: 'cp' }, { label: 'Fermer', icon: 'check', value: 'ok' }]);
      if (v === 'wa') shareInvite(code, o); if (v === 'cp') copyText(code);
      return code;
    } catch (e) { ld.close(); alertBox(errMsg(e)); return null; }
  }
  /** 1.0.395 : accès d'un membre réglés depuis son espace (administrateur) : niveaux de modules et sections refusées. */
  async function setAccess(uid, { perms, deny }) {
    if (!isAdmin()) throw new Error('Réservé à l’administrateur');
    const m = (S.members || []).find(x => x.uid === uid); if (!m) throw new Error('Membre introuvable');
    const P = {}; for (const [k] of MODS) P[k] = Math.max(0, Math.min(4, +((perms || {})[k] ?? (m.perms || {})[k]) || 0));
    const D = [...new Set((deny || []).filter(k => typeof k === 'string' && /^[a-z0-9_]{2,30}$/.test(k)))].slice(0, 20);
    await withTimeout(fs.collection('companies').doc(S.cid).collection('members').doc(uid).update({ perms: P, deny: D }));
    const diff = MODS.filter(([k]) => (+((m.perms || {})[k]) || 0) !== P[k]).map(([k, l]) => `${l.split(' (')[0]}: ${+((m.perms || {})[k]) || 0}→${P[k]}`);
    logAudit('perms_change', { targetUid: uid, targetName: m.name || m.email || '', detail: [...diff, 'sections refusées : ' + (D.join(', ') || 'aucune')].join(', ') });
    Object.assign(m, { perms: P, deny: D });
    return true;
  }
  async function editMember(m, projects) {
    const o = await memberForm(m.name || m.email, { ...m }, projects, 'Enregistrer');
    if (!o) return false;
    const ref = fs.collection('companies').doc(S.cid).collection('members').doc(m.uid);
    if (m.uid === S.user.uid && !o.admin && !S.members.some(x => x.uid !== m.uid && x.admin)) { alertBox('Il faut au moins un administrateur.'); return false; }
    const R = tmRoleOf(o.role);
    try {
      await withTimeout(ref.update({ role: R.k, service: R.s, managerUid: o.managerUid, zone: o.zone, allProjects: o.allProjects, projects: o.projects, admin: o.admin, perms: o.perms, ...(isAdmin() ? { postes: (o.postes || []).filter(k => k !== R.k), canInvite: !!o.canInvite } : {}) }));
      // v1.0.3xx (24/11/2026) : journal d'audit — statut Administrateur et permissions
      if (!!o.admin !== !!m.admin) logAudit(o.admin ? 'admin_grant' : 'admin_revoke', { targetUid: m.uid, targetName: m.name || m.email || '' });
      const permDiff = MODS.filter(([mk]) => (+((m.perms || {})[mk]) || 0) !== (+((o.perms || {})[mk]) || 0)).map(([mk, l]) => `${l.split(' (')[0]}: ${+((m.perms || {})[mk]) || 0}→${+((o.perms || {})[mk]) || 0}`);
      if (permDiff.length) logAudit('perms_change', { targetUid: m.uid, targetName: m.name || m.email || '', detail: permDiff.join(', ') });
      toast('Enregistré ✓');
      return true;
    } catch (e) { alertBox(errMsg(e)); return false; }
  }
  // v1.0.53 : durée d'accès d'un membre (stagiaire, sous-traitant, visite) — passé la date, l'accès se ferme tout seul (règles + écran « Accès terminé »)
  async function memberDuration(m) {
    const cur = tsMs(m.until), D = 864e5;
    const v = await menu(`Accès de ${m.name || m.email}${cur ? ' · ' + (cur > Date.now() ? 'jusqu\'au ' + new Date(cur).toLocaleDateString('fr-FR') : 'terminé') : ' · illimité'}`, [['7', '7 jours'], ['30', '1 mois'], ['90', '3 mois'], ['365', '1 an'], ['inf', 'Sans limite'], ['stop', 'Arrêter maintenant']].map(([k, l]) => ({ label: l, sub: ['inf', 'stop'].includes(k) ? '' : cur > Date.now() ? 'prolonge la date actuelle' : 'à partir d\'aujourd\'hui', icon: k === 'stop' ? 'close' : 'calendar', danger: k === 'stop', value: k })));
    if (!v) return false;
    const nu = v === 'inf' ? null : v === 'stop' ? Date.now() : Math.max(Date.now(), cur || 0) + (+v) * D;
    try { await withTimeout(fs.collection('companies').doc(S.cid).collection('members').doc(m.uid).update({ until: nu ? firebase.firestore.Timestamp.fromMillis(nu) : firebase.firestore.FieldValue.delete() }));
      logAudit(v === 'stop' ? 'member_suspended' : 'member_duration', { targetUid: m.uid, targetName: m.name || m.email || '', detail: nu ? new Date(nu).toISOString() : 'Sans limite' });
      toast(nu ? (v === 'stop' ? 'Accès arrêté ✓' : 'Accès jusqu\'au ' + new Date(nu).toLocaleDateString('fr-FR') + ' ✓') : 'Accès sans limite ✓'); return true; } catch (e) { alertBox(errMsg(e)); return false; }
  }
  async function removeMember(m) {
    if (!await confirmBox(`Retirer ${m.name || m.email} de l'entreprise ?`, 'Retirer')) return false;
    await fs.collection('companies').doc(S.cid).collection('members').doc(m.uid).delete();
    logAudit('member_removed', { targetUid: m.uid, targetName: m.name || m.email || '' }); // v1.0.3xx (24/11/2026) : journal d'audit
    toast('Retiré ✓'); return true;
  }
  // v1.0.3xx (24/11/2026) : lecture du journal d'audit (admin seulement, règle Firestore companies/{cid}/audit)
  async function openAuditLog() {
    const ld = loading('Chargement du journal…');
    let L = [];
    try { const q = await withTimeout(fs.collection('companies').doc(S.cid).collection('audit').orderBy('at', 'desc').limit(200).get(), 15000); L = q.docs.map(d => d.data()); }
    catch (e) { ld.close(); return alertBox(errMsg(e)); }
    ld.close();
    const LBL = { admin_grant: 'Statut Administrateur donné', admin_revoke: 'Statut Administrateur retiré', perms_change: 'Permissions modifiées', member_removed: 'Membre retiré', member_suspended: 'Accès suspendu', member_duration: 'Durée d’accès modifiée' };
    sheet(`<div class="list">${L.length ? L.map(e => `<div class="st-pa"><span>${esc(LBL[e.action] || e.action)}${e.targetName ? ' — ' + esc(e.targetName) : ''}${e.detail ? '<br><small class="muted">' + esc(e.detail) + '</small>' : ''}</span><small>${esc(e.byName || '?')}${e.at && e.at.toDate ? ' · ' + e.at.toDate().toLocaleString('fr-FR') : ''}</small></div>`).join('') : '<div class="empty">Aucun événement enregistré.</div>'}</div>`, { title: 'Journal d\'audit' });
  }

  // ---------- importer les projets de l'application Chantier (code de connexion Drive) ----------
  async function importChantier() {
    const r = await formSheet('Importer depuis Chantier', [{ name: 'code', label: 'Code de connexion de Chantier', type: 'textarea', placeholder: 'https://script.google.com/macros/s/…/exec#k=…' }], { okLabel: 'Lire les projets' });
    if (!r || !r.code) return;
    const old = Sync._parse(r.code); if (!old || !old.key) return alertBox('Code invalide : copiez-le dans Chantier › Google Drive › Copier le code de connexion.');
    const callOld = async (action, body = {}) => {
      const res = await fetch(old.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ key: old.key, action, ...body }) }).catch(async () => {
        const http = window.Capacitor?.Plugins?.CapacitorHttp; if (!http) throw new Error('Connexion impossible');
        const x = await http.post({ url: old.url, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, data: JSON.stringify({ key: old.key, action, ...body }), responseType: 'text', readTimeout: 300000 });
        return { text: async () => (typeof x.data === 'string' ? x.data : JSON.stringify(x.data)) }; });
      const j = JSON.parse(await res.text()); if (!j.ok) throw new Error(j.error || 'Erreur'); return j;
    };
    const ld = loading('Lecture des données de Chantier…');
    let recs; try { recs = (await callOld('pull', { since: 0 })).records.filter(x => !x._deleted); } catch (e) { ld.close(); return alertBox('Lecture impossible : ' + (e.message || e)); }
    ld.close();
    const projs = recs.filter(x => x._store === 'projects');
    if (!projs.length) return alertBox('Aucun projet trouvé.');
    const pick = await new Promise((res) => {
      const s = sheet(`<div class="form">${projs.map(p => `<label class="tm-ck"><input type="checkbox" data-p="${p.id}" checked> ${esc(p.name)}</label>`).join('')}
        <div class="btnrow" style="padding:0"><button class="btn ghost" data-a="c">Annuler</button><button class="btn" data-a="ok">Importer</button></div></div>`, { title: 'Projets à importer' });
      s.onClose = () => res(null); ($('[data-a=c]', s.el)||{}).onclick = () => s.close();
      ($('[data-a=ok]', s.el)||{}).onclick = () => { const ids = $$('[data-p]', s.el).filter(c => c.checked).map(c => c.dataset.p); s.onClose = null; s.close(); res(ids); };
    });
    if (!pick || !pick.length) return;
    const cur = Sync.cfg(), sameDrive = cur && cur.url === old.url;
    const sel = recs.filter(x => pick.includes(x._store === 'projects' ? x.id : x.projectId));
    const ld2 = loading('Import…'); let n = 0, nf = 0;
    try {
      for (const x of sel) {
        const { _store, _srv, ...rec } = x; if (!STORE_MOD[_store] || _store === 'items') continue;
        rec.updatedAt = Date.now();
        if (_store === 'files' && rec.driveId && !sameDrive) {
          try { const d = await callOld('download', { id: rec.driveId }); const bin = atob(d.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); rec.blob = new Blob([u], { type: rec.mime || d.mime }); nf++; } catch (e) { console.warn('import file', e); }
          rec.driveId = null; rec.drivePath = null;
        }
        await DB.putRaw(_store, rec); n++; ld2.set(`Import… ${n}/${sel.length}`);
      }
      // nouveaux projets : accès des membres « tous les projets » ; les autres sont ajoutés par l'administrateur
      ld2.close(); toast(`${n} élément(s) importé(s)${nf ? ` · ${nf} fichier(s)` : ''} ✓`);
      Sync.schedule(500); renderHome();
    } catch (e) { ld2.close(); alertBox('Import interrompu : ' + (e.message || e)); }
  }

  // ---------- suppression du compte (exigée par Google Play pour une app avec création de compte) ----------
  // Supprime : l'accès (compte Firebase), le profil users/{uid}, l'appartenance à l'entreprise (nom, e-mail, droits).
  // Conserve : les données de chantier déjà partagées avec l'entreprise (elles appartiennent à l'entreprise).
  async function deleteAccount() {
    const others = S.members.filter(m => m.uid !== S.user.uid), otherAdmins = others.filter(m => m.admin);
    if (isAdmin() && others.length && !otherAdmins.length) return alertBox('Vous êtes le seul administrateur de « ' + S.company.name + ' ». Nommez d\'abord un autre administrateur (Membres › poste et droits), puis supprimez votre compte.');
    const ok = await confirmBox('Supprimer définitivement votre compte SiteTeam ?\n\n• Vous ne pourrez plus vous connecter avec ' + (S.user.email || 'cet e-mail') + '.\n• Votre profil et votre place dans « ' + S.company.name + ' » sont effacés.\n• Les réserves, PV, photos… déjà partagés restent à l\'entreprise.\n\nPensez à sauvegarder vos projets (Paramètres › Sauvegarder ce projet) avant.', 'Supprimer mon compte');
    if (!ok) return;
    const r = await formSheet('Confirmez avec votre mot de passe', [{ name: 'pw', label: 'Mot de passe', type: 'password' }], { okLabel: 'Supprimer définitivement' });
    if (!r || !r.pw) return;
    const ld = loading('Suppression du compte…');
    try {
      const u = auth.currentUser; leaving = true;   // v1.0.52 : la suppression du compte n'est pas un « retrait » par l'organisation
      await withTimeout(u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, r.pw)));
      if (!others.length) { try { await fs.collection('companies').doc(S.cid).update({ deleted: true, deletedAt: ts() }); } catch (e) { console.warn('company', e); } }
      await withTimeout(fs.collection('companies').doc(S.cid).collection('members').doc(u.uid).delete());
      // les autres espaces du compte (organisations rejointes) : on retire aussi sa place
      for (const w of (S.workspaces || []).filter(x => x.cid !== S.cid)) { try { await withTimeout(fs.collection('companies').doc(w.cid).collection('members').doc(u.uid).delete()); } catch (e) { console.warn('ws delete', e); } }
      await withTimeout(fs.collection('users').doc(u.uid).delete());
      S.ready = false;   // évite le rechargement automatique à la déconnexion, pour afficher la confirmation
      await withTimeout(u.delete());
      ['me', 'cid', 'company', 'members', 'profile', 'pullAt'].forEach(LS.del);
      ld.close(); await alertBox('Votre compte a été supprimé.'); location.reload();
    } catch (e) { ld.close(); alertBox('Suppression impossible : ' + errMsg(e)); }
  }

  // ---------- catalogue des outils (administrateurs) : ce qui est inclus, ce qui est disponible dans d'autres packs ----------
  // le menu de tous les jours ne montre que les outils autorisés ; les outils « disponibles ailleurs » ne se voient qu'ici
  function openCatalogue() {
    const P = myPlan(), T = orgType(), has = (Q, m) => Q.modules === '*' || Q.modules.includes(m), perso = isPerso();
    const rows = MODS.map(([m, l]) => { const inP = has(P, m), inT = T.mods === '*' || T.mods.includes(m);
      const where = Object.values(PLANS).filter(Q => has(Q, m)).map(Q => Q.l).join(', ');
      return `<div class="st-cat ${inP && inT ? 'on' : ''}"><span class="grow"><b>${esc(l)}</b><small>${inP ? (inT ? 'Inclus — visible selon le poste de chacun' : `Inclus, masqué pour « ${esc(T.l)} »`) : 'Disponible avec : ' + esc(where)}</small></span><i>${inP && inT ? '✓' : inP ? '–' : '🔒'}</i></div>`; }).join('');
    sheet(`<div class="st-catl"><p class="muted" style="margin:0 0 8px;font-size:12.5px">Pack ${esc(P.l)} · ${perso ? 'espace personnel' : esc(T.l)}. Les membres ne voient jamais les outils verrouillés : seulement ceux de leur poste.</p>${rows}</div>`, { title: 'Catalogue des outils' });
  }

  // ---------- services de l'organisation (cases à cocher) ----------
  function pickServices(cur) {
    return new Promise((resolve) => {
      let L = [...cur];
      const sh = sheet(`<div class="form"><div class="st-svcs">${TM_SERVICES.filter(x => x.k !== 'externe' && (!SERVICES_LEGACY.includes(x.k) || L.includes(x.k))).map(x => `<button data-s="${x.k}" class="${L.includes(x.k) ? 'on' : ''}" style="--c:${x.c}">${esc(x.l)}</button>`).join('')}</div>
        <small class="muted">Un service retiré reste visible tant qu'un membre y est rattaché.</small>
        <div class="btnrow" style="padding:0"><button class="btn ghost" data-a="c">Annuler</button><button class="btn" data-a="ok">Enregistrer</button></div></div>`, { title: 'Services de l\'organisation' });
      sh.onClose = () => resolve(null);
      const maxS = myPlan().services || 0;
      $$('[data-s]', sh.el).forEach(b => b.onclick = () => { const k = b.dataset.s;
        if (!L.includes(k) && maxS && L.filter(x => x !== 'externe').length >= maxS) return toast(`Pack ${myPlan().l} : ${maxS} services au maximum`);
        L = L.includes(k) ? L.filter(x => x !== k) : [...L, k]; b.classList.toggle('on'); });
      ($('[data-a=c]', sh.el)||{}).onclick = () => sh.close();
      ($('[data-a=ok]', sh.el)||{}).onclick = () => { sh.onClose = null; sh.close(); resolve(L); };
    });
  }

  // ---------- console Super Admin SiteTeam : packs, limites, pack de chaque organisation ----------
  async function superConsole() {
    if (!isSuper()) return;
    const el = document.createElement('div'); el.className = 'fullpage tm-page'; document.body.appendChild(el);
    const unBack = pushBack(() => el.remove());
    let tab = 'packs', orgs = null;
    const draw = async () => {
      el.innerHTML = `<div class="topbar dark"><button class="iconbtn" data-a="x">${icon('back')}</button><h1 style="flex:1;font-size:17px">🛡 Super Admin SiteTeam</h1></div>
        <div class="tm-tabs"><button data-t="packs" class="${tab === 'packs' ? 'on' : ''}">Packs & limites</button><button data-t="orgs" class="${tab === 'orgs' ? 'on' : ''}">Organisations</button><button data-t="cloud" class="${tab === 'cloud' ? 'on' : ''}">Stockage</button></div><div class="tm-body"></div>`;
      ($('[data-a=x]', el)||{}).onclick = () => { unBack(); el.remove(); };
      $$('[data-t]', el).forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
      const body = $('.tm-body', el);
      if (tab === 'packs') {
        body.innerHTML = `<div class="list">${Object.values(PLANS).map(P => `<button class="tm-mem" data-p="${P.k}"><span class="grow"><b>${esc(P.e || '')} ${esc(P.l)}</b><small>${esc(planPrice(P, true))} · ${esc(planUsers(P))} · ${P.projects ? P.projects + ' projet(s)' : 'projets illimités'} · ${P.storageGb} Go · ${P.modules === '*' ? 'tous les outils' : P.modules.length + ' outils'}${P.hier ? ' · hiérarchie' : ''}${P.shares ? ' · groupements' : ''}</small></span>${icon('edit')}</button>`).join('')}</div>
          <p class="muted" style="padding:0 16px;font-size:12.5px">Les changements s'appliquent à tous les téléphones à leur prochaine ouverture, sans nouvelle version.</p>`;
        $$('[data-p]', body).forEach(b => b.onclick = async () => { if (await editPack(PLANS[b.dataset.p])) draw(); });
      }
      if (tab === 'cloud') {
        const C = cloudCfg();
        body.innerHTML = `<div class="tm-box"><b>🗂 Fichiers partagés (Cloud Storage)</b>
            <p>Quand c'est activé, les plans, photos et PDF sont envoyés dans Firebase Storage et arrivent sur les téléphones de l'équipe et des organisations partenaires (selon leurs droits).</p>
            <p>Avant d'activer : projet Firebase en formule <b>Blaze</b> avec une alerte de budget, Storage créé, règles Storage publiées.</p>
            <label class="tm-ck"><input type="checkbox" data-c="on" ${C.on ? 'checked' : ''}> Activer l'envoi des fichiers</label>
            <label>Taille maximale par fichier (Mo)<input type="number" inputmode="numeric" min="1" max="50" data-c="max" value="${C.maxMb || 50}"></label>
            <div class="btnrow" style="padding:0"><button class="btn" data-a="csave">Enregistrer</button><button class="btn ghost small" data-a="crules">Copier les règles Storage</button></div></div>`;
        ($('[data-a=crules]', body)||{}).onclick = () => copyText(STORAGE_RULES);
        ($('[data-a=csave]', body)||{}).onclick = async () => {
          const v = { storage: $('[data-c=on]', body).checked, maxMb: Math.min(50, Math.max(1, +$('[data-c=max]', body).value || 50)) };
          if (v.storage && !C.on && !await confirmBox('Activer l\'envoi des fichiers vers Firebase Storage ?\nVérifiez que la formule Blaze, l\'alerte de budget et les règles Storage sont en place.', 'Activer')) return;
          try { await withTimeout(fs.collection('config').doc('services').set(v, { merge: true })); LS.set('cloud', { on: v.storage, maxMb: v.maxMb }); toast(v.storage ? 'Fichiers partagés activés ✓' : 'Fichiers partagés désactivés'); draw(); }
          catch (e) { alertBox(errMsg(e)); }
        };
      }
      if (tab === 'orgs') {
        if (!orgs) { body.innerHTML = '<div class="empty">Chargement…</div>'; try { const q = await withTimeout(fs.collection('companies').limit(300).get(), 20000); orgs = q.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.name || '').localeCompare(b.name || '')); } catch (e) { body.innerHTML = `<div class="empty">${esc(errMsg(e))}<br>Les règles Firestore v1.0.14 sont-elles publiées ?</div>`; return; } }
        body.innerHTML = orgs.length ? `<div class="list">${orgs.map(o => { const T = orgTypeOf(o.orgType || (o.kind === 'perso' ? 'independant' : 'entreprise')); return `<button class="tm-mem" data-o="${o.id}"><span class="grow"><b>${esc(o.name || '?')}</b><small>${o.kind === 'perso' ? 'Espace personnel' : T.e + ' ' + esc(T.l)} · pack ${esc(planOf(o.plan || PLAN_DEFAULT_COMPANY).l)} · ${esc(planStateOf(o).l)}</small></span>${icon('edit')}</button>`; }).join('')}</div>` : '<div class="empty">Aucune organisation.</div>';
        $$('[data-o]', body).forEach(b => b.onclick = async () => {
          const o = orgs.find(x => x.id === b.dataset.o), cur = planOf(o.plan || PLAN_DEFAULT_COMPANY).k;
          const k = await menu(`${o.name} : pack`, Object.values(PLANS).map(P => ({ label: `${P.e || ''} ${P.l} · ${planPrice(P)}`, value: P.k, checked: P.k === cur })));
          if (!k) return; const stt = await menu('Statut', [{ label: 'Gratuit', value: 'gratuit' }, { label: 'Essai (14 jours de plus)', value: 'essai' }, { label: 'Actif (payé)', value: 'actif' }, { label: 'Suspendu', value: 'suspendu' }]); if (!stt) return;
          try { const extra = stt === 'essai' ? { trialEndsAt: firebase.firestore.Timestamp.fromMillis(Date.now() + 14 * 864e5) } : {}; Object.assign(o, extra); await fs.collection('companies').doc(o.id).update({ plan: k, planStatus: stt, ...extra }); o.plan = k; o.planStatus = stt; if (o.id === S.cid) { S.company.plan = k; S.company.planStatus = stt; LS.set('company', S.company); } toast('Pack mis à jour ✓'); draw(); } catch (e) { alertBox(errMsg(e)); }
        });
      }
    };
    draw();
  }
  function editPack(P) {
    return new Promise((resolve) => {
      const all = P.modules === '*', mods = all ? MODS.map(([m]) => m) : [...P.modules];
      const num = (k, l, v, ph = '') => `<label>${l}<input type="number" inputmode="numeric" min="0" data-n="${k}" value="${v == null ? '' : v}" placeholder="${ph}"></label>`;
      const sh = sheet(`<div class="form">
        <label>Nom affiché<input data-f="l" value="${esc(P.l)}"></label>
        <label>Pour qui<input data-f="for" value="${esc(P.for || '')}"></label>
        ${num('price', 'Prix (MAD/mois) — vide = sur devis', P.price, 'sur devis')}
        ${num('users', 'Comptes inclus (0 = illimité)', P.users)}${num('extraUserPrice', 'Prix par compte supplémentaire (vide = bloqué)', P.extraUserPrice)}
        ${num('projects', 'Projets (0 = illimité)', P.projects)}${num('storageGb', 'Stockage (Go)', P.storageGb)}
        <div class="fld">Si utilisé par une organisation (vide = mêmes valeurs)</div>
        ${num('orgUsers', 'Comptes (organisation)', (P.org || {}).users)}${num('orgProjects', 'Projets (organisation)', (P.org || {}).projects)}${num('orgServices', 'Services max (organisation, 0 = illimité)', (P.org || {}).services)}
        <label class="tm-ck"><input type="checkbox" data-b="perso" ${P.perso ? 'checked' : ''}> Proposé pour l'espace personnel</label>
        <label class="tm-ck"><input type="checkbox" data-b="hier" ${P.hier ? 'checked' : ''}> Hiérarchie (responsable direct, zones)</label>
        <label class="tm-ck"><input type="checkbox" data-b="shares" ${P.shares ? 'checked' : ''}> Groupements / partage avec d'autres organisations</label>
        <div class="fld">Outils inclus</div><label class="tm-ck"><input type="checkbox" data-all ${all ? 'checked' : ''}> Tous les outils (y compris les futurs)</label>
        <div class="tm-projs">${MODS.map(([m, l]) => `<label class="tm-ck"><input type="checkbox" data-m="${m}" ${mods.includes(m) ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>
        <div class="btnrow" style="padding:0"><button class="btn ghost" data-a="c">Annuler</button><button class="btn" data-a="ok">Enregistrer</button></div></div>`, { title: `Pack ${P.l}` });
      sh.onClose = () => resolve(false);
      const E = sh.el, sync = () => $$('[data-m]', E).forEach(c => { c.disabled = $('[data-all]', E).checked; });
      sync(); $('[data-all]', E).onchange = sync;
      ($('[data-a=c]', E)||{}).onclick = () => sh.close();
      ($('[data-a=ok]', E)||{}).onclick = async () => {
        const n = (k) => { const v = $(`[data-n=${k}]`, E).value.trim(); return v === '' ? null : Math.max(0, +v || 0); };
        const v = { l: $('[data-f=l]', E).value.trim() || P.l, for: $('[data-f=for]', E).value.trim(), e: P.e || '', period: P.period || 'mois',
          price: n('price'), users: n('users') || 0, extraUserPrice: n('extraUserPrice'), projects: n('projects') || 0, storageGb: n('storageGb') || 0,
          perso: $('[data-b=perso]', E).checked, hier: $('[data-b=hier]', E).checked, shares: $('[data-b=shares]', E).checked,
          modules: $('[data-all]', E).checked ? '*' : $$('[data-m]', E).filter(c => c.checked).map(c => c.dataset.m) };
        if (v.extraUserPrice == null) delete v.extraUserPrice;
        const og = { users: n('orgUsers'), projects: n('orgProjects'), services: n('orgServices') }; Object.keys(og).forEach(k => og[k] == null && delete og[k]);
        v.org = Object.keys(og).length ? og : null;
        try { await withTimeout(fs.collection('config').doc('plans').set({ [P.k]: v }, { merge: true })); applyPlanCfg({ [P.k]: v }); LS.set('plansCfg', { ...(LS.get('plansCfg') || {}), [P.k]: v });
          toast('Pack enregistré ✓'); sh.onClose = null; sh.close(); resolve(true); } catch (e) { alertBox(errMsg(e) + (e.code === 'permission-denied' ? '\n\nPubliez d\'abord les règles Firestore v1.0.14.' : '')); }
      };
    });
  }

  async function logout() {
    if (!await confirmBox('Se déconnecter de SiteTeam sur ce téléphone ?\n\nVos projets et vos ajouts restent enregistrés sur ce téléphone : à la reconnexion avec le même compte, vous les retrouvez.', 'Se déconnecter')) return;
    // 1.0.406 : on envoie d'abord ce qui n'est pas encore parti vers le cloud ; si l'envoi échoue, l'utilisateur décide (rien n'est jamais effacé du téléphone)
    if (S.ready && typeof Sync !== 'undefined' && Sync.run) {
      let sent = false; const ld = typeof loading === 'function' ? loading('Envoi de vos données avant la déconnexion…') : null;
      try { if (navigator.onLine !== false) { await withTimeout(Sync.run({ quiet: true, force: true }), 45000, 'envoi trop long'); sent = true; } } catch (e) { console.warn('envoi avant déconnexion', e); }
      finally { if (ld) ld.close(); }
      if (!sent && !await confirmBox('Vos dernières modifications ne sont pas encore envoyées au cloud (hors ligne ou envoi impossible).\n\nElles restent sur ce téléphone et partiront à la prochaine connexion. Se déconnecter quand même ?', 'Se déconnecter')) return;
    }
    const uid0 = S.user && S.user.uid;
    // le point de reprise de la synchro est gardé pour CE compte : à la reconnexion, on ne retélécharge pas tout
    try { const pa = LS.get('pullAt'); if (pa && uid0) LS.set('pullAt.' + uid0, pa); } catch (e) {}
    await auth.signOut(); try { Access.clearAll(localStorage, uid0); } catch (e) {} try { Overlay.closeAll("déconnexion"); } catch (e) {} try { sessionStorage.removeItem('st.packasked'); sessionStorage.removeItem('st.preview'); } catch (e) {} ['me', 'cid', 'company', 'members', 'profile', 'pullAt'].forEach(LS.del); location.reload();
  }

  // bandeau de lecture seule
  function decorateSection(sec, root) {
    if (!S.ready) return;
    const L = lvl(SECTION_MOD[sec] || 'projet');
    if (L === 1) { $$('.fab', document).forEach(f => f.remove()); const c = $('#content'); if (c && !$('.tm-ro', c)) c.insertAdjacentHTML('afterbegin', '<div class="tm-ro">👁 Lecture seule — votre poste permet de consulter cette partie</div>'); }
  }

  return {
    boot, push, pull, resetPull, auditRead, lvl, canSection, svcLib, canProject, accessState: () => Access.stateNow(), accessLog: () => Access.history(), ctxKey: () => Access.key(ENVKEY, S.user && S.user.uid, S.cid), isAdmin, openCompany, taille, secureApply, secureOn, saveAffectations, noteProject, projectIds, inviteFlow, inviteFor, shareInvite, canInviteNow: () => canInvite(), logout, decorateSection, removeMember, refreshMembers, logAudit, openAuditLog,
    isSuper, superConsole, orgType, isPerso, tailleList: () => TAILLES, roleList: () => TM_ROLES.map(r => ({ k: r.k, l: r.l, perms: r.perms })), planModules: () => Object.fromEntries(['basic', 'pro', 'business', 'enterprise'].map(k => [k, planOf(k).modules])), companyServices, canInvite, checkLimit, plan: myPlan, openCatalogue, openSwitcher, openCreateSpace, personalCid, switchTo, createService, obtainAutonomeSvc, packAccounts, ensurePackAccount,
    createEntreprise, requestEntService, unlockEntService, entUnlockSuper, entSvcKeys, entHasSvc, entHasAll, ENT_ALL, attach: att, isOwner, deleteEspace, workspaces: () => S.workspaces || [], shared: () => S.shared || [], cid: () => S.cid,
    profil: () => S.profil || {}, planState: () => planStateOf(S.company), collabFlow, qcState, qcAfterPull, qcActivate, qcHistory, qcPushDay, qcDayStatus, createInvite, setAccess, revokeInvite: code => withTimeout(fs.collection('invites').doc(code).update({ status: 'revoque', revokedAt: ts() })), copyText, invitesOf: async () => { const q = await fs.collection('invites').where('cid', '==', S.cid).get(); return q.docs.map(d => ({ code: d.id, ...d.data() })); }, isCollab, canValidateForm, svcOpen,
    openProjectShares, claimShare, openPartners, renderHistory, sharedOf, joinWithCode,
    cloudOn, canCloud, qualityFilesAvailable, qualityFileTransfer, qualityLibraryArchive, qualityReviewAvailable, attestQualityRecolement,
    cloudUpload, cloudDownload, cloudRemove, cloudCfg, storageRules: STORAGE_RULES,
    appCfg, qualityV3, flag, FLAG_DEFS, FLAG_DEFAULT, flagCfg, allFlags, pack: packNow, applyFlags, isOff, featInfo, featGate, checkAnnonces, requestPack, logError, reportIssue, applyPackCode, isFree, askPoste,
    ready: () => S.ready, me: () => S.me, uid: () => S.user && S.user.uid, company: () => S.company, members: () => S.members, rules: FIRESTORE_RULES,
  };
})();
