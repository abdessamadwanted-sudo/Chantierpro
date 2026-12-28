import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import 'firebase/compat/firestore';
import { verifyQuality360Viewer } from './quality-360-viewer.mjs';
import fflate from '../www/vendor/fflate.min.js';

const emulator = 'http://127.0.0.1:9099';
const app = 'http://127.0.0.1:8765/?emu=1';
const screenshots = 'ci-out/quality-v3';
const password = 'recette-fictive-354';
const accounts = [
  { name: 'Technicien 01', email: 'qv3-t01@example.test', role: 'techqualite', node: 'node-t01', zone: 'zone-01', item: 'Dalle Z01' },
  { name: 'Technicien 02', email: 'qv3-t02@example.test', role: 'techqualite', node: 'node-t02', zone: 'zone-02', item: 'Voile Z02' },
  { name: 'Directrice Qualité', email: 'qv3-direction@example.test', role: 'dirqualite', node: 'node-dir' },
  { name: 'Gestionnaire de recette', email: 'qv3-admin@example.test', role: 'dirqualite', node: 'node-gestion', admin: true },
  { name: 'Contrôle documentaire', email: 'qv3-bureau@example.test', role: 'dirqualite', node: 'node-bureau', office: true },
];

const runId = Date.now().toString(36);
for (const actor of accounts) {
  actor.email = actor.email.replace('@', `-${runId}@`);
  const response = await fetch(emulator + '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=site-fictif', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: actor.email, password, returnSecureToken: true }),
  });
  assert.equal(response.status, 200, 'Création du compte fictif');
  actor.uid = (await response.json()).localId;
}

const companyId = 'qv3-company-' + runId, projectId = 'qv3-project-' + runId;
const project = {
  id: projectId, name: 'Projet fictif · Béton et coffrage', type: 'batiment', zones: 'zone-01\nzone-02\nzone-03',
  plan: { tasks: [{ id: 'fixture-planning', nom: 'Jalon bureau fictif', deb: '2026-11-28', fin: '2026-12-03', av: '25' }] },
  gs: { pre: [{ id: 'prelevement-v6', ouv: 'Poutre PK 01', lab: 'Laboratoire fictif',
    date: '2026-03-01', cl: 'B30', slump: '12,5', r7: '16', r28: '' }] },
  team: accounts.map(actor => ({ id: actor.node, name: actor.name, poste: actor.zone ? 'tsq' : 'dirq',
    service: 'qualite', branche: actor.office ? 'admin' : 'chantier', parent: actor.zone ? 'node-dir' : '__none' })),
};

const env = await initializeTestEnvironment({ projectId: 'siteteam', firestore: { host: '127.0.0.1', port: 8080 } });
const setQualityV3 = enabled => env.withSecurityRulesDisabled(ctx =>
  ctx.firestore().collection('companies').doc(companyId).update({ qualityV3: enabled }));
const seed = async () => env.withSecurityRulesDisabled(async ctx => {
  const db = ctx.firestore(), company = db.collection('companies').doc(companyId);
  const ref = company.collection('projects').doc(projectId);
  const workspaces = [{ cid: companyId, name: 'Entreprise fictive Qualité', kind: 'org' }];
  const batch = db.batch();
  batch.set(company, { name: workspaces[0].name, kind: 'org', orgType: 'entreprise', services: ['qualite'],
    ownerUid: accounts[2].uid, plan: 'enterprise', planStatus: 'actif' });
  batch.set(ref, { name: project.name, teamEnabled: false });
  batch.set(ref.collection('m').doc('projet').collection('r').doc('projects__' + projectId),
    { store: 'projects', id: projectId, projectId, data: JSON.stringify(project),
      updatedAt: Date.now(), srv: new Date() });
  for (const [id, zone] of [['plan-qv-zone-01', 'zone-01'], ['plan-qv-zone-02', 'zone-02']]) {
    const plan = { id, projectId, name: 'Plan fictif ' + zone, zone, updatedAt: 41, fileId: 'q360-zones-image', w: 256, h: 256 };
    batch.set(ref.collection('m').doc('plans').collection('r').doc('plans__' + id),
      { store: 'plans', id, projectId, updatedAt: plan.updatedAt, data: JSON.stringify(plan) });
  }
  const attachment = { id: 'qv-piece-test', projectId, updatedAt: 42, name: 'Pièce justificative fictive.png', mime: 'image/png', zone: 'zone-01' };
  batch.set(ref.collection('m').doc('files').collection('r').doc('files__' + attachment.id),
    { id: attachment.id, store: 'files', projectId, deleted: false, updatedAt: attachment.updatedAt, data: JSON.stringify(attachment) });
  const pdf = { ...attachment, id: 'qv-pv-test', name: 'PV fictif du jour.pdf', mime: 'application/pdf' };
  batch.set(ref.collection('m').doc('files').collection('r').doc('files__' + pdf.id),
    { id: pdf.id, store: 'files', projectId, updatedAt: pdf.updatedAt, data: JSON.stringify(pdf) });
  const task = { id: 'qv-bureau-task', projectId, updatedAt: 43, title: 'Vérifier le registre fictif', status: 'open', due: '2026-12-01' };
  batch.set(ref.collection('m').doc('reserves').collection('r').doc('tasks__' + task.id),
    { id: task.id, store: 'tasks', projectId, updatedAt: task.updatedAt, data: JSON.stringify(task) });
  const assigned = { ...task, id: 'qv-bureau-task-assigned', title: 'Préparer le dossier fictif' };
  batch.set(ref.collection('m').doc('reserves').collection('r').doc('tasks__' + assigned.id),
    { id: assigned.id, store: 'tasks', projectId, updatedAt: assigned.updatedAt, data: JSON.stringify(assigned) });
  for (const actor of accounts) {
    batch.set(db.collection('users').doc(actor.uid), { companyId, workspaces, personalCid: 'fictif-' + actor.uid });
    batch.set(company.collection('members').doc(actor.uid), {
      name: actor.name, role: actor.role, service: 'qualite', allProjects: true, projects: [], admin: !!actor.admin, postes: actor.office ? ['conducteur'] : [],
      perms: { projet: actor.admin ? 3 : 1, equipe: actor.admin ? 3 : 1, files: actor === accounts[1] ? 2 : 1, plans: 1, reserves: actor.admin ? 2 : 1, reception: actor.office ? 0 : actor.zone ? 2 : 3 },
    });
    batch.set(ref.collection('qualityReceptionScopes').doc(actor.uid), actor.zone || actor.admin
      // nodeId lie le dossier de droits au nœud project.team du titulaire, comme le fait manage()
      // en production (Affectation Qualité). Technicien 02 et Contrôle documentaire l'obtiennent
      // plus loin dans ce scénario via une véritable Affectation Qualité (menu « Compte à affecter »
      // encore à choisir) : ne pas le préremplir ici pour eux, sinon ce menu ne s'ouvre plus. Technicien 01
      // n'a pas un tel scénario plus loin ; sans nodeId préétabli, le V6 ne peut pas se reconnaître
      // lui-même dans sa propre liste « Espace Équipe ».
      ? { zones: actor.zone ? [actor.zone] : [], nodeId: actor === accounts[0] ? actor.node : null }
      : { zones: [], supervised: Object.fromEntries(accounts.filter(row => row.zone)
        .map(row => [row.uid, { nodeId: row.node, zones: [row.zone], review: true }])) });
    if (actor.zone) {
      batch.set(ref.collection('qualityReceptionMembers').doc(actor.uid).collection('zones').doc(actor.zone)
        .collection('receptions').doc('2026-11-28-rec'), {
        id: '2026-11-28-rec', projectId, type: 'Ferraillage', date: '2026-11-28',
        rows: [{ id: 'row-' + actor.node, zone: actor.zone, element: actor.item, niv: 'RDC', status: 'pending' }],
      });
    }
    if (actor === accounts[1]) {
      batch.set(ref.collection('qualityReceptionMembers').doc(actor.uid).collection('zones').doc(actor.zone)
        .collection('receptions').doc('2026-11-28-bet'), {
        id: '2026-11-28-bet', projectId, type: 'Bétonnage', date: '2026-11-28',
        rows: [{ id: 'row-beton', zone: actor.zone, element: 'Dalle béton fictive', niv: 'RDC', classe: 'B30', status: 'progress' }],
      });
    }
  }
  await batch.commit();
});

await mkdir(screenshots, { recursive: true });
const browser = await chromium.launch();
async function openWorkspace(actor, width = 390, hasTouch = false, isolatedRoute = false) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch });
  const page = await context.newPage();
  // Isoler uniquement les sondes du contrat routeur; le pack réel est testé séparément.
  if (isolatedRoute) await page.route('**/js/quality360-ui.js*', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* sonde routeur isolée */' }));
  await page.addInitScript(() => {
    localStorage.setItem('askedName', '1');
    localStorage.setItem('splash.sched', '{"mode":"off"}');
    // 1.0.409 : le design « sobre » est devenu le défaut (exigence du propriétaire) ; ce parcours garde le contrat visuel du rendu
    // « riche » (Réglages → Apparence → Design → Riche), toujours proposé. Le rendu sobre est testé par ci/pearl-quality.test.mjs.
    localStorage.setItem('st.design', 'riche');
    // Les annonces fictives du parcours global restent dans l’émulateur.
    localStorage.setItem('team.annSeen', JSON.stringify(Date.now()));
  });
  await page.goto(app);
  await page.locator('.tm-login').waitFor({ timeout: 30_000 });
  await page.locator('[name=email]').fill(actor.email);
  await page.locator('[name=pw]').fill(password);
  await page.locator('.tm-login [data-a=go]').click();
  await page.locator('.home2').waitFor({ timeout: 45_000 });
  await page.evaluate(async fixture => {
    for (const overlay of document.querySelectorAll('.sheet-bg, .firebase-emulator-warning')) overlay.remove();
    await openProject(fixture, 'monespace');
  }, project);
  await page.locator('#content .pagehead').waitFor();
  return page;
}

async function navigateQuality(page, target) {
  await page.locator('.topbar [data-a=drawer]').click();
  await page.locator('.q-drawer-menu [data-quality-page="' + target + '"]').click();
  await page.locator('.drawer.q-premium-drawer').waitFor({ state: 'detached' });
}

try {
  await seed();
  const baseline = await openWorkspace(accounts[0], 360);
  assert.equal(await baseline.locator('[data-a=quality-receptions]').count(), 0, 'Accès dormant dans le profil standard');
  assert.equal(await baseline.evaluate(() => stVisual('qualite')[0]), '#c084fc');
  await baseline.emulateMedia({ reducedMotion: 'no-preference' });
  await baseline.screenshot({ path: screenshots + '/01-avant-espace-standard.png' });

  await baseline.evaluate(async () => {
    // Le tableau est testé après lecture du rappel quotidien, dont le déclenchement est différé.
    localStorage.setItem('pvRemind_' + App.project.id, todayISO());
    await DB.putRaw('receptions', { id: 'shared-demo', projectId: App.project.id, type: 'Ferraillage', date: '2026-11-28',
      rows: [{ id: 'shared-row', zone: 'Générale', niv: 'RDC', element: 'Ouvrage fictif partagé', status: 'ok' }] });
    App.section = 'reception';
    applyTheme('siteteam-dark');
    await renderSection();
  });
  await baseline.locator('#recBody .mcard .prow').first().waitFor();
  await baseline.screenshot({ path: screenshots + '/01b-avant-suivi-technique.png' });
  assert.equal(await baseline.locator('.rmx,.rdb').count(),0);
  assert.equal(await baseline.locator('.mcard .folder-head .title').first().evaluate(e=>getComputedStyle(e).color),'rgb(248, 251, 255)');
  await baseline.locator('[data-page=matrix]').click();
  await baseline.locator('.rmx .rmx-t tbody tr').first().waitFor();
  await baseline.locator('.rdb').waitFor();
  await baseline.screenshot({path:screenshots+'/matrice-415.png'});
  await baseline.locator('[data-page=months]').click();
  await baseline.locator('#recBody .mcard .prow').first().waitFor();
  await baseline.locator('#recBody .mcard .prow').first().click();
  const standardGrid = baseline.locator('.fullpage table.rec');
  await standardGrid.waitFor();
  // V9 Réception (contrat du propriétaire) : vue complète par défaut — toutes les colonnes de premier niveau, Ouvrage figé ;
  // « Ajouter une ligne / Coller un texte » dans le bouton + inférieur (plus rien au-dessus des lignes) ; vue compacte au choix
  const standardHeaders = (await standardGrid.locator('thead th').allTextContents()).map(t => t.trim());
  assert.deepEqual(standardHeaders.slice(1, 5), ['Date', 'Zone', 'Niveau', 'Partie']);
  for (const h of ['Statut', 'PV réception', 'Fiche Topo', 'Labo 7J', 'Labo 28J', 'Listing', 'Photos', 'Réserves', 'Retours', 'Croquis', 'Observation', 'Responsable', 'Complétude', 'Dossier ouvrage']) assert.ok(standardHeaders.includes(h), h);
  assert.equal(await standardGrid.locator('[data-a=paste], [data-a=add]').count(), 0, 'aucun bouton ajout / coller au-dessus des lignes');
  await baseline.locator('.fullpage [data-a=plus]').click();
  for (const label of ['Ajouter une ligne', 'Coller un texte', 'Importer Excel / CSV']) assert.equal(await baseline.locator('.sheet .opt', { hasText: label }).count(), 1, label);
  await baseline.keyboard.press('Escape'); await baseline.locator('.sheet .opt', { hasText: 'Importer Excel / CSV' }).waitFor({ state: 'detached' });
  // 1.0.402 (exigence du propriétaire) : « Colonnes » = un seul écran de choix ; la vue compacte y reste proposée
  await baseline.locator('.fullpage [data-a=cols]').click(); await baseline.locator('.v9c [data-a=compact]').click();
  assert.deepEqual((await baseline.locator('.fullpage table.rec thead th').allTextContents()).map(t => t.trim()), ['Ouvrage', 'Statut', 'PV', 'Topo', 'Labo'], 'vue compacte disponible');
  await baseline.locator('.fullpage [data-a=cols]').click(); await baseline.locator('.v9c').waitFor(); await baseline.keyboard.press('Escape'); await baseline.locator('.v9c').waitFor({ state: 'detached' });

  const standardQuality = await openWorkspace(accounts[0], 390);
  await standardQuality.evaluate(async () => { App.section = 'ptools'; await renderSection(); });
  const standardPanel = standardQuality.locator('[data-quality360-inline] > .q360');
  await standardPanel.locator('.q-frame:empty').waitFor();
  assert.equal(await standardQuality.evaluate(() => Team.qualityV3()), false);
  await standardQuality.locator('.topbar [data-a=drawer]').click();
  assert.equal(await standardQuality.locator('.q-drawer-menu [data-quality-page=team], .q-drawer-menu [data-quality-page=administrative]').count(), 0);
  await standardQuality.locator('.q-drawer-menu [data-quality-page=technical]').click();
  await standardQuality.screenshot({ path: screenshots + '/q360-v4-enterprise-sans-pilote.png' });
  // Suivi technique ouvre directement les tableaux historiques (plus de page intermédiaire)
  await standardQuality.waitForFunction(() => App.section === 'reception');
  assert.equal(await standardQuality.locator('[data-a=quality-receptions]').count(), 0);
  const historicalBar = standardQuality.locator('.q-crystal-fixed-tools .st-qa');
  await historicalBar.getByRole('button', { name: 'Principale', exact: true }).click();
  await standardPanel.locator('.q-frame:empty').waitFor();
  await standardQuality.context().close();

  await setQualityV3(true);
  await baseline.reload();
  await baseline.waitForFunction(() => typeof Team !== 'undefined' && Team.qualityV3());
  const stored = await baseline.evaluate(() => DB.get('receptions', 'shared-demo'));
  assert.equal(stored?.rows[0]?.element, 'Ouvrage fictif partagé', 'Le profil et la base locale existants restent utilisables après le redémarrage');
  const actualUI = await openWorkspace(accounts[0], 390, true);
  await actualUI.evaluate(() => renderHome());
  await actualUI.locator('.home2').waitFor();
  await actualUI.screenshot({ path: screenshots + '/q360-v4-accueil-site.png' });
  // Première ouverture tactile depuis la liste, avant toute rotation ou reprise.
  await actualUI.setViewportSize({width:800,height:1280});
  await actualUI.locator('.h2-card[data-id]').first().tap();
  const firstBook=actualUI.locator('#content .sl-book').first();
  await firstBook.waitFor({timeout:10000});
  await actualUI.waitForTimeout(950);
  assert.ok(await firstBook.evaluate(b=>{
    const r=b.getBoundingClientRect();
    return r.top>0 && r.bottom<innerHeight && document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b.getRootNode().host;
  }),'Livre accessible dès l’ouverture tactile du projet');
  await actualUI.screenshot({path:screenshots+'/tablette-416-ouverture.png'});
  await firstBook.tap();
  assert.equal(await firstBook.getAttribute('aria-pressed'),'true');
  await actualUI.evaluate(async fixture => { await openProject(fixture, 'ptools'); }, project);
  const enter = () => actualUI.evaluate(async () => { applyTheme('siteteam-dark'); App.section = 'ptools'; await renderSection(); });
  await enter();
  const q360 = actualUI.locator('[data-quality360-inline] > .q360');
  await q360.locator('.q-frame:empty').waitFor();
  // Demande du propriétaire : sur téléphone/tablette, bandeau « Service Qualité », raccourcis doublons et carte d'avancement sont retirés ; le hub Quantum porte le titre.
  await q360.locator('.qg-title strong').filter({ hasText: 'Service Qualité' }).waitFor({ state: 'attached' });
  // Reprise après suspension sur tablette. Vérifier les livres dans la zone visible, pas seulement le bandeau.
  for(const [width,height] of [[800,1280],[1280,800],[768,1024]]){
    await actualUI.setViewportSize({width,height});
    await actualUI.evaluate(()=>{
      window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    });
    const books=q360.locator('.sl-book');
    await books.first().waitFor();
    assert.equal(await q360.count(),1);
    assert.equal(await q360.locator('.sl-bay').count(),8);
    await actualUI.waitForFunction(()=>{
      const el=document.querySelector('.st-quality-books');
      const b=el?.firstElementChild?.shadowRoot?.querySelector('.sl-book');
      if(!b)return false;
      const rect=b.getBoundingClientRect(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
      return el.clientHeight>95 && document.elementFromPoint(x,y)===el.firstElementChild;
    },null,{timeout:5000});
    await actualUI.screenshot({path:screenshots+'/tablette-416-'+width+'.png'});
    await books.first().click();
    assert.equal(await q360.locator('.sl-selected').count(),1);
  }
  await actualUI.setViewportSize({width:390,height:844});
  await enter();
  await q360.locator('.sl-book').first().waitFor();
  const wideHome = (actualUI.viewportSize()?.width || 0) >= 1000;
  assert.equal(await q360.locator('.q-project-hero').isVisible(), wideHome);
  assert.equal(await q360.locator('.q-project-quick').isVisible(), wideHome);
  assert.equal(await q360.locator('nav.q-project-quick[aria-label="Actions Qualité"]').count(), 1);
  assert.equal(await actualUI.locator('.topbar .tb-title b').innerText(), 'SITETEAM');
  const referencePalette = await q360.evaluate(node => {
    const style = getComputedStyle(node);
    return ['--glass-night', '--glass-raised', '--glass-cyan'].map(name => style.getPropertyValue(name).trim());
  });
  assert.deepEqual(referencePalette, ['#080b15', '#1c2038', '#42e4ff']);   // jetons Quantum Glass (docs/SITETEAM_DESIGN_CONTRACT_V1.md)
  // Navigation Quantum Glass : le registre est celui des routes réelles autorisées, jamais un graphe artificiel.
  const hub = q360.locator('.qg');
  await hub.waitFor();
  await hub.locator('.sl-book').first().waitFor();
  assert.equal(await hub.locator('.qg-content').isVisible(),false,'Livres en premier dans Qualité 360');
  assert.equal(await hub.locator('[data-quality-view="tools"]').getAttribute('aria-label'),'Menu du service');
  assert.equal(await hub.locator('.st-quality-views,.sl-quick').count(),0);
  assert.equal(await hub.locator('.sl-search').isVisible(),false);
  await hub.locator('.sl-control[aria-expanded]').click();
  await hub.locator('.sl-search').waitFor();
  await hub.locator('.sl-control[aria-expanded]').click();
  assert.equal(await hub.locator('.qg-find-toggle').isVisible(),false);
  assert.ok(await hub.locator('.sl-cabinet .qg-navrow').evaluate(n=>n.scrollWidth<=n.clientWidth+1),'Les commandes du meuble tiennent dans la largeur du téléphone');
  await actualUI.screenshot({path:screenshots+'/andalous-415.png'});
  assert.equal(await hub.locator('.sl-open-label').first().innerText(),'Choisir');
  await hub.locator('[data-quality-view="tools"]').click();
  await hub.locator('.qg-content').waitFor();
  const hubIds = await hub.locator('.qg-card').evaluateAll(list => list.map(node => node.dataset.n));
  const routeIds = await actualUI.evaluate(() => Quality360Route.menu().map(entry => entry[0]).filter(key => key !== 'home'));
  assert.equal(await hub.locator('.qg-radial').count(),0,'aucun radar dans les outils Qualité');
  assert.ok(hubIds.length > 0 && hubIds.length <= 8 && new Set(hubIds).size === hubIds.length, 'liste des outils sans doublons');
  // 1.0.395 (exigence du propriétaire, kit Perle) : « Espaces » est une catégorie de regroupement — elle ne contient que des routes
  // existantes (anciens Espaces admin. / professionnels) et les personnes de l'organigramme ; le contrôle porte donc sur ses enfants.
  assert.ok(hubIds.every(id => id === 'more' || id === 'espaces' || routeIds.includes(id)), 'chaque nœud du radar correspond à une route existante : ' + hubIds + ' / ' + routeIds);
  if (hubIds.includes('espaces')) {
    await hub.locator('.qg-card[data-n=espaces]').click();
    const inner = await hub.locator('.qg-card').evaluateAll(list => list.map(node => node.dataset.n));
    assert.ok(inner.length && inner.every(id => id.startsWith('qesp:g:') || routeIds.includes(id)), 'Espaces : groupes de l\'organigramme et routes existantes seulement : ' + inner);
    await hub.locator('.qg-home').click();
  }
  assert.equal(await hub.locator('.qg-seg[aria-label="Affichage"] button').count(), 0, '1.0.375 : plus de sélecteur Radial / Liste dans le graphique (réglage dans Paramètres › Apparence)');
  assert.equal(await hub.locator('.qg-theme').count(), 0, 'thème Quantum unique : plus de sélecteur de thème');
  // 1.0.395 (kit Perle) : en-tête clair en dégradé linéaire à contour graphite (au lieu du dégradé radial sombre)
  assert.match(await actualUI.locator('.q-premium-shell > .topbar').evaluate(node => getComputedStyle(node).backgroundImage), /gradient/);
  await actualUI.locator('.topbar .q-service-mark[aria-label="Service Qualité"] svg').waitFor();
  // 1.0.395 (kit Perle, ALERTE.jpg) : la cloche des alertes est dans le cadre du graphique (même action, compteur réel) ; l'indicateur d'en-tête reste dans le DOM
  await actualUI.locator('.topbar').getByRole('button', { name: 'Alertes du projet', exact: true }).waitFor({ state: 'attached' });
  await q360.locator('.qg-pearl .qg-navrow .qg-alert-bell').waitFor();
  await actualUI.locator('.topbar').getByRole('button', { name: 'Mon compte', exact: true }).waitFor();
  assert.equal(await q360.evaluate(el => getComputedStyle(el).backgroundImage), 'none');
  assert.equal(await q360.locator('.q-common, .q-brand, .q-director, .q-poles, .q-modules, .q-categories').count(), 0);
  assert.equal(await actualUI.locator('.st-qa').count(), 1);
  const plansIcon = actualUI.locator('.st-qa button[data-a=plansqa] i svg');
  await plansIcon.waitFor();
  const shortcutPalette = await actualUI.locator('.st-qa button:is([data-a=plansqa], [data-a=reception])').evaluateAll(buttons =>
    buttons.map(button => [button.style.getPropertyValue('--c').toLowerCase(), getComputedStyle(button).backgroundImage]));
  assert.deepEqual(shortcutPalette.map(([color]) => color), ['#197eb0', '#b72b48']);
  assert.ok(shortcutPalette.every(([, background]) => background.startsWith('linear-gradient(')));
  assert.notEqual(shortcutPalette[0][1], shortcutPalette[1][1], 'Préserve une teinte distincte pour chaque raccourci');
  assert.deepEqual(await actualUI.locator('.st-qa button[data-a]').evaluateAll(buttons =>
    buttons.slice(0, 3).map(button => button.dataset.a)), ['qhome', 'plansqa', 'reception']);
  const visual = new URL('../docs/quality360-visual-v3/reference.css', import.meta.url);
  assert.equal(await readFile(new URL('../www/css/quality360.css', import.meta.url), 'utf8'), await readFile(visual, 'utf8'));
  await q360.scrollIntoViewIfNeeded();
  for (const [width, height] of [[360, 800], [390, 844], [768, 1024], [1280, 900]]) {
    await actualUI.setViewportSize({ width, height });
    await q360.locator('.q-project-sidebar').waitFor({ state: width >= 1000 ? 'visible' : 'hidden' });
    assert.ok(await q360.evaluate(root => root.scrollWidth <= root.clientWidth + 1),
      'Quality 360 sans débordement à ' + width + ' px');
    await q360.screenshot({ path: screenshots + '/q360-v4-qualite-' + width + '.png' });
    await actualUI.screenshot({ path: screenshots + '/q360-v4-ecran-' + width + '.png' });
  }
  // Le hub standard (Administratif / Terrain / Commun) ne passe pas par Quality360Route.
  await actualUI.evaluate(() => {
    const wrap = document.createElement('div');
    wrap.id='standard-hub-test';
    wrap.style.cssText='width:355px;position:fixed;inset:0 auto auto 0;z-index:20000;max-height:95vh;overflow:auto;background:white';
    wrap.innerHTML='<details open data-g="sq"><summary><span class="st-node-copy"><b>Service Qualité</b></span></summary><div class="st-volets"></div></details>';
    for(const [name,key] of [['Administratif','docq'],['Terrain','reception'],['Commun','org']]){
      const d=document.createElement('details'); d.className='st-qs';
      d.innerHTML='<summary><b>'+name+'</b></summary><div class="st-tgrid"><button data-tool="'+key+'"><span>'+name+'</span></button></div>';
      wrap.querySelector('.st-volets').append(d);
    }
    ServiceHub.mount(wrap,wrap.querySelector('details'),icon);
    document.body.append(wrap);
  });
  const standardHub = actualUI.locator('#standard-hub-test');
  await standardHub.locator('.sl-book').first().waitFor();
  assert.equal(await standardHub.locator('.sl-bay').count(),8);
  assert.equal(await standardHub.locator('.qg-content').isVisible(),false);
  await standardHub.locator('.sl-book').first().click();
  await standardHub.locator('.sl-book').nth(1).click();
  assert.equal(await standardHub.locator('.sl-selected').count(),1);
  assert.equal(await standardHub.locator('.sl-selected').getAttribute('aria-label'),'Équipe');
  await standardHub.screenshot({path:screenshots+'/qualite-livres.png'});
  const sizes=await standardHub.locator('.sl-label').evaluateAll(labels=>labels.map(el=>{
    const rect=el.getBoundingClientRect();
    return [rect.x-el.parentElement.getBoundingClientRect().x,rect.width];
  }));
  assert.equal(sizes.length,8);
  assert.ok(sizes.every(([offset,w])=>Math.abs(offset)<1 && w>0 && w===sizes[0][1]));
  await standardHub.locator('[data-sl-link=archives]').click();
  await standardHub.locator('.sl-book').first().click();
  assert.equal(await standardHub.locator('.sl-selected').getAttribute('aria-label'),'Récolement');
  await standardHub.screenshot({path:screenshots+'/archives-acier.png'});
  await standardHub.locator('[data-quality-view="tools"]').click();
  await standardHub.locator('.qg-content').waitFor();
  assert.equal(await standardHub.locator('.qg-radial').count(),0);
  assert.equal(await standardHub.locator('.qg-card').count(),3);
  await standardHub.evaluate(el=>el.remove());
  const projectMenu = q360.getByRole('navigation', { name: 'Navigation du projet Qualité' });
  await projectMenu.getByRole('button', { name: 'Documents', exact: true }).click();
  await q360.getByRole('heading', { name: 'Bibliothèque générale', exact: true }).waitFor();
  await projectMenu.getByRole('button', { name: 'Tableau de bord', exact: true }).click();
  await q360.getByRole('heading', { name: 'Tableau de bord', exact: true }).waitFor();
  await actualUI.setViewportSize({ width: 390, height: 844 });
  await navigateQuality(actualUI, 'team');
  await q360.getByRole('button', { name: /^Mon bureau/ }).click();
  await q360.getByRole('button', { name: 'Personnaliser', exact: true }).click();
  await q360.getByRole('button', { name: 'Ajouter Suivi technique', exact: true }).click();
  await q360.getByRole('button', { name: 'Monter Suivi technique', exact: true }).click();
  await q360.getByRole('button', { name: 'Masquer Suivi technique', exact: true }).waitFor();
  await q360.getByRole('button', { name: '‹ Retour', exact: true }).click();
  await q360.locator('[aria-label="Mes raccourcis"]').getByRole('button', { name: 'Suivi technique', exact: true }).waitFor();
  await q360.screenshot({ path: screenshots + '/q360-v4-bureau-terrain.png' });
  await q360.getByRole('button', { name: 'Plans de ma zone', exact: true }).click();
  await q360.getByText('zone-01', { exact: true }).waitFor();
  assert.equal(await q360.getByText('zone-02', { exact: true }).count(), 0);
  await q360.getByText('zone-01', { exact: true }).click();
  await q360.getByRole('button', { name: /^Plan fictif zone-01/ }).waitFor();
  assert.equal(await q360.getByText('Plan fictif zone-02', { exact: true }).count(), 0);
  await q360.screenshot({ path: screenshots + '/q360-v4-plans-de-zone.png' });
  await actualUI.evaluate(async () => {
    const projectId = App.project.id, image = document.createElement('canvas');
    image.width = image.height = 256;
    image.getContext('2d').fillRect(64, 64, 100, 100);
    const blob = await new Promise(resolve => image.toBlob(resolve));
    await DB.putRaw('files', { id: 'q360-zones-image', projectId, name: 'Plan de recette.png', blob });
    await DB.putRaw('plans', { id: 'plan-qv-zone-01', projectId, name: 'Plan fictif zone-01',
      zone: 'zone-01', updatedAt: 41, w: 256, h: 256, fileId: 'q360-zones-image' });
  });
  await q360.getByRole('button', { name: /^Plan fictif zone-01/ }).click();
  await actualUI.locator('.fullpage .viewer').waitFor();
  await actualUI.locator('.fullpage [data-a=back]').last().click();

  await enter();
  await navigateQuality(actualUI, 'team');
  await q360.getByRole('button', { name: /^Mon bureau/ }).click();
  await q360.getByRole('button', { name: 'Personnaliser', exact: true }).click();
  await q360.getByRole('button', { name: 'Masquer Suivi technique', exact: true }).waitFor();
  await q360.getByRole('button', { name: 'Restaurer les raccourcis', exact: true }).click();
  await q360.getByRole('button', { name: 'Ajouter Suivi technique', exact: true }).waitFor();
  await q360.screenshot({ path: screenshots + '/q360-v3-personnalisation.png' });
  await enter();
  await actualUI.evaluate(() => { document.querySelector('#content').scrollTop = 0; window.scrollTo(0, 0); });
  await actualUI.screenshot({ path: screenshots + '/q360-v3-outils-projet-header.png' });
  const shortcuts = actualUI.locator('.st-qa .st-qa-b');
  const shortcutIds = () => shortcuts.evaluateAll(nodes => nodes.map(control => control.dataset.a));
  const originalShortcuts = await shortcutIds();
  assert.ok(originalShortcuts.length > 1);
  await actualUI.setViewportSize({ width: 390, height: 1800 });
  await shortcuts.first().scrollIntoViewIfNeeded();
  await actualUI.waitForFunction(() => {
    const bounds = document.querySelector('.st-qa').getBoundingClientRect();
    const header = document.querySelector('.topbar').getBoundingClientRect();
    return bounds.top >= header.bottom && bounds.bottom <= innerHeight;
  });
  await actualUI.screenshot({ path: screenshots + '/q360-v4-projet-complet-390.png' });
  await actualUI.setViewportSize({ width: 390, height: 844 });
  await shortcuts.first().scrollIntoViewIfNeeded();
  const firstShortcut = await shortcuts.first().boundingBox();
  await actualUI.mouse.move(firstShortcut.x + firstShortcut.width / 2, firstShortcut.y + firstShortcut.height / 2);
  await actualUI.mouse.down();
  const moveRight = actualUI.getByRole('button', { name: 'Déplacer à droite →', exact: true });
  await moveRight.waitFor();
  await actualUI.mouse.up();
  await moveRight.click();
  assert.deepEqual((await shortcutIds()).slice(0, 2), [originalShortcuts[1], originalShortcuts[0]]);
  await shortcuts.first().click({ button: 'right' });
  await actualUI.getByRole('button', { name: 'Retirer ce raccourci', exact: true }).click();
  assert.ok(!(await shortcutIds()).includes(originalShortcuts[1]));
  await shortcuts.first().click({ button: 'right' });
  await actualUI.getByRole('button', { name: 'Ajouter un raccourci', exact: true }).click();
  await actualUI.locator('.sheet select[name=k]').selectOption('org');
  await actualUI.getByRole('button', { name: 'Ajouter', exact: true }).click();
  assert.ok((await shortcutIds()).includes('org'));

  await navigateQuality(actualUI, 'team');
  await q360.getByRole('button', { name: 'Terrain', exact: true }).click();
  await q360.getByRole('button', { name: /^Technicien 01/ }).waitFor();
  assert.equal(await q360.locator('.q-common').count(), 0);
  assert.equal(await actualUI.locator('.st-qa').count(), 1);
  await q360.screenshot({ path: screenshots + '/q360-v3-organigramme-terrain.png' });
  await q360.getByRole('button', { name: '‹ Retour', exact: true }).click();
  await navigateQuality(actualUI, 'technical');
  await actualUI.waitForFunction(() => App.section === 'reception' || App.section === 'beton');   // tableaux directement
  // 417 : reproduction tactile en thème sobre, y compris un lot sans plans et son sous-lot.
  await actualUI.waitForSelector('#content');
  await actualUI.evaluate(async () => {
    const p = App.project;
    const niveau = await DB.put('folders', { projectId:p.id, name:'RDC · Plans' });
    p.catV = 1;
    p.planLots = [
      {id:'lot417', name:'Gros œuvre', e:'🏗️', c:'#b06410', points:[]},
      {id:'sous417', name:'Finition', e:'📐', c:'#225388', up:'lot417', points:[]}
    ];
    localStorage.setItem('st.design','sobre');
    applyTheme('siteteam-dark');
    App.search = ''; App.planLevel = niveau.id; App.section = 'plans';
    await renderSection();
  });
  for (const width of [360,800]) {
    await actualUI.setViewportSize({width,height:width===360?800:1280});
    const plan = actualUI.locator('#folders .fcard.lvl-only');
    for (const id of ['lot417','sous417']) {
      await plan.locator('[data-lp="'+id+'"]').first().tap({timeout:6000});
      await plan.locator('.lp-h b').filter({hasText:id==='lot417'?'Gros œuvre':'Finition'}).waitFor({timeout:6000});
      const av = plan.locator('.lp-tabs [data-lt=av]'), go = plan.locator('.lp-tabs [data-lt=go]');
      await av.tap({timeout:5000});
      await plan.locator('.lp-av').waitFor({timeout:5000});
      await go.tap({timeout:5000});
      await plan.locator('.lp-links').waitFor({timeout:5000});
      await actualUI.waitForTimeout(350);
      assert.ok(await go.evaluate(b=>b.getBoundingClientRect().right<=innerWidth && b.getBoundingClientRect().left>=0));
      if (id==='lot417') await actualUI.screenshot({path:screenshots+'/plans-417-'+width+'.png'});
      await go.tap();
    }
    await plan.locator('[data-lp=__f0]').tap();
    await plan.locator('.lot-panel').waitFor({state:'detached',timeout:5000});
  }
  await actualUI.evaluate(()=>openDrawer());
  await actualUI.locator('.drawer').waitFor();
  await actualUI.waitForTimeout(400);
  await actualUI.screenshot({path:screenshots+'/menu-417.png'});
  await actualUI.context().close();
  const probe = await openWorkspace(accounts[0], 390, true, true);
  await probe.evaluate(async () => {
    App.section = 'quality360';
    await renderSection();
  });
  assert.equal(await probe.locator('.q360').count(), 0);
  assert.equal(await probe.locator('[data-tool=quality360]').count(), 0);
  await probe.evaluate(async () => {
    window.q360Probe = { disposed: 0, aborted: 0 };
    window.q360Stop = Quality360Route.register(({ root, signal, project, sections, openSection, adapters }) => {
      q360Probe.project = project.id;
      q360Probe.sections = sections;
      q360Probe.openSection = openSection;
    q360Probe.adapters = adapters;
      signal.addEventListener('abort', () => q360Probe.aborted++);
      const button = document.createElement('button');
      button.textContent = 'Suivi technique témoin';
      button.onclick = () => openSection('reception');
      root.appendChild(button);
      return () => q360Probe.disposed++;
    });
    await renderSection();
  });
  assert.equal(await probe.locator('[data-tool=quality360]').count(), 0, 'Aucun doublon vers Quality 360°');
  await probe.evaluate(async () => { App.section = 'quality360'; await renderSection(); });
  const mount = probe.locator('#content > .q360');
  await mount.waitFor();
  assert.equal(await probe.evaluate(() => q360Probe.project), projectId);
  assert.ok(await probe.evaluate(() => q360Probe.sections.includes('reception')));
  const integration = await probe.evaluate(async () => {
    const api = q360Probe.adapters;
    return { version: api.version, capabilities: api.capabilities(), teams: await api.readTeams(),
      direction: await api.readDirection(), workspaces: await api.readWorkspaces(), spatial: await api.readSpatial(),
      isFrozen: Object.isFrozen((await api.readWorkspaces()).data), denied: api.open('settings') };
  });
  assert.equal(integration.version, 1);
  assert.equal(integration.capabilities.data.projectModelsData, 'unavailable');
  assert.equal(integration.capabilities.data.fullProjectIndicators, 'unavailable');
  assert.ok(integration.teams.data.some(person => person.id === 'node-bureau' && person.pole === 'admin'));
  assert.ok(integration.teams.data.every(person => !('uid' in person) && !('phone' in person)));
  assert.equal(integration.direction.status, 'empty');
  assert.deepEqual(integration.workspaces.data.map(item => [item.self, item.zones]), [[true, ['zone-01']]]);
  assert.ok(integration.spatial.data.zones.includes('zone-01'));
  assert.ok(integration.isFrozen);
  assert.equal(integration.denied, false);
  await probe.context().setOffline(true);
  assert.deepEqual(await probe.evaluate(() => q360Probe.adapters.readWorkspaces()), { status: 'offline' });
  await probe.context().setOffline(false);
  assert.equal(await probe.evaluate(() => q360Probe.openSection('settings')), false);
  await mount.getByRole('button', { name: 'Suivi technique témoin' }).tap();
  await probe.locator('#content .kseg [data-k=reception]').waitFor();
  assert.equal(await mount.count(), 0);
  assert.deepEqual(await probe.evaluate(() => [q360Probe.disposed, q360Probe.aborted, q360Probe.openSection('reception')]), [1, 1, false]);
  assert.deepEqual(await probe.evaluate(() => q360Probe.adapters.readWorkspaces()), { status: 'stale' });
  await probe.evaluate(async () => {
    App.section = 'quality360';
    await renderSection();
  });
  await mount.waitFor();
  await probe.evaluate(() => q360Stop());
  await mount.waitFor({ state: 'detached' });
  assert.deepEqual(await probe.evaluate(() => [q360Probe.disposed, q360Probe.aborted]), [2, 2]);
  console.log('Quality 360 : route fermée sans pack, accès Enterprise, navigation historique et démontage vérifiés.');
  await verifyQuality360Viewer(probe);

  const firstDay = page => page.locator('.qr-reception .mcard .prow').first();
  const t1 = await openWorkspace(accounts[0], 360);
  await t1.locator('#content.qv-profile').waitFor();
  assert.equal(await t1.evaluate(() => stVisual('qualite')[0]), '#0874ff');
  await t1.evaluate(() => applyTheme('siteteam-dark'));
  await t1.locator('[data-a=quality-receptions]').click();
  await firstDay(t1).waitFor();
  await t1.locator('.qr-reception .search input').waitFor();
  assert.equal(await t1.locator('.qr-reception .fbar .fsel').count(), 2);
  assert.equal(await t1.locator('.qr-reception .kseg [data-k]').count(), 2);
  await t1.screenshot({ path: screenshots + '/02-apres-technicien-01.png' });
  const month = t1.locator('.qr-reception .mcard .folder-head').first();
  await month.click();
  assert.equal(await firstDay(t1).count(), 0);
  await month.click();
  await firstDay(t1).click();
  await t1.locator('.qr-reception table.rec').waitFor();
  assert.deepEqual(await t1.locator('.qr-reception table.rec th').allTextContents(), standardHeaders);
  await t1.getByText('Dalle Z01', { exact: true }).waitFor();
  assert.equal(await t1.getByText('Voile Z02', { exact: true }).count(), 0);
  await t1.context().setOffline(true);
  await t1.getByText('Connexion nécessaire pour vérifier le périmètre.').waitFor();
  assert.equal(await t1.getByText('Dalle Z01', { exact: true }).count(), 0);

  const t2 = await openWorkspace(accounts[1]);
  await t2.locator('[data-a=quality-receptions]').click();
  await firstDay(t2).click();
  await t2.getByText('Voile Z02', { exact: true }).waitFor();
  assert.equal(await t2.getByText('Dalle Z01', { exact: true }).count(), 0);
  await t2.getByRole('button', { name: 'Tableaux', exact: true }).click();
  await t2.getByRole('button', { name: 'Nouveau tableau' }).click();
  await t2.getByLabel('Date du tableau').fill('2026-11-26');
  await t2.getByRole('button', { name: 'Créer', exact: true }).click();
  await t2.getByRole('button', { name: 'Ajouter une ligne', exact: true }).click();
  await t2.getByLabel('Ouvrage', { exact: true }).fill('Poteau personnel T02');
  await t2.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await t2.getByText('Poteau personnel T02', { exact: true }).click();
  await t2.getByLabel('Observation', { exact: true }).fill('Contrôle fictif');
  await t2.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await t2.locator('.qr-reception table.rec').getByText('Contrôle fictif', { exact: true }).waitFor();
  await t2.screenshot({ path: screenshots + '/02b-tableau-personnel-T02.png' });
  for (const [button, filename] of [['PV du jour', 'PV fictif du jour.pdf'], ['Photos du jour', 'Pièce justificative fictive.png']]) {
    await t2.getByRole('button', { name: button, exact: true }).click();
    await t2.getByRole('button', { name: 'Associer un fichier du projet', exact: true }).click();
    await t2.getByRole('button', { name: filename, exact: true }).click();
    await t2.getByText('Référence associée', { exact: true }).waitFor();
    await t2.getByRole('button', { name: button, exact: true }).click();
    await t2.locator('.qv-glass-menu .opt').filter({ hasText: filename }).waitFor();
    await t2.evaluate(() => BackStack.pop()?.());
  }


  await t2.evaluate(() => {
    window.cameraProof = { available: Team.qualityFilesAvailable, transfer: Team.qualityFileTransfer };
    Team.qualityFilesAvailable = () => true;
    Team.qualityFileTransfer = async (method, coordinates, file) => {
      window.cameraProof.upload = {method, evidence: coordinates.evidence, fileType: file.type, name: file.name};
    };
  });
  await t2.getByRole('button', {name:'Actualiser', exact:true}).click();
  await t2.getByRole('button', {name:'Photos du jour', exact:true}).click();
  await t2.getByRole('button', {name:'Gérer les pièces privées du jour', exact:true}).click();
  const chooser = t2.waitForEvent('filechooser');
  await t2.getByRole('button', {name:'Prendre une photo', exact:true}).click();
  const capture = await chooser;
  assert.equal(await capture.element().getAttribute('capture'), 'environment');
  await capture.setFiles({ name:'photo-fictive.jpg', mimeType:'image/jpeg', buffer:Buffer.from('fixture photographique') });
  await t2.getByText('Pièce privée ajoutée', {exact:true}).waitFor();
  assert.deepEqual(await t2.evaluate(() => window.cameraProof.upload),
    {method:'POST', evidence:'photo', fileType:'image/jpeg', name:'photo-fictive.jpg'});
  await t2.evaluate(() => {
    Team.qualityFilesAvailable = window.cameraProof.available;
    Team.qualityFileTransfer = window.cameraProof.transfer;
  });
  console.log('Déclenchement caméra et transmission de la catégorie photo vérifiés avec capture fictive.');

  await t2.getByRole('button', { name: 'Tableaux personnalisés', exact: true }).click();
  const terrain = t2.locator('.qr-reception');
  await terrain.getByRole('button', { name: 'Créer un tableau' }).click();
  await t2.getByLabel('Nom du tableau').fill('Suivi des finitions');
  await t2.getByRole('button', { name: 'Définir les colonnes', exact: true }).click();
  await t2.getByLabel('Nom de la colonne').fill('Ouvrage');
  await t2.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await t2.getByRole('button', { name: 'Enregistrer le tableau', exact: true }).click();
  await terrain.getByRole('button', { name: 'Ajouter une ligne' }).click();
  await t2.getByLabel('Ouvrage', { exact: true }).fill('Finition fictive');
  await t2.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await terrain.getByRole('cell', { name: 'Finition fictive' }).waitFor();
  await terrain.getByRole('button', { name: 'Modifier le tableau', exact: true }).click();
  await t2.getByRole('button', { name: 'Renommer le tableau', exact: true }).click();
  await t2.getByLabel('Nouveau nom').fill('Finitions par zone');
  await t2.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await terrain.locator('select option:checked').filter({ hasText: 'Finitions par zone' }).waitFor({ state: 'attached' });
  await terrain.getByRole('button', { name: 'Modifier le tableau', exact: true }).click();
  await t2.getByRole('button', { name: 'Ajouter une colonne', exact: true }).click();
  await t2.getByLabel('Nom de la colonne').fill('Étage');
  assert.equal(await t2.getByLabel('Obligatoire ?').count(), 0);
  await t2.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await terrain.getByRole('columnheader', { name: 'Étage' }).waitFor();
  await terrain.getByRole('cell', { name: 'Finition fictive' }).waitFor();
  await t2.screenshot({ path: screenshots + '/14-suivi-terrain-personnalise.png' });
  await t2.getByRole('button', { name: 'Retour au Suivi technique', exact: true }).click();
  await terrain.getByText('Contrôle fictif', { exact: true }).waitFor();
  assert.deepEqual(await terrain.locator('table.rec th').allTextContents(), standardHeaders);
  await terrain.getByRole('button', { name: 'Tableaux', exact: true }).click();
  await terrain.getByRole('button', { name: 'Bétonnage', exact: true }).click();
  await firstDay(t2).click();
  await terrain.locator('table.rec th').filter({ hasText: /^Classe béton$/ }).waitFor();
  await terrain.getByRole('cell', { name: 'B30', exact: true }).waitFor();
  await t2.screenshot({ path: screenshots + '/15-betonnage-grille-existante.png' });
  await terrain.getByRole('button', { name: 'Tableaux', exact: true }).click();
  await terrain.locator('[data-k=reception]').click();
  await terrain.locator('[data-k=reception].on').waitFor();



  const direction = await openWorkspace(accounts[2], 1024);
  await direction.locator('[data-a=quality-receptions]').click();
  await direction.getByText('Vue consolidée', { exact: true }).waitFor();
  await direction.locator('[data-qr-scope]').waitFor();
  assert.equal(await direction.locator('[data-qr-scope] option').count(), 2);
  await direction.screenshot({ path: screenshots + '/03-apres-direction.png' });
  await direction.evaluate(async () => {
    BackStack.pop()?.();
    App.section = 'org';
    await renderSection();
    const member = App.project.team.find(row => row.id === 'node-t01');
    await orgFiche(App.project, member, false, () => {}, () => {});
  });
  await direction.locator('.og-f [data-a=quality-receptions]').click();
  await direction.getByText('Consultation · Technicien 01', { exact: true }).waitFor();
  await firstDay(direction).click();
  await direction.getByText('Dalle Z01', { exact: true }).waitFor();
  assert.equal(await direction.getByText('Voile Z02', { exact: true }).count(), 0);
  assert.equal(await direction.evaluate(() => firebase.auth().currentUser.uid), accounts[2].uid);
  await direction.evaluate(() => applyTheme('siteteam-dark'));
  await direction.screenshot({ path: screenshots + '/04-apres-organigramme-sombre.png' });
  await t1.context().setOffline(false);
  await t1.getByRole('button', { name: 'Soumettre', exact: true }).click();
  await t1.getByText('En attente de validation', { exact: true }).waitFor();
  assert.equal(await t1.getByRole('button', { name: 'Valider', exact: true }).count(), 0);
  await t1.screenshot({ path: screenshots + '/05-soumission-technicien.png' });

  const reloadScope = page => page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await reloadScope(direction);
  await direction.getByRole('button', { name: 'Renvoyer pour correction' }).click();
  await direction.getByText('À corriger', { exact: true }).waitFor();

  await reloadScope(t1);
  await t1.getByRole('button', { name: 'Soumettre à nouveau' }).click();
  await t1.getByText('En attente de validation', { exact: true }).waitFor();
  await reloadScope(direction);
  await direction.getByRole('button', { name: 'Valider', exact: true }).click();
  await direction.getByText('Validé', { exact: true }).waitFor();
  await direction.getByText('Historique de validation', { exact: true }).click();
  const history = await direction.locator('.qr-history', { hasText: 'Historique de validation' }).locator('li').allTextContents();
  assert.equal(history.length, 4);
  assert.ok(history[1].includes('À corriger · Moi'));
  assert.ok(history[3].includes('Validé · Moi'));
  assert.equal(await direction.evaluate(() => firebase.auth().currentUser.uid), accounts[2].uid);
  await direction.screenshot({ path: screenshots + '/06-validation-direction.png' });
  await reloadScope(t1);
  await t1.getByText('Validé', { exact: true }).waitFor();
  assert.equal(await t1.locator('[data-qr-action]').count(), 0);
  await t1.getByRole('button', { name: 'Tableaux', exact: true }).click();
  await firstDay(t1).waitFor();
  assert.equal(await t1.locator('.qr-reception .prow').count(), 1);
  assert.equal(await t1.getByText('26/11/2026', { exact: true }).count(), 0);
  await firstDay(t1).click();
  await t1.getByRole('button', { name: 'Exporter', exact: true }).click();
  const downloadCsv = t1.waitForEvent('download');
  await t1.getByRole('button', { name: 'Exporter en CSV', exact: true }).click();
  const csv = await downloadCsv;
  assert.match(csv.suggestedFilename(), /\.csv$/);
  const csvPath = await csv.path();
  const csvText = await readFile(csvPath, 'utf8');
  assert.match(csvText, /Dalle Z01/);
  assert.doesNotMatch(csvText, /Voile Z02/);
  await t1.getByRole('button', { name: 'Exporter', exact: true }).click();
  const downloadPdf = t1.waitForEvent('download');
  await t1.getByRole('button', { name: 'Exporter en PDF', exact: true }).click();
  const pdf = await downloadPdf;
  assert.match(pdf.suggestedFilename(), /\.pdf$/);
  assert.equal((await readFile(await pdf.path())).subarray(0, 4).toString(), '%PDF');

  const selectShare = async recipient => {
    await t1.getByRole('button', { name: 'Partager en interne' }).click();
    await t1.getByLabel('Collaborateur autorisé').selectOption(recipient);
    await t1.getByRole('button', { name: 'Appliquer', exact: true }).click();
  };
  await selectShare(accounts[1].uid);
  const ref = t1.locator('[name=quality-share-ref]');
  await ref.waitFor();
  const reference = await ref.inputValue();
  await t1.evaluate(() => BackStack.pop()?.());
  const useShare = async () => {
    await t2.locator('.qr-panel [data-a=quality-shared]').click();
    await t2.getByLabel('Référence du tableau').fill(reference);
    await t2.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  };
  await useShare();
  await t2.getByText('Tableau partagé · Lecture seule', { exact: true }).waitFor();
  await t2.screenshot({ path: screenshots + '/08-partage-interne.png' });
  await t2.evaluate(() => BackStack.pop()?.());
  await selectShare('');
  await t1.getByRole('button', { name: 'Partager en interne' }).waitFor();
  await useShare();
  await t2.getByText('Ce partage est indisponible avec ce compte ou dans ce projet.').waitFor();
  await t1.getByText('Historique du partage', { exact: true }).click();
  await t1.getByText(/Partage retiré ·/).waitFor();

  await t1.evaluate(async () => {
    const bytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jpiUAAAAASUVORK5CYII='), c => c.charCodeAt(0));
    await DB.putRaw('files', { id: 'qv-piece-test', projectId: App.project.id, updatedAt: 42,
      name: 'Pièce justificative fictive.png', mime: 'image/png', blob: new Blob([bytes], { type: 'image/png' }) });
  });
  const choose = (page, label) => page.getByRole('button', { name: label, exact: true }).click();
  await choose(t1, 'Plans et pièces');
  await choose(t1, 'Associer un plan ou une pièce');
  await choose(t1, 'Pièce existante du projet');
  await choose(t1, 'Pièce justificative fictive.png');
  await t1.getByText('Référence associée', { exact: true }).waitFor();
  await choose(t1, 'Plans et pièces');
  await t1.locator('.qv-glass-menu .opt').filter({ hasText: 'Pièce du projet' }).click();
  await choose(t1, 'Ouvrir');
  await t1.locator('.lightbox').waitFor();
  await t1.evaluate(() => BackStack.pop()?.());
  await choose(t1, 'Plans et pièces');
  await t1.locator('.qv-glass-menu .opt').filter({ hasText: 'Pièce du projet' }).click();
  await choose(t1, 'Retirer du tableau');
  await t1.getByText('Référence retirée', { exact: true }).waitFor();
  const admin = await openWorkspace(accounts[3], 390);
  await admin.evaluate(async () => {
    App.section = 'org';
    await renderSection();
    await orgFiche(App.project, App.project.team.find(row => row.id === 'node-t02'), false, () => {}, () => {});
  });
  await admin.getByRole('button', { name: 'Affectation Qualité', exact: true }).click();
  await admin.locator('.qv-glass-menu .opt').filter({ hasText: 'Technicien 02' }).click();
  const form = admin.locator('.qv-assignment');
  await form.getByLabel('zone-02', { exact: true }).uncheck();
  await form.getByLabel('zone-03', { exact: true }).check();
  await form.getByLabel('Responsable délégué').selectOption(accounts[2].uid);
  await form.getByLabel('Autoriser la validation').check();
  await admin.screenshot({ path: screenshots + '/07-organigramme-affectation.png' });
  await form.getByRole('button', { name: 'Enregistrer' }).click();
  await form.waitFor({ state: 'detached' });
  await reloadScope(t2);
  await t2.getByText('Aucun tableau pour le moment.', { exact: false }).waitFor();
  assert.equal(await t2.getByText('Poteau personnel T02', { exact: true }).count(), 0);
  await t1.evaluate(async () => {
    BackStack.pop()?.();
    App.section = 'docq';
    await renderSection();
  });
  await t1.locator('#content.qv-docs').waitFor();
  await t1.screenshot({ path: screenshots + '/09-documentation-qualite.png' });
  await admin.evaluate(async () => {
    document.querySelectorAll('.sheet-bg').forEach(el => el.remove());
    const p = App.project;
    await orgFiche(p, p.team.find(row => row.id === 'node-bureau'), false, () => {}, () => {});
  });
  await admin.getByRole('button', { name: 'Affectation Qualité', exact: true }).click();
  await admin.locator('.qv-glass-menu .opt').filter({ hasText: 'Contrôle documentaire' }).click();
  const officeForm = admin.locator('.qv-assignment');
  await officeForm.getByLabel('Ouvrir l’espace administratif individuel').check();
  await officeForm.getByLabel('Responsable délégué').selectOption(accounts[2].uid);
  await officeForm.getByRole('button', { name: 'Enregistrer' }).click();
  await officeForm.waitFor({ state: 'detached' });
  await choose(admin, 'Affecter une tâche au bureau');
  await choose(admin, 'Préparer le dossier fictif');
  await admin.getByText('Tâche affectée au bureau', { exact: true }).waitFor();

  const bureau = await openWorkspace(accounts[4], 360);
  assert.equal(await bureau.locator('[data-a=quality-receptions]').count(), 0);
  await bureau.getByRole('button', { name: 'Mon espace administratif' }).click();
  const office = bureau.locator('.qv-office');
  await office.getByRole('button', { name: 'GED' }).click();
  await office.getByRole('button', { name: 'Rattacher un document' }).click();
  await bureau.locator('.qv-glass-menu .opt').filter({ hasText: 'Pièce justificative fictive' }).click();
  await office.getByText('Pièce justificative fictive.png').waitFor();
  await office.locator('select').selectOption('archive');
  await office.getByText('Aucune référence dans cette vue.').waitFor();
  await office.getByRole('button', { name: 'Tâches' }).click();
  await office.getByText('Préparer le dossier fictif', { exact: true }).waitFor();
  await office.getByRole('button', { name: 'Rattacher une tâche' }).click();
  await bureau.locator('.qv-glass-menu .opt').filter({ hasText: 'Vérifier le registre fictif' }).click();
  await office.getByText('Vérifier le registre fictif').waitFor();
  await office.getByRole('button', { name: 'Échéances' }).click();
  await office.getByText('Vérifier le registre fictif').waitFor();
  await bureau.screenshot({ path: screenshots + '/10-bureau-echeances.png' });
  await office.getByRole('button', { name: 'Tableaux', exact: true }).click();
  await office.getByRole('button', { name: 'Créer un tableau' }).click();
  await bureau.getByLabel('Nom du tableau').fill('Registre des visas fictifs');
  await choose(bureau, 'Définir les colonnes');
  await bureau.getByLabel('Nom de la colonne').fill('Visa');
  await choose(bureau, 'Ajouter');
  await choose(bureau, 'Enregistrer le tableau');
  await office.getByRole('button', { name: 'Ajouter une ligne' }).click();
  await bureau.getByLabel('Visa', { exact: true }).fill('Attente de retour');
  await choose(bureau, 'Ajouter');
  await office.getByRole('cell', { name: 'Attente de retour' }).waitFor();
  await office.getByRole('button', { name: 'Modifier', exact: true }).click();
  await bureau.getByLabel('Visa', { exact: true }).fill('Retour reçu');
  await choose(bureau, 'Enregistrer');
  await office.getByRole('cell', { name: 'Retour reçu' }).waitFor();
  await office.getByRole('button', { name: 'Copier la ligne', exact: true }).click();
  await bureau.getByLabel('Visa', { exact: true }).fill('Copie fictive');
  await choose(bureau, 'Enregistrer');
  await office.getByRole('cell', { name: 'Copie fictive' }).waitFor();
  await office.getByRole('button', { name: 'Vertical', exact: true }).click();
  await office.getByRole('columnheader', { name: 'Champs', exact: true }).waitFor();
  await office.getByRole('cell', { name: 'Copie fictive' }).waitFor();
  await office.getByRole('button', { name: 'Horizontal', exact: true }).click();
  await office.getByRole('columnheader', { name: 'Visa', exact: true }).waitFor();
  await office.getByText('Dimensions d’affichage', { exact: true }).click();
  await office.locator('[data-reg-size=column]').evaluate(control => {
    control.value = '160';
    control.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await office.getByRole('columnheader', { name: 'Visa', exact: true }).evaluate(cell => cell.style.minWidth), '160px');
  const registryDownload = bureau.waitForEvent('download');
  await office.getByRole('button', { name: 'Exporter le registre', exact: true }).click();
  await choose(bureau, 'Excel');
  assert.equal((await readFile(await (await registryDownload).path())).subarray(0, 2).toString(), 'PK');

  assert.equal(await office.getByRole('button', { name: 'Tableaux', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await office.getByRole('button', { name: 'Tableaux', exact: true }).evaluate(button => {
    const style = getComputedStyle(button);
    return [style.backgroundColor, style.backgroundImage];
  }), ['rgb(32, 88, 166)', 'none']);
  await bureau.screenshot({ path: screenshots + '/11-bureau-tableau-individuel.png' });
  await direction.evaluate(async () => {
    document.querySelectorAll('.sheet-bg').forEach(el => el.remove());
    const p = App.project;
    await orgFiche(p, p.team.find(row => row.id === 'node-bureau'), false, () => {}, () => {});
  });
  await direction.getByRole('button', { name: 'Consulter l’espace administratif' }).click();
  const delegated = direction.locator('.qv-office');
  await delegated.getByRole('button', { name: 'Tableaux', exact: true }).click();
  await delegated.locator('[data-reg-select]').selectOption({ label: 'Registre des visas fictifs' });
  await delegated.getByRole('cell', { name: 'Retour reçu' }).waitFor();
  assert.equal(await delegated.locator('[data-reg-row], [data-reg-edit]').count(), 0);
  assert.equal(await direction.evaluate(() => Team.uid()), accounts[2].uid);
  await direction.screenshot({ path: screenshots + '/12-bureau-delegue.png' });
  await bureau.getByRole('button', { name: 'Synthèse', exact: true }).click();
  await bureau.getByRole('button', { name: 'Planning du projet', exact: true }).click();
  await bureau.locator('#content.qv-work .gt-views [data-v=g]').waitFor();
  assert.equal(await bureau.locator('#content .gt-views button').count(), 5);
  await bureau.getByText('Jalon bureau fictif', { exact: true }).waitFor();
  await bureau.screenshot({ path: screenshots + '/13-planning-qualite.png' });
  assert.equal(await bureau.locator('.gt-leg i.fm').evaluate(node => getComputedStyle(node).borderLeftColor), 'rgb(8, 121, 143)');
  await bureau.locator('#content .gt-views [data-v=s]').click();
  await bureau.locator('.sc-svg polyline[stroke="#08798f"]').waitFor();

  await bureau.evaluate(async () => { App.section = 'tasks'; await renderSection(); });
  await bureau.locator('#content.qv-work .search input').waitFor();
  await bureau.getByRole('button', { name: 'Rapport PDF' }).waitFor();

  const bureauProbe = await openWorkspace(accounts[4], 360, false, true);
  const officeAdapters = await bureauProbe.evaluate(async () => {
    let api;
    const stop = Quality360Route.register(payload => { api = payload.adapters; });
    App.section = 'quality360';
    await renderSection();
    const folders = await api.readOuvrageFolders();
    const result = {
      documents: await api.readMyDocuments(), tasks: await api.readMyTasks(), tables: await api.readMyTables(),
      rejectedFolder: await api.openOuvrage('hors-projet'), folders,
      openedFolder: folders.status === 'ready' && await api.openOuvrage(folders.data[0].id, folders.data[0].folders[0]),
    };
    stop();
    return result;
  });
  assert.deepEqual(officeAdapters.documents.data.entries, [
    { id: 'qv-piece-test', title: 'Pièce justificative fictive.png', folders: [] },
  ]);
  assert.equal(officeAdapters.tasks.data.entries.length, 2);
  assert.deepEqual(officeAdapters.tables.data.entries.map(table => [table.title, table.columns]), [['Registre des visas fictifs', ['Visa']]]);
  assert.equal(officeAdapters.rejectedFolder, false);
  assert.equal(officeAdapters.folders.status, 'ready');
  assert.equal(officeAdapters.openedFolder, true);
  await bureauProbe.context().close();
  const documentsProbe = await openWorkspace(accounts[4], 390);
  await documentsProbe.evaluate(async () => { App.section = 'ptools'; await renderSection(); });
  await navigateQuality(documentsProbe, 'team');
  const browserOffice = documentsProbe.locator('.q360');
  await browserOffice.getByRole('button', { name: /^Mon bureau/ }).click();
  await browserOffice.getByRole('button', { name: 'Personnaliser', exact: true }).click();
  await browserOffice.getByRole('button', { name: '‹ Retour', exact: true }).click();
  await browserOffice.getByRole('heading', { name: 'Mon bureau', exact: true }).waitFor();
  await browserOffice.screenshot({ path: screenshots + '/q360-v4-bureau-administratif.png' });
  await browserOffice.getByRole('textbox', { name: 'Nouveau dossier', exact: true }).fill('Laboratoire fictif');
  await browserOffice.getByRole('button', { name: '+ Créer', exact: true }).click();
  await browserOffice.getByText('Laboratoire fictif', { exact: true }).waitFor();
  await browserOffice.getByRole('button', { name: '+ Sous-dossier', exact: true }).click();
  await documentsProbe.locator('.sheet [name=name]').fill('Béton 28 jours');
  await choose(documentsProbe, 'Enregistrer');
  const childFolder = browserOffice.locator('summary').filter({ hasText: 'Béton 28 jours' });
  await childFolder.click();
  await childFolder.locator('..').getByRole('button', { name: 'Ouvrir le dossier', exact: true }).click();
  await browserOffice.getByRole('button', { name: 'Renommer le dossier', exact: true }).click();
  await documentsProbe.locator('.sheet [name=name]').fill('Essais béton fictifs');
  await choose(documentsProbe, 'Enregistrer');
  await browserOffice.getByRole('heading', { name: 'Essais béton fictifs', exact: true }).waitFor();
  await documentsProbe.screenshot({ path: screenshots + '/q360-v4-classement.png' });
  await browserOffice.getByRole('button', { name: '‹ Retour', exact: true }).click();
  await browserOffice.getByRole('button', { name: '‹ Retour', exact: true }).click();

  await navigateQuality(documentsProbe, 'recolement');
  await browserOffice.getByRole('checkbox', { name: 'Pièce justificative fictive.png', exact: true }).check();
  await browserOffice.getByLabel('Regrouper par', { exact: false }).selectOption('zone');
  await browserOffice.getByRole('button', { name: 'Préparer le dossier', exact: true }).click();
  await browserOffice.getByRole('heading', { name: 'Sommaire par zone', exact: true }).waitFor();
  await browserOffice.getByText('zone-01', { exact: true }).waitFor();
  const bordereau = documentsProbe.waitForEvent('download');
  await browserOffice.getByRole('button', { name: 'Exporter le bordereau Excel', exact: true }).click();
  assert.equal((await readFile(await (await bordereau).path())).subarray(0, 2).toString(), 'PK');
  assert.equal(await browserOffice.getByRole('button', { name: 'Ouvrir les décomptes du projet', exact: true }).count(), 0);
  const officeArchive = browserOffice.getByRole('button', { name: 'Exporter les pièces en ZIP', exact: true });
  await documentsProbe.evaluate(async () => {
    await DB.putRaw('files', { id: 'qv-piece-test', projectId: App.project.id, updatedAt: 41,
      blob: new Blob(['ancienne révision de recette']) });
  });
  await officeArchive.click();
  await browserOffice.getByText('ZIP indisponible. Vérifiez les droits et synchronisez les pièces à exporter (40 Mo max.).', { exact: true }).waitFor();
  await documentsProbe.evaluate(async () => {
    const file = await DB.get('files', 'qv-piece-test');
    await DB.putRaw('files', { ...file, updatedAt: 42, blob: new Blob(['original de recette']) });
  });
  const archiveDownload = documentsProbe.waitForEvent('download');
  await officeArchive.click();
  const archiveFile = await archiveDownload;
  assert.equal(archiveFile.suggestedFilename(), 'Preparation_recolement_non_validee.zip');
  const archive = fflate.unzipSync(await readFile(await archiveFile.path()));
  const manifest = JSON.parse(Buffer.from(archive['sommaire.json']).toString());
  assert.equal(manifest.status, 'Preparation documentaire non validee');
  assert.equal(manifest.criterion, 'zone');
  assert.deepEqual(manifest.items.map(item => [item.file, item.group]), [['qv-piece-test', 'zone-01']]);
  assert.equal(manifest.files.length, 1);
  const piece = manifest.files[0];
  assert.equal(piece.revision, 42);
  assert.equal(Buffer.from(archive[piece.path]).toString(), 'original de recette');
  assert.equal(piece.sha256, createHash('sha256').update(archive[piece.path]).digest('hex'));
  await documentsProbe.screenshot({ path: screenshots + '/q360-classement-bordereau.png' });
  await documentsProbe.context().close();



  await env.withSecurityRulesDisabled(async ctx => {
    const ref = ctx.firestore().collection('companies').doc(companyId).collection('projects').doc(projectId);
    const second = accounts[1].uid;
    await ref.collection('qualityReceptionScopes').doc(second).update({ office: true, reviewerUid: accounts[2].uid });
    for (const [mod, id] of [['files', 'qv-piece-test'], ['reserves', 'qv-bureau-task-assigned']]) {
      await ref.collection('qualityOffice').doc(second).collection('modules').doc(mod).collection('references').doc(id)
        .set({ by: second, at: new Date() });
    }
  });
  await direction.evaluate(async () => {
    BackStack.pop()?.();
    BackStack.pop()?.();
    App.section = 'monespace';
    await renderSection();
  });
  await direction.getByRole('button', { name: 'Supervision Qualité', exact: true }).click();
  const overview = direction.locator('.qv-supervision');
  const officeCard = overview.locator('[data-supervision-person]').filter({ hasText: 'Contrôle documentaire' });
  await officeCard.getByText('1 document(s) référencé(s)').waitFor();
  assert.equal(await overview.getByText('Documents distincts').locator('..').locator('b').innerText(), '1');
  assert.equal(await overview.getByText('Gestionnaire de recette').count(), 0);
  await direction.screenshot({ path: screenshots + '/16-supervision-qualite.png' });
  await overview.getByRole('button', { name: 'Échéances consolidées' }).click();
  await overview.getByText('Préparer le dossier fictif', { exact: true }).waitFor();
  await overview.getByText('Vérifier le registre fictif', { exact: true }).waitFor();
  assert.equal(await overview.getByText('Préparer le dossier fictif', { exact: true }).count(), 1);
  await overview.getByText(/Contrôle documentaire.*Technicien 02|Technicien 02.*Contrôle documentaire/).waitFor();
  await direction.screenshot({ path: screenshots + '/17-echeances-consolidees.png' });
  const agendaExcel = direction.waitForEvent('download');
  await overview.getByRole('button', { name: 'Exporter en Excel' }).click();
  assert.equal((await readFile(await (await agendaExcel).path())).subarray(0, 2).toString(), 'PK');
  const agendaPdf = direction.waitForEvent('download');
  await overview.getByRole('button', { name: 'Exporter en PDF', exact: true }).click();
  assert.equal((await readFile(await (await agendaPdf).path())).subarray(0, 4).toString(), '%PDF');

  const directionProbe = await openWorkspace(accounts[2], 390, false, true);
  const directionAdapter = await directionProbe.evaluate(async () => {
    let api;
    const stop = Quality360Route.register(payload => { api = payload.adapters; });
    App.section = 'quality360';
    await renderSection();
    const data = await api.readDirection();
    stop();
    return data;
  });
  assert.equal(directionAdapter.status, 'ready');
  assert.equal(directionAdapter.data.metrics.referencedDocuments, 1);
  assert.equal(directionAdapter.data.coverage.daysPerZone, 7);
  assert.equal(await directionProbe.evaluate(() => Team.uid()), accounts[2].uid);
  await directionProbe.context().close();

  await overview.getByRole('button', { name: 'Synthèse', exact: true }).click();

  await officeCard.getByRole('button', { name: 'Bureau', exact: true }).click();
  await direction.locator('.qv-office').filter({ hasText: 'Consultation déléguée' }).waitFor();
  assert.equal(await direction.evaluate(() => Team.uid()), accounts[2].uid);
  await direction.evaluate(() => BackStack.pop()?.());
  await direction.context().setOffline(true);
  await overview.getByText('Connexion nécessaire pour vérifier les délégations.').waitFor();
  assert.equal(await officeCard.count(), 0);
  await direction.context().setOffline(false);
  const reconnect = overview.getByRole('button', { name: 'Réessayer', exact: true });
  await officeCard.or(reconnect).waitFor({ timeout: 45000 });
  if (await reconnect.isVisible()) await reconnect.click();
  await officeCard.waitFor();
  await env.withSecurityRulesDisabled(ctx => ctx.firestore().collection('companies').doc(companyId)
    .collection('projects').doc(projectId).collection('qualityReceptionScopes').doc(accounts[4].uid).update({ reviewerUid: '' }));
  await overview.getByRole('button', { name: 'Actualiser la supervision' }).click();
  await overview.locator('[data-supervision-person]').first().waitFor();
  assert.equal(await overview.getByText('Contrôle documentaire', { exact: true }).count(), 0);
  assert.equal(await t1.getByRole('button', { name: 'Supervision Qualité', exact: true }).count(), 0);

  const orgAdmin = await openWorkspace(accounts[3], 390);
  await orgAdmin.evaluate(async () => { App.section = 'org'; await renderSection(); });
  await orgAdmin.getByRole('button', { name: 'Poste vacant', exact: true }).click();
  await orgAdmin.getByLabel('Nom', { exact: true }).fill('Contrôle terrassement fictif');
  await orgAdmin.locator('[name=poste]').selectOption('ctrl');
  await orgAdmin.locator('[name=branche]').selectOption('chantier');
  await orgAdmin.locator('[name=parent]').selectOption('node-dir');
  await choose(orgAdmin, 'Enregistrer');
  const vacancy = await orgAdmin.waitForFunction(async name => {
    const local = await DB.get('projects', App.project.id);
    return local?.team?.find(person => person.name === name && person.vacant)?.id;
  }, 'Contrôle terrassement fictif');
  const vacancyId = await vacancy.jsonValue();
  await orgAdmin.evaluate(async nodeId => {
    App.q360OrgMember = { projectId: App.project.id, nodeId }; await renderSection();
  }, vacancyId);
  await orgAdmin.getByText('Contrôle terrassement fictif · Poste vacant', { exact: true }).waitFor();
  assert.equal(await orgAdmin.getByRole('button', { name: 'Affectation Qualité', exact: true }).count(), 0);
  await orgAdmin.screenshot({ path: screenshots + '/q360-poste-vacant.png' });
  await orgAdmin.context().close();

  await probe.evaluate(async () => {
    Quality360Route.register(({ signal }) => {
      signal.addEventListener('abort', () => q360Probe.aborted++);
      return () => q360Probe.disposed++;
    });
    App.section = 'quality360';
    await renderSection();
  });
  await mount.waitFor({ state: 'attached' });
  await setQualityV3(false);
  await probe.waitForFunction(() => !Team.qualityV3() && App.section === 'quality360' && q360Probe.disposed === 3);
  await mount.waitFor({ state: 'attached' });
  assert.deepEqual(await probe.evaluate(() => [q360Probe.disposed, q360Probe.aborted]), [3, 3]);
  await probe.context().close();
  console.log('Quality 360 : renouvellement de la session sur révocation du drapeau serveur vérifié.');
  await t1.reload();
  await t1.waitForFunction(() => typeof Team !== 'undefined' && Team.ready() && !Team.qualityV3());
  const blocked = await t1.evaluate(async ({ cid, projectId, uid }) => {
    try {
      await firebase.firestore().doc(`companies/${cid}/projects/${projectId}/qualityReceptionMembers/${uid}/zones/zone-01/receptions/2026-11-28-rec`).get({ source: 'server' });
      return false;
    } catch (error) { return error.code === 'permission-denied'; }
  }, { cid: companyId, projectId, uid: accounts[0].uid });
  assert.equal(blocked, true, 'La désactivation révoque aussi un accès direct au tableau');
  console.log('Qualité V3 : Suivi technique, PV et photos, bureau individuel, GED, tâches, échéances, tableaux et consultation déléguée vérifiés.');

  await setQualityV3(true);
  const authorizeV6 = actor => openWorkspace(actor, 390, true).then(async page => {
    await page.evaluate(async () => {
      Team.applyFlags({ ...Team.appCfg().fp, qualityv6: { enterprise: 'pub' } });
      applyTheme('siteteam-dark');
      App.section = 'ptools';
      await renderSection();
    });
    return page;
  });
  const sharedDay = { id: 'qv6-shared', projectId, date: '2026-12-01', type: 'Bétonnage',
    rows: [{ id: 'line-pk', element: 'Poutre PK 01', zone: 'PK 1+250', niv: '', status: 'ok', classe: 'B30' }] };
  const writeShared = deleted => env.withSecurityRulesDisabled(ctx => ctx.firestore()
    .doc(`companies/${companyId}/projects/${projectId}/m/reception/r/receptions__${sharedDay.id}`)
    .set({ store: 'receptions', id: sharedDay.id, projectId, deleted, data: JSON.stringify(sharedDay) }));
  await writeShared(false);
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore(), batch = db.batch();
    const records = db.collection(`companies/${companyId}/projects/${projectId}/m/reception/r`);
    for (let i = 0; i < 42; i++) {
      const id = 'a-graphite-' + String(i).padStart(2, '0');
      const data = { id, projectId, date: i === 41 ? '2026-11-01' : '2026-11-30', type: 'Bétonnage',
        rows: [{ id: 'test-line', element: i === 41 ? 'Ouvrage au-delà de la première page' : 'Contrôle fictif ' + i,
          zone: i === 41 ? 'PK 5+500' : 'PK 1+250', niv: 'N1', status: 'ok' }] };
      batch.set(records.doc('receptions__' + id), { store: 'receptions', id, projectId, data: JSON.stringify(data) });
    }
    await batch.commit();
  });
  await env.withSecurityRulesDisabled(async ctx => {
    const ref = ctx.firestore().doc(`companies/${companyId}/projects/${projectId}`);
    const target = accounts[0], director = accounts[2];
    const scopes = ref.collection('qualityReceptionScopes');
    const existing = (await scopes.doc(target.uid).get()).data();
    const grant = { ...existing, zones: [target.zone], nodeId: target.node, reviewerUid: director.uid, revision: 1 };
    await scopes.doc(target.uid).set(grant);
    const id = 'graphite-private-control';
    await ref.collection('qualityReceptionMembers').doc(target.uid).collection('zones').doc(target.zone)
      .collection('receptions').doc(id).set({ id, projectId, type: 'Ferraillage', date: '2026-12-31',
        rows: [{ id: 'private-line', element: 'Ouvrage de supervision Graphite', status: 'ok' }] });
  });
  // Tablette en affichage sobre, compte directeur, vrai retour depuis Plans.
  const tab418 = await authorizeV6(accounts[2]);
  await tab418.setViewportSize({width:800,height:1280});
  await tab418.evaluate(async () => {
    localStorage.setItem('st.design','sobre');
    applyTheme('siteteam');
    await renderSection();
  });
  const accueil418 = tab418.locator('.st-qa [data-a=qhome]');
  const livre418 = tab418.locator('#content > .q360 .sl-book').first();
  const retour418 = async () => {
    await tab418.locator('.st-qa [data-a=plansqa]').tap({timeout:6000});
    await tab418.waitForFunction(()=>App.section==='plans',null,{timeout:6000});
    await accueil418.tap({timeout:6000});
    await tab418.locator('[data-quality360-inline] .sl-book').first().waitFor({timeout:6000});
  };
  await retour418();
  await tab418.waitForTimeout(1100);
  assert.equal(await tab418.locator('[data-quality360-inline] .sl-cabinet').count(),1);
  // Reproduire le défaut : le bandeau persiste mais le service intégré n'a plus de surface.
  await tab418.locator('.st-service-focus').first().evaluate(e=>e.style.display='none');
  assert.ok(await accueil418.isVisible());
  await livre418.waitFor({timeout:6000});
  await livre418.tap();
  assert.equal(await livre418.getAttribute('aria-pressed'),'true');
  assert.equal(await tab418.locator('.sl-cabinet').count(),1);
  await tab418.screenshot({path:screenshots+'/tablette-418.png'});
  await retour418();
  await accueil418.tap(); await accueil418.tap();
  await livre418.waitFor({timeout:6000});
  assert.equal(await tab418.locator('.st-qa').count(),1);
  await tab418.context().close();
  const directorV6 = await authorizeV6(accounts[2]);
  const directorPanel = directorV6.locator('[data-quality360-inline] > .qv6');
  await directorPanel.locator('.q-frame:empty').waitFor();
  await directorPanel.getByRole('heading', { name: 'Indicateurs de supervision', exact: true }).waitFor();
  assert.equal(await directorPanel.getByRole('heading', { name: 'Avancement par lot', exact: true }).count(), 0);
  assert.equal(await directorV6.locator('.st-qa').count(), 1);
  for (const name of ['Principale', 'Plans', 'Suivi technique'])
    await directorV6.locator('.st-qa').getByRole('button', { name, exact: true }).waitFor();
  await directorV6.screenshot({ path: screenshots + '/q360-v6-direction.png' });
  assert.equal(await directorV6.locator('.topbar .q-brand-title').textContent(), 'SITETEAM');
  await navigateQuality(directorV6, 'direction');
  await directorPanel.getByRole('heading', { name: 'Direction Qualité', exact: true }).waitFor();
  await directorPanel.getByRole('button', { name: 'Terrain', exact: true }).click();
  const terrainCard = directorPanel.locator('.q-member-card').filter({ hasText: 'Technicien 01' }).first();
  await terrainCard.getByRole('button', { name: 'Profil', exact: true }).click();
  assert.equal(await terrainCard.getByRole('button', { name: 'Profil', exact: true }).getAttribute('aria-expanded'), 'true');
  await terrainCard.locator('.q-member-details').waitFor({ state: 'visible' });
  await directorV6.screenshot({ path: screenshots + '/q360-premium-terrain.png' });
  await directorPanel.getByRole('button', { name: '‹ Retour', exact: true }).click();
  await navigateQuality(directorV6, 'admin');
  await directorPanel.getByRole('heading', { name: 'Pôle administratif', exact: true }).waitFor();
  await directorV6.screenshot({ path: screenshots + '/q360-premium-administratif.png' });
  await directorPanel.getByRole('button', { name: '‹ Retour', exact: true }).click();

  const directorBar = directorV6.locator('.st-qa');
  await directorBar.getByRole('button', { name: 'Principale', exact: true }).click({ button: 'right' });
  await choose(directorV6, 'Retirer ce raccourci');
  assert.equal(await directorBar.getByRole('button', { name: 'Principale', exact: true }).count(), 0);
  await directorBar.getByRole('button', { name: 'Plans', exact: true }).click({ button: 'right' });
  await choose(directorV6, 'Ajouter un raccourci');
  await directorV6.locator('.sheet select[name=k]').selectOption('qhome');
  await choose(directorV6, 'Ajouter');
  await directorBar.getByRole('button', { name: 'Principale', exact: true }).waitFor();
  assert.equal(await directorV6.evaluate(() => localStorage.getItem('qa.hid')), null);
  await navigateQuality(directorV6, 'technical');
  const registry = directorPanel.getByRole('region', { name: 'Registre des contrôles autorisés', exact: true });
  const individualControl = registry.getByText('Ouvrage de supervision Graphite', { exact: true });
  await individualControl.waitFor();
  assert.match(await individualControl.locator('..').innerText(), /zone-01[\s\S]*Nominatif[\s\S]*Technicien 01/);
  await directorPanel.getByRole('searchbox', { name: 'Rechercher dans les contrôles' }).fill('Voile Z02');
  assert.equal(await registry.getByText('Voile Z02', { exact: true }).count(), 0);
  await directorPanel.getByRole('searchbox', { name: 'Rechercher dans les contrôles' }).clear();
  await env.withSecurityRulesDisabled(ctx => ctx.firestore()
    .doc(`companies/${companyId}/projects/${projectId}/qualityReceptionScopes/${accounts[0].uid}`)
    .update({ reviewerUid: '' }));
  await directorPanel.getByRole('button', { name: 'Exporter les résultats (Excel)', exact: true }).click();
  await directorPanel.getByText(/Les contrôles ou les droits ont changé/).waitFor();
  await registry.waitFor({ state: 'detached' });

  await directorPanel.getByRole('button', { name: 'Suivi décoffrage', exact: true }).click();
  const decoffrage = directorV6.locator('.fullpage').filter({ has: directorV6.getByRole('heading', { name: 'Suivi décoffrage' }) });
  await decoffrage.waitFor();
  await decoffrage.screenshot({ path: screenshots + '/q360-v6-decoffrage.png' });
  await decoffrage.locator('[data-a=x]').click();
  await directorPanel.getByRole('button', { name: '‹ Retour', exact: true }).click();
  await navigateQuality(directorV6, 'administrative');
  const projection = directorPanel.getByRole('region', { name: 'Contrôles Terrain partagés' });
  await projection.getByText('Poutre PK 01', { exact: true }).waitFor();
  assert.match(await projection.innerText(), /PK 1\+250\s+—\s+2026-12-01\s+Bétonnage\s+Bétonné\s+B30/);
  assert.equal(await projection.getByText('Dalle Z01', { exact: true }).count(), 0, 'La projection partagée ne lit aucun tableau nominatif');
  await directorPanel.getByText('Filtres avancés', { exact: true }).click();
  await directorPanel.getByLabel('Périmètre', { exact: true }).selectOption('PK 5+500');
  await directorPanel.getByLabel('Au', { exact: true }).fill('2026-11-02');
  await directorPanel.getByRole('button', { name: 'Appliquer', exact: true }).click();
  await projection.getByText('Ouvrage au-delà de la première page', { exact: true }).waitFor();
  assert.equal(await projection.getByText('Poutre PK 01', { exact: true }).count(), 0);
  await directorPanel.getByText('1 / 43 contrôles partagés', { exact: true }).waitFor();
  const downloadAdministrative = directorV6.waitForEvent('download');
  await directorPanel.getByRole('button', { name: 'Exporter les résultats (Excel)', exact: true }).click();
  const administrativeFile = await downloadAdministrative;
  assert.equal(administrativeFile.suggestedFilename(), 'Suivi_administratif.xlsx');
  assert.equal((await readFile(await administrativeFile.path())).subarray(0, 2).toString(), 'PK');
  const administrativeZip = fflate.unzipSync(await readFile(await administrativeFile.path()));
  const administrativeXml = Object.values(administrativeZip).map(bytes => fflate.strFromU8(bytes)).join('');
  assert.match(administrativeXml, /Ouvrage au-delà de la première page/);
  assert.doesNotMatch(administrativeXml, /Poutre PK 01/);
  await directorV6.screenshot({ path: screenshots + '/q360-v6-suivi-administratif.png' });
  sharedDay.rows[0].element = 'Poutre PK actualisée';
  await writeShared(false);
  await directorPanel.getByRole('button', { name: '‹ Retour', exact: true }).click();
  await navigateQuality(directorV6, 'administrative');
  await projection.getByText('Poutre PK actualisée', { exact: true }).waitFor();
  assert.equal(await projection.getByText('Poutre PK 01', { exact: true }).count(), 0, 'Les modifications Terrain sont relues au serveur');
  await writeShared(true);
  await directorPanel.getByRole('button', { name: 'Exporter les résultats (Excel)', exact: true }).click();
  await directorPanel.getByText(/Les contrôles ou les droits ont changé/).waitFor();
  await directorPanel.getByRole('button', { name: '‹ Retour', exact: true }).click();
  await navigateQuality(directorV6, 'laboratory');
  const sample = directorPanel.locator('details').filter({ hasText: 'Laboratoire fictif' });
  await sample.locator('summary').click();
  await sample.getByText('2026-03-01 · 12.5 cm', { exact: true }).waitFor();
  await sample.getByText('2026-03-08 · 16 MPa', { exact: true }).waitFor();
  await sample.getByText('2026-03-29 · En retard', { exact: true }).waitFor();
  assert.equal(await sample.getByText(/conforme/i).count(), 0);
  await directorV6.screenshot({ path: screenshots + '/q360-v6-laboratoire.png' });
  await directorPanel.getByRole('button', { name: '‹ Retour', exact: true }).click();
  await navigateQuality(directorV6, 'library');
  await directorPanel.getByRole('heading', { name: 'Bibliothèque générale', exact: true }).waitFor();
  await directorV6.screenshot({ path: screenshots + '/q360-v6-bibliotheque.png' });
  await directorPanel.getByRole('button', { name: /^Classement des documents/ }).click();
  await directorV6.waitForFunction(() => App.section === 'docq' && App.docView === 'type');
  // Application Shell unique : après une page historique (Classement), le menu Crystal Cyan reste le seul menu et toutes ses destinations répondent.
  await directorV6.locator('.topbar [data-a=drawer]').click();
  await directorV6.locator('.drawer.q-premium-drawer .q-drawer-menu').waitFor();
  const shellPages = await directorV6.locator('.q-drawer-menu [data-quality-page]').evaluateAll(n => n.map(b => b.dataset.qualityPage));
  assert.ok(shellPages.length >= 8, 'Menu persistant : destinations ' + shellPages.join(','));
  assert.equal(await directorV6.locator('.drawer:not(.q-premium-drawer)').count(), 0, 'Aucun ancien menu Chantier');
  await directorV6.locator('.q-drawer-x').click();
  await directorV6.locator('.drawer.q-premium-drawer').waitFor({ state: 'detached' });
  for (const target of shellPages) {
    if (target === 'memberships') continue;   // ouvre une feuille de gestion, vérifiée ailleurs
    await navigateQuality(directorV6, target);
    if (target === 'histo' || target === 'settings') {
      // pages historiques : le menu Crystal Cyan doit rester le même à la page suivante (menu persistant)
      await directorV6.waitForFunction(page => App.section === page, target);
      await directorV6.locator('.topbar [data-a=drawer]').click();
      await directorV6.locator('.drawer.q-premium-drawer .q-drawer-menu').waitFor();
      await directorV6.locator('.q-drawer-x').click();
      await directorV6.locator('.drawer.q-premium-drawer').waitFor({ state: 'detached' });
      continue;
    }
    await directorV6.locator('[data-quality360-inline]').waitFor();
    await directorV6.waitForFunction(() => !/Chargement/.test(document.querySelector('[data-quality360-inline]')?.innerText || ''), null, { timeout: 15000 }).catch(() => {});
    const lost = await directorV6.locator('[data-quality360-inline]').innerText();
    assert.ok(!/Fonction indisponible/.test(lost), 'Destination indisponible : ' + target + ' — ' + lost.replace(/\s+/g, ' ').slice(0, 400));
  }
  await directorV6.context().close();

  const memberV6 = await authorizeV6(accounts[0]);
  const memberPanel = memberV6.locator('[data-quality360-inline] > .qv6');
  await memberPanel.locator('.q-frame:empty').waitFor();
  await memberV6.locator('.topbar [data-a=drawer]').click();
  assert.equal(await memberV6.locator('.q-drawer-menu [data-quality-page=direction], .q-drawer-menu [data-quality-page=memberships]').count(), 0);
  await memberV6.locator('.q-drawer-menu [data-quality-page=team]').click();
  await memberV6.locator('.drawer.q-premium-drawer').waitFor({ state: 'detached' });
  assert.equal(await memberV6.locator('.st-qa').count(), 1, 'Bandeau commun au collaborateur');
  await memberV6.locator('.st-qa').getByRole('button', { name: 'Principale', exact: true }).waitFor();
  const permittedBar = await memberV6.locator('.st-qa').evaluate(bar => [...bar.querySelectorAll('button[data-a]')]
    .map(b => b.dataset.a).filter(k => ['reception','maquette','models3d','avancement','planning','plansqa'].includes(k))
    .every(k => Team.canSection(k === 'plansqa' ? 'plans' : k)));
  assert.equal(permittedBar, true, 'Les raccourcis communs ne donnent aucun droit supplémentaire');
  await memberPanel.locator('.q-member-card').filter({ hasText: 'Technicien 01' }).waitFor();
  assert.equal(await memberPanel.locator('.q-member-card').filter({ hasText: 'Technicien 02' }).count(), 0, 'Pas de bureau hors affectation');
  await memberPanel.getByRole('button', { name: /Mon bureau.*Technicien 01/ }).click();
  await memberPanel.getByRole('button', { name: 'Suivi technique individuel', exact: true }).waitFor();
  await memberV6.screenshot({ path: screenshots + '/q360-v6-bureau-terrain.png' });
  await memberPanel.getByRole('button', { name: 'Suivi technique individuel', exact: true }).click();
  await memberV6.locator('.qr-panel .qr-reception').waitFor();
  assert.equal(await memberV6.locator('.qr-panel [data-qr-scope]').count(), 0);
  await memberV6.context().close();

  await env.withSecurityRulesDisabled(ctx => ctx.firestore().collection('companies').doc(companyId)
    .collection('members').doc(accounts[3].uid).update({ 'perms.files': 4, 'perms.finance': 1, 'perms.materiel': 1 }));
  const administratorV6 = await authorizeV6(accounts[3]);
  const administratorPanel = administratorV6.locator('[data-quality360-inline] > .qv6');
  await env.withSecurityRulesDisabled(ctx => ctx.firestore().doc(`companies/${companyId}/projects/${projectId}/m/projet/r/projects__${projectId}`)
    .update({ data: JSON.stringify({ ...project, lots: [{ id: 'lot-recette', name: 'Lot fictif' }], avNiveaux: [{ id: 'av-recette', name: 'RDC' }] }) }));
  await administratorV6.evaluate(() => DB.putRaw('links', { id: 'av-local-recette', projectId: App.project.id,
    kind: 'local', nivId: 'av-recette', lots: { 'lot-recette': { state: 'progress', pct: 42 } } }));
  await navigateQuality(administratorV6, 'home');
  await administratorPanel.getByRole('heading', { name: 'Avancement par lot', exact: true, includeHidden: true }).waitFor({ state: 'attached' });
  const measuredProgress = administratorPanel.getByRole('progressbar', { name: 'Lot fictif', includeHidden: true });
  await measuredProgress.waitFor({ state: 'attached' });
  assert.equal(await measuredProgress.evaluate(element => element.value), 42);
  await administratorV6.setViewportSize({ width: 1280, height: 900 });
  await administratorPanel.getByRole('heading', { name: 'Tableau de bord', exact: true }).waitFor();
  await administratorV6.screenshot({ path: screenshots + '/qualite-tableau-de-bord-1280.png' });
  await administratorV6.setViewportSize({ width: 390, height: 844 });
  await navigateQuality(administratorV6, 'memberships');
  const memberships = administratorV6.locator('.crystal-memberships');
  await memberships.getByRole('heading', { name: 'Memberships', exact: true }).waitFor();
  await memberships.getByText('Sièges occupés', { exact: true }).waitFor();
  await memberships.getByRole('button', { name: 'Journal des accès', exact: true }).waitFor();
  for (const tab of ['Membres', 'Invitations', 'Permissions', 'Abonnement'])
    await memberships.locator('.tm-tabs').getByRole('button', { name: tab, exact: true }).waitFor();
  await memberships.getByRole('button', { name: 'Actifs', exact: true }).click();
  assert.ok(await memberships.locator('[data-membership-row=active]:visible').count());
  assert.equal(await memberships.locator('[data-membership-row=suspended]:visible').count(), 0);
  await administratorV6.screenshot({ path: screenshots + '/crystal-memberships.png' });
  await memberships.locator('[data-a=x]').click();
  // 1.0.374 : raccourcis par service — communs (Maquette/Modèles 3D) présents dans Qualité ; Avancement et Planning sont propres au Service Travaux
  for (const name of ['Maquette 3D', 'Modèles 3D'])
    await administratorV6.locator('.st-qa').getByRole('button', { name, exact: true }).waitFor();
  for (const name of ['Avancement', 'Planning'])
    assert.equal(await administratorV6.locator('.st-qa').getByRole('button', { name, exact: true }).count(), 0, name + ' ne doit pas apparaître dans le Service Qualité');
  await navigateQuality(administratorV6, 'library');
  await administratorV6.locator('.topbar .q-service-mark').waitFor({ state: 'hidden' });
  await administratorPanel.getByRole('button', { name: /^Arborescence commune/ }).click();
  const libraryView = administratorPanel.getByRole('group', { name: 'Affichage de la bibliothèque' });
  await libraryView.getByRole('button', { name: 'Vue liste' }).waitFor();
  const folderActions = administratorPanel.getByRole('group', { name: 'Actions de la bibliothèque' });
  await folderActions.getByRole('button', { name: 'Créer un dossier partagé', exact: true }).waitFor();
  await folderActions.getByRole('button', { name: 'Créer une catégorie documentaire', exact: true }).waitFor();
  assert.match(await libraryView.evaluate(node => getComputedStyle(node.closest('.q-frame')).backgroundImage), /radial-gradient/);
  const folderSuggestions = administratorPanel.locator('.q-library-suggestions');
  await folderSuggestions.getByText('Dossiers à créer', { exact: true }).click();
  await folderSuggestions.getByRole('button', { name: /^Matériaux et agréments/ }).waitFor();
  await folderSuggestions.getByRole('button', { name: /^Cahiers du marché/ }).click();
  const folderName = administratorV6.locator('.sheet-bg [name=name]').last();
  assert.equal(await folderName.inputValue(), 'Cahiers du marché');
  await choose(administratorV6, 'Enregistrer');
  await administratorPanel.getByRole('button', { name: 'Cahiers du marché Dossier partagé', exact: true }).click();
  await administratorPanel.getByRole('heading', { name: 'Cahiers du marché', exact: true }).waitFor();
  await folderSuggestions.getByText('Dossiers à créer', { exact: true }).click();
  for (const name of ['CPS', 'CPC', 'CCTP', 'GRH'])
    await folderSuggestions.getByRole('button', { name: name + ' Créer ce dossier', exact: true }).waitFor();
  await folderSuggestions.getByRole('button', { name: 'CPC Créer ce dossier', exact: true }).click();
  assert.equal(await folderName.inputValue(), 'CPC');
  await choose(administratorV6, 'Enregistrer');
  await administratorPanel.getByRole('button', { name: 'CPC Dossier partagé', exact: true }).waitFor();
  await administratorPanel.getByRole('button', { name: 'Dossier parent', exact: true }).click();
  const expandCahiers = administratorPanel.getByRole('button', { name: 'Déplier Cahiers du marché', exact: true });
  await expandCahiers.click();
  await administratorPanel.getByRole('heading', { name: 'Racine partagée', exact: true }).waitFor();
  const cpc = administratorPanel.getByRole('button', { name: /^CPC Dossier partagé/ });
  await cpc.waitFor();
  await administratorPanel.getByRole('button', { name: 'Replier Cahiers du marché', exact: true }).click();
  await cpc.waitFor({ state: 'hidden' });
  assert.deepEqual(await administratorV6.evaluate(() => {
    const hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const parent = document.createElement('button'); parent.append(hit);
    const strip = document.querySelector('#swipeEdge');
    const saveHitTest = document.elementFromPoint;
    const delivered = [];
    parent.addEventListener('click', event => delivered.push(event.target === hit));
    try {
      document.elementFromPoint = () => hit;
      for (const type of ['pointerdown', 'pointerup']) strip.dispatchEvent(new PointerEvent(type, { clientX: 390, clientY: 120, pointerId: 4 }));
    } finally { document.elementFromPoint = saveHitTest; }
    return delivered;
  }), [true], 'Un toucher sur un SVG au bord droit déclenche le bouton parent');
  await administratorPanel.getByRole('button', { name: 'Créer un dossier partagé', exact: true }).click();
  await administratorV6.locator('.sheet-bg [name=name]').last().fill('Marchés recette');
  await choose(administratorV6, 'Enregistrer');
  const marketFolder = administratorPanel.getByRole('button', { name: /^Marchés recette/ });
  const marketIcon = marketFolder.locator('svg.ico');
  await marketIcon.waitFor();
  assert.equal(await marketIcon.locator('use').getAttribute('href'), '#q360-v3-folder');
  assert.equal(await administratorPanel.locator('#q-fold-front stop').first().evaluate(node => getComputedStyle(node).stopColor), 'rgb(114, 233, 250)');
  await administratorV6.screenshot({ path: screenshots + '/q360-premium-dossiers.png' });
  await marketFolder.click();
  await administratorPanel.getByRole('button', { name: 'Créer un dossier partagé', exact: true }).click();
  await administratorV6.locator('.sheet-bg [name=name]').last().fill('CPS recette');
  await choose(administratorV6, 'Enregistrer');
  await administratorPanel.getByRole('button', { name: /^CPS recette/ }).click();
  await administratorPanel.getByRole('button', { name: 'Renommer le dossier partagé', exact: true }).click();
  await administratorV6.locator('.sheet-bg [name=name]').last().fill('Pièces contractuelles');
  await choose(administratorV6, 'Enregistrer');
  await administratorPanel.getByRole('heading', { name: 'Pièces contractuelles', exact: true }).waitFor();
  await administratorPanel.getByRole('button', { name: 'Classer un fichier GED existant', exact: true }).click();
  await choose(administratorV6, 'PV fictif du jour.pdf');
  await administratorPanel.getByRole('button', { name: /^PV fictif du jour.pdf/ }).waitFor();
  const libraryFilter = administratorPanel.getByRole('searchbox', { name: 'Rechercher dans ce dossier', exact: true });
  await libraryFilter.fill('introuvable');
  await administratorPanel.getByText('Aucun résultat dans les éléments affichés.', { exact: true }).waitFor();
  assert.equal(await administratorPanel.getByRole('button', { name: /^PV fictif du jour.pdf/ }).count(), 0);
  await libraryFilter.fill('FÍCTIF');
  await administratorPanel.getByRole('button', { name: /^PV fictif du jour.pdf/ }).waitFor();
  await libraryFilter.clear();
  await administratorV6.screenshot({ path: screenshots + '/q360-v6-bibliotheque-commune.png' });
  await administratorPanel.getByRole('button', { name: 'Mettre le lien à la corbeille', exact: true }).click();
  await administratorV6.locator('.sheet-bg [name=reason]').last().fill('Reclassement de recette');
  await choose(administratorV6, 'Enregistrer');
  await administratorPanel.getByText('Corbeille des liens (1)', { exact: true }).click();
  await administratorPanel.getByRole('button', { name: 'Restaurer le lien', exact: true }).click();
  await administratorV6.locator('.sheet-bg [name=reason]').last().fill('Classement restauré');
  await choose(administratorV6, 'Enregistrer');
  await administratorPanel.getByRole('button', { name: /^PV fictif du jour.pdf/ }).waitFor();
  await administratorPanel.getByText('Historique du classement', { exact: true }).click();
  await administratorPanel.getByText(/Classement restauré/).waitFor();
  const downloadLibrary = administratorV6.waitForEvent('download');
  await administratorPanel.getByRole('button', { name: 'Exporter le bordereau du dossier (Excel)', exact: true }).click();
  const libraryFile = await downloadLibrary;
  assert.equal(libraryFile.suggestedFilename(), 'Bordereau_GED.xlsx');
  assert.equal((await readFile(await libraryFile.path())).subarray(0, 2).toString(), 'PK');
  await administratorPanel.getByRole('button', { name: 'Créer un dossier partagé', exact: true }).click();
  await administratorV6.locator('.sheet-bg [name=name]').last().fill('Destination de classement');
  await choose(administratorV6, 'Enregistrer');
  await administratorPanel.getByRole('button', { name: /^Destination de classement/ }).waitFor();
  await administratorPanel.getByRole('button', { name: 'Déplacer le lien GED', exact: true }).click();
  await choose(administratorV6, 'Marchés recette');
  await choose(administratorV6, 'Pièces contractuelles');
  await choose(administratorV6, 'Destination de classement');
  await choose(administratorV6, 'Utiliser ce dossier');
  await administratorPanel.getByText('Corbeille des liens (1)', { exact: true }).waitFor();
  await administratorPanel.getByRole('button', { name: 'Déplacer le dossier et ses sous-dossiers', exact: true }).click();
  await choose(administratorV6, 'Déplacer à la racine');
  await administratorPanel.getByText('Historique des déplacements du dossier', { exact: true }).waitFor();
  await administratorPanel.getByRole('button', { name: 'Dossier parent', exact: true }).click();
  await administratorPanel.getByRole('button', { name: /^Pièces contractuelles/ }).click();
  await administratorPanel.getByRole('button', { name: /^Destination de classement/ }).click();
  await administratorPanel.getByRole('button', { name: /^PV fictif du jour.pdf/ }).waitFor();
  await administratorPanel.getByRole('button', { name: '‹ Retour', exact: true }).click();
  await administratorPanel.getByRole('button', { name: '‹ Retour', exact: true }).click();
  await navigateQuality(administratorV6, 'spatial');
  await administratorPanel.getByRole('button', { name: 'Ajouter un niveau', exact: true }).click();
  const fillStructure = async (kind, name) => {
    await administratorV6.locator('.sheet-bg [name=kind]').last().fill(kind);
    await administratorV6.locator('.sheet-bg [name=name]').last().fill(name);
    await choose(administratorV6, 'Enregistrer');
  };
  await fillStructure('Tronçon', 'Tronçon de recette');
  await administratorPanel.getByRole('button', { name: /^Tronçon de recette/ }).click();
  await administratorPanel.getByRole('button', { name: 'Ajouter un niveau', exact: true }).click();
  await fillStructure('PK', 'PK 1+250');
  await administratorPanel.getByRole('button', { name: /^PK 1\+250/ }).waitFor();
  await administratorPanel.getByRole('button', { name: 'Organisation technique', exact: true }).click();
  await administratorPanel.getByRole('button', { name: 'Ajouter un niveau', exact: true }).click();
  await fillStructure('Lot', 'Couche de forme');
  await administratorPanel.getByRole('button', { name: /^Couche de forme/ }).waitFor();
  assert.equal(await administratorPanel.getByRole('button', { name: /^Tronçon de recette/ }).count(), 0);
  await administratorV6.screenshot({ path: screenshots + '/q360-v6-structure.png' });
  await administratorPanel.getByRole('button', { name: 'Organisation spatiale', exact: true }).click();
  await administratorPanel.getByRole('button', { name: /^Tronçon de recette/ }).click();
  await administratorPanel.getByRole('button', { name: /^PK 1\+250/ }).click();
  await administratorPanel.getByRole('button', { name: /^Affectation et ouvrages/ }).click();
  await administratorPanel.getByRole('button', { name: 'Affecter un titulaire', exact: true }).click();
  await administratorV6.locator('.sheet-bg [name=holder]').last().selectOption(accounts[0].uid);
  await administratorV6.locator('.sheet-bg [name=reason]').last().fill('Attribution initiale');
  await choose(administratorV6, 'Appliquer');
  await administratorPanel.getByText('Technicien 01', { exact: true }).waitFor();
  await administratorPanel.getByRole('button', { name: 'Créer une fiche ouvrage' }).click();
  await administratorV6.locator('.sheet-bg [name=ref]').last().fill(' P01 ');
  await administratorV6.locator('.sheet-bg [name=name]').last().fill('Pile de recette');
  await choose(administratorV6, 'Enregistrer');
  const workCard = administratorPanel.locator('details').filter({ hasText: 'P01 · Pile de recette' });
  await workCard.locator(':scope > summary').click();
  const stableIdentity = await workCard.getByText(/^Identifiant : w_/).innerText();
  await workCard.getByRole('button', { name: 'Pièces et visas' }).click();
  await choose(administratorV6, 'Laboratoire 28 j');
  await administratorPanel.getByRole('button', { name: 'Associer une pièce du projet' }).click();
  await choose(administratorV6, 'PV fictif du jour.pdf');
  await administratorPanel.getByText('PV fictif du jour.pdf · Reçu', { exact: true }).waitFor();
  await administratorV6.screenshot({ path: screenshots + '/q360-v6-pieces-ouvrage.png' });
  await administratorPanel.getByRole('button', { name: 'Retour à la fiche ouvrage' }).click();
  await administratorPanel.getByText('Matrice des pièces et des visas', { exact: true }).click();
  await administratorPanel.getByRole('button', { name: '1 reçu(s)', exact: true }).waitFor();
  const matrixDownload = administratorV6.waitForEvent('download');
  await administratorPanel.getByRole('button', { name: 'Exporter la matrice (Excel)', exact: true }).click();
  const matrixFile = await matrixDownload;
  assert.equal(matrixFile.suggestedFilename(), 'Matrice_justificatifs_Qualite.xlsx');
  assert.equal((await readFile(await matrixFile.path())).subarray(0, 2).toString(), 'PK');
  await administratorV6.screenshot({ path: screenshots + '/q360-v6-matrice-ouvrage.png' });
  await administratorPanel.getByRole('button', { name: '1 reçu(s)', exact: true }).click();
  await administratorPanel.getByText('PV fictif du jour.pdf · Reçu', { exact: true }).waitFor();
  await administratorPanel.getByRole('button', { name: 'Retour à la fiche ouvrage' }).click();
  // Un même PV référencé par deux ouvrages, sans recréer le lien déjà existant.
  await administratorPanel.getByRole('button', { name: 'Créer une fiche ouvrage' }).click();
  await administratorV6.locator('.sheet-bg [name=ref]').last().fill('P02');
  await administratorV6.locator('.sheet-bg [name=name]').last().fill('Deuxième pile');
  await choose(administratorV6, 'Enregistrer');
  const secondCard = administratorPanel.locator('details').filter({ hasText: 'P02 · Deuxième pile' });
  await secondCard.locator(':scope > summary').waitFor();
  await administratorPanel.getByRole('button', { name: 'Associer un PV à plusieurs ouvrages' }).click();
  await administratorV6.locator('.sheet-bg [name=kind]').last().selectOption('lab-28');
  await choose(administratorV6, 'Enregistrer');
  await choose(administratorV6, 'PV fictif du jour.pdf');
  await administratorPanel.getByText('PV associé aux deux ouvrages.', { exact: true }).waitFor();
  await administratorPanel.getByText('Matrice des pièces et des visas', { exact: true }).click();
  const matrixRows = administratorPanel.locator('table tbody tr');
  await matrixRows.filter({ hasText: 'P01 · Pile de recette' }).getByRole('button', { name: '1 reçu(s)', exact: true }).waitFor();
  await matrixRows.filter({ hasText: 'P02 · Deuxième pile' }).getByRole('button', { name: '1 reçu(s)', exact: true }).waitFor();
  await matrixRows.filter({ hasText: 'P02 · Deuxième pile' }).getByRole('button', { name: '1 reçu(s)', exact: true }).click();
  await administratorPanel.getByText('PV fictif du jour.pdf · Reçu', { exact: true }).waitFor();
  await administratorPanel.getByRole('button', { name: 'Retour à la fiche ouvrage' }).click();
  await administratorPanel.getByRole('button', { name: 'Transférer ou laisser vacant' }).click();
  await administratorV6.locator('.sheet-bg [name=holder]').last().selectOption(accounts[1].uid);
  await administratorV6.locator('.sheet-bg [name=reason]').last().fill('Passation PK');
  await choose(administratorV6, 'Appliquer');
  await administratorPanel.getByText('Technicien 02', { exact: true }).waitFor();
  await workCard.locator(':scope > summary').click();
  assert.equal(await workCard.getByText(/^Identifiant : w_/).innerText(), stableIdentity);
  await administratorV6.screenshot({ path: screenshots + '/q360-v6-passation-ouvrage.png' });
  const precheck = workCard.locator(':scope > details').filter({ has: administratorV6.getByText('Préparer le récolement de cet ouvrage', { exact: true }) });
  await precheck.locator(':scope > summary').click();
  await precheck.getByRole('checkbox', { name: 'Laboratoire 28 j', exact: true }).check();
  await precheck.getByText('0/1 rubriques documentaires satisfaites sur cette lecture.', { exact: true }).waitFor();
  const preDownload = administratorV6.waitForEvent('download');
  await precheck.getByRole('button', { name: 'Exporter le pré-contrôle (Excel)', exact: true }).click();
  const preFile = await preDownload;
  assert.equal(preFile.suggestedFilename(), 'Precontrole_recolement.xlsx');
  assert.equal((await readFile(await preFile.path())).subarray(0, 2).toString(), 'PK');
  await administratorV6.screenshot({ path: screenshots + '/q360-v6-precontrole-recolement.png' });
  await precheck.getByRole('button', { name: 'Enregistrer les exigences', exact: true }).click();
  await administratorV6.locator('.sheet-bg [name=reason]').last().fill('Exigences du marché de recette');
  await choose(administratorV6, 'Enregistrer');
  await precheck.getByText('Brouillon · Révision 1', { exact: true }).waitFor();
  assert.equal(await precheck.getByRole('checkbox', { name: 'Laboratoire 28 j', exact: true }).isChecked(), true);
  await precheck.getByRole('button', { name: 'Demander une revue documentaire', exact: true }).click();
  await administratorV6.locator('.sheet-bg [name=reason]').last().fill('Demande prématurée');
  await choose(administratorV6, 'Enregistrer');
  await precheck.getByText('Action refusée : droits, révision ou pièces à vérifier.', { exact: true }).waitFor();
  await precheck.getByText('Brouillon · Révision 1', { exact: true }).waitFor();
  // La préparation refusée ne permet aucun téléchargement de pièces non acceptées.
  assert.equal(await precheck.getByRole('button', { name: 'ZIP des pièces acceptées', exact: true }).count(), 0);
  const workId = stableIdentity.replace('Identifiant : ', '');
  // Fixture de recette : le visa d'un autre acteur est simulé dans l'émulateur, jamais en production.
  await env.withSecurityRulesDisabled(async ctx => {
    const ref = ctx.firestore().collection('companies').doc(companyId).collection('projects').doc(projectId);
    const nodes = await ref.collection('qualityStructure').where('name', '==', 'PK 1+250').get();
    assert.equal(nodes.size, 1);
    await ref.collection('qualityMandates').doc(nodes.docs[0].id).collection('works').doc(workId)
      .collection('evidence').doc('lab-28__qv-pv-test').update({
        state: 'accepte', revision: 2, event: { state: 'accepte', by: accounts[2].uid, at: new Date(), reason: 'Visa fictif de recette' },
      });
  });
  await administratorV6.evaluate(async () => {
    if (!window.PDFLib) await loadScript('lib/pdf-lib.min.js');
    const pdf = await PDFLib.PDFDocument.create();
    pdf.addPage([300, 400]);
    const blob = new Blob([await pdf.save()], { type: 'application/pdf' });
    await DB.putRaw('files', { id: 'qv-pv-test', projectId: App.project.id, updatedAt: 42,
      name: 'PV fictif du jour.pdf', mime: 'application/pdf', blob });
    window.dispatchEvent(new Event('online'));
  });
  await workCard.locator(':scope > summary').click();
  await precheck.locator(':scope > summary').click();
  await precheck.getByText('1/1 rubriques documentaires satisfaites sur cette lecture.', { exact: true }).waitFor();
  for (const [label, extension, signature] of [['ZIP des pièces acceptées', 'zip', 'PK'], ['PDF assemblé (pièces PDF uniquement)', 'pdf', '%PDF-']]) {
    const download = administratorV6.waitForEvent('download');
    await precheck.getByRole('button', { name: label, exact: true }).click();
    const file = await download;
    assert.equal(file.suggestedFilename(), 'Preparation_recolement_non_validee.' + extension);
    assert.equal((await readFile(await file.path())).subarray(0, signature.length).toString(), signature);
  }
  await precheck.getByRole('button', { name: 'Demander une revue documentaire', exact: true }).click();
  await administratorV6.locator('.sheet-bg [name=reason]').last().fill('Soumission documentaire de recette');
  await choose(administratorV6, 'Enregistrer');
  await precheck.getByText('Demande de revue · Révision 2', { exact: true }).waitFor();
  assert.equal(await precheck.getByRole('button', { name: 'Attester les pièces sur le serveur', exact: true }).count(), 0);
  assert.equal(await precheck.getByRole('button', { name: 'Retourner pour correction', exact: true }).count(), 0);
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    const project = db.collection('companies').doc(companyId).collection('projects').doc(projectId);
    const nodes = await project.collection('qualityStructure').where('name', '==', 'PK 1+250').get();
    assert.equal(nodes.size, 1);
    const work = project.collection('qualityMandates').doc(nodes.docs[0].id).collection('works').doc(workId);
    const draft = work.collection('recolement').doc('current');
    const previous = (await draft.get()).data();
    const event = { at: new Date(), by: accounts[2].uid, state: 'atteste-documentaire',
      reason: 'Contrôle des pièces de recette', requirements: previous.requirements };
    const batch = db.batch();
    batch.update(draft, { revision: 3, state: event.state, event, history: [...previous.history, previous.event] });
    batch.set(work.collection('recolementAttestations').doc('a_3'), {
      at: event.at, by: event.by, dossierRevision: 3, evidence: [{ kind: 'lab-28', fileRevision: 42 }],
    });
    await batch.commit();
  });
  await administratorV6.evaluate(() => window.dispatchEvent(new Event('online')));
  await workCard.locator(':scope > summary').click();
  await precheck.locator(':scope > summary').click();
  await precheck.getByText('Pièces contrôlées par le serveur · Révision 3', { exact: true }).waitFor();
  await precheck.getByText('Révisions attestées', { exact: true }).click();
  await precheck.getByText('1 pièce(s) · Révisions GED : 42', { exact: true }).waitFor();
  await administratorV6.screenshot({ path: screenshots + '/q360-v6-attestation-documentaire.png' });
  await administratorPanel.getByRole('button', { name: '‹ Retour', exact: true }).click();
  await administratorPanel.getByRole('button', { name: '‹ Retour', exact: true }).click();
  await navigateQuality(administratorV6, 'recolement');
  await administratorPanel.getByRole('button', { name: 'Ouvrir les décomptes du projet', exact: true }).click();
  await administratorV6.locator('.gs-tabs [data-tab=dec].on').waitFor();
  assert.equal(await administratorV6.evaluate(() => App.section), 'gestion');
  await administratorV6.context().close();
  console.log('Qualité V6 : navigation par rôle, bureau terrain, structure, passation, fiche ouvrage et pièces vérifiés.');
} finally {
  await browser.close();
  await env.cleanup();
}
