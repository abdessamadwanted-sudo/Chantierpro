import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import fflate from '../www/vendor/fflate.min.js';

const cmd = new URL('development/channel.mjs', import.meta.url);
const read = (root, path) => readFileSync(join(root, path), 'utf8');
const stageFiles = ['capacitor.config.json', 'package.json', 'package-lock.json', 'www/index.html', 'www/admin.html',
  ...['team', 'licence', 'admin', 'reception', 'gdrive', 'sync', 'modules', 'app'].map(name => 'www/js/' + name + '.js')];

test('paquet Development signé, profil isolé, contrôles d’activation et retour arrière', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'siteteam-dev-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const copy = join(dir, 'copy');
  mkdirSync(join(copy, 'www/js'), { recursive: true });
  for (const file of stageFiles) copyFileSync(new URL('../' + file, import.meta.url), join(copy, file));
  cpSync(new URL('../native', import.meta.url), join(copy, 'native'), { recursive: true });
  const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const pub = join(dir, 'public.pem'), priv = join(dir, 'private.pem');
  writeFileSync(pub, pair.publicKey.export({ type: 'spki', format: 'pem' }));
  writeFileSync(priv, pair.privateKey.export({ type: 'pkcs8', format: 'pem' }));
  const invoke = (...args) => execFileSync(process.execPath, [cmd.pathname, ...args]);
  invoke('prepare', copy, pub, '0.0.2');
  const config = JSON.parse(read(copy, 'capacitor.config.json'));
  assert.equal(config.appId, 'com.siteteam.app.development');
  assert.equal(config.server.hostname, 'siteteam-development.localhost');
  assert.match(read(copy, 'www/js/team.js'), /demo-siteteam-dev/);
  assert.match(read(copy, 'www/js/team.js'), /const emu = true/);
  assert.match(read(copy, 'www/js/team.js'), /const transferEndpoint = null/);
  assert.match(read(copy, 'www/js/team.js'), /const cloudOn = \(\) => false/);
  assert.match(read(copy, 'www/js/licence.js'), /app.auth\(\).useEmulator\('http:\/\/127.0.0.1:9099'\)/);
  assert.match(read(copy, 'www/index.html'), /connect-src 'self'/);
  const out = join(dir, 'feed');
  invoke('bundle', copy, priv, out);
  const signed = JSON.parse(read(out, 'latest.json')), meta = JSON.parse(signed.manifest);
  const zip = readFileSync(join(out, meta.sha256 + '.zip'));
  const modules = read(copy, 'www/js/modules.js');
  const html = read(copy, 'www/index.html');
  const watchdog = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(item => item[1].includes("localStorage.setItem('ota.bad', v)"));
  assert.ok(watchdog);

  async function check({ envelope = signed, archive = zip, version = '0.0.1', pending = null, reachable = true, failWrite = false } = {}) {
    const writes = new Map(), visited = [], activity = [];
    const local = new Map(pending ? [['ota.try', JSON.stringify({ v: pending, at: Date.now() })]] : []);
    const sandbox = {
      crypto: globalThis.crypto, Response, TextEncoder, TextDecoder, AbortSignal, atob, btoa, fflate,
      APP_VERSION: version, location: { hostname: config.server.hostname }, document: { querySelector: () => null },
      localStorage: { setItem: (key, value) => local.set(key, value), getItem: key => local.get(key), removeItem: key => local.delete(key) },
      fetch: async url => { visited.push(url); return new Response(url.endsWith('latest.json') ? JSON.stringify(envelope) : archive); },
      window: { Capacitor: { Plugins: {
        App: { getInfo: async () => ({ id: config.appId }), exitApp: () => activity.push('exit') },
        Filesystem: { rmdir: async () => {}, getUri: async ({ path }) => ({ uri: 'file:///data/' + path }),
          writeFile: async ({ path, data }) => { if (failWrite) throw new Error('espace insuffisant'); writes.set(path, data); } },
        WebView: { setServerBasePath: async ({ path }) => activity.push(path),
          getServerBasePath: async () => ({ path: '/data/ota/' + meta.version }) },
      } } },
      loadScript: async () => {}, loading: () => ({ close() {} }), toast: value => activity.push(value),
      setTimeout: (fn, time) => { sandbox.watch = { fn, time }; },
    };
    const helpers = modules.split('\n').filter(line =>
      /^const (NATIVE_ID|b64ToBytes|bytesToB64|verNum) /.test(line) || line.startsWith('function verCmp(')).join('\n');
    const dev = runInNewContext(helpers + '\n' + read(copy, 'www/js/development-ota.js') + '\nDevelopmentOTA', sandbox);
    await dev.check(reachable);
    return { writes, visited, activity, local, sandbox };
  }
  const good = await check();
  assert.equal(good.writes.size, meta.files, good.activity.join(" · "));
  assert.deepEqual(good.activity, ['/data/ota/0.0.2']);
  assert.equal(JSON.parse(good.local.get('ota.try')).v, '0.0.2');
  runInNewContext(watchdog[1], good.sandbox);
  await Promise.resolve();
  assert.equal(good.sandbox.watch.time, 25000);
  good.sandbox.watch.fn();
  assert.equal(good.local.get('ota.bad'), '0.0.2');
  assert.equal(good.local.has('ota.try'), false);
  assert.equal(good.activity.at(-1), 'exit');

  const old = await check({ version: '0.0.2' });
  assert.equal(old.visited.length, 1);
  assert.equal(old.writes.size, 0);
  const unsigned = await check({ envelope: { ...signed, manifest: signed.manifest.replace('0.0.2', '0.0.3') } });
  assert.equal(unsigned.visited.length, 1);
  assert.match(unsigned.activity[0], /Signature.*invalide/);
  assert.equal(unsigned.writes.size, 0);
  const wrongChannel = JSON.stringify({ ...meta, channel: 'production' });
  const signature = sign('sha256', Buffer.from(wrongChannel), {
    key: pair.privateKey, dsaEncoding: 'ieee-p1363',
  }).toString('base64');
  const crossChannel = await check({ envelope: { manifest: wrongChannel, signature } });
  assert.equal(crossChannel.visited.length, 1);
  assert.match(crossChannel.activity[0], /incompatible/);
  const corrupt = Buffer.from(zip); corrupt[20] ^= 1;
  const changed = await check({ archive: corrupt });
  assert.equal(changed.writes.size, 0);
  assert.match(changed.activity[0], /SHA-256/);
  const full = await check({ failWrite: true });
  assert.equal(full.local.has('ota.try'), false);
  assert.equal(full.activity[0], 'espace insuffisant');
  assert.deepEqual((await check({ reachable: false })).visited, []);
});
