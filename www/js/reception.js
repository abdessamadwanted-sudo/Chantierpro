// Tableau de réception journalier (programme de bétonnage / réception de ferraillage)
const REC_STATUS = {
  ok: { label: 'Réceptionné', short: 'OK', color: '#22c55e', mark: '✅' },
  reserve: { label: 'Avec réserve', short: 'Réserve', color: '#f59e0b', mark: '⚠️' },
  pending: { label: 'Non réceptionné', short: 'En attente', color: '#9aa3b2', mark: '⏳' },
  progress: { label: 'En cours', short: 'En cours', color: '#3b82f6', mark: '🔄' },       // bétonnage en cours
};
const NIVEAUX = ['Fondations', 'SSL', 'Mezz', 'RDC', 'R+1', 'R+2', 'R+3', 'R+4', 'R+5', 'R+6', 'R+7', 'R+8', 'Terrasse'];
const recDateLabel = (d) => d ? d.split('-').reverse().join('/') : '';

// ---------- Réception ferraillage / Programme de bétonnage ----------
const isBeton = (kind) => kind === 'Bétonnage';
const kindOf = (d) => d.type === 'Bétonnage' ? 'Bétonnage' : 'Ferraillage';
const recTitle = (kind) => isBeton(kind) ? 'Programme de bétonnage' : 'Réception ferraillage';
const recColHead = (kind) => isBeton(kind) ? 'Élément bétonné' : 'Ferraillage réceptionné';
const stLabel = (kind, st) => isBeton(kind) ? ({ ok: 'Bétonné', progress: 'En cours', reserve: 'Avec défaut', pending: 'Non bétonné' }[st]) : (REC_STATUS[st] || REC_STATUS.pending).label;
const statusesFor = (kind) => isBeton(kind) ? ['ok', 'progress', 'pending'] : ['ok', 'reserve', 'pending'];
// lignes à mettre dans les rapports : en bétonnage, uniquement bétonné + en cours (le « non bétonné » n'apparaît pas)
const reportRows = (kind, rows) => rows.filter(r => r.element && (!isBeton(kind) || r.status !== 'pending'));
const resLabel = (kind) => isBeton(kind) ? 'Défaut' : 'Réserve';                       // ségrégation, nid de cailloux…
const photoLabels = (kind) => isBeton(kind) ? ['Photo défaut', 'Photo réparation'] : ['Photo réserve', 'Photo retour'];
const liftLabel = (kind) => isBeton(kind) ? 'Réparé' : 'Levée';
const pvMissing = (r) => r.element && r.status !== 'pending' && !r.pvRecu && !r.pvExist;
const pvToBet = (r) => (r.pvRecu || r.pvExist) && !r.pvLivre;
const pvBet = (r) => (r.pvRecu || r.pvExist) ? (r.pvLivre ? '<br><small class="bet ok">BET ✓</small>' : '<br><small class="bet no">à livrer BET</small>') : '';
const pvRec = (r) => !!(r.pvRecu || r.pvExist);
// PV : deux marques indépendantes — « Non reçu → Reçu » (récupéré) et « Non livré → Livré » (remis au BET) ; on touche pour basculer
const pvCell = (r, i) => r.element && r.status !== 'pending' ? `<div class="pvq"><button class="pvq-b ${pvRec(r) ? 'ok' : 'no'}" data-pvq="${i}|r">${pvRec(r) ? 'Reçu ✓' : 'Non reçu'}</button><button class="pvq-b ${r.pvLivre ? 'ok' : 'nl'}" data-pvq="${i}|l">${r.pvLivre ? 'Livré ✓' : 'Non livré'}</button></div>` : '';
const CLASSES = ['B20', 'B25', 'B30', 'B35', 'B40', 'C25/30', 'C30/37', 'C35/45', 'C40/50'];
const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const monthLabel = (ym) => { const [y, m] = ym.split('-'); return `${MONTHS[+m - 1]} ${y}`; };

// Message WhatsApp d'un seul ouvrage
const zoneKey = (r) => [isNaN(+r.zone) ? 9999 : +r.zone, String(r.zone || ''), String(r.niv || ''), String(r.element || '')];
const cmpZone = (a, b) => { const x = zoneKey(a), y = zoneKey(b); for (let i = 0; i < x.length; i++) { if (x[i] < y[i]) return -1; if (x[i] > y[i]) return 1; } return 0; };
// Message WhatsApp (même présentation pour 1 ouvrage, une sélection, une zone ou tout le tableau)
const nivRank = (n) => { const i = NIVEAUX.findIndex(x => x.toLowerCase() === String(n || '').trim().toLowerCase()); if (i >= 0) return i; const m = String(n || '').match(/R\s*\+\s*(\d+)/i); return m ? 4 + +m[1] : 999; };
function recMessage(p, day, rows, single = false) {
  const K = kindOf(day), B = isBeton(K);
  rows = reportRows(K, rows).slice().sort(cmpZone);
  // ligne d'un ouvrage : ✅ en réception, • en bétonnage
  const item = (r) => `${B ? '•' : (REC_STATUS[r.status] || REC_STATUS.pending).mark} ${r.element}${B && r.classe ? ` (${r.classe})` : ''}` +
    (r.obs ? `\n     ↳ ${r.status === 'reserve' ? resLabel(K) + ' : ' : ''}${r.obs}` : '') +
    (B && r.status === 'progress' && !/en cours/i.test(r.obs || '') ? `\n     ↳ En cours` : '') +
    (r.status === 'reserve' && r.liftedAt ? `\n     ✔️ ${B ? 'Réparé' : 'Réserve levée'} le ${fmtDate(r.liftedAt)}` : '');
  // Zone → *niveau* (gras) → ouvrages
  const block = (l) => {
    const zs = []; for (const r of l) { const z = String(r.zone || '').trim(); let g = zs.find(x => x.z === z); if (!g) zs.push(g = { z, rows: [] }); g.rows.push(r); }
    return zs.map(g => {
      const nv = []; for (const r of g.rows) { const n = String(r.niv || '').trim(); let h = nv.find(x => x.n === n); if (!h) nv.push(h = { n, rows: [] }); h.rows.push(r); }
      nv.sort((a, b2) => nivRank(a.n) - nivRank(b2.n));
      return `*${g.z ? 'Zone ' + g.z : 'Sans zone'}*\n` + nv.map(h => (h.n ? `*${h.n}*\n` : '') + h.rows.map(item).join('\n')).join('\n');
    }).join('\n\n');
  };
  const head = `*${recTitle(K)} du ${fmtDate(day.date)}*\n`;
  if (B) return head + (rows.length ? '\n' + block(rows) + '\n' : '');
  const sec = (st, title) => { const l = rows.filter(r => r.status === st); return l.length ? (title ? `\n*${title} :*\n` : '\n') + block(l) + '\n' : ''; };
  if (single) return head + sec('ok', '') + sec('reserve', 'Réception avec réserve ⚠️') + sec('pending', 'Non réceptionné ⏳');
  return head + sec('ok', '') + sec('reserve', 'Avec réserve') + sec('pending', 'Non réceptionné');
}
const rowText = (p, day, r) => recMessage(p, day, [r], true);
async function shareRow(p, day, r) {
  const text = rowText(p, day, r);
  const ids = [...(r.photoIds || []), ...(r.anomIds || []), ...(r.retourIds || []), ...(r.croquisId ? [r.croquisId] : [])].slice(0, 10);
  if (!ids.length) return shareWhatsApp(text);
  return sharePhotos(ids, text, r.element || 'ouvrage');
}

// ---- Rappel des PV non reçus
async function missingPvs(pid) {
  const out = [];
  for (const d of await DB.byProject('receptions', pid)) if (kindOf(d) === 'Ferraillage') d.rows.forEach(r => { if (pvMissing(r)) out.push({ d, r }); });
  return out.sort((a, b) => (a.d.date || '').localeCompare(b.d.date || ''));
}
const daysSince = (iso) => Math.max(0, Math.round((new Date(todayISO()) - new Date(iso)) / 864e5));
function goMissingPv() { App.recPv = App.recPv || {}; App.recPv.Ferraillage = true; App.recSearch = {}; App.recNiv = {}; App.section = 'reception'; renderSection(); }
async function pvReminder(p, force) {
  const miss = await missingPvs(p.id);
  if (!miss.length) { if (force) toast('Tous les PV ont été reçus 👍'); return; }
  const key = 'pvRemind_' + p.id;
  try { if (!force && localStorage.getItem(key) === todayISO()) return; localStorage.setItem(key, todayISO()); } catch (e) {}
  const zones = [];
  for (const m of miss) { const z = m.r.zone || '—'; let g = zones.find(x => x.z === z); if (!g) zones.push(g = { z, l: [] }); g.l.push(m); }
  const s = sheet(`<h3>🔔 ${miss.length} PV pas encore reçu(s)</h3>
    <div class="pvrem">${zones.map(g => `<div class="pz">Zone ${esc(g.z)}</div>${g.l.map(({ d, r }) => { const n = daysSince(d.date);
      return `<div class="pr"><div class="grow"><b>${r.niv ? esc(r.niv) + ' — ' : ''}${esc(r.element)}</b><small>Réceptionné le ${fmtDate(d.date)}${r.avec ? ' avec ' + esc(r.avec) : ''}</small></div><span class="age ${n >= 3 ? 'late' : ''}">${n ? n + ' j' : 'auj.'}</span></div>`; }).join('')}`).join('')}</div>
    <div class="btnrow" style="padding:0;margin-top:12px"><button class="btn ghost" data-a="later">Plus tard</button><button class="btn" data-a="see">Voir et cocher</button></div>`);
  ($('[data-a=later]', s.el)||{}).onclick = () => s.close();
  ($('[data-a=see]', s.el)||{}).onclick = () => { s.close(); goMissingPv(); };
}

// envoi des photos (+ texte) : les photos libérées du téléphone sont reprises dans Drive avant l'envoi
async function sharePhotos(ids, text, base = 'pv') {
  const P = window.Capacitor?.Plugins || {};
  const ld = ids.length > 1 ? loading('Préparation des photos…') : null;
  const recs = []; let miss = 0;
  try { for (const id of ids) { const f = await DB.get('files', id); if (f && f.blob) recs.push(f); else miss++; } } finally { ld && ld.close(); }
  if (!recs.length) { await alertBox(`Les photos ne sont pas sur le téléphone${miss ? ` (${miss} dans Google Drive)` : ''}.\nConnectez-vous à internet puis réessayez : elles seront reprises automatiquement.`); return text ? shareWhatsApp(text) : null; }
  if (miss) toast(`${miss} photo(s) introuvable(s) — envoi des ${recs.length} autres`);
  if (!(P.Share && P.Filesystem)) { for (const f of recs) { const u = URL.createObjectURL(f.blob); const a = document.createElement('a'); a.href = u; a.download = (f.name || `${base}.jpg`); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); } toast('Photos téléchargées'); return; }
  try {
    const files = [];
    for (const f of recs) {
      const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = rej; fr.readAsDataURL(f.blob); });
      const ext = /png/.test(f.mime || f.blob.type || '') ? 'png' : /pdf/.test(f.mime || f.blob.type || '') ? 'pdf' : 'jpg';
      const name = `${safeName(base)}_${files.length + 1}.${ext}`;
      await P.Filesystem.writeFile({ path: name, data: b64, directory: 'CACHE' });
      files.push((await P.Filesystem.getUri({ path: name, directory: 'CACHE' })).uri);
    }
    if (text) { try { await navigator.clipboard.writeText(text); } catch (e) {} }   // WhatsApp garde parfois seulement les photos : le texte est aussi copié (coller en légende)
    await P.Share.share({ text: text || undefined, files, dialogTitle: 'Envoyer (WhatsApp…)' });
  } catch (e) { if (!/cancel/i.test(String(e?.message))) alertBox('Envoi impossible : ' + (e.message || e)); }
}

async function renderReceptions(root, kind = 'Ferraillage', scope = null) {
  const p = scope?.project || App.project, view = scope?.filters || App;
  const glass = !!scope || QualityReceptions.glass(p);
  root.classList.toggle('qv-reception', glass);
  const redraw = (next = kind) => renderReceptions(root, next, scope);
  const openDay = scope?.open || openReceptionDay;
  // v1.0.34 : PV de réception réservés au service Qualité (bibliothèque du service) ; les autres gardent le programme de bétonnage
  const noRec = !scope && typeof Team !== 'undefined' && Team.svcLib && Team.svcLib() && !Team.canSection('reception');
  if (noRec && kind === 'Ferraillage') { kind = 'Bétonnage'; App.section = 'beton'; }
  // Demande ponctuelle du bandeau, limitée au projet ouvert.
  const request = !scope && !isBeton(kind) && App.qualityRequest?.project === p.id ? App.qualityRequest.mode : '';
  if(request){ App.qualityRequest=null; App.recTab=null; App.recScope='general'; }
  if (!scope && kind === 'Ferraillage') { try { const n = await carryPending(p.id); if (n) { const u = carryPending.undo; toast(`↪ ${n} ouvrage(s) non réceptionné(s) reporté(s) au lendemain`, { action: 'Annuler', onAction: async () => { await u(); toast('Report annulé ✓'); renderSection(); } }); } } catch (e) { console.warn('report', e); } }
  if (!scope && App.recTab && App.recTab.pid === p.id && typeof SuivisTabs !== 'undefined' && await SuivisTabs.render(root, p, kind)) return;   // onglet « suivi personnalisé »
  const all = (scope ? scope.days : await DB.byProject('receptions', p.id)).filter(d => kindOf(d) === kind).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  view.recSearch = view.recSearch || {}; view.openMonths = view.openMonths || {};
  const q = (view.recSearch[kind] || '').trim().toLowerCase();
  const arr = v => Array.isArray(v) ? v.filter(Boolean) : v ? [v] : [];   // 1.0.405 : chaque filtre accepte plusieurs valeurs (cases à cocher)
  view.recNiv = view.recNiv || {}; const nivA = arr(view.recNiv[kind]), nivF = nivA.join(', ');
  const nivs = [...new Set(all.flatMap(d => d.rows.map(r => (r.niv || '').trim()).filter(Boolean)))].sort((a, b) => { const ia = NIVEAUX.findIndex(n => n.toLowerCase() === a.toLowerCase()), ib = NIVEAUX.findIndex(n => n.toLowerCase() === b.toLowerCase()); return ((ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib)) || a.localeCompare(b); });
  view.recZone = view.recZone || {}; const zoneA = arr(view.recZone[kind]), zoneF = zoneA.join(', ');
  const zonesL = [...new Set(all.flatMap(d => d.rows.map(r => String(r.zone || '').trim()).filter(Boolean)))].sort((a, b) => (parseFloat(a) - parseFloat(b)) || a.localeCompare(b));
  view.recSt = view.recSt || {}; view.recResp = view.recResp || {}; view.recMonth = view.recMonth || {};
  const stA = arr(view.recSt[kind]), respA = arr(view.recResp[kind]), monA = arr(view.recMonth[kind]), stF = stA.join(', '), respF = respA.join(', '), monF = monA.join(', ');
  const resps = [...new Set(all.flatMap(d => d.rows.map(r => String(r.resp || '').trim()).filter(Boolean)))].sort((a, b) => a.localeCompare(b, 'fr'));
  const months = [...new Set(all.map(regMonth).filter(Boolean))];
  // « Mes ouvrages » : périmètre du technicien (ouvrages dont il est responsable ou zones de son affectation) ; la direction voit tout par défaut
  const me = typeof Team !== 'undefined' && Team.me ? Team.me() : null, myName = String(me?.name || '').trim().toLowerCase();
  // Quality Collaboration : dans un projet collaboratif, « Mon suivi technique » = zones de la mission (serveur) ; « Matrice générale » = tout ce qui est autorisé
  const qst = !scope && typeof Team !== 'undefined' && Team.qcState ? Team.qcState(p.id) : null;
  const myZones = qst && qst.restricted ? qst.zones.slice() : String(me?.zone || '').split(/[,;\s]+/).map(z => z.replace(/^zone/i, '').trim()).filter(Boolean);
  view.recMine = view.recMine || {};
  // 1.0.398 : d'où vient-on ? radial « Suivi technique » = espace du technicien (jours et ouvrages, sans Matrice) ;
  // barre de raccourcis du haut = Matrice générale (analyse par zone, niveau, type d'ouvrage). Mémorisé par registre.
  view.recRoute = view.recRoute || {};
  if (App.recScope) view.recRoute[kind] = App.recScope;
  const techSpace = !scope && view.recRoute[kind] === 'mine';
  if (qst && App.recScope) view.recMine[kind] = App.recScope === 'mine';
  App.recScope = null;
  const mineF = !scope && !!view.recMine[kind] && !!(myName || myZones.length || (qst && qst.restricted));
  view.recTech = view.recTech || {}; const techA = qst ? arr(view.recTech[kind]) : [], techF = techA.join(', ');
  view.recType = view.recType || {}; const typeA = arr(view.recType[kind]), typeF = typeA.join(', ');
  view.recDay = view.recDay || {}; const dayA = !scope ? arr(view.recDay[kind]) : [], dayF = dayA.join(', ');   // jours choisis (feuille Filtres)
  const gen = !scope && !techSpace;   // Matrice générale (barre du haut)
  const register = !scope && !isBeton(kind);
  if (request) root.dataset.recPanel = request==='matrix'?'matrix':'months';
  const matrix = register && root.dataset.recPanel==='matrix';
  root.classList.toggle('sl-register',register);
  const typeOfEl = r => (typeof QM !== 'undefined' && QM.typeOfRow) ? QM.typeOfRow(r) : '';   // 1.0.402 : type saisi sur la ligne, sinon déduit du nom
  const typesL = [...new Set(all.flatMap(d => d.rows.filter(r => r.element).map(r => typeOfEl(r))).filter(Boolean))].sort((a, b) => (a === 'Autres') - (b === 'Autres') || a.localeCompare(b, 'fr'));
  const techs = qst ? [...new Set(all.flatMap(d => d.rows.map(r => r.qcCreatedBy).filter(Boolean)))] : [];
  const techName = uid => ((typeof Team !== 'undefined' && Team.members ? Team.members() : []).find(m => m.uid === uid) || {}).name || 'Collaborateur';
  const nFilt = [nivF, zoneF, ...(scope ? [] : [stF, respF, monF, mineF, techF, typeF, dayF])].filter(Boolean).length;   // le pilote Qualité à périmètres garde ses deux filtres   // le pilote Qualité à périmètres garde ses deux filtres
  const inA = (a, v) => !a.length || a.includes(v);
  const matchX = (r, d, ignoreDay) => inA(nivA, (r.niv || '').trim()) && inA(zoneA, String(r.zone || '').trim()) && inA(stA, r.status) &&
    inA(respA, String(r.resp || '').trim()) && (!monA.length || !d || monA.includes(regMonth(d))) && (ignoreDay || !dayA.length || !d || dayA.includes(d.date)) &&
    (!mineF || (qst && qst.restricted ? (!myZones.length || myZones.includes(String(r.zone || '').trim())) : ((myName && String(r.resp || '').trim().toLowerCase() === myName) || myZones.includes(String(r.zone || '').trim())))) &&
    (!techA.length || techA.includes(r.qcCreatedBy)) && inA(typeA, typeOfEl(r));
  const match = (r, d) => matchX(r, d, false);
  view.recPv = view.recPv || {};
  if(request)view.recPv[kind]=request==='missing';
  const pvF = !isBeton(kind) && view.recPv[kind];
  const nMiss = isBeton(kind) ? 0 : all.reduce((a, d) => a + d.rows.filter(pvMissing).length, 0);
  const tba = scope ? null : $('#tbActions');
  if (tba) tba.innerHTML = `<button class="iconbtn" data-a="sync" title="Google Sheets">${globalThis.DockIcons3D?.badge('table') || icon('grid')}</button>`;

  const nPvAll = nMiss;
  const svTabs = !scope && typeof SuivisTabs !== 'undefined' ? await SuivisTabs.tabsHtml(p) : '';   // onglets des suivis personnalisés
  root.innerHTML = `<div class="kseg ${svTabs ? 'sv' : ''} ${noRec && !svTabs ? 'solo' : ''}"><button class="${!isBeton(kind) ? 'on' : ''}" data-k="reception" ${noRec ? 'hidden' : ''}>${globalThis.DockIcons3D?.badge('inspection') || icon('layers')} Réception${nPvAll ? ` <i>${nPvAll}</i>` : ''}</button><button class="${isBeton(kind) ? 'on' : ''}" data-k="beton">${globalThis.DockIcons3D?.badge('beton') || icon('calendar')} Bétonnage</button>${svTabs}</div>
    ${!scope && isBeton(kind) ? decofBanner(p, all) : ''}
    <div class="search">${globalThis.DockIcons3D?.badge('search') || icon('search')}<input placeholder="Rechercher un ouvrage (ex : CR 77, voile…)" value="${esc(view.recSearch[kind] || '')}"></div>
    ${gen ? (() => {   // 1.0.405 : TOUS les filtres derrière l'icône « Filtres » (feuille en menus déroulants à cases) ; ici une seule ligne compacte
      const P = [];   // pastilles : une par valeur choisie
      dayA.forEach(v => P.push(['day', v, fmtDate(v)])); typeA.forEach(v => P.push(['type', v, v])); nivA.forEach(v => P.push(['niv', v, v])); zoneA.forEach(v => P.push(['zone', v, 'Zone ' + v]));
      stA.forEach(v => P.push(['st', v, stLabel(kind, v)])); respA.forEach(v => P.push(['resp', v, v])); monA.forEach(v => P.push(['mon', v, v.split('-').reverse().join('/')])); techA.forEach(v => P.push(['tech', v, techName(v)]));
      if (mineF) P.push(['mine', '', 'Mon suivi']); if (pvF) P.push(['pv', '', 'PV non reçus']);
      return `<div class="rf-bar"><button type="button" class="rf-btn${P.length ? ' on' : ''}" data-a="filt" aria-label="Filtres${P.length ? ', ' + P.length + ' actif(s)' : ''}">${globalThis.DesignBento?.on() ? icon('sliders') : globalThis.DockIcons3D?.badge('filter', '', 'rf-ic') || FILTER_3D}<span>Filtres</span>${P.length ? `<b>${P.length}</b>` : ''}</button>
        <button type="button" class="rf-btn rf-exp" data-a="export" aria-label="Exporter : PDF, Excel, pièces">${globalThis.DockIcons3D?.badge('export') || icon(globalThis.DesignBento?.on() ? 'download' : 'share')}<span>Exporter</span></button>
        ${P.length ? `<div class="rf-pills">${P.map(([k, v, lab]) => `<button type="button" class="rf-pill" data-rm="${k}" data-v="${esc(v)}" aria-label="Retirer ${esc(lab)}">${esc(lab)}<i aria-hidden="true">✕</i></button>`).join('')}<button type="button" class="rf-clr" data-rm="all">Effacer</button></div>` : ''}</div>`; })() : ''}
    <div class="fbar ${scope ? '' : 'fbar-reg'}" ${gen ? 'hidden' : ''}>
      ${gen ? '' : `<button class="fsel ${nivF ? 'on' : ''}" data-f="niv"><small>Niveau</small><b>${esc(nivF || 'Tous')}</b>${icon('chevdown')}</button>
      <button class="fsel ${zoneF ? 'on' : ''}" data-f="zone"><small>Zone</small><b>${esc(zoneF ? 'Zone ' + zoneF : 'Toutes')}</b>${icon('chevdown')}</button>`}
      ${scope ? '' : `
      ${myName || myZones.length || qst ? `<button class="fsel ${mineF ? 'on' : ''}" data-f="mine"><small>${qst ? 'Vue' : 'Périmètre'}</small><b>${qst ? (mineF ? 'Mon suivi technique' : 'Matrice générale') : (mineF ? 'Mes ouvrages' : 'Tous')}</b>${icon('chevdown')}</button>` : ''}
      ${qst && techs.length ? `<button class="fsel ${techF ? 'on' : ''}" data-f="tech"><small>Technicien</small><b>${esc(techF ? techName(techF) : 'Tous')}</b>${icon('chevdown')}</button>` : ''}
      ${typesL.length && techSpace ? `<button class="fsel ${typeF ? 'on' : ''}" data-f="type"><small>Type d’ouvrage</small><b>${esc(typeF || 'Tous')}</b>${icon('chevdown')}</button>` : ''}
      <button class="fsel ${stF ? 'on' : ''}" data-f="st"><small>Statut</small><b>${esc(stF ? stLabel(kind, stF) : 'Tous')}</b>${icon('chevdown')}</button>
      <button class="fsel ${respF ? 'on' : ''}" data-f="resp"><small>Responsable</small><b>${esc(respF || 'Tous')}</b>${icon('chevdown')}</button>
      <button class="fsel ${monF ? 'on' : ''}" data-f="mon"><small>Date</small><b>${esc(monF ? monF.split('-').reverse().join('/') : 'Toutes')}</b>${icon('chevdown')}</button>`}
      ${nFilt ? `<button class="fclear" data-f="clear" title="Effacer">${icon('close')}</button>` : ''}
    </div>
    ${false ? (() => {   // 1.0.399 : filtre rapide (Matrice générale) — type d'ouvrage puis niveau, avec effectifs réels
      const rowsAll = all.flatMap(d => d.rows.filter(r => r.element));
      const nT = t => rowsAll.filter(r => typeOfEl(r) === t && (!nivF || r.niv === nivF)).length, nN = n => rowsAll.filter(r => r.niv === n && (!typeF || typeOfEl(r) === typeF)).length;
      const chip = (a, v, on, lab, n) => `<button type="button" class="rqf-c${on ? ' on' : ''}" data-rqf="${a}" data-v="${esc(v)}" aria-pressed="${on}"><span>${esc(lab)}</span>${n != null ? `<b>${n}</b>` : ''}</button>`;
      return `<div class="rqf" role="group" aria-label="Filtre rapide par type d’ouvrage et niveau">
        <div class="rqf-row"><em>Type</em><div class="rqf-s">${chip('type', '', !typeF, 'Tous', null)}${typesL.map(t => chip('type', t, typeF === t, t, nT(t))).join('')}</div></div>
        <div class="rqf-row"><em>Niveau</em><div class="rqf-s">${chip('niv', '', !nivF, 'Tous', null)}${nivs.map(n => chip('niv', n, nivF === n, n, nN(n))).join('')}</div></div>
        ${zonesL.length ? `<div class="rqf-row"><em>Zone</em><div class="rqf-s">${chip('zone', '', !zoneF, 'Toutes', null)}${zonesL.map(z => chip('zone', z, zoneF === z, 'Zone ' + z, rowsAll.filter(r => String(r.zone || '').trim() === z && (!typeF || typeOfEl(r) === typeF) && (!nivF || r.niv === nivF)).length)).join('')}</div></div>` : ''}</div>`; })() : ''}
    ${!gen && !isBeton(kind) && (nMiss || pvF) ? `<div class="chips niv"><button class="chip pvchip ${pvF ? 'on' : ''}" data-a="pvf">${globalThis.DockIcons3D?.badge('bell') || '🔔'} PV non reçus <b>${nMiss}</b></button></div>` : ''}
    ${register ? `<div class="sl-pages">
      <button data-page="months" aria-pressed="${!matrix&&!pvF}">${icon('calendar')}Mois</button>
      <button data-page="matrix" aria-pressed="${matrix&&!pvF}">${icon('grid')}Matrice</button>
      <button data-page="missing" aria-pressed="${!!pvF}">${icon('alert')}PV manquants</button>
    </div>` : ''}
    <div id="recBody"></div>`;
  $$('.kseg [data-k]', root).forEach(b => b.onclick = () => { if (scope) return scope.switchKind(b.dataset.k === 'beton' ? 'Bétonnage' : 'Ferraillage'); if (App.section !== b.dataset.k) { App.section = b.dataset.k; renderSection(); } });
  if (!scope && typeof SuivisTabs !== 'undefined') SuivisTabs.bind(root, p);
  // barre de partage unique (suit le tableau choisi)
  if (!scope) {
    const sb = document.createElement('div'); sb.className = 'sharebar';
    sb.innerHTML = `<button data-sb>${globalThis.DockIcons3D?.badge('share') || icon('share')} Partager ${isBeton(kind) ? 'le bétonnage' : 'la réception'}…</button>`;
    // 1.0.411 (design Bento) : « Partager » dans la rangée Filtres · Exporter, plus de bouton flottant qui cache les chiffres
    const rfb = (register || globalThis.DesignBento?.on()) && $('.rf-bar .rf-exp', root);
    if (rfb) { sb.classList.add('in'); const t = $('[data-sb]', sb); t.className = 'rf-btn'; t.setAttribute('aria-label', isBeton(kind) ? 'Partager le bétonnage' : 'Partager la réception'); t.innerHTML = `${icon('share')}<span>Partager</span>`; rfb.after(sb); }
    else root.appendChild(sb);
    ($('[data-sb]', sb)||{}).onclick = async () => {
      if (!all.length) return toast('Aucun tableau');
      const d = await menu('Quel jour ?', all.slice(0, 12).map(x => ({ label: `${fmtDate(x.date)} · ${x.rows.filter(r => r.element).length} élément(s)`, icon: 'calendar', value: x.id })));
      if (d) shareDayMenu(p, all.find(x => x.id === d));
    };
  }
  const pvb = $('[data-a=pvf]', root); if (pvb) pvb.onclick = () => { view.recPv[kind] = !pvF; redraw(); };
  // 1.0.402 : retirer une pastille / ouvrir la feuille de filtres
  const ST = { day: view.recDay, type: view.recType, niv: view.recNiv, zone: view.recZone, st: view.recSt, resp: view.recResp, mon: view.recMonth, tech: view.recTech };
  $$('[data-rm]', root).forEach(b => b.onclick = () => { const k = b.dataset.rm, v = b.dataset.v;
    if (k === 'all') { Object.values(ST).forEach(o => o[kind] = []); view.recMine[kind] = false; view.recPv[kind] = false; }
    else if (k === 'mine') view.recMine[kind] = false; else if (k === 'pv') view.recPv[kind] = false; else ST[k][kind] = arr(ST[k][kind]).filter(x => x !== v);
    redraw(); });
  ($('[data-a=filt]', root) || {}).onclick = () => {
    // 1.0.405 : feuille « Filtres » — un menu déroulant par critère (fermé par défaut), cases à cocher (plusieurs valeurs), jours dédoublonnés
    const rowsAll = all.flatMap(d => d.rows.filter(r => r.element).map(r => ({ r, d })));
    const GET = { day: x => x.d.date, type: x => typeOfEl(x.r), niv: x => String(x.r.niv || '').trim(), zone: x => String(x.r.zone || '').trim(), st: x => x.r.status, resp: x => String(x.r.resp || '').trim(), mon: x => regMonth(x.d), tech: x => x.r.qcCreatedBy };
    const cur = () => ({ day: arr(view.recDay[kind]), type: arr(view.recType[kind]), niv: arr(view.recNiv[kind]), zone: arr(view.recZone[kind]), st: arr(view.recSt[kind]), resp: arr(view.recResp[kind]), mon: arr(view.recMonth[kind]), tech: arr(view.recTech[kind]) });
    const cnt = (k, v) => { const c = cur(); return rowsAll.filter(x => Object.keys(GET).every(g => { const sel = g === k ? (v === null ? c[g] : [v]) : c[g]; return !sel.length || sel.includes(GET[g](x)); })).length; };
    const days = [...new Set(all.map(d => d.date).filter(Boolean))].sort().reverse().slice(0, 60);   // une seule entrée par date (plusieurs tableaux le même jour)
    const secs = () => [['day', 'Jour', days.map(x => [x, fmtDate(x)])], ['type', 'Type d’ouvrage', typesL.map(x => [x, x])], ['niv', 'Niveau', nivs.map(x => [x, x])], ['zone', 'Zone', zonesL.map(x => [x, 'Zone ' + x])],
      ['st', 'Statut', statusesFor(kind).map(k => [k, stLabel(kind, k)])], ['resp', 'Responsable', resps.map(x => [x, x])], ['mon', 'Mois', months.map(x => [x, x.split('-').reverse().join('/')])], ...(qst && techs.length ? [['tech', 'Technicien', techs.map(u => [u, techName(u)])]] : [])].filter(x => x[2].length);
    const s = sheet('<div class="rf-sheet"></div>', { title: 'Filtres', quality: glass }), box = $('.rf-sheet', s.el);
    let openK = '';
    const scroller = () => { let e = box; while (e && e !== document.body) { if (e.scrollHeight > e.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) return e; e = e.parentElement; } return null; };
    const draw = () => { const c = cur(), top = (scroller() || {}).scrollTop || 0;
      box.innerHTML = secs().map(([k, lab, opts]) => { const sel = c[k], isOpen = openK === k, names = sel.map(v => (opts.find(o => o[0] === v) || [v, v])[1]);
        return `<section class="rf-sec${isOpen ? ' open' : ''}${sel.length ? ' has' : ''}"><button type="button" class="rf-h" data-open="${k}" aria-expanded="${isOpen}"><h4>${lab}</h4><span class="rf-sum">${sel.length ? esc(names.join(', ')) : 'Tous'}</span>${sel.length ? `<em>${sel.length}</em>` : ''}<u aria-hidden="true">${icon('chevdown')}</u></button>
          ${isOpen ? `<div class="rf-body"><button type="button" class="rf-o rf-all${sel.length ? '' : ' on'}" data-k="${k}" data-v=""><i class="rf-bx" aria-hidden="true"></i><span>Tous</span></button>${opts.map(([v, l]) => { const n = cnt(k, v), on = sel.includes(v); return `<button type="button" class="rf-o${on ? ' on' : ''}${n ? '' : ' zero'}" role="checkbox" aria-checked="${on}" data-k="${k}" data-v="${esc(v)}"><i class="rf-bx" aria-hidden="true"></i><span>${esc(l)}</span><b>${n}</b></button>`; }).join('')}</div>` : ''}</section>`; }).join('')
        + (!isBeton(kind) ? `<section class="rf-sec rf-sec-p"><button type="button" class="rf-h" data-open="pcs" aria-expanded="${openK === 'pcs'}"><h4>Pièces</h4><span class="rf-sum">${[view.recPv[kind] && 'PV non reçus', view.recMine[kind] && 'Mon suivi'].filter(Boolean).join(', ') || 'Toutes'}</span><u aria-hidden="true">${icon('chevdown')}</u></button>
          ${openK === 'pcs' ? `<div class="rf-body"><button type="button" class="rf-o${view.recPv[kind] ? ' on' : ''}" role="checkbox" aria-checked="${!!view.recPv[kind]}" data-k="pv"><i class="rf-bx" aria-hidden="true"></i><span>🔔 PV non reçus</span><b>${nMiss}</b></button>${myName || myZones.length || qst ? `<button type="button" class="rf-o${view.recMine[kind] ? ' on' : ''}" role="checkbox" aria-checked="${!!view.recMine[kind]}" data-k="mine"><i class="rf-bx" aria-hidden="true"></i><span>Mon suivi uniquement</span></button>` : ''}</div>` : ''}</section>` : '')
        + `<div class="btnrow"><button class="btn ghost" data-a="rz">Réinitialiser</button><button class="btn" data-a="ok">Voir ${cnt('day', null)} ouvrage(s)</button></div>`;
      $$('[data-open]', box).forEach(b => b.onclick = () => { openK = openK === b.dataset.open ? '' : b.dataset.open; draw(); });
      $$('.rf-o', box).forEach(b => b.onclick = () => { const k = b.dataset.k, v = b.dataset.v;
        if (k === 'pv') view.recPv[kind] = !view.recPv[kind]; else if (k === 'mine') view.recMine[kind] = !view.recMine[kind];
        else if (!v) ST[k][kind] = []; else { const a = arr(ST[k][kind]); ST[k][kind] = a.includes(v) ? a.filter(x => x !== v) : [...a, v]; }
        redraw(); draw(); });
      ($('[data-a=rz]', box) || {}).onclick = () => { Object.values(ST).forEach(o => o[kind] = []); view.recMine[kind] = false; view.recPv[kind] = false; redraw(); draw(); };
      ($('[data-a=ok]', box) || {}).onclick = () => s.close();
      const sc = scroller(); if (sc) sc.scrollTop = top; };
    draw(); };
  ($('[data-a=export]', root) || {}).onclick = () => { if (typeof QD !== 'undefined' && QD.openExportX) QD.openExportX(p, { kind, all, hits: pvF ? radialHits.filter(h=>pvMissing(h.r)) : radialHits, filterText: [pvF?'PV manquants':'', q, monA.map(monthLabel).join(', '), dayA.map(fmtDate).join(', '), typeA.join(', '), nivA.join(', '), zoneA.length ? 'Zone ' + zoneA.join(', ') : '', stA.map(v => stLabel(kind, v)).join(', '), respA.join(', ')].filter(Boolean).join(' · ') }); else toast('Export indisponible'); };
  $$('[data-rqf]', root).forEach(b => b.onclick = () => { ({ type: view.recType, niv: view.recNiv, zone: view.recZone })[b.dataset.rqf][kind] = b.dataset.v; redraw(); });
  ($('[data-a=qm]', root)||{}).onclick = () => { if (typeof QM !== 'undefined') QM.open(p); };
  $$('[data-f]', root).forEach(b => b.onclick = async () => {
    const f = b.dataset.f;
    if (f === 'mine') { view.recMine[kind] = !view.recMine[kind]; return redraw(); }
    if (f === 'clear') { view.recMine[kind] = false; view.recNiv[kind] = ''; view.recZone[kind] = ''; view.recSt[kind] = ''; view.recResp[kind] = ''; view.recMonth[kind] = ''; view.recTech[kind] = ''; view.recType[kind] = ''; return redraw(); }
    if (f === 'st' || f === 'resp' || f === 'mon' || f === 'tech' || f === 'type') {
      const cfg = { st: [view.recSt, stF, 'Filtrer par statut', 'Tous les statuts', statusesFor(kind).map(k => [k, stLabel(kind, k)])],
        resp: [view.recResp, respF, 'Filtrer par responsable', 'Tous les responsables', resps.map(x => [x, x])],
        mon: [view.recMonth, monF, 'Filtrer par mois', 'Toutes les dates', months.map(x => [x, x.split('-').reverse().join('/')])],
        tech: [view.recTech, techF, 'Filtrer par technicien (créateur)', 'Tous les techniciens', techs.map(u => [u, techName(u)])],
        type: [view.recType, typeF, 'Filtrer par type d’ouvrage', 'Tous les types', typesL.map(x => [x, x])] }[f];
      const v2 = await menu(cfg[2], [{ label: cfg[3], icon: cfg[1] ? 'layers' : 'check', value: '__all' }, ...cfg[4].map(([val, lab]) => ({ label: lab, icon: cfg[1] === val ? 'check' : 'layers', value: val }))], { quality: glass });
      if (v2 == null) return;
      cfg[0][kind] = v2 === '__all' ? '' : v2; return redraw();
    }
    const list = f === 'niv' ? nivs : zonesL, cur = f === 'niv' ? nivF : zoneF;
    const v = await menu(f === 'niv' ? 'Filtrer par niveau' : 'Filtrer par zone', [
      { label: f === 'niv' ? 'Tous les niveaux' : 'Toutes les zones', icon: cur ? 'layers' : 'check', value: '__all' },
      ...list.map(x => ({ label: f === 'niv' ? x : 'Zone ' + x, icon: cur === x ? 'check' : (f === 'niv' ? 'layers' : 'pin'), value: x }))], { quality: glass });
    if (v == null) return;
    (f === 'niv' ? view.recNiv : view.recZone)[kind] = v === '__all' ? '' : v;
    redraw();
  });
  const body = $('#recBody', root);

  $$('[data-page]',root).forEach(b=>b.onclick=()=>{
    root.dataset.recPanel=b.dataset.page;
    view.recPv[kind]=b.dataset.page==='missing';
    redraw();
  });
  const radialHits = [];
    for (const d of all) d.rows.forEach(r => { if (r.element && match(r, d) && (!q || fuzzyHas(`${r.element} ${r.zone} ${r.niv} ${r.obs} ${r.resp || ''} ${r.topo || ''} ${r.labo || ''} ${r.listing || ''}`, q))) radialHits.push({ d, r }); });
  if (!pvF && body && !scope && (register ? matrix : !techSpace) && radialHits.length) mountRecMatrix(body, radialHits, kind,
    { zone: zoneA.length === 1 ? zoneA[0] : '', niv: nivA.length === 1 ? nivA[0] : '', type: typeA.length === 1 ? typeA[0] : '', pick: (dim, v) => { ({ zone: view.recZone, niv: view.recNiv, type: view.recType })[dim][kind] = v ? [v] : []; redraw(); },
      qm: !isBeton(kind) && typeof QM !== 'undefined' && QM.open ? () => QM.open(p) : null,
      // 1.0.402 : tableau de bord relié — jours (sans le filtre jour), statut, PV manquants
      day: dayF,
      setSt: v => { view.recSt[kind] = arr(view.recSt[kind]).includes(v) ? [] : [v]; redraw(); }, setPv: () => { view.recPv[kind] = true; redraw(); } });

  if (register && matrix && !pvF && !radialHits.length) {
    body.innerHTML='<div class="empty">Aucun ouvrage pour cette sélection.</div>';
  } else if (register && matrix && !pvF && !q && !nFilt) {
    body.hidden=true;
  } else if (pvF) {
    const hits = [];
    for (const d of all) d.rows.forEach(r => { if (pvMissing(r) && match(r, d) && (!q || fuzzyHas(`${r.element} ${r.zone} ${r.niv} ${r.avec}`, q))) hits.push({ d, r }); });
    // regroupés par jour de réception, repliables
    const days = []; for (const h of hits) { let g = days.find(x => x.d.id === h.d.id); if (!g) days.push(g = { d: h.d, l: [] }); g.l.push(h); }
    view.pvOpen = view.pvOpen || {};
    if (days.length && !Object.keys(view.pvOpen).length) view.pvOpen[days[0].d.id] = true;
    body.innerHTML = hits.length ? `<div class="section-label">${hits.length} PV pas encore reçu(s) · ${days.length} jour(s)</div>
      ${days.map(g => { const open = !!view.pvOpen[g.d.id], n = daysSince(g.d.date);
        return `<div class="pvday ${open ? 'open' : ''}">
          <button class="pvday-h" data-day="${g.d.id}"><span class="daybox"><b>${(g.d.date || '').slice(8, 10)}</b><small>${MONTHS[+(g.d.date || '0-01').slice(5, 7) - 1].slice(0, 3)}</small></span>
            <div class="grow"><div class="t">${fmtDate(g.d.date)}</div><div class="s">${g.l.length} PV à récupérer · <span style="color:${n >= 3 ? '#ef4444' : '#f59e0b'}">${n ? 'attente ' + n + ' j' : 'aujourd\'hui'}</span></div></div>
            <span class="pvday-n">${g.l.length}</span><span class="chev">${icon('chevdown')}</span></button>
          ${open ? `<div class="pvday-b">${g.l.map(({ r }) => { const i = hits.findIndex(h => h.r === r);
            return `<div class="row pvrow" data-h="${i}"><div class="grow"><div class="title wrap">${r.zone ? 'Zone ' + esc(r.zone) + ' · ' : ''}${r.niv ? esc(r.niv) + ' — ' : ''}${esc(r.element)}</div>
              ${r.avec ? `<div class="sub">avec ${esc(r.avec)}</div>` : ''}</div>
              ${scope ? '' : `<button class="btn small" data-ok="${i}" style="flex:none">${icon('check')} Reçu</button>`}</div>`; }).join('')}
            ${!scope && g.l.length > 1 ? `<button class="pvday-all" data-allday="${g.d.id}">${icon('check')} Tous les PV du ${fmtDate(g.d.date)} reçus</button>` : ''}</div>` : ''}
        </div>`; }).join('')}`
      : `<div class="empty">Tous les PV ont été reçus 👍</div>`;
    $$('[data-day]', body).forEach(h => h.onclick = () => { const id = h.dataset.day; view.pvOpen[id] = !view.pvOpen[id]; redraw(); });
    $$('[data-allday]', body).forEach(btn => btn.onclick = async () => {
      const g = days.find(x => x.d.id === btn.dataset.allday);
      if (!await confirmBox(`Marquer les ${g.l.length} PV du ${fmtDate(g.d.date)} comme reçus ?`, 'Oui, reçus')) return;
      g.l.forEach(({ r }) => { r.pvRecu = true; }); await DB.put('receptions', g.d); toast('PV marqués reçus'); redraw();
    });
    $$('[data-h]', body).forEach(el => el.onclick = async (e) => {
      const { d, r } = hits[+el.dataset.h];
      if (!scope && e.target.closest('[data-ok]')) { r.pvRecu = true; await DB.put('receptions', d); toast('PV marqué reçu'); return redraw(); }
      await openDay(d, { focus: r.id }); if (!scope) redraw();
    });
  } else if (q || nFilt) {
    // Résultats de recherche : où et quand l'ouvrage a été réceptionné
    const hits = radialHits;
    body.innerHTML = hits.length ? `<div class="section-label">${hits.length} résultat(s)${scope ? '' : ` <button class="btn ghost small" data-a="regx" style="margin-left:8px">${icon('share')} Exporter (Excel)</button> <button class="btn ghost small" data-a="regdq">${icon('folder')} Dossier qualité (ZIP)</button>`}</div><div class="list">${hits.map(({ d, r }, i) => `
      <div class="row" data-h="${i}"><span class="rs" style="background:${(REC_STATUS[r.status] || REC_STATUS.pending).color};min-width:74px;text-align:center">${stLabel(kind, r.status)}</span>
        <div class="grow"><div class="title wrap">${esc(r.element)}</div>
        <div class="sub">📅 ${fmtDate(d.date)}${r.zone ? ' · Zone ' + esc(r.zone) : ''}${r.niv ? ' · ' + esc(r.niv) : ''}${r.classe ? ' · ' + esc(r.classe) : ''}${r.resp ? ' · 👷 ' + esc(r.resp) : ''}${r.avec ? ' · avec ' + esc(r.avec) : ''}${!isBeton(kind) && r.status !== 'pending' ? (r.pvRecu ? ' · <span style="color:#22c55e">PV reçu</span>' : ' · <span style="color:#ef4444">PV manquant</span>') : ''}${r.obs ? `<br><span style="color:${r.status === 'reserve' ? '#f59e0b' : 'var(--muted)'}">${esc(r.obs)}</span>` : ''}</div></div>
${!scope && !isBeton(kind) ? `<button class="btn ghost small cp-bet" data-cp="${i}" title="Copier vers le bétonnage">→ Béton</button>` : ''}</div>`).join('')}</div>`
      : `<div class="empty">${mineF ? 'Aucun ouvrage dans votre périmètre (responsable ou zone affectée) · touchez « Périmètre » pour tout afficher' : 'Aucun ouvrage trouvé'}${q ? ` pour « ${esc(q)} »` : ''}${nivF ? ` au niveau ${esc(nivF)}` : ''}${zoneF ? ` en zone ${esc(zoneF)}` : ''}.</div>`;
    const rx = $('[data-a=regx]', body); if (rx) rx.onclick = () => registreCsv(p, hits, kind);
    const rdq = $('[data-a=regdq]', body); if (rdq) rdq.onclick = () => window.QD && QD.openExportCenter(p, null, kind);
    $$('[data-h]', body).forEach(el => el.onclick = async (e) => {
      const { d, r } = hits[+el.dataset.h];
      if (!scope && e.target.closest('[data-cp]')) { e.stopPropagation(); return copyToBeton(d.projectId, [r]); }
      if (!scope && e.target.closest('[data-sh]')) return shareRow(p, d, r);
      await openDay(d, { focus: r.id }); if (!scope) redraw();
    });
  } else if (!all.length) {
    body.innerHTML = `<div class="empty">Aucun tableau pour le moment.${!scope ? '<br>Appuyez sur <b>+</b> pour créer le tableau du jour.' : scope.create ? '<br>Appuyez sur <b>+</b> pour créer un tableau.' : ''}</div>`;
  } else {
    // Mois repliables → jours
    const months = [...new Set(all.map(d => (d.date || '').slice(0, 7)))];
    const curM = todayISO().slice(0, 7);
    for (const m of months) {
      const key = kind + m;
      if (view.openMonths[key] === undefined) view.openMonths[key] = m === months[0] || m === curM;
      const ds = all.filter(d => (d.date || '').slice(0, 7) === m);
      const nEl = ds.reduce((a, d) => a + d.rows.filter(r => r.element).length, 0), nRs = ds.reduce((a, d) => a + d.rows.filter(r => r.status === (isBeton(kind) ? 'progress' : 'reserve')).length, 0);
      const card = document.createElement('div'); card.className = 'card mcard';
      const open = view.openMonths[key];
      const mPv = isBeton(kind) ? 0 : ds.reduce((a, d) => a + d.rows.filter(pvMissing).length, 0);
      card.innerHTML = `<div class="folder-head"><span class="fh-ic">${globalThis.DockIcons3D?.badge('calendar') || icon('calendar')}</span>
        <div class="grow"><div class="title">${monthLabel(m)}</div><div class="sub">${mPv ? `<span class="mpv">${globalThis.DockIcons3D?.badge('bell') || '🔔'} ${mPv} PV</span> · ` : ''}${ds.length} jour(s) · ${nEl} élément(s)${nRs ? ` · <span style="color:${isBeton(kind) ? '#3b82f6' : '#f59e0b'}">${nRs} ${isBeton(kind) ? 'en cours' : 'réserve(s)'}</span>` : ''}</div></div>
        <span class="fh-chev" style="transform:rotate(${open ? 180 : 0}deg)">${icon('chevdown')}</span></div>
        ${open ? `<div class="plan-rows">${ds.map(d => {
          const n = d.rows.filter(r => r.element).length, ok = d.rows.filter(r => r.status === 'ok').length, rs = d.rows.filter(r => r.status === (isBeton(kind) ? 'progress' : 'reserve')).length, np = d.rows.filter(pvMissing).length;
          const tag = isBeton(kind) ? `<span style="color:#15803d">${ok} bétonné(s)</span>` : np ? `<span class="tpv">🔔 ${np} PV non reçu${np > 1 ? 's' : ''}</span>` : (ok ? '<span class="tok">✓ PV complets</span>' : '');
          return `<div class="prow" data-id="${esc(d.id)}"><span class="daybox"><b>${(d.date || '').slice(8, 10)}</b><small>${MONTHS[+(d.date || '0-01').slice(5, 7) - 1].slice(0, 3)}</small></span>
            <div class="nm"><div style="font-size:16px">${fmtDate(d.date)}</div><div style="font-size:13px;color:var(--muted);margin-top:2px">${n} élément(s)${tag ? ' · ' + tag : ''}${rs ? ` · <span style="color:${isBeton(kind) ? '#3b82f6' : '#f59e0b'}">${rs} ${isBeton(kind) ? 'en cours' : 'réserve(s)'}</span>` : ''}${d.syncedAt ? ' · ☁' : ''}</div></div>${icon('chevright')}</div>`;
        }).join('')}</div>` : ''}`;
      body.appendChild(card);
      ($('.folder-head', card)||{}).onclick = () => { view.openMonths[key] = !open; redraw(); };
      $$('.prow[data-id]', card).forEach(r => r.onclick = async () => { await openDay(ds.find(d => d.id === r.dataset.id)); if (!scope) redraw(); });
    }
  }
  if(request==='report' && root.isConnected) $('[data-a=export]',root)?.click();
  const dcb = $('[data-a=decof]', root); if (dcb) dcb.onclick = async () => { await openDecof(p); redraw(); };
  const inp = $('.search input', root);
  inp.oninput = () => { view.recSearch[kind] = inp.value; clearTimeout(inp._t); inp._t = setTimeout(() => redraw().then(() => { const i = $('.search input', root); if (!i || !i.isConnected) return; i.focus(); i.setSelectionRange(i.value.length, i.value.length); }), 250); };
  if (scope) {
    if (scope.create) {
      fab(root, () => scope.create(kind));
      const add = $('.fab', root);
      if (add) add.setAttribute('aria-label', 'Nouveau tableau');
    }
    return;
  }
  ($('[data-a=sync]')||{}).onclick = () => sheetsSetup();
  fab(root, async () => {
    const t0 = todayISO();
    const pick = await menu(isBeton(kind) ? 'Nouveau programme de bétonnage' : 'Nouveau tableau de réception', [
      { label: `Aujourd'hui (${fmtDate(t0)})`, icon: 'calendar', value: 'today' },
      { label: 'Une date passée…', icon: 'history', value: 'past' },
    ]);
    if (!pick) return;
    let today = t0;
    if (pick === 'past') {
      const r = await formSheet('Choisir la date', [{ name: 'date', label: 'Date du tableau', type: 'date', value: t0 }], { okLabel: 'Créer' });
      if (!r || !r.date) return; today = r.date;
    }
    const existing = all.find(d => d.date === today);
    if (existing) { toast(`Le tableau du ${fmtDate(today)} existe déjà`); await openDay(existing); return redraw(); }
    let rows = [];
    const last = all.find(d => (d.date || '') < today);
    if (last && last.rows.some(r => r.status !== 'ok' && r.element)) {
      const v = await menu(`Reprendre les éléments non terminés / avec réserve du ${fmtDate(last.date)} ?`, [
        { label: 'Oui, les reprendre', icon: 'check', value: 'yes' }, { label: 'Non, tableau vide', icon: 'close', value: 'no' }]);
      if (v === 'yes') rows = last.rows.filter(r => r.status !== 'ok' && r.element).map(r => ({ ...r, id: DB.uid(), status: 'pending', photoIds: [], retourIds: [], liftedAt: null, pvRecu: false, obs: r.status === 'reserve' ? `Réserve du ${recDateLabel(last.date).slice(0, 5)} : ${r.obs || ''}` : r.obs }));
    }
    const d = await DB.put('receptions', { projectId: p.id, date: today, type: kind, rows });
    view.openMonths[kind + today.slice(0, 7)] = true;
    await openDay(d); redraw();
  });
}

// ---------- Tableau d'un jour ----------
// ---------- Corbeille (30 jours) : lignes et tableaux supprimés ----------
async function trashPut(projectId, item) {
  const p = await DB.get('projects', projectId); if (!p) return;
  p.trash = (p.trash || []).filter(x => Date.now() - x.t < 30 * 864e5); p.trash.unshift({ id: DB.uid(), t: Date.now(), ...item }); p.trash = p.trash.slice(0, 300);
  await DB.put('projects', p); if (App.project && App.project.id === p.id) App.project.trash = p.trash;
}
async function openTrash(projectId) {
  const p = await DB.get('projects', projectId); const L = (p.trash || []).filter(x => Date.now() - x.t < 30 * 864e5);
  if (!L.length) return toast('La corbeille est vide');
  const lab = (x) => x.kind === 'row' ? `Ligne · ${x.row.niv ? x.row.niv + ' · ' : ''}${x.row.element || '—'} (tableau du ${fmtDate(x.date)})` : `Tableau ${x.day.type === 'Bétonnage' ? 'de bétonnage' : 'de réception'} du ${fmtDate(x.day.date)} · ${x.day.rows.length} ligne(s)`;
  const id = await menu(`Corbeille · ${L.length} élément(s) · 30 jours`, L.map(x => ({ label: `${lab(x)} — supprimé le ${new Date(x.t).toLocaleDateString('fr-FR')}`, icon: 'undo', value: x.id })));
  const x = L.find(y => y.id === id); if (!x) return;
  if (!await confirmBox(`Restaurer ?\n${lab(x)}`, 'Restaurer')) return;
  if (x.kind === 'row') { let d = await DB.get('receptions', x.dayId); if (!d) d = await DB.put('receptions', { projectId, date: x.date, type: x.type || 'Ferraillage', rows: [] }); d.rows.splice(Math.min(x.idx ?? d.rows.length, d.rows.length), 0, x.row); await DB.put('receptions', d); }
  else { const ex = await DB.get('receptions', x.day.id); if (ex) { ex.rows.push(...x.day.rows); await DB.put('receptions', ex); } else await DB.putRaw('receptions', x.day); }
  p.trash = (p.trash || []).filter(y => y.id !== x.id); await DB.put('projects', p);
  toast('Restauré ✓'); if (App.section === 'reception' || App.section === 'beton') renderSection();
}

// ouvrages du tableau de réception non réceptionnés un jour passé → reportés au lendemain (marqués « ✗ Reporté »)
const _nextISO = (d) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + 1); return x.toISOString().slice(0, 10); };
async function carryPending(projectId) {
  const today = todayISO(); let moved = 0; const snap = new Map(), created = [];
  const keep = (d) => { if (!snap.has(d.id)) snap.set(d.id, JSON.parse(JSON.stringify(d))); };
  for (let pass = 0; pass < 10; pass++) {
    const all = (await DB.byProject('receptions', projectId)).filter(d => kindOf(d) === 'Ferraillage');
    const src = all.filter(d => d.date && d.date < today && d.rows.some(r => r.element && r.status === 'pending' && !r.noCarry)).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (!src) break;
    const nd = _nextISO(src.date), take = src.rows.filter(r => r.element && r.status === 'pending' && !r.noCarry);
    keep(src); let dst = all.find(d => d.date === nd); if (dst) keep(dst); else { dst = await DB.put('receptions', { projectId, date: nd, type: 'Ferraillage', rows: [] }); created.push(dst.id); }
    for (const r of take) { if (!dst.rows.some(x => normQ(`${x.niv}|${x.element}`) === normQ(`${r.niv}|${r.element}`))) dst.rows.push({ ...r, id: DB.uid(), repFrom: r.repFrom || src.date }); moved++; }
    src.rows = src.rows.filter(r => !take.includes(r));
    await DB.put('receptions', dst); await DB.put('receptions', src);
  }
  carryPending.undo = moved ? async () => {   // remettre comme avant (et ne plus reporter ces ouvrages automatiquement)
    for (const id of created) await DB.del('receptions', id);
    for (const [id, d] of snap) { if (created.includes(id)) continue; d.rows.forEach(r => { if (r.element && r.status === 'pending') r.noCarry = true; }); await DB.put('receptions', d); }
  } : null;
  return moved;
}
// Même grille et mêmes colonnes pour le tableau projet et le tableau individuel.
// Registre général collaboratif : quatre colonnes métier ajoutées au tableau historique (mêmes lignes, aucun registre parallèle).
const REG_COLS = [['pv', 'PV (fichiers)'], ['topo', 'Fiche Topo'], ['impl', 'Implantation'], ['labo', 'Fiche Labo'], ['listing', 'Listing'], ['resp', 'Responsable ouvrage']];
// 1.0.376 : statut en icône (attente / validé / reporté / réserve) et pièces jointes (PDF / scan) pour Fiche Topo, Fiche Labo et Listing
const RDOC_KEYS = ['pv', 'topo', 'impl', 'labo', 'listing'];   // 1.0.380 : « PV (fichiers) » par ouvrage (photo, caméra, scan, PDF) — distinct de la colonne « PV » reçu / livré
const RDOC_LABEL = { pv: 'PV', topo: 'Fiche Topo', impl: 'Implantation', labo: 'Fiche Labo', listing: 'Listing' };
// V9 Réception : couleurs distinctes et saturées — vert Validé · ambre Réserve · bleu Attente · violet Reporté (le rouge est réservé aux anomalies)
const V9_ST = { ok: '#00865D', reserve: '#B46C00', pending: '#0875D1', report: '#7952D6' };
const REPORT_COLOR = V9_ST.report;
const WAIT_COLOR = V9_ST.pending;
const REC_CRYSTAL = { st_rep: 'deferred', st_warn: 'reserve', st_wait: 'waiting',
  check: 'valid', history: 'history', clock: 'waiting' };
const statusIcon = (K, r) => {
  let ic, color, label; const B = isBeton(K);
  if ((r.repFrom || r.report) && r.status !== 'ok') { ic = 'st_rep'; color = REPORT_COLOR; label = 'Reporté'; }
  else if (r.status === 'ok') { ic = 'check'; color = B ? REC_STATUS.ok.color : V9_ST.ok; label = B ? stLabel(K, 'ok') : 'Validé'; }
  else if (r.status === 'reserve') { ic = 'st_warn'; color = B ? REC_STATUS.reserve.color : V9_ST.reserve; label = resLabel(K); }
  else if (r.status === 'progress') { ic = 'history'; color = REC_STATUS.progress.color; label = 'En cours'; }
  else { ic = B ? 'clock' : 'st_wait'; color = B ? REC_STATUS.pending.color : WAIT_COLOR; label = 'Attente'; }
  return `<span class="rs-i" data-s="${ic}" style="--c:${color}" title="${esc(label)}" role="img" aria-label="${esc(label)}">${globalThis.DockIcons3D?.badge(REC_CRYSTAL[ic]) || icon(ic)}</span>`;
};
statusIcon.label = (K, r) => (r.repFrom || r.report) && r.status !== 'ok' ? 'Reporté' : r.status === 'ok' ? (isBeton(K) ? stLabel(K, 'ok') : 'Validé') : r.status === 'reserve' ? resLabel(K) : r.status === 'progress' ? 'En cours' : 'Attente';
const QDo = () => window.QD || { docIds: (r, k) => (r[k + 'Files'] || []), docState: (r, k) => ((r[k + 'Files'] || []).length ? 'todo' : 'absent') };
const DOC_STATE_ICON = { ok: ['check', 'rd-ok', 'contrôlé conforme'], todo: ['eye', 'rd-chk', 'à contrôler'], nc: ['alert', 'rd-nc', 'non conforme'], na: [null, 'rd-na', 'sans objet'], absent: ['circle', 'rd-todo', 'pas encore fait'] };
// 1.0.379 : coche verte seulement après contrôle autorisé ; pièce remplacée = à recontrôler
// 1.0.398 : « Terminé » coché sans pièce (Labo, Topo, Listing) — visible dans la case, compté comme reçu
const recDone = (r, k) => { const Q = QDo(); return !!(Q.isDone && Q.isDone(r, k)); };
// 1.0.399 : case « Terminé » directement dans le tableau (PV / Topo / Labo / Listing) — sans PDF obligatoire ; la pièce (PDF ou photo)
// reste ajoutable en touchant la cellule. Ligne « Complète » quand les quatre sont cochées (ou reçues).
// 1.0.402 — icône « Filtres » 3D vectorielle (entonnoir violet en relief, reflet net, aucun flou)
const FILTER_3D = `<svg class="rf-ic" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="rfg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C49BF0"/><stop offset=".5" stop-color="#8B3FD1"/><stop offset="1" stop-color="#5B1F9A"/></linearGradient><linearGradient id="rfg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
  <rect x="2" y="3.6" width="28" height="27" rx="8" fill="#4A1880"/><rect x="2" y="2" width="28" height="27" rx="8" fill="url(#rfg1)" stroke="#D8BFF5" stroke-width=".8"/><rect x="4" y="3.4" width="24" height="10" rx="6" fill="url(#rfg2)" fill-opacity=".5"/>
  <path d="M8.6 9.4h14.8l-5.6 6.9v5.4l-3.6 2v-7.4z" fill="#3D1170" fill-opacity=".35" transform="translate(.5 1)"/><path d="M8.6 9.4h14.8l-5.6 6.9v5.4l-3.6 2v-7.4z" fill="#fff" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
const RCHK_LAB = { pv: 'PV', topo: 'Topo', labo: 'Labo', listing: 'Listing', impl: 'Implantation' };
const rchkOn = (r, k) => k === 'pv' ? pvRec(r) || recDone(r, 'pv') : recDone(r, k);
const rchkBtn = (r, k) => `<button type="button" class="rchk${rchkOn(r, k) ? ' on' : ''}" data-rchk="${k}" aria-pressed="${rchkOn(r, k)}" aria-label="${RCHK_LAB[k]} : ${rchkOn(r, k) ? 'terminé' : 'marquer terminé'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg></button>`;
const withChk = (td, r, k, scoped) => scoped || !r.element ? td : td.replace(/^(<td[^>]*>)/, '$1' + rchkBtn(r, k));
const rowComplete = (r) => !!r.element && ['pv', 'topo', 'labo', 'listing'].every(k => rchkOn(r, k));
const toggleRchk = (r, k, by) => { const Q = QDo();
  if (k === 'pv') { const on = !pvRec(r); r.pvRecu = on; r.pvExist = false; r.pvRecuAt = on ? todayISO() : null; return on; }
  const keys = k === 'topo' ? ['topo', 'impl'] : [k], on = !recDone(r, k);
  for (const kk of keys) { if (on) Q.closeColl(r, kk, { by, sansPiece: true }); else Q.reopenColl(r, kk, { by, note: 'case décochée' }); }
  return on; };
const doneTag = (lab) => `<span class="rd rd-done" title="${lab} : terminé" aria-label="${lab} : terminé">✓</span>`;
const docMark = (r, k, lab) => {
  const n = QDo().docIds(r, k).length, st = QDo().docState(r, k), [ic, cl, tx] = DOC_STATE_ICON[st] || DOC_STATE_ICON.absent;
  if (!n && st !== 'na' && recDone(r, k)) return doneTag(lab);
  if (st === 'na') return `<span class="rd rd-na" title="${lab} : sans objet" aria-label="${lab} : sans objet">N/A</span>`;
  if (st === 'absent') return `<span class="rd ${cl}" title="${lab} : ${tx}" aria-label="${lab} : ${tx}">${icon(ic)}</span>`;
  return `<span class="rd ${cl}" title="${lab} : ${tx} (${n})" aria-label="${lab} : ${tx}, ${n} fichier${n > 1 ? 's' : ''}">${icon(ic)}<b>${n}</b></span>`;
};
const recDocVal = (r, k) => RDOC_KEYS.includes(k) ? (QDo().docIds(r, k).length ? `${QDo().docIds(r, k).length} fichier(s)` : '') : (r[k] || '');   // exports : nombre de pièces (jamais les binaires)
const docCell = (r, k, scoped) => {
  const txt = r[k] ? `<small class="rd-t">${esc(r[k])}</small>` : '';
  if (!r.element) return `<td class="c rgc">${txt}</td>`;
  const td = `<td class="c rgc rgd" ${scoped ? '' : `data-rdoc="${k}" role="button" tabindex="0"`}>${docMark(r, k, RDOC_LABEL[k])}${txt}</td>`;
  return k === 'listing' || k === 'impl' ? withChk(td, r, k, scoped) : td;
};
// colonnes photo / croquis : même gestionnaire de pièces
const phCell = (r, k, scoped, inner, cls = '') => `<td class="c ph ${cls}" ${scoped || !r.element ? '' : `data-rdoc="${k}" role="button" tabindex="0"`}>${inner}${r.element && QDo().docIds(r, k).length ? `<i class="rd-dot ${(DOC_STATE_ICON[QDo().docState(r, k)] || [])[1] || ''}"></i>` : ''}</td>`;
// V7 : colonnes composites du tableau (Topo en 3 étapes, Labo 7J / 28J). Lecture seule des pièces existantes : aucune donnée créée ni conclue.
const TOPO_STEPS = [['impl', 'Implantation'], ['coffrage', 'Impl. coffrage'], ['apres', 'Après coulage']];
const topoStepsOf = (r) => { const Q = QDo(), meta = r.docMeta || {}, topo = Q.docIds(r, 'topo');
  return TOPO_STEPS.map(([k, l]) => [l, k === 'impl' ? Q.docIds(r, 'impl').length > 0 || recDone(r, 'impl') : topo.some(id => (meta[id] || {}).sub === k) || recDone(r, 'topo')]); };
const vTopoCell = (r, scoped) => {
  if (!r.element) return '<td class="c vt"></td>';
  const st = topoStepsOf(r), n = st.filter(x => x[1]).length, attr = scoped ? '' : 'data-rdoc="topo" role="button" tabindex="0"';
  const inner = n === 0 ? `<span class="vt-pill vt-0">○ 0/3</span>` : n === 3 ? `<span class="vt-pill vt-3">✓ 3/3</span>` : `<ul class="vt-l">${st.map(([l, ok]) => `<li class="${ok ? 'on' : ''}"><i></i>${l}</li>`).join('')}</ul>`;
  return withChk(`<td class="c vt" ${attr} title="Pièces déposées par étape (le dépôt n’indique pas la conformité)" aria-label="Topo : ${n} étape(s) sur 3 avec pièces">${inner}</td>`, r, 'topo', scoped);
};
const vLaboState = (r, age) => { const Q = QDo(); if (recDone(r, 'labo')) return 'recu'; if (!Q.laboRows) return 'none'; const today = (window.QR && QR.casaToday) ? QR.casaToday() : new Date().toISOString().slice(0, 10), rows = Q.laboRows(r, today).filter(x => x.age === age);
  if (rows.length) return rows.some(x => x.state === 'retard') ? 'retard' : rows.every(x => x.state === 'recu') ? 'recu' : 'avenir';
  const ids = new Set(Q.docIds(r, 'labo')); return Object.keys(r.docMeta || {}).some(id => ids.has(id) && r.docMeta[id].age === age) ? 'recu' : 'none'; };
const VLAB_TXT = { none: 'aucun prélèvement ni résultat', avenir: 'à venir', retard: 'en retard', recu: 'reçu' };
const vLaboCell = (r, age, scoped) => {
  if (!r.element) return '<td class="c vl"></td>';
  const s = vLaboState(r, age), attr = scoped ? '' : 'data-rdoc="labo" role="button" tabindex="0"';
  return `<td class="c vl" ${attr} title="Labo ${age} : ${VLAB_TXT[s]}" aria-label="Labo ${age} : ${VLAB_TXT[s]}"><span class="vl-i vl-${s}">${icon('st_flask')}${s === 'retard' ? '<b class="vl-w">!</b>' : ''}</span></td>`;
};
// V7 One Release : une seule cellule Labo avec deux mini-indicateurs 7J et 28J (jamais deux colonnes)
const vLaboCell2 = (r, scoped) => {
  if (!r.element) return '<td class="c vl"></td>';
  const a = vLaboState(r, '7J'), b = vLaboState(r, '28J'), attr = scoped ? '' : 'data-rdoc="labo" role="button" tabindex="0"';
  const one = (age, s) => `<span class="vl2"><span class="vl-i vl-${s}">${icon('st_flask')}${s === 'retard' ? '<b class="vl-w">!</b>' : ''}</span><em>${age}</em></span>`;
  return withChk(`<td class="c vl" ${attr} title="Labo 7J : ${VLAB_TXT[a]} · 28J : ${VLAB_TXT[b]}" aria-label="Labo 7 jours : ${VLAB_TXT[a]} ; 28 jours : ${VLAB_TXT[b]}">${one('7J', a)}${one('28J', b)}</td>`, r, 'labo', scoped);
};
// Topo compact : collecte 0/3 à 3/3, nombre de fiches, pictogramme de conformité distinct (déposé ≠ conforme)
const topoConf = (r) => { const Q = QDo(), st = ['impl', 'topo'].filter(k => Q.docIds(r, k).length).map(k => Q.docState(r, k));
  return !st.length ? null : st.includes('nc') ? 'nc' : st.every(x => x === 'ok' || x === 'na') ? 'ok' : 'todo'; };
const vTopoCompact = (r, scoped) => {
  if (!r.element) return '<td class="c vt"></td>';
  const Q = QDo(), st = topoStepsOf(r), n = st.filter(x => x[1]).length, nf = Q.docIds(r, 'impl').length + Q.docIds(r, 'topo').length, cf = topoConf(r), na = Q.docState(r, 'topo') === 'na' && Q.docState(r, 'impl') === 'na';
  const CF = { ok: ['check', 'vt-ok', 'contrôlé conforme'], nc: ['close', 'vt-nc', 'non conforme'], todo: ['eye', 'vt-todo', 'à contrôler'] }[cf];
  const attr = scoped ? '' : 'data-rdoc="topo" role="button" tabindex="0"';
  return withChk(`<td class="c vt vtc" ${attr} title="Topo : ${n}/3 étapes avec pièces · ${nf} fiche(s)${CF ? ' · ' + CF[2] : ''}" aria-label="Topo : ${na ? 'sans objet' : n + ' étape(s) sur 3'}, ${nf} fiche(s)${CF ? ', ' + CF[2] : ''}">${na ? '<span class="vt-pill vt-na">N/A</span>' : `<span class="vt-pill ${n === 3 ? 'vt-3' : n ? 'vt-p' : 'vt-0'}">${n === 3 ? '✓' : '○'} ${n}/3</span>`}${nf ? `<small class="vt-n">${nf} fiche${nf > 1 ? 's' : ''}${CF ? ` <i class="vt-cf ${CF[1]}">${icon(CF[0])}</i>` : ''}</small>` : ''}</td>`, r, 'topo', scoped);
};
// PV compact : fichiers + état de contrôle (accès direct aux originaux) et rappel Reçu / Livré
const vPvCompact = (r, scoped) => {
  if (!r.element) return '<td class="c pvc"></td>';
  const attr = scoped ? '' : 'data-rdoc="pv" role="button" tabindex="0"', due = r.status !== 'pending';
  return withChk(`<td class="c pvc pvcc" ${attr}>${docMark(r, 'pv', 'PV')}${due ? `<small class="pvm"><i class="${pvRec(r) ? 'on' : ''}" title="${pvRec(r) ? 'PV reçu' : 'PV non reçu'}">R</i><i class="${r.pvLivre ? 'on' : ''}" title="${r.pvLivre ? 'PV livré' : 'PV non livré'}">L</i></small>` : ''}</td>`, r, 'pv', scoped);
};
// Identité composite : désignation en gras, puis Zone · Niveau · Partie (valeur absente « — », jamais inventée)
const ouvCell = (r, withPart) => !r.element ? '<td class="el oc"></td>' : `<td class="el oc"><b>${esc(r.element)}</b><small>Zone ${esc(String(r.zone || '').trim() || '—')} · ${esc(String(r.niv || '').trim() || '—')}${withPart ? ` · Partie ${esc(String(r.partie || '').trim() || '—')}` : ''}</small></td>`;
// ---- Quality Collaboration : droits de la mission dans un projet collaboratif (null = fonctionnement historique) ----
// L'interface ne fait qu'éviter des refus : c'est le serveur (règles qualityRows) qui applique les rôles et les zones.
const qcRights = (day) => { try { const st = typeof Team !== 'undefined' && Team.qcState ? Team.qcState(day.projectId) : null; return st && st.restricted ? st : null; } catch (e) { return null; } };
const QC_TERRAIN_DOCS = ['photo', 'retour', 'croquis'];
const QC_ROLE_FR = { terrain: 'Technicien terrain', administratif: 'Technicien administratif', mixte: 'Mixte', consultation: 'Consultation', revoked: 'Mission révoquée', suspended: 'Mission suspendue' };
/** motif du refus (texte) ou '' si l'action est permise ; need = 't' (terrain) | 'a' (administratif) | 'create' */
function qcDeny(day, need, zone) {
  const st = qcRights(day); if (!st) return '';
  if (st.none) return `${QC_ROLE_FR[st.role] || 'Mission inactive'} : lecture seule`;
  if (zone != null && typeof QCollab !== 'undefined' && !QCollab.inZone(st, zone)) return 'Zone non attribuée à votre mission';
  if (need === 'create' && !st.create) return `${QC_ROLE_FR[st.role] || st.role} : création d’ouvrage réservée au terrain`;
  if (need === 't' && !st.t) return `${QC_ROLE_FR[st.role] || st.role} : colonne réservée au technicien terrain`;
  if (need === 'a' && !st.a) return `${QC_ROLE_FR[st.role] || st.role} : colonne réservée au technicien administratif`;
  return '';
}
async function recDocFlow(day, r, k, { save, refresh }) {
  const why = qcDeny(day, QC_TERRAIN_DOCS.includes(k) ? 't' : 'a', r.zone);
  if (why) toast(why + ' — consultation des pièces');
  if (window.QD && QD.manage) return QD.manage(day, r, k, { save, refresh, K: kindOf(day), readOnly: !!why });   // 1.0.379 : gestionnaire de pièces complet
  toast('Gestionnaire de pièces indisponible');
}
// ---- 1.0.379 : sélecteur de statut (icônes), colonnes réglables, anneau de complétude documentaire ----
const REC_COLS = {
  Ferraillage: [['zone', 'Zone', 1], ['niv', 'NIV', 1], ['el', 'Ouvrage', 1], ['st', 'Statut'], ['pv', 'PV'], ['vtopo', 'Topo (3 étapes)'], ['vlab', 'Labo (7J · 28J)'], ['pin', 'Plan (📍)'], ['indc', 'Ind. coffrage'], ['indf', 'Ind. ferraillage'], ['avec', 'Réceptionné avec'], ['ob', 'Observation'], ['ph1', 'Photo réserve'], ['ph2', 'Photo retour'], ['sk', 'Croquis'], ['pvf', 'PV (fichiers)'], ['topo', 'Fiche Topo'], ['impl', 'Implantation'], ['labo', 'Fiche Labo'], ['listing', 'Listing'], ['resp', 'Responsable ouvrage']],
  'Bétonnage': [['zone', 'Zone', 1], ['niv', 'NIV', 1], ['el', 'Ouvrage', 1], ['pin', 'Plan (📍)'], ['classe', 'Classe béton'], ['st', 'Statut'], ['ob', 'Observation'], ['ph1', 'Photo défaut'], ['ph2', 'Photo réparation'], ['sk', 'Croquis'], ['decof', 'Décoffrage'], ['pvf', 'PV (fichiers)'], ['topo', 'Fiche Topo'], ['impl', 'Implantation'], ['labo', 'Fiche Labo'], ['listing', 'Listing'], ['resp', 'Responsable ouvrage']] };
const colPrefs = () => { try { return JSON.parse(localStorage.getItem('rec.cols.v1') || '{}') || {}; } catch (e) { return {}; } };
const colSave = (o) => { try { localStorage.setItem('rec.cols.v1', JSON.stringify(o)); } catch (e) {} };
const recColsCss = (K) => {
  const list = REC_COLS[isBeton(K) ? 'Bétonnage' : 'Ferraillage'], pr = colPrefs()[isBeton(K) ? 'Bétonnage' : 'Ferraillage'] || {}, hide = new Set(pr.hide || []), w = pr.w || {};
  return list.map(([k], i) => {
    const n = i + 1, sel = (t) => `table.rec:not(.rec-c5) ${t}:nth-child(${n})`, rules = [];
    if (hide.has(k) && !list[i][2]) rules.push(`${sel('thead th')},${sel('tbody tr[data-i] td')}{display:none}`);
    else if (w[k]) rules.push(`${sel('thead th')},${sel('tbody tr[data-i] td')}{min-width:${+w[k]}px;width:${+w[k]}px;max-width:${+w[k]}px}`);
    return rules.join('');
  }).join('');
};
function recColsSheet(K, done) {
  const key = isBeton(K) ? 'Bétonnage' : 'Ferraillage', list = REC_COLS[key];
  const s = sheet('<div class="rc-cols"></div>', { title: 'Colonnes du tableau' }); const box = $('.rc-cols', s.el);
  const draw = () => {
    const all = colPrefs(), pr = all[key] = all[key] || {}, hide = new Set(pr.hide || []), w = pr.w = pr.w || {};
    box.innerHTML = list.map(([k, t, frozen]) => `<div class="rcc-r"><label><input type="checkbox" data-v="${k}" ${hide.has(k) ? '' : 'checked'} ${frozen ? 'disabled' : ''}> ${esc(t)}${frozen ? ' <small>(figée)</small>' : ''}</label>
      <span class="rcc-w"><button data-w="${k}|-1" aria-label="Plus étroite">−</button><b>${w[k] || 'auto'}</b><button data-w="${k}|1" aria-label="Plus large">+</button></span></div>`).join('') + '<div class="btnrow"><button class="btn ghost" data-a="reset">Réinitialiser</button><button class="btn" data-a="ok">Terminer</button></div>';
    $$('[data-v]', box).forEach(c => c.onchange = () => { const h = new Set(pr.hide || []); c.checked ? h.delete(c.dataset.v) : h.add(c.dataset.v); pr.hide = [...h]; colSave(all); done(); draw(); });
    $$('[data-w]', box).forEach(b => b.onclick = () => { const [k, d] = b.dataset.w.split('|'); const cur = w[k] || 90; const nv = Math.max(44, Math.min(420, cur + (+d) * 20)); w[k] = nv; colSave(all); done(); draw(); });
    ($('[data-a=reset]', box) || {}).onclick = () => { delete all[key]; colSave(all); done(); draw(); };
    ($('[data-a=ok]', box) || {}).onclick = () => s.close();
  };
  draw();
}
async function bulkStatusFlow(day, K, { save, refresh }) {
  if (typeof Team !== 'undefined' && Team.lvl && Team.lvl('reception') < 2) return toast('Modification non autorisée');
  const list = day.rows.map((r, i) => ({ r, i })).filter(x => x.r.element);
  if (!list.length) return toast('Aucun ouvrage dans ce tableau');
  const sh = sheet(`<div class="bulk-h"><label class="selrow"><input type="checkbox" data-all> <b>Tout sélectionner</b> <span data-cnt></span></label></div><div class="bulk-l">${list.map(({ r, i }) => `<label class="selrow"><input type="checkbox" data-j="${i}"><span>${(REC_STATUS[r.status] || REC_STATUS.pending).mark} ${esc([r.zone && 'Zone ' + r.zone, r.niv, r.element].filter(Boolean).join(' · '))}</span></label>`).join('')}</div><button class="btn" data-go disabled>Changer le statut…</button>`, { title: 'Sélection multiple' });
  const el = sh.el, boxes = () => [...el.querySelectorAll('[data-j]')], sel = () => boxes().filter(b => b.checked).map(b => day.rows[+b.dataset.j]);
  const upd = () => { const n = sel().length; el.querySelector('[data-cnt]').textContent = n ? `(${n})` : ''; el.querySelector('[data-go]').disabled = !n; };
  el.querySelector('[data-all]').onchange = e => { boxes().forEach(b => b.checked = e.target.checked); upd(); };
  boxes().forEach(b => b.onchange = upd);
  el.querySelector('[data-go]').onclick = async () => {
    const rows = sel(); if (!rows.length) return;
    const opts = isBeton(K) ? [{ label: 'Bétonné', icon: 'check', value: 'ok' }, { label: 'En cours', icon: 'history', value: 'progress' }, { label: 'Non bétonné', icon: 'clock', value: 'pending' }]
      : [{ label: 'Validé', icon: 'check', value: 'ok' }, { label: 'Réserve', icon: 'st_warn', value: 'reserve' }, { label: 'Reporté', icon: 'st_rep', value: 'report' }, { label: 'Attente', icon: 'st_wait', value: 'pending' }];
    const v = await menu(`Statut pour ${rows.length} ouvrage(s)`, opts); if (!v) return;
    let f = {};
    if (v === 'reserve') { f = await formSheet('Réserve (commune)', [{ name: 'motif', label: 'Motif de la réserve', type: 'textarea', value: '' }, { name: 'echeance', label: 'Échéance de levée', type: 'date', value: '' }], { okLabel: 'Appliquer' }); if (!f) return; }
    if (v === 'report') { f = await formSheet('Report (commun)', [{ name: 'motif', label: 'Motif du report', type: 'textarea', value: '' }, { name: 'date', label: 'Nouvelle date', type: 'date', value: '' }], { okLabel: 'Reporter' }); if (!f) return; }
    if (!(await confirmBox(`Appliquer ce statut à ${rows.length} ouvrage(s) ?`, 'Appliquer'))) return;
    const by = (() => { try { const m = (Team.ready && Team.ready() && Team.me && Team.me()) || {}; return m.name || ''; } catch (e) { return ''; } })();
    const res = TableSort.applyStatus(rows, v, f, { by, at: Date.now() }); if (!res.ok) return toast(res.why);
    await save(); sh.close(); toast(`Statut mis à jour pour ${res.n} ouvrage(s) ✓`); refresh();
  };
}
async function statusPicker(day, r, K, { save, refresh }) {
  if (typeof Team !== 'undefined' && Team.lvl && Team.lvl('reception') < 2) return toast('Modification non autorisée');
  const opts = isBeton(K)
    ? [{ label: 'Bétonné', icon: 'check', value: 'ok' }, { label: 'En cours', icon: 'history', value: 'progress' }, { label: 'Non bétonné', icon: 'clock', value: 'pending' }]
    : [{ label: 'Validé', icon: 'check', value: 'ok' }, { label: 'Réserve', icon: 'st_warn', value: 'reserve' }, { label: 'Reporté', icon: 'st_rep', value: 'report' }, { label: 'Attente', icon: 'st_wait', value: 'pending' }];
  const v = await menu(`Statut · ${r.element || ''}`, opts); if (!v) return;
  const by = (() => { try { const m = (Team.ready && Team.ready() && Team.me && Team.me()) || {}; return m.name || ''; } catch (e) { return ''; } })(), at = Date.now(), from = r.status;
  const log = (to, note) => { r.stHist = r.stHist || []; r.stHist.push({ from, to, by, at, note: note || '' }); if (r.stHist.length > 100) r.stHist = r.stHist.slice(-100); };
  if (v === 'reserve') {
    const f = await formSheet('Réserve', [{ name: 'motif', label: 'Motif de la réserve', type: 'textarea', value: r.reserve?.motif || '' }, { name: 'echeance', label: 'Échéance de levée', type: 'date', value: r.reserve?.echeance || '' }, { name: 'resp', label: 'Responsable', value: r.reserve?.resp || r.resp || '' }], { okLabel: 'Enregistrer la réserve' });
    if (!f) return; if (!f.motif) return toast('Le motif de la réserve est obligatoire');
    r.status = 'reserve'; r.liftedAt = null; r.reserve = { motif: f.motif, echeance: f.echeance, resp: f.resp, by, at }; if (!r.obs) r.obs = f.motif; if (f.resp && !r.resp) r.resp = f.resp; log('reserve', f.motif);
  } else if (v === 'report') {
    const f = await formSheet('Report', [{ name: 'motif', label: 'Motif du report', type: 'textarea', value: r.report?.motif || '' }, { name: 'date', label: 'Nouvelle date', type: 'date', value: r.report?.date || '' }], { okLabel: 'Reporter' });
    if (!f) return; if (!f.motif || !f.date) return toast('Motif et nouvelle date obligatoires');
    r.status = 'pending'; r.report = { motif: f.motif, date: f.date, by, at }; log('report', `${f.motif} → ${f.date}`);
  } else { r.status = v; if (v === 'ok' || v === 'pending') delete r.report; if (v === 'ok') r.liftedAt = r.liftedAt || null; log(v); }
  await save(); toast('Statut mis à jour ✓'); refresh();
}
// anneau de complétude : pièces (topo, labo, listing) contrôlées ou sans objet / total attendu
function docProgress(day) {
  const rows = day.rows.filter(r => r.element), keys = RDOC_KEYS; let done = 0, total = 0, files = 0;
  rows.forEach(r => keys.forEach(k => { total++; const st = QDo().docState(r, k); if (st === 'ok' || st === 'na') done++; files += QDo().docIds(r, k).length; }));
  return { done, total, files, pct: total ? Math.round(done / total * 100) : 0 };
}
const docRing = (day) => { const d = docProgress(day), R = 30, C = 2 * Math.PI * R;
  return `<button class="rec-ring" data-a="ring" aria-label="Complétude documentaire ${d.pct} %, ${d.done} sur ${d.total} pièces contrôlées. Ouvrir le dossier qualité"><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="${R}" class="rg-bg"/><circle cx="36" cy="36" r="${R}" class="rg-fg" stroke-dasharray="${(C * d.pct / 100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 36 36)"/></svg><b>${d.pct}%</b><span><strong>Complétude documentaire</strong><small>${d.done} / ${d.total} pièces contrôlées · ${d.files} fichier${d.files > 1 ? 's' : ''}</small></span></button>`; };

const regMonth = (d) => String(d?.date || '').slice(0, 7);
// V7 One Release : même vue (compacte / détaillée) pour le tableau projet et les tableaux partagés / individuels
const recViewPref = (day) => { if (isBeton(kindOf(day))) return 'detail'; try { return localStorage.getItem('rec.view') === 'compact' ? 'compact' : 'complete'; } catch (e) { return 'complete'; } };
// ---- V9 Réception : vue complète par défaut (toutes les colonnes de premier niveau, Ouvrage figé), colonnes ordonnables / masquables / largeur, par utilisateur ----
const V9_COLS = [['date', 'Date'], ['zone', 'Zone'], ['niv', 'Niveau'], ['partie', 'Partie'], ['otype', 'Type d’ouvrage'], ['st', 'Statut'], ['pv', 'PV réception'], ['topo', 'Fiche Topo'], ['lab7', 'Labo 7J'], ['lab28', 'Labo 28J'], ['listing', 'Listing'], ['photos', 'Photos'], ['reserves', 'Réserves'], ['retours', 'Retours'], ['croquis', 'Croquis'], ['obs', 'Observation'], ['resp', 'Responsable'], ['compl', 'Complétude'], ['dossier', 'Dossier ouvrage'],
  ['impl', 'Implantation'], ['pin', 'Plan (📍)'], ['indc', 'Ind. coff.'], ['indf', 'Ind. fer.'], ['avec', 'Réceptionné avec'], ['refs', 'Réf. Topo / Labo']];
const V9_ADMIN = ['pv', 'topo', 'impl', 'lab7', 'lab28', 'listing', 'dossier', 'compl', 'refs'];   // colonnes administratives (pièces)
const v9Key = () => { let u = ''; try { const m = (typeof Team !== 'undefined' && Team.ready && Team.ready() && Team.me && Team.me()) || {}; u = m.uid || m.id || m.email || ''; } catch (e) {} return 'rec.cols9' + (u ? '.' + String(u).slice(0, 40) : ''); };
const v9Prefs = () => { try { const o = JSON.parse(localStorage.getItem(v9Key()) || '{}') || {}; return { order: Array.isArray(o.order) ? o.order : [], hide: Array.isArray(o.hide) ? o.hide : [], w: o.w && typeof o.w === 'object' ? o.w : {} }; } catch (e) { return { order: [], hide: [], w: {} }; } };
const v9Save = (o) => { try { localStorage.setItem(v9Key(), JSON.stringify(o)); } catch (e) {} };
/** colonnes dans l'ordre de l'utilisateur ; une colonne nouvelle (mise à jour) s'ajoute à sa place par défaut, jamais perdue */
const v9Cols = (pr = v9Prefs()) => { const keys = V9_COLS.map(c => c[0]), ord = pr.order.filter(k => keys.includes(k)); keys.forEach((k, i) => { if (!ord.includes(k)) ord.splice(Math.min(i, ord.length), 0, k); }); return ord.map(k => V9_COLS.find(c => c[0] === k)); };
const nowYmd = () => (window.QR && QR.casaToday) ? QR.casaToday() : todayISO();
const complCell = (day, r, others) => {
  if (!r.element) return '<td class="c compl"></td>';
  const c = (typeof QM !== 'undefined' && QM.rowCompletion) ? QM.rowCompletion(day, r, nowYmd(), others) : null;
  if (!c || c.rate == null) return `<td class="c compl" title="Aucune pièce exigible à ce jour (contrôle non réalisé ou tout N/A)${c && c.futur ? ' · ' + c.futur + ' à échéance future' : ''}"><span class="cp cp-na">N/A</span></td>`;
  const pc = Math.round(c.rate * 100);
  return `<td class="c compl" title="${c.r} pièce(s) requise(s) reçue(s) sur ${c.n} applicable(s) et échue(s)${c.futur ? ' · ' + c.futur + ' à échéance future' : ''}" aria-label="Complétude ${pc} %, ${c.r} sur ${c.n}"><span class="cp ${pc === 100 ? 'cp-ok' : pc ? 'cp-p' : 'cp-0'}">${pc} %</span><small>${c.r}/${c.n}</small></td>`;
};
/** V9 : statistiques documentaires réelles du jour (complétude = requises reçues ÷ requises applicables échues ; N/A si 0) ; détail par catégorie au toucher */
function dayStats(day, others, open) {
  if (typeof QM === 'undefined' || !QM.obligations) return docRing(day);
  const today = nowYmd(), per = QM.period('jour', day.date), obls = QM.obligations([day, ...(others || []).filter(d => d && d.type === 'Bétonnage')]);
  const sc = QM.scope(obls, { from: null, to: today < day.date ? day.date : today }, { mode: 'cumul', today }), list = sc.list.filter(o => o.dayId === day.id), fut = sc.futur.filter(o => o.dayId === day.id && !o.na && o.due).length;
  const all = QM.calc(list), pct = all.rRate == null ? null : Math.round(all.rRate * 100), R = 30, C = 2 * Math.PI * R;
  const rows = QM.VCATS.map(c => [c, QM.calc(list.filter(o => QM.catOf(o) === c)), sc.futur.filter(o => o.dayId === day.id && !o.na && o.due && QM.catOf(o) === c).length]);
  return `<div class="rec-st9"><button class="rec-ring" data-a="ring" aria-expanded="${!!open}" aria-label="Complétude documentaire ${pct == null ? 'non applicable' : pct + ' %'}, ${all.r} reçues sur ${all.n} requises. ${open ? 'Masquer' : 'Afficher'} le détail"><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="${R}" class="rg-bg"/>${pct ? `<circle cx="36" cy="36" r="${R}" class="rg-fg" stroke-dasharray="${(C * pct / 100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 36 36)"/>` : ''}</svg><b>${pct == null ? 'N/A' : pct + '%'}</b><span><strong>Complétude documentaire</strong><small>${all.r} / ${all.n} pièces requises reçues · ${all.l} livrée(s)${fut ? ` · ${fut} à échéance future` : ''}${all.late ? ` · ${all.late} en retard` : ''}</small></span></button>
    ${open ? `<table class="st9-t"><thead><tr><th>Pièce</th><th>Requises</th><th>Reçues</th><th>Non reçues</th><th>Livrées</th><th>N/A</th><th>Futures</th></tr></thead><tbody>${rows.map(([c, q, f]) => `<tr><th scope="row">${esc(c)}</th><td>${q.n}</td><td class="ok">${q.r}</td><td class="${q.missing ? 'ko' : ''}">${q.missing}</td><td>${q.l}</td><td>${q.na}</td><td>${f}</td></tr>`).join('')}</tbody></table><small class="st9-n">Requises = contrôles réalisés (Validé / Réserve) ; Labo par prélèvement, échéance J+7 / J+28 ; Topo après coulage dû à la date réelle de bétonnage. Photos et croquis facultatifs non comptés. Reçu ≠ conforme.</small>` : ''}</div>`;
}
function receptionGridV9(p, day, { moveSel = -1, selId = null, scoped = false, editable = false, others = [] } = {}) {
  const K = kindOf(day), pr = v9Prefs(), hide = new Set(pr.hide), cols = v9Cols(pr).filter(([k]) => !hide.has(k)), Q = QDo();
  const wStyle = k => pr.w[k] ? ` style="min-width:${+pr.w[k]}px;width:${+pr.w[k]}px"` : '';
  const txt = v => { const t = String(v == null ? '' : v).trim(); return t ? esc(t) : '<span class="nv">—</span>'; };
  const nfiles = r => ['pv', 'topo', 'impl', 'labo', 'listing', 'photo', 'retour', 'croquis'].reduce((a, k) => a + Q.docIds(r, k).length, 0);
  const td = {
    date: () => `<td class="c dt">${esc(recDateLabel(day.date))}</td>`,
    zone: r => `<td class="c">${r.element ? txt(r.zone) : ''}</td>`, niv: r => `<td class="c">${r.element ? txt(r.niv) : ''}</td>`, partie: r => `<td class="c">${r.element ? txt(r.partie) : ''}</td>`,
    st: r => `<td class="c st-c" ${scoped || !r.element ? '' : 'data-stp role="button" tabindex="0" aria-haspopup="dialog"'}>${statusIcon(K, r)}${r.element ? `<small class="st-l">${esc(statusIcon.label(K, r))}</small>` : ''}${r.status === 'reserve' && r.liftedAt ? `<br><span class="rs" style="background:#00865D;margin-top:4px">${liftLabel(K)} ${recDateLabel(r.liftedAt).slice(0, 5)}</span>` : ''}</td>`,
    pv: (r, i) => !r.element ? '<td class="c pvc"></td>' : withChk(`<td class="c pvc pv9">${scoped ? (r.status !== 'pending' ? `<small>${pvRec(r) ? 'Reçu' : 'Non reçu'}</small>` : '') : (r.status !== 'pending' ? pvCell(r, i) : '')}<span class="pv9-f" ${scoped ? '' : 'data-rdoc="pv" role="button" tabindex="0"'}>${docMark(r, 'pv', 'PV')}</span></td>`, r, 'pv', scoped),
    topo: r => vTopoCompact(r, scoped), lab7: r => withChk(vLaboCell(r, '7J', scoped), r, 'labo', scoped), lab28: r => vLaboCell(r, '28J', scoped), listing: r => docCell(r, 'listing', scoped), impl: r => docCell(r, 'impl', scoped),
    photos: r => phCell(r, 'photo', scoped, (r.photoIds || []).length ? `📷 ${r.photoIds.length}` : ''),
    reserves: r => phCell(r, 'photo', scoped, `${(r.anomIds || []).length ? `<span class="an">⚠ ${r.anomIds.length}</span>` : ''}${r.status === 'reserve' && r.reserve && r.reserve.motif ? `<small class="rv-m" title="${esc(r.reserve.motif)}">${esc(r.reserve.motif)}</small>` : ''}`, 'rv'),
    retours: r => phCell(r, 'retour', scoped, (r.retourIds || []).length ? `📷 ${r.retourIds.length}` : ''),
    croquis: r => phCell(r, 'croquis', scoped, !scoped && r.croquisId ? `<img data-sk="${r.croquisId}" alt="✏️">` : (r.croquisId ? '✏️' : ''), 'sk'),
    obs: r => `<td class="ob">${esc(r.obs || '')}</td>`, otype: r => !r.element ? '<td class="c"></td>' : (r.otype ? `<td class="c otc">${esc(QM.typeOfRow(r))}</td>` : `<td class="c otc auto" title="Déduit du nom — touchez la ligne pour le préciser">${esc(typeof QM !== 'undefined' && QM.typeOf ? QM.typeOf(r.element) : '')}</td>`), resp: r => `<td class="c">${esc(r.resp || '')}</td>`,
    compl: r => complCell(day, r, others),
    dossier: (r, i) => !r.element ? '<td class="c"></td>' : `<td class="c dos">${scoped ? `<small>${nfiles(r)} pièce(s)</small>` : `<button type="button" class="rc-dos" data-dos="${i}" aria-label="Dossier de l’ouvrage ${esc(r.element)} : ${nfiles(r)} pièce(s)">${icon('folder')}<b>${nfiles(r)}</b></button>`}</td>`,
    pin: (r, i) => `<td class="c pinc">${!scoped && r.element ? `<button class="rc-pin ${r.pinId ? 'on' : ''}" data-rpin="${i}" title="${r.pinId ? 'Lié au plan — voir sur le plan' : 'Pas encore lié à un plan — placer sur le plan'}" aria-label="${r.pinId ? 'Lié au plan' : 'Non lié au plan'}">${icon('pin')}</button>` : ''}</td>`,
    indc: r => `<td class="c ix">${indCell(r.indCof, r.indCofD)}</td>`, indf: r => `<td class="c ix">${indCell(r.indFer, r.indFerD)}</td>`, avec: r => `<td class="c">${esc(r.avec || '')}</td>`,
    refs: r => `<td class="c rgc">${[r.topo && 'Topo ' + esc(r.topo), r.labo && 'Labo ' + esc(r.labo)].filter(Boolean).join('<br>')}</td>`,
  };
  return `<table class="rec rec-v9">
    <thead><tr><th class="el">${recColHead(K)}</th>${cols.map(([k, l]) => `<th data-col="${k}"${wStyle(k)}>${esc(l)}</th>`).join('')}</tr></thead>
    <tbody>
      ${day.rows.map((r, i) => `<tr data-i="${i}" class="st-${esc(r.status)} ${moveSel === i ? 'moving' : ''} ${selId && r.id === selId ? 'sel' : ''} ${r.element && r.status !== 'pending' && !r.pvLivre ? 'pv-nl' : ''}${rowComplete(r) ? ' rcomplete' : ''}"><td class="el">${esc(r.element)}</td>${cols.map(([k]) => td[k](r, i)).join('')}</tr>`).join('')}
      ${scoped && editable ? `<tr class="addrow"><td colspan="${cols.length + 1}"><div class="addrow-in"><button type="button" data-a="add">${icon('plus')} Ajouter une ligne</button></div></td></tr>` : ''}
    </tbody>
  </table>`;
}
// 1.0.402 (demande du propriétaire) : « Colonnes » = un seul écran — on coche les colonnes à afficher, c'est tout.
// Raccourcis « Tout afficher » / « Vue compacte » ; ordre et largeur restent disponibles, repliés sous « Ordre et largeur ».
function v9ColsSheet(done, { setView } = {}) {
  const s = sheet('<div class="rc-cols v9c"></div>', { title: 'Colonnes affichées' }); const box = $('.rc-cols', s.el); let adv = false;
  const draw = () => {
    const pr = v9Prefs(), cols = v9Cols(pr), hide = new Set(pr.hide), nOn = cols.filter(([k]) => !hide.has(k)).length;
    const keys = cols.map(c => c[0]), visible = new Set(keys.filter(k => !hide.has(k)));
    const isSet = set => keys.every(k => set.has(k) === visible.has(k));
    const P_ADMIN = new Set(V9_ADMIN.filter(k => keys.includes(k))), P_SANS = new Set(keys.filter(k => !V9_ADMIN.includes(k)));
    box.innerHTML = `<div class="v9c-top" role="group" aria-label="Présélections"><button type="button" class="v9c-q${hide.size ? '' : ' on'}" data-a="all">${icon('grid')} Tout</button><button type="button" class="v9c-q${isSet(P_ADMIN) ? ' on' : ''}" data-a="admin">${icon('folder')} Administratif</button><button type="button" class="v9c-q${isSet(P_SANS) ? ' on' : ''}" data-a="sans">${icon('helmet')} Sans administratif</button>${setView ? `<button type="button" class="v9c-q" data-a="compact">${icon('layers')} Compacte</button>` : ''}<span class="v9c-n">${nOn}/${cols.length}</span></div>
      <p class="v9c-h">Cochez les colonnes à afficher. « Ouvrage » reste toujours visible en première colonne.</p>
      <div class="v9c-list">${cols.map(([k, t], i) => `<div class="rcc-r${hide.has(k) ? '' : ' on'}"><label><input type="checkbox" data-v="${k}" ${hide.has(k) ? '' : 'checked'}><span class="v9c-sw" aria-hidden="true"></span><span>${esc(t)}</span></label>${adv ? `
        <span class="rcc-w"><button data-mv="${k}|-1" aria-label="Monter ${esc(t)}" ${i ? '' : 'disabled'}>↑</button><button data-mv="${k}|1" aria-label="Descendre ${esc(t)}" ${i < cols.length - 1 ? '' : 'disabled'}>↓</button><button data-w="${k}|-1" aria-label="Plus étroite">−</button><b>${pr.w[k] || 'auto'}</b><button data-w="${k}|1" aria-label="Plus large">+</button></span>` : ''}</div>`).join('')}</div>
      <button type="button" class="v9c-adv" data-a="adv" aria-expanded="${adv}">${icon(adv ? 'chevup' : 'chevdown')} Ordre et largeur</button>
      <div class="btnrow"><button class="btn ghost" data-a="reset">Réinitialiser</button><button class="btn" data-a="ok">Terminer</button></div>`;
    const save = (o) => { v9Save(o); done(); draw(); };
    $$('[data-v]', box).forEach(c => c.onchange = () => { const h = new Set(pr.hide); c.checked ? h.delete(c.dataset.v) : h.add(c.dataset.v); save({ ...pr, order: cols.map(x => x[0]), hide: [...h] }); });
    $$('[data-mv]', box).forEach(b => b.onclick = () => { const [k, d] = b.dataset.mv.split('|'), ord = cols.map(x => x[0]), i = ord.indexOf(k), j = i + (+d); if (j < 0 || j >= ord.length) return; [ord[i], ord[j]] = [ord[j], ord[i]]; save({ ...pr, order: ord }); });
    $$('[data-w]', box).forEach(b => b.onclick = () => { const [k, d] = b.dataset.w.split('|'), cur = pr.w[k] || 90; pr.w[k] = Math.max(44, Math.min(420, cur + (+d) * 20)); save({ ...pr, order: cols.map(x => x[0]) }); });
    ($('[data-a=all]', box) || {}).onclick = () => { if (setView) setView('complete'); save({ ...pr, order: cols.map(x => x[0]), hide: [] }); };
    // 1.0.402 : « Administratif » = seulement PV · Topo · Labo · Listing · Dossier ; « Sans administratif » = tout sauf ces colonnes
    ($('[data-a=admin]', box) || {}).onclick = () => save({ ...pr, order: keys, hide: keys.filter(k => !P_ADMIN.has(k)) });
    ($('[data-a=sans]', box) || {}).onclick = () => save({ ...pr, order: keys, hide: keys.filter(k => !P_SANS.has(k)) });
    ($('[data-a=compact]', box) || {}).onclick = () => { s.close(); setView('compact'); };
    ($('[data-a=adv]', box) || {}).onclick = () => { adv = !adv; draw(); };
    ($('[data-a=reset]', box) || {}).onclick = () => { try { localStorage.removeItem(v9Key()); } catch (e) {} done(); draw(); };
    ($('[data-a=ok]', box) || {}).onclick = () => s.close();
  };
  draw();
}
/** Dossier d'un ouvrage : toutes ses catégories, nombre de pièces, accès direct au gestionnaire de chaque catégorie */
async function dossierFlow(day, r, K, ctx) {
  const Q = QDo(), cats = [['pv', 'PV de réception'], ['impl', 'Topographie — Implantation'], ['topo', 'Topographie — Coffrage / Après coulage'], ['labo', 'Laboratoire 7J / 28J'], ['listing', 'Listing'], ['photo', 'Photos et réserves'], ['retour', 'Retours'], ['croquis', 'Croquis']];
  // 1.0.402 : première entrée = exporter le dossier de l'ouvrage en PDF (contenu au choix, en-tête SiteTeam + logo société)
  const v = await menu(`Dossier · ${[r.zone && 'Zone ' + r.zone, r.niv, r.element].filter(Boolean).join(' · ')}`, [...(Q.exportOuvrage ? [{ label: 'Exporter le dossier en PDF…', icon: 'pdf', value: '__pdf' }] : []), ...cats.map(([k, l]) => ({ label: `${l} — ${Q.docIds(r, k).length} pièce(s)`, icon: 'folder', value: k }))]);
  if (v === '__pdf') { const p = (typeof App !== 'undefined' && App.project) || await DB.get('projects', day.projectId); return Q.exportOuvrage(p, day, r); }
  if (v) await recDocFlow(day, r, v, ctx);
}
function receptionGrid(p, day, { moveSel = -1, selId = null, scoped = false, editable = false, view = 'detail' } = {}) {
  const K = kindOf(day);
  const [PH1, PH2] = photoLabels(K);
  const pin = (r, i) => `<td class="c pinc">${!scoped && r.element ? `<button class="rc-pin ${r.pinId ? 'on' : ''}" data-rpin="${i}" title="${r.pinId ? 'Lié au plan — voir sur le plan' : 'Pas encore lié à un plan — placer sur le plan'}" aria-label="${r.pinId ? 'Lié au plan' : 'Non lié au plan'}">${icon('pin')}</button>` : ''}</td>`;
  const stCell = (r) => `<td class="c st-c" ${scoped || !r.element ? '' : 'data-stp role="button" tabindex="0" aria-haspopup="dialog"'}>${statusIcon(K, r)}${r.status === 'reserve' && r.liftedAt ? `<br><span class="rs" style="background:#16a34a;margin-top:4px">${liftLabel(K)} ${recDateLabel(r.liftedAt).slice(0, 5)}</span>` : ''}</td>`;
  const trOpen = (r, i) => `<tr data-i="${i}" class="st-${esc(r.status)} ${moveSel === i ? 'moving' : ''} ${selId && r.id === selId ? 'sel' : ''} ${!isBeton(K) && r.element && r.status !== 'pending' && !r.pvLivre ? 'pv-nl' : ''}${!isBeton(K) && rowComplete(r) ? ' rcomplete' : ''}">`;
  const addRow = (n) => scoped && editable ? `<tr class="addrow"><td colspan="${n}"><div class="addrow-in"><button type="button" data-a="add">${icon('plus')} Ajouter une ligne</button></div></td></tr>` : '';
  if (view === 'complete' && !isBeton(K)) return receptionGridV9(p, day, { moveSel, selId, scoped, editable, others: arguments[2] && arguments[2].others });
  // V7 One Release : vue compacte « 5 groupes » (Ouvrage · Statut · PV · Topo · Labo) — les champs restent indépendants (vue détaillée, filtres, exports)
  if (view === 'compact' && !isBeton(K)) {
    const withPart = day.rows.some(r => String(r.partie || '').trim());
    return `<table class="rec rec-c5">
    <thead><tr><th class="el">Ouvrage</th><th>Statut</th><th class="pvh">PV</th><th class="vth">Topo</th><th class="vlh">Labo</th></tr></thead>
    <tbody>
      ${day.rows.map((r, i) => `${trOpen(r, i)}${ouvCell(r, withPart)}${stCell(r)}${vPvCompact(r, scoped)}${vTopoCompact(r, scoped)}${vLaboCell2(r, scoped)}</tr>`).join('')}
      ${addRow(5)}
    </tbody>
  </table>`;
  }
  const NC = (isBeton(K) ? 11 : 16) + REG_COLS.length;
  return `<table class="rec">
    <thead>
      <tr><th>Zone</th><th>NIV</th><th class="el">${recColHead(K)}</th>${isBeton(K) ? '<th class="pinh" title="Placer sur le plan">📍</th><th>Classe béton</th><th>Statut</th>' : '<th>Statut</th><th class="pvh">PV</th><th class="vth">Topo</th><th class="vlh">Labo</th><th class="pinh" title="Placer sur le plan">📍</th><th class="ix">Ind. coff.</th><th class="ix">Ind. fer.</th><th>Réceptionné avec</th>'}<th class="ob">Observation</th><th>${PH1}</th><th>${PH2}</th><th>Croquis</th>${isBeton(K) ? '<th>Décoffrage</th>' : ''}${REG_COLS.map(([, t]) => `<th class="rgc">${t}</th>`).join('')}</tr>
    </thead>
    <tbody>
      ${day.rows.map((r, i) => `${trOpen(r, i)}
        <td class="c">${esc(r.zone)}</td><td class="c">${esc(r.niv)}</td><td class="el">${esc(r.element)}</td>${isBeton(K) ? `${pin(r, i)}<td class="c">${esc(r.classe || '')}</td>${stCell(r)}` : `${stCell(r)}<td class="c pvc">${scoped ? (r.element && r.status !== 'pending' ? (pvRec(r) ? 'Reçu' : 'Non reçu') : '') : pvCell(r, i)}</td>${vTopoCell(r, scoped)}${vLaboCell2(r, scoped)}${pin(r, i)}<td class="c ix">${r.repFrom ? '<span class="rep-b">✗ Reporté</span>' : ''}${indCell(r.indCof, r.indCofD)}</td><td class="c ix">${indCell(r.indFer, r.indFerD)}</td><td class="c">${esc(r.avec || '')}</td>`}
        <td class="ob">${esc(r.obs)}</td>
        ${phCell(r, 'photo', scoped, `${(r.photoIds || []).length ? `📷 ${r.photoIds.length}` : ''}${(r.anomIds || []).length ? ` <span class="an">⚠ ${r.anomIds.length}</span>` : ''}`)}
        ${phCell(r, 'retour', scoped, (r.retourIds || []).length ? `📷 ${r.retourIds.length}` : '')}
        ${phCell(r, 'croquis', scoped, !scoped && r.croquisId ? `<img data-sk="${r.croquisId}" alt="✏️">` : '', 'sk')}${isBeton(K) ? `<td class="c">${decofCell(p, day, r)}</td>` : ''}${REG_COLS.map(([k]) => RDOC_KEYS.includes(k) ? docCell(r, k, scoped) : `<td class="c rgc">${esc(r[k] || '')}</td>`).join('')}</tr>`).join('')}
      ${addRow(NC)}
    </tbody>
  </table>`;
}

function openReceptionDay(day, opts = {}) {
  let focusId = opts.focus || null; const hlId = opts.focus || null;   // surlignage gardé jusqu'à la fermeture
  return new Promise(async (resolve) => {
    const p = await DB.get('projects', day.projectId);
    const el = document.createElement('div'); el.className = 'fullpage rec-day'; document.body.appendChild(el);
    const save = () => DB.put('receptions', day);
    const finish = async () => { await save(); el.remove(); resolve(); };
    const unBack = pushBack(finish);

    const K = kindOf(day);
    if (isBeton(K)) el.classList.add('rec-compact'); else el.classList.add('rec-fer');   // V9 : thème Mineral Silver limité à la réception ferraillage
    // V9 : zoom interne 75–150 % (pas de 5 %), dimensions réelles via la propriété zoom (hitbox justes), mémorisé sur l'appareil
    const ZMIN = .75, ZMAX = 1.5, zclamp = v => Math.max(ZMIN, Math.min(ZMAX, v));
    let setZoom = () => {};
    { let RZ = 1; try { RZ = zclamp(+localStorage.getItem('rec.zoom') || 1); } catch (e) {} el.style.setProperty('--rz', RZ); let pz = null;
      setZoom = (v, anchor) => { const w = $('.rec-wrap', el), k0 = RZ; RZ = zclamp(Math.round(v * 100) / 100); el.style.setProperty('--rz', RZ.toFixed(3)); try { localStorage.setItem('rec.zoom', RZ.toFixed(3)); } catch (er) {}
        if (w && anchor !== false) { const k = RZ / k0; w.scrollLeft = w.scrollLeft * k; w.scrollTop = w.scrollTop * k; }
        const zb = $('[data-z=v]', el); if (zb) zb.textContent = Math.round(RZ * 100) + ' %'; return RZ; };
      setZoom.get = () => RZ;
      const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
      el.addEventListener('touchstart', (e) => { const w = e.target.closest && e.target.closest('.rec-wrap'); if (e.touches.length === 2 && w) pz = { d: dist(e.touches), z: RZ, w }; }, { passive: true });
      el.addEventListener('touchmove', (e) => { if (!pz || e.touches.length !== 2) return; e.preventDefault();
        const nz = zclamp(pz.z * dist(e.touches) / pz.d), k = nz / RZ; if (Math.abs(k - 1) < .004) return;
        const R = pz.w.getBoundingClientRect(), mx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - R.left, my = (e.touches[0].clientY + e.touches[1].clientY) / 2 - R.top;
        RZ = nz; el.style.setProperty('--rz', RZ.toFixed(3)); pz.w.scrollLeft = (pz.w.scrollLeft + mx) * k - mx; pz.w.scrollTop = (pz.w.scrollTop + my) * k - my; }, { passive: false });
      el.addEventListener('touchend', (e) => { if (pz && e.touches.length < 2) { pz = null; try { localStorage.setItem('rec.zoom', RZ.toFixed(3)); } catch (er) {} const zb = $('[data-z=v]', el); if (zb) zb.textContent = Math.round(RZ * 100) + ' %'; } }); }
    let recView = recViewPref(day);
    const fltBar = () => { const rows = day.rows.filter(r => r.element), uniq = f => [...new Set(rows.map(r => String(r[f] || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
      const sel = (k, lab, opts) => `<label>${lab}<select data-flt="${k}"><option value="">Tous</option>${opts.map(([v, l]) => `<option value="${esc(v)}" ${flt[k] === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
      return `<div class="rec-flt" role="search"><input data-flt="q" type="search" placeholder="Ouvrage, zone, niveau, responsable…" value="${esc(flt.q)}" aria-label="Rechercher dans le tableau">
        ${sel('zone', 'Zone', uniq('zone').map(v => [v, 'Zone ' + v]))}${sel('niv', 'Niveau', uniq('niv').map(v => [v, v]))}${typeof QM !== 'undefined' && QM.typeOfRow ? sel('type', 'Type d’ouvrage', [...new Set(rows.map(r => QM.typeOfRow(r)))].sort((a, b) => (a === 'Autres') - (b === 'Autres') || a.localeCompare(b, 'fr')).map(v => [v, v])) : ''}${sel('st', 'Statut', [['ok', 'Validé'], ['reserve', 'Réserve'], ['pending', 'Attente'], ['report', 'Reporté']])}${sel('resp', 'Responsable', uniq('resp').map(v => [v, v]))}
        ${sel('doc', 'Documents', [['pv', 'PV non reçu'], ['topo', 'Topo incomplet'], ['labo', 'Labo en retard'], ['listing', 'Listing manquant'], ['compl', 'Complétude < 100 %']])}<span class="rf-c"><small data-fcount></small>${Object.values(flt).some(Boolean) ? '<button type="button" data-a="fclr">Effacer</button>' : ''}</span></div>`; };
    // V9 : filtres combinés d'affichage (recherche, zone, niveau, statut, responsable, documents) — n'altèrent jamais les données
    const flt = { q: '', zone: '', niv: '', type: '', st: '', resp: '', doc: '' }; let fltOpen = false, ringOpen = false;   // 1.0.399 : + type d'ouvrage
    const stKey = r => (r.repFrom || r.report) && r.status !== 'ok' ? 'report' : r.status;
    const docMiss = (r, d) => { const Q = QDo(); if (!r.element) return false;
      if (d === 'pv') return r.status !== 'pending' && !pvRec(r) && !Q.docIds(r, 'pv').length;
      if (d === 'topo') return topoStepsOf(r).some(x => !x[1]);
      if (d === 'labo') return ['7J', '28J'].some(a => vLaboState(r, a) === 'retard');
      if (d === 'listing') return !Q.docIds(r, 'listing').length;
      if (d === 'compl') { const c = typeof QM !== 'undefined' && QM.rowCompletion ? QM.rowCompletion(day, r, nowYmd(), ALLD) : null; return !!(c && c.rate != null && c.rate < 1); }
      return true; };
    const fltMatch = r => { if (!r.element) return !Object.values(flt).some(Boolean);
      const q = flt.q.trim().toLowerCase();
      return (!q || [r.element, r.zone, r.niv, r.partie, r.resp, r.obs].join(' ').toLowerCase().includes(q)) && (!flt.zone || String(r.zone || '').trim() === flt.zone) && (!flt.niv || String(r.niv || '').trim() === flt.niv) && (!flt.type || ((typeof QM !== 'undefined' && QM.typeOf) ? QM.typeOfRow(r) : '') === flt.type)
        && (!flt.st || stKey(r) === flt.st) && (!flt.resp || String(r.resp || '').trim() === flt.resp) && (!flt.doc || docMiss(r, flt.doc)); };
    const applyFlt = () => { let shown = 0; $$('tbody tr[data-i]', el).forEach(tr => { const r = day.rows[+tr.dataset.i], okk = !!r && fltMatch(r); tr.hidden = !okk; if (okk && r.element) shown++; });
      const c = $('[data-fcount]', el); if (c) c.textContent = Object.values(flt).some(Boolean) ? `${shown} / ${day.rows.filter(x => x.element).length} affiché(s)` : ''; };
    let NAMES = [], RESPS = [];
    DB.byProject('receptions', day.projectId).then(l => { RESPS = [...new Set(l.flatMap(d => d.rows.map(r => (r.resp || '').trim()).filter(Boolean)))]; NAMES = [...new Set(l.flatMap(d => d.rows.map(r => (r.avec || '').trim()).filter(Boolean)))]; });
    // Fusionne les photos des PV du jour en un seul PDF (une page A4 par photo)
    // PDF du jour : les photos (déjà en JPEG) sont copiées telles quelles dans le PDF → rapide, sans réencodage
    async function mergePv() {
      const PDFLib = await needPdfLib(), doc = await PDFLib.PDFDocument.create(); let n = 0;
      for (const id of day.pvIds || []) {
        const f = await DB.get('files', id); if (!f || !f.blob) continue;
        let img; try { img = /png/i.test(f.mime || '') ? await doc.embedPng(await f.blob.arrayBuffer()) : await doc.embedJpg(await f.blob.arrayBuffer()); } catch (e) { const j = await blobToJpegURL(f.blob, 2000); img = await doc.embedJpg(await (await fetch(j.url)).arrayBuffer()); }
        const land = img.width > img.height, W = land ? 841.89 : 595.28, H = land ? 595.28 : 841.89, m = 17, k = Math.min((W - 2 * m) / img.width, (H - 2 * m) / img.height);
        doc.addPage([W, H]).drawImage(img, { x: (W - img.width * k) / 2, y: (H - img.height * k) / 2, width: img.width * k, height: img.height * k }); n++;
      }
      const old = day.pvPdfId;
      if (!n) { if (old) { await DB.del('files', old).catch(() => {}); day.pvPdfId = null; } return; }
      const rec = await DB.put('files', { projectId: day.projectId, blob: new Blob([await doc.save()], { type: 'application/pdf' }), mime: 'application/pdf', role: 'pvpdf', name: `PV du ${day.date}.pdf` });
      day.pvPdfId = rec.id; if (old && old !== rec.id) await DB.del('files', old).catch(() => {});
      try { if (window.QualiteDocs) await QualiteDocs.autoSend(day.projectId, { name: `PV ${recTitle(K)} du ${day.date}.pdf`, blob: rec.blob, mime: 'application/pdf', srcKind: 'recday', srcId: day.id }); } catch (e) { console.warn('envoi auto documentation', e); }
    }
    // en arrière-plan, une seule à la fois (l'écran ne bloque plus)
    let pvQ = Promise.resolve();
    const mergeSoon = () => (pvQ = pvQ.then(() => mergePv()).then(() => save()).catch(e => console.warn('pdf PV', e)));
    let moveSel = -1;             // ligne sélectionnée pour la déplacer (appui long)
    let selId = hlId || null;      // ouvrage touché (surligné)
    // jours voisins (même type) pour passer d'un jour à l'autre
    let SIBS = [];
    let ALLD = [];
    const loadSibs = async () => { ALLD = await DB.byProject('receptions', day.projectId); SIBS = ALLD.filter(d => kindOf(d) === K).sort((a, b) => (a.date || '').localeCompare(b.date || '')); };
    const otherKind = () => ALLD.find(d => d.date === day.date && kindOf(d) !== K);
    const sib = (dir) => { const i = SIBS.findIndex(d => d.id === day.id); return i < 0 ? null : SIBS[i + dir] || null; };
    async function goDay(dir) {
      const d2 = sib(dir); if (!d2) return toast(dir < 0 ? 'Premier jour' : 'Dernier jour');
      await save(); day = (await DB.get('receptions', d2.id)) || d2; moveSel = -1; resetScroll = true;
      el.classList.remove('slide-l', 'slide-r'); void el.offsetWidth; el.classList.add(dir > 0 ? 'slide-l' : 'slide-r');
      render();
    }
    if (!isBeton(K)) { try { const n = await carryPending(day.projectId); if (n) { day = (await DB.get('receptions', day.id)) || day; const u = carryPending.undo; toast(`↪ ${n} ouvrage(s) reporté(s) au lendemain`, { action: 'Annuler', onAction: async () => { await u(); day = (await DB.get('receptions', day.id)) || day; await loadSibs(); render(); toast('Report annulé ✓'); } }); } } catch (e) { console.warn('report', e); } }
    await loadSibs();
    // ↶ / ↷ : historique des modifications du tableau (comme sur ordinateur)
    let hist = [], hpos = -1, histDay = null;
    const snapJ = () => JSON.stringify({ rows: day.rows, pvIds: day.pvIds || [] });
    const track = () => { if (histDay !== day.id) { hist = []; hpos = -1; histDay = day.id; } const j = snapJ(); if (hist[hpos] === j) return; hist = hist.slice(0, hpos + 1); hist.push(j); if (hist.length > 60) hist.shift(); hpos = hist.length - 1; };
    const restore = async (j) => { const o = JSON.parse(j); day.rows = o.rows; day.pvIds = o.pvIds; await save(); render(); };
    const undo = async () => { if (hpos <= 0) return toast('Rien à annuler'); hpos--; await restore(hist[hpos]); toast('↶ Annulé'); };
    const redo = async () => { if (hpos >= hist.length - 1) return toast('Rien à rétablir'); hpos++; await restore(hist[hpos]); toast('↷ Rétabli'); };
    let resetScroll = false;
    let recFull = false;
    const recSort = { key: null, dir: 1 };   // V7 : tri d'affichage (ne change pas l'ordre des données)
    function render() {
      track();
      el.classList.toggle('rec-full', recFull);
      const w0 = $('.rec-wrap', el), keep = w0 && !resetScroll ? [w0.scrollTop, w0.scrollLeft, el.scrollTop] : null; resetScroll = false;
      requestAnimationFrame(() => { const w1 = $('.rec-wrap', el); if (keep && w1) { w1.scrollTop = keep[0]; w1.scrollLeft = keep[1]; el.scrollTop = keep[2]; } });
      const n = day.rows.filter(r => r.element).length, ok = day.rows.filter(r => r.status === 'ok').length, rs = day.rows.filter(r => r.status === (isBeton(K) ? 'progress' : 'reserve')).length;
      const isRep = r => !isBeton(K) && r.element && (r.repFrom || r.report) && r.status !== 'ok', nRep = day.rows.filter(isRep).length, rs2 = isBeton(K) ? rs : day.rows.filter(r => r.element && r.status === 'reserve' && !isRep(r)).length, nW = n - ok - rs2 - nRep;
      el.innerHTML = `
        <div class="topbar"><button class="iconbtn" data-a="back">${icon('back')}</button>
          <div class="dnav"><button data-dn="-1" ${sib(-1) ? '' : 'disabled'}>‹</button><h1>${fmtDate(day.date)}</h1><button data-dn="1" ${sib(1) ? '' : 'disabled'}>›</button></div>
          ${isBeton(K) ? '' : `<button class="iconbtn" data-a="share">${icon('share')}</button>`}<button class="iconbtn" data-a="more">${icon('more')}</button></div>
        <div class="rec-sum"><span><b>${n}</b> éléments</span><span class="rs-ok" ${isBeton(K) ? '' : 'data-fst="ok" role="button" tabindex="0"'}><b>${ok}</b> ${isBeton(K) ? 'bétonnés' : 'validés'}</span><span class="${isBeton(K) ? 'rs-prog' : 'rs-res'}" ${isBeton(K) ? '' : 'data-fst="reserve" role="button" tabindex="0"'}><b>${rs2}</b> ${isBeton(K) ? 'en cours' : 'réserves'}</span>${nW > 0 ? `<span class="rs-wait" ${isBeton(K) ? '' : 'data-fst="pending" role="button" tabindex="0"'}><b>${nW}</b> ${isBeton(K) ? 'non bétonné(s)' : 'en attente'}</span>` : ''}${nRep ? `<span class="rs-rep" data-fst="report" role="button" tabindex="0"><b>${nRep}</b> reportés</span>` : ''}${!isBeton(K) && day.rows.some(pvMissing) ? `<span class="rs-pvm"><b>${day.rows.filter(pvMissing).length}</b> PV non reçu(s)</span>` : ''}${!isBeton(K) && day.rows.some(x => x.element && x.status !== 'pending' && !x.pvLivre) ? `<span class="rs-res"><b>${day.rows.filter(x => x.element && x.status !== 'pending' && !x.pvLivre).length}</b> non livré(s)</span>` : ''}</div>
        <div class="rec-info">${(() => { const st = qcRights(day); return st ? `<span class="qc-badge" title="Mission appliquée par le serveur">🤝 ${esc(QC_ROLE_FR[st.role] || st.role)}${st.zones && st.zones.length ? ' · zones ' + esc(st.zones.join(', ')) : ''}</span><span class="qc-sync" data-qcsync></span>` : ''; })()}<span class="rp">${esc(p.pdfTitle || p.name)}</span><span class="rt">${recTitle(K)} (post jour)</span>${day.date !== todayISO() ? `<button class="kswitch ktoday" data-a="today">📅 Aujourd'hui</button>` : ''}<button class="kswitch kur" data-a="undo" title="Annuler" ${hpos > 0 ? '' : 'disabled'}>↶</button><button class="kswitch kur" data-a="redo" title="Rétablir" ${hpos < hist.length - 1 ? '' : 'disabled'}>↷</button><button class="kswitch ksort" data-a="sort">⇅ Trier</button><button class="kswitch" data-ks>${icon(isBeton(K) ? 'layers' : 'calendar')} ${isBeton(K) ? 'Réception' : 'Bétonnage'} du ${fmtDate(day.date).slice(0, 5)}</button></div>
        ${isBeton(K) ? docRing(day) : dayStats(day, ALLD, ringOpen)}
        <div class="rec-tools"><button data-a="multi" title="Sélection multiple">${icon('check')} Sélection</button><button data-a="cols" title="Vue et colonnes">${icon('layers')} Colonnes</button>${isBeton(K) ? '' : `<button data-a="flt" class="${Object.values(flt).some(Boolean) ? 'on' : ''}" aria-expanded="${fltOpen}" title="Filtres">${icon('search')} Filtres</button>`}<button data-a="full" title="Plein écran">${icon('expand')} ${recFull ? 'Quitter' : 'Plein écran'}</button><button data-a="dq" title="Dossier qualité">${icon('folder')} Dossier qualité</button>${typeof CollabApp !== 'undefined' ? `<button data-a="collab" title="Collaboration">${icon('team') || ''} Collaboration</button>` : ''}</div>
        ${!isBeton(K) && fltOpen ? fltBar() : ''}
        <style id="rec-cols-css">${recColsCss(K)}</style>
        <div class="rec-wrap">
          ${receptionGrid(p, day, { moveSel, selId, view: recView, others: ALLD })}
          ${!isBeton(K) && n && typeof openRecBox === 'function' ? `<div class="rec-dplans"><button data-a="dayplans">📚 Plans des ouvrages du jour <b>${n}</b>${icon('chevright')}</button><label><input type="checkbox" data-a="dpshow" ${(() => { try { return localStorage.getItem('plans.daybox') === '1'; } catch (e) { return false; } })() ? 'checked' : ''}> Afficher aussi dans Plans</label></div>` : ''}
          ${isBeton(K) ? '' : `<div class="pv-day">
            <div class="pv-h">${icon('report')} PV du jour <span>${(day.pvIds || []).length || ''}</span></div>
            <div class="thumbs" id="pvThumbs"></div>
          </div>
          <div class="fc-box" id="fcBox"></div>`}${isBeton(K) ? '<div class="fc-box bn-box" id="bnBox"></div>' : ''}
        </div>
        <div class="rec-bbar" role="toolbar" aria-label="Tableau"><small>${n} ouvrage${n > 1 ? 's' : ''}</small><span class="rz"><button type="button" data-z="-" aria-label="Réduire">−</button><button type="button" data-z="v" aria-label="Zoom 100 %">${Math.round((setZoom.get ? setZoom.get() : 1) * 100)} %</button><button type="button" data-z="+" aria-label="Agrandir">+</button><button type="button" data-z="fit" aria-label="Ajuster à la largeur">${icon('expand')}</button></span>${recFull ? `<button type="button" class="rec-exit" data-a="full" aria-label="Quitter le plein écran">${icon('close')} Quitter</button>` : ''}<button type="button" class="rec-plus" data-a="plus" aria-label="Ajouter : ligne, texte collé, import Excel">${globalThis.DockIcons3D?.badge('add') || icon('plus')}</button></div>
        ${moveSel >= 0 ? `<div class="movebar"><span>Déplacer la ligne ${moveSel + 1}</span>
          <button data-mv="top" title="Tout en haut">⤒</button><button data-mv="up">▲</button><button data-mv="down">▼</button><button data-mv="bottom" title="Tout en bas">⤓</button>
          <button data-mv="done" class="ok">${icon('check')}</button></div>` : ''}`;
      if (!isBeton(K) && typeof fcBox === 'function') fcBox(p, day, $('#fcBox', el), save, render).catch(e => console.warn('fiches', e));
      if (isBeton(K) && typeof bonBox === 'function') bonBox(p, day, $('#bnBox', el), save, render).catch(e => console.warn('bons', e));
      // PV du jour
      (async () => {
        const pvs = await loadFiles(day.pvIds || []);
        const box = $('#pvThumbs', el); if (!box) return;
        const merged = !!day.pvPdfId && pvs.length;
        box.innerHTML = merged
          ? `<button class="pv-pdf" data-a="openpvpdf"><span class="pp-ic">${icon('pdf')}</span><span class="grow"><b>PV du ${fmtDate(day.date)}.pdf</b><small>${pvs.length} page(s) · un seul fichier</small></span></button>
             ${pvs.map(f => `<div class="t" data-pv="${f.id}"><img src="${BlobURL.get(f.id, f.blob)}"><button class="x" data-pvdel="${f.id}">×</button></div>`).join('')}
             <button class="t add" data-a="addpv">${icon('camera')}</button>
             <div class="pv-acts"><button data-a="sharepvpdf">${icon('share')} Envoyer le PDF</button><button data-a="splitpv">${icon('layers')} Séparer</button>${window.QualiteDocs && Team.flag('terraindoc') ? `<button data-a="todoc">${icon('file')} Documentation</button>` : ''}</div>`
          : pvs.map(f => `<div class="t" data-pv="${f.id}"><img src="${BlobURL.get(f.id, f.blob)}"><button class="x" data-pvdel="${f.id}">×</button></div>`).join('') + `<button class="t add" data-a="addpv">${icon('camera')}</button>`
            + (pvs.length > 1 ? `<div class="pv-acts"><button data-a="mergepv">${icon('pdf')} Fusionner en un seul PDF</button></div>` : '');
        const addPv = async () => {
          const src = await pickSource('Ajouter un PV'); if (!src) return;
          let files = await pickImages(src); if (!files.length) return;
          // coins détectés automatiquement, à ajuster à la main si besoin (✓ pour valider)
          const sc = await scanDocuments(files); if (!sc || !sc.length) return; files = sc;
          const ld = loading('Enregistrement…'); let recs = [];
          try { for (const f of files) recs.push(await saveImageFile(day.projectId, f, 'photo', { source: `PV ${recTitle(K)} ${recDateLabel(day.date)}`, hq: true, link: { moduleId: 'reception', recordId: String(day.id || day.date || ''), fieldId: 'pv' } }));
            day.pvIds = [...(day.pvIds || []), ...recs.map(x => x.id)]; await save(); }
          finally { ld.close(); }
          toast(`${recs.length} PV ajouté(s) ✓`); render(); mergeSoon();   // le PDF du jour se met à jour en arrière-plan
          if (typeof pvSmartCheck === 'function') pvSmartCheck(p, day, recs, () => { save(); render(); });
        };
        ($('[data-a=addpv]', box)||{}).onclick = () => addPv();
        const mb = $('[data-a=mergepv]', box); if (mb) mb.onclick = async () => { const ld = loading('Création du PDF…'); try { await pvQ; await mergePv(); await save(); toast('PV fusionnés en un PDF ✓'); } finally { ld.close(); } render(); };
        const sp = $('[data-a=splitpv]', box); if (sp) sp.onclick = async () => { if (!await confirmBox('Séparer le PDF ? Les photos des PV redeviennent séparées.', 'Séparer')) return; await DB.del('files', day.pvPdfId); day.pvPdfId = null; await save(); render(); };
        const op = $('[data-a=openpvpdf]', box); if (op) op.onclick = async () => { await pvQ; const f = await DB.get('files', day.pvPdfId); if (f) showPdf(f.blob, `PV du ${fmtDate(day.date)}`); };
        const td = $('[data-a=todoc]', box); if (td) td.onclick = async () => { await pvQ; const f = await DB.get('files', day.pvPdfId); if (f && window.QualiteDocs) QualiteDocs.sendToDocs(await DB.get('projects', day.projectId), [{ name: `PV ${recTitle(K)} du ${day.date}.pdf`, blob: f.blob, mime: 'application/pdf', srcKind: 'recday', srcId: day.id }]); };
        const sh = $('[data-a=sharepvpdf]', box); if (sh) sh.onclick = async () => { await pvQ; const f = await DB.get('files', day.pvPdfId); if (f) shareBlob(f.blob, `PV_${safeName(recTitle(K))}_${day.date}.pdf`); };
        $$('[data-pv]', box).forEach(t => t.onclick = async (e) => {
          const id = t.dataset.pv;
          if (e.target.closest('[data-pvdel]')) { if (await confirmBox('Retirer ce PV ?')) { day.pvIds = day.pvIds.filter(x => x !== id); await save(); render(); DB.del('files', id).catch(() => {}); if (day.pvPdfId) mergeSoon(); } return; }   // retiré tout de suite, le PDF suit en arrière-plan
          showGallery(pvs.map((f, k) => ({ src: BlobURL.get(f.id, f.blob), caption: `PV du ${fmtDate(day.date)} (${k + 1})`, fileId: f.id })), pvs.findIndex(x => x.id === id),
            { onDelete: async (it) => { day.pvIds = (day.pvIds || []).filter(x => x !== it.fileId); await save(); DB.del('files', it.fileId).catch(() => {}); if (day.pvPdfId) mergeSoon(); return true; } });
          const gl = document.querySelector('.gallery [data-a=x]'); if (gl) { const o = gl.onclick; gl.onclick = () => { o(); render(); }; }
        });
      })();
      ($('[data-a=back]', el)||{}).onclick = () => { unBack(); finish(); };
      $$('[data-dn]', el).forEach(b => b.onclick = () => goDay(+b.dataset.dn));
      const tdb = $('[data-a=today]', el); if (tdb) tdb.onclick = async () => {
        await save(); await loadSibs(); let t = SIBS.find(d => d.date === todayISO());
        if (!t) { if (!await confirmBox(`Pas encore de tableau ${isBeton(K) ? 'de bétonnage' : 'de réception'} aujourd'hui. Le créer ?`, 'Créer')) return; t = await DB.put('receptions', { projectId: day.projectId, date: todayISO(), type: isBeton(K) ? 'Bétonnage' : 'Ferraillage', rows: [] }); await loadSibs(); }
        const dir = t.date > day.date ? 1 : -1; day = (await DB.get('receptions', t.id)) || t; moveSel = -1;
        el.classList.remove('slide-l', 'slide-r'); void el.offsetWidth; el.classList.add(dir > 0 ? 'slide-l' : 'slide-r'); render(); };
      ($('[data-ks]', el)||{}).onclick = async () => {
        let o = otherKind();
        if (!o) { if (!await confirmBox(`Pas encore de ${isBeton(K) ? 'réception' : 'programme de bétonnage'} le ${fmtDate(day.date)}. Le créer ?`, 'Créer')) return; o = await DB.put('receptions', { projectId: day.projectId, date: day.date, type: isBeton(K) ? 'Ferraillage' : 'Bétonnage', rows: [] }); }
        await save(); unBack(); el.remove(); resolve();
        App.section = isBeton(K) ? 'reception' : 'beton'; renderSection();
        setTimeout(() => openReceptionDay(o), 50);
      };
      ($('[data-a=add]', el)||{}).onclick = () => editRow(null);
      const canEdit = () => { if (typeof Team !== 'undefined' && Team.lvl && Team.lvl('reception') < 2) { toast('Modification non autorisée'); return false; } return true; };
      ($('[data-a=plus]', el)||{}).onclick = async () => {
        const v = await menu('Ajouter', [{ label: 'Ajouter une ligne', icon: 'plus', value: 'row' }, { label: 'Coller un texte', icon: 'edit', value: 'paste' }, { label: 'Importer Excel / CSV', icon: 'upload', value: 'xlsx' }, { label: 'Déplacer la ligne sélectionnée (comme l’appui long)', icon: 'layers', value: 'move' }]);
        if (!v || !canEdit()) return;
        { const w = qcDeny(day, v === 'move' ? 't' : 'create'); if (w) return toast(w); }
        if (v === 'row') return editRow(null);
        if (v === 'paste') return pasteFlow();
        if (v === 'xlsx') return importFlow();
        if (v === 'move') { const i = selId ? day.rows.findIndex(x => x.id === selId) : -1; if (i < 0) return toast('Touchez d’abord une ligne, puis « Déplacer »'); moveSel = i; return render(); }
      };
      $$('[data-z]', el).forEach(b => b.onclick = () => { const z = b.dataset.z, cur = setZoom.get ? setZoom.get() : 1;
        if (z === '-') setZoom(cur - .05); else if (z === '+') setZoom(cur + .05); else if (z === 'v') setZoom(1);
        else { const w = $('.rec-wrap', el), t = $('table.rec', el); if (w && t) { const nat = t.getBoundingClientRect().width / cur; setZoom(Math.min(1, (w.clientWidth - 2) / nat), false); w.scrollLeft = 0; } } });
      // import Excel / CSV : aperçu, correspondance des colonnes, rapport d'erreurs, annulation
      const importFlow = async () => {
        if (typeof QImport === 'undefined') return toast('Import indisponible');
        const fs = await pickFiles({ accept: '.xlsx,.csv,.txt,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', multiple: false }); const f = fs && fs[0]; if (!f) return;
        let rows;
        try {
          const u8 = new Uint8Array(await f.arrayBuffer());
          if (u8[0] === 0x50 && u8[1] === 0x4b) { if (!window.fflate) await loadScript('vendor/fflate.min.js'); rows = QImport.readXlsx(u8, window.fflate); }
          else rows = QImport.readText(new TextDecoder('utf-8').decode(u8));
        } catch (e) { return toast('Lecture impossible : ' + (e.message || e)); }
        if (!rows || !rows.length) return toast('Fichier vide');
        const g = QImport.guess(rows), map = { ...g.map }, head = g.headerRow >= 0 ? rows[g.headerRow] : [];
        const width = Math.max(...rows.slice(0, 50).map(r => r.length), 1), colLab = (c) => `${String.fromCharCode(65 + (c % 26))}${head[c] ? ' · ' + head[c] : ''}`;
        const bet = isBeton(K), fields = QImport.FIELDS.filter(([k]) => bet || k !== 'classe');
        const sh = sheet(`<p class="imp-h">${esc(f.name)} · ${rows.length} ligne(s)${g.headerRow >= 0 ? ` · en-tête ligne ${g.headerRow + 1}` : ' · sans en-tête reconnu'}</p>
          <div class="imp-map">${fields.map(([k, l]) => `<label>${l}<select data-m="${k}"><option value="">— aucune —</option>${Array.from({ length: Math.min(width, 40) }, (_, c) => `<option value="${c}" ${map[k] === c ? 'selected' : ''}>${esc(colLab(c))}</option>`).join('')}</select></label>`).join('')}</div>
          <div class="imp-prev"></div><div class="btnrow"><button class="btn ghost" data-a="c">Annuler</button><button class="btn" data-a="ok">Importer</button></div>`, { title: 'Importer des lignes' });
        let res = null;
        const prev = () => { res = QImport.toRows(rows, map, g.headerRow);
          $('.imp-prev', sh.el).innerHTML = `<b>${res.rows.length} ouvrage(s) à ajouter</b>${res.errors.length ? ` · <span class="imp-err">${res.errors.length} ligne(s) ignorée(s)</span>` : ''}<div class="imp-t">${res.rows.slice(0, 8).map(r => `<div>${esc([r.zone && 'Zone ' + r.zone, r.niv, r.partie && 'Partie ' + r.partie, r.element].filter(Boolean).join(' · '))}</div>`).join('')}${res.rows.length > 8 ? `<div>… ${res.rows.length - 8} autre(s)</div>` : ''}</div>${res.errors.length ? `<div class="imp-e">${res.errors.slice(0, 20).map(e => `<div>Ligne ${e.line} : ${esc(e.why)}</div>`).join('')}</div>` : ''}`;
          $('[data-a=ok]', sh.el).textContent = `Importer ${res.rows.length} ligne(s)`; $('[data-a=ok]', sh.el).disabled = !res.rows.length; };
        $$('[data-m]', sh.el).forEach(s2 => s2.onchange = () => { if (s2.value === '') delete map[s2.dataset.m]; else map[s2.dataset.m] = +s2.value; prev(); });
        ($('[data-a=c]', sh.el)||{}).onclick = () => sh.close();
        ($('[data-a=ok]', sh.el)||{}).onclick = async () => {
          if (!res || !res.rows.length) return;
          const ids = []; for (const x of res.rows) { const id = DB.uid(); ids.push(id); day.rows.push({ id, zone: x.zone, niv: x.niv, partie: x.partie, element: x.element, classe: bet ? x.classe : '', resp: x.resp, avec: '', pvRecu: false, status: bet ? 'progress' : 'pending', obs: x.obs, photoIds: [], retourIds: [] }); }
          await save(); sh.close(); render();
          toast(`${ids.length} ligne(s) importée(s) ✓${res.errors.length ? ` · ${res.errors.length} ignorée(s)` : ''}`, { action: 'Annuler', onAction: async () => { const set = new Set(ids); day.rows = day.rows.filter(r => !set.has(r.id)); await save(); render(); toast('Import annulé ✓'); } });
        };
        prev();
      };
      ($('[data-a=undo]', el)||{}).onclick = undo; ($('[data-a=redo]', el)||{}).onclick = redo;
      ($('[data-a=sort]', el)||{}).onclick = async () => {   // zone croissante, puis niveau du plus haut au plus bas
        const zn = (r) => { const z = parseFloat(String(r.zone || '').replace(',', '.')); return isNaN(z) ? 1e9 : z; };
        day.rows.sort((a, b) => (!a.element - !b.element) || zn(a) - zn(b) || String(a.zone || '').localeCompare(String(b.zone || ''), 'fr', { numeric: true }) || nivRank(b.niv) - nivRank(a.niv) || String(a.element || '').localeCompare(String(b.element || ''), 'fr', { numeric: true }));
        moveSel = -1; await save(); render(); toast('Trié par zone puis niveau ✓'); };
      const pasteFlow = async () => {
        const r = await formSheet('Coller un texte', [{ name: 'txt', label: 'Collez le message (WhatsApp, notes…) — une ligne par ouvrage', type: 'textarea', placeholder: 'Zone 11\nR+5 Voile CR 75\nR+5 Poutre C21 B30\nZone 12 R+2 Poteau CR 26' }], { okLabel: 'Analyser' });
        if (!r || !r.txt) return;
        const rows = parseRecText(r.txt, K);
        if (!rows.length) return toast('Aucun ouvrage reconnu');
        // aperçu modifiable : chaque case se corrige avant d'entrer dans le tableau
        const bet = isBeton(K), NIVS = ['SSL', 'Mezz', 'RDC', ...Array.from({ length: 12 }, (_, i) => 'R+' + (i + 1)), 'Terrasse'];
        const rowHTML = (x) => `<div class="ps-row ps-ed" data-st="${esc(x.status || '')}"><input data-f="zone" value="${esc(x.zone || '')}" placeholder="Zone"><input data-f="niv" list="ps-niv" value="${esc(x.niv || '')}" placeholder="Niv"><input data-f="element" value="${esc(x.element || '')}" placeholder="Ouvrage">${bet ? `<input data-f="classe" value="${esc(x.classe || '')}" placeholder="Classe">` : ''}<button class="iconbtn sm" data-del>${icon('close')}</button></div>`;
        const sh = sheet(`<datalist id="ps-niv">${NIVS.map(n => `<option value="${n}">`).join('')}</datalist>
          <div class="ps-head ${bet ? 'b' : ''}"><span>Zone</span><span>Niv</span><span>Ouvrage</span>${bet ? '<span>Classe</span>' : ''}<span></span></div>
          <div class="ps-list">${rows.map(rowHTML).join('')}</div>
          <button class="btn ghost" data-a="addl" style="width:100%;margin-top:6px">${icon('plus')} Ajouter une ligne</button>
          <div class="muted" style="font-size:12.5px;margin:8px 0">Touchez une case pour la corriger avant d'ajouter. ✕ = supprimer la ligne.</div>
          <div class="btnrow" style="padding:0"><button class="btn ghost" data-a="c">Annuler</button><button class="btn" data-a="ok">${icon('check')} Ajouter <span class="ps-n">${rows.length}</span> ligne(s)</button></div>`, { title: `${rows.length} ouvrage(s) reconnu(s) — vérifiez` });
        const list = $('.ps-list', sh.el), cnt = () => { $('.ps-n', sh.el).textContent = $$('.ps-ed', list).length; };
        const wire = (row) => { ($('[data-del]', row)||{}).onclick = () => { row.remove(); cnt(); }; if (bet) row.classList.add('b'); };
        $$('.ps-ed', list).forEach(wire);
        ($('[data-a=addl]', sh.el)||{}).onclick = () => { const last = $$('.ps-ed', list).pop(); const t = document.createElement('div'); t.innerHTML = rowHTML({ zone: last ? $('[data-f=zone]', last).value : '', niv: last ? $('[data-f=niv]', last).value : '' }); const row = t.firstElementChild; list.appendChild(row); wire(row); cnt(); $('[data-f=element]', row).focus(); };
        ($('[data-a=c]', sh.el)||{}).onclick = () => sh.close();
        ($('[data-a=ok]', sh.el)||{}).onclick = async () => {
          const final = $$('.ps-ed', list).map(row => { const v = (f) => { const i = $(`[data-f=${f}]`, row); return i ? i.value.trim() : ''; }; return { zone: v('zone'), niv: v('niv'), element: v('element'), classe: v('classe'), st: row.dataset.st }; }).filter(x => x.element);
          if (!final.length) return toast('Aucune ligne');
          for (const x of final) day.rows.push({ id: DB.uid(), zone: x.zone, niv: x.niv, element: x.element, classe: x.classe || '', avec: '', pvRecu: false, status: x.st || (bet ? 'progress' : 'pending'), obs: '', photoIds: [], retourIds: [] });
          await save(); sh.close(); render(); toast(`${final.length} ligne(s) ajoutée(s) ✓`);
        };
      };
      $$('img[data-sk]', el).forEach(async im => { const f = await DB.get('files', im.dataset.sk); if (f && f.blob) im.src = BlobURL.get(f.id, f.blob); });
      if (hlId) {
        const fi = day.rows.findIndex(x => x.id === hlId);
        const ftr = fi >= 0 && $(`tbody tr[data-i="${fi}"]`, el);
        if (ftr) { ftr.classList.add('hl'); if (focusId) { ftr.classList.add('flash'); setTimeout(() => ftr.scrollIntoView({ block: 'center', inline: 'nearest' }), 60); } }
        focusId = null;
      }
      $$('tbody tr[data-i]', el).forEach(tr => {
        let t = null, lp = false;
        tr.addEventListener('pointerdown', () => { lp = false; clearTimeout(t); t = setTimeout(() => { lp = true; moveSel = +tr.dataset.i; try { navigator.vibrate && navigator.vibrate(25); } catch (e) {} render(); }, 500); });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => tr.addEventListener(ev, () => clearTimeout(t)));
        tr.addEventListener('pointermove', (e) => { if (Math.abs(e.movementY) + Math.abs(e.movementX) > 3) clearTimeout(t); });
        tr.onclick = async (e) => { if (lp) return;
          const qr = day.rows[+tr.dataset.i] || {}, qdeny = need => { const w = qcDeny(day, need, qr.zone); if (w) { e.stopPropagation(); toast(w); } return !!w; };   // Quality Collaboration
          const rp = e.target.closest('[data-rpin]'); if (rp) { e.stopPropagation(); if (qdeny('t')) return; const r0 = day.rows[+rp.dataset.rpin]; if (r0) await recPinFlow(day, r0, K, { save, refresh: () => render() }); return; }   // v1.0.71 : 📍 directement dans le tableau
          const sp = e.target.closest('[data-stp]'); if (sp) { e.stopPropagation(); if (qdeny('t')) return; const r2 = day.rows[+tr.dataset.i]; if (r2) await statusPicker(day, r2, K, { save, refresh: () => render() }); return; }   // 1.0.379 : icône de statut → sélecteur
          const dz = e.target.closest('[data-dos]'); if (dz) { e.stopPropagation(); const r3 = day.rows[+dz.dataset.dos]; if (r3) await dossierFlow(day, r3, K, { save, refresh: () => render() }); return; }
          const ck = e.target.closest('[data-rchk]'); if (ck) { e.stopPropagation(); if (qdeny(ck.dataset.rchk === 'pv' ? 'a' : 't')) return; const rc = day.rows[+tr.dataset.i]; if (!rc) return;
            const on = toggleRchk(rc, ck.dataset.rchk, (typeof Team !== 'undefined' && Team.uid && Team.uid()) || ''); try { navigator.vibrate && navigator.vibrate(12); } catch (x) {}
            await save(); render(); toast(`${RCHK_LAB[ck.dataset.rchk]} ${on ? 'terminé ✓' : 'rouvert'}${on && rowComplete(rc) ? ' — ouvrage complet' : ''}`); return; }   // 1.0.399 : coche directe
          const dc = e.target.closest('[data-rdoc]'); if (dc) { e.stopPropagation(); const r1 = day.rows[+tr.dataset.i]; if (r1) await recDocFlow(day, r1, dc.dataset.rdoc, { save, refresh: () => render() }); return; }   // 1.0.376 : PDF / scan dans Fiche Topo, Labo, Listing
          const pq = e.target.closest('[data-pvq]'); if (pq) { if (qdeny('a')) return; const [ix, w] = pq.dataset.pvq.split('|'), r = day.rows[+ix];
            if (w === 'r') { const on = !pvRec(r); r.pvRecu = on; r.pvExist = false; r.pvRecuAt = on ? todayISO() : null; }   // reçu et livré sont indépendants
            else { r.pvLivre = !r.pvLivre; r.pvLivreAt = r.pvLivre ? todayISO() : null; }
            try { navigator.vibrate && navigator.vibrate(12); } catch (x) {} await save(); if (w === 'r' && pvRec(r) && typeof avFromReception === 'function') setTimeout(() => avFromReception(p, r, K, day.date), 900); toast(w === 'r' ? (pvRec(r) ? `PV reçu ✓ · ${r.element}` : `PV non reçu · ${r.element}`) : (r.pvLivre ? `PV livré au BET ✓ · ${r.element}` : `PV non livré · ${r.element}`)); return render(); } if (moveSel >= 0) { moveSel = +tr.dataset.i; return render(); }
          // v1.0.177 : 1er appui = sélection (ligne surlignée) ; 2e appui sur la même ligne = ouverture des données
          const rowId = (day.rows[+tr.dataset.i] || {}).id || null;
          if (!tr.classList.contains('sel')) { $$('tbody tr.sel', el).forEach(x => x.classList.remove('sel')); tr.classList.add('sel'); selId = rowId; return; }
          editRow(+tr.dataset.i); };
      });
      $$('[data-mv]', el).forEach(b => b.onclick = async () => {
        const v = b.dataset.mv, i = moveSel, R = day.rows;
        if (v === 'done') { moveSel = -1; await save(); return render(); }
        const j = v === 'up' ? i - 1 : v === 'down' ? i + 1 : v === 'top' ? 0 : R.length - 1;
        if (j < 0 || j >= R.length || j === i) return;
        const [row] = R.splice(i, 1); R.splice(j, 0, row); moveSel = j; await save(); render();
        const tr = $(`tbody tr[data-i="${j}"]`, el); tr && tr.scrollIntoView({ block: 'nearest' });
      });
      const shb = $('[data-a=share]', el); if (shb) shb.onclick = async () => { await save(); await shareDayMenu(p, day); render(); };
      const dpl = $('[data-a=dayplans]', el); if (dpl) dpl.onclick = () => openRecBox(day.projectId);   // v1.0.47 : plans des ouvrages du jour, sous le tableau
      const dps = $('[data-a=dpshow]', el); if (dps) dps.onchange = () => { try { localStorage.setItem('plans.daybox', dps.checked ? '1' : '0'); } catch (e) {} toast(dps.checked ? 'Affiché aussi en haut de Plans (les jours avec ouvrages)' : 'Retiré de Plans'); };
      if (typeof TableSort !== 'undefined') TableSort.attach($('table.rec', el), recSort, NIVEAUX);
      applyFlt();
      $$('[data-fst]', el).forEach(b => { const go = () => { flt.st = flt.st === b.dataset.fst ? '' : b.dataset.fst; render(); }; b.onclick = go; b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }; });
      ($('[data-a=flt]', el)||{}).onclick = () => { fltOpen = !fltOpen; render(); };
      ($('[data-a=ring]', el)||{}).onclick = () => { if (isBeton(K)) return window.QD && QD.openExportCenter(p, day, K); ringOpen = !ringOpen; render(); };
      $$('[data-flt]', el).forEach(i => { const ev = i.tagName === 'INPUT' ? 'oninput' : 'onchange'; i[ev] = () => { flt[i.dataset.flt] = i.value; if (i.tagName === 'INPUT') { applyFlt(); const b = $('[data-a=flt]', el); if (b) b.classList.toggle('on', Object.values(flt).some(Boolean)); } else render(); }; });
      ($('[data-a=fclr]', el)||{}).onclick = () => { Object.keys(flt).forEach(k => flt[k] = ''); render(); };
      ($('[data-a=multi]', el)||{}).onclick = () => bulkStatusFlow(day, K, { save, refresh: () => render() });
      ($('[data-a=cols]', el)||{}).onclick = async () => {
        if (isBeton(K)) return recColsSheet(K, () => { const st = $('#rec-cols-css', el); if (st) st.textContent = recColsCss(K); });
        // 1.0.402 : un seul écran de choix des colonnes (cocher = afficher)
        const setView = v => { recView = v; try { localStorage.setItem('rec.view', v); } catch (e) {} render(); };
        if (recView !== 'complete') setView('complete');
        v9ColsSheet(() => render(), { setView });
      };
      ($('[data-a=collab]', el)||{}).onclick = () => { if (typeof CollabApp !== 'undefined') CollabApp.open(p); };
      $$('[data-a=full]', el).forEach(b => b.onclick = () => { recFull = !recFull; try { if (recFull && el.requestFullscreen) el.requestFullscreen().catch(() => {}); else if (!recFull && document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) {} render(); });
      ($('[data-a=dq]', el)||{}).onclick = () => window.QD && QD.openExportCenter(p, day, K);
      ($('[data-a=more]', el)||{}).onclick = async () => {
        const v = await menu('Tableau', [
          ...(!isBeton(K) ? [{ label: '📝 Fiches de contrôle (PV) de tous les ouvrages du jour', icon: 'pdf', value: 'pvgday' }, { label: 'Modèles de fiches (mes PDF)…', icon: 'upload', value: 'pvgtpl' }] : []),
          { label: 'Changer la date', icon: 'calendar', value: 'date' },
          { label: 'Libérer les photos de ce jour (gardées dans Drive)', icon: 'drive', value: 'free' },
          ...(!isBeton(K) ? [{ label: `Bons de bétonnage du jour (PDF, 6 par page)${day.rows.some(x => x.bon) ? ' · ' + day.rows.filter(x => x.bon).length : ''}`, icon: 'pdf', value: 'bons' }] : []),
          ...(!isBeton(K) ? [{ label: 'Copier des ouvrages vers le bétonnage…', icon: 'calendar', value: 'cpb' }] : []),
          { label: 'Corbeille (restaurer une ligne / un tableau)', icon: 'undo', value: 'trash' },
          { label: 'Supprimer ce tableau', icon: 'trash', danger: true, value: 'del' },
        ]);
        if (v === 'bons') { const list = day.rows.filter(x => x.bon).map(x => x.bon); if (!list.length) toast('Aucun bon : ouvrez un ouvrage › « Bon de bétonnage »'); else await bonsPdf(p, list, `Bons de bétonnage ${fmtDate(day.date).replace(/\//g, '-')}`); }
        if (v === 'bonfree') { const cfg = bonCfg(p); const b = { id: DB.uid(), date: day.date, area: '', zone: '', ouvrage: '', partie: '', type: '', sig: { ...(cfg.last || {}) } }; await openBon(p, b, async (bb) => { p.bons = (p.bons || []).filter(x => x.id !== bb.id).concat(bb); await DB.put('projects', p); }, async (bb) => { p.bons = (p.bons || []).filter(x => x.id !== bb.id); await DB.put('projects', p); }); }
        if (v === 'cpb') { await save(); const pick = await pickRows(day.rows.filter(x => x.element), 'Copier vers le bétonnage'); if (pick && pick.length) await copyToBeton(day.projectId, pick); }
        if (v === 'free') { await save(); await freeFilesUI([...(day.pvIds || []), ...day.rows.flatMap(r => [...(r.photoIds || []), ...(r.anomIds || []), ...(r.retourIds || [])])], `${recTitle(K)} du ${fmtDate(day.date)}`); render(); }
        if (v === 'pvgday') return pvgDay(p, day, save);
        if (v === 'pvgtpl') { const w = await menu('Modèles de fiches', [{ label: 'Modèle intégré : changer le PDF de la fiche de contrôle', icon: 'upload', value: 'b' }, { label: '＋ Nouveau modèle (mon PDF)…', icon: 'plus', value: 'n' }, ...(ftList(p).length ? [{ label: 'Gérer mes modèles…', icon: 'settings', value: 'm' }] : [])]); if (w === 'b') await pvgTemplate(p, true); if (w === 'n') await ftNew(p); if (w === 'm') await ftManage(p); return; }
        if (v === 'date') { const r = await formSheet('Date', [{ name: 'date', label: 'Date', type: 'date', value: day.date }]); if (r && r.date) { day.date = r.date; await save(); render(); } }
        if (v === 'del' && await confirmBox('Supprimer ce tableau ?\n(il reste 30 jours dans la corbeille : ⋮ › Corbeille)')) {
          await save(); await trashPut(day.projectId, { kind: 'day', day: JSON.parse(JSON.stringify(day)) });
          await DB.del('receptions', day.id); unBack(); el.remove(); resolve(); toast('Tableau mis à la corbeille', { action: 'Annuler', onAction: () => openTrash(day.projectId) });
        }
        if (v === 'trash') openTrash(day.projectId);
      };
      // collaboration : état de synchronisation du tableau (en attente / conflits / refus) — calculé sur les données locales réelles
      const qs = $('[data-qcsync]', el);
      if (qs && typeof Team !== 'undefined' && Team.qcDayStatus) Team.qcDayStatus(day).then(x => {
        if (!x || !qs.isConnected) return;
        qs.className = 'qc-sync ' + (x.conflicts || x.refus ? 'cf' : x.pending ? 'wait' : 'ok');
        qs.textContent = x.conflicts || x.refus ? `⚠ ${x.conflicts + x.refus} à traiter` : x.pending ? `⏳ ${x.pending} en attente de synchronisation` : '✓ Synchronisé';
        qs.title = 'Ouvrir le panneau Collaboration'; qs.onclick = () => { try { localStorage.setItem('collab.tab', x.conflicts || x.refus ? 'conf' : 'sync'); } catch (e) {} if (typeof CollabApp !== 'undefined') CollabApp.open(p); };
      }).catch(() => {});
    }

    // Éditeur d'une ligne
    function editRow(i) {
      const isNew = i === null;
      const last = day.rows[day.rows.length - 1] || {};
      const r = isNew ? { id: DB.uid(), zone: last.zone || '', niv: last.niv || '', element: '', classe: last.classe || '', avec: last.avec || '', pvRecu: false, status: isBeton(K) ? 'progress' : 'pending', obs: '', photoIds: [], retourIds: [] } : { ...day.rows[i], photoIds: [...(day.rows[i].photoIds || [])], anomIds: [...(day.rows[i].anomIds || [])], retourIds: [...(day.rows[i].retourIds || [])] };
      const qcWho = u => { const m = ((typeof Team !== 'undefined' && Team.members && Team.members()) || []).find(x => x.uid === u); return m ? (m.name || m.email || '') : ''; };
      const qcLast = !isNew && r.qcBy ? `<p class="muted qc-last">Dernière modification : ${esc(qcWho(r.qcBy) || 'un collaborateur')}${r.qcCreatedBy && r.qcCreatedBy !== r.qcBy ? ' · créée par ' + esc(qcWho(r.qcCreatedBy) || 'un collaborateur') : ''}</p>` : '';
      const s = sheet(`${qcLast}<div class="form" id="rowf"></div>`, { title: isNew ? 'Nouvelle ligne' : 'Modifier la ligne' });
      const f = $('#rowf', s.el), phOpen = new Set();
      async function draw() {
        const peekAll = async (ids) => { const o = []; for (const id of ids || []) { const x = await DB.peek('files', id); if (x) o.push(x); } return o; };
        r.anomIds = r.anomIds || [];
        const photos = await peekAll(r.photoIds), anoms = await peekAll(r.anomIds), retours = await peekAll(r.retourIds);
        const fold = (sec, ttl, list, extra = '') => `<div class="ph3-b ${sec === 'anomIds' ? 'an' : sec === 'retourIds' ? 'ok' : ''} ${phOpen.has(sec) ? 'open' : ''}"><button type="button" class="ph3-h" data-fold="${sec}"><span>${ttl}</span>${list.length ? `<i>${list.length}</i>` : ''}<u>${icon('chevdown')}</u></button>${phOpen.has(sec) ? thumbs(list, sec) + extra : ''}</div>`;
        const thumbs = (list, sec) => `<div class="thumbs">${list.map(f => `<div class="t" data-id="${f.id}" data-sec="${sec}">${fileThumbHTML(f)}<button class="x" data-del="${f.id}">×</button></div>`).join('')}<button class="t add" data-add="${sec}">${icon('camera')}</button></div>`;
        f.innerHTML = `
          <div class="kv"><label>Zone<input name="zone" value="${esc(r.zone)}" inputmode="numeric" placeholder="11"></label>
            <label>Niveau<input name="niv" list="dl-niv" value="${esc(r.niv)}" placeholder="R+5"></label>${isBeton(K) ? '' : `<label>Partie<input name="partie" value="${esc(r.partie || '')}" placeholder="A"></label>`}</div>
          <datalist id="dl-niv">${NIVEAUX.map(n => `<option value="${n}">`).join('')}</datalist>
          <label>Élément<input name="element" value="${esc(r.element)}" placeholder="Ex : Voile CR 77 Axe D2"></label>
          ${isBeton(K) ? '' : `<label>Type d’ouvrage<input name="otype" list="dl-otype" value="${esc(r.otype || '')}" placeholder="${esc((typeof QM !== 'undefined' && QM.typeOf && r.element) ? 'Auto : ' + QM.typeOf(r.element) : 'Poteau, Voile, Semelle isolée, Gradin…')}"></label><datalist id="dl-otype">${((typeof QM !== 'undefined' && QM.OTYPES) || []).map(t => `<option value="${t}">`).join('')}</datalist>`}
          <button type="button" class="btn ghost small rc-place" data-a="place">📍 ${r.pinId ? 'Voir sur le plan / déplacer' : 'Placer cet ouvrage sur le plan'}</button>
          <div class="fld">Indice coffrage<div class="ind-dt"><input name="indCof" value="${esc(r.indCof || '')}" placeholder="P1" maxlength="8"><input name="indCofD" type="date" value="${esc(r.indCofD || '')}"></div></div>
          <div class="fld">Indice ferraillage<div class="ind-dt"><input name="indFer" value="${esc(r.indFer || '')}" placeholder="P1" maxlength="8"><input name="indFerD" type="date" value="${esc(r.indFerD || '')}"></div></div>
          ${isBeton(K) ? `<label>Classe béton<input name="classe" list="dl-classe" value="${esc(r.classe || '')}" placeholder="Ex : B30"></label><datalist id="dl-classe">${CLASSES.map(c => `<option value="${c}">`).join('')}</datalist>
          <div class="fld">Suivi décoffrage<div class="seg"><button type="button" data-dcf="1" class="${decofOn(r) ? 'on' : ''}">Oui</button><button type="button" data-dcf="0" class="${!decofOn(r) ? 'on' : ''}">Non</button></div>
            ${decofOn(r) ? `<div class="dcf-row">${r.status === 'ok' ? decofCell(p, day, r) : '<small class="pv-help">Le suivi démarre quand l\u2019élément est « bétonné »</small>'}${r.status === 'ok' ? `<button type="button" class="btn ghost small" data-a="decofok">${r.decofAt ? 'Annuler « décoffré »' : 'Décoffré aujourd\u2019hui'}</button>` : ''}</div>` : ''}</div>` : ''}
          <div class="fld">Statut<div class="seg seg3">${statusesFor(K).map(k => [k, REC_STATUS[k]]).map(([k, v]) => `<button type="button" data-st="${k}" class="${r.status === k ? 'on' : ''}" style="${r.status === k ? `background:${v.color}` : ''}">${stLabel(K, k)}</button>`).join('')}</div></div>
          ${isBeton(K) ? '' : `<div class="fld">PV <small class="pv-help">touchez pour changer</small><div class="seg pvsw"><button type="button" data-pvt="r" class="${pvRec(r) ? 'ok' : 'no'}">${pvRec(r) ? `✓ Reçu${r.pvRecuAt ? ' le ' + recDateLabel(r.pvRecuAt) : ''}` : '✗ Non reçu'}</button><button type="button" data-pvt="l" class="${r.pvLivre ? 'ok' : 'nl'}">${r.pvLivre ? `✓ Livré${r.pvLivreAt ? ' le ' + recDateLabel(r.pvLivreAt) : ''}` : '✗ Non livré'}</button></div></div>
          <label>Réceptionné avec<input name="avec" list="dl-avec" value="${esc(r.avec || '')}" placeholder="Nom (ex : M. Alaoui — BET)"></label><datalist id="dl-avec">${NAMES.map(n => `<option value="${esc(n)}">`).join('')}</datalist>`}
          <div class="fld">Registre général<div class="kv"><label>Fiche Topo<input name="topo" value="${esc(r.topo || '')}" placeholder="N° / lien"></label><label>Fiche Labo<input name="labo" value="${esc(r.labo || '')}" placeholder="N° / lien"></label></div>
            <div class="kv"><label>Listing<input name="listing" value="${esc(r.listing || '')}" placeholder="Réf."></label><label>Responsable ouvrage<input name="resp" list="dl-resp" value="${esc(r.resp || '')}" placeholder="Nom"></label></div><datalist id="dl-resp">${RESPS.map(n => `<option value="${esc(n)}">`).join('')}</datalist></div>
          <label>Observation ${r.status === 'reserve' ? '/ ' + resLabel(K).toLowerCase() : ''}<textarea name="obs" style="min-height:64px" placeholder="${r.status === 'reserve' ? (isBeton(K) ? 'Ex : ségrégation en pied de voile, nid de cailloux…' : 'Ex : cales manquantes côté axe D2') : 'Optionnel'}">${esc(r.obs)}</textarea></label>
          <div class="ph3">
            ${fold('photoIds', `📷 Photos ${isBeton(K) ? 'du bétonnage' : 'de la partie d\u2019ouvrage'}`, photos)}
            ${fold('anomIds', `⚠️ ${isBeton(K) ? 'Défauts' : 'Anomalies'}`, anoms)}
            ${fold('retourIds', `✅ ${isBeton(K) ? 'Réparation des défauts' : 'Réparation des anomalies'}`, retours, r.status === 'reserve' || anoms.length || r.liftedAt ? `<button type="button" class="btn ${r.liftedAt ? 'ghost' : ''} small" data-a="lift" style="align-self:flex-start;margin-top:8px">${icon('check')} ${r.liftedAt ? `${isBeton(K) ? 'Réparé' : 'Réserve levée'} le ${recDateLabel(r.liftedAt)} (annuler)` : (isBeton(K) ? 'Marquer comme réparé' : 'Marquer la réserve comme levée')}</button>` : '')}
          </div>
          ${!isNew ? `<button type="button" class="btn ghost small bon-btn" data-a="bon">📝 ${r.bon ? 'Bon de bétonnage (voir / modifier)' : 'Bon de bétonnage'}</button>` : ''}
          ${!isNew && !isBeton(K) ? `<button type="button" class="btn ghost small cp-btn" data-a="cpb">${icon('calendar')} Copier vers le programme de bétonnage</button>` : ''}
          ${[...photos, ...anoms, ...retours].some(x => x.blob) && !isNew ? `<button type="button" class="btn ghost small fr-btn" data-a="free">☁ Libérer ${[...photos, ...anoms, ...retours].filter(x => x.blob).length} photo(s) du téléphone</button>` : ''}${[...photos, ...anoms, ...retours].some(x => !x.blob && x.freed) ? `<div class="fr-mini">☁ ${[...photos, ...anoms, ...retours].filter(x => !x.blob && x.freed).length} photo(s) uniquement dans Drive</div>` : ''}
          <div class="fld">Croquis ${isBeton(K) ? '(partie bétonnée en couleur)' : '(partie réceptionnée en couleur)'}</div>
          <div class="sk-row">${r.croquisId ? `<img class="sk-thumb" data-a="skview">` : ''}<button type="button" class="btn ghost small" data-a="sketch">${icon('pen')} ${r.croquisId ? 'Modifier le croquis' : 'Dessiner un croquis'}</button>${r.croquisId ? `<button type="button" class="btn ghost small" data-a="skdel" style="flex:none">${icon('trash')}</button>` : ''}</div>
          <div class="btnrow" style="padding:0">${!isNew ? `<button class="btn danger" data-a="del" style="flex:none;padding:14px 16px">${icon('trash')}</button>` : ''}
            <button class="btn ghost" data-a="cancel">Annuler</button><button class="btn" data-a="ok">${isNew ? 'Ajouter' : 'Enregistrer'}</button></div>
          ${isNew ? `<button class="btn ghost" data-a="okmore" style="margin-top:-4px">Ajouter et ligne suivante</button>` : `${!isBeton(K) ? `<div class="pvg-row"><button class="btn pvg-b" data-a="pvgen">📝 ${esc(fcName(p, fcSel(p)).replace(/\s*\(.*\)/, ''))}${fcFile(r, fcSel(p)) ? ' ✓' : ' · remplir'}</button><button class="btn ghost pvg-m" data-a="pvgm" title="Changer de modèle">⇄</button></div>` : ''}<button class="btn ghost" data-a="wa" style="margin-top:-4px">${icon('share')} Envoyer cet ouvrage (WhatsApp)</button>${(r.photoIds.length + r.retourIds.length) ? `<button class="btn ghost" data-a="waph" style="margin-top:-4px">${icon('camera')} Envoyer toutes ses photos (${r.photoIds.length + r.retourIds.length})</button>` : ''}`}`;
        Thumbs.fill(f);
        $$('[data-fold]', f).forEach(b => b.onclick = (e) => { e.preventDefault(); const k = b.dataset.fold; phOpen.has(k) ? phOpen.delete(k) : phOpen.add(k); draw(); });
        const plc = $('[data-a=place]', f); if (plc) plc.onclick = async (e) => {
          e.preventDefault(); if (!await commit()) return; s.close();
          await recPinFlow(day, r, K, { save, refresh: () => render() });
        };
        const bnb = $('[data-a=bon]', f); if (bnb) bnb.onclick = async (e) => { e.preventDefault(); if (!await commit()) return; const cfg = bonCfg(p); const b = r.bon ? { ...r.bon, sig: { ...(r.bon.sig || {}) } } : bonFromRow(r, day.date, cfg);
          const idx = day.rows.indexOf(r) >= 0 ? day.rows.indexOf(r) : i; s.close();   // la fiche se ferme pour laisser le bon s'afficher par-dessus
          await openBon(p, b, async (bb) => { r.bon = bb; day.rows[idx] = r; await save(); }, async () => { r.bon = null; day.rows[idx] = r; await save(); }); render(); };
        const cpb = $('[data-a=cpb]', f); if (cpb) cpb.onclick = async (e) => { e.preventDefault(); if (!await commit()) return; await copyToBeton(day.projectId, [r]); };
        const frb = $('[data-a=free]', f); if (frb) frb.onclick = async (e) => { e.preventDefault(); if (!await commit()) return; await freeFilesUI([...r.photoIds, ...(r.anomIds || []), ...r.retourIds], r.element || 'ouvrage'); draw(); };
        $$('[name]', f).forEach(inp => inp.oninput = () => { r[inp.name] = inp.value; });
        $$('[data-st]', f).forEach(b => b.onclick = () => { r.status = b.dataset.st; draw(); });
        $$('[data-pvt]', f).forEach(b => b.onclick = () => { if (b.dataset.pvt === 'r') { const on = !pvRec(r); r.pvRecu = on; r.pvExist = false; r.pvRecuAt = on ? todayISO() : null; }
          else { r.pvLivre = !r.pvLivre; r.pvLivreAt = r.pvLivre ? todayISO() : null; } draw(); });
        $$('[data-dcf]', f).forEach(b => b.onclick = () => { r.decof = b.dataset.dcf === '1'; draw(); });
        const dco = $('[data-a=decofok]', f); if (dco) dco.onclick = () => { r.decofAt = r.decofAt ? null : todayISO(); draw(); };
        $$('[data-bet]', f).forEach(b => b.onclick = () => { r.pvLivre = b.dataset.bet === '1'; r.pvLivreAt = r.pvLivre ? todayISO() : null; draw(); });
        $$('[data-add]', f).forEach(b => b.onclick = async (e) => {
          e.preventDefault(); const sec = b.dataset.add;
          const recs = await addPhotos(day.projectId, { source: `${sec === 'retourIds' ? 'Réparation' : sec === 'anomIds' ? 'Anomalie' : 'Réception'} ${recDateLabel(day.date)} · ${r.element || ''}`, link: { moduleId: 'reception', recordId: String(r.id || day.id || day.date || ''), fieldId: String(sec) } });
          if (recs.length) {
            r[sec] = r[sec] || []; r[sec].push(...recs.map(x => x.id));
            if (sec === 'anomIds' && r.status !== 'reserve' && !isBeton(K) && await confirmBox('Passer cet ouvrage en « Avec réserve » ?', 'Oui')) r.status = 'reserve';
            if (sec === 'retourIds' && r.status === 'reserve' && !r.liftedAt && await confirmBox(isBeton(K) ? 'Marquer comme réparé aujourd\'hui ?' : 'Marquer la réserve comme levée aujourd\'hui ?', isBeton(K) ? 'Oui, réparé' : 'Oui, réserve levée')) r.liftedAt = todayISO();
            draw();
          }
        });
        if (r.croquisId) { const cf = await DB.get('files', r.croquisId); const ti = $('.sk-thumb', f); if (cf && ti) { ti.src = BlobURL.get(cf.id, cf.blob); ti.onclick = () => showImage(ti.src, `Croquis · ${r.element}`); } }
        ($('[data-a=sketch]', f)||{}).onclick = async () => {
          const res = await openSketch({ title: `Croquis · ${r.element || 'ouvrage'}`, data: r.croquis || null, projectId: day.projectId });
          if (!res) return;
          if (r.croquisId) { await DB.del('files', r.croquisId); BlobURL.drop(r.croquisId); }
          const rec = await DB.put('files', { projectId: day.projectId, blob: res.blob, mime: 'image/jpeg', role: 'croquis', name: `croquis ${r.element || ''}.jpg`, w: SKW, h: SKH });
          r.croquisId = rec.id; r.croquis = res.data; draw();
        };
        const skd = $('[data-a=skdel]', f); if (skd) skd.onclick = async () => { if (await confirmBox('Supprimer le croquis ?')) { await DB.del('files', r.croquisId); r.croquisId = null; r.croquis = null; draw(); } };
        const lift = $('[data-a=lift]', f); if (lift) lift.onclick = () => { r.liftedAt = r.liftedAt ? null : todayISO(); draw(); };
        $$('.thumbs .t[data-id]', f).forEach(t => t.onclick = async (e) => {
          const id = t.dataset.id, sec = t.dataset.sec;
          if (e.target.closest('[data-del]')) { e.preventDefault(); r[sec] = r[sec].filter(x => x !== id); draw(); return; }
          if ([...photos, ...anoms, ...retours].some(x => !x.blob)) { const l3 = loading('Téléchargement depuis Drive…'); try { for (const x of [...photos, ...anoms, ...retours]) if (!x.blob) { const g = await DB.get('files', x.id); if (g && g.blob) x.blob = g.blob; } } finally { l3.close(); } }
          const all = [...photos.map(x => [x, 'Photo']), ...anoms.map(x => [x, isBeton(K) ? 'Défaut' : 'Anomalie']), ...retours.map(x => [x, 'Réparation'])].filter(([x]) => x.blob);
          showGallery(all.map(([x, lb]) => ({ src: BlobURL.get(x.id, x.blob), caption: `${lb} · ${r.element}`, fileId: x.id })), all.findIndex(([x]) => x.id === id));
          const gl = document.querySelector('.gallery [data-a=x]'); if (gl) { const o = gl.onclick; gl.onclick = () => { o(); draw(); }; }
        });
        const commit = async () => {
          if (!r.element.trim()) { toast('Écrivez l\'élément'); return false; }
          { const st = qcRights(day); if (st && typeof QCollab !== 'undefined') {   // Quality Collaboration : colonnes et zones de la mission
            const o = isNew ? null : day.rows[i];
            const why = isNew ? qcDeny(day, 'create', r.zone) : (() => { const so = QCollab.split(o), sn = QCollab.split(r);
              if (so.zone !== sn.zone) return 'Changement de zone réservé au responsable (transfert)';
              if (!QCollab.same(so.t, sn.t) && !st.t) return qcDeny(day, 't'); if (!QCollab.same(so.a, sn.a) && !st.a) return qcDeny(day, 'a'); return qcDeny(day, null, o.zone); })();
            if (why) { toast(why); return false; } } }
          if (isNew) day.rows.push(r); else day.rows[i] = r;
          await save();
          await recPinSync(r);
          return true;
        };
        ($('[data-a=cancel]', f)||{}).onclick = () => s.close();
        ($('[data-a=ok]', f)||{}).onclick = async () => { if (await commit()) { s.close(); render(); } };
        const om = $('[data-a=okmore]', f); if (om) om.onclick = async () => { if (await commit()) { s.close(); render(); editRow(null); } };
        const wa = $('[data-a=wa]', f); if (wa) wa.onclick = async () => { if (await commit()) shareRow(p, day, r); };
        const pvb = $('[data-a=pvgen]', f); if (pvb) pvb.onclick = async () => { if (await commit()) { await ficheMenu(p, day, r, save); draw(); } };
        const pvm = $('[data-a=pvgm]', f); if (pvm) pvm.onclick = async () => { await ficheMenu(p, day, r, save, { change: true }); draw(); };
        const wph = $('[data-a=waph]', f); if (wph) wph.onclick = async () => { const ld = loading('Préparation des photos…'); try { await sharePhotos([...r.photoIds, ...(r.anomIds || []), ...r.retourIds], `${r.zone ? 'Zone ' + r.zone + ' · ' : ''}${r.niv ? r.niv + ' · ' : ''}${r.element} — ${fmtDate(day.date)}`, r.element || 'photo'); } finally { ld.close(); } };
        const del = $('[data-a=del]', f); if (del) del.onclick = async () => { if (await confirmBox('Supprimer cette ligne ?')) { const row = day.rows[i]; await trashPut(day.projectId, { kind: 'row', dayId: day.id, date: day.date, type: day.type, idx: i, row }); day.rows.splice(i, 1); await save(); s.close(); render();
          toast('Ligne supprimée', { action: 'Annuler', onAction: () => undo() }); } };
        if (isNew && !r.element) setTimeout(() => $('[name=element]', f)?.focus(), 250);
      }
      draw();
    }
    render();
  });
}

// ---------- Exports ----------
function receptionText(p, day) { return recMessage(p, day, day.rows); }

async function receptionPdf(p, day, { tableOnly = false } = {}) {
  const ld = loading('Création du PDF…');
  try {
    const K = kindOf(day);
    const R = newDoc(recTitle(K), p, { plain: true }); const { doc, M, W } = R;
    // bandeau titre façon tableau
    doc.setDrawColor(60, 60, 60); doc.setLineWidth(0.3);
    if (p.pdfTitle) {
      doc.rect(M, R.y, W - 2 * M, 10); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(20, 20, 20);
      doc.text(pt(p.pdfTitle), W / 2, R.y + 6.8, { align: 'center' }); R.y += 10;
    }
    doc.setFont('helvetica', 'bold'); doc.setTextColor(20, 20, 20);
    doc.setFillColor(201, 218, 248); doc.rect(M, R.y, W - 2 * M, 8, 'FD');
    doc.setFontSize(10); doc.text(pt(`${recTitle(K)} (post jour)`), M + 3, R.y + 5.5);
    doc.setTextColor(220, 30, 30); doc.setFontSize(12); doc.text(`Date ${recDateLabel(day.date)}`, W - M - 3, R.y + 5.8, { align: 'right' }); R.y += 8;
    // en-têtes
    const cols = isBeton(K)
      ? [{ t: 'Zone', w: 13 }, { t: 'NIV', w: 15 }, { t: recColHead(K), w: 64 }, { t: 'Classe', w: 16 }, { t: 'Statut', w: 26 }, { t: 'Observation', w: W - 2 * M - 134 }]
      : [{ t: 'Zone', w: 12 }, { t: 'NIV', w: 14 }, { t: recColHead(K), w: 58 }, { t: 'Statut', w: 25 }, { t: 'PV', w: 15 }, { t: 'Avec', w: 26 }, { t: 'Observation', w: W - 2 * M - 150 }];
    const cx = []; { let x = M; cols.forEach(c => { cx.push(x); x += c.w; }); }
    const iSt = cols.findIndex(c => c.t === 'Statut'), iOb = cols.length - 1;
    const head = () => {
      doc.setFillColor(201, 218, 248); doc.rect(M, R.y, W - 2 * M, 8, 'FD');
      doc.setTextColor(20, 20, 20); doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5);
      let x = M; cols.forEach(c => { doc.text(pt(c.t), x + c.w / 2, R.y + 5.4, { align: 'center' }); x += c.w; doc.line(x, R.y, x, R.y + 8); });
      R.y += 8;
    };
    head();
    const rows = reportRows(K, day.rows);
    for (const r of rows) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
      const el = doc.splitTextToSize(pt(r.element), cols[2].w - 3), ob = doc.splitTextToSize(pt(r.obs || ''), cols[iOb].w - 3);
      const h = Math.max(8, Math.max(el.length, ob.length, isBeton(K) ? 1 : doc.splitTextToSize(pt(r.avec || ""), 23).length) * 4.4 + 3.5);
      if (R.y + h > 297 - 18) { doc.addPage(); R.header(); head(); }
      if (r.status === 'reserve') { doc.setFillColor(255, 243, 224); doc.rect(M, R.y, W - 2 * M, h, 'F'); }
      if (r.status === 'progress') { doc.setFillColor(226, 236, 255); doc.rect(M, R.y, W - 2 * M, h, 'F'); }
      doc.rect(M, R.y, W - 2 * M, h);
      let x = M; cols.forEach(c => { x += c.w; doc.line(x, R.y, x, R.y + h); });
      doc.setTextColor(20, 20, 20); doc.setFont('helvetica', 'bold');
      doc.text(pt(r.zone || ''), M + cols[0].w / 2, R.y + 5.5, { align: 'center' });
      doc.text(pt(r.niv || ''), M + cols[0].w + cols[1].w / 2, R.y + 5.5, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      el.forEach((l, j) => doc.text(l, M + cols[0].w + cols[1].w + 1.5, R.y + 5.5 + j * 4.4));
      if (!isBeton(K)) {
        const iPv = cols.findIndex(c => c.t === 'PV'), iAv = iPv + 1;
        doc.setFont('helvetica', 'bold'); if (pvRec(r)) doc.setTextColor(22, 163, 74); else if (r.status !== 'pending') doc.setTextColor(220, 38, 38);
        doc.text(pvRec(r) ? (r.pvLivre ? 'Livré BET' : 'Reçu') : r.status !== 'pending' ? 'Non reçu' : '', cx[iPv] + cols[iPv].w / 2, R.y + 5.5, { align: 'center' }); doc.setTextColor(20, 20, 20); doc.setFont('helvetica', 'normal');
        doc.splitTextToSize(pt(r.avec || ''), cols[iAv].w - 3).forEach((l, j) => doc.text(l, cx[iAv] + 1.5, R.y + 5.5 + j * 4.4));
      }
      if (isBeton(K)) { doc.setFont('helvetica', 'bold'); doc.text(pt(r.classe || ''), cx[3] + cols[3].w / 2, R.y + 5.5, { align: 'center' }); }
      const st = REC_STATUS[r.status] || REC_STATUS.pending, c = hexRGB(st.color);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...c);
      doc.text(pt(stLabel(K, r.status)), cx[iSt] + cols[iSt].w / 2, R.y + 5.5, { align: 'center' });
      if (r.status === 'reserve' && r.liftedAt) { doc.setTextColor(22, 163, 74); doc.text(pt(`${liftLabel(K)} le ${recDateLabel(r.liftedAt).slice(0, 5)}`), cx[iSt] + cols[iSt].w / 2, R.y + 9.6, { align: 'center' }); }
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(r.status === 'reserve' ? 190 : 60, r.status === 'reserve' ? 90 : 60, r.status === 'reserve' ? 0 : 60);
      ob.forEach((l, j) => doc.text(l, cx[iOb] + 1.5, R.y + 5.5 + j * 4.4));
      R.y += h;
    }
    R.y += 5;
    const ok = rows.filter(r => r.status === 'ok').length, rs = rows.filter(r => r.status === 'reserve').length;
    if (isBeton(K)) R.text(`Total : ${rows.length} élément(s) · ${ok} bétonné(s) · ${rows.filter(r => r.status === 'progress').length} en cours`, { size: 10, bold: true, gap: 4 });
    else R.text(`Total : ${rows.length} élément(s) · ${ok} ${stLabel(K, 'ok').toLowerCase()}(s) · ${rs} ${stLabel(K, 'reserve').toLowerCase()} · ${rows.length - ok - rs} ${stLabel(K, 'pending').toLowerCase()}(s)`, { size: 10, bold: true, gap: 4 });
    // photos
    const withPh = tableOnly ? [] : rows.filter(r => (r.photoIds || []).length || (r.retourIds || []).length || r.croquisId);
    if (withPh.length) {
      R.text('Photos', { size: 12, bold: true, gap: 2 });
      for (const r of withPh) {
        R.text(`${r.zone ? 'Zone ' + r.zone + ' · ' : ''}${r.niv ? r.niv + ' · ' : ''}${r.element}`, { size: 9.5, bold: true, gap: 1 });
        for (const [lab, ids, good] of [[r.status === 'reserve' ? photoLabels(K)[0] : 'Photos', r.photoIds || [], false], [photoLabels(K)[1], r.retourIds || [], true], ['Croquis', r.croquisId ? [r.croquisId] : [], true]]) {
        if (!ids.length) continue;
        R.text(lab, { size: 8.5, color: good ? [22, 163, 74] : [200, 90, 0], gap: 0.5 });
        let x = M; const bh = 50; R.need(bh + 3);
        for (const id of ids.slice(0, 4)) {
          const f = await DB.get('files', id); if (!f) continue;
          const im = await blobToJpegURL(f.blob, 700);
          let w = im.w * (bh / im.h), h = bh; if (w > 85) { w = 85; h = im.h * (85 / im.w); }
          if (x + w > W - M) { R.y += bh + 3; x = M; R.need(bh + 3); }
          doc.addImage(im.url, 'JPEG', x, R.y, w, h); x += w + 3;
        }
        R.y += bh + 5;
        }
      }
    }
    // PV du jour
    if (!tableOnly && (day.pvIds || []).length) {
      doc.addPage(); R.header();
      R.text(`PV du jour — ${fmtDate(day.date)}`, { size: 13, bold: true, gap: 3 });
      for (const id of day.pvIds) {
        const f = await DB.get('files', id); if (!f) continue;
        const im = await blobToJpegURL(f.blob, 1400);
        const maxW = W - 2 * M, maxH = 250; const k = Math.min(maxW / im.w, maxH / im.h);
        R.need(im.h * k + 4); doc.addImage(im.url, 'JPEG', M + (maxW - im.w * k) / 2, R.y, im.w * k, im.h * k); R.y += im.h * k + 6;
      }
    }
    R.finish();
    const fileName = `${safeName(recTitle(K))}_${day.date}.pdf`;
    if (tableOnly) await shareBlob(doc.output('blob'), fileName, { ask: false });
    else await sharePdf(doc, fileName);
  } catch (e) { console.error(e); alertBox('Erreur PDF : ' + (e.message || e)); }
  finally { ld.close(); }
}

// Export du registre général filtré (mêmes colonnes que le tableau historique + les quatre colonnes métier).
async function registreCsv(p, hits, kind) {
  const B = isBeton(kind), q = (v) => { const t = String(v ?? ''); return `"${(/^[\s]*[=+@-]/.test(t) ? "'" + t : t).replace(/"/g, '""')}"`; };
  const lines = [[p.pdfTitle || p.name], ['Date', 'Zone', 'NIV', recColHead(kind), ...(B ? ['Classe béton'] : []), 'Statut', ...(B ? [] : ['PV', 'Réceptionné avec']), 'Observation', ...REG_COLS.map(([, t]) => t)],
    ...hits.map(({ d, r }) => [recDateLabel(d.date), r.zone, r.niv, r.element, ...(B ? [r.classe || ''] : []), stLabel(kind, r.status), ...(B ? [] : [pvRec(r) ? (r.pvLivre ? 'Livré BET' : 'Reçu') : r.status !== 'pending' ? 'Non reçu' : '', r.avec || '']), r.obs, ...REG_COLS.map(([k]) => recDocVal(r, k))])];
  await shareBlob(new Blob(['\ufeff' + lines.map(l => l.map(q).join(';')).join('\r\n')], { type: 'text/csv' }), `${safeName(recTitle(kind))}_registre.csv`);
}
async function receptionCsv(p, day, { tableOnly = false } = {}) {
  const q = (value) => {
    const text = String(value ?? '');
    const cell = tableOnly && /^[\s]*[=+@-]/.test(text) ? "'" + text : text;
    return `"${cell.replace(/"/g, '""')}"`;
  };
  const K = kindOf(day);
  const B = isBeton(K);
  const lines = [[p.pdfTitle || p.name], [recTitle(K), '', '', '', `Date ${recDateLabel(day.date)}`], ['Zone', 'NIV', recColHead(K), ...(B ? ['Classe béton'] : []), 'Statut', ...(B ? [] : ['PV', 'Réceptionné avec']), 'Observation', ...REG_COLS.map(([, t]) => t)],
    ...reportRows(K, day.rows).map(r => [r.zone, r.niv, r.element, ...(B ? [r.classe || ''] : []), stLabel(K, r.status) + (r.status === 'reserve' && r.liftedAt ? ` (${liftLabel(K).toLowerCase()} ${recDateLabel(r.liftedAt)})` : ''), ...(B ? [] : [pvRec(r) ? (r.pvLivre ? 'Livré BET' : 'Reçu') : r.status !== 'pending' ? 'Non reçu' : '', r.avec || '']), r.obs, ...REG_COLS.map(([k]) => recDocVal(r, k))])];
  const csv = '﻿' + lines.map(l => l.map(q).join(';')).join('\r\n');
  const fname = `${safeName(recTitle(K))}_${day.date}.csv`;
  const P = window.Capacitor?.Plugins || {};
  if (P.Filesystem && P.Share) {
    await P.Filesystem.writeFile({ path: fname, data: csv, directory: 'CACHE', encoding: 'utf8' });
    const { uri } = await P.Filesystem.getUri({ path: fname, directory: 'CACHE' });
    try { await P.Share.share({ title: fname, files: [uri], dialogTitle: 'Envoyer le tableau' }); } catch (e) {}
  } else {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = fname; a.click(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
}

// ---------- Synchronisation Google Sheets (Drive) ----------
function sheetsScript(sheetId) {
  return `// Chantier → Google Sheets : à coller dans script.google.com
const SHEET_ID = '${sheetId || 'COLLER_ICI_L_ID_DU_FICHIER'}';
function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  const ss = SpreadsheetApp.openById(SHEET_ID);
  // 1 onglet par jour (ex : "09-10 Ferraillage"), réécrit à chaque envoi
  const sh = ss.getSheetByName(d.sheet) || ss.insertSheet(d.sheet);
  sh.clear();
  sh.getRange(1, 1, 1, 5).merge().setValue(d.project).setFontSize(14).setFontWeight('bold').setHorizontalAlignment('center');
  sh.getRange(2, 1, 1, 4).merge().setValue(d.title).setBackground('#c9daf8').setFontWeight('bold');
  sh.getRange(2, 5).setValue('Date ' + d.dateLabel).setFontColor('#e00000').setFontWeight('bold').setBackground('#c9daf8');
  sh.getRange(3, 1, 1, 5).setValues([d.head]).setBackground('#c9daf8').setFontWeight('bold').setHorizontalAlignment('center');
  if (d.rows.length) sh.getRange(4, 1, d.rows.length, 5).setValues(d.rows).setVerticalAlignment('middle').setWrap(true);
  sh.getRange(3, 1, d.rows.length + 1, 5).setBorder(true, true, true, true, true, true);
  sh.setColumnWidth(3, 380); sh.setColumnWidth(5, 220);
  // historique de toutes les lignes
  const h = ss.getSheetByName('Historique') || ss.insertSheet('Historique');
  if (h.getLastRow() === 0) h.appendRow(['Date', 'Type', 'Zone', 'NIV', 'Élément', 'Statut', 'Observation']);
  const old = h.getDataRange().getValues();
  for (let i = old.length - 1; i >= 1; i--) if (old[i][0] === d.dateLabel && old[i][1] === d.type) h.deleteRow(i + 1);
  d.rows.forEach(r => h.appendRow([d.dateLabel, d.type, r[0], r[1], r[2], r[3], r[4]]));
  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}`;
}
const sheetIdFrom = (url) => (String(url || '').match(/\/spreadsheets\/d\/([\w-]{20,})/) || String(url || '').match(/\/d\/([\w-]{20,})/) || [])[1] || '';

async function sheetsSetup() {
  const p = await DB.get('projects', App.project.id);
  const rec = (p.quickLinks || []).find(q => q.id === 'reception');
  const sid = sheetIdFrom(rec && rec.url);
  const s = sheet(`<div class="form">
    <div class="muted" style="font-size:14px;line-height:1.6">
      Pour remplir automatiquement votre fichier Google Sheets (Drive) depuis l'application :<br>
      <b>1.</b> Le fichier doit être au format <b>Google Sheets</b> (si c'est un .xlsx : Fichier → Enregistrer au format Google Sheets).<br>
      <b>2.</b> Ouvrez <b>script.google.com</b> dans Chrome (mode ordinateur) → <b>Nouveau projet</b>.<br>
      <b>3.</b> Effacez tout et collez le code (bouton Copier ci-dessous)${sid ? '' : ', puis remplacez COLLER_ICI_L_ID_DU_FICHIER par l\'ID du fichier (la partie après /d/ dans le lien)'}.<br>
      <b>4.</b> <b>Déployer → Nouveau déploiement → Application Web</b> · Exécuter en tant que : <b>Moi</b> · Accès : <b>Tout le monde</b> → Autoriser.<br>
      <b>5.</b> Copiez l'<b>URL de l'application Web</b> et collez-la ici.
    </div>
    <button class="btn ghost" data-a="copy">${icon('file')} Copier le code du script</button>
    <label>URL de l'application Web (Apps Script)<input name="url" type="url" value="${esc(p.sheetsUrl || '')}" placeholder="https://script.google.com/macros/s/…/exec"></label>
    <div class="btnrow" style="padding:0"><button class="btn ghost" data-a="cancel">Fermer</button><button class="btn" data-a="ok">Enregistrer</button></div>
  </div>`, { title: 'Liaison Google Sheets' });
  ($('[data-a=copy]', s.el)||{}).onclick = async () => {
    const code = sheetsScript(sid);
    try { await navigator.clipboard.writeText(code); toast('Code copié ✓'); }
    catch (e) { const ta = document.createElement('textarea'); ta.value = code; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('Code copié ✓'); }
  };
  ($('[data-a=cancel]', s.el)||{}).onclick = () => s.close();
  ($('[data-a=ok]', s.el)||{}).onclick = async () => { p.sheetsUrl = $('[name=url]', s.el).value.trim(); await DB.put('projects', p); App.project = p; s.close(); toast(p.sheetsUrl ? 'Liaison enregistrée ✓' : 'Liaison supprimée'); };
}

async function sendToSheets(p0, day) {
  const p = await DB.get('projects', p0.id);
  if (!p.sheetsUrl) { toast('Configurez d\'abord la liaison Google Sheets'); return sheetsSetup(); }
  const payload = {
    project: p.name, type: kindOf(day), dateLabel: recDateLabel(day.date),
    sheet: `${recDateLabel(day.date).slice(0, 5).replace('/', '-')} ${isBeton(kindOf(day)) ? 'Bétonnage' : 'Ferraillage'}`,
    title: recTitle(kindOf(day)) + ' (post jour)',
    head: ['Zone', 'NIV', recColHead(kindOf(day)), 'Statut', 'Observation'],
    rows: reportRows(kindOf(day), day.rows).map(r => [r.zone || '', r.niv || '', r.element + (isBeton(kindOf(day)) && r.classe ? ` (${r.classe})` : ''), stLabel(kindOf(day), r.status), r.obs || '']),
  };
  const ld = loading('Envoi vers Google Sheets…');
  try {
    const http = window.Capacitor?.Plugins?.CapacitorHttp;
    if (http) {
      const res = await http.post({ url: p.sheetsUrl, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, data: JSON.stringify(payload) });
      if (res.status >= 400) throw new Error('Erreur ' + res.status + ' (vérifiez l\'accès « Tout le monde »)');
    } else {
      await fetch(p.sheetsUrl, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
    }
    day.syncedAt = Date.now(); await DB.put('receptions', day);
    toast('Envoyé vers Google Sheets ✓');
  } catch (e) { console.error(e); alertBox('Envoi impossible : ' + (e.message || e) + '\nVérifiez internet et l\'URL du script.'); }
  finally { ld.close(); }
}

async function shareBlob(blob, fname, opt = {}) {
  const P = window.Capacitor?.Plugins || {};
  // v1.0.53 : avant d'envoyer un PDF (WhatsApp…), on peut corriger son nom (projet, niveau, lot, date)
  if (P.Filesystem && P.Share && opt.ask !== false && /\.pdf$/i.test(fname || '') && typeof formSheet === 'function') {
    const r = await formSheet('Nom du PDF', [{ name: 'n', label: 'Nom du fichier envoyé', value: String(fname).replace(/\.pdf$/i, '') }], { okLabel: 'Envoyer' });
    if (!r) return; const n = String(r.n || '').replace(/[\\/:*?"<>|#]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120); if (n) fname = n + '.pdf';
  }
  if (P.Filesystem && P.Share) {
    const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
    await P.Filesystem.writeFile({ path: fname, data: b64, directory: 'CACHE' });
    const { uri } = await P.Filesystem.getUri({ path: fname, directory: 'CACHE' });
    try { await P.Share.share({ title: fname, files: [uri], dialogTitle: 'Envoyer' }); } catch (e) {}
    return;
  }
  const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = fname; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}

// Analyse un texte libre → lignes { zone, niv, element, classe, status }
function parseRecText(txt, K) {
  const NIV = /(?<![A-Za-z0-9])(R\s*\+\s*\d+(?!\d)|(?:RDC|R\.?D\.?C|Mezz(?:anine)?|SS\s*\d*|SSL|Sous[- ]sol\s*\d*|Fondations?|Terrasse|Toiture)\b)/i;   // « R+4deux poteaux » → R+4
  const out = []; let zone = '', niv = '', status = '';
  for (let raw of String(txt).split(/\r?\n/)) {
    let l = raw.trim().replace(/^[*_~]+|[*_~]+$/g, '').replace(/(^|\s)[*_~]+(?=\S)|(?<=\S)[*_~]+(?=\s|$)/g, '$1').replace(/[✅❌⏳⚠️\u{1F504}✔☑\u{1F7E2}\u{1F534}]/gu, '').replace(/^[\s\-•·▪►>]+/, '').trim();
    if (!l) continue;
    if (/\bdu\s+\d{1,2}[\/.-]\d{1,2}/i.test(l) && /(réception|reception|programme|bétonnage|betonnage)/i.test(l)) continue;   // titre
    if (/:\s*$/.test(l) || /^\(?\d+\)?\s*:?$/.test(l)) {                                                                     // titre de section
      if (/en cours/i.test(l)) status = 'progress'; else if (/non\s+(b[ée]tonn|r[ée]ception)|attente/i.test(l)) status = 'pending'; else if (/r[ée]serve|d[ée]faut/i.test(l)) status = 'reserve'; else if (/b[ée]tonn|r[ée]ceptionn|valid/i.test(l)) status = 'ok';
      continue;
    }
    const zm = l.match(/^zone\s*([\w+.-]+)\s*[:·\-—,]?\s*/i);
    if (zm) { zone = zm[1]; l = l.slice(zm[0].length).trim(); if (!l) { niv = ''; continue; } }
    const nm = l.match(NIV);
    let n = niv;
    if (nm) { n = nm[1].replace(/\s+/g, '').replace(/^r\.?d\.?c$/i, 'RDC').replace(/^r\+/i, 'R+').replace(/^mezz\w*$/i, 'Mezz').replace(/^(ssl|fondations?|terrasse|toiture)$/i, m => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase()); l = (l.slice(0, nm.index) + ' ' + l.slice(nm.index + nm[0].length)).trim(); }
    if (!l) { niv = n; continue; }
    let classe = '';
    if (isBeton(K)) { const cm = l.match(/\(?\b(B\s?\d{2}(?:\s*\/\s*G\s?\d)?|C\s?\d{2}\/\d{2})\b\)?/i); if (cm) { classe = cm[1].replace(/\s+/g, '').toUpperCase(); l = (l.slice(0, cm.index) + l.slice(cm.index + cm[0].length)).trim(); } }
    l = l.replace(/^[\s—–\-:·,]+|[\s—–\-:·,]+$/g, '').replace(/\s{2,}/g, ' ');
    if (!l || l.length < 2) continue;
    out.push({ zone, niv: n, element: l.charAt(0).toUpperCase() + l.slice(1), classe, status });
  }
  return out;
}

// Menu de partage d'un tableau (un seul endroit, utilisé partout)
async function shareDayMenu(p, day) {
  const K = kindOf(day);
        const v = await menu('Partager', [
          { label: 'Texte WhatsApp (tout le tableau)', icon: 'share', value: 'txt' },
          { label: 'Une zone…', icon: 'share', value: 'zone' },
          { label: 'Choisir des ouvrages…', icon: 'check', value: 'pick' },
          { label: 'PDF du tableau', icon: 'report', value: 'pdf' },
          ...((day.pvIds || []).length ? [{ label: `Envoyer les PV du jour (${day.pvIds.length})`, icon: 'camera', value: 'pv' }] : []),
          ...(day.rows.some(r => (r.photoIds || []).length + (r.anomIds || []).length + (r.retourIds || []).length) ? [{ label: `Toutes les photos du jour (${day.rows.reduce((a, r) => a + (r.photoIds || []).length + (r.anomIds || []).length + (r.retourIds || []).length, 0)})`, icon: 'image', value: 'allph' }] : []),
          { label: 'Dossier qualité (journalier / périodique, ZIP, PDF, Excel)…', icon: 'folder', value: 'dq' },
          { label: 'Fichier Excel (CSV)', icon: 'grid', value: 'csv' },
          { label: 'Envoyer vers Google Sheets (Drive)', icon: 'drive', value: 'sheets' },
        ]);
        if (v === 'txt') {
          const other = (await DB.byProject('receptions', day.projectId)).find(d => d.id !== day.id && d.date === day.date && kindOf(d) !== K && d.rows.some(r => r.element));
          let what = 'one';
          if (other) {
            const fer = isBeton(K) ? other : day, bet = isBeton(K) ? day : other;
            what = await menu(`Partager le ${fmtDate(day.date)}`, [
              { label: 'Réception ferraillage seule', icon: 'layers', value: 'fer' },
              { label: 'Programme de bétonnage seul', icon: 'calendar', value: 'bet' },
              { label: 'Réception + Bétonnage (un seul message)', icon: 'share', value: 'both' }]);
            if (!what) return;
            if (what === 'fer') return shareWhatsApp(receptionText(p, fer));
            if (what === 'bet') return shareWhatsApp(receptionText(p, bet));
            return shareWhatsApp(receptionText(p, fer).trim() + '\n\n━━━━━━━━━━\n\n' + receptionText(p, bet).trim());
          }
          shareWhatsApp(receptionText(p, day));
        }
        if (v === 'allph') { const ld = loading('Préparation des photos…'); try { await sharePhotos(day.rows.flatMap(r => [...(r.photoIds || []), ...(r.anomIds || []), ...(r.retourIds || [])]), `${recTitle(K)} du ${fmtDate(day.date)}`, `photos_${day.date}`); } finally { ld.close(); } }
        if (v === 'zone') {
          const zones = [...new Set(day.rows.filter(r => r.element).map(r => r.zone || ''))].sort((x, y) => (+x || 9999) - (+y || 9999));
          const z = await menu('Quelle zone ?', zones.map(zz => ({ label: zz ? `Zone ${zz}` : 'Sans zone', value: zz || '__none' })));
          if (z !== null && z !== undefined) shareWhatsApp(recMessage(p, day, day.rows.filter(r => (r.zone || '__none') === z)));
        }
        if (v === 'pick') {
          const rows = day.rows.filter(r => r.element).slice().sort(cmpZone);
          const sel = new Set();
          const sh = sheet(`<div>${rows.map((r, j) => `<label class="selrow"><input type="checkbox" data-j="${j}"><span>${(REC_STATUS[r.status] || REC_STATUS.pending).mark} ${esc([r.zone && 'Zone ' + r.zone, r.niv].filter(Boolean).join(' · '))} — ${esc(r.element)}</span></label>`).join('')}</div>
            <div class="btnrow"><button class="btn ghost" data-a="c">Annuler</button><button class="btn" data-a="s">${icon('share')} Envoyer</button></div>`, { title: 'Choisir les ouvrages' });
          $$('[data-j]', sh.el).forEach(cb => cb.onchange = () => cb.checked ? sel.add(+cb.dataset.j) : sel.delete(+cb.dataset.j));
          ($('[data-a=c]', sh.el)||{}).onclick = () => sh.close();
          ($('[data-a=s]', sh.el)||{}).onclick = () => { if (!sel.size) return toast('Cochez au moins un ouvrage'); sh.close(); shareWhatsApp(recMessage(p, day, [...sel].map(j => rows[j]))); };
        }
        if (v === 'pdf') receptionPdf(p, day);
        if (v === 'pv') { const f = day.pvPdfId && await DB.get('files', day.pvPdfId); if (f) shareBlob(f.blob, `PV_${safeName(recTitle(K))}_${day.date}.pdf`); else sharePhotos(day.pvIds, `PV — ${recTitle(K)} du ${fmtDate(day.date)}`); }
        if (v === 'dq') { if (window.QD) QD.openExportCenter(p, day, K); else toast('Module dossier indisponible'); }
        if (v === 'csv') receptionCsv(p, day);
        if (v === 'sheets') { await sendToSheets(p, day); await DB.put('receptions', day); }
      }

// ---------- Copier des ouvrages de la réception vers le programme de bétonnage ----------
function pickRows(rows, title) {
  return new Promise((resolve) => {
    const sel = new Set();
    const s = sheet(`<div class="form pk-rows"></div>`, { title });
    s.onClose = () => resolve(null);
    const box = $('.pk-rows', s.el);
    const draw = () => {
      box.innerHTML = `<div class="fr-tools"><button type="button" class="btn ghost small" data-pa="all">Tout</button><button type="button" class="btn ghost small" data-pa="none">Aucun</button></div>
        <div class="pk-list">${rows.map((r, i) => `<button type="button" class="pk-r ${sel.has(i) ? 'on' : ''}" data-i="${i}"><i>${sel.has(i) ? '☑' : '☐'}</i><span class="z">${esc(r.zone || '–')}</span><span class="n">${esc(r.niv || '')}</span><span class="grow">${esc(r.element)}</span></button>`).join('')}</div>
        <button class="btn" data-pa="ok" ${sel.size ? '' : 'disabled'}>${icon('check')} Copier ${sel.size} ouvrage(s)</button>`;
      $$('[data-i]', box).forEach(b => b.onclick = () => { const i = +b.dataset.i; sel.has(i) ? sel.delete(i) : sel.add(i); draw(); });
      ($('[data-pa=all]', box)||{}).onclick = () => { rows.forEach((_, i) => sel.add(i)); draw(); };
      ($('[data-pa=none]', box)||{}).onclick = () => { sel.clear(); draw(); };
      ($('[data-pa=ok]', box)||{}).onclick = () => { const out = rows.filter((_, i) => sel.has(i)); s.onClose = null; s.close(); resolve(out); };
    };
    draw();
  });
}
async function copyToBeton(projectId, rows) {
  if (!rows || !rows.length) return;
  const t = todayISO(), tm = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  let date = await menu(`Copier ${rows.length > 1 ? rows.length + ' ouvrages' : '« ' + rows[0].element + ' »'} vers le bétonnage du…`, [
    { label: `Aujourd'hui · ${fmtDate(t)}`, icon: 'calendar', value: t }, { label: `Demain · ${fmtDate(tm)}`, icon: 'calendar', value: tm }, { label: 'Autre date…', icon: 'calendar', value: 'other' }]);
  if (!date) return;
  if (date === 'other') { const r = await formSheet('Date du bétonnage', [{ name: 'd', label: 'Date', type: 'date', value: t }], { okLabel: 'Copier' }); if (!r || !r.d) return; date = r.d; }
  const all = await DB.byProject('receptions', projectId);
  let d = all.find(x => isBeton(kindOf(x)) && x.date === date);
  if (!d) d = await DB.put('receptions', { projectId, date, type: 'Bétonnage', rows: [] });
  const key = (r) => normQ(`${r.zone}|${r.niv}|${r.element}`);
  const have = new Set(d.rows.map(key)); let n = 0, dup = 0;
  for (const r of rows) {
    if (have.has(key(r))) { dup++; continue; }
    d.rows.push({ id: DB.uid(), zone: r.zone || '', niv: r.niv || '', element: r.element, classe: r.classe || '', avec: '', pvRecu: false, status: 'progress', obs: '', photoIds: [], retourIds: [], fromRec: r.id });
    have.add(key(r)); n++;
  }
  await DB.put('receptions', d);
  toast(n ? `✓ ${n} ouvrage(s) ajouté(s) au bétonnage du ${fmtDate(date)}${dup ? ` · ${dup} déjà présent(s)` : ''}` : `Déjà dans le bétonnage du ${fmtDate(date)}`);
}

// ---------- Suivi décoffrage (planchers, dalles, poutres, escaliers…) ----------
// À partir du jour du bétonnage : J+7 / J+15 / J+28 (modifiables). Vert = délai atteint, orange = aujourd'hui, rouge = pas encore.
const DECOF_DEF = [7, 15, 28];
const decofDays = (p) => (p && Array.isArray(p.decofDays) && p.decofDays.length ? p.decofDays : DECOF_DEF);
const decofOn = (r) => r.decof === true || (r.decof !== false && /plancher|dalle|poutre|escalier|console|linteau|pr[ée]dalle|\bpl[_ ]?\d|\bpl\b/i.test(r.element || ''));
const decofAge = (iso) => Math.round((Date.parse(todayISO()) - Date.parse(iso)) / 864e5);
function decofCell(p, day, r) {
  if (!decofOn(r) || r.status !== 'ok') return '';
  if (r.decofAt) return `<span class="dcf-done">✓ Décoffré ${recDateLabel(r.decofAt).slice(0, 5)}</span>`;
  const a = decofAge(day.date);
  return `<span class="dcf-j">J+${a}</span><span class="dcf">${decofDays(p).map(d => `<i class="${a > d ? 'ok' : a === d ? 'today' : 'no'}" title="J+${d}">${d}</i>`).join('')}</span>`;
}
function decofList(p, days) {
  const out = [];
  for (const d of days) if (isBeton(kindOf(d))) for (const r of d.rows) if (r.element && r.status === 'ok' && decofOn(r) && !r.decofAt) out.push({ d, r, a: decofAge(d.date) });
  return out.sort((x, y) => y.a - x.a);
}
function decofBanner(p, days) {
  const L = decofList(p, days); if (!L.length) return '';
  const D = decofDays(p), ready = L.filter(x => x.a >= D[0]).length, today = L.filter(x => D.includes(x.a)).length;
  return `<button class="dcf-ban" data-a="decof"><span class="ic">🧱</span><span class="grow"><b>Suivi décoffrage</b><small>${L.length} élément(s) · <span class="g">${ready} ≥ J+${D[0]}</span>${today ? ` · <span class="o">${today} aujourd\u2019hui</span>` : ''}</small></span>${icon('chevright')}</button>`;
}
function openDecof(p) {
  return new Promise(async (resolve) => {
    const el = document.createElement('div'); el.className = 'fullpage'; document.body.appendChild(el);
    const unBack = pushBack(() => { el.remove(); resolve(); });
    const draw = async () => {
      const days = await DB.byProject('receptions', p.id), L = decofList(p, days), D = decofDays(p);
      el.innerHTML = `<div class="topbar dark"><button class="iconbtn" data-a="x">${icon('back')}</button><h1 style="flex:1;font-size:17px">Suivi décoffrage</h1><button class="iconbtn" data-a="cfg" title="Délais">${icon('settings')}</button></div>
        <div class="content"><div class="dcf-leg"><i class="ok"></i> délai atteint <i class="today"></i> aujourd\u2019hui <i class="no"></i> pas encore · délais : ${D.map(d => 'J+' + d).join(' / ')}</div>
        ${L.length ? `<div class="list">${L.map(({ d, r, a }, i) => `<div class="row dcf-it" data-i="${i}"><div class="grow"><div class="title wrap">${esc(r.element)}</div>
          <div class="sub">Bétonné le ${fmtDate(d.date)}${r.zone ? ' · Zone ' + esc(r.zone) : ''}${r.niv ? ' · ' + esc(r.niv) : ''}${r.classe ? ' · ' + esc(r.classe) : ''}</div>
          <div class="dcf-row">${decofCell(p, d, r)}</div></div><button class="btn small" data-ok="${i}">Décoffré</button></div>`).join('')}</div>`
        : '<div class="empty">Aucun élément à suivre.<br>Le suivi démarre quand un plancher / une poutre / une dalle est « bétonné » dans le programme de bétonnage.</div>'}</div>`;
      ($('[data-a=x]', el)||{}).onclick = () => { unBack(); el.remove(); resolve(); };
      ($('[data-a=cfg]', el)||{}).onclick = async () => { const r = await formSheet('Délais de décoffrage (jours)', [{ name: 'v', label: 'Séparés par des virgules', value: D.join(', '), placeholder: '7, 15, 28' }], { okLabel: 'Enregistrer' }); if (r) { const v = String(r.v || '').split(/[,; ]+/).map(x => parseInt(x, 10)).filter(x => x > 0).sort((a, b) => a - b); p.decofDays = v.length ? v : DECOF_DEF; await DB.put('projects', p); draw(); } };
      $$('[data-ok]', el).forEach(b => b.onclick = async (e) => { e.stopPropagation(); const { d, r } = L[+b.dataset.ok]; r.decofAt = todayISO(); await DB.put('receptions', d); toast('Décoffré ✓'); draw(); });
      $$('.dcf-it', el).forEach(rw => rw.onclick = async (e) => { if (e.target.closest('[data-ok]')) return; const { d, r } = L[+rw.dataset.i]; await openReceptionDay(d, { focus: r.id }); draw(); });
    };
    draw();
  });
}

// ---------- Ouvrage placé sur un plan ----------
// v1.0.71 : pin de l'ouvrage (réception / bétonnage / anomalies) — placé sur le plan du même niveau ; rouge = anomalie ouverte, vert = traitée
async function recPinSync(r) {
  if (!r || !r.pinId) return; const L = await DB.get('links', r.pinId); if (!L) return;
  const lifted = !!r.liftedAt, nm = recPinName(r);
  if (L.recStatus !== r.status || !!L.recLifted !== lifted || L.name !== nm) { Object.assign(L, { recStatus: r.status, recLifted: lifted, name: nm }); await DB.put('links', L); }
}
async function recPinFlow(day, r, K, { save, refresh, plan: forcedPlan } = {}) {
  const L = r.pinId ? await DB.get('links', r.pinId) : null;
  if (r.pinId && !L) r.pinId = null;
  if (L) {
    const v = await menu(r.element, [{ label: 'Voir sur le plan', icon: 'plans', value: 'open' }, { label: 'Changer l\u2019emplacement', icon: 'pin', value: 'move' }, { label: 'Changer de plan', icon: 'plans', value: 'plan' }, { label: 'Retirer du plan', icon: 'trash', danger: true, value: 'del' }]);
    if (!v) return;
    if (v === 'open') { const pl = await DB.get('plans', L.planId); if (!pl) return toast('Plan supprimé'); const [x, y] = L.shape === 'zone' ? [L.x + L.w / 2, L.y + L.h / 2] : [L.x, L.y]; return openPlanViewer(pl, { ...planCtx(() => refresh && refresh()), focus: { x, y } }); }
    if (v === 'del') { await DB.del('links', L.id); r.pinId = null; if (save) await save(); return refresh && refresh(); }
    if (v === 'plan') {   // changer de plan : on choisit d'abord (annulable), puis on replace le pin sur le nouveau plan
      const np = await pickPlanFor(day.projectId, r.niv, true); if (!np) return;
      await DB.del('links', L.id); r.pinId = null; if (save) await save();
      return recPinFlow(day, r, K, { save, refresh, plan: np });
    }
  }
  const pl = forcedPlan || await pickPlanFor(day.projectId, r.niv); if (!pl) return;
  toast('📍 Touchez le plan à l\u2019endroit de « ' + (r.element || 'l\u2019ouvrage') + ' »');
  return openPlanViewer(pl, { ...planCtx(() => refresh && refresh()), place: { label: r.element, onPlace: async (x, y, plan) => {
    if (L) await DB.del('links', L.id);
    const nl = await DB.put('links', { projectId: day.projectId, planId: plan.id, kind: 'recpin', shape: 'point', x, y, name: recPinName(r), recDay: day.id, recRow: r.id, recStatus: r.status, recLifted: !!r.liftedAt, recKind: K, niv: r.niv || '', items: [], ...(r.pinExtra || {}) });
    r.pinId = nl.id; if (save) await save(); toast('📍 Placé sur le plan ✓');
  } } });
}
const recPinName = (r) => `${r.zone ? 'Z' + r.zone + ' · ' : ''}${r.element || ''}`.slice(0, 60);
async function pickPlanFor(projectId, niv, always = false) {
  const [plans, folders] = await Promise.all([DB.byProject('plans', projectId), DB.byProject('folders', projectId)]);
  const F = Object.fromEntries(folders.map(f => [f.id, folderPath(f, folders)]));
  const cur = plans.filter(p => typeof isCurrentPlan !== 'function' || isCurrentPlan(p));
  const n = normQ(niv || '');
  const score = (p) => (n && normQ(`${F[p.folderId] || ''} ${p.name}`).includes(n) ? 0 : 1);
  cur.sort((a, b) => score(a) - score(b) || (F[a.folderId] || '').localeCompare(F[b.folderId] || '', 'fr', { numeric: true }) || a.name.localeCompare(b.name, 'fr', { numeric: true }));
  if (!cur.length) { toast('Aucun plan dans ce projet'); return null; }
  if (!always) { const best = n ? cur.filter(p => !score(p)) : []; if (best.length === 1) return best[0]; }   // v1.0.71 : un seul plan pour ce niveau → direct
  const id = await menu(`Sur quel plan${niv ? ' (' + niv + ')' : ''} ?`, cur.slice(0, 40).map(p => ({ label: `${score(p) ? '' : '⭐ '}${F[p.folderId] ? F[p.folderId] + ' › ' : ''}${p.name}`, icon: 'plans', value: p.id })));
  return cur.find(p => p.id === id) || null;
}

// indice + date dans la même case : « P1 · 12/10/26 »
function indCell(ind, d) { if (!ind && !d) return ''; const ds = d ? d.split('-').reverse().map((x, i) => i === 2 ? x.slice(2) : x).join('/') : ''; return `${esc(ind || '—')}${ds ? ` <small class="ix-d">· ${ds}</small>` : ''}`; }

// 1.0.401 — Matrice générale (barre du haut) : UN seul tableau rangé, regroupé par type d'ouvrage, niveau ou zone.
// Par groupe : nombre d'ouvrages, avancement PV / Topo / Labo / Listing (reçu ou « Terminé ») et part d'ouvrages complets.
// Ligne « Ensemble » en tête ; toucher un groupe = filtrer. Plus de cartes Validé / Réserve / Attente / Reporté.
function mountRecMatrix(body, hits, kind, F) {
  const beton = isBeton(kind), Q = QDo();
  const typeOf = r => (typeof QM !== 'undefined' && QM.typeOfRow) ? QM.typeOfRow(r) : 'Autres';
  const COLS = beton ? [['Bétonné', r => r.status === 'ok']] : [['PV', r => rchkOn(r, 'pv') || Q.docIds(r, 'pv').length > 0], ['Topo', r => rchkOn(r, 'topo') || Q.docIds(r, 'topo').length + Q.docIds(r, 'impl').length > 0], ['Labo', r => rchkOn(r, 'labo') || Q.docIds(r, 'labo').length > 0], ['Listing', r => rchkOn(r, 'listing') || Q.docIds(r, 'listing').length > 0]];
  const sortNiv = (a, b) => { const ia = NIVEAUX.findIndex(n => n.toLowerCase() === String(a).toLowerCase()), ib = NIVEAUX.findIndex(n => n.toLowerCase() === String(b).toLowerCase()); return ((ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib)) || String(a).localeCompare(String(b), 'fr', { numeric: true }); };
  const DIMS = { type: ['Type', h => typeOf(h.r), (a, b) => (a === 'Autres') - (b === 'Autres') || a.localeCompare(b, 'fr')], niv: ['Niveau', h => String(h.r.niv || '').trim() || '—', sortNiv], zone: ['Zone', h => String(h.r.zone || '').trim() || '—', (a, b) => String(a).localeCompare(String(b), 'fr', { numeric: true })] };
  // 1.0.402 (demande du propriétaire) : un seul filtre, en haut — le regroupement du tableau suit ce filtre :
  // aucun type choisi → par type ; type choisi → par niveau ; type + niveau → par zone.
  const dim = F.type ? (F.niv ? 'zone' : 'niv') : 'type';
  const box = document.createElement('section'); box.className = 'rmx'; box.setAttribute('aria-label', 'Matrice du suivi technique');
  const cell = (L, t) => { const n = L.filter(h => t(h.r)).length, p = L.length ? Math.round(n * 100 / L.length) : 0;
    return `<td class="rmx-c${p === 100 ? ' full' : n ? '' : ' none'}"><b>${n}<small>/${L.length}</small></b><i style="--p:${p}%"></i></td>`; };
  const compl = L => { const n = L.filter(h => beton ? h.r.status === 'ok' : rowComplete(h.r)).length; return L.length ? Math.round(n * 100 / L.length) : 0; };
  const draw = () => {
    const [, keyOf, cmp] = DIMS[dim], m = new Map();
    for (const h of hits) { const k = keyOf(h); if (!m.has(k)) m.set(k, []); m.get(k).push(h); }
    const groups = [...m.entries()].sort((a, b) => cmp(a[0], b[0])), lab = k => dim === 'zone' && k !== '—' ? 'Zone ' + k : k === '—' ? (dim === 'zone' ? 'Sans zone' : 'Sans niveau') : k;
    const row = (k, L, tot) => `<tr class="${tot ? 'rmx-tot' : F[dim] === k ? 'on' : ''}" ${tot ? '' : `data-k="${esc(k)}" tabindex="0" role="button"`}><th scope="row"><b>${tot ? 'Ensemble' : esc(lab(k))}</b><small>${L.length} ouvrage${L.length > 1 ? 's' : ''}</small></th>${COLS.map(([, t]) => cell(L, t)).join('')}<td class="rmx-p"><span style="--p:${compl(L)}%">${compl(L)}%</span></td></tr>`;
    box.innerHTML = `<header class="rmx-h"><b class="rmx-ttl">${dim === 'type' ? 'Par type d’ouvrage' : dim === 'niv' ? 'Par niveau · ' + esc(F.type) : 'Par zone · ' + esc(F.type + ' · ' + F.niv)}</b>
      ${F.qm ? `<button type="button" class="rmx-more" data-a="rmx-qm">${globalThis.DockIcons3D?.badge('grid') || icon('grid')} Détail des pièces</button>` : ''}</header>
      <div class="rmx-w"><table class="rmx-t"><colgroup><col class="c0"></colgroup><thead><tr><th scope="col">${DIMS[dim][0]}</th>${COLS.map(([l]) => `<th scope="col">${l}</th>`).join('')}<th scope="col">${beton ? '%' : 'Complet'}</th></tr></thead>
      <tbody>${groups.map(([k, L]) => row(k, L, false)).join('')}</tbody></table></div>`;
    box.querySelectorAll('tr[data-k]').forEach(tr => { const go = () => { const k = tr.dataset.k; F.pick(dim, F[dim] === k || k === '—' ? '' : k); }; tr.onclick = go; tr.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }; });
    const qb = box.querySelector('[data-a=rmx-qm]'); if (qb) qb.onclick = F.qm;
  };
  draw();
  body.before(box);
  if (!beton) mountRecDash(box, hits, kind, F);
}
// 1.0.402 — tableau de bord de la Matrice générale (maquette du propriétaire) : anneaux PV / Topo / Labo / Listing,
// alertes (réserves, PV manquants, labo à recevoir) et bande des jours ; tout est relié aux filtres (type, niveau, zone, jour).
// 1.0.405 — chiffres communs au tableau de bord ET aux exports (mêmes nombres partout).
// RÈGLE UNIQUE (1.0.406) : les 6 cercles (PV reçus / livrés / manquants, Topo, Labo, Listing) comptent UNIQUEMENT les ouvrages réceptionnés (validés + réserve).
// Les ouvrages en attente ou reportés ne sont comptés ni dans le total ni dans les manquants. Reçus = pièce reçue ; livrés = PV transmis ; manquants = réceptionnés − reçus.
function recStats(hits) {
  const Q = QDo(), N = hits.length, qm = typeof QM !== 'undefined' && QM.delivery;
  const has = (r, k) => rchkOn(r, k) || (k === 'topo' ? Q.docIds(r, 'topo').length + Q.docIds(r, 'impl').length : Q.docIds(r, k).length) > 0;
  const due = hits.filter(h => h.r.status === 'ok' || (h.r.status === 'reserve' && !h.r.report));   // réceptionnés : validés + réserve (hors reportés)
  const pvRecu = due.filter(h => rchkOn(h.r, 'pv') || Q.docIds(h.r, 'pv').length > 0);
  const pvLivr = due.filter(h => qm ? QM.delivery(h.r, 'pv', Q.docIds(h.r, 'pv').length ? Q.docIds(h.r, 'pv') : ['pv-recu']).delivered : !!h.r.pvLivre);
  const pvMiss = due.filter(h => !(rchkOn(h.r, 'pv') || Q.docIds(h.r, 'pv').length > 0));
  const D = due.length, cat = k => { const n = due.filter(h => has(h.r, k)).length; return { n, N: D, miss: D - n, pc: D ? Math.round(n * 100 / D) : 0 }; };
  const pc = (n, d) => d ? Math.round(n * 100 / d) : 0;
  return { N, recep: D, complet: hits.filter(h => rowComplete(h.r)).length, reserves: hits.filter(h => h.r.status === 'reserve').length,
    pv: { due: due.length, recu: pvRecu.length, livre: pvLivr.length, manque: pvMiss.length, pcRecu: pc(pvRecu.length, due.length), pcLivre: pc(pvLivr.length, due.length), pcManque: pc(pvMiss.length, due.length), missHits: pvMiss },
    topo: cat('topo'), labo: cat('labo'), listing: cat('listing') };
}
function mountRecDash(anchor, hits, kind, F) {
  const S = recStats(hits), N = S.N, D = S.recep;
  // PV : trois cercles lisibles (reçus / livrés / manquants) puis les autres pièces
  const RING = [['pvr', 'PV reçus', '#16B981', S.pv.recu, D, 'réceptionnés'], ['pvl', 'PV livrés', '#2C9BE6', S.pv.livre, D, 'réceptionnés'], ['pvm', 'PV manquants', '#EF4444', S.pv.manque, D, 'réceptionnés'],
    ['topo', 'Topo', '#0EA5C6', S.topo.n, D, 'réceptionnés'], ['labo', 'Labo', '#8B5CF6', S.labo.n, D, 'réceptionnés'], ['listing', 'Listing', '#F59E0B', S.listing.n, D, 'réceptionnés']];
  const ring = ([k, lab, c, n, tot, unit]) => { const pc = tot ? Math.round(n * 100 / tot) : 0, C = 2 * Math.PI * 30;
    return `<${k === 'pvm' && n ? 'button type="button" data-ring="pvm"' : 'div'} class="rd-ring" style="--c:${c}"><svg viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="30" class="rd-tr"/><circle cx="38" cy="38" r="30" class="rd-v" style="stroke-dasharray:${C.toFixed(1)};--off:${(C * (1 - pc / 100)).toFixed(1)};--C:${C.toFixed(1)}"/></svg><b data-cnt="${pc}">${pc}%</b><span>${lab}</span><small class="rd-ok">${n} / ${tot} ${unit}</small></${k === 'pvm' && n ? 'button' : 'div'}>`; };
  const lab = S.labo.miss;
  const AL = [['res', 'Réserves', S.reserves, '#F59E0B'], ['lab', 'Labo à recevoir', lab, '#8B5CF6']], tot = S.reserves + lab;
  let acc = 0; const C2 = 2 * Math.PI * 34, arcs = AL.map(([, , n, c]) => { const len = tot ? C2 * n / tot : 0, o = `<circle cx="44" cy="44" r="34" class="rd-arc" style="stroke:${c};stroke-dasharray:${Math.max(0, len - (len > 3 ? 2 : 0)).toFixed(1)} ${C2.toFixed(1)};stroke-dashoffset:${(-acc).toFixed(1)}"/>`; acc += len; return o; }).join('');
  const el = document.createElement('section'); el.className = 'rdb'; el.setAttribute('aria-label', 'Tableau de bord du suivi technique');
  el.innerHTML = `<div class="rd-tot2"><b>${N}</b><span>ouvrage${N > 1 ? 's' : ''} au total</span><i class="rd-rec"><b>${D}</b> réceptionné${D > 1 ? 's' : ''}</i><em>${S.complet} complet${S.complet > 1 ? 's' : ''}</em></div>
    <div class="rd-rings">${RING.map(ring).join('')}</div>
    <div class="rd-al"><div class="rd-al-h"><span class="rd-bell" aria-hidden="true">${globalThis.DockIcons3D?.badge('bell') || '<svg viewBox="0 0 24 24"><path d="M12 3a6 6 0 0 0-6 6v3.6L4.4 15.2c-.4.6 0 1.3.7 1.3h13.8c.7 0 1.1-.7.7-1.3L18 12.6V9a6 6 0 0 0-6-6z" fill="#FFC21A" stroke="#B87400" stroke-width=".8"/><path d="M9.8 18.2a2.2 2.2 0 0 0 4.4 0z" fill="#B87400"/></svg>'}</span><div><b>Alertes</b><small>Points à traiter</small></div></div>
      <div class="rd-al-b"><svg class="rd-donut" viewBox="0 0 88 88" aria-hidden="true"><circle cx="44" cy="44" r="34" class="rd-tr"/>${arcs}</svg><div class="rd-tot"><b data-cnt="${tot}">${tot}</b><small>Alertes</small></div>
        <ul>${AL.map(([k, l, n, c]) => `<li><button type="button" data-al="${k}" ${n ? '' : 'disabled'}><i style="background:${c}"></i><span>${l}</span><b style="color:${c}">${n}</b></button></li>`).join('')}</ul></div></div>`;
  anchor.before(el);
  el.querySelectorAll('[data-ring=pvm]').forEach(b => b.onclick = () => F.setPv());
  el.querySelectorAll('[data-al]').forEach(b => b.onclick = () => { const k = b.dataset.al; if (k === 'res') F.setSt('reserve'); else if (F.qm) F.qm(); });
  // compteurs animés (0 → valeur), coupés en mouvement réduit / Éco
  const calm = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('qg-eco-on'); } catch (e) { return false; } })();
  if (!calm) el.querySelectorAll('[data-cnt]').forEach(b => { const to = +b.dataset.cnt, pc = /%$/.test(b.textContent), t0 = performance.now(), step = t => { const k = Math.min(1, (t - t0) / 700), v = Math.round(to * (1 - Math.pow(1 - k, 3))); b.textContent = v + (pc ? '%' : ''); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); });
}
