// ================= Fonctions affichées (par téléphone et par licence) + mises à jour de l'application =================

// ---------- Fonctions (modules) ----------
// Le propriétaire choisit, pour chaque licence, les fonctions visibles chez son ami (ex : retirer « Suivi technique »).
// Chacun peut aussi masquer des fonctions sur son propre téléphone.
const FEATURES = [
  ['avancement', 'Avancement second œuvre (lots · niveaux · locaux)'],
  ['reception', 'Suivi technique · réception, bétonnage, suivis · PV à récupérer'],
  ['tasks', 'Réserves / Tâches'],
  ['photos', 'Photos'],
  ['forms', 'Formulaires QC'],
  ['reports', 'Rapports journaliers'],
  ['constat', 'Constats / NC'],
  ['clauses', 'Clauses techniques'],
  ['models3d', 'Modèles 3D / Maquette 3D'],
  ['calc', 'Calculs & Topo'],
  ['gestion', 'Gestion : stock, rendement, attachements / situations, labo'],
  ['materiaux', 'Matériaux : suivi du ferraillage (tonnage, écarts, stock)'],
  ['planning', 'Planning (Gantt)'],
  ['reunions', 'Réunions de chantier (comptes rendus)'],
  ['rfi', 'RFI : demandes au BET / architecte'],
  ['visa', 'Visas des documents · bordereaux d\'envoi'],
  ['pointage', 'Pointage de la main d\'œuvre'],
  ['hse', 'HSE : sécurité, causeries, EPI, permis'],
  ['labo', 'Laboratoire : béton, slump, sols, essais'],
  ['finance', 'Financier · avenants & ordres de service'],
  ['tce', 'TCE (tous corps d\'état)'],
  ['st', 'Sous-traitants'],
  ['org', 'Organigramme & hiérarchie'],
  ['career', 'Emploi & carrière'],
];
// section du menu → fonction qui la commande (les sections absentes sont toujours visibles)
const SECTION_FEATURE = { reception: 'reception', beton: 'reception', avancement: 'avancement', tasks: 'tasks', photos: 'photos', forms: 'forms', reports: 'reports', constat: 'constat', clauses: 'clauses', models3d: 'models3d', maquette: 'models3d', calc: 'calc', gestion: 'gestion', materiaux: 'materiaux', planning: 'planning', reunions: 'reunions', rfi: 'rfi', visa: 'visa', pointage: 'pointage', hse: 'hse', labo: 'labo', finance: 'finance', avenants: 'finance', tce: 'tce', st: 'st', org: 'org' };

function myFeatures() { try { return JSON.parse(localStorage.getItem('myFeatures') || '{}') || {}; } catch (e) { return {}; } }
// fonction autorisée par la licence (l'ami ne peut pas la réactiver lui-même)
function featAllowed(k) { const L = (typeof Lic !== 'undefined' && Lic.get()) || {}; return !(L.mode === 'user' && L.features && L.features[k] === false); }
function featOn(k) { return featAllowed(k) && myFeatures()[k] !== false; }
function sectionOn(key) { const f = SECTION_FEATURE[key]; return !f || featOn(f); }

// choix des fonctions affichées sur ce téléphone
// feuille d'interrupteurs colorés (activer / désactiver chaque fonction) → renvoie le nouvel état ou null
function featToggles(title, state, keys, { sub } = {}) {
  return new Promise((resolve) => {
    const f = { ...state }; let res = null;
    const ICO = { avancement: '🏗️', reception: '🔩', tasks: '⚠️', photos: '📷', forms: '📋', reports: '📝', constat: '🚫', clauses: '📚', models3d: '🧊', calc: '📐', gestion: '📦', materiaux: '⚖️', planning: '📅', reunions: '🗓️', rfi: '❓', visa: '🛂', pointage: '👷', hse: '🦺', labo: '🧪', finance: '💰', tce: '🏢', st: '🤝', org: '👥', career: '💼' };
    const body = () => `<div class="ft">${sub ? `<p class="ft-sub">${esc(sub)}</p>` : ''}<div class="ft-all"><button class="btn small ghost" data-all="1">Tout activer</button><button class="btn small ghost" data-all="0">Tout désactiver</button><span>${keys.filter(k => f[k] !== false).length} / ${keys.length}</span></div>
      ${keys.map(k => `<button class="ft-r ${f[k] !== false ? 'on' : ''}" data-k="${k}"><span class="ft-e">${ICO[k] || '•'}</span><span class="grow">${esc((FEATURES.find(x => x[0] === k) || [k, k])[1])}</span><i class="ft-sw"><u></u></i></button>`).join('')}
      <button class="btn ft-ok" data-ok>Enregistrer</button></div>`;
    const s = sheet('<div class="ft-w"></div>', { title });
    const w = $('.ft-w', s.el), bind = () => { w.innerHTML = body();
      $$('[data-k]', w).forEach(b => b.onclick = () => { const k = b.dataset.k; f[k] = f[k] === false; b.classList.toggle('on', f[k] !== false); $('.ft-all span', w).textContent = `${keys.filter(k => f[k] !== false).length} / ${keys.length}`; try { navigator.vibrate && navigator.vibrate(8); } catch (e) {} });
      $$('[data-all]', w).forEach(b => b.onclick = () => { keys.forEach(k => f[k] = b.dataset.all === '1'); bind(); });
      ($('[data-ok]', w)||{}).onclick = () => { res = f; s.close(); }; };
    bind(); s.onClose = () => resolve(res);
  });
}
// mode simple : seulement ce qui sert au poste (le reste reste disponible, juste caché)
const SIMPLE_BY_SVC = { qual: ['reception', 'tasks', 'photos', 'forms', 'constat', 'clauses', 'rfi', 'visa', 'labo', 'reports'], trav: ['reception', 'tasks', 'photos', 'reports', 'planning', 'reunions', 'pointage', 'avancement', 'gestion', 'tce', 'st'],
  labo: ['labo', 'reception', 'forms', 'reports', 'photos'], hse: ['hse', 'tasks', 'photos', 'reports', 'reunions'], etu: ['calc', 'models3d', 'rfi', 'visa', 'planning', 'clauses'], log: ['gestion', 'pointage', 'reports'],
  fin: ['finance', 'gestion', 'st', 'tce', 'pointage'], archi: ['rfi', 'visa', 'tasks', 'photos', 'planning', 'reunions'], bet: ['rfi', 'visa', 'labo', 'tasks', 'calc'], bc: ['visa', 'labo', 'tasks', 'constat', 'forms'], mo: ['planning', 'reunions', 'finance', 'tasks', 'reports'], ext: ['rfi', 'visa', 'tasks', 'reports', 'photos'] };
function simpleModeList() { const me = Org.me() || {}, P = Org.poste(); const L = P && P.f && P.f !== ALL_F && P.f.length ? P.f : (SIMPLE_BY_SVC[me.service] || SIMPLE_BY_SVC.trav); return L; }
async function chooseMyFeatures() {
  const P = Org.poste(), v = await menu('Fonctions affichées', [{ label: `✨ Mode simple${P ? ' · ' + P.n : ''} (seulement l'essentiel)`, icon: 'check', value: 'simple' }, { label: 'Tout afficher', icon: 'grid', value: 'all' }, { label: 'Choisir une par une…', icon: 'edit', value: 'pick' }]);
  if (!v) return;
  if (v !== 'pick') { const L = simpleModeList(), cur = myFeatures(); const r = Object.fromEntries(FEATURES.map(([k]) => [k, v === 'all' ? true : (k === 'career' || k === 'org') ? cur[k] !== false : L.includes(k)]));
    try { localStorage.setItem('myFeatures', JSON.stringify(r)); } catch (e) {} toast(v === 'all' ? 'Tout est affiché ✓' : `Mode simple ✓ · ${L.length} fonctions (le reste est caché, pas supprimé)`); if (App.project) renderSection(); else renderHome(); return; }
  const r = await featToggles('Fonctions affichées', myFeatures(), FEATURES.filter(([k]) => featAllowed(k)).map(([k]) => k), { sub: 'Masquez ce qui ne sert pas sur ce téléphone.' });
  if (!r) return; try { localStorage.setItem('myFeatures', JSON.stringify(r)); } catch (e) {}
  if (App.project) renderSection(); else renderHome();
}
// éditeur des fonctions d'une licence (propriétaire) → renvoie l'objet features ou null
async function editLicFeatures(L) {
  return featToggles(`Fonctions de ${L.name || 'la licence'}`, L.features || {}, FEATURES.map(([k]) => k), { sub: 'Vert = activé pour cette personne. Vous pouvez changer à tout moment.' });
}

// ---------- Mises à jour (sans désinstaller : même signature, les données restent) ----------
// SiteTeam : les versions sont publiées comme « siteteam-v1.0.N » (la « latest » du dépôt est l'application Chantier)
const UPD_API = 'https://api.github.com/repos/abdessamadwanted-sudo/Chantierpro/releases?per_page=100';
const UPD_TAG = /^siteteam-v(\d+\.\d+\.\d+)$/;
const UPD_LATEST = 'https://abdessamadwanted-sudo.github.io/Chantierpro/siteteam-app/latest.json';
// même forme qu'une release GitHub, à partir du numéro de version (les fichiers sont dans la release de ce numéro)
function relFromVersion(v) {
  const base = `https://github.com/abdessamadwanted-sudo/Chantierpro/releases/download/siteteam-v${v}/`;
  return { tag_name: 'siteteam-v' + v, body: '', assets: [{ name: 'SiteTeam.apk', browser_download_url: base + 'SiteTeam.apk' }, { name: 'www.zip', browser_download_url: base + 'www.zip' }, { name: 'ota.json', browser_download_url: base + 'ota.json' }] };
}
const relVer = (rel) => String((rel && rel.tag_name) || '').replace(/^siteteam-v/, '').replace(/^v/, '');
const UPD_APK = 'https://github.com/abdessamadwanted-sudo/Chantierpro/releases';
const verNum = (v) => String(v || '').replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
function verCmp(a, b) { const A = verNum(a), B = verNum(b); for (let i = 0; i < Math.max(A.length, B.length); i++) { const d = (A[i] || 0) - (B[i] || 0); if (d) return d; } return 0; }

// version Google Play : les mises à jour passent uniquement par le Play Store (pas d'APK téléchargé, pas de mise à jour rapide)
const PLAY_STORE_BUILD = false;
const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.siteteam.app';
// version figée pour le pack courant (config/app.verByPack, Centre de contrôle), si applicable — fonction pure
// (testée séparément de checkUpdate, qui dépend de APP_VERSION/réseau) : '' = pas de figeage, ce pack suit la
// dernière version publiée. Le Super Admin n'est jamais concerné.
function packPinnedVersion() {
  try {
    if (typeof Team === 'undefined' || !Team.ready || !Team.ready() || Team.isSuper()) return '';
    const vbp = String(((Team.appCfg().verByPack || {})[Team.pack()]) || '').trim();
    return /^\d+\.\d+\.\d+$/.test(vbp) ? vbp : '';
  } catch (e) { return ''; }
}
// Centre de contrôle (admin.js, carte « Mises à jour par pack ») : dernière version publiée, pour remplir
// automatiquement les champs sans la taper à la main — même recherche que checkUpdate() (pages GitHub, puis API
// GitHub en secours), mais indépendante d'APP_VERSION (utilisable aussi en développement). '' si introuvable.
async function fetchLatestVersion() {
  try {
    const r = await Promise.race([fetch(UPD_LATEST + '?t=' + Date.now(), { cache: 'no-store' }), new Promise((_, j) => setTimeout(() => j(new Error('timeout')), 12000))]);
    if (r.ok) { const L = await r.json(); const v = String((L && L.version) || '').replace(/^v/, ''); if (/^\d+\.\d+\.\d+$/.test(v)) return v; }
  } catch (e) { console.warn('dernière version (pages)', e); }
  try {
    const r = await Promise.race([fetch(UPD_API, { headers: { Accept: 'application/vnd.github+json' } }), new Promise((_, j) => setTimeout(() => j(new Error('timeout')), 12000))]);
    if (r.ok) { const list = await r.json(); const rel = (Array.isArray(list) ? list : []).find(x => !x.draft && !x.prerelease && UPD_TAG.test(x.tag_name || '') && (x.assets || []).some(a => /\.apk$/i.test(a.name))); if (rel) return relVer(rel); }
  } catch (e) { console.warn('dernière version', e); }
  return '';
}
async function checkUpdate(manual = false) {
  if (PLAY_STORE_BUILD) { if (manual) openUrl(PLAY_URL); return; }
  const cur = typeof APP_VERSION === 'string' ? APP_VERSION : '';
  if (!/^\d+\.\d+\.\d+$/.test(cur)) { if (manual) alertBox('Version de développement : la mise à jour se fait depuis le téléphone.'); return; }
  // licence avec une version figée par le titulaire : pas de proposition de mise à jour, on va sur SA version
  const LI = (typeof Lic !== 'undefined' && Lic.get()) || {}; if (LI.mode === 'user' && LI.ver) return pinnedUpdate(LI.ver, cur, manual);
  // v1.0.? : figeage par pack (Centre de contrôle, config/app.verByPack) — un pack peut être figé sur une version
  // précise : ses comptes ne voient/reçoivent que cette version, même si une version plus récente est publiée entre-
  // temps pour les autres packs (la publication reste unique côté GitHub ; seule l'offre de mise à jour est filtrée
  // ici, par pack). Vide/absent = ce pack suit la dernière version publiée, comme avant. Le Super Admin n'est jamais
  // concerné (il voit toujours la vraie dernière version, quel que soit le pack dans lequel il se trouve).
  const vbp = packPinnedVersion(); if (vbp) return pinnedUpdate(vbp, cur, manual);
  if (!manual) { let last = 0; try { last = +localStorage.getItem('upd.at') || 0; } catch (e) {} if (Date.now() - last < 15 * 60e3) return; }
  if (navigator.onLine === false) { updState({ state: 'horsligne' }); if (manual) toast('Pas de connexion internet'); return; }
  const ld = manual ? loading('Recherche d\'une mise à jour…') : null;
  let rel = null;
  // v1.1 : 1) fichier « dernière version » publié sur GitHub Pages (rapide, sans limite d'API) ; 2) à défaut, l'API GitHub
  try {
    const r = await Promise.race([fetch(UPD_LATEST + '?t=' + Date.now(), { cache: 'no-store' }), new Promise((_, j) => setTimeout(() => j(new Error('timeout')), 12000))]);
    if (r.ok) { const L = await r.json(); const v = String((L && L.version) || '').replace(/^v/, ''); if (/^\d+\.\d+\.\d+$/.test(v)) rel = relFromVersion(v); }
  } catch (e) { console.warn('maj (pages)', e); }
  if (!rel) {
    try {
      const r = await Promise.race([fetch(UPD_API, { headers: { Accept: 'application/vnd.github+json' } }), new Promise((_, j) => setTimeout(() => j(new Error('timeout')), 12000))]);
      if (r.ok) { const list = await r.json(); rel = (Array.isArray(list) ? list : []).find(x => !x.draft && !x.prerelease && UPD_TAG.test(x.tag_name || '') && (x.assets || []).some(a => /\.apk$/i.test(a.name))) || null; }
    } catch (e) { console.warn('maj', e); }
  }
  if (ld) ld.close();
  try { localStorage.setItem('upd.at', String(Date.now())); } catch (e) {}
  if (!rel || !rel.tag_name) { updState({ state: 'echec' }); if (manual) toast('Impossible de vérifier (internet ?)'); return; }
  const latest = relVer(rel);
  updState({ state: verCmp(latest, cur) > 0 ? 'nouvelle' : 'ajour', latest });
  if (verCmp(latest, cur) > 0) { window._updRel = rel; try { localStorage.setItem('updNotes', JSON.stringify({ v: latest, notes: rel.body || '' })); } catch (e) {} return showUpdate(latest, rel.body || ''); }
  if (manual) toast(`Application à jour ✓ (${cur})`);
}

// état de la dernière vérification (affiché dans « Version ») : à jour / nouvelle version / hors ligne / échec
function updState(o) { try { localStorage.setItem('upd.state', JSON.stringify({ ...o, at: Date.now() })); } catch (e) {} }
const UPD_LABEL = { ajour: ['À jour', '#22c55e'], nouvelle: ['Nouvelle version disponible', '#f59e0b'], horsligne: ['Hors ligne', '#94a3b8'], echec: ['Vérification impossible', '#ef4444'] };
// version installée : paquet web (APP_VERSION) + application Android (versionName / versionCode) + source (APK ou mise à jour rapide)
async function versionInfo() {
  const P = window.Capacitor?.Plugins || {}, o = { web: APP_VERSION, android: null, build: null, ota: false };
  try { if (P.App && P.App.getInfo) { const i = await P.App.getInfo(); o.android = i.version || null; o.build = i.build || null; } } catch (e) {}
  try { const W = OTA_WV(); if (W && W.getServerBasePath) { const r = await W.getServerBasePath(); o.ota = /\/ota\//.test((r && r.path) || ''); } } catch (e) {}
  let st = null; try { st = JSON.parse(localStorage.getItem('upd.state') || 'null'); } catch (e) {}
  return { ...o, last: st };
}
async function showVersion() {
  const draw = async (s) => {
    const V = await versionInfo(), L = V.last, lab = L && UPD_LABEL[L.state];
    s.el.querySelector('.ver-box').innerHTML = `<div class="tm-box"><b>Version de l'application</b>
        <p>Version : <b>${esc(V.web.startsWith('__') ? 'développement' : V.web)}</b>${V.ota ? ' (mise à jour rapide)' : ''}</p>
        ${V.android ? `<p>Application Android : ${esc(V.android)} · build ${esc(V.build || '—')}</p>` : ''}
        <p>Dernière version publiée : ${L && L.latest ? '<b>' + esc(L.latest) + '</b>' : '—'}</p>
        <p>État : ${lab ? `<span class="st-state" style="--c:${lab[1]}">${lab[0]}</span>` : 'pas encore vérifié'}${L ? ` <small class="muted">· ${new Date(L.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>` : ''}</p></div>
      <div class="btnrow" style="padding:0"><button class="btn" data-a="chk">${icon('upload')} Vérifier maintenant</button></div>`;
    s.el.querySelector('[data-a=chk]').onclick = async () => { await checkUpdate(true); draw(s); };
  };
  const s = sheet('<div class="ver-box"><div class="empty">…</div></div>', { title: 'Version' });
  await draw(s);
}
async function pinnedUpdate(ver, cur, manual) {
  if (ver === cur) { if (manual) toast(`Version fixée par le titulaire : v${ver} ✓`); return; }
  if (navigator.onLine === false) return;
  if (document.querySelector('.loading')) return;
  let rel = null; try { const r = await fetch(`https://api.github.com/repos/abdessamadwanted-sudo/Chantierpro/releases/tags/siteteam-v${ver}`, { headers: { Accept: 'application/vnd.github+json' } }); if (r.ok) rel = await r.json(); } catch (e) {}
  if (!rel) { if (manual) toast('Version introuvable'); return; }
  const L = (typeof Lic !== 'undefined' && Lic.get()) || {};
  toast(`Passage à la version v${ver}, choisie par ${L.ownerName || 'le titulaire'}…`);
  window._updRel = rel; setTimeout(() => installUpdate(), 1200);
}
function showUpdate(latest, notes = '') {
  const lines = String(notes).split('\n').map(l => l.trim()).filter(l => l && !/^téléchargez/i.test(l));
  const news = lines.length ? `<div class="upd-notes">${lines.map(l => /^#+\s/.test(l) ? `<b>${esc(l.replace(/^#+\s*/, ''))}</b>` : `<div>• ${esc(l.replace(/^[-*•]\s*/, ''))}</div>`).join('')}</div>` : '';
  if (document.querySelector('.upd-sheet')) return;
  const s = sheet(`<div class="upd-sheet"><div class="upd-ic">⬆️</div>
    <p><b>Nouvelle version ${esc(latest)}</b> disponible (vous avez ${esc(APP_VERSION)}).</p>${news}
    <p class="muted">Installez-la <b>par-dessus</b> l'application : <b>ne la désinstallez pas</b>. Vos projets, plans, photos et réglages restent sur le téléphone.</p>
    <div class="btnrow"><button class="btn ghost" data-a="later">Plus tard</button><button class="btn" data-a="go">${icon('upload')} Mettre à jour</button></div></div>`, { title: 'Mise à jour' });
  ($('[data-a=later]', s.el)||{}).onclick = () => s.close();
  ($('[data-a=go]', s.el)||{}).onclick = () => { s.close(); installUpdate(); };
}

// ---------- Mise à jour rapide (sans réinstaller) : paquet web téléchargé puis chargé à la place de celui de l'APK ----------
// Possible quand la partie native ne change pas (même empreinte). Sinon : installation de l'APK.
// Sécurité : le nouveau paquet ne devient permanent qu'après avoir démarré correctement (sinon, retour automatique à l'ancien).
const NATIVE_ID = '__NATIVE_ID__';
const OTA_WV = () => window.Capacitor?.Plugins?.WebView;
const b64ToBytes = (b64) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
const bytesToB64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const otaVersionInPath = path => /\/ota\/(\d+\.\d+\.\d+)\/?$/.exec(path || '')?.[1];
let otaInstalling = false;
async function otaInstall(rel, ld) {
  if (otaInstalling) return false;
  otaInstalling = true;
  try { return await otaInstallPackage(rel, ld); }
  finally { otaInstalling = false; }
}
async function otaInstallPackage(rel, ld) {
  const P = window.Capacitor?.Plugins || {}, FS = P.Filesystem, WV = OTA_WV();
  if (!FS || !FS.downloadFile || !WV || !WV.setServerBasePath || /^__/.test(NATIVE_ID)) return false;
  try { if (localStorage.getItem('ota.off')) return false; } catch (e) {}
  try { if (localStorage.getItem('ota.bad') === relVer(rel)) return false; } catch (e) {}   // cette version n'a pas démarré correctement ici → APK
  const A = (n) => (rel.assets || []).find(a => a.name === n), aj = A('ota.json'), az = A('www.zip');
  if (!aj || !az) return false;
  const ver = relVer(rel);
  if (!/^\d+\.\d+\.\d+$/.test(ver) || ver === APP_VERSION || localStorage.getItem('ota.try')) return false;
  const previous = otaVersionInPath((await WV.getServerBasePath()).path);
  if (previous === ver) return false;
  await FS.downloadFile({ url: aj.browser_download_url, path: 'ota.json', directory: 'CACHE' });
  const meta = JSON.parse(atob((await FS.readFile({ path: 'ota.json', directory: 'CACHE' })).data));
  if (meta.native !== NATIVE_ID || meta.version !== ver) return false;          // partie native modifiée → APK
  ld.set('Téléchargement de la mise à jour…');
  let h = null; try { if (FS.addListener) h = await FS.addListener('progress', (e) => { if (e && e.contentLength) ld.set(`Téléchargement… ${Math.round(e.bytes / e.contentLength * 100)} %`); }); } catch (e) {}
  try { await FS.downloadFile({ url: az.browser_download_url, path: 'www.zip', directory: 'CACHE', progress: true }); } finally { try { h && h.remove && h.remove(); } catch (e) {} }
  const st = await FS.stat({ path: 'www.zip', directory: 'CACHE' }).catch(() => null);
  if (!Number.isSafeInteger(st?.size) || st.size <= 0 || Number.isSafeInteger(az.size) && st.size !== az.size) throw new Error('téléchargement incomplet');
  ld.set('Préparation…');
  await loadScript('vendor/fflate.min.js');
  let zipBytes = null;
  try { const { uri } = await FS.getUri({ path: 'www.zip', directory: 'CACHE' }); const r = await fetch(window.Capacitor.convertFileSrc(uri)); if (r.ok) zipBytes = new Uint8Array(await r.arrayBuffer()); } catch (e) {}
  if (zipBytes?.length !== st.size) zipBytes = b64ToBytes((await FS.readFile({ path: 'www.zip', directory: 'CACHE' })).data);
  if (zipBytes.length !== st.size) throw new Error('téléchargement incomplet');
  const files = fflate.unzipSync(zipBytes); zipBytes = null;
  const names = Object.keys(files).filter(n => !n.endsWith('/'));
  if (names.length !== meta.files || !files['index.html']?.length ||
      meta.size != null && names.reduce((sum, name) => sum + files[name].length, 0) !== meta.size ||
      names.some(n => n.includes('\\') || n.split('/').some(segment => !segment || segment === '.' || segment === '..'))) throw new Error('paquet incomplet');
  const dir = `ota/${ver}`;
  try { await FS.rmdir({ path: dir, directory: 'DATA', recursive: true }); } catch (e) {}
  let i = 0;
  for (const n of names) { await FS.writeFile({ path: `${dir}/${n}`, data: bytesToB64(files[n]), directory: 'DATA', recursive: true }); files[n] = null; if (++i % 10 === 0) ld.set(`Installation… ${Math.round(i / names.length * 100)} %`); }
  FS.deleteFile({ path: 'www.zip', directory: 'CACHE' }).catch(() => {});
  const { uri } = await FS.getUri({ path: dir, directory: 'DATA' });
  const path = decodeURIComponent(uri.replace(/^file:\/\//, ''));
  localStorage.setItem('ota.try', JSON.stringify({ v: ver, at: Date.now(), previous: previous || null }));
  ld.set('Redémarrage…');
  try { await WV.setServerBasePath({ path }); }
  catch (error) { localStorage.removeItem('ota.try'); throw error; }
  return true;
}
// au démarrage : rendre permanent le paquet qui vient de démarrer, nettoyer les anciens
async function otaBoot() {
  if (PLAY_STORE_BUILD) return;
  const P = window.Capacitor?.Plugins || {}, FS = P.Filesystem, WV = OTA_WV(); if (!FS || !WV || !WV.getServerBasePath) return;
  try {
    const { path } = await WV.getServerBasePath(), cur = otaVersionInPath(path);
    const pending = localStorage.getItem('ota.try'), trial = JSON.parse(pending || 'null');
    if (!cur && localStorage.getItem('ota.recover')) {
      await WV.persistServerBasePath();
      localStorage.removeItem('ota.recover');
    }
    if (!trial) return;
    if (trial.v !== cur || cur !== APP_VERSION) {
      if (!otaInstalling && localStorage.getItem('ota.try') === pending) {
        localStorage.setItem('ota.bad', trial.v);
        localStorage.removeItem('ota.try');
      }
      return;
    }
    let ready = false;
    for (let i = 0; i < 40 && !ready; i++) {
      ready = !!document.querySelector('.home2, .tm-login, .st-onb, .st-gate, .lock-page');
      if (!ready) await new Promise(resolve => setTimeout(resolve, 500));
    }
    if (!ready || localStorage.getItem('ota.try') !== pending || (await WV.getServerBasePath()).path !== path) return;
    await WV.persistServerBasePath();
    localStorage.removeItem('ota.try');
    if (!Object.prototype.hasOwnProperty.call(trial, 'previous')) return;   // paquet posé par un ancien installateur
    const d = await FS.readdir({ path: 'ota', directory: 'DATA' }).catch(() => null);
    for (const f of d?.files || []) {
      if (otaInstalling || localStorage.getItem('ota.try')) break;
      const n = typeof f === 'string' ? f : f.name;
      if (/^\d+\.\d+\.\d+$/.test(n) && n !== cur && n !== trial.previous) await FS.rmdir({ path: `ota/${n}`, directory: 'DATA', recursive: true }).catch(() => {});
    }
  } catch (e) { console.warn('ota', e); }
}

// téléchargement direct dans l'application puis ouverture de l'installateur Android ; sinon, lien dans le navigateur
// - lien exact de la version (pas « latest », qui peut renvoyer une ancienne version en cache → « Application non installée »)
// - nom de fichier unique, anciens APK effacés, taille vérifiée avant d'installer
async function installUpdate() {
  if (otaInstalling) return;
  const P = window.Capacitor?.Plugins || {}, rel = window._updRel || null;
  const asset = rel && (rel.assets || []).find(a => /\.apk$/i.test(a.name));
  const ver = rel ? relVer(rel) : 'latest', url = asset ? asset.browser_download_url : UPD_APK;
  if (rel) {   // d'abord la mise à jour rapide (sans réinstaller)
    const l0 = loading('Recherche de la mise à jour rapide…');
    try { if (await otaInstall(rel, l0)) return; } catch (e) { console.warn('ota', e); toast('Mise à jour rapide impossible (' + (e.message || e) + ') — installation classique'); }
    finally { l0.close(); }
  }
  if (P.Filesystem && P.Filesystem.downloadFile && P.FileOpener) {
    const ld = loading('Téléchargement de la mise à jour…');
    let h = null; const path = `SiteTeam-${ver}-${Date.now() % 100000}.apk`;
    try {
      try { const d = await P.Filesystem.readdir({ path: '', directory: 'CACHE' }); for (const f of d.files || []) { const n = typeof f === 'string' ? f : f.name; if (/^SiteTeam.*\.apk$/i.test(n)) await P.Filesystem.deleteFile({ path: n, directory: 'CACHE' }).catch(() => {}); } } catch (e) {}
      if (P.Filesystem.addListener) h = await P.Filesystem.addListener('progress', (e) => { if (e && e.contentLength) ld.set(`Téléchargement… ${Math.round(e.bytes / e.contentLength * 100)} %`); });
      const r = await P.Filesystem.downloadFile({ url, path, directory: 'CACHE', progress: true });
      const st = await P.Filesystem.stat({ path, directory: 'CACHE' }).catch(() => null);
      if (asset && st && st.size && Math.abs(st.size - asset.size) > 16) throw new Error(`téléchargement incomplet (${Math.round(st.size / 1e6)} / ${Math.round(asset.size / 1e6)} Mo)`);
      const uri = r.path || (await P.Filesystem.getUri({ path, directory: 'CACHE' })).uri;
      ld.close();
      await P.FileOpener.open({ filePath: uri, contentType: 'application/vnd.android.package-archive', openWithDefault: true });
      return;
    } catch (e) { console.warn('maj directe', e); ld.close(); toast('Téléchargement direct impossible : ' + (e.message || e) + ' — ouverture du navigateur'); }
    finally { try { h && h.remove && h.remove(); } catch (e) {} }
  }
  openUrl(url);
  toast('Ouvrez le fichier téléchargé puis « Mettre à jour »');
}

// après une mise à jour : « Nouveautés » affichées une fois
function showWhatsNew() {
  try {
    const cur = typeof APP_VERSION === 'string' ? APP_VERSION : ''; if (!/^\d/.test(cur)) return;
    const seen = localStorage.getItem('seenVer'); localStorage.setItem('seenVer', cur);
    if (!seen || seen === cur) return;
    const N = JSON.parse(localStorage.getItem('updNotes') || 'null'); if (!N || N.v !== cur || !N.notes) return;
    const lines = String(N.notes).split('\n').map(l => l.trim()).filter(Boolean);
    const sh = sheet(`<div class="upd-sheet"><div class="upd-ic">🎉</div><p><b>Mise à jour installée : version ${esc(cur)}</b></p><div class="upd-notes">${lines.map(l => /^#+\s/.test(l) ? `<b>${esc(l.replace(/^#+\s*/, ''))}</b>` : `<div>• ${esc(l.replace(/^[-*•]\s*/, ''))}</div>`).join('')}</div><button class="btn" data-a="ok" style="width:100%">OK</button></div>`, { title: 'Nouveautés' });
    sh.el.querySelector('[data-a=ok]').onclick = () => sh.close();
  } catch (e) {}
}
