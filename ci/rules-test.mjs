// Test des règles Firestore unifiées (SiteTeam + licences de l'application Chantier) contre l'émulateur.
// Lancé par .github/workflows/st-test.yml (branche siteteam-ci). Résultat : ci-out/rules-test.txt
import fs from 'fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';

const O = 'ci-out'; fs.mkdirSync(O, { recursive: true });
const out = []; let fails = 0;
const log = (s) => { console.log(s); out.push(s); };
async function t(name, fn) {
  try { await fn(); log('OK   ' + name); } catch (e) { fails++; log('FAIL ' + name + ' :: ' + (e && e.message ? e.message.split('\n')[0] : e)); }
}

const env = await initializeTestEnvironment({
  projectId: 'siteteam',
  firestore: { rules: fs.readFileSync('ci/firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  storage: { rules: fs.readFileSync('ci/storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
});
await env.clearFirestore();

const OWNER = { uid: 'owner1', email: 'abdessamad.daga94@gmail.com' };
const OTHER = { uid: 'other1', email: 'quelquun@test.ma' };
const owner = env.authenticatedContext(OWNER.uid, { email: OWNER.email }).firestore();
const other = env.authenticatedContext(OTHER.uid, { email: OTHER.email }).firestore();
const anon = env.unauthenticatedContext().firestore();

// données de départ (règles désactivées)
await env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore();
  await db.collection('licences').doc('CH-ACTIVE01').set({ ownerUid: OWNER.uid, status: 'active', name: 'Ami', device: null });
  await db.collection('licences').doc('CH-USED0001').set({ ownerUid: OWNER.uid, status: 'active', name: 'Ami 2', device: { id: 'tel-A', model: 'X' } });
  await db.collection('licences').doc('CH-OFF00001').set({ ownerUid: OWNER.uid, status: 'disabled', name: 'Ami 3' });
  await db.collection('licences').doc('CH-ACTIVE01').collection('suivi').doc('projects__p1').set({ store: 'projects', updatedAt: 1 });
  await db.collection('companies').doc('c1').set({ name: 'BTP', ownerUid: 'x' });
  await db.collection('companies').doc('c1').collection('members').doc('m1').set({ name: 'Membre 1', admin: false, perms: {}, allProjects: false, projects: [] });
  await db.collection('companies').doc('c1').collection('members').doc('m2').set({ name: 'Membre 2', admin: false, perms: {}, allProjects: false, projects: [] });
  await db.collection('shares').doc('SHARE001').set({ cid: 'c1', pid: 'p1', used: true, usedBy: 'ext1', ops: { view: true, comment: true }, responses: [{ byName: 'Admin', text: 'Bonjour', at: 1 }] });
  await db.collection('shares').doc('SHARE002').set({ cid: 'c1', pid: 'p1', used: true, usedBy: 'ext1', ops: { view: true, comment: false }, responses: [] });
});

// --- téléphone activé par code (sans compte Firebase)
await t('code : lecture de la licence sans compte', () => assertSucceeds(anon.collection('licences').doc('CH-ACTIVE01').get()));
await t('code : activation (device, accepted, lastSeen, version)', () => assertSucceeds(anon.collection('licences').doc('CH-ACTIVE01').update({ device: { id: 'tel-1', model: 'M' }, accepted: true, lastSeen: 1, version: '1.0.123' })));
await t('code : vérification périodique (même téléphone)', () => assertSucceeds(anon.collection('licences').doc('CH-USED0001').update({ lastSeen: 2, version: '1.0.123', device: { id: 'tel-A', model: 'X' } })));
await t('code : REFUS de prendre une licence déjà liée à un autre téléphone', () => assertFails(anon.collection('licences').doc('CH-USED0001').update({ device: { id: 'tel-B', model: 'Y' }, lastSeen: 3 })));
await t('code : REFUS de se réactiver soi-même (status)', () => assertFails(anon.collection('licences').doc('CH-OFF00001').update({ status: 'active' })));
await t('code : REFUS de changer ses fonctions', () => assertFails(anon.collection('licences').doc('CH-ACTIVE01').update({ features: { all: true } })));
await t('code : envoi du suivi (licence active)', () => assertSucceeds(anon.collection('licences').doc('CH-ACTIVE01').collection('suivi').doc('tasks__t1').set({ store: 'tasks', updatedAt: 5 })));
await t('code : REFUS d\'envoi du suivi (licence suspendue)', () => assertFails(anon.collection('licences').doc('CH-OFF00001').collection('suivi').doc('tasks__t1').set({ store: 'tasks' })));
await t('code : REFUS de lire le suivi', () => assertFails(anon.collection('licences').doc('CH-ACTIVE01').collection('suivi').get()));
await t('sans compte : REFUS de lister toutes les licences', () => assertFails(anon.collection('licences').get()));
await t('sans compte : REFUS de créer une licence', () => assertFails(anon.collection('licences').doc('CH-NEW00001').set({ ownerUid: 'x', status: 'active' })));

// --- propriétaire
await t('propriétaire : créer une licence', () => assertSucceeds(owner.collection('licences').doc('CH-NEW00002').set({ ownerUid: OWNER.uid, status: 'active', name: 'Nouveau' })));
await t('propriétaire : lister ses licences', () => assertSucceeds(owner.collection('licences').where('ownerUid', '==', OWNER.uid).get()));
await t('propriétaire : suspendre / modifier', () => assertSucceeds(owner.collection('licences').doc('CH-ACTIVE01').update({ status: 'disabled', features: { a: 1 } })));
await t('propriétaire : lire le suivi', () => assertSucceeds(owner.collection('licences').doc('CH-ACTIVE01').collection('suivi').get()));
await t('propriétaire : supprimer le suivi puis la licence', async () => {
  await assertSucceeds(owner.collection('licences').doc('CH-ACTIVE01').collection('suivi').doc('projects__p1').delete());
  await assertSucceeds(owner.collection('licences').doc('CH-NEW00002').delete());
});

// --- autre compte connecté (ex. utilisateur SiteTeam)
await t('autre compte : REFUS de créer une licence', () => assertFails(other.collection('licences').doc('CH-NEW00003').set({ ownerUid: OTHER.uid, status: 'active' })));
await t('autre compte : REFUS de lister les licences du propriétaire', () => assertFails(other.collection('licences').where('ownerUid', '==', OWNER.uid).get()));
await t('autre compte : REFUS de modifier une licence', () => assertFails(other.collection('licences').doc('CH-USED0001').update({ status: 'revoked' })));
await t('autre compte : REFUS de lire le suivi', () => assertFails(other.collection('licences').doc('CH-USED0001').collection('suivi').get()));

// --- SiteTeam reste protégé
await t('sans compte : REFUS de lire une entreprise SiteTeam', () => assertFails(anon.collection('companies').doc('c1').get()));
await t('autre compte : REFUS de lire une entreprise SiteTeam dont il n\'est pas membre', () => assertFails(other.collection('companies').doc('c1').get()));
await t('Super Admin (propriétaire) : lecture d\'une organisation', () => assertSucceeds(owner.collection('companies').doc('c1').get()));

// --- suppression de compte : un membre peut retirer sa propre appartenance, pas celle d'un autre
const m1 = env.authenticatedContext('m1', { email: 'm1@test.ma' }).firestore();
await t('membre : REFUS de supprimer un autre membre', () => assertFails(m1.collection('companies').doc('c1').collection('members').doc('m2').delete()));
await t('membre : supprimer sa propre appartenance (suppression de compte)', () => assertSucceeds(m1.collection('companies').doc('c1').collection('members').doc('m1').delete()));

// --- partage externe : le destinataire ajoute une réponse, sans effacer les précédentes
const ext = env.authenticatedContext('ext1', { email: 'ext@test.ma' }).firestore();
const R0 = { byName: 'Admin', text: 'Bonjour', at: 1 };
await t('partage : ajouter une réponse', () => assertSucceeds(ext.collection('shares').doc('SHARE001').update({ responses: [R0, { byName: 'BET', text: 'Vu', at: 2 }] })));
await t('partage : REFUS d\'effacer l\'historique des réponses', () => assertFails(ext.collection('shares').doc('SHARE001').update({ responses: [{ byName: 'BET', text: 'remplacé', at: 3 }] })));
await t('partage : REFUS de modifier une réponse existante', () => assertFails(ext.collection('shares').doc('SHARE001').update({ responses: [{ byName: 'Admin', text: 'modifié', at: 1 }, { byName: 'BET', text: 'Vu', at: 2 }, { byName: 'BET', text: 'x', at: 4 }] })));
await t('partage : REFUS de répondre si « répondre » n\'est pas autorisé', () => assertFails(ext.collection('shares').doc('SHARE002').update({ responses: [{ byName: 'BET', text: 'x', at: 2 }] })));
await t('partage : REFUS de changer le périmètre', () => assertFails(ext.collection('shares').doc('SHARE001').update({ scope: 'tout le projet' })));

// --- v1.0.14 : codes d'accès par une personne autorisée, expiration, pack verrouillé, config Super Admin
const ALL4 = { projet: 4, plans: 4, reserves: 4, reception: 4, photos: 4, forms: 4, rapports: 4, constats: 4, calc: 4, equipe: 4, files: 4, topo: 4, centrale: 4, materiel: 4, pointage: 4, hse: 4, finance: 4 };
const CHEF = { projet: 2, plans: 2, reserves: 3, reception: 2, photos: 2, forms: 2, rapports: 2, constats: 2, calc: 1, equipe: 3, files: 2, topo: 0, centrale: 0, materiel: 0, pointage: 2, hse: 1, finance: 0 };
await env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore(), co = db.collection('companies').doc('c2');
  await co.set({ name: 'Business SARL', ownerUid: 'adm2', plan: 'business', planStatus: 'essai' });
  await co.collection('members').doc('adm2').set({ name: 'Admin', admin: true, perms: ALL4, allProjects: true, projects: [] });
  await co.collection('members').doc('chef2').set({ name: 'Chef', admin: false, perms: CHEF, allProjects: false, projects: ['p1'] });
  await co.collection('members').doc('low2').set({ name: 'Ouvrier', admin: false, perms: { ...CHEF, equipe: 2 }, allProjects: false, projects: ['p1'] });
  await co.collection('members').doc('del2').set({ name: 'Chef délégué', admin: false, canInvite: true, perms: { ...CHEF, equipe: 2 }, allProjects: false, projects: ['p1'] });
  const base = { cid: 'c2', role: 'chefequipe', service: 'travaux', perms: { projet: 1 }, admin: false, allProjects: false, projects: [], used: false };
  await db.collection('invites').doc('EXPIRED1').set({ ...base, expiresAt: new Date(Date.now() - 864e5) });
  await db.collection('invites').doc('LIVE0001').set({ ...base, expiresAt: new Date(Date.now() + 864e5) });
  await db.collection('invites').doc('LIVE0002').set({ ...base, expiresAt: new Date(Date.now() + 864e5) });
  await db.collection('invites').doc('LIVE0003').set({ ...base, expiresAt: new Date(Date.now() + 864e5) });
  await db.collection('invites').doc('DENY0001').set({ ...base, deny: ['maquette', 'models3d'], node: 'n-lina', expiresAt: new Date(Date.now() + 864e5) });
  await db.collection('invites').doc('OLDNOEXP').set({ ...base });
});
const adm2 = env.authenticatedContext('adm2', { email: 'adm2@test.ma' }).firestore();
const chef2 = env.authenticatedContext('chef2', { email: 'chef2@test.ma' }).firestore();
const low2 = env.authenticatedContext('low2', { email: 'low2@test.ma' }).firestore();
const del2 = env.authenticatedContext('del2', { email: 'del2@test.ma' }).firestore();
const inv = (who, extra) => ({ cid: 'c2', companyName: 'Business SARL', name: 'X', role: 'chefequipe', service: 'travaux', perms: { projet: 1, reserves: 2, equipe: 1 }, admin: false, allProjects: false, projects: ['p1'], used: false, needsApproval: true, createdBy: who, ...extra });
await t('code : personne autorisée (Équipe = Valider) crée un code dans ses droits', () => assertSucceeds(chef2.collection('invites').doc('CHEFOK01').set(inv('chef2'))));
await t('code : REFUS d\'un code sans approbation créé par un non-administrateur', () => assertFails(chef2.collection('invites').doc('CHEFKO09').set(inv('chef2', { needsApproval: false }))));
await t('code : REFUS de donner plus de droits que les siens', () => assertFails(chef2.collection('invites').doc('CHEFKO01').set(inv('chef2', { perms: { projet: 4 } }))));
await t('code : REFUS de créer un administrateur', () => assertFails(chef2.collection('invites').doc('CHEFKO02').set(inv('chef2', { admin: true }))));
// v1.0.35 : partage de codes délégué par un administrateur (canInvite), toujours avec approbation et dans les droits du délégué
await t('code délégué : membre autorisé (canInvite) crée un code avec approbation', () => assertSucceeds(del2.collection('invites').doc('DELOK001').set(inv('del2', { managerUid: 'del2' }))));
await t('code délégué : REFUS sans approbation', () => assertFails(del2.collection('invites').doc('DELKO001').set(inv('del2', { needsApproval: false }))));
await t('code délégué : REFUS de dépasser ses droits', () => assertFails(del2.collection('invites').doc('DELKO002').set(inv('del2', { perms: { projet: 4 } }))));
await t('code délégué : REFUS de s\'accorder soi-même le partage', () => assertFails(low2.collection('companies').doc('c2').collection('members').doc('low2').update({ canInvite: true })));
await t('code délégué : REFUS pour un membre sans délégation', () => assertFails(low2.collection('invites').doc('LOWKO001').set(inv('low2'))));
await t('code : REFUS de donner un projet qu\'on n\'a pas', () => assertFails(chef2.collection('invites').doc('CHEFKO03').set(inv('chef2', { projects: ['p9'] }))));
await t('code : REFUS de donner « tous les projets » sans les avoir', () => assertFails(chef2.collection('invites').doc('CHEFKO04').set(inv('chef2', { allProjects: true, projects: [] }))));
await t('code : REFUS de clés de droits inconnues', () => assertFails(chef2.collection('invites').doc('CHEFKO05').set(inv('chef2', { perms: { projet: 1, superpouvoir: 1 } }))));
await t('code : REFUS si « Équipe » < Valider', () => assertFails(low2.collection('invites').doc('LOWKO001').set(inv('low2'))));
await t('code : REFUS de signer au nom d\'un autre (createdBy)', () => assertFails(chef2.collection('invites').doc('CHEFKO06').set(inv('adm2'))));
await t('code : l\'administrateur donne tous les droits', () => assertSucceeds(adm2.collection('invites').doc('ADMOK001').set(inv('adm2', { perms: ALL4, admin: true, allProjects: true, projects: [] }))));
await t('code : la personne autorisée liste ses propres codes', () => assertSucceeds(chef2.collection('invites').where('cid', '==', 'c2').where('createdBy', '==', 'chef2').get()));
await t('code : REFUS de lister les codes des autres', () => assertFails(chef2.collection('invites').where('cid', '==', 'c2').get()));
await t('code : supprimer son propre code', () => assertSucceeds(chef2.collection('invites').doc('CHEFOK01').delete()));
const nu = (uid) => env.authenticatedContext(uid, { email: uid + '@test.ma' }).firestore();
// v1.0.394 (exigence modifiée) : l'adhésion et le marquage « utilisé par moi » du code partent dans le même lot atomique
const memberOnly = (uid, code) => nu(uid).collection('companies').doc('c2').collection('members').doc(uid).set({ name: uid, role: 'chefequipe', perms: { projet: 1 }, admin: false, allProjects: false, projects: [], invite: code });
const join = (uid, code) => { const f = nu(uid), b = f.batch(); b.set(f.collection('companies').doc('c2').collection('members').doc(uid), { name: uid, role: 'chefequipe', perms: { projet: 1 }, admin: false, allProjects: false, projects: [], invite: code }); b.update(f.collection('invites').doc(code), { used: true, usedBy: uid, usedAt: 1 }); return b.commit(); };
await t('rejoindre : REFUS avec un code expiré', () => assertFails(join('newA', 'EXPIRED1')));
await t('rejoindre : REFUS d\'adhérer sans marquer le code dans le même lot', () => assertFails(memberOnly('newB0', 'LIVE0001')));
await t('rejoindre : code valide', () => assertSucceeds(join('newB', 'LIVE0001')));
// v1.0.395 : sections refusées par l'invitation (Plans oui, Maquette non) recopiées à l'adhésion ; aucune clé imprévue
const joinX = (uid, code, extra) => { const f = nu(uid), b = f.batch(); b.set(f.collection('companies').doc('c2').collection('members').doc(uid), { name: uid, role: 'chefequipe', perms: { projet: 1 }, admin: false, allProjects: false, projects: [], invite: code, ...extra }); b.update(f.collection('invites').doc(code), { used: true, usedBy: uid, usedAt: 1 }); return b.commit(); };
await t('rejoindre : REFUS d\'ignorer la Maquette refusée par l\'invitation', () => assertFails(joinX('lina0', 'DENY0001', {})));
await t('rejoindre : REFUS d\'ajouter une clé non prévue (ex. canInvite)', () => assertFails(joinX('lina1', 'DENY0001', { deny: ['maquette', 'models3d'], canInvite: true })));
await t('rejoindre : invitation avec Maquette refusée → membre avec la même restriction', () => assertSucceeds(joinX('lina', 'DENY0001', { deny: ['maquette', 'models3d'] })));
await t('accès : le membre ne lève pas lui-même sa restriction', () => assertFails(nu('lina').collection('companies').doc('c2').collection('members').doc('lina').update({ deny: [] })));
await t('rejoindre : REFUS de réutiliser un code déjà utilisé', () => assertFails(join('newB2', 'LIVE0001')));
await t('rejoindre : REFUS de marquer le code au nom d\'un autre', async () => { const f = nu('newB3'), b = f.batch(); b.set(f.collection('companies').doc('c2').collection('members').doc('newB3'), { name: 'x', role: 'chefequipe', perms: { projet: 1 }, admin: false, allProjects: false, projects: [], invite: 'LIVE0003' }); b.update(f.collection('invites').doc('LIVE0003'), { used: true, usedBy: 'newB4', usedAt: 1 }); await assertFails(b.commit()); });
await t('rejoindre : deux personnes valident le même code en même temps → une seule entre', async () => {
  const r = await Promise.allSettled([join('race1', 'LIVE0002'), join('race2', 'LIVE0002')]), okN = r.filter(x => x.status === 'fulfilled').length;
  let inv = {}; await env.withSecurityRulesDisabled(async c => { inv = (await c.firestore().collection('invites').doc('LIVE0002').get()).data() || {}; });
  if (okN !== 1 || !['race1', 'race2'].includes(inv.usedBy)) throw new Error('acceptées : ' + okN + ', usedBy ' + inv.usedBy);
});
await t('rejoindre : ancien code sans date d\'expiration accepté', () => assertSucceeds(join('newC', 'OLDNOEXP')));
await t('code expiré : REFUS de le marquer utilisé', () => assertFails(nu('newA').collection('invites').doc('EXPIRED1').update({ used: true, usedBy: 'newA', usedAt: 1 })));
await t('pack : REFUS que l\'admin change son pack', () => assertFails(adm2.collection('companies').doc('c2').update({ plan: 'enterprise' })));
await t('pack : REFUS que l\'admin change le statut du pack', () => assertFails(adm2.collection('companies').doc('c2').update({ planStatus: 'actif' })));
await t('pack : l\'admin change le nom / type / services', () => assertSucceeds(adm2.collection('companies').doc('c2').update({ name: 'Business SA', orgType: 'bet', services: ['direction'] })));
await t('Super Admin : changer le pack d\'une organisation', () => assertSucceeds(owner.collection('companies').doc('c2').update({ plan: 'enterprise', planStatus: 'actif' })));
await t('Super Admin : lister les organisations', () => assertSucceeds(owner.collection('companies').get()));
await t('autre compte : REFUS de lister les organisations', () => assertFails(other.collection('companies').get()));
await t('config : tout compte connecté lit les packs', () => assertSucceeds(other.collection('config').doc('plans').get()));
await t('config : REFUS d\'écriture (non Super Admin)', () => assertFails(adm2.collection('config').doc('plans').set({ basic: { users: 999 } })));
await t('config : le Super Admin modifie les packs', () => assertSucceeds(owner.collection('config').doc('plans').set({ basic: { users: 5 } }, { merge: true })));
await t('config : REFUS de lecture sans compte', () => assertFails(anon.collection('config').doc('plans').get()));
await t('création : REFUS de créer une organisation déjà « actif » (payé)', () => assertFails(nu('newE').collection('companies').doc('c4').set({ name: 'X', ownerUid: 'newE', plan: 'enterprise', planStatus: 'actif' })));
await t('pack : REFUS que l\'admin prolonge son essai', () => assertFails(adm2.collection('companies').doc('c2').update({ trialEndsAt: new Date(Date.now() + 99 * 864e5) })));
await t('création : une organisation avec type et services', () => assertSucceeds(nu('newD').collection('companies').doc('c3').set({ name: 'Labo', ownerUid: 'newD', plan: 'basic', planStatus: 'essai', kind: 'org', orgType: 'labo', services: ['direction', 'labo'] })));

// --- v1.0.17 : révocation, demandes avec approbation, collaborateurs d'un espace personnel Pro
const ALL0 = Object.fromEntries(Object.keys(ALL4).map(k => [k, 0]));
await env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore();
  const base = { cid: 'c2', role: 'chefequipe', service: 'travaux', perms: { projet: 1 }, admin: false, allProjects: false, projects: [], used: false };
  await db.collection('invites').doc('REVOKED1').set({ ...base, status: 'revoque' });
  await db.collection('invites').doc('APPRV001').set({ ...base, needsApproval: true, expiresAt: new Date(Date.now() + 864e5) });
  await db.collection('companies').doc('pro1').set({ name: 'Espace de Hamid', ownerUid: 'own3', plan: 'pro', planStatus: 'essai', kind: 'perso' });
  await db.collection('companies').doc('pro1').collection('members').doc('own3').set({ name: 'Hamid', admin: true, perms: ALL4, allProjects: true, projects: [], role: 'proprietaire' });
  await db.collection('companies').doc('bas1').set({ name: 'Espace de Karim', ownerUid: 'own4', plan: 'basic', planStatus: 'gratuit', kind: 'perso' });
  await db.collection('companies').doc('bas1').collection('members').doc('own4').set({ name: 'Karim', admin: true, perms: ALL4, allProjects: true, projects: [], role: 'proprietaire' });
});
await t('révoquer : le créateur révoque son propre code', async () => { await assertSucceeds(chef2.collection('invites').doc('CHEFRV01').set(inv('chef2'))); await assertSucceeds(chef2.collection('invites').doc('CHEFRV01').update({ status: 'revoque', revokedAt: 1 })); });
await t('révoquer : REFUS par un autre membre', async () => { await assertSucceeds(chef2.collection('invites').doc('CHEFRV02').set(inv('chef2'))); await assertFails(low2.collection('invites').doc('CHEFRV02').update({ status: 'revoque', revokedAt: 1 })); });
await t('rejoindre : REFUS avec un code révoqué', () => assertFails(join('newG', 'REVOKED1')));
await t('approbation : REFUS d\'entrer directement avec un code « avec approbation »', () => assertFails(join('newF', 'APPRV001')));
const nf = nu('newF');
await t('approbation : déposer sa demande', () => assertSucceeds(nf.collection('companies').doc('c2').collection('requests').doc('newF').set({ code: 'APPRV001', status: 'attente', name: 'F' })));
await t('approbation : REFUS de s\'accepter soi-même', () => assertFails(nf.collection('companies').doc('c2').collection('requests').doc('newF').update({ status: 'acceptee' })));
await t('approbation : REFUS d\'une demande « acceptée » dès la création', () => assertFails(nu('newH').collection('companies').doc('c2').collection('requests').doc('newH').set({ code: 'APPRV001', status: 'acceptee' })));
await t('approbation : l\'administrateur accepte', () => assertSucceeds(adm2.collection('companies').doc('c2').collection('requests').doc('newF').update({ status: 'acceptee' })));
await t('approbation : l\'administrateur crée le membre', () => assertSucceeds(adm2.collection('companies').doc('c2').collection('members').doc('newF').set({ name: 'F', role: 'chefequipe', perms: { projet: 1 }, admin: false, allProjects: false, projects: [] })));
const own3 = env.authenticatedContext('own3', { email: 'own3@test.ma' }).firestore(), own4 = env.authenticatedContext('own4', { email: 'own4@test.ma' }).firestore();
const col = (who, cid, extra) => ({ cid, role: 'collaborateur', service: 'perso', perms: { ...ALL0, projet: 1, reserves: 2, photos: 2 }, admin: false, allProjects: false, projects: ['pp1'], used: false, status: 'valide', needsApproval: false, createdBy: who, ...extra });
await t('collaborateur (Pro) : code sur un projet, au plus Modifier', () => assertSucceeds(own3.collection('invites').doc('COLLOK01').set(col('own3', 'pro1'))));
await t('collaborateur : REFUS du niveau Valider', () => assertFails(own3.collection('invites').doc('COLLKO01').set(col('own3', 'pro1', { perms: { ...ALL0, reserves: 3 } }))));
await t('collaborateur : REFUS de deux projets', () => assertFails(own3.collection('invites').doc('COLLKO02').set(col('own3', 'pro1', { projects: ['pp1', 'pp2'] }))));
await t('collaborateur : REFUS de tous les projets', () => assertFails(own3.collection('invites').doc('COLLKO03').set(col('own3', 'pro1', { allProjects: true, projects: [] }))));
await t('collaborateur : REFUS d\'un administrateur', () => assertFails(own3.collection('invites').doc('COLLKO04').set(col('own3', 'pro1', { admin: true }))));
await t('collaborateur : REFUS d\'un autre poste qu\'« collaborateur »', () => assertFails(own3.collection('invites').doc('COLLKO05').set(col('own3', 'pro1', { role: 'conducteur' }))));
await t('collaborateur : REFUS en pack Basic', () => assertFails(own4.collection('invites').doc('COLLKO06').set(col('own4', 'bas1'))));

// --- v1.0.18 : service Qualité — délégation en cascade, postes, validation des PV
const Q = (f, e) => ({ ...ALL0, projet: 2, forms: f, equipe: e, files: 2 });
await env.withSecurityRulesDisabled(async (c) => {
  const co = c.firestore().collection('companies').doc('c5');
  await co.set({ name: 'Qualité SA', ownerUid: 'adq', plan: 'enterprise', planStatus: 'essai' });
  const M = (uid, d) => co.collection('members').doc(uid).set({ name: uid, admin: false, allProjects: false, projects: ['p5'], ...d });
  await M('adq', { admin: true, perms: ALL4, allProjects: true, projects: [] });
  await M('dq', { role: 'dirqualite', perms: Q(4, 4) });
  await M('rq', { role: 'respqualite', perms: Q(3, 3), managerUid: 'dq' });
  await M('rq2', { role: 'respqualite', perms: Q(3, 3), managerUid: 'dq' });
  await M('tq', { role: 'techqualite', perms: Q(2, 1), managerUid: 'rq' });
});
const [adq, dq, rq, rq2, tq] = ['adq', 'dq', 'rq', 'rq2', 'tq'].map(nu);
const pv = (db, id) => db.collection('companies').doc('c5').collection('projects').doc('p5').collection('m').doc('forms').collection('r').doc(id);
const mb = (db, uid) => db.collection('companies').doc('c5').collection('members').doc(uid);
const F0 = { t: 'PV béton', aut: 'tq', vst: 'brouillon' };
await t('PV : le technicien crée un brouillon', () => assertSucceeds(pv(tq, 'pv1').set(F0)));
await t('PV : le technicien soumet', () => assertSucceeds(pv(tq, 'pv1').set({ ...F0, vst: 'soumis' })));
await t('PV : REFUS que l\'auteur valide son propre PV', () => assertFails(pv(tq, 'pv1').set({ ...F0, vst: 'valide', vby: 'tq' })));
await t('PV : REFUS de créer un PV déjà validé', () => assertFails(pv(tq, 'pv9').set({ ...F0, vst: 'valide', vby: 'tq' })));
await t('PV : REFUS de validation par un responsable qui n\'est pas le sien', () => assertFails(pv(rq2, 'pv1').set({ ...F0, vst: 'valide', vby: 'rq2' })));
await t('PV : le responsable direct valide', () => assertSucceeds(pv(rq, 'pv1').set({ ...F0, vst: 'valide', vby: 'rq' })));
await t('PV validé : REFUS de modification par l\'auteur', () => assertFails(pv(tq, 'pv1').set({ ...F0, vst: 'valide', vby: 'rq', t: 'modifié' })));
await t('PV validé : REFUS de le remettre en brouillon par l\'auteur', () => assertFails(pv(tq, 'pv1').set({ ...F0, vst: 'brouillon' })));
await t('PV : REFUS de changer l\'auteur', () => assertFails(pv(rq2, 'pv1').set({ ...F0, aut: 'rq2', vst: 'valide', vby: 'rq' })));
await t('PV : le responsable direct refuse (motif)', async () => { await assertSucceeds(pv(tq, 'pv2').set({ ...F0, vst: 'soumis' })); await assertSucceeds(pv(rq, 'pv2').set({ ...F0, vst: 'refuse', vby: 'rq', vmotif: 'Photos manquantes' })); });
await t('PV refusé : l\'auteur corrige et resoumet', () => assertSucceeds(pv(tq, 'pv2').set({ ...F0, vst: 'soumis', vmotif: 'Photos manquantes' })));
await t('PV : le Directeur qualité (Administrer) valide', () => assertSucceeds(pv(dq, 'pv2').set({ ...F0, vst: 'valide', vby: 'dq' })));
await t('PV : l\'administrateur valide', async () => { await assertSucceeds(pv(tq, 'pv3').set({ ...F0, vst: 'soumis' })); await assertSucceeds(pv(adq, 'pv3').set({ ...F0, vst: 'valide', vby: 'adq' })); });
await t('PV : REFUS de valider au nom d\'un autre (vby)', async () => { await assertSucceeds(pv(tq, 'pv4').set({ ...F0, vst: 'soumis' })); await assertFails(pv(rq, 'pv4').set({ ...F0, vst: 'valide', vby: 'dq' })); });
await t('délégation : le responsable ajuste les droits de son technicien (dans ses limites)', () => assertSucceeds(mb(rq, 'tq').update({ perms: Q(3, 1), missions: [{ t: 'Contrôle ferraillage', at: 1 }] })));
await t('délégation : REFUS de donner plus que ses propres droits', () => assertFails(mb(rq, 'tq').update({ perms: Q(4, 1) })));
await t('délégation : REFUS de nommer administrateur', () => assertFails(mb(rq, 'tq').update({ admin: true })));
await t('délégation : REFUS de changer le poste', () => assertFails(mb(rq, 'tq').update({ role: 'respqualite' })));
await t('délégation : REFUS de donner tous les projets', () => assertFails(mb(rq, 'tq').update({ allProjects: true })));
await t('délégation : REFUS par un responsable qui n\'est pas le sien', () => assertFails(mb(rq2, 'tq').update({ missions: [{ t: 'x', at: 1 }] })));
await t('délégation : REFUS de modifier ses propres droits', () => assertFails(mb(rq, 'rq').update({ perms: Q(4, 4) })));
await t('délégation : le directeur délègue à son responsable', () => assertSucceeds(mb(dq, 'rq').update({ missions: [{ t: 'Plan de contrôle lot GO', at: 1 }] })));
await t('postes : le Directeur qualité crée un poste', () => assertSucceeds(dq.collection('companies').doc('c5').collection('postes').doc('labq').set({ label: 'Laborantin', s: 'qualite', under: 'ingqualite' })));
await t('postes : l\'administrateur renomme un poste', () => assertSucceeds(adq.collection('companies').doc('c5').collection('postes').doc('techqualite').set({ label: 'Technicien contrôle' })));
await t('postes : REFUS par un technicien', () => assertFails(tq.collection('companies').doc('c5').collection('postes').doc('x').set({ label: 'X' })));
await t('postes : un membre lit les postes', () => assertSucceeds(tq.collection('companies').doc('c5').collection('postes').get()));

// --- v1.0.19 : projet multi-organisations (partenaires), groupement (JV), historique
const SRV = () => firebase.firestore.FieldValue.serverTimestamp();
await env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore(), A = db.collection('companies').doc('c6'), B = db.collection('companies').doc('c7');
  await A.set({ name: 'Entreprise Titulaire', ownerUid: 'own6', plan: 'enterprise', planStatus: 'essai' });
  await A.collection('members').doc('own6').set({ name: 'Own', admin: true, perms: ALL4, allProjects: true, projects: [] });
  await A.collection('members').doc('m6').set({ name: 'Cond', admin: false, perms: { ...ALL0, projet: 2, reserves: 2, equipe: 3 }, allProjects: true, projects: [] });
  await A.collection('projects').doc('p6').set({ name: 'Hôpital', by: 'own6' });
  await A.collection('projects').doc('p6').collection('m').doc('reserves').collection('r').doc('tasks__t1').set({ store: 'tasks', id: 't1', projectId: 'p6', data: '{}' });
  await A.collection('projects').doc('p6').collection('m').doc('finance').collection('r').doc('items__f1').set({ store: 'items', id: 'f1', projectId: 'p6', data: '{}' });
  await B.set({ name: 'BET Partenaire', ownerUid: 'pa7', plan: 'business', planStatus: 'essai', orgType: 'bet' });
  await B.collection('members').doc('pa7').set({ name: 'Admin BET', admin: true, perms: ALL4, allProjects: true, projects: [] });
  await B.collection('members').doc('pm7').set({ name: 'Ing BET', admin: false, perms: { ...ALL0, projet: 1, plans: 1, reserves: 2 }, allProjects: true, projects: [] });
  await B.collection('members').doc('px7').set({ name: 'Autre BET', admin: false, perms: { ...ALL0, projet: 1, reserves: 2 }, allProjects: false, projects: [] });
  await db.collection('companies').doc('c8').set({ name: 'Étrangère', ownerUid: 'ad8', plan: 'business', planStatus: 'essai' });
  await db.collection('companies').doc('c8').collection('members').doc('ad8').set({ name: 'Ad8', admin: true, perms: ALL4, allProjects: true, projects: [] });
  for (const [u, cid] of [['pa7', 'c7'], ['pm7', 'c7'], ['px7', 'c7'], ['ad8', 'c8'], ['own6', 'c6'], ['m6', 'c6']]) await db.collection('users').doc(u).set({ companyId: cid });
});
const [own6, m6, pa7, pm7, px7, ad8] = ['own6', 'm6', 'pa7', 'pm7', 'px7', 'ad8'].map(nu);
await t('Storage : un administrateur local ne modifie pas le service de son espace', () =>
  assertFails(own6.collection('companies').doc('c6').update({ svcKey: 'aut_0' })));
await t('Storage : un espace ordinaire ne peut pas être créé avec le service de son choix', () =>
  assertFails(own6.collection('companies').doc('newStorageScope').set({
    name: 'Espace fictif', ownerUid: 'own6', plan: 'basic', planStatus: 'gratuit', kind: 'org', svcKey: 'aut_0',
  })));
await t('Storage : les droits par service ne peuvent pas être écrits par le client', async () => {
  const project = own6.collection('companies').doc('c6').collection('projects').doc('p6');
  await assertFails(project.collection('storagePolicy').doc('default').set({ requireService: false }));
  const scope = project.collection('storageServices').doc('qualite');
  await assertFails(scope.set({ enabled: true }));
  await assertFails(scope.collection('members').doc('own6').set({ organizationId: 'c6', perms: { files: 4 } }));
});
const PM = { projet: 1, plans: 2, reserves: 2 };
const pinv = (who, code, extra) => who.collection('invites').doc(code).set({ kind: 'partner', cid: 'c6', pid: 'p6', pname: 'Hôpital', ownerName: 'Entreprise Titulaire', prole: 'bet', mods: PM, used: false, status: 'valide', createdBy: who === own6 ? 'own6' : who === m6 ? 'm6' : who === pa7 ? 'pa7' : 'pm7', expiresAt: new Date(Date.now() + 864e5), ...extra });
const P6 = (db) => db.collection('companies').doc('c6').collection('projects').doc('p6');
const part = (db, o, code, extra) => P6(db).collection('partners').doc(o).set({ orgName: 'X', role: 'bet', mods: PM, status: 'actif', code, ...extra });
await t('partenaire : l\'administrateur du titulaire crée un code partenaire', () => assertSucceeds(pinv(own6, 'PART0001')));
await t('partenaire : REFUS d\'un code au-delà de « Modifier »', () => assertFails(pinv(own6, 'PARTKO01', { mods: { projet: 1, plans: 3 } })));
await t('partenaire : REFUS d\'un code par un non-administrateur', () => assertFails(pinv(m6, 'PARTKO02')));
await t('partenaire : REFUS d\'utiliser un code partenaire pour devenir membre', () => assertFails(pm7.collection('companies').doc('c6').collection('members').doc('pm7').set({ name: 'x', role: 'bet', perms: PM, admin: false, allProjects: false, projects: [], invite: 'PART0001' })));
await t('partenaire : REFUS d\'accepter par un non-administrateur', () => assertFails(part(pm7, 'c7', 'PART0001')));
await t('partenaire : REFUS avec des accès modifiés', () => assertFails(part(pa7, 'c7', 'PART0001', { mods: { projet: 1, plans: 2, reserves: 2, finance: 2 } })));
await t('partenaire : l\'administrateur du partenaire accepte', async () => { await assertSucceeds(part(pa7, 'c7', 'PART0001')); await assertSucceeds(pa7.collection('companies').doc('c7').collection('shared').doc('p6').set({ cid: 'c6', name: 'Hôpital', mods: PM })); await assertSucceeds(pa7.collection('invites').doc('PART0001').update({ used: true, usedBy: 'pa7', usedAt: 1 })); });
await t('partenaire : REFUS de réutiliser le code', () => assertFails(part(ad8, 'c8', 'PART0001')));
const R6 = (db, mod, id) => P6(db).collection('m').doc(mod).collection('r').doc(id);
await t('partenaire : un membre lit le projet partagé', () => assertSucceeds(P6(pm7).get()));
await t('partenaire : un membre lit les réserves accordées', () => assertSucceeds(R6(pm7, 'reserves', 'tasks__t1').get()));
await t('partenaire : un membre ajoute une réserve', () => assertSucceeds(R6(pm7, 'reserves', 'tasks__t2').set({ store: 'tasks', id: 't2', projectId: 'p6', data: '{}' })));
await t('partenaire : REFUS au-delà de ses propres droits (plans : voir)', () => assertFails(R6(pm7, 'plans', 'plans__x').set({ store: 'plans', id: 'x', projectId: 'p6', data: '{}' })));
await t('partenaire : REFUS d\'un module non accordé (finance)', () => assertFails(R6(pm7, 'finance', 'items__f1').get()));
await t('partenaire : REFUS pour un membre sans ce projet', () => assertFails(R6(px7, 'reserves', 'tasks__t1').get()));
await t('partenaire : REFUS de lire l\'équipe du titulaire', () => assertFails(pm7.collection('companies').doc('c6').collection('members').get()));
await t('partenaire : REFUS de lire l\'organisation du titulaire', () => assertFails(pm7.collection('companies').doc('c6').get()));
await t('partenaire : REFUS pour une organisation étrangère', () => assertFails(R6(ad8, 'reserves', 'tasks__t1').get()));
await t('partenaire : REFUS de modifier ses propres accès', () => assertFails(P6(pm7).collection('partners').doc('c7').update({ mods: { ...PM, finance: 2 } })));
await t('partenaire : REFUS depuis un autre espace actif', async () => { await env.withSecurityRulesDisabled(c => c.firestore().collection('users').doc('pm7').set({ companyId: 'c8' })); await assertFails(R6(pm7, 'reserves', 'tasks__t1').get()); await env.withSecurityRulesDisabled(c => c.firestore().collection('users').doc('pm7').set({ companyId: 'c7' })); });
await t('historique : le partenaire ajoute une ligne', () => assertSucceeds(P6(pm7).collection('audit').doc('a1').set({ act: 'ajout', store: 'tasks', by: 'pm7', srv: SRV() })));
await t('historique : REFUS au nom d\'un autre', () => assertFails(P6(pm7).collection('audit').doc('a2').set({ act: 'ajout', by: 'own6', srv: SRV() })));
await t('historique : REFUS de modifier une ligne', () => assertFails(P6(own6).collection('audit').doc('a1').update({ act: 'suppr' })));
await t('historique : REFUS d\'effacer une ligne', () => assertFails(P6(own6).collection('audit').doc('a1').delete()));
await t('historique : le titulaire lit', () => assertSucceeds(P6(own6).collection('audit').get()));
await t('historique : REFUS pour une organisation étrangère', () => assertFails(P6(ad8).collection('audit').get()));
await t('titulaire : REFUS d\'accorder plus que « Modifier »', () => assertFails(P6(own6).collection('partners').doc('c7').update({ mods: { projet: 1, plans: 3 } })));
await t('titulaire : ajuste les accès du partenaire', () => assertSucceeds(P6(own6).collection('partners').doc('c7').update({ mods: { projet: 1, plans: 1, reserves: 2 } })));
await t('groupement : REFUS par un membre non administrateur', () => assertFails(P6(m6).update({ jv: { name: 'G', mand: 'c7' } })));
await t('groupement : l\'administrateur déclare le groupement et le mandataire', () => assertSucceeds(P6(own6).update({ jv: { name: 'Groupement Atlas', mand: 'c7' } })));
await t('groupement : le mandataire invite une organisation', () => assertSucceeds(pinv(pa7, 'PART0003', { prole: 'labo' })));
await t('groupement : REFUS par un membre du mandataire non administrateur', () => assertFails(pinv(pm7, 'PARTKO03')));
await t('titulaire : suspendre l\'accès du partenaire', () => assertSucceeds(P6(own6).collection('partners').doc('c7').update({ status: 'suspendu' })));
await t('partenaire suspendu : REFUS de lecture', () => assertFails(R6(pm7, 'reserves', 'tasks__t1').get()));
await t('partenaire : quitter le projet', () => assertSucceeds(P6(pa7).collection('partners').doc('c7').delete()));
await t('partenaire retiré : REFUS de lecture du projet', () => assertFails(P6(pm7).get()));

// --- v1.0.20 : fichiers partagés (Cloud Storage) — mêmes droits que les données, lus dans Firestore
const BK = 'gs://siteteam.firebasestorage.app';
await env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore();
  await db.collection('companies').doc('c6').collection('projects').doc('p6').collection('partners').doc('c7').set({ orgName: 'BET Partenaire', role: 'bet', mods: { projet: 1, plans: 1, files: 2 }, status: 'actif' });
  await db.collection('companies').doc('c7').collection('members').doc('pm7').update({ perms: { ...ALL0, projet: 1, plans: 1, reserves: 2, files: 2 } });
});
await t('Drive collectif : secret inaccessible au client, autres documents privés préservés', async () => {
  await env.withSecurityRulesDisabled(async context => {
    const docs = context.firestore().collection('companies').doc('c6').collection('private');
    await docs.doc('drive').set({ key: 'variable-fictive' });
    await docs.doc('settings').set({ enabled: true });
  });
  for (const db of [own6, nu('m6')]) {
    const docs = db.collection('companies').doc('c6').collection('private');
    await assertFails(docs.doc('drive').get());
    await assertFails(docs.doc('drive').set({ key: 'variable-fictive' }));
  }
  await assertSucceeds(own6.collection('companies').doc('c6').collection('private').doc('settings').get());
});
const stg = (uid) => (uid ? env.authenticatedContext(uid, { email: uid + '@test.ma' }) : env.unauthenticatedContext()).storage(BK);
const F6 = (uid, f) => stg(uid).ref(`companies/c6/projects/p6/files/${f}`);
const BYTES = new Uint8Array([37, 80, 68, 70, 45, 49]);
await t('fichiers : le titulaire envoie un plan', () => assertSucceeds(F6('own6', 'plan1').put(BYTES, { contentType: 'application/pdf' })));
await t('fichiers : une référence versionnée conserve les droits du projet', async () => {
  const id = 'vobj_' + '1'.repeat(32);
  await assertSucceeds(F6('own6', id).put(BYTES));
  await assertFails(F6('ad8', id).getMetadata());
  await assertSucceeds(F6('own6', id).getMetadata());
  await assertFails(F6('own6', id).put(new Uint8Array([1, 2, 3])));
  await assertFails(F6('pm7', id).put(new Uint8Array([1, 2, 3])));
  await assertFails(F6('own6', id).updateMetadata({ contentType: 'text/plain' }));
  const metadata = await F6('own6', id).getMetadata();
  if (metadata.size !== BYTES.byteLength) throw new Error('La version originale a changé');
  await assertSucceeds(F6('own6', id).delete());
});
await t('fichiers historiques : une mise à jour autorisée reste compatible', () =>
  assertSucceeds(F6('own6', 'plan1').updateMetadata({ contentType: 'application/pdf' })));
await t('fichiers : le titulaire lit le fichier', () => assertSucceeds(F6('own6', 'plan1').getMetadata()));
await t('fichiers : REFUS pour un membre sans droit fichiers', () => assertFails(F6('m6', 'plan1').getMetadata()));
await t('fichiers : REFUS d\'envoi sans droit fichiers', () => assertFails(F6('m6', 'x1').put(BYTES)));
await t('fichiers : le partenaire lit le fichier', () => assertSucceeds(F6('pm7', 'plan1').getMetadata()));
await t('fichiers : le partenaire envoie un fichier (Modifier)', () => assertSucceeds(F6('pm7', 'note1').put(BYTES, { contentType: 'application/pdf' })));
const updateFixture = (path, patch) => env.withSecurityRulesDisabled(ctx => ctx.firestore().doc(path).update(patch));
const expired = new Date(Date.now() - 864e5);
for (const [label, path, patch, restore] of [
  ['adhésion partenaire expirée', 'companies/c7/members/pm7', { until: expired }, { until: null }],
  ['espace titulaire expiré', 'companies/c6', { accessUntil: expired }, { accessUntil: null }],
]) {
  await t(`partenaire : accès révoqué dans Firestore et Storage — ${label}`, async () => {
    await updateFixture(path, patch);
    try {
      await assertFails(P6(pm7).get());
      await assertFails(F6('pm7', 'plan1').getMetadata());
      await assertFails(F6('pm7', 'note1').put(BYTES));
      const titularRead = F6('own6', 'plan1').getMetadata();
      await (path === 'companies/c6' ? assertFails(titularRead) : assertSucceeds(titularRead));
    } finally {
      await updateFixture(path, restore);
    }
    await assertSucceeds(P6(pm7).get());
    await assertSucceeds(F6('pm7', 'plan1').getMetadata());
  });
}
await t('partenaire : Firestore refuse une organisation partenaire suspendue', async () => {
  await updateFixture('companies/c7', { planStatus: 'suspendu' });
  try {
    await assertFails(P6(pm7).get());
  } finally {
    await updateFixture('companies/c7', { planStatus: 'essai' });
  }
  await assertSucceeds(P6(pm7).get());
});
await t('fichiers : REFUS pour un membre du partenaire sans ce projet', () => assertFails(F6('px7', 'plan1').getMetadata()));
await t('fichiers : REFUS pour une organisation étrangère', () => assertFails(F6('ad8', 'plan1').getMetadata()));
await t('fichiers : REFUS sans compte', () => assertFails(F6(null, 'plan1').getMetadata()));
await t('fichiers : REFUS d\'un fichier de plus de 50 Mo', () => assertFails(F6('own6', 'big1').put(new Uint8Array(51 * 1024 * 1024))));
await t('fichiers : REFUS en dehors des projets', () => assertFails(stg('own6').ref('autre/chemin.pdf').put(BYTES)));
await t('fichiers : le partenaire suspendu perd l\'accès', async () => { await env.withSecurityRulesDisabled(c => c.firestore().collection('companies').doc('c6').collection('projects').doc('p6').collection('partners').doc('c7').update({ status: 'suspendu' })); await assertFails(F6('pm7', 'plan1').getMetadata()); });
await t('fichiers : le titulaire supprime', () => assertSucceeds(F6('own6', 'plan1').delete()));

// --- v1.0.24 : panneau d'administration — packs fermés, comptes bloqués, organisations suspendues, erreurs, demandes, annonces
await env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore();
  await db.collection('users').doc('blk1').set({ companyId: 'c6', name: 'Bloqué' });
  await db.collection('companies').doc('c6').collection('members').doc('blk1').set({ name: 'Bloqué', admin: false, perms: { ...ALL0, projet: 2, reserves: 2 }, allProjects: true, projects: [] });
  await db.collection('companies').doc('c9').set({ name: 'Suspendue SA', ownerUid: 'own9', plan: 'business', planStatus: 'actif' });
  await db.collection('companies').doc('c9').collection('members').doc('own9').set({ name: 'Own9', admin: true, perms: ALL4, allProjects: true, projects: [] });
  await db.collection('companies').doc('c9').collection('projects').doc('p9').set({ name: 'Projet 9' });
  await db.collection('companies').doc('c9').collection('projects').doc('p9').collection('m').doc('reserves').collection('r').doc('tasks__a').set({ store: 'tasks', id: 'a', projectId: 'p9', data: '{}' });
});
const [blk1, own9, nw1, nw2] = ['blk1', 'own9', 'nw1', 'nw2'].map(nu);
const R6b = (db) => db.collection('companies').doc('c6').collection('projects').doc('p6').collection('m').doc('reserves').collection('r').doc('tasks__t1');
await t('compte : la personne modifie son profil', () => assertSucceeds(blk1.collection('users').doc('blk1').update({ name: 'Nouveau nom', lastSeen: SRV() })));
await t('compte : lecture des projets avant blocage', () => assertSucceeds(R6b(blk1).get()));
await t('blocage : REFUS qu\'une personne se bloque / débloque elle-même', () => assertFails(blk1.collection('users').doc('blk1').update({ blocked: false })));
await t('blocage : REFUS par un autre compte', () => assertFails(other.collection('users').doc('blk1').update({ blocked: true })));
await t('blocage : le Super Admin bloque le compte', () => assertSucceeds(owner.collection('users').doc('blk1').update({ blocked: true, blockedAt: SRV(), blockedWhy: 'test' })));
await t('blocage : le compte bloqué perd l\'accès aux projets', () => assertFails(R6b(blk1).get()));
await t('blocage : le compte bloqué perd l\'accès à l\'organisation', () => assertFails(blk1.collection('companies').doc('c6').get()));
await t('blocage : le profil ne peut pas être retiré par le compte bloqué', async () => {
  const profile = blk1.collection('users').doc('blk1');
  await assertFails(profile.delete());
  const kept = await assertSucceeds(profile.get());
  if (kept.data()?.blocked !== true) throw new Error('Le blocage doit rester enregistré');
  await assertFails(R6b(blk1).get());
});
await t('blocage : REFUS que le Super Admin change autre chose que le blocage', () => assertFails(owner.collection('users').doc('blk1').update({ companyId: 'c9' })));
await t('espace créé par le Super Admin : REFUS d\'ouvrir à quelqu\'un un espace qui n\'est pas le sien', () => assertFails(owner.collection('users').doc('blk1').update({ companyId: 'c9', workspaces: [] })));
await t('blocage : le Super Admin débloque', async () => { await assertSucceeds(owner.collection('users').doc('blk1').update({ blocked: false })); await assertSucceeds(R6b(blk1).get()); });
await t('profil : création par la personne (non bloqué)', () => assertSucceeds(nw1.collection('users').doc('nw1').set({ name: 'N1' })));
await t('suspension : avant, le propriétaire lit ses réserves', () => assertSucceeds(own9.collection('companies').doc('c9').collection('projects').doc('p9').collection('m').doc('reserves').collection('r').doc('tasks__a').get()));
await t('suspension : REFUS que l\'admin se suspende / réactive lui-même', () => assertFails(own9.collection('companies').doc('c9').update({ planStatus: 'actif', name: 'x' }).then(() => own9.collection('companies').doc('c9').update({ planStatus: 'gratuit' }))));
await t('suspension : le Super Admin suspend l\'organisation', () => assertSucceeds(owner.collection('companies').doc('c9').update({ planStatus: 'suspendu' })));
await t('suspension : REFUS de lecture des projets', () => assertFails(own9.collection('companies').doc('c9').collection('projects').doc('p9').collection('m').doc('reserves').collection('r').doc('tasks__a').get()));
await t('suspension : REFUS d\'écriture', () => assertFails(own9.collection('companies').doc('c9').collection('projects').doc('p9').collection('m').doc('reserves').collection('r').doc('tasks__b').set({ store: 'tasks', id: 'b', projectId: 'p9', data: '{}' })));
await t('suspension : l\'organisation reste lisible (message « suspendue »)', () => assertSucceeds(own9.collection('companies').doc('c9').get()));
await t('suspension : le Super Admin rétablit', async () => { await assertSucceeds(owner.collection('companies').doc('c9').update({ planStatus: 'actif' })); await assertSucceeds(own9.collection('companies').doc('c9').collection('projects').doc('p9').get()); });
const newCo = (db, id, uid, plan) => db.collection('companies').doc(id).set({ name: 'N', ownerUid: uid, plan, planStatus: 'essai', kind: 'org' });
await t('packs : création en Basic', () => assertSucceeds(newCo(nw1, 'cn1', 'nw1', 'basic')));
await t('packs : REFUS d\'un pack fermé (Business)', () => assertFails(newCo(nw2, 'cn2', 'nw2', 'business')));
await t('packs : le Super Admin crée avec n\'importe quel pack', () => assertSucceeds(newCo(owner, 'cn3', OWNER.uid, 'enterprise')));
await t('packs : le Super Admin ouvre Business au public', () => assertSucceeds(owner.collection('config').doc('plans').set({ business: { open: true } }, { merge: true })));
await t('packs : création en Business une fois ouvert', () => assertSucceeds(newCo(nw2, 'cn4', 'nw2', 'business')));
await t('packs : REFUS de Pro (toujours fermé)', () => assertFails(newCo(nw2, 'cn5', 'nw2', 'pro')));
await t('erreurs : un compte envoie une erreur', () => assertSucceeds(nw1.collection('errors').add({ uid: 'nw1', cid: '', msg: 'TypeError: x', src: 'app.js:1', stack: '', ver: '1.0.24', platform: 'web', at: SRV() })));
await t('erreurs : REFUS au nom d\'un autre', () => assertFails(nw1.collection('errors').add({ uid: 'nw2', msg: 'x', at: SRV() })));
await t('erreurs : REFUS de lecture par un compte', () => assertFails(nw1.collection('errors').get()));
await t('erreurs : le Super Admin lit', () => assertSucceeds(owner.collection('errors').get()));
await t('demandes : un compte demande un pack', () => assertSucceeds(nw1.collection('packRequests').doc('rq1').set({ uid: 'nw1', email: 'nw1@test.ma', plan: 'pro', status: 'attente' })));
await t('demandes : REFUS d\'une demande déjà « acceptée »', () => assertFails(nw1.collection('packRequests').doc('rq2').set({ uid: 'nw1', plan: 'pro', status: 'acceptee' })));
await t('demandes : la personne lit sa demande', () => assertSucceeds(nw1.collection('packRequests').doc('rq1').get()));
await t('demandes : REFUS qu\'elle l\'accepte elle-même', () => assertFails(nw1.collection('packRequests').doc('rq1').update({ status: 'acceptee' })));
await t('demandes : REFUS de lecture par un autre compte', () => assertFails(nw2.collection('packRequests').doc('rq1').get()));
await t('demandes : le Super Admin accepte', () => assertSucceeds(owner.collection('packRequests').doc('rq1').update({ status: 'acceptee' })));
await t('annonces : le Super Admin publie à tous et à une personne', async () => { await assertSucceeds(owner.collection('annonces').doc('an1').set({ target: 'all', title: 'T', text: 'x', at: SRV() })); await assertSucceeds(owner.collection('annonces').doc('an2').set({ target: 'nw1', title: 'T', text: 'perso', at: SRV() })); });
await t('annonces : un compte lit les annonces pour lui', () => assertSucceeds(nw1.collection('annonces').where('target', 'in', ['all', 'nw1']).get()));
await t('annonces : REFUS de lire l\'annonce d\'un autre', () => assertFails(nw2.collection('annonces').doc('an2').get()));
await t('annonces : REFUS de publier', () => assertFails(nw1.collection('annonces').add({ target: 'all', text: 'spam' })));
await t('annonces : organisation (membre lit)', async () => { await assertSucceeds(owner.collection('companies').doc('c9').collection('annonces').doc('a1').set({ target: 'c9', text: 'x', at: SRV() })); await assertSucceeds(own9.collection('companies').doc('c9').collection('annonces').get()); await assertFails(nw1.collection('companies').doc('c9').collection('annonces').get()); });
await t('panneau : le Super Admin liste comptes, membres et projets', async () => { await assertSucceeds(owner.collection('users').get()); await assertSucceeds(owner.collectionGroup('members').get()); await assertSucceeds(owner.collectionGroup('projects').get()); });
await t('panneau : REFUS pour un autre compte', async () => { await assertFails(other.collection('users').get()); await assertFails(other.collectionGroup('members').get()); });

// --- v1.0.27 : codes pack (le Super Admin ouvre un pack à une personne, sans demande)
const [nw3, nw4] = ['nw3', 'nw4'].map(nu);
const futur = (d) => new Date(Date.now() + d * 864e5);
await t('code pack : le Super Admin crée des codes', async () => {
  await assertSucceeds(owner.collection('packCodes').doc('PRO-TEST01').set({ plan: 'pro', days: 30, maxUses: 2, uses: 0, usedBy: [], status: 'valide', expiresAt: futur(30) }));
  await assertSucceeds(owner.collection('packCodes').doc('ENT-TEST01').set({ plan: 'enterprise', days: 0, maxUses: 1, uses: 0, usedBy: [], status: 'valide', expiresAt: null }));
  await assertSucceeds(owner.collection('packCodes').doc('BUS-REVOK1').set({ plan: 'business', days: 0, maxUses: 5, uses: 0, usedBy: [], status: 'revoque', expiresAt: null })); });
await t('code pack : REFUS de création par un compte', () => assertFails(nw3.collection('packCodes').doc('PRO-HACK01').set({ plan: 'pro', days: 0, maxUses: 99, uses: 0, usedBy: [], status: 'valide' })));
await t('code pack : REFUS de lister les codes', () => assertFails(nw3.collection('packCodes').get()));
await t('code pack : un compte lit un code précis', () => assertSucceeds(nw3.collection('packCodes').doc('PRO-TEST01').get()));
const useBatch = (db, id, uid, data, create = false) => {
  const batch = db.batch(), company = db.collection('companies').doc(id);
  if (create) batch.set(company, data);
  else batch.update(company, data);
  batch.update(db.collection('packCodes').doc(data.packCode), {
    uses: firebase.firestore.FieldValue.increment(1), usedBy: firebase.firestore.FieldValue.arrayUnion(uid),
    lastUsedAt: SRV(), lastUsedCid: id,
  });
  return batch.commit();
};
const coPayload = (uid, plan, code, extra) => ({ name: 'C', ownerUid: uid, plan, planStatus: 'essai', trialEndsAt: futur(30), kind: 'perso', packCode: code, ...extra });
const coCode = (db, id, uid, plan, code, extra) => useBatch(db, id, uid, coPayload(uid, plan, code, extra), true);
await t('code pack : REFUS d’activer sans consommation', () => assertFails(nw3.collection('companies').doc('ccSolo').set(coPayload('nw3', 'pro', 'PRO-TEST01'))));
await t('code pack : REFUS de consommer sans activer', () => assertFails(nw3.collection('packCodes').doc('PRO-TEST01').update({ uses: 1, usedBy: ['nw3'], lastUsedAt: SRV(), lastUsedCid: 'ccSolo' })));
await t('code pack : création et consommation atomiques', () => assertSucceeds(coCode(nw3, 'cc1', 'nw3', 'pro', 'PRO-TEST01')));
await t('code pack : une seule activation concurrente du code à usage unique', async () => {
  await owner.collection('packCodes').doc('PRO-RACE').set({ plan: 'pro', days: 0, maxUses: 1, uses: 0, usedBy: [], status: 'valide', expiresAt: futur(1) });
  const results = await Promise.allSettled([
    coCode(nw3, 'ccRace1', 'nw3', 'pro', 'PRO-RACE', { planStatus: 'actif' }),
    coCode(nw4, 'ccRace2', 'nw4', 'pro', 'PRO-RACE', { planStatus: 'actif' }),
  ]);
  if (results.filter(r => r.status === 'fulfilled').length !== 1) throw new Error('Une seule activation doit réussir');
});
await t('code pack : REFUS après expiration', async () => {
  await owner.collection('packCodes').doc('PRO-EXPIRED').set({ plan: 'pro', days: 0, maxUses: 1, uses: 0, usedBy: [], status: 'valide', expiresAt: futur(-1) });
  await assertFails(coCode(nw4, 'ccExpired', 'nw4', 'pro', 'PRO-EXPIRED', { planStatus: 'actif' }));
});
await t('code pack : REFUS de réutiliser son code', () => assertFails(coCode(nw3, 'cc2', 'nw3', 'pro', 'PRO-TEST01')));
await t('code pack : REFUS d\'une durée plus longue que le code', () => assertFails(coCode(nw4, 'cc3', 'nw4', 'pro', 'PRO-TEST01', { trialEndsAt: futur(120) })));
await t('code pack : REFUS d\'un autre pack que celui du code', () => assertFails(coCode(nw4, 'cc4', 'nw4', 'enterprise', 'PRO-TEST01')));
await t('code pack : REFUS d\'un code annulé', () => assertFails(coCode(nw4, 'cc5', 'nw4', 'business', 'BUS-REVOK1', { planStatus: 'actif' })));
await t('code pack : REFUS de remettre le compteur à zéro', () => assertFails(nw4.collection('packCodes').doc('PRO-TEST01').update({ uses: 0, usedBy: [] })));
await t('code pack : REFUS « actif » pour un code limité dans le temps', () => assertFails(coCode(nw4, 'cc6', 'nw4', 'pro', 'PRO-TEST01', { planStatus: 'actif' })));
await t('code pack : l\'administrateur passe son organisation au pack du code', () => assertSucceeds(useBatch(own9, 'c9', 'own9', { plan: 'enterprise', planStatus: 'actif', packCode: 'ENT-TEST01' })));
await t('code pack : REFUS sans code (changement de pack)', () => assertFails(nw1.collection('companies').doc('cn1').update({ plan: 'enterprise', planStatus: 'actif' })));

// --- v1.0.3xx : accès par service autonome — un code lié à un service précis (packCodes.svc) n'ouvre QUE ce service
const [nw5, nw6, nw7] = ['nw5', 'nw6', 'nw7'].map(nu);
const coSvc = (db, id, uid, code, svcKey, extra) => useBatch(db, id, uid, { name: 'S', ownerUid: uid, plan: 'pro', planStatus: 'essai', trialEndsAt: futur(14), kind: 'service', svcKey, packCode: code, ...extra }, true);
await t('code pack service : le Super Admin crée un code lié à un service précis', async () => {
  await assertSucceeds(owner.collection('packCodes').doc('PRO-SVCQ01').set({ plan: 'pro', days: 30, maxUses: 2, uses: 0, usedBy: [], status: 'valide', expiresAt: futur(30), svc: 'aut_2', svcLabel: 'Qualité' }));
  await assertSucceeds(owner.collection('packCodes').doc('PRO-TEST02').set({ plan: 'pro', days: 30, maxUses: 1, uses: 0, usedBy: [], status: 'valide', expiresAt: futur(30) })); });
await t('code pack service : création du service « Qualité » (svcKey correspondant) avec le code', () => assertSucceeds(coSvc(nw5, 'cs1', 'nw5', 'PRO-SVCQ01', 'aut_2')));
await t('code pack service : REFUS pour un autre service (svcKey différent)', () => assertFails(coSvc(nw6, 'cs2', 'nw6', 'PRO-SVCQ01', 'aut_1')));
await t('code pack service : REFUS d\'un code de service sur un espace individuel (pas un service autonome)', () => assertFails(coCode(nw6, 'cs3', 'nw6', 'pro', 'PRO-SVCQ01')));
await t('code pack service : REFUS d\'un code pack « général » (sans svc) sur un service autonome', () => assertFails(coSvc(nw7, 'cs4', 'nw7', 'PRO-TEST02', 'aut_2')));
await t('code pack service : un code pack « général » (sans svc) reste valable pour un espace individuel', () => assertSucceeds(coCode(nw7, 'cs5', 'nw7', 'pro', 'PRO-TEST02')));

// --- v1.0.3xx : ثغرة corrigée — un service autonome ne se crée plus gratuitement (plan basic, sans packCode) que
// pour le Super Admin ; tout autre compte doit passer par un code pack (voir Team.obtainAutonomeSvc, mesespaces.js)
const nw11 = nu('nw11');
const coSvcFree = (db, id, uid, svcKey) => db.collection('companies').doc(id).set({ name: 'S', ownerUid: uid, plan: 'basic', planStatus: 'gratuit', kind: 'service', svcKey, createdAt: SRV() });
await t('service autonome gratuit (sans code) : REFUS pour un compte normal', () => assertFails(coSvcFree(nw11, 'cs6', 'nw11', 'aut_2')));
await t('service autonome gratuit (sans code) : toujours permis au Super Admin (aperçu interne)', () => assertSucceeds(coSvcFree(owner, 'cs7', OWNER.uid, 'aut_2')));

// --- v1.0.3xx (point 17, demande du propriétaire 21/11/2026) : « Entreprise » (kind « entreprise ») regroupant
// plusieurs services, chacun verrouillé et débloqué à part, + option « Entreprise complète » (packCodes.svc === 'ALL').
const [nw12, nw13, nw14] = ['nw12', 'nw13', 'nw14'].map(nu);
const coEnt = (db, id, uid, extra) => db.collection('companies').doc(id).set({ name: 'E', ownerUid: uid, plan: 'basic', planStatus: 'gratuit', kind: 'entreprise', svcKeys: [], allSvc: false, createdAt: SRV(), ...extra });
// IDs préfixés « ent » (jamais « ce* », déjà utilisés plus bas par les tests « code pack email ») pour éviter toute
// collision de document entre sections : un .set() sur un id déjà pris par un autre compte retombe sur la règle
// « update » (isAdmin requis), pas « create », et échoue pour une raison totalement différente de celle testée.
await t('Entreprise : création vide et gratuite, par un compte normal', () => assertSucceeds(coEnt(nw12, 'ent1', 'nw12')));
await t('Entreprise : REFUS si des services sont déjà présents à la création (sans code)', () => assertFails(coEnt(nw13, 'ent2', 'nw13', { svcKeys: ['aut_2'] })));
await t('Entreprise : REFUS si « Entreprise complète » (allSvc) est déjà activé à la création (sans code)', () => assertFails(coEnt(nw14, 'ent3', 'nw14', { allSvc: true })));
await t('Entreprise : le Super Admin crée des codes « service » et « Entreprise complète »', async () => {
  await assertSucceeds(owner.collection('packCodes').doc('PRO-ENTQ01').set({ plan: 'pro', days: 14, maxUses: 1, uses: 0, usedBy: [], status: 'valide', expiresAt: futur(30), svc: 'aut_0', svcLabel: 'Qualité' }));
  await assertSucceeds(owner.collection('packCodes').doc('PRO-ENTALL').set({ plan: 'pro', days: 0, maxUses: 1, uses: 0, usedBy: [], status: 'valide', expiresAt: futur(30), svc: 'ALL', svcLabel: 'Entreprise complète' })); });
// isAdmin(ent1) est requis pour que nw12 puisse ajouter un service — comme dans l'app réelle (Team.createEntreprise),
// nw12 crée elle-même sa fiche membre juste après la création de l'Entreprise (autorisé : elle en est ownerUid).
await t('Entreprise : la créatrice crée sa propre fiche membre (administratrice, sans droit tant que rien n\'est débloqué)', () => assertSucceeds(
  nw12.collection('companies').doc('ent1').collection('members').doc('nw12').set({ name: 'N12', admin: true, perms: { projet: 0 }, allProjects: true, projects: [] })));
await t('Entreprise : ajoute « Qualité » (aut_0) à svcKeys avec le code réservé à ce service', () => assertSucceeds(
  useBatch(nw12, 'ent1', 'nw12', { plan: 'pro', planStatus: 'essai', trialEndsAt: futur(14), packCode: 'PRO-ENTQ01', svcKeys: ['aut_0'] })));
await t('Entreprise : REFUS d\'ajouter un AUTRE service (svcKey différent) avec ce même code', () => assertFails(
  nw13.collection('companies').doc('ent2b').set({ name: 'E', ownerUid: 'nw13', plan: 'basic', planStatus: 'gratuit', kind: 'entreprise', svcKeys: [], allSvc: false, createdAt: SRV() })
    .then(() => useBatch(nw13, 'ent2b', 'nw13', { plan: 'pro', planStatus: 'essai', trialEndsAt: futur(14), packCode: 'PRO-ENTQ01', svcKeys: ['aut_1'] }))));
await t('Entreprise : REFUS de poser svcKeys sans changer packCode (pas de code valide)', () => assertFails(
  nw12.collection('companies').doc('ent1').update({ svcKeys: ['aut_0', 'aut_2'] })));
// PRO-ENTALL a days:0 → le code s'applique « actif » tout de suite (pas d'essai avec trialEndsAt), voir codePlanOk.
await t('Entreprise : « Entreprise complète » (allSvc) avec le code réservé ALL', () => assertSucceeds(
  nw14.collection('companies').doc('ent3').set({ name: 'E', ownerUid: 'nw14', plan: 'basic', planStatus: 'gratuit', kind: 'entreprise', svcKeys: [], allSvc: false, createdAt: SRV() })
    .then(() => nw14.collection('companies').doc('ent3').collection('members').doc('nw14').set({ name: 'N14', admin: true, perms: {}, allProjects: true, projects: [] }))
    .then(() => useBatch(nw14, 'ent3', 'nw14', { plan: 'pro', planStatus: 'actif', packCode: 'PRO-ENTALL', allSvc: true }))));
await t('Entreprise : REFUS d\'un code « service » (svc=aut_0) pour activer allSvc', async () => {
  await owner.collection('packCodes').doc('PRO-ENTQ02').set({ plan: 'pro', days: 14, maxUses: 1, uses: 0, usedBy: [], status: 'valide', expiresAt: futur(30), svc: 'aut_0', svcLabel: 'Qualité' });
  const uid = 'nw15', db = nu(uid);
  await db.collection('companies').doc('ent4').set({ name: 'E', ownerUid: uid, plan: 'basic', planStatus: 'gratuit', kind: 'entreprise', svcKeys: [], allSvc: false, createdAt: SRV() });
  await assertFails(useBatch(db, 'ent4', uid, { plan: 'pro', planStatus: 'essai', trialEndsAt: futur(14), packCode: 'PRO-ENTQ02', allSvc: true }));
});

// --- v1.0.3xx : anti-partage — un code créé avec packCodes.email n'est utilisable QUE par ce compte précis
// (nu(uid) authentifie avec l'email `${uid}@test.ma`, voir plus haut)
const [nw8, nw9, nw10] = ['nw8', 'nw9', 'nw10'].map(nu);
await t('code pack email : le Super Admin crée deux codes réservés chacun à un email précis', async () => {
  await assertSucceeds(owner.collection('packCodes').doc('PRO-EMAIL1').set({ plan: 'pro', days: 30, maxUses: 1, uses: 0, usedBy: [], status: 'valide', expiresAt: futur(30), email: 'nw8@test.ma' }));
  await assertSucceeds(owner.collection('packCodes').doc('PRO-EMAIL2').set({ plan: 'pro', days: 30, maxUses: 1, uses: 0, usedBy: [], status: 'valide', expiresAt: futur(30), email: 'nw9@test.ma' })); });
await t('code pack email : le compte réservé peut utiliser son code', () => assertSucceeds(coCode(nw8, 'ce1', 'nw8', 'pro', 'PRO-EMAIL1')));
await t('code pack email : REFUS pour un autre compte que celui réservé (même code, même plan)', () => assertFails(coCode(nw10, 'ce2', 'nw10', 'pro', 'PRO-EMAIL2')));
await t('code pack email : le compte réservé (différent du précédent) peut quand même utiliser son propre code', () => assertSucceeds(coCode(nw9, 'ce3', 'nw9', 'pro', 'PRO-EMAIL2')));

await t('code bêta : émission individuelle, durée bornée et e-mail vérifié', async () => {
  const ref = owner.collection('packCodes').doc('PRO-BETA01');
  const data = { beta: true, plan: 'pro', days: 30, maxUses: 1, uses: 0, usedBy: [],
    status: 'valide', expiresAt: futur(7), email: 'nw8@test.ma' };
  await assertFails(ref.set({ ...data, maxUses: 2 }));
  await assertFails(ref.set({ ...data, expiresAt: futur(31) }));
  await assertFails(ref.set({ ...data, email: '' }));
  await assertSucceeds(ref.set(data));
  await assertFails(ref.update({ beta: false }));
  await assertFails(coCode(nw8, 'beta-unverified', 'nw8', 'pro', 'PRO-BETA01'));
  const verified = env.authenticatedContext('nw8', { email: 'nw8@test.ma', email_verified: true }).firestore();
  await assertSucceeds(coCode(verified, 'beta-verified', 'nw8', 'pro', 'PRO-BETA01'));
  await assertFails(coCode(verified, 'beta-replayed', 'nw8', 'pro', 'PRO-BETA01'));
  await assertSucceeds(ref.update({ status: 'revoque' }));
});

 // --- v1.0.32 : équipes projet, accès serveur, projets historiques et audit immuable
 await env.withSecurityRulesDisabled(async c => {
   const db = c.firestore();
   await db.doc('companies/ent32').set({ ownerUid: 'boss32', plan: 'business', teamsVersion: 1 });
   for (const uid of ['boss32', 'yes32', 'no32']) await db.doc('companies/ent32/members/' + uid).set({ admin: uid === 'boss32', allProjects: true, projects: [], perms: { projet: 3, reserves: 2, files: 2 } });
   await db.doc('companies/ent32/projects/private32').set({ name: 'Équipe nominative', teamEnabled: true, teamUids: ['yes32'], affectations: [] });
   await db.doc('companies/ent32/projects/legacy32').set({ name: 'Historique', teamEnabled: false, teamUids: [] });
   await db.doc('companies/ent32/projects/private32/m/reserves/r/t32').set({ title: 'Réserve' });
 });
 const [boss32, yes32, no32] = ['boss32', 'yes32', 'no32'].map(u => env.authenticatedContext(u).firestore());
 const p32 = 'companies/ent32/projects/private32', a32 = 'companies/ent32/audit/evt32';
 await t('équipe projet : membre affecté lit le projet', () => assertSucceeds(yes32.doc(p32).get()));
 await t('équipe projet : REFUS du projet au membre non affecté', () => assertFails(no32.doc(p32).get()));
 await t('équipe projet : REFUS des réserves au membre non affecté', () => assertFails(no32.doc(p32 + '/m/reserves/r/t32').get()));
 await t('équipe projet : REFUS d’une écriture hors équipe', () => assertFails(no32.doc(p32 + '/m/reserves/r/hack32').set({ title: 'Test' })));
 await t('équipe projet : REFUS d’ajouter son uid à l’équipe', () => assertFails(no32.doc(p32).update({ teamUids: ['yes32', 'no32'] })));
 await t('équipe projet : projet historique ouvert conservé', () => assertSucceeds(no32.doc('companies/ent32/projects/legacy32').get()));
 await t('équipe projet : direction lit tous les projets', () => assertSucceeds(boss32.collection('companies/ent32/projects').get()));
 await t('équipe projet : requête sur les projets ouverts', () => assertSucceeds(no32.collection('companies/ent32/projects').where('teamEnabled', '==', false).get()));
 await t('équipe projet : requête sur ses affectations', () => assertSucceeds(yes32.collection('companies/ent32/projects').where('teamUids', 'array-contains', 'yes32').get()));
 await t('équipe projet : REFUS d’une requête globale par un membre', () => assertFails(no32.collection('companies/ent32/projects').get()));
await t('équipe fichiers : administrateur envoie', () => assertSucceeds(stg('boss32').ref('companies/ent32/projects/private32/files/test32').put(BYTES)));
await t('équipe fichiers : membre affecté lit', () => assertSucceeds(stg('yes32').ref('companies/ent32/projects/private32/files/test32').getMetadata()));
await t('équipe fichiers : REFUS hors équipe', () => assertFails(stg('no32').ref('companies/ent32/projects/private32/files/test32').getMetadata()));
 await t('équipe projet : administrateur retire un membre', () => assertSucceeds(boss32.doc(p32).update({ teamUids: [] })));
 await t('équipe projet : accès retiré côté serveur', () => assertFails(yes32.doc(p32).get()));
 await t('équipe projet : REFUS de créer un projet avec sa propre équipe', () => assertFails(no32.doc('companies/ent32/projects/hack32').set({ teamEnabled: true, teamUids: ['no32'] })));
 await t('audit entreprise : ajout par administrateur', () => assertSucceeds(boss32.doc(a32).set({ by: 'boss32', at: firebase.firestore.FieldValue.serverTimestamp(), action: 'affectation' })));
 await t('audit entreprise : REFUS de modifier une ligne', () => assertFails(boss32.doc(a32).update({ action: 'faux' })));
 await t('audit entreprise : REFUS de supprimer une ligne', () => assertFails(boss32.doc(a32).delete()));
 await t('audit entreprise : REFUS de falsifier l’auteur', () => assertFails(boss32.doc(a32 + 'x').set({ by: 'no32', at: firebase.firestore.FieldValue.serverTimestamp() })));
 await t('audit entreprise : REFUS de lecture par un membre', () => assertFails(no32.doc(a32).get()));
// ---- v1.0.45 : accès sur code uniquement
await t('accès libre : un compte crée son espace', () => assertSucceeds(other.collection('companies').doc('io-free').set({ name: 'Libre', ownerUid: OTHER.uid, kind: 'perso', plan: 'basic', planStatus: 'gratuit' })));
await t('espace principal : REFUS de supprimer l’espace personnel via le sélecteur', () => assertFails(other.collection('companies').doc('io-free').delete()));
await t('espace principal : identifiant réservé au propriétaire', () => assertFails(other.collection('companies').doc('perso_autre_uid').set({name:'X',ownerUid:OTHER.uid,kind:'perso',plan:'basic',planStatus:'gratuit'})));
await t('espace principal : création stable Basic', () => assertSucceeds(other.collection('companies').doc('perso_'+OTHER.uid).set({name:'Mon espace',ownerUid:OTHER.uid,kind:'perso',plan:'basic',planStatus:'gratuit'})));

await t('espace principal : identité personnelle durable après création', async () => {
  const ref = other.collection('companies').doc('perso_' + OTHER.uid);
  await assertSucceeds(ref.collection('members').doc(OTHER.uid).set({ name: 'Personnel', admin: true, perms: {}, allProjects: true, projects: [] }));
  await assertSucceeds(ref.update({ name: 'Espace renommé' }));
  await assertFails(ref.update({ kind: 'org' }));
  await assertFails(ref.update({ ownerUid: 'autre_uid' }));
  await assertFails(ref.delete());
});

await t('accès libre : REFUS de se donner « allowed »', () => assertFails(other.collection('companies').doc('io-allow').set({ name: 'X', ownerUid: OTHER.uid, kind: 'perso', plan: 'basic', planStatus: 'gratuit', allowed: true })));
await env.withSecurityRulesDisabled(async (c) => { await c.firestore().collection('config').doc('app').set({ inviteOnly: true }, { merge: true }); });
await t('code uniquement : REFUS de créer un espace sans le Super Admin', () => assertFails(other.collection('companies').doc('io-new').set({ name: 'Nouveau', ownerUid: OTHER.uid, kind: 'perso', plan: 'basic', planStatus: 'gratuit' })));
await t('code uniquement : le Super Admin crée un espace', () => assertSucceeds(owner.collection('companies').doc('io-own').set({ name: 'Moi', ownerUid: OWNER.uid, kind: 'perso', plan: 'basic', planStatus: 'gratuit' })));
await t('code uniquement : REFUS à un administrateur de s\'autoriser lui-même', () => assertFails(other.collection('companies').doc('io-free').update({ allowed: true })));
// v1.0.63 : le Super Admin règle les outils visibles (perms) et la durée d'accès d'un membre de n'importe quelle organisation
await t('Super Admin : outils visibles d\'un membre (perms)', () => assertSucceeds(owner.collection('companies').doc('c2').collection('members').doc('chef2').update({ perms: { plans: 1, reserves: 0 } })));
await t('Super Admin : REFUS de rendre un membre administrateur', () => assertFails(owner.collection('companies').doc('c2').collection('members').doc('chef2').update({ admin: true })));
await env.withSecurityRulesDisabled(async (c) => { await c.firestore().collection('config').doc('app').set({ inviteOnly: false }, { merge: true }); });
// --- v1.0.269 (audit sécurité) : isolation entre organisations, matrice des rôles partenaires (MOA, BET, Entreprise, Bureau de contrôle),
// administrateur, invité sans compte ; chaque cas « REFUS » doit échouer côté serveur
await env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore(), T = db.collection('companies').doc('cT'), PR = T.collection('projects').doc('pT');
  await T.set({ name: 'Titulaire Audit', ownerUid: 'ownT', plan: 'enterprise', planStatus: 'actif' });
  await T.collection('members').doc('ownT').set({ name: 'Own', admin: true, perms: ALL4, allProjects: true, projects: [] });
  await T.collection('members').doc('techT').set({ name: 'Tech', admin: false, perms: { ...ALL0, projet: 2, reserves: 2, forms: 2 }, allProjects: false, projects: ['pT'] });
  await T.collection('members').doc('techX').set({ name: 'Tech autre projet', admin: false, perms: { ...ALL0, projet: 2, reserves: 2 }, allProjects: false, projects: ['pAutre'] });
  await PR.set({ name: 'Projet Audit', by: 'ownT' });
  for (const [mod, st, id] of [['reserves', 'tasks', 'a1'], ['plans', 'plans', 'a2'], ['finance', 'items', 'a3'], ['forms', 'forms', 'a4']]) await PR.collection('m').doc(mod).collection('r').doc(`${st}__${id}`).set({ store: st, id, projectId: 'pT', data: '{}', ...(st === 'forms' ? { aut: 'techT', vst: 'soumis' } : {}) });
  // organisations partenaires : mêmes règles pour tous, seuls les modules accordés (mods) et les droits du membre comptent
  const ORGS = { cMOA: ['moa1', { projet: 1, reserves: 1 }, { projet: 1, reserves: 1, plans: 1 }], cBET: ['bet1', { projet: 1, plans: 2, reserves: 2 }, { ...ALL0, projet: 1, plans: 2, reserves: 2 }],
    cENT: ['ent1', { projet: 1, reserves: 2 }, { ...ALL0, projet: 1, reserves: 2 }], cBC: ['bc1', { projet: 1, forms: 2, reserves: 1 }, { ...ALL0, projet: 1, forms: 4, reserves: 1 }] };
  for (const [cid, [u, mods, perms]] of Object.entries(ORGS)) {
    await db.collection('companies').doc(cid).set({ name: cid, ownerUid: u, plan: 'business', planStatus: 'actif' });
    await db.collection('companies').doc(cid).collection('members').doc(u).set({ name: u, admin: false, perms: { ...ALL0, ...perms }, allProjects: true, projects: [] });
    await db.collection('users').doc(u).set({ companyId: cid });
    await PR.collection('partners').doc(cid).set({ orgName: cid, role: cid.slice(1).toLowerCase(), mods, status: 'actif' });
  }
  await db.collection('companies').doc('cFOR').set({ name: 'Étrangère', ownerUid: 'forA', plan: 'business', planStatus: 'actif' });
  await db.collection('companies').doc('cFOR').collection('members').doc('forA').set({ name: 'Admin étranger', admin: true, perms: ALL4, allProjects: true, projects: [] });
  await db.collection('users').doc('forA').set({ companyId: 'cFOR' }); await db.collection('users').doc('ownT').set({ companyId: 'cT' }); await db.collection('users').doc('techT').set({ companyId: 'cT' }); await db.collection('users').doc('techX').set({ companyId: 'cT' });
});
const [ownT, techT, techX, moa1, bet1, ent1, bc1, forA, gst1] = ['ownT', 'techT', 'techX', 'moa1', 'bet1', 'ent1', 'bc1', 'forA', 'gst1'].map(nu);
const PT = (db) => db.collection('companies').doc('cT').collection('projects').doc('pT');
const RT = (db, mod, st, id) => PT(db).collection('m').doc(mod).collection('r').doc(`${st}__${id}`);
const W = (mod, st, id, extra) => ({ store: st, id, projectId: 'pT', data: '{}', ...extra });
// isolation entre organisations
await t('isolation : REFUS à un administrateur d\'une autre organisation (lecture du projet)', () => assertFails(PT(forA).get()));
await t('isolation : REFUS de lire les réserves d\'une autre organisation', () => assertFails(RT(forA, 'reserves', 'tasks', 'a1').get()));
await t('isolation : REFUS d\'écrire chez une autre organisation', () => assertFails(RT(forA, 'reserves', 'tasks', 'zz').set(W('reserves', 'tasks', 'zz'))));
await t('isolation : REFUS de lister les projets d\'une autre organisation', () => assertFails(forA.collection('companies').doc('cT').collection('projects').get()));
await t('isolation : REFUS de lire l\'organisation et ses membres', async () => { await assertFails(forA.collection('companies').doc('cT').get()); await assertFails(forA.collection('companies').doc('cT').collection('members').get()); });
await t('isolation : REFUS de lire le journal (audit) d\'une autre organisation', () => assertFails(forA.collection('companies').doc('cT').collection('audit').get()));
await t('isolation : REFUS de se déclarer partenaire sans code', () => assertFails(PT(forA).collection('partners').doc('cFOR').set({ orgName: 'x', role: 'bet', mods: { projet: 1, reserves: 2 }, status: 'actif', code: 'INCONNU' })));
await t('isolation : REFUS de s\'ajouter comme membre d\'une autre organisation', () => assertFails(forA.collection('companies').doc('cT').collection('members').doc('forA').set({ name: 'x', admin: true, perms: ALL4, allProjects: true, projects: [] })));
await t('isolation : REFUS de lire le profil d\'un autre compte', () => assertFails(forA.collection('users').doc('ownT').get()));
await t('isolation : membre limité à un autre projet : REFUS', () => assertFails(RT(techX, 'reserves', 'tasks', 'a1').get()));
// invité sans compte ni organisation
await t('invité : REFUS de lire une organisation', () => assertFails(gst1.collection('companies').doc('cT').get()));
await t('invité : REFUS de lire / écrire les données d\'un projet', async () => { await assertFails(RT(gst1, 'reserves', 'tasks', 'a1').get()); await assertFails(RT(gst1, 'reserves', 'tasks', 'g1').set(W('reserves', 'tasks', 'g1'))); });
await t('invité sans connexion : REFUS de tout', async () => { await assertFails(RT(anon, 'reserves', 'tasks', 'a1').get()); await assertFails(anon.collection('companies').doc('cT').get()); });
await t('invité : REFUS de créer un code d\'accès pour une organisation', () => assertFails(gst1.collection('invites').doc('GST1').set({ cid: 'cT', createdBy: 'gst1', admin: true, perms: ALL4, allProjects: true, projects: [], used: false, status: 'valide', role: 'x' })));
// matrice des partenaires : MOA lecture seule, BET plans, Entreprise réserves, Bureau de contrôle PV
await t('MOA : lit les réserves accordées', () => assertSucceeds(RT(moa1, 'reserves', 'tasks', 'a1').get()));
await t('MOA : REFUS d\'écrire (niveau Voir)', () => assertFails(RT(moa1, 'reserves', 'tasks', 'm1').set(W('reserves', 'tasks', 'm1'))));
await t('MOA : REFUS de lire un module non accordé (plans, finance, PV)', async () => { await assertFails(RT(moa1, 'plans', 'plans', 'a2').get()); await assertFails(RT(moa1, 'finance', 'items', 'a3').get()); await assertFails(RT(moa1, 'forms', 'forms', 'a4').get()); });
await t('BET : modifie les plans accordés', () => assertSucceeds(RT(bet1, 'plans', 'plans', 'a2').set(W('plans', 'plans', 'a2', { rev: 2 }))));
await t('BET : REFUS des finances', async () => { await assertFails(RT(bet1, 'finance', 'items', 'a3').get()); await assertFails(RT(bet1, 'finance', 'items', 'b1').set(W('finance', 'items', 'b1'))); });
await t('Entreprise partenaire : ajoute une réserve, REFUS des plans', async () => { await assertSucceeds(RT(ent1, 'reserves', 'tasks', 'e1').set(W('reserves', 'tasks', 'e1'))); await assertFails(RT(ent1, 'plans', 'plans', 'a2').get()); });
await t('Entreprise partenaire : REFUS de supprimer les données du titulaire hors module accordé', () => assertFails(RT(ent1, 'finance', 'items', 'a3').delete()));
await t('Bureau de contrôle : dépose un PV en brouillon', () => assertSucceeds(RT(bc1, 'forms', 'forms', 'bc1').set(W('forms', 'forms', 'bc1', { aut: 'bc1', vst: 'brouillon' }))));
await t('Bureau de contrôle : REFUS de valider un PV du titulaire', () => assertFails(RT(bc1, 'forms', 'forms', 'a4').set(W('forms', 'forms', 'a4', { aut: 'techT', vst: 'valide', vby: 'bc1' }))));
await t('Bureau de contrôle : REFUS d\'écrire les réserves (niveau Voir)', () => assertFails(RT(bc1, 'reserves', 'tasks', 'c1').set(W('reserves', 'tasks', 'c1'))));
await t('partenaires : REFUS de modifier la fiche du projet', async () => { for (const p of [moa1, bet1, ent1, bc1]) await assertFails(PT(p).update({ name: 'Piraté' })); });
await t('partenaires : REFUS de supprimer le projet', () => assertFails(PT(bet1).delete()));
await t('partenaires : REFUS de modifier leur propre périmètre (mods)', () => assertFails(PT(ent1).collection('partners').doc('cENT').update({ mods: { projet: 1, reserves: 2, finance: 2 } })));
await t('partenaires : REFUS qu\'un partenaire en retire un autre', () => assertFails(PT(bet1).collection('partners').doc('cENT').delete()));
await t('partenaires : REFUS d\'écrire dans l\'historique d\'une autre identité', () => assertFails(PT(bet1).collection('audit').add({ by: 'ownT', srv: SRV() })));
await t('administrateur : accès complet à son organisation', async () => { await assertSucceeds(RT(ownT, 'finance', 'items', 'a3').get()); await assertSucceeds(RT(ownT, 'reserves', 'tasks', 'o1').set(W('reserves', 'tasks', 'o1'))); });
await t('administrateur : REFUS de se donner un pack supérieur', () => assertFails(ownT.collection('companies').doc('cT').update({ plan: 'enterprise-plus' })));
await t('taille d\'organisation : l\'administrateur la choisit, sans pouvoir toucher au pack', async () => { await assertSucceeds(ownT.collection('companies').doc('cT').update({ taille: 'moyenne' })); await assertFails(ownT.collection('companies').doc('cT').update({ taille: 'grande', plan: 'enterprise-plus' })); });
await t('taille d\'organisation : REFUS pour un membre non administrateur', () => assertFails(techT.collection('companies').doc('cT').update({ taille: 'grande' })));
await t('technicien : REFUS hors de ses modules (finance)', () => assertFails(RT(techT, 'finance', 'items', 'a3').get()));
// calques HSE (kind « hseo », module « hse »)
await t('calques HSE : le titulaire écrit et lit un objet du module hse', async () => { await assertSucceeds(RT(ownT, 'hse', 'items', 'hseo1').set(W('hse', 'items', 'hseo1', { kind: 'hseo', type: 'mur' }))); await assertSucceeds(RT(ownT, 'hse', 'items', 'hseo1').get()); });
await t('calques HSE : REFUS d\'écrire sans le module hse (partenaires)', async () => { await assertFails(RT(ent1, 'hse', 'items', 'hseo2').set(W('hse', 'items', 'hseo2', { kind: 'hseo' }))); await assertFails(RT(moa1, 'hse', 'items', 'hseo3').set(W('hse', 'items', 'hseo3', { kind: 'hseo' }))); });
await t('calques HSE : REFUS de lire sans le module hse', async () => { await assertFails(RT(ent1, 'hse', 'items', 'hseo1').get()); await assertFails(RT(moa1, 'hse', 'items', 'hseo1').get()); });
// rattachement d'un service autonome (consentement)
await env.withSecurityRulesDisabled(async (c) => { const db = c.firestore();
  await db.collection('companies').doc('cSV').set({ name: 'Qualité seule', ownerUid: 'svcA', kind: 'service', plan: 'basic', planStatus: 'gratuit' });
  await db.collection('companies').doc('cSV').collection('members').doc('svcA').set({ name: 'Resp service', admin: true, perms: ALL4, allProjects: true, projects: [] });
  await db.collection('users').doc('svcA').set({ companyId: 'cSV' }); });
const svcA = nu('svcA');
const ATT = (db) => db.collection('companies').doc('cT').collection('attachments').doc('cSV');
const dem = { org: 'cT', svc: 'cSV', status: 'demande', by: 'ownT' };
await t('rattachement : REFUS de la demande par un membre non administrateur', () => assertFails(ATT(techT).set(dem)));
await t('rattachement : REFUS si la cible n\'est pas un service autonome', () => assertFails(ownT.collection('companies').doc('cT').collection('attachments').doc('cFOR').set({ org: 'cT', svc: 'cFOR', status: 'demande', by: 'ownT' })));
await t('rattachement : REFUS d\'une demande déjà « actif » (pas de consentement)', () => assertFails(ATT(ownT).set({ ...dem, status: 'actif' })));
await t('rattachement : l\'administrateur de l\'organisation envoie la demande', () => assertSucceeds(ATT(ownT).set(dem)));
await t('rattachement : REFUS que l\'organisation s\'accepte elle-même', () => assertFails(ATT(ownT).update({ status: 'actif', at: 1 })));
await t('rattachement : REFUS pour une tierce organisation (lecture)', () => assertFails(ATT(forA).get()));
await t('rattachement : l\'administrateur du service lit la demande', () => assertSucceeds(ATT(svcA).get()));
await t('rattachement : l\'administrateur du service accepte', () => assertSucceeds(ATT(svcA).update({ status: 'actif', at: 1 })));
await t('rattachement : REFUS de modifier un autre champ', () => assertFails(ATT(svcA).update({ org: 'cFOR' })));
await t('rattachement : rattaché ≠ accès aux données (l\'organisation ne lit pas le service)', () => assertFails(ownT.collection('companies').doc('cSV').collection('members').doc('svcA').get()));
await t('rattachement : le service révoque', () => assertSucceeds(ATT(svcA).update({ status: 'revoque', at: 2 })));
await t('rattachement : l\'organisation supprime le rattachement', () => assertSucceeds(ATT(ownT).delete()));
// miroir « attachIn » côté service
const AIN = (db) => db.collection('companies').doc('cSV').collection('attachIn').doc('cT');
const dem2 = { org: 'cT', svc: 'cSV', status: 'demande', by: 'ownT' };
await t('attachIn : REFUS de la demande par un non-administrateur', () => assertFails(AIN(techT).set(dem2)));
await t('attachIn : REFUS d\'une fausse identité d\'organisation', () => assertFails(AIN(ownT).set({ ...dem2, org: 'cFOR' })));
await t('attachIn : l\'administrateur de l\'organisation écrit la demande', () => assertSucceeds(AIN(ownT).set(dem2)));
await t('attachIn : REFUS que l\'organisation s\'accepte', () => assertFails(AIN(ownT).update({ status: 'actif', at: 1 })));
await t('attachIn : REFUS de lecture par une tierce organisation', () => assertFails(AIN(forA).get()));
await t('attachIn : l\'administrateur du service lit et accepte', async () => { await assertSucceeds(AIN(svcA).get()); await assertSucceeds(AIN(svcA).update({ status: 'actif', at: 1 })); });
await t('attachIn : l\'organisation révoque', () => assertSucceeds(AIN(ownT).update({ status: 'revoque', at: 2 })));
// membre à accès limité dans le temps
await env.withSecurityRulesDisabled(c => c.firestore().collection('companies').doc('cT').collection('members').doc('techT').update({ until: new Date(Date.now() - 86400000) }));
await t('accès expiré (until) : REFUS de lire le projet', () => assertFails(RT(techT, 'reserves', 'tasks', 'a1').get()));
await env.withSecurityRulesDisabled(c => c.firestore().collection('companies').doc('cT').update({ accessUntil: new Date(Date.now() - 86400000) }));
await t('espace expiré (accessUntil) : REFUS pour l\'administrateur aussi', () => assertFails(RT(ownT, 'reserves', 'tasks', 'a1').get()));
// Espaces Qualité V3 : les chemins de recette ne partagent pas les ACL des tables collaboratives historiques.
const qualityCompany = db => db.collection('companies').doc('quality-v3');
const qualityProject = db => qualityCompany(db).collection('projects').doc('pilot');
const qualityGrant = (db, uid) => qualityProject(db).collection('qualityReceptionScopes').doc(uid);
const qualityRows = (db, uid, zone) => qualityProject(db).collection('qualityReceptionMembers').doc(uid)
  .collection('zones').doc(zone).collection('receptions');
const qualityActor = uid => env.authenticatedContext(uid).firestore();
const q1 = qualityActor('quality-t01'), q2 = qualityActor('quality-t02');
const qDirector = qualityActor('quality-dir'), qAdmin = qualityActor('quality-admin');
const q1id = 'quality-t01', q2id = 'quality-t02', qDirId = 'quality-dir';
await env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore();
  await qualityCompany(db).set({ plan: 'enterprise', planStatus: 'actif' });
  await qualityProject(db).set({ teamEnabled: false });
  for (const uid of [q1id, q2id, qDirId, 'quality-admin', 'quality-other-service', 'quality-other-project']) {
    await db.collection('users').doc(uid).set({ companyId: 'quality-v3' });
    await qualityCompany(db).collection('members').doc(uid).set({
      service: uid === 'quality-other-service' ? 'travaux' : 'qualite',
      perms: { projet: 1, reception: uid === 'quality-admin' ? 0 : uid === qDirId ? 3 : 2 },
      admin: uid === 'quality-admin', allProjects: false,
      projects: uid === 'quality-other-project' ? ['autre'] : ['pilot'],
    });
  }
  await qualityGrant(db, q1id).set({ zones: ['zone-01'] });
  await qualityGrant(db, q2id).set({ zones: ['zone-01', 'zone-02'] });
  await qualityGrant(db, qDirId).set({ zones: [], supervised: { [q1id]: { nodeId: 'n1', zones: ['zone-01'], review: true } } });
  for (const uid of ['quality-admin', 'quality-other-service', 'quality-other-project']) {
    await qualityGrant(db, uid).set({ zones: [], supervised: { [q1id]: { zones: ['zone-01'] } } });
  }
  await qualityRows(db, q1id, 'zone-01').doc('r1').set({ date: '2026-11-28', rows: [{ element: 'Dalle A' }] });
  await qualityRows(db, q2id, 'zone-02').doc('r2').set({ date: '2026-11-28', rows: [{ element: 'Dalle B' }] });
});
const setQualityV3 = enabled => env.withSecurityRulesDisabled(ctx => qualityCompany(ctx.firestore()).update({ qualityV3: enabled }));
await t('Qualité V3 : fermé par défaut en lecture et en administration', async () => {
  await assertFails(qualityRows(q1, q1id, 'zone-01').doc('r1').get({ source: 'server' }));
  await assertFails(qualityGrant(qAdmin, q1id).get({ source: 'server' }));
});
await t('Qualité V3 : un administrateur d’organisation peut renommer son espace mais ne peut pas activer la fonction', async () => {
  await assertSucceeds(qualityCompany(qAdmin).update({ name: 'Organisation fictive renommée' }));
  await assertFails(qualityCompany(qAdmin).update({ qualityV3: true }));
});
await setQualityV3(true);
await t('Synchronisation : la liste incrémentale autorisée évaluée sur plusieurs enregistrements', async () => {
  const records = db => qualityProject(db).collection('m').doc('reception').collection('r');
  const watermark = new Date('2026-01-01T00:00:00Z');
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore(), batch = db.batch();
    for (let i = 0; i < 60; i++) batch.set(records(db).doc('sync-haute-' + i),
      { projectId: 'pilot', store: 'receptions', srv: new Date(watermark.valueOf() + i * 1000) });
    await batch.commit();
  });
  const changed = db => records(db).where('srv', '>=', watermark).orderBy('srv').limit(40).get({ source: 'server' });
  const permitted = await assertSucceeds(changed(q1));
  if (permitted.size !== 40) throw new Error('Page incrémentale incomplète');
  await assertFails(changed(qualityActor('quality-other-project')));
  await assertFails(changed(other));
});
const qStructure = (db, id) => qualityProject(db).collection('qualityStructure').doc(id);
const qNode = (parent, axis, kind, name) => ({
  parent, axis, kind, name, by: 'quality-admin', at: SRV(), revision: 1,
});
await t('Qualité V6 : le référentiel conserve deux axes et des périmètres sans zone', async () => {
  await assertSucceeds(qStructure(qAdmin, 'q_route').set(qNode('', 'location', 'Tronçon', 'Tronçon 01')));
  await assertSucceeds(qStructure(qAdmin, 'q_pk').set(qNode('q_route', 'location', 'PK', 'PK 1+250')));
  await assertSucceeds(qStructure(qAdmin, 'q_plot').set(qNode('', 'location', 'Plot', 'Plot P03')));
  await assertSucceeds(qStructure(qAdmin, 'q_travee').set(qNode('', 'location', 'Travée', 'Travée T03')));
  await assertSucceeds(qStructure(qAdmin, 'q_lot').set(qNode('', 'technical', 'Lot', 'Génie civil')));
  await assertSucceeds(qStructure(q1, 'q_pk').get({ source: 'server' }));
});
await t('Qualité V6 : un nœud ne peut pas changer de parent, d’axe ou de projet', async () => {
  await assertFails(qStructure(qAdmin, 'q_invalide').set(qNode('q_lot', 'location', 'PK', 'PK 0+000')));
  await assertFails(qStructure(qAdmin, 'q_absent').set(qNode('q_inconnu', 'technical', 'Famille', 'Réseaux')));
  await assertFails(qStructure(qAdmin, 'q_cycle').set(qNode('q_cycle', 'location', 'PK', 'Boucle')));
  await assertFails(qStructure(qAdmin, 'q_pk').update({ parent: '', revision: 2, at: SRV() }));
  await assertFails(qStructure(qAdmin, 'q_pk').delete());
  await assertFails(qStructure(qualityActor('quality-other-project'), 'q_pk').get());
  await assertFails(qStructure(qualityActor('quality-other-service'), 'q_pk').get());
  await assertFails(qStructure(other, 'q_pk').get());
});
await t('Qualité V6 : seul l’administrateur modifie le libellé sur la révision courante', async () => {
  await assertFails(qStructure(q1, 'q_pk').update({ name: 'Altéré', revision: 2, by: q1id, at: SRV() }));
  await assertFails(qStructure(qDirector, 'q_pk').update({ name: 'Altéré', revision: 2, by: qDirId, at: SRV() }));
  await assertSucceeds(qStructure(qAdmin, 'q_pk').update({ name: 'PK 1+260', revision: 2, at: SRV() }));
  await assertFails(qStructure(qAdmin, 'q_pk').update({ name: 'Révision concurrente', revision: 2, at: SRV() }));
  await setQualityV3(false);
  try { await assertFails(qStructure(q1, 'q_pk').get({ source: 'server' })); }
  finally { await setQualityV3(true); }
});
const mandateOf = db => qualityProject(db).collection('qualityMandates').doc('q_pk');
const workOf = db => mandateOf(db).collection('works').doc('w_pile');
const labFileOf = db => qualityProject(db).collection('m').doc('files').collection('r').doc('files__pv-labo-piles');
const mandateBy = (from, to, by, revision, history = []) => ({
  holder: to, revision, history, last: { from, to, by, at: SRV(), reason: 'Passation de recette' },
});
await t('Qualité V6 : l’ouvrage conserve son identifiant et son auteur après passation atomique', async () => {
  await assertFails(qualityProject(qAdmin).collection('qualityMandates').doc('q_lot')
    .set(mandateBy('', q1id, 'quality-admin', 1)));
  await assertSucceeds(mandateOf(qAdmin).set(mandateBy('', q1id, 'quality-admin', 1)));
  const work = { ref: 'P01', name: 'Pile de recette', type: 'Pile', note: '', author: q1id,
    by: q1id, at: SRV(), createdAt: SRV(), revision: 1 };
  await assertSucceeds(workOf(q1).set(work));
  await assertSucceeds(workOf(q1).parent.doc('w_seconde_pile').set({ ...work, ref: 'P02' }));
  await assertFails(workOf(q2).get({ source: 'server' }));
  await assertFails(workOf(qualityActor('quality-other-service')).get({ source: 'server' }));
  const grant = mandateOf(qAdmin).collection('delegates').doc(qDirId);
  await assertSucceeds(grant.set({ epoch: 1, read: true, edit: false, transfer: true, review: true, by: 'quality-admin', at: SRV() }));
  await assertSucceeds(workOf(qDirector).get({ source: 'server' }));
  await assertFails(workOf(qDirector).update({ name: 'Sans droit d’édition', by: qDirId, at: SRV(), revision: 2 }));
  await assertFails(mandateOf(q1).collection('delegates').doc(q1id)
    .set({ epoch: 1, read: true, edit: true, transfer: true, by: q1id, at: SRV() }));
  const fileActors = [[q1id, 2], [q2id, 2], [qDirId, 3], ['quality-admin', 4]];
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await Promise.all(fileActors.map(([uid, level]) => qualityCompany(db).collection('members').doc(uid)
      .update({ 'perms.files': level })));
    await labFileOf(db).set({ store: 'files', id: 'pv-labo-piles', projectId: 'pilot', updatedAt: 41 });
  });
  try {
    const evidence = db => workOf(db).collection('evidence').doc('lab-28__pv-labo-piles');
    const link = { kind: 'lab-28', file: 'pv-labo-piles', fileRevision: 41,
      state: 'recu', author: q1id, createdAt: SRV(), event: {}, history: [], revision: 1 };
    const visa = by => ({ state: 'accepte', revision: 2, event: { by, at: SRV(), state: 'accepte', reason: '' }, history: [] });
    await assertFails(workOf(q1).collection('evidence').doc('lab-28__fichier-inexistant')
      .set({ ...link, file: 'fichier-inexistant' }));
    await assertSucceeds(evidence(q1).set(link));
    await assertSucceeds(workOf(q1).parent.doc('w_seconde_pile').collection('evidence').doc('lab-28__pv-labo-piles').set(link));
    // Même fichier, liens distincts : si l’un des ouvrages n’existe pas, aucun lien du lot n’est créé.
    const topoLink = { ...link, kind: 'topo' };
    const topoFirst = workOf(q1).collection('evidence').doc('topo__pv-labo-piles');
    const topoSecond = workOf(q1).parent.doc('w_seconde_pile').collection('evidence').doc('topo__pv-labo-piles');
    const badBatch = q1.batch();
    badBatch.set(topoFirst, topoLink);
    badBatch.set(workOf(q1).parent.doc('w_inexistant').collection('evidence').doc('topo__pv-labo-piles'), topoLink);
    await assertFails(badBatch.commit());
    if ((await topoFirst.get({ source: 'server' })).exists) throw new Error('Lien partiel après rejet atomique');
    const goodBatch = q1.batch();
    goodBatch.set(topoFirst, topoLink);
    goodBatch.set(topoSecond, topoLink);
    await assertSucceeds(goodBatch.commit());
    if (!(await topoSecond.get({ source: 'server' })).exists) throw new Error('Lien commun absent');
    await assertFails(evidence(q2).get({ source: 'server' }));
    await assertFails(evidence(q1).update(visa(q1id)));
    await assertSucceeds(evidence(qDirector).update(visa(qDirId)));
    const first = (await mandateOf(qAdmin).get()).data();
    await assertFails(mandateOf(qDirector).set(mandateBy(q1id, qDirId, qDirId, 2, [first.last])));
    await assertFails(mandateOf(qDirector).set(mandateBy(q1id, q2id, qDirId, 2)));
    await assertSucceeds(mandateOf(qDirector).set(mandateBy(q1id, q2id, qDirId, 2, [first.last])));
    await assertFails(workOf(q1).get({ source: 'server' }));
    await assertFails(workOf(q1).update({ note: 'Écriture tardive', by: q1id, at: SRV(), revision: 2 }));
    await assertFails(workOf(qDirector).get({ source: 'server' }));
    await assertFails(evidence(q1).get({ source: 'server' }));
    const proof = await evidence(q2).get({ source: 'server' });
    if (proof.data().state !== 'accepte' || proof.data().file !== 'pv-labo-piles' || proof.data().fileRevision !== 41)
      throw new Error('Le visa a été modifié pendant la passation');
    const dossier = db => workOf(db).collection('recolement').doc('current');
    const requirements = ['lab-28', 'topo'];
    const eventFor = (by, state, reason, kinds = requirements) => ({ by, at: SRV(), state, reason, requirements: kinds });
    const draft = { requirements, state: 'brouillon', author: q2id, createdAt: SRV(), revision: 1,
      event: eventFor(q2id, 'brouillon', 'Exigences du marché'), history: [] };
    await assertFails(dossier(q1).set({ ...draft, author: q1id, event: eventFor(q1id, 'brouillon', 'Ancien titulaire') }));
    await assertFails(dossier(q2).set({ ...draft, requirements: ['lab-28', 'lab-28'],
      event: eventFor(q2id, 'brouillon', 'Doublon', ['lab-28', 'lab-28']) }));
    await assertSucceeds(dossier(q2).set(draft));
    await assertFails(dossier(q1).get({ source: 'server' }));
    const d1 = (await dossier(q2).get({ source: 'server' })).data();
    const requestReview = { state: 'a-revoir', revision: 2, event: eventFor(q2id, 'a-revoir', 'Demande de contrôle'),
      history: [d1.event] };
    await assertFails(dossier(q2).update({ ...requestReview, state: 'valide', event: eventFor(q2id, 'valide', 'Auto-validation') }));
    await assertSucceeds(dossier(q2).update(requestReview));
    const d2 = (await dossier(qAdmin).get({ source: 'server' })).data();
    const attestation = db => workOf(db).collection('recolementAttestations').doc('a_3');
    const attested = { dossierRevision: 3, by: 'quality-admin', requirements };
    await assertFails(dossier(qAdmin).update({ state: 'atteste-documentaire', revision: 3,
      event: eventFor('quality-admin', 'atteste-documentaire', 'Attestation directe'), history: [...d2.history, d2.event] }));
    await assertFails(attestation(qAdmin).set(attested));
    await env.withSecurityRulesDisabled(ctx => attestation(ctx.firestore()).set(attested));
    await assertFails(attestation(q1).get({ source: 'server' }));
    await assertSucceeds(attestation(q2).get({ source: 'server' }));
    await assertFails(attestation(qAdmin).update({ dossierRevision: 4 }));
    await assertFails(attestation(qAdmin).delete());
    await assertFails(dossier(q2).update({ state: 'brouillon', revision: 3,
      event: eventFor(q2id, 'brouillon', 'Modification après demande'), history: [...d2.history, d2.event] }));
    await assertFails(dossier(q2).update({ state: 'a-corriger', revision: 3,
      event: eventFor(q2id, 'a-corriger', 'Auto-visa'), history: [...d2.history, d2.event] }));
    await assertSucceeds(dossier(qAdmin).update({ state: 'a-corriger', revision: 3,
      event: eventFor('quality-admin', 'a-corriger', 'Justificatif à compléter'), history: [...d2.history, d2.event] }));
    await assertFails(dossier(qAdmin).delete());
    const d3 = (await dossier(q2).get({ source: 'server' })).data();
    await assertSucceeds(dossier(q2).update({ state: 'brouillon', revision: 4,
      event: eventFor(q2id, 'brouillon', 'Correction préparée'), history: [...d3.history, d3.event] }));
    await env.withSecurityRulesDisabled(ctx => labFileOf(ctx.firestore()).update({ updatedAt: 42 }));
    await assertFails(evidence(qAdmin).update({ state: 'rejete', revision: 3,
      history: [proof.data().event], event: { by: 'quality-admin', at: SRV(), state: 'rejete', reason: 'Révision changée' } }));
    const after = await workOf(q2).get({ source: 'server' });
    if (after.id !== 'w_pile' || after.data().author !== q1id) throw new Error('Identité de l’ouvrage modifiée');
    await assertFails(workOf(q2).update({ author: q2id, by: q2id, at: SRV(), revision: 2 }));
    await assertFails(workOf(q2).delete());
    await assertSucceeds(workOf(q2).update({ ref: 'P01 bis', by: q2id, at: SRV(), revision: 2 }));
    const second = (await mandateOf(qAdmin).get()).data();
    await assertSucceeds(mandateOf(qAdmin).set(mandateBy(q2id, '', 'quality-admin', 3, [...second.history, second.last])));
    await assertFails(workOf(q2).get({ source: 'server' }));
    await assertSucceeds(workOf(qAdmin).get({ source: 'server' }));
  } finally {
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      await Promise.all(fileActors.map(([uid]) => qualityCompany(db).collection('members').doc(uid)
        .update({ 'perms.files': firebase.firestore.FieldValue.delete() })));
    });
  }
});
await t('Qualité V6 : bibliothèque commune isolée, arborescence et référence GED immuable', async () => {
  const actors = [['quality-admin', 4], [q1id, 2], ['quality-other-service', 1], ['quality-other-project', 1]];
  const folder = (db, id = 'f_marches') => qualityProject(db).collection('qualityLibrary').doc(id);
  const data = { parent: '', name: 'Marchés', author: 'quality-admin', createdAt: SRV(), by: 'quality-admin', at: SRV(), revision: 1 };
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await Promise.all(actors.map(([uid, level]) => qualityCompany(db).collection('members').doc(uid).update({ 'perms.files': level })));
    await labFileOf(db).set({ store: 'files', id: 'pv-labo-piles', projectId: 'pilot', updatedAt: 42 });
  });
  try {
    await assertFails(folder(q1).set({ ...data, author: q1id, by: q1id }));
    await assertSucceeds(folder(qAdmin).set(data));
    await assertSucceeds(folder(q1).get({ source: 'server' }));
    await assertSucceeds(folder(qualityActor('quality-other-service')).get({ source: 'server' }));
    await assertFails(folder(qualityActor('quality-other-project')).get({ source: 'server' }));
    await assertFails(folder(q2).get({ source: 'server' }));
    await assertFails(folder(qAdmin, 'f_bad').set({ ...data, parent: 'f_inexistant' }));
    await assertSucceeds(folder(qAdmin, 'f_cps').set({ ...data, parent: 'f_marches', name: 'CPS' }));
    await assertFails(folder(qAdmin).update({ parent: 'f_cps', by: 'quality-admin', at: SRV(), revision: 2 }));
    await assertSucceeds(folder(qAdmin).update({ name: 'Marchés et contrats', by: 'quality-admin', at: SRV(), revision: 2 }));
    const link = db => folder(db, 'f_cps').collection('references').doc('pv-labo-piles');
    const proof = { file: 'pv-labo-piles', fileRevision: 42, by: 'quality-admin', at: SRV() };
    await assertFails(link(qAdmin).set({ ...proof, fileRevision: 41 }));
    await assertSucceeds(link(qAdmin).set(proof));
    await assertSucceeds(link(q1).get({ source: 'server' }));
    await assertFails(link(qualityActor('quality-other-project')).get({ source: 'server' }));
    await assertFails(link(qAdmin).update({ fileRevision: 43 }));
    const eventFor = (previous, previousArchived, next, archived, reason) => ({
      by: 'quality-admin', at: SRV(), reason, previousFileRevision: previous, previousArchived, fileRevision: next, archived,
    });
    const archive = { archived: true, revision: 2, event: eventFor(42, false, 42, true, 'Classement à corriger'), history: [] };
    await assertFails(link(q1).update(archive));
    await assertSucceeds(link(qAdmin).update(archive));
    const archived = (await link(qAdmin).get({ source: 'server' })).data();
    const restore = { archived: false, revision: 3, event: eventFor(42, true, 42, false, 'Classement rétabli'), history: [archived.event] };
    await assertFails(link(qAdmin).update({ ...restore, history: [] }));
    await assertSucceeds(link(qAdmin).update(restore));
    const restored = (await link(qAdmin).get({ source: 'server' })).data();
    await env.withSecurityRulesDisabled(ctx => labFileOf(ctx.firestore()).update({ updatedAt: 43 }));
    const nextRevision = { archived: false, fileRevision: 43, revision: 4,
      event: eventFor(42, false, 43, false, 'Indice suivant'), history: [...restored.history, restored.event] };
    await assertFails(link(qAdmin).update({ ...nextRevision, event: eventFor(41, false, 43, false, 'Indice falsifié') }));
    await assertSucceeds(link(qAdmin).update(nextRevision));
    const latest = (await link(qAdmin).get({ source: 'server' })).data();
    if (latest.fileRevision !== 43 || latest.history.length !== 2 || latest.event.previousFileRevision !== 42 ||
        latest.by !== 'quality-admin') throw new Error('Historique ou auteur du classement perdu');
    await assertFails(link(qAdmin).delete());
    await assertFails(folder(qAdmin, 'f_cps').delete());
    await assertSucceeds(folder(qAdmin, 'f_achats').set({ ...data, name: 'Achats' }));
    const move = (who, parent, path, previousParent, revision, moves = []) => ({
      parent, by: who, at: SRV(), revision, move: { path, previousParent, by: who, at: SRV() }, moves,
    });
    await assertFails(folder(q1, 'f_cps').update(move(q1id, 'f_achats', ['f_achats'], 'f_marches', 2)));
    await assertFails(folder(qAdmin, 'f_marches').update(move('quality-admin', 'f_cps', ['f_cps', 'f_marches'], '', 3)));
    await assertFails(folder(qAdmin, 'f_cps').update(move('quality-admin', 'f_missing', ['f_missing'], 'f_marches', 2)));
    const conflicting = qAdmin.batch();
    conflicting.update(folder(qAdmin, 'f_achats'), move('quality-admin', 'f_marches', ['f_marches'], '', 2));
    conflicting.update(folder(qAdmin, 'f_marches'), move('quality-admin', 'f_achats', ['f_achats'], '', 3));
    await assertFails(conflicting.commit());
    await assertSucceeds(folder(qAdmin, 'f_cps').update(move('quality-admin', 'f_achats', ['f_achats'], 'f_marches', 2)));
    const moved = (await folder(qAdmin, 'f_cps').get({ source: 'server' })).data();
    if (moved.parent !== 'f_achats' || moved.author !== 'quality-admin' || !(await link(q1).get({ source: 'server' })).exists)
      throw new Error('Le déplacement doit conserver le dossier, son auteur et ses références');
    await assertSucceeds(folder(qAdmin, 'f_cps').update(move('quality-admin', '', [], 'f_achats', 3, [moved.move])));

    await setQualityV3(false);
    try { await assertFails(link(q1).get({ source: 'server' })); }
    finally { await setQualityV3(true); }
  } finally {
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      await Promise.all(actors.map(([uid]) => qualityCompany(db).collection('members').doc(uid).update({ 'perms.files': firebase.firestore.FieldValue.delete() })));
    });
  }
});
await t('Qualité V3 : désactiver la fonction coupe les lectures puis la réactivation retrouve la donnée', async () => {
  await setQualityV3(false);
  try { await assertFails(qualityRows(q1, q1id, 'zone-01').doc('r1').get({ source: 'server' })); }
  finally { await setQualityV3(true); }
  const restored = await qualityRows(q1, q1id, 'zone-01').doc('r1').get({ source: 'server' });
  if (restored.data().rows[0].element !== 'Dalle A') throw new Error('Réception modifiée à la réactivation');
});
await t('Qualité V3 : T01 lit son périmètre privé', () => assertSucceeds(qualityRows(q1, q1id, 'zone-01').get()));
await t('Qualité V3 : T02 lit son périmètre privé', () => assertSucceeds(qualityRows(q2, q2id, 'zone-02').get()));
await t('Qualité V3 : T01 ne lit pas une réception de T02 par adresse directe', () => assertFails(qualityRows(q1, q2id, 'zone-02').doc('r2').get()));
await t('Qualité V3 : T02 ne liste pas les réceptions de T01', () => assertFails(qualityRows(q2, q1id, 'zone-01').get()));
await t('Qualité V3 : T01 ne lit pas une autre zone de son propre espace', () => assertFails(qualityRows(q1, q1id, 'zone-02').get()));
await t('Qualité V3 : le directeur lit le périmètre explicitement délégué', () => assertSucceeds(qualityRows(qDirector, q1id, 'zone-01').get()));
await t('Qualité V3 : le directeur ne lit pas un collaborateur non délégué', () => assertFails(qualityRows(qDirector, q2id, 'zone-02').get()));
await t('Qualité V3 : un administrateur sans droit Réception est refusé', () => assertFails(qualityRows(qAdmin, q1id, 'zone-01').get()));
await t('Qualité V3 : le mauvais service est refusé même avec une délégation', () => assertFails(qualityRows(qualityActor('quality-other-service'), q1id, 'zone-01').get()));
await t('Qualité V3 : un membre sans accès au projet est refusé', () => assertFails(qualityRows(qualityActor('quality-other-project'), q1id, 'zone-01').get()));
await t('Qualité V3 : une autre organisation est refusée', () => assertFails(qualityRows(other, q1id, 'zone-01').get()));
await t('Qualité V3 : le collaborateur ne modifie pas son périmètre en recette', () => assertFails(qualityGrant(q1, q1id).update({ zones: ['zone-01', 'zone-02'] })));
await t('Qualité V3 : aucun changement du contenu métier par le circuit de validation', () => assertFails(qualityRows(q1, q1id, 'zone-01').doc('r1').update({ deleted: true })));
await t('Qualité V3 : le directeur ne lit pas les habilitations privées du collaborateur', () => assertFails(qualityGrant(qDirector, q1id).get()));
await t('Qualité V3 : une requête transversale ne liste aucune réception', () => assertFails(qDirector.collectionGroup('receptions').get()));
await env.withSecurityRulesDisabled(c => c.firestore().collection('users').doc(q1id).update({ companyId: 'autre' }));
await t('Qualité V3 : le changement d’organisation active retire l’accès', () => assertFails(qualityRows(q1, q1id, 'zone-01').get()));
await env.withSecurityRulesDisabled(c => c.firestore().collection('users').doc(q1id).update({ companyId: 'quality-v3' }));
await env.withSecurityRulesDisabled(c => qualityProject(c.firestore()).update({ deleted: true }));
await t('Qualité V3 : un projet supprimé désactive la lecture de ses sous-collections', () => assertFails(qualityRows(q1, q1id, 'zone-01').get()));
await env.withSecurityRulesDisabled(c => qualityProject(c.firestore()).update({ deleted: false }));
const qReception = db => qualityRows(db, q1id, 'zone-01').doc('r1');
const qState = (uid, state, revision, history = [], at = firebase.firestore.FieldValue.serverTimestamp()) =>
  ({ workflow: { last: { uid, state, revision, at }, history } });
const qHistory = async db => {
  const workflow = (await qReception(db).get()).data().workflow;
  return [...workflow.history, workflow.last];
};
const qPersonalDay = (db, uid = q1id, zone = 'zone-01') => qualityRows(db, uid, zone).doc('2026-11-28-rec');
const draft = { id: '2026-11-28-rec', projectId: 'pilot', date: '2026-11-28', type: 'Ferraillage', rows: [], contentRev: 0 };
const privateRow = { id: 'ouvr1', zone: 'zone-01', niv: 'RDC', element: 'Muret', status: 'pending', obs: '', avec: '', classe: '' };
const rowPatch = (row, revision) => ({ rows: [row], contentRev: revision, contentIndex: 0 });
await t('Qualité V3 : un technicien crée son tableau unique avec le format existant', () => assertSucceeds(qPersonalDay(q1).set(draft)));
await t('Qualité V3 : même date et même type ne recréent pas le tableau', () => assertFails(qPersonalDay(q1).set(draft)));
await t('Qualité V3 : T02 ne crée pas un tableau au nom de T01', () => assertFails(qPersonalDay(q2).set(draft)));
await t('Qualité V3 : T02 crée son propre tableau pour la même date, le même type et la même zone', () => assertSucceeds(qPersonalDay(q2, q2id).set(draft)));
await t('Qualité V3 : un tableau du même jour et de la même zone reste privé', () => assertFails(qPersonalDay(q1, q2id).get()));
await t('Qualité V3 : création refusée dans une zone non affectée', () => assertFails(qPersonalDay(q1, q1id, 'zone-02').set(draft)));
await t('Qualité V3 : ni la date ni le type ne peuvent contourner l’identifiant du tableau', () => assertFails(qPersonalDay(q1).set({ ...draft, type: 'Bétonnage' })));
await t('Qualité V3 : une journée vide ne se soumet pas', () => assertFails(qPersonalDay(q1).update(qState(q1id, 'soumis', 1))));
await t('Qualité V3 : un ajout de ligne ne peut pas référencer une autre zone', () => assertFails(qPersonalDay(q1).update(rowPatch({ ...privateRow, zone: 'zone-02' }, 1))));
await t('Qualité V3 : le titulaire ajoute une ligne normale dans son tableau', () => assertSucceeds(qPersonalDay(q1).update(rowPatch(privateRow, 1))));
await t('Qualité V3 : le titulaire modifie une ligne, sans changer son identité', () => assertSucceeds(qPersonalDay(q1).update(rowPatch({ ...privateRow, obs: 'Contrôle prévu' }, 2))));
await t('Qualité V3 : le responsable délégué ne peut pas modifier la ligne du technicien', () => assertFails(qPersonalDay(qDirector).update(rowPatch({ ...privateRow, obs: 'Non autorisé' }, 3))));
await t('Qualité V3 : l’édition d’une ligne ne peut pas injecter une pièce ou un lien', () => assertFails(qPersonalDay(q1).update(rowPatch({ ...privateRow, pvIds: ['fixture-non-autorisée'] }, 3))));
await t('Qualité V3 : une ligne peut être soumise après édition', () => assertSucceeds(qPersonalDay(q1).update(qState(q1id, 'soumis', 1))));
await t('Qualité V3 : une journée soumise ne peut plus être éditée', () => assertFails(qPersonalDay(q1).update(rowPatch(privateRow, 3))));
await t('Qualité V3 : un membre ne valide pas son propre brouillon', () => assertFails(qReception(q1).update(qState(q1id, 'valide', 1))));
await t('Qualité V3 : le directeur ne valide pas une réception non soumise', () => assertFails(qReception(qDirector).update(qState(qDirId, 'valide', 1))));
await t('Qualité V3 : T02 ne soumet pas la réception de T01', () => assertFails(qReception(q2).update(qState(q2id, 'soumis', 1))));
await t('Qualité V3 : soumettre exige l’identité authentifiée', () => assertFails(qReception(q1).update(qState(qDirId, 'soumis', 1))));
await t('Qualité V3 : soumettre exige l’heure serveur', () => assertFails(qReception(q1).update(qState(q1id, 'soumis', 1, [], new Date(0)))));
await t('Qualité V3 : soumettre ne modifie pas le tableau métier', () => assertFails(qReception(q1).update({ ...qState(q1id, 'soumis', 1), rows: [] })));
await t('Qualité V3 : T01 soumet avec une trace serveur', () => assertSucceeds(qReception(q1).update(qState(q1id, 'soumis', 1))));
let qEvents = await qHistory(q1);
await t('Qualité V3 : une décision périmée est refusée', () => assertFails(qReception(qDirector).update(qState(qDirId, 'valide', 1, qEvents))));
await t('Qualité V3 : un technicien ne se valide pas lui-même', () => assertFails(qReception(q1).update(qState(q1id, 'valide', 2, qEvents))));
await env.withSecurityRulesDisabled(c => qualityGrant(c.firestore(), qDirId).update({ ['supervised.' + q1id + '.review']: false }));
await t('Qualité V3 : consulter sans délégation de validation laisse la lecture ouverte', () => assertSucceeds(qReception(qDirector).get()));
await t('Qualité V3 : consulter sans délégation de validation ne permet pas de valider', () => assertFails(qReception(qDirector).update(qState(qDirId, 'valide', 2, qEvents))));
await env.withSecurityRulesDisabled(c => qualityGrant(c.firestore(), qDirId).update({ ['supervised.' + q1id + '.review']: true }));
await t('Qualité V3 : une décision ne peut pas effacer l’historique', () => assertFails(qReception(qDirector).update(qState(qDirId, 'valide', 2))));
await t('Qualité V3 : la direction renvoie pour correction avec sa propre identité', () => assertSucceeds(qReception(qDirector).update(qState(qDirId, 'a_corriger', 2, qEvents))));
qEvents = await qHistory(q1);
await t('Qualité V3 : T01 soumet à nouveau après correction', () => assertSucceeds(qReception(q1).update(qState(q1id, 'soumis', 3, qEvents))));
qEvents = await qHistory(q1);
await t('Qualité V3 : la direction valide une soumission dans son périmètre', () => assertSucceeds(qReception(qDirector).update(qState(qDirId, 'valide', 4, qEvents))));
qEvents = await qHistory(q1);
await t('Qualité V3 : la réception validée garde sa décision finale', () => assertFails(qReception(qDirector).update(qState(qDirId, 'a_corriger', 5, qEvents))));
const qShare = (receiver, history = [], by = q1id) => ({ sharing: {
  last: { uid: receiver, by, at: firebase.firestore.FieldValue.serverTimestamp() }, history,
} });
await t('Qualité V3 : l’organisation externe ne peut pas être destinataire', () =>
  assertFails(qReception(q1).update(qShare(OTHER.uid))));
await t('Qualité V3 : un destinataire ne peut pas s’attribuer un partage', () =>
  assertFails(qReception(q2).update(qShare(q2id, [], q2id))));
await t('Qualité V3 : le titulaire partage un seul tableau avec un compte nommé', () =>
  assertSucceeds(qReception(q1).update(qShare(q2id))));
await t('Qualité V3 : le destinataire peut relire le tableau par sa référence', () =>
  assertSucceeds(qReception(q2).get({ source: 'server' })));
await t('Qualité V3 : un partage ne permet pas de lister les tableaux du titulaire', () =>
  assertFails(qualityRows(q2, q1id, 'zone-01').get({ source: 'server' })));
await t('Qualité V3 : l’administrateur non destinataire ne lit pas le tableau', () =>
  assertFails(qReception(qAdmin).get({ source: 'server' })));
await t('Qualité V3 : le destinataire ne modifie pas un tableau reçu', () =>
  assertFails(qReception(q2).update({ date: '2026-11-29' })));
const qSharedBefore = (await qReception(q1).get({ source: 'server' })).data().sharing.last;
await t('Qualité V3 : le titulaire peut retirer le partage', () =>
  assertSucceeds(qReception(q1).update(qShare('', [qSharedBefore]))));
await t('Qualité V3 : une ancienne référence ne rend plus le tableau après retrait', () =>
  assertFails(qReception(q2).get({ source: 'server' })));
const qLink = db => qReception(db).collection('qualityReferences').doc('ref-1');
const qLinkRecord = kind => ({ kind, target: 'fichier-1', by: q1id, at: firebase.firestore.FieldValue.serverTimestamp() });
await env.withSecurityRulesDisabled(c => qualityProject(c.firestore()).collection('m').doc('files').collection('r').doc('files__fichier-1')
  .set({ store: 'files', id: 'fichier-1', projectId: 'pilot', deleted: false }));
await t('Qualité V3 : le titulaire a besoin aussi du droit Fichiers', () => assertFails(qLink(q1).set(qLinkRecord('files'))));
await env.withSecurityRulesDisabled(c => qualityCompany(c.firestore()).collection('members').doc(q1id).update({ 'perms.files': 1 }));
await t('Qualité V3 : une pièce hors projet ou absente ne peut pas être référencée', () =>
  assertFails(qLink(q1).set({ ...qLinkRecord('files'), target: 'ailleurs' })));
await t('Qualité V3 : le titulaire rattache une référence du projet dont il a le droit de lecture', () =>
  assertSucceeds(qLink(q1).set(qLinkRecord('files'))));
const qDayProof = db => qualityRows(db, q1id, 'zone-01').doc('2026-11-27-rec');
await assertSucceeds(qDayProof(q1).set({ ...draft, id: '2026-11-27-rec', date: '2026-11-27' }));
await t('Qualité V3 : photos et PV du jour sur un brouillon et refus des catégories inconnues', async () => {
  await assertSucceeds(qDayProof(q1).collection('qualityReferences').doc('image').set({ ...qLinkRecord('files'), purpose: 'photo' }));
  await assertFails(qDayProof(q1).collection('qualityReferences').doc('invalide').set({ ...qLinkRecord('files'), purpose: 'autre' }));
  await assertFails(qReception(q1).collection('qualityReferences').doc('pv-tardif').set({ ...qLinkRecord('files'), purpose: 'pv' }));
});
await t('Qualité V3 : un autre technicien ne lit pas les liens du tableau', () =>
  assertFails(qLink(q2).get({ source: 'server' })));
await t('Qualité V3 : une référence seule ne permet pas d’ouvrir le document source', () =>
  assertFails(qualityProject(qDirector).collection('m').doc('files').collection('r').doc('files__fichier-1').get({ source: 'server' })));
await t('Qualité V3 : une référence ne peut pas être remplacée par une autre', () =>
  assertFails(qLink(q1).update({ target: 'autre' })));
await t('Qualité V3 : le retrait conserve la référence dans l’historique', () =>
  assertSucceeds(qLink(q1).update({ removedBy: q1id, removedAt: firebase.firestore.FieldValue.serverTimestamp() })));
await t('Qualité V3 : le titulaire ne peut pas effacer la trace', () => assertFails(qLink(q1).delete()));
const qUpload = db => qReception(db).collection('qualityUploads').doc('vobj_fictif');
await env.withSecurityRulesDisabled(c => qUpload(c.firestore()).set({ filename: 'preuve.pdf', sref: 'privé' }));
await t('Qualité V3 : le titulaire autorisé lit les métadonnées de ses pièces privées', () =>
  assertSucceeds(qUpload(q1).get({ source: 'server' })));
await t('Qualité V3 : un autre technicien ne lit pas les métadonnées de la pièce', () =>
  assertFails(qUpload(q2).get({ source: 'server' })));
await t('Qualité V3 : les métadonnées binaires sont écrites exclusivement par le service de transfert', () =>
  assertFails(qUpload(q1).update({ sref: 'écrasement' })));
const qAdminId = 'quality-admin';
const qScopePatch = (uid, state, revision, history = []) => ({ ...state, revision, history,
  last: { ...state, uid, at: firebase.firestore.FieldValue.serverTimestamp() } });
const qAssigned = { nodeId: 'n1', reviewerUid: qDirId, review: true, zones: ['zone-01'] };
await t('Qualité V3 : le technicien ne gère pas les affectations', () =>
  assertFails(qualityGrant(q1, q1id).set(qScopePatch(q1id, qAssigned, 1))));
await t('Qualité V3 : le technicien ne liste pas les affectations de l’organisation', () =>
  assertFails(qualityProject(q1).collection('qualityReceptionScopes').get({ source: 'server' })));
await t('Qualité V3 : le responsable délégué ne change pas une affectation', () =>
  assertFails(qualityGrant(qDirector, q1id).set(qScopePatch(qDirId, qAssigned, 1))));
await t('Qualité V3 : l’administrateur peut consulter la fiche d’affectation', () =>
  assertSucceeds(qualityGrant(qAdmin, q1id).get({ source: 'server' })));
await t('Qualité V3 : l’administrateur ne délègue pas une validation à un membre sans niveau Valider', () =>
  assertFails(qualityGrant(qAdmin, q1id).set(qScopePatch(qAdminId, { ...qAssigned, reviewerUid: q2id }, 1))));
await t('Qualité V3 : l’administrateur enregistre la délégation dans l’organigramme', () =>
  assertSucceeds(qualityGrant(qAdmin, q1id).set(qScopePatch(qAdminId, qAssigned, 1))));
await t('Qualité V3 : le responsable liste ses seules délégations', () =>
  assertSucceeds(qualityProject(qDirector).collection('qualityReceptionScopes').where('reviewerUid', '==', qDirId).get({ source: 'server' })));
await t('Qualité V3 : le droit de validation se lit dans l’affectation administrée', () =>
  assertSucceeds(qualityRows(qDirector, q1id, 'zone-01').get({ source: 'server' })));
const qPreviousAssignment = (await qualityGrant(qAdmin, q1id).get({ source: 'server' })).data();
const qRetired = { ...qAssigned, reviewerUid: '', review: false, zones: [] };
await t('Qualité V3 : une révision ancienne ne peut pas retirer une affectation', () =>
  assertFails(qualityGrant(qAdmin, q1id).set(qScopePatch(qAdminId, qRetired, 1))));
await t('Qualité V3 : retrait historisé par l’administrateur', () =>
  assertSucceeds(qualityGrant(qAdmin, q1id).set(qScopePatch(qAdminId, qRetired, 2, [qPreviousAssignment.last]))));
await t('Qualité V3 : une délégation historique ne rétablit pas un accès retiré', () =>
  assertFails(qualityRows(qDirector, q1id, 'zone-01').get({ source: 'server' })));
await t('Qualité V3 : une trace d’affectation retirée ne peut pas être supprimée', () => assertFails(qualityGrant(qAdmin, q1id).delete()));
await env.withSecurityRulesDisabled(c => qualityGrant(c.firestore(), q1id).delete());
await t('Qualité V3 : suppression de l’affectation, accès personnel révoqué', () => assertFails(qualityRows(q1, q1id, 'zone-01').get()));
await t('Qualité V3 : suppression de l’affectation, accès hiérarchique révoqué', () => assertFails(qualityRows(qDirector, q1id, 'zone-01').get()));

const officeUid = 'quality-office', office = qualityActor(officeUid);
const officeFiles = db => qualityProject(db).collection('qualityOffice').doc(officeUid)
  .collection('modules').doc('files').collection('references');
const docOffice = db => officeFiles(db).doc('preuve-bureau');
const assignOffice = (enabled, revision, history = []) => {
  const grant = { office: enabled, zones: [], nodeId: 'bureau', reviewerUid: enabled ? qDirId : '', review: false };
  return qualityGrant(qAdmin, officeUid).set({ ...grant, revision, history, supervised: {},
    last: { ...grant, uid: 'quality-admin', at: firebase.firestore.FieldValue.serverTimestamp() } });
};
await env.withSecurityRulesDisabled(async ctx => {
  const db = ctx.firestore();
  await db.collection('users').doc(officeUid).set({ companyId: 'quality-v3' });
  await qualityCompany(db).collection('members').doc(officeUid).set({
    service: 'qualite', perms: { projet: 1, files: 1, reception: 0 }, projects: ['pilot'],
  });
  await qualityCompany(db).collection('members').doc(qDirId).update({ 'perms.files': 1 });
  await qualityCompany(db).collection('members').doc(qAdminId).update({ 'perms.reserves': 2 });
  await qualityCompany(db).collection('members').doc(officeUid).update({ 'perms.reserves': 1 });
  await qualityProject(db).collection('m').doc('files').collection('r').doc('files__preuve-bureau').set({
    store: 'files', id: 'preuve-bureau', projectId: 'pilot', data: '{"name":"Pièce fictive"}',
  });
});
await t('Bureau Qualité : attribuer une délégation sans ouvrir la validation technique', async () => {
  await assertSucceeds(assignOffice(true, 1));
  await assertSucceeds(qualityGrant(office, officeUid).get({ source: 'server' }));
  await assertFails(qualityRows(office, q2id, 'zone-02').doc('r2').get({ source: 'server' }));
});
const officeRefData = { by: officeUid, at: firebase.firestore.FieldValue.serverTimestamp() };
await t('Bureau Qualité : rattacher un document existant et refuser une source absente', async () => {
  await assertSucceeds(docOffice(office).set(officeRefData));
  await assertFails(officeFiles(office).doc('absent').set(officeRefData));
});
await t('Bureau Qualité : consultation déléguée en lecture seule et isolation du périmètre', async () => {
  await assertSucceeds(officeFiles(qDirector).get({ source: 'server' }));
  await assertFails(docOffice(qDirector).delete());
  await assertFails(docOffice(qAdmin).get({ source: 'server' }));
  await assertFails(officeFiles(q1).get({ source: 'server' }));
  await assertFails(docOffice(other).get({ source: 'server' }));
});
await t('Bureau Qualité : révocation immédiate avec conservation de la référence', async () => {
  const granted = (await qualityGrant(qAdmin, officeUid).get({ source: 'server' })).data();
  await assertSucceeds(assignOffice(false, 2, [granted.last]));
  await assertFails(docOffice(office).get({ source: 'server' }));
  await assertFails(docOffice(qDirector).get({ source: 'server' }));
  const revoked = (await qualityGrant(qAdmin, officeUid).get({ source: 'server' })).data();
  await assertSucceeds(assignOffice(true, 3, [...revoked.history, revoked.last]));
  if (!(await docOffice(office).get({ source: 'server' })).exists) throw new Error('Référence perdue');
});
const officeTask = db => qualityProject(db).collection('qualityOffice').doc(officeUid)
  .collection('modules').doc('reserves').collection('references').doc('unique');
await env.withSecurityRulesDisabled(ctx => qualityProject(ctx.firestore()).collection('m').doc('reserves')
  .collection('r').doc('tasks__unique').set({ store: 'tasks', id: 'unique', projectId: 'pilot' }));
await t('Bureau Qualité : seul le gestionnaire habilité peut affecter une tâche à un autre membre', async () => {
  const assignment = by => ({ by, at: firebase.firestore.FieldValue.serverTimestamp() });
  await assertFails(officeTask(qDirector).set(assignment(qDirId)));
  await assertFails(officeTask(qAdmin).set(assignment(officeUid)));
  await assertSucceeds(officeTask(qAdmin).set(assignment(qAdminId)));
  await assertSucceeds(officeTask(office).get({ source: 'server' }));
});
const registerRef = db => qualityProject(db).collection('qualityOffice').doc(officeUid).collection('registers').doc('s_registre');
const registerRow = db => registerRef(db).collection('rows').doc('d_ligne');
const officeRow = (rev, by = officeUid) => ({ values: '{"visa":"Contrôle fictif"}', day: '2026-12-01', rev, by,
  at: firebase.firestore.FieldValue.serverTimestamp() });
await t('Tableaux Qualité : création nominative, version de ligne et auteur vérifiés', async () => {
  await assertSucceeds(registerRef(office).set({ ...officeRefData, schema: '{"nom":"Contrôles"}' }));
  await assertFails(registerRow(office).set(officeRow(2)));
  await assertSucceeds(registerRow(office).set(officeRow(1)));
  await assertFails(registerRow(office).set(officeRow(2, qDirId)));
  await assertSucceeds(registerRow(office).set(officeRow(2)));
  await assertFails(registerRow(office).set(officeRow(2)));
});
await t('Tableaux Qualité : lecture déléguée sans écriture et refus des autres comptes', async () => {
  await assertSucceeds(registerRow(qDirector).get({ source: 'server' }));
  await assertFails(registerRow(qDirector).set(officeRow(3, qDirId)));
  await assertFails(registerRow(q1).get({ source: 'server' }));
  await assertFails(registerRef(qAdmin).get({ source: 'server' }));
  await assertFails(registerRow(other).get({ source: 'server' }));
});
const terrainRegister = (db, zone = 'zone-02') => qualityRows(db, q2id, zone).parent.collection('registers').doc('s_terrain');
const terrainSchema = rev => ({ schema: '{"nom":"Finitions"}', by: q2id, at: firebase.firestore.FieldValue.serverTimestamp(), rev });
await t('Tableaux terrain : le titulaire crée et modifie son modèle personnel dans la zone autorisée', async () => {
  await assertSucceeds(terrainRegister(q2).set(terrainSchema(1)));
  await assertSucceeds(terrainRegister(q2).set(terrainSchema(2)));
  await assertFails(terrainRegister(q2).set(terrainSchema(2)));
  await assertFails(terrainRegister(q2, 'hors-zone').set(terrainSchema(1)));
});
await t('Tableaux terrain : la lecture des modèles et lignes reste réservée au titulaire', async () => {
  const row = db => terrainRegister(db).collection('rows').doc('d_finition');
  await assertSucceeds(row(q2).set(officeRow(1, q2id)));
  await assertFails(row(qDirector).get({ source: 'server' }));
  await assertFails(row(q1).get({ source: 'server' }));
  await assertFails(terrainRegister(qAdmin).get({ source: 'server' }));
  await assertFails(terrainRegister(other).get({ source: 'server' }));
});
await t('Supervision Qualité : une adhésion expirée ferme les lectures déléguées', async () => {
  const setExpiry = until => env.withSecurityRulesDisabled(ctx =>
    qualityCompany(ctx.firestore()).collection('members').doc(qDirId).update({ until }));
  await setExpiry(new Date(0));
  try {
    await assertFails(officeFiles(qDirector).get({ source: 'server' }));
    await assertFails(registerRow(qDirector).get({ source: 'server' }));
  } finally { await setExpiry(firebase.firestore.FieldValue.delete()); }
  await assertSucceeds(officeFiles(qDirector).get({ source: 'server' }));
});

// ---- Quality Collaboration : source commune structurée par ouvrage (qualityRows), rôles et zones appliqués par le serveur ----
{
  const ST = () => firebase.firestore.FieldValue.serverTimestamp();
  const QCO = 'qc-org', QCP = 'qcp';
  const qcA = env.authenticatedContext('qcA').firestore(), qcB = env.authenticatedContext('qcB').firestore(), qcC = env.authenticatedContext('qcC').firestore();
  const qcD = env.authenticatedContext('qcD').firestore(), qcR = env.authenticatedContext('qcR').firestore(), qcZ = env.authenticatedContext('qcZ').firestore();
  const proj = (db, pid = QCP, cid = QCO) => db.collection('companies').doc(cid).collection('projects').doc(pid);
  const row = (db, id, pid = QCP, cid = QCO) => proj(db, pid, cid).collection('qualityRows').doc(id);
  const opaque = (db, id) => proj(db).collection('m').doc('reception').collection('r').doc(id);
  const missions = { qcB: { role: 'terrain', zones: ['1', '2'], state: 'active' }, qcC: { role: 'administratif', zones: ['1', '2'], state: 'active' }, qcR: { role: 'consultation', zones: [], state: 'revoked' },
    qcM: { role: 'mixte', zones: ['1'], state: 'active' }, qcV: { role: 'consultation', zones: ['1'], state: 'active' }, qcS: { role: 'terrain', zones: ['1'], state: 'suspended' } };
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await db.collection('companies').doc(QCO).set({ name: 'Org QC', plan: 'business', planStatus: 'actif' });
    await db.collection('companies').doc('qc-org2').set({ name: 'Autre org', plan: 'business', planStatus: 'actif' });
    for (const [uid, admin, cid] of [['qcA', true, QCO], ['qcB', false, QCO], ['qcC', false, QCO], ['qcD', false, QCO], ['qcR', false, QCO], ['qcZ', true, 'qc-org2'], ['qcM', false, QCO], ['qcV', false, QCO], ['qcS', false, QCO]]) {
      await db.collection('users').doc(uid).set({ companyId: cid });
      await db.collection('companies').doc(cid).collection('members').doc(uid).set({ name: uid, admin, perms: { projet: admin ? 4 : 1, reception: admin ? 4 : 2 }, allProjects: admin, projects: admin ? [] : [QCP], service: 'qualite' });
    }
    await proj(db).set({ name: 'Projet QC', teamEnabled: false, teamUids: [], qcollabOn: true, qcollab: missions });
    await proj(db, 'qcp2').set({ name: 'Projet QC 2', teamEnabled: false, teamUids: [], qcollabOn: true, qcollab: {} });
    await proj(db, 'qcp-off').set({ name: 'Projet historique', teamEnabled: false, teamUids: [], qcollabOn: false });
    await proj(db, 'zp', 'qc-org2').set({ name: 'Projet autre org', teamEnabled: false, teamUids: [], qcollabOn: true, qcollab: {} });
    await row(db, 'z3').set({ id: 'z3', dayId: 'd1', date: '2026-12-12', type: 'Ferraillage', zone: '3', t: { element: 'Voile zone 3', status: 'pending' }, a: {}, rev: 1, by: 'qcA', at: new Date(), createdBy: 'qcA', createdAt: new Date(), deleted: false });
    await opaque(db, 'receptions__d1').set({ store: 'receptions', id: 'd1', projectId: QCP, data: '{"rows":[]}', srv: new Date(), updatedAt: 1 });
    await opaque(db, 'dsmodeles__m1').set({ store: 'dsmodeles', id: 'm1', projectId: QCP, data: '{}', srv: new Date(), updatedAt: 1 });
  });
  const created = (id, zone, t, a = {}, by = 'qcB') => ({ id, dayId: 'dB', date: '2026-12-12', type: 'Ferraillage', zone, t, a, rev: 1, by, at: ST(), createdBy: by, createdAt: ST(), deleted: false });
  await t('QC 2 : B (terrain zones 1-2) crée un ouvrage en zone 1 (champs terrain seulement)', () => assertSucceeds(row(qcB, 'r1').set(created('r1', '1', { element: 'Poteau P1', status: 'pending', obs: '' }))));
  await t('QC 7 : REFUS de créer en zone non attribuée (zone 3)', () => assertFails(row(qcB, 'r3').set(created('r3', '3', { element: 'X' }))));
  await t('QC 8 : REFUS à B (terrain) de créer avec un champ administratif (PV)', () => assertFails(row(qcB, 'r2').set(created('r2', '1', { element: 'X' }, { pvFiles: ['pv1'] }))));
  await t('QC 8 : REFUS de cacher un champ administratif dans les champs terrain', () => assertFails(row(qcB, 'r2').set(created('r2', '1', { element: 'X', pvRecu: true }))));
  await t('QC 8 : REFUS à C (administratif) de créer un ouvrage', () => assertFails(row(qcC, 'r4').set(created('r4', '1', { element: 'X' }, {}, 'qcC'))));
  await t('QC 3 : l’ouvrage de B apparaît chez C et chez A', async () => { await assertSucceeds(row(qcC, 'r1').get({ source: 'server' })); await assertSucceeds(row(qcA, 'r1').get({ source: 'server' })); });
  const upd = async (db, id, change, by) => { const cur = (await row(db, id).get({ source: 'server' })).data(); return row(db, id).set({ ...cur, ...change(cur), rev: cur.rev + 1, by, at: ST() }); };
  await t('QC 4 : C ajoute PV (fichiers + reçu) et Listing — structures complètes', () => assertSucceeds(upd(qcC, 'r1', cur => ({ a: { ...cur.a, pvFiles: ['pv1'], pvRecu: true, listingFiles: ['l1'], ctl: { pv: { state: 'todo' } } } }), 'qcC')));
  await t('QC 5 : B et A consultent les documents de C', async () => { const d = await assertSucceeds(row(qcB, 'r1').get({ source: 'server' })); if (!(d.data().a.pvFiles || []).includes('pv1')) throw new Error('PV absent'); await assertSucceeds(row(qcA, 'r1').get({ source: 'server' })); });
  await t('QC 8 : REFUS à C de modifier un champ terrain (statut)', () => assertFails(upd(qcC, 'r1', cur => ({ t: { ...cur.t, status: 'ok' } }), 'qcC')));
  await t('QC 8 : REFUS à B de modifier un champ administratif (PV)', () => assertFails(upd(qcB, 'r1', cur => ({ a: { ...cur.a, pvRecu: false } }), 'qcB')));
  await t('QC 6 : B modifie le statut (révision suivante) avec historique dans la même écriture', async () => {
    const cur = (await row(qcB, 'r1').get({ source: 'server' })).data(), b = qcB.batch();
    b.set(row(qcB, 'r1'), { ...cur, t: { ...cur.t, status: 'ok' }, rev: cur.rev + 1, by: 'qcB', at: ST() });
    b.set(row(qcB, 'r1').collection('h').doc('h' + (cur.rev + 1)), { rev: cur.rev + 1, by: 'qcB', at: ST(), fields: ['t.status'], conflicts: 0, motif: '' });
    await assertSucceeds(b.commit());
  });
  await t('QC 6 : REFUS d’une écriture aveugle (même révision : modification concurrente perdue sinon)', async () => {
    const cur = (await row(qcB, 'r1').get({ source: 'server' })).data();
    await assertFails(row(qcB, 'r1').set({ ...cur, t: { ...cur.t, obs: 'écrase' }, rev: cur.rev, by: 'qcB', at: ST() }));
  });
  await t('QC : REFUS d’usurper l’auteur ou l’heure', async () => {
    const cur = (await row(qcB, 'r1').get({ source: 'server' })).data();
    await assertFails(row(qcB, 'r1').set({ ...cur, t: { ...cur.t, obs: 'x' }, rev: cur.rev + 1, by: 'qcC', at: ST() }));
    await assertFails(row(qcB, 'r1').set({ ...cur, t: { ...cur.t, obs: 'x' }, rev: cur.rev + 1, by: 'qcB', at: new Date(0) }));
  });
  await t('QC : REFUS d’un historique au nom d’un autre', () => assertFails(row(qcB, 'r1').collection('h').doc('faux').set({ rev: 99, by: 'qcC', at: ST(), fields: [], conflicts: 0, motif: '' })));
  await t('QC 7 : REFUS de lire une zone non attribuée (zone 3) ; liste filtrée par zones autorisée, liste complète refusée', async () => {
    await assertFails(row(qcB, 'z3').get({ source: 'server' }));
    await assertSucceeds(proj(qcB).collection('qualityRows').where('zone', 'in', ['1', '2']).get({ source: 'server' }));
    await assertFails(proj(qcB).collection('qualityRows').get({ source: 'server' }));
    await assertSucceeds(proj(qcA).collection('qualityRows').get({ source: 'server' }));
  });
  await t('QC 7 : REFUS au terrain de déplacer un ouvrage vers une autre zone ; REFUS de supprimer (même responsable)', async () => {
    await assertFails(upd(qcB, 'r1', () => ({ zone: '2' }), 'qcB'));
    await assertFails(row(qcA, 'r1').delete());
  });
  await t('QC 7 : les jours de réception opaques (toutes zones) sont refusés aux missions restreintes, pas les autres enregistrements du module', async () => {
    await assertFails(opaque(qcB, 'receptions__d1').get({ source: 'server' }));
    await assertFails(opaque(qcB, 'receptions__d2').set({ store: 'receptions', id: 'd2', projectId: QCP, data: '{}', srv: ST(), updatedAt: 2 }));
    await assertSucceeds(opaque(qcB, 'dsmodeles__m1').get({ source: 'server' }));
    await assertSucceeds(proj(qcB).collection('m').doc('reception').collection('r').where('store', 'in', ['dsmodeles', 'dsdossiers']).get({ source: 'server' }));
    await assertSucceeds(opaque(qcA, 'receptions__d1').get({ source: 'server' }));
  });
  await t('QC : le rôle n’est jamais transmis par le client (REFUS qu’un membre écrive sa propre mission)', async () => {
    await assertFails(proj(qcB).update({ qcollab: { ...missions, qcB: { role: 'responsable', zones: [], state: 'active' } } }));
    await assertFails(proj(qcB).update({ qcollabOn: false }));
  });
  await t('QC 9 : ajout d’un quatrième collaborateur (D, terrain zone 3) par l’administrateur, D crée en zone 3', async () => {
    await assertSucceeds(proj(qcA).update({ qcollab: { ...missions, qcD: { role: 'terrain', zones: ['3'], state: 'active' } } }));
    await assertSucceeds(row(qcD, 'r5').set(created('r5', '3', { element: 'Dalle D3' }, {}, 'qcD')));
    await assertFails(row(qcD, 'r1').get({ source: 'server' }));
  });
  await t('QC 10 : transfert de zone par le responsable, historique conservé', async () => {
    await assertSucceeds(upd(qcA, 'r1', () => ({ zone: '3' }), 'qcA'));
    await assertSucceeds(row(qcD, 'r1').get({ source: 'server' }));
    await assertSucceeds(row(qcA, 'r1').collection('h').doc('h3').get({ source: 'server' }));
  });
  await t('QC 11 : révocation — membre révoqué refusé en lecture et en écriture, même dans ses anciennes zones', async () => {
    await assertFails(row(qcR, 'r5').get({ source: 'server' }));
    await assertFails(row(qcR, 'r6').set(created('r6', '1', { element: 'X' }, {}, 'qcR')));
    await assertFails(opaque(qcR, 'receptions__d1').get({ source: 'server' }));
    await assertSucceeds(proj(qcA).update({ qcollab: { ...missions, qcB: { role: 'consultation', zones: [], state: 'revoked' }, qcD: { role: 'terrain', zones: ['3'], state: 'active' } } }));
    await assertFails(row(qcB, 'r7').set(created('r7', '1', { element: 'Après révocation' })));
  });
  await t('QC 15 : isolation entre projets et organisations ; projet non collaboratif fermé à qualityRows', async () => {
    await assertFails(row(qcC, 'x1', 'qcp2').set(created('x1', '1', { element: 'X' }, {}, 'qcC')));
    await assertFails(row(qcZ, 'r1').get({ source: 'server' }));
    await assertFails(row(qcA, 'y1', 'zp', 'qc-org2').get({ source: 'server' }));
    await assertFails(row(qcA, 'o1', 'qcp-off').set(created('o1', '1', { element: 'X' }, {}, 'qcA')));
  });
  await t('QC : un membre non administrateur ne peut pas créer un projet déjà « collaboratif »', () => assertFails(proj(qcC, 'qcp-new').set({ name: 'X', teamEnabled: false, teamUids: [], affectations: [], qcollabOn: true, qcollab: {} })));
  // v1.0.394 : rôles Mixte / Consultation / suspendu, et lecture d'une ligne absente (création en transaction)
  const qcM = env.authenticatedContext('qcM').firestore(), qcV = env.authenticatedContext('qcV').firestore(), qcS = env.authenticatedContext('qcS').firestore();
  await t('QC 16 : transaction de création — B lit une ligne encore absente (sans rien révéler), un autre projet reste fermé', async () => {
    await assertSucceeds(row(qcB, 'absent-1').get());
    await assertFails(row(qcB, 'absent-1', 'qcp2').get());
    await assertFails(row(qcZ, 'absent-1').get());
  });
  await t('QC 17 : Mixte (zone 1) crée avec champs terrain ET administratifs, refusé en zone 2', async () => {
    await assertSucceeds(row(qcM, 'm1').set(created('m1', '1', { element: 'Poutre M1', status: 'pending' }, { pvRecu: true, listingFiles: ['lm1'] }, 'qcM')));
    await assertFails(row(qcM, 'm2').set(created('m2', '2', { element: 'Poutre M2' }, {}, 'qcM')));
    const d = (await row(qcM, 'm1').get()).data();
    await assertSucceeds(row(qcM, 'm1').update({ 't.status': 'ok', 'a.pvLivre': true, rev: d.rev + 1, by: 'qcM', at: ST() }));
  });
  await t('QC 18 : Consultation lit sa zone, ne crée ni ne modifie rien', async () => {
    await assertSucceeds(row(qcV, 'm1').get());
    await assertFails(row(qcV, 'z3').get());
    await assertFails(row(qcV, 'v1').set(created('v1', '1', { element: 'X' }, {}, 'qcV')));
    const d = (await row(qcV, 'm1').get()).data();
    await assertFails(row(qcV, 'm1').update({ 't.obs': 'lecture seule', rev: d.rev + 1, by: 'qcV', at: ST() }));
    await assertFails(row(qcV, 'm1').update({ 'a.pvRecu': false, rev: d.rev + 1, by: 'qcV', at: ST() }));
  });
  await t('QC 19 : mission suspendue — ni lecture ni écriture', async () => {
    await assertFails(row(qcS, 'm1').get());
    await assertFails(row(qcS, 's1').set(created('s1', '1', { element: 'X' }, {}, 'qcS')));
  });
}
log(`\n${fails ? fails + ' ÉCHEC(S)' : 'TOUT OK'} — ${out.length} vérifications`);
fs.writeFileSync(O + '/rules-test.txt', out.join('\n') + '\n');

await env.cleanup();
process.exit(fails ? 1 : 0);
