import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import fflate from '../www/vendor/fflate.min.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const version = '9.9.999';
const nativeId = '9abc012345678def';
const html = read('../www/index.html');
const moduleSource = read('../www/js/modules.js');
const otaSource = moduleSource.slice(moduleSource.indexOf('const NATIVE_ID ='), moduleSource.indexOf('// téléchargement direct'))
  .replace('__NATIVE_ID__', nativeId);
const files = {
  'index.html': html,
  'js/quality-receptions.js': read('../www/js/quality-receptions.js'),
  'css/premium-glass.css': read('../www/css/premium-glass.css'),
  'styles.css': read('../www/styles.css'),
};
const zip = fflate.zipSync(Object.fromEntries(Object.entries(files).map(([name, source]) => [name, fflate.strToU8(source)])));
const release = { tag_name: 'siteteam-v' + version, assets: [
  { name: 'ota.json', browser_download_url: 'local://metadata' },
  { name: 'www.zip', browser_download_url: 'local://payload', size: zip.length },
] };

const expandedSize = Object.values(files).reduce((size, file) => size + Buffer.byteLength(file), 0);
function simulator({ native = nativeId, fileCount = Object.keys(files).length, visible = true, size = expandedSize } = {}) {
  const entries = new Map(), writes = new Map(), local = new Map([['team.cid', '"organisation-existante"']]);
  const calls = { downloads: [], paths: [], persist: 0, exits: 0, removed: [] };
  const filesInCache = {
    'local://payload': Buffer.from(zip),
    'local://metadata': Buffer.from(JSON.stringify({ native, files: fileCount, version, size })),
  };
  const filesystem = {
    async downloadFile({ url, path }) { calls.downloads.push(path); entries.set(path, filesInCache[url]); },
    async readFile({ path }) { return { data: entries.get(path).toString('base64') }; },
    async stat({ path }) { return { size: entries.get(path).length }; },
    async writeFile({ path, data }) { writes.set(path, Buffer.from(data, 'base64').toString()); },
    async getUri({ directory, path }) { return { uri: `file:///data/${directory}/${path}` }; },
    async rmdir({ path }) { calls.removed.push(path); },
    async deleteFile({ path }) { entries.delete(path); },
    async readdir() { return { files: [] }; },
  };
  const webview = {
    async setServerBasePath({ path }) { calls.paths.push(path); },
    async setServerAssetPath({ path }) { calls.paths.push(path); },
    async getServerBasePath() { return { path: calls.paths.at(-1) || '/assets/public' }; },
    async persistServerBasePath() { calls.persist++; },
  };
  const sandbox = {
    window: { Capacitor: { Plugins: { Filesystem: filesystem, WebView: webview, App: { exitApp() { calls.exits++; } } } } },
    localStorage: { getItem: key => local.get(key) ?? null, setItem: (key, value) => local.set(key, value), removeItem: key => local.delete(key) },
    document: { querySelector: () => visible ? {} : null },
    relVer: rel => rel.tag_name.replace('siteteam-v', ''), PLAY_STORE_BUILD: false, APP_VERSION: '9.9.998',
    fetch: async () => ({ ok: false }), loadScript: async () => {}, fflate, atob, btoa,
  };
  const api = runInNewContext(otaSource + '\n({ otaInstall, otaBoot })', sandbox);
  const install = args => api.otaInstall(args || release, { set() {} });
  const boot = (appVersion = version) => { sandbox.APP_VERSION = appVersion; return api.otaBoot(); };
  return { calls, sandbox, install, boot, writes, local };
}

async function startWatchdog(env) {
  const watchdog = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .find(match => match[1].includes("localStorage.setItem('ota.bad', v)"));
  assert.ok(watchdog);
  let finish, delay;
  runInNewContext(watchdog[1], { ...env.sandbox, setTimeout(fn, ms) { finish = fn; delay = ms; } });
  await Promise.resolve();
  assert.equal(delay, 25_000);
  finish();
}

test('le paquet Qualité remplace le contenu web et conserve le stockage local', async () => {
  const env = simulator();
  assert.equal(await env.install(), true);
  assert.deepEqual(env.calls.paths, [`/data/DATA/ota/${version}`]);
  for (const [file, source] of Object.entries(files)) assert.equal(env.writes.get(`ota/${version}/${file}`), source);
  assert.equal(JSON.parse(env.local.get('ota.try')).v, version);
  assert.equal(env.calls.persist, 0);
  await env.boot();
  assert.equal(env.calls.persist, 1);
  assert.equal(env.local.has('ota.try'), false);
  assert.equal(env.local.get('team.cid'), '"organisation-existante"');
});

test('une empreinte native différente ou une archive incomplète ne change aucun chemin', async () => {
  const incompatible = simulator({ native: 'incompatible' });
  assert.equal(await incompatible.install(), false);
  assert.deepEqual(incompatible.calls.downloads, ['ota.json']);
  assert.deepEqual(incompatible.calls.paths, []);
  const truncated = simulator({ fileCount: Object.keys(files).length + 1 });
  await assert.rejects(truncated.install(), /paquet incomplet/);
  assert.deepEqual(truncated.calls.paths, []);
  assert.equal(truncated.writes.size, 0);
});

test('un démarrage bloqué signale la version et demande le retour à l’APK installé', async () => {
  const env = simulator({ visible: false });
  await env.install();
  await startWatchdog(env);
  assert.equal(env.calls.exits, 1);
  assert.equal(env.calls.persist, 0);
  assert.equal(env.local.get('ota.bad'), version);
  assert.equal(env.local.has('ota.try'), false);
  assert.equal(await env.install(), false);
});

test('une OTA déjà persistante en panne redirige le WebView vers les ressources de l’APK', async () => {
  const env = simulator({ visible: false });
  env.calls.paths.push(`/data/DATA/ota/${version}`);
  await startWatchdog(env);
  assert.equal(env.calls.exits, 0);
  assert.equal(env.calls.paths.at(-1), 'public');
  assert.equal(env.calls.persist, 1);
  assert.equal(env.local.get('ota.bad'), version);
  await env.boot('9.9.998');
  assert.equal(env.local.get('ota.bad'), version);
  assert.equal(env.local.has('ota.recover'), false);
});

test('l’ancienne OTA ne valide pas le nouvel essai et ne supprime pas ses fichiers', async () => {
  const env = simulator();
  env.calls.paths.push('/data/DATA/ota/9.9.998');
  env.local.set('ota.try', JSON.stringify({ v: version }));
  await env.boot('9.9.998');
  assert.equal(env.calls.persist, 0);
  assert.equal(env.local.get('ota.bad'), version);
  assert.deepEqual(env.calls.removed, []);
  await env.boot('9.9.998');
  assert.equal(env.local.get('ota.bad'), version);
});

test('un ZIP incomplet est détecté même en passant par latest.json sans taille compressée', async () => {
  const env = simulator({ size: expandedSize + 1 });
  const pageRelease = { ...release, assets: release.assets.map(({ name, browser_download_url }) => ({ name, browser_download_url })) };
  await assert.rejects(env.install(pageRelease), /paquet incomplet/);
  assert.deepEqual(env.calls.paths, []);
  assert.equal(env.writes.size, 0);
});

test('deux sollicitations simultanées ne réécrivent pas les mêmes fichiers OTA', async () => {
  const env = simulator();
  assert.deepEqual(await Promise.all([env.install(), env.install()]), [true, false]);
  assert.deepEqual(env.calls.downloads, ['ota.json', 'www.zip']);
  assert.deepEqual(env.calls.paths, [`/data/DATA/ota/${version}`]);
});
