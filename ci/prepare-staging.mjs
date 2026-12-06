import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
const [profile, target, mode] = process.argv.slice(2);
const development = mode === '--development';
if (!profile || !target || (mode !== undefined && !development)) throw new Error('Usage : node ci/prepare-staging.mjs profil.json copie-de-build [--development]');
const root = realpathSync(target);
if (root === source) throw new Error('Utilisez une copie de build séparée.');
const get = path => readFileSync(resolve(root, path), 'utf8');
const { firebase, adminEmail, transferEndpoint } = JSON.parse(readFileSync(profile, 'utf8'));
const config = JSON.parse(get('capacitor.config.json'));
if (config.appId !== 'com.siteteam.app') throw new Error('La copie de build doit partir du profil standard.');

const production = get('www/js/team.js').match(/const FB_CONFIG = \{([\s\S]*?)\n\};/);
const valueOf = key => production?.[1].match(new RegExp(key + ": '([^']+)'"))?.[1];
const { projectId, apiKey, authDomain, storageBucket, messagingSenderId, appId } = firebase || {};
if (!production || !(development ? projectId === 'demo-siteteam-dev' && transferEndpoint === undefined : /^siteteam-staging-[a-z0-9-]{3,14}$/.test(projectId)) ||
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
for (const call of ['async function pinnedUpdate(ver, cur, manual) {',
  'async function otaInstall(rel, ld) {', 'async function installUpdate() {']) stop('www/js/modules.js', call, 'false');
if (development) {
  stop('www/js/modules.js', 'async function checkUpdate(manual = false) {', 'DevelopmentOTA.check(manual)');
  replace('www/js/modules.js', "localStorage.removeItem('ota.try'); localStorage.removeItem('ota.bad');",
    "if (T && T.v !== APP_VERSION) localStorage.setItem('ota.bad', T.v); localStorage.removeItem('ota.try');");
  replace('www/js/modules.js', "localStorage.setItem('ota.off', '1'); localStorage.removeItem('ota.try');",
    "localStorage.setItem('ota.bad', T.v); localStorage.removeItem('ota.try');");
  for (const path of ['www/js/team.js', 'www/js/admin.js'])
    replace(path, 'const emu = /[?&]emu=1/.test(location.search);', 'const emu = true;');
  replace('www/js/licence.js', 'return (_licFb = { app, fs, auth: app.auth(),',
    "app.auth().useEmulator('http://127.0.0.1:9099'); fs.useEmulator('127.0.0.1', 8080);\n  return (_licFb = { app, fs, auth: app.auth(),");
  replace('www/index.html', '  <script type="text/plain" data-src="js/modules.js"></script>',
    '  <script type="text/plain" data-src="js/modules.js"></script>\n  <script type="text/plain" data-src="js/development-ota.js"></script>');
  for (const page of ['www/index.html', 'www/admin.html']) {
    replace(page, '<head>', '<head>\n  <meta http-equiv="Content-Security-Policy" content="connect-src \'self\' http://127.0.0.1:8080 http://127.0.0.1:9099 http://127.0.0.1:9199 http://127.0.0.1:8766 blob: data:">');
  }
  replace('www/index.html', '<title>SiteTeam</title>', '<title>SiteTeam Development</title>');
} else {
  for (const call of ['async function checkUpdate(manual = false) {', 'async function otaBoot() {']) stop('www/js/modules.js', call, 'false');
  replace('www/index.html', "  // Sécurité des mises à jour rapides (OTA)", "  // Recette : le canal OTA public est désactivé.\n  // Sécurité des mises à jour rapides (OTA)");
  replace('www/index.html', '    var C = window.Capacitor, W = C && C.Plugins && C.Plugins.WebView;', '    return;\n    var C = window.Capacitor, W = C && C.Plugins && C.Plugins.WebView;');
}
stop('www/js/modules.js', 'async function fetchLatestVersion() {', "''");
stop('www/js/licence.js', 'async function licPickVersion(L) {', 'undefined');

config.appId = development ? 'com.siteteam.app.development' : 'com.siteteam.app.staging';
config.appName = development ? 'SiteTeam Development' : 'SiteTeam Recette';
config.server = { hostname: development ? 'siteteam-development.localhost' : 'siteteam-staging.localhost' };
if (development) config.android.allowMixedContent = true;
files.set('capacitor.config.json', JSON.stringify(config, null, 2) + '\n');
for (const [path, content] of files) writeFileSync(resolve(root, path), content);
console.log('Profil SiteTeam Recette préparé dans la copie de build. Aucun déploiement.');
