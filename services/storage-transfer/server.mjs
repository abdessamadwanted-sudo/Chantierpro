import { createServer } from 'node:http2';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { readAccess } from './access.mjs';
import { createHandler } from './handler.mjs';

const projectId = process.env.GOOGLE_CLOUD_PROJECT;
const storageBucket = process.env.SITETEAM_BUCKET;
if (!/^siteteam-staging-[a-z0-9-]+$/.test(projectId ?? '') ||
    ![projectId + '.firebasestorage.app', projectId + '.appspot.com'].includes(storageBucket)) {
  throw new Error('Projet et bucket de recette requis.');
}
const app = initializeApp({ projectId, storageBucket });
const handler = createHandler({
  verify: token => getAuth(app).verifyIdToken(token, true),
  readAccess: (uid, target) => readAccess(getFirestore(app), uid, target),
  bucket: getStorage(app).bucket(),
  origins: new Set(['https://siteteam-staging.localhost']),
});
createServer(handler).listen(Number(process.env.PORT ?? 8080), '0.0.0.0');
