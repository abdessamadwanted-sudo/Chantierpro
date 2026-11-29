import { spawn } from 'node:child_process';
import { connect } from 'node:http2';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = 'siteteam-staging-fixture';
const storageBucket = projectId + '.firebasestorage.app';
const port = 8795;
const env = { ...process.env, GOOGLE_CLOUD_PROJECT: projectId, SITETEAM_BUCKET: storageBucket, PORT: String(port),
  FIRESTORE_EMULATOR_HOST: '127.0.0.1:8082', FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9101',
  FIREBASE_STORAGE_EMULATOR_HOST: '127.0.0.1:9201' };
Object.assign(process.env, env);
const app = initializeApp({ projectId, storageBucket });
const auth = getAuth(app), db = getFirestore(app);
const nonce = Date.now();
const email = 'fixture-transfer-' + nonce + '@example.invalid', password = 'fixtures-local-only';
const { uid } = await auth.createUser({ email, password });
const org = 'proof-transfer-' + nonce, path = 'companies/' + org, project = path + '/projects/proof';
const refs = ['users/' + uid, path, path + '/members/' + uid, project].map(value => db.doc(value));
let proc, client;
try {
  await Promise.all([
    refs[0].set({ companyId: org }), refs[1].set({ kind: 'service', svcKey: 'aut_0', plan: 'pro' }),
    refs[2].set({ allProjects: true, perms: { files: 2 } }), refs[3].set({ name: 'Fictif' }),
  ]);
  const login = await fetch('http://127.0.0.1:9101/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const authResult = await login.json();
  assert.equal(login.status, 200, authResult.error?.message);
  proc = spawn(process.execPath, ['server.mjs'], { env, stdio: 'inherit' });
  await delay(800);
  client = connect('http://127.0.0.1:' + port);
  await once(client, 'connect');
  const request = (method, object, body) => new Promise((resolve, reject) => {
    const req = client.request({ ':method': method, ':path': '/v1/objects/' + object, authorization: 'Bearer ' + authResult.idToken });
    let status, data = '';
    req.on('response', headers => { status = headers[':status']; });
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => resolve({ status, data }));
    req.on('error', reject);
    req.end(body);
  });
  const upload = await request('POST', project + '/files', 'données fictives');
  assert.equal(upload.status, 201, upload.data);
  const { sref } = JSON.parse(upload.data);
  assert.deepEqual(await request('GET', sref), { status: 200, data: 'données fictives' });
  await refs[2].update({ until: new Date(1000) });
  assert.equal((await request('DELETE', sref)).status, 403);
  await refs[2].update({ until: null });
  assert.equal((await request('DELETE', sref)).status, 204);
  await auth.updateUser(uid, { disabled: true });
  assert.equal((await request('GET', sref)).status, 401);
  console.log('HTTP/2 et Admin SDK : envoi, lecture, expiration, suppression et compte désactivé vérifiés.');
} finally {
  client?.destroy();
  proc?.kill();
  await Promise.all([...refs.map(ref => ref.delete()), auth.deleteUser(uid)]);
  await deleteApp(app);
}
