import { spawn } from 'node:child_process';
import { connect } from 'node:http2';
import { connect as connectTcp } from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

const projectId = 'siteteam-staging-fixture';
const storageBucket = projectId + '.firebasestorage.app';
const port = 8795;
const env = { ...process.env, GOOGLE_CLOUD_PROJECT: projectId, SITETEAM_BUCKET: storageBucket, PORT: String(port),
  FIRESTORE_EMULATOR_HOST: '127.0.0.1:8082', FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9101',
  FIREBASE_STORAGE_EMULATOR_HOST: '127.0.0.1:9201' };
Object.assign(process.env, env);
const app = initializeApp({ projectId, storageBucket });
const auth = getAuth(app), db = getFirestore(app), bucket = getStorage(app).bucket();
const nonce = Date.now();
const email = 'fixture-transfer-' + nonce + '@example.invalid', password = 'fixtures-local-only';
const { uid } = await auth.createUser({ email, password });
const org = 'proof-transfer-' + nonce, path = 'companies/' + org, project = path + '/projects/proof';
const scope = project + '/storageServices/aut_0';
const refs = ['users/' + uid, path, path + '/members/' + uid, project, project + '/storagePolicy/default',
  scope, scope + '/members/' + uid].map(value => db.doc(value));
const settings = db.doc('config/services');
const previousSettings = await settings.get();
let proc, client, reviewer;
const archiveObjects = [];
try {
  await Promise.all([
    refs[0].set({ companyId: org }), refs[1].set({ kind: 'service', svcKey: 'aut_0', plan: 'pro' }),
    refs[2].set({ allProjects: true, perms: { files: 2 } }), refs[3].set({ name: 'Fictif' }),
    settings.set({ storage: true, maxMb: 1 }),
  ]);
  const login = await fetch('http://127.0.0.1:9101/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const authResult = await login.json();
  assert.equal(login.status, 200, authResult.error?.message);
  proc = spawn(process.execPath, ['server.mjs'], { env, stdio: 'inherit' });
  const deadline = Date.now() + 15_000;
  for (;;) {
    const socket = connectTcp(port, '127.0.0.1');
    try {
      await once(socket, 'connect');
      break;
    } catch (error) {
      if (proc.exitCode !== null || Date.now() >= deadline) throw error;
      await delay(100);
    } finally {
      socket.destroy();
    }
  }
  client = connect('http://127.0.0.1:' + port);
  await once(client, 'connect');
  const requestPath = (method, url, body, token = authResult.idToken, headers = {}) => new Promise((resolve, reject) => {
    const req = client.request({ ':method': method, ':path': url, authorization: 'Bearer ' + token, ...headers });
    let status, data = '';
    req.on('response', headers => { status = headers[':status']; });
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => resolve({ status, data }));
    req.on('error', reject);
    req.end(body);
  });
  const request = (method, object, body, token, headers) => requestPath(method, '/v1/objects/' + object, body, token, headers);
  const upload = await request('POST', project + '/files', 'données fictives');
  assert.equal(upload.status, 201, upload.data);
  const { sref } = JSON.parse(upload.data);
  assert.deepEqual(await request('GET', sref), { status: 200, data: 'données fictives' });
  await refs[2].update({ until: new Date(1000) });
  assert.equal((await request('DELETE', sref)).status, 403);
  await refs[2].update({ until: null });
  assert.equal((await request('DELETE', sref)).status, 204);
  await Promise.all([refs[4].set({ requireService: true }), refs[5].set({ enabled: true }),
    refs[6].set({ organizationId: org, perms: { files: 2 } })]);
  assert.equal((await request('POST', project + '/files', 'hors classement')).status, 403);
  const scoped = project + '/services/aut_0/files';
  assert.equal((await request('POST', scoped, Buffer.alloc(1024 * 1024 + 1))).status, 413);
  const scopedUpload = await request('POST', scoped, 'preuve cloisonnée');
  assert.equal(scopedUpload.status, 201);
  const scopedRef = JSON.parse(scopedUpload.data).sref;
  assert.equal((await request('GET', scopedRef.replace('/aut_0/', '/aut_1/'))).status, 403);
  await refs[6].delete();
  assert.equal((await request('GET', scopedRef)).status, 403);
  await refs[6].set({ organizationId: org, perms: { files: 2 } });
  assert.equal((await request('DELETE', scopedRef)).status, 204);
  const sub = '2026-11-30-rec', zone = 'Zone A', hex = Buffer.from(zone).toString('hex');
  const day = db.doc(project + '/qualityReceptionMembers/' + uid + '/zones/' + zone + '/receptions/' + sub);
  const subjectScope = db.doc(project + '/qualityReceptionScopes/' + uid);
  reviewer = await auth.createUser({ email: 'quality-reviewer-' + nonce + '@example.invalid', password });
  const reviewerProfile = db.doc('users/' + reviewer.uid);
  const reviewerMember = db.doc(path + '/members/' + reviewer.uid);
  refs.push(day, subjectScope, reviewerProfile, reviewerMember);
  await Promise.all([
    refs[1].set({ kind: 'org', plan: 'enterprise', qualityV3: true }),
    refs[2].set({ service: 'qualite', allProjects: true, perms: { files: 2, reception: 2 } }),
    reviewerProfile.set({ companyId: org }),
    reviewerMember.set({ service: 'qualite', allProjects: true, perms: { files: 1, reception: 1 } }),
    day.set({ date: '2026-11-30', rows: [] }),
    subjectScope.set({ zones: [zone], revision: 1, reviewerUid: reviewer.uid }),
  ]);
  const loginReview = await fetch('http://127.0.0.1:9101/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: reviewer.email, password, returnSecureToken: true }),
  });
  assert.equal(loginReview.status, 200);
  const reviewToken = (await loginReview.json()).idToken;
  const piece = project + '/qualityReceptionFiles/' + uid + '/' + hex + '/' + sub;
  const nameHeader = { 'x-siteteam-filename': encodeURIComponent('Pièce fictive.pdf') };
  assert.equal((await request('POST', piece, 'privé', reviewToken, nameHeader)).status, 403);
  const evidence = { ...nameHeader, 'x-siteteam-evidence': 'pv' };
  assert.equal((await request('POST', piece, 'preuve privée', undefined, { ...evidence, 'content-type': 'image/jpeg' })).status, 400);
  const uploaded = await request('POST', piece, 'preuve privée', undefined, { ...evidence, 'content-type': 'application/pdf' });
  assert.equal(uploaded.status, 201, uploaded.data);
  const privateRef = JSON.parse(uploaded.data).sref;
  const registry = day.collection('qualityUploads').doc(privateRef.split('/').at(-1));
  refs.push(registry);
  assert.equal((await registry.get()).data().filename, 'Pièce fictive.pdf');
  assert.equal((await registry.get()).data().evidence, 'pv');
  assert.deepEqual(await request('GET', privateRef), { status: 200, data: 'preuve privée' });
  assert.deepEqual(await request('GET', privateRef, undefined, reviewToken), { status: 200, data: 'preuve privée' });
  await refs[1].update({ qualityV3: false });
  assert.equal((await request('GET', privateRef)).status, 403);
  await refs[1].update({ qualityV3: true });
  assert.equal((await request('GET', privateRef)).status, 200);
  await subjectScope.update({ reviewerUid: '' });
  assert.equal((await request('GET', privateRef, undefined, reviewToken)).status, 403);
  await day.update({ workflow: { last: { state: 'soumis' } } });
  assert.equal((await request('POST', piece, 'tardif', undefined, nameHeader)).status, 403);
  assert.equal((await request('DELETE', privateRef)).status, 403);
  await day.update({ workflow: { last: { state: 'a_corriger' } } });
  assert.equal((await request('DELETE', privateRef)).status, 204);
  assert.ok((await registry.get()).data().removedAt);
  assert.equal((await request('GET', privateRef)).status, 403);
  const mandate = db.doc(project + '/qualityMandates/q_fixture');
  const work = mandate.collection('works').doc('w_fixture');
  const grant = mandate.collection('delegates').doc(reviewer.uid);
  const draft = work.collection('recolement').doc('current');
  const receipt = work.collection('recolementAttestations').doc('a_3');
  const evidenceLink = work.collection('evidence').doc('lab-28__fixture');
  const file = db.doc(project + '/m/files/r/files__fixture');
  refs.push(mandate, work, grant, draft, receipt, evidenceLink, file);
  const requirements = ['lab-28'];
  await Promise.all([
    mandate.set({ holder: uid, revision: 1 }), work.set({ revision: 1 }),
    reviewerMember.set({ service: 'qualite', allProjects: true, perms: { files: 3, projet: 1, reception: 1 } }),
    draft.set({ author: uid, state: 'a-revoir', requirements, revision: 2,
      event: { state: 'a-revoir', by: uid, requirements }, history: [] }),
    evidenceLink.set({ kind: 'lab-28', file: 'fixture', fileRevision: 41, revision: 2, state: 'accepte',
      author: uid, event: { state: 'accepte', by: reviewer.uid } }),
    file.set({ id: 'fixture', store: 'files', projectId: 'proof', updatedAt: 42 }),
  ]);
  const validation = '/v1/quality-recolement/' + org + '/proof/q_fixture/w_fixture/2';
  const review = () => requestPath('POST', validation, undefined, reviewToken);
  assert.equal((await review()).status, 403);
  await grant.set({ epoch: 1, read: true, review: true });
  assert.equal((await review()).status, 409);
  assert.ok(!(await receipt.get()).exists);
  await file.update({ updatedAt: 41 });
  const reviews = await Promise.all([review(), review()]);
  assert.deepEqual(reviews.map(result => result.status).sort(), [201, 409], JSON.stringify(reviews));
  assert.equal((await draft.get()).data().state, 'atteste-documentaire');
  assert.equal((await receipt.get()).data().evidence[0].fileRevision, 41);
  await mandate.update({ revision: 2 });
  assert.equal((await review()).status, 403);
  await refs[2].update({ admin: true });
  const original = await request('POST', scoped, 'archive GED fictive');
  assert.equal(original.status, 201, original.data);
  const originalPath = JSON.parse(original.data).sref;
  const archivePath = project + '/qualityLibraryArchives/archive-fixture/102';
  archiveObjects.push(originalPath, archivePath);
  const folder = db.doc(project + '/qualityLibrary/f_archive');
  const archiveLink = folder.collection('references').doc('archive-fixture');
  const archiveSource = db.doc(project + '/m/files/r/files__archive-fixture');
  refs.push(folder, archiveLink, archiveSource);
  await Promise.all([
    folder.set({ name: 'Archive de recette' }),
    archiveLink.set({ file: 'archive-fixture', fileRevision: 102 }),
    archiveSource.set({ store: 'files', id: 'archive-fixture', projectId: 'proof', updatedAt: 102,
      data: JSON.stringify({ id: 'archive-fixture', projectId: 'proof', sref: originalPath }) }),
  ]);
  const archive = '/v1/quality-library-archive/' + org + '/proof/f_archive/archive-fixture/102';
  assert.equal((await requestPath('POST', archive, undefined, reviewToken)).status, 403);
  assert.deepEqual(await requestPath('POST', archive), { status: 201, data: '{"archived":true}' });
  assert.equal((await requestPath('POST', archive)).status, 200);
  assert.equal((await request('DELETE', archivePath)).status, 404);
  assert.equal((await request('DELETE', originalPath)).status, 204);
  await archiveLink.update({ fileRevision: 103, event: { previousFileRevision: 102 } });
  assert.deepEqual(await requestPath('GET', archive), { status: 200, data: 'archive GED fictive' });
  await refs[6].delete();
  assert.equal((await requestPath('GET', archive)).status, 403);
  await refs[6].set({ organizationId: org, perms: { files: 2 } });
  await settings.update({ storage: false });
  assert.equal((await request('POST', scoped, 'stockage désactivé')).status, 403);
  await auth.updateUser(uid, { disabled: true });
  assert.equal((await request('GET', sref)).status, 401);
  console.log('HTTP/2 et Admin SDK : transferts, pièces privées, révocation, archive GED et attestation documentaire concurrente vérifiées.');
} finally {
  client?.destroy();
  proc?.kill();
  await Promise.all([...refs.map(ref => ref.delete()), auth.deleteUser(uid), reviewer ? auth.deleteUser(reviewer.uid) : null,
    previousSettings.exists ? settings.set(previousSettings.data()) : settings.delete(),
    ...archiveObjects.map(object => bucket.file(object).delete({ ignoreNotFound: true }))]);
  await deleteApp(app);
}
