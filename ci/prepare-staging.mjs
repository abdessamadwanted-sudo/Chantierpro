import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
const [profile, target] = process.argv.slice(2);
if (!profile || !target) throw new Error('Usage : node ci/prepare-staging.mjs profil.json copie-de-build');
const root = realpathSync(target);
if (root === source) throw new Error('Utilisez une copie de build séparée.');
const get = path => readFileSync(resolve(root, path), 'utf8');
const { firebase, adminEmail, transferEndpoint } = JSON.parse(readFileSync(profile, 'utf8'));
const config = JSON.parse(get('capacitor.config.json'));
if (config.appId !== 'com.siteteam.app') throw new Error('La copie de build doit partir du profil standard.');

const production = get('www/js/team.js').match(/const FB_CONFIG = \{([\s\S]*?)\n\};/);
const valueOf = key => production?.[1].match(new RegExp(key + ": '([^']+)'"))?.[1];
const { projectId, apiKey, authDomain, storageBucket, messagingSenderId, appId } = firebase || {};
if (!production || !/^siteteam-staging-[a-z0-9-]{3,14}$/.test(projectId) ||
    authDomain !== projectId + '.firebaseapp.com' ||
    ![projectId + '.firebasestorage.app', projectId + '.appspot.com'].includes(storageBucket) ||
    !/^AIza[0-9A-Za-z_-]{20,}$/.test(apiKey) || apiKey === valueOf('apiKey') ||
    !/^\d+$/.test(messagingSenderId) || messagingSenderId === valueOf('messagingSenderId') ||
    !/^1:\d+:web:[0-9a-f]+$/.test(appId) || !appId.startsWith('1:' + messagingSenderId + ':web:') ||
    !/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(adminEmail)) {
  throw new Error('Profil Firebase de recette incohérent ou identifiants de production.');
}

const files = new Map();
const edit = (path, transform) => files.set(path, transform(files.get(path) ?? get(path)));
const replace = (path, pattern, replacement) => edit(path, content => {
  if (typeof pattern === 'string' ? !content.includes(pattern) : !pattern.test(content)) throw new Error('Point de configuration introuvable : ' + path);
  return content.replace(pattern, replacement);
});
const stop = (path, declaration, result = '') => replace(path, declaration, declaration + '\n    return ' + result + ';');
const publicConfig = JSON.stringify({ projectId, apiKey, authDomain, storageBucket, messagingSenderId, appId });
replace('www/js/team.js', /const FB_CONFIG = \{[\s\S]*?\n\};/, 'const FB_CONFIG = ' + publicConfig + ';');
replace('www/js/licence.js', /const LIC_FB = \{[^\n]+\};/, 'const LIC_FB = ' + publicConfig + ';');
const originalAdmin = get('www/js/admin.js').match(/const SUPER = '([^']+)'/)?.[1];
if (!originalAdmin || adminEmail === originalAdmin) throw new Error('Choisissez un compte administrateur fictif distinct.');
for (const path of ['www/js/team.js', 'www/js/admin.js', 'www/js/licence.js']) {
  replace(path, new RegExp(originalAdmin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), adminEmail);
}

// Le Storage direct de recette reste fermé jusqu’à une autorisation qui respecte la limite Firebase.
replace('www/js/team.js', /const STORAGE_RULES = `[\s\S]*?`;/,
  "const STORAGE_RULES = `rules_version = '2';\nservice firebase.storage {\n  match /b/{bucket}/o {\n    match /{path=**} { allow read, write: if false; }\n  }\n}\n`;");
if (transferEndpoint !== undefined) {
  const endpoint = new URL(transferEndpoint);
  if (endpoint.protocol !== 'https:' || !/^siteteam-staging-[a-z0-9-]+(?:\.[a-z0-9-]+)?\.run\.app$/.test(endpoint.hostname) ||
      endpoint.origin !== transferEndpoint) throw new Error('Service HTTPS Cloud Run de recette requis.');
  replace('www/js/team.js', 'const transferEndpoint = null;', 'const transferEndpoint = ' + JSON.stringify(endpoint.origin) + ';');
} else {
  replace('www/js/team.js', /const cloudOn = \(\) => [^\n]+/, 'const cloudOn = () => false;');
}
replace('www/js/quality-receptions.js', 'const QUALITY_RECEPTION_STAGING = false;', 'const QUALITY_RECEPTION_STAGING = true;');
stop('www/js/team.js', '  async function importChantier() {');
stop('www/js/reception.js', 'async function sendToSheets(p0, day) {');
stop('www/js/reception.js', 'async function sheetsSetup() {');
replace('www/js/gdrive.js', 'const available = () => !!plug();', 'const available = () => false;');
replace('www/js/gdrive.js', '  async function token(interactive = false, force = false) {',
  "  async function token(interactive = false, force = false) {\n    throw new Error('Drive désactivé en recette');");
stop('www/js/sync.js', '  const cfg = () => {', 'null');
const nativeDrive = 'native/gdrive-auth/android/src/main/java/com/siteteam/gdriveauth/GDriveAuthPlugin.java';
for (const method of ['authorize', 'clearToken']) {
  const signature = '    public void ' + method + '(PluginCall call) {';
  replace(nativeDrive, '    @PluginMethod\n' + signature, signature);
}
for (const call of [
  'async function checkUpdate(manual = false) {', 'async function pinnedUpdate(ver, cur, manual) {',
  'async function otaInstall(rel, ld) {', 'async function otaBoot() {', 'async function installUpdate() {',
]) stop('www/js/modules.js', call, 'false');
stop('www/js/modules.js', 'async function fetchLatestVersion() {', "''");
stop('www/js/licence.js', 'async function licPickVersion(L) {', 'undefined');
replace('www/index.html', "  // Sécurité des mises à jour rapides (OTA)", "  // Recette : le canal OTA public est désactivé.\n  // Sécurité des mises à jour rapides (OTA)");
replace('www/index.html', '    var C = window.Capacitor, W = C && C.Plugins && C.Plugins.WebView;', '    return;\n    var C = window.Capacitor, W = C && C.Plugins && C.Plugins.WebView;');

config.appId = 'com.siteteam.app.staging';
config.appName = 'SiteTeam Recette';
config.server = { hostname: 'siteteam-staging.localhost' };
files.set('capacitor.config.json', JSON.stringify(config, null, 2) + '\n');
for (const [path, content] of files) writeFileSync(resolve(root, path), content);
console.log('Profil SiteTeam Recette préparé dans la copie de build. Aucun déploiement.');
