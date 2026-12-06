import { createServer } from 'node:http2';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { readAccess, recordQualityAttachment } from './access.mjs';
import { createHandler } from './handler.mjs';
import { attestRecolement } from './recolement.mjs';
import { libraryArchive } from './library-archive.mjs';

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
  recordQualityAttachment: (uid, target, operation, data) => recordQualityAttachment(getFirestore(app), uid, target, operation, data),
  attestRecolement: (uid, target) => attestRecolement(getFirestore(app), uid, target, () => FieldValue.serverTimestamp()),
  libraryArchive: (uid, target, operation) => libraryArchive(getFirestore(app), getStorage(app).bucket(), uid, target, operation),
  timestamp: () => FieldValue.serverTimestamp(),
  origins: new Set(['https://siteteam-staging.localhost']),
});
createServer(handler).listen(Number(process.env.PORT ?? 8080), '0.0.0.0');
