import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import fflate from '../../www/vendor/fflate.min.js';

const source = fileURLToPath(new URL('../../', import.meta.url));
const identity = 'com.siteteam.app.development';
const versionPattern = /^(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})(?![\s\S])/;
const supportedPath = /^[A-Za-z0-9_.@-]+(?:\/[A-Za-z0-9_.@-]+)*$/;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function filesIn(root, relative = '') {
  return readdirSync(resolve(root, relative), { withFileTypes: true }).flatMap(entry => {
    const path = relative ? relative + '/' + entry.name : entry.name;
    if (entry.isDirectory()) return filesIn(root, path);
    if (!entry.isFile()) throw new Error('Lien ou entrée non ordinaire : ' + path);
    return [path];
  }).sort();
}

function publicKey(key) {
  const pub = createPublicKey(key);
  if (pub.asymmetricKeyType !== 'ec' || pub.asymmetricKeyDetails.namedCurve !== 'prime256v1')
    throw new Error('Clé de développement P-256 requise');
  return pub.export({ type: 'spki', format: 'der' }).toString('base64');
}

function replace(file, marker, replacement) {
  const content = readFileSync(file, 'utf8');
  if (!content.includes(marker)) throw new Error('Marqueur manquant : ' + file);
  writeFileSync(file, content.replace(marker, replacement));
}

const [command, target, keyPath, value, option, ...extra] = process.argv.slice(2);
const bootFailure = command === 'bundle' && option === '--simulate-boot-failure';
if (!['prepare', 'bundle'].includes(command) || !target || !keyPath || !value || extra.length ||
    (option !== undefined && !bootFailure))
  throw new Error('Usage : channel.mjs prepare COPIE CLE_PUBLIQUE_PEM VERSION | bundle COPIE CLE_PRIVEE_PEM DOSSIER_FEED [--simulate-boot-failure]');
const root = realpathSync(target);
if (root === realpathSync(source)) throw new Error('Utilisez une copie de build séparée');
const keyBytes = readFileSync(keyPath);

if (command === 'prepare') {
  if (!versionPattern.test(value)) throw new Error('Version X.Y.Z attendue');
  const key = publicKey(keyBytes);
  execFileSync(process.execPath, [resolve(source, 'ci/prepare-staging.mjs'),
    resolve(source, 'ci/fixtures/development-firebase.json'), root, '--development'], { stdio: 'inherit' });
  const native = createHash('sha256');
  // Les changements de dépendances natives, d'identité ou de politique réseau exigent un nouvel APK.
  for (const path of ['package.json', 'package-lock.json', 'capacitor.config.json', ...filesIn(root, 'native')]) {
    native.update(path + '\0').update(sha(readFileSync(resolve(root, path))));
  }
  const androidPolicy = readFileSync(resolve(source, 'ci/development/android.mjs'));
  const meta = { appId: identity, channel: 'development', version: value,
    native: native.update(androidPolicy).update(key).digest('hex'), key };
  replace(resolve(root, 'www/js/app.js'), '__APP_VERSION__', value);
  replace(resolve(root, 'www/js/modules.js'), '__NATIVE_ID__', meta.native);
  writeFileSync(resolve(root, 'www/js/development-ota.js'),
    'const DEVELOPMENT_OTA_KEY = ' + JSON.stringify(key) + ';\n' + readFileSync(resolve(source, 'ci/development/ota.js'), 'utf8'));
  writeFileSync(resolve(root, 'development-build.json'), JSON.stringify(meta));
} else {
  const { appId, channel, version, native, key } = JSON.parse(readFileSync(resolve(root, 'development-build.json'), 'utf8'));
  const privateKey = createPrivateKey(keyBytes);
  const config = JSON.parse(readFileSync(resolve(root, 'capacitor.config.json'), 'utf8'));
  if (appId !== identity || config.appId !== identity || config.server.hostname !== 'siteteam-development.localhost' ||
      channel !== 'development' || !versionPattern.test(version) || !/^[a-f0-9]{64}$/.test(native) || publicKey(privateKey) !== key)
    throw new Error('Le paquet doit provenir du profil Development et utiliser sa clé');
  const web = resolve(root, 'www'), files = Object.create(null);
  let contentBytes = 0;
  const names = bootFailure ? ['index.html', 'js/development-ota.js'] : filesIn(web);
  if (!names.includes('index.html') || !names.includes('js/development-ota.js') || names.length > 1000)
    throw new Error('Paquet Development incomplet');
  for (const name of names) {
    if (!supportedPath.test(name)) throw new Error('Nom de fichier non pris en charge : ' + name);
    files[name] = readFileSync(resolve(web, name));
    if (bootFailure && name === 'index.html') {
      const scripts = [...files[name].toString('utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)];
      const watchdog = scripts.find(([, script]) => script.includes('// PREPARE_STAGING_OTA_WATCHDOG'))?.[0];
      if (!watchdog) throw new Error('Contrôle de démarrage Development introuvable');
      files[name] = Buffer.from(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Essai de repli Development</title></head>
<body><p>Essai Development : fermeture automatique attendue après 25 secondes.</p>${watchdog}</body></html>`);
    }
    contentBytes += files[name].length;
    if (contentBytes > 96 * 1024 * 1024) throw new Error('Paquet décompressé trop volumineux');
  }
  const archive = fflate.zipSync(files, { level: 6, mtime: new Date('2020-01-01T00:00:00Z') });
  if (archive.length > 48 * 1024 * 1024) throw new Error('Paquet ZIP trop volumineux');
  const sha256 = sha(archive);
  const manifest = JSON.stringify({ schema: 1, appId, channel, version, native, sha256, bytes: archive.length, files: names.length, contentBytes });
  const signature = sign('sha256', Buffer.from(manifest), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64');
  const out = resolve(value);
  mkdirSync(out, { recursive: true });
  const atomic = (name, data) => {
    const path = resolve(out, name), temp = path + '.' + process.pid + '.tmp';
    writeFileSync(temp, data, { flag: 'wx' });
    renameSync(temp, path);
  };
  atomic(sha256 + '.zip', archive);
  atomic('latest.json', JSON.stringify({ manifest, signature }));
  console.log('Paquet Development prêt, version ' + version + ', SHA-256 ' + sha256);
}
