import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import fflate from '../www/vendor/fflate.min.js';

const [published, candidate] = process.argv.slice(2);
const meta = JSON.parse(readFileSync(join(candidate, 'ota.json')));
const { version, native: nativeId } = meta;
const zip = readFileSync(join(candidate, 'www.zip'));
const original = fflate.unzipSync(readFileSync(join(published, 'www.zip')));
const files = fflate.unzipSync(zip);
const html = fflate.strFromU8(files['index.html']);
const moduleSource = fflate.strFromU8(original['js/modules.js']);
const otaSource = moduleSource.slice(moduleSource.indexOf('const NATIVE_ID ='), moduleSource.indexOf('// téléchargement direct'));
const release = { tag_name: 'siteteam-v' + version, assets: [
  { name: 'ota.json', browser_download_url: 'local://metadata' },
  { name: 'www.zip', browser_download_url: 'local://payload', size: zip.length },
] };

function simulator({ native = nativeId, fileCount = meta.files, visible = true, payload = zip } = {}) {
  const entries = new Map(), writes = new Map(), local = new Map([['team.cid', '"organisation-existante"']]);
  const calls = { downloads: [], paths: [], persist: 0, exits: 0 };
  const filesInCache = {
    'local://payload': payload,
    'local://metadata': Buffer.from(JSON.stringify({ ...meta, native, files: fileCount })),
  };
  const filesystem = {
    async downloadFile({ url, path }) { calls.downloads.push(path); entries.set(path, filesInCache[url]); },
    async readFile({ path }) { return { data: entries.get(path).toString('base64') }; },
    async stat({ path }) { return { size: entries.get(path).length }; },
    async writeFile({ path, data }) { writes.set(path, Buffer.from(data, 'base64')); },
    async getUri({ directory, path }) { return { uri: `file:///data/${directory}/${path}` }; },
    async rmdir() {},
    async deleteFile({ path }) { entries.delete(path); },
    async readdir() { return { files: [] }; },
  };
  const webview = {
    async setServerBasePath({ path }) { calls.paths.push(path); },
    async getServerBasePath() { return { path: calls.paths.at(-1) || '/assets/public' }; },
    async persistServerBasePath() { calls.persist++; },
  };
  const sandbox = {
    window: { Capacitor: { Plugins: { Filesystem: filesystem, WebView: webview, App: { exitApp() { calls.exits++; } } } } },
    localStorage: { getItem: key => local.get(key) ?? null, setItem: (key, value) => local.set(key, value), removeItem: key => local.delete(key) },
    document: { querySelector: () => visible ? {} : null },
    relVer: rel => rel.tag_name.replace('siteteam-v', ''), PLAY_STORE_BUILD: false, APP_VERSION: version,
    fetch: async () => ({ ok: false }), loadScript: async () => {}, fflate, atob, btoa,
  };
  const api = runInNewContext(otaSource + '\n({ otaInstall, otaBoot })', sandbox);
  const install = () => api.otaInstall(release, { set() {} });
  return { calls, sandbox, install, boot: api.otaBoot, writes, local };
}

test('le paquet graphique remplace le contenu web et conserve le stockage local', async () => {
  const env = simulator();
  assert.equal(await env.install(), true);
  assert.deepEqual(env.calls.paths, [`/data/DATA/ota/${version}`]);
  assert.equal(env.writes.size, meta.files);
  for (const [file, source] of Object.entries(files)) {
    if (!file.endsWith('/')) assert.deepEqual(env.writes.get(`ota/${version}/${file}`), Buffer.from(source), file);
  }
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
  const truncated = simulator({ fileCount: meta.files + 1 });
  await assert.rejects(truncated.install(), /paquet incomplet/);
  assert.deepEqual(truncated.calls.paths, []);
  assert.equal(truncated.writes.size, 0);
  const corrupt = simulator({ payload: zip.subarray(0, zip.length - 64) });
  await assert.rejects(corrupt.install(), /téléchargement incomplet/);
  assert.deepEqual(corrupt.calls.paths, []);
});

test('un démarrage bloqué signale la version et demande le retour à l’APK installé', async () => {
  const env = simulator({ visible: false });
  await env.install();
  const watchdog = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .find(match => match[1].includes("localStorage.setItem('ota.bad', v)"));
  assert.ok(watchdog);
  let finish, delay;
  runInNewContext(watchdog[1], { ...env.sandbox, setTimeout(fn, ms) { finish = fn; delay = ms; } });
  await Promise.resolve();
  assert.equal(delay, 25_000);
  finish();
  assert.equal(env.calls.exits, 1);
  assert.equal(env.calls.persist, 0);
  assert.equal(env.local.get('ota.bad'), version);
  assert.equal(env.local.has('ota.try'), false);
  assert.equal(await env.install(), false);
  const embedded = simulator();
  embedded.local.set('ota.try', JSON.stringify({ v: version, at: Date.now() }));
  embedded.sandbox.APP_VERSION = JSON.parse(readFileSync(join(published, 'ota.json'))).version;
  await embedded.boot();
  assert.equal(embedded.local.get('ota.off'), '1');
  assert.equal(embedded.local.has('ota.try'), false);
});
