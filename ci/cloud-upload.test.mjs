import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const team = readFileSync('www/js/team.js', 'utf8');
const upload = team.slice(team.indexOf('  async function cloudUpload('), team.indexOf('  async function cloudDownload('));
function fixture(cancel) {
  let complete, reject, expire, cleared = false;
  const task = new Promise((res, rej) => { complete = res; reject = rej; });
  task.cancel = cancel ? () => { reject({ code: 'storage/canceled' }); return true; } : () => false;
  const context = vm.createContext({
    S: { user: { uid: 'fictif' } },
    cloudCfg: () => ({ maxMb: 1 }),
    transferEndpoint: null,
    cloudPath: () => 'objet-fictif',
    st: { ref: () => ({ put: () => task }) },
    setTimeout: callback => { expire = callback; return 1; },
    clearTimeout: () => { cleared = true; },
  });
  const cloudUpload = vm.runInContext(upload + '\ncloudUpload', context);
  const result = cloudUpload({ blob: new Blob(['document']) });
  return { result, complete, reject, expire: () => expire(), cleared: () => cleared };
}

test('le délai annule un upload encore actif', async () => {
  const f = fixture(true);
  f.expire();
  await assert.rejects(f.result, /Envoi trop long/);
  assert.equal(f.cleared(), true);
});

test('le résultat Firebase est conservé si le transfert a déjà terminé', async () => {
  const f = fixture(false);
  f.complete();
  f.expire();
  const result = await f.result;
  assert.equal(result.sref, 'objet-fictif');
  assert.equal(result.ssize, 8);
  assert.equal(f.cleared(), true);
});

test('une erreur Firebase conserve son code et libère le minuteur', async () => {
  const f = fixture(true);
  f.reject({ code: 'storage/unauthorized' });
  await assert.rejects(f.result, { code: 'storage/unauthorized' });
  assert.equal(f.cleared(), true);
});

test('un changement d’espace écarte le résultat d’un transfert en cours', async () => {
  const source = team.slice(team.indexOf('  async function cloudTransfer('), team.indexOf('  const cloudOn'));
  const user = { uid: 'fixture', getIdToken: async () => 'jeton-fictif' };
  const S = { cid: 'a', user };
  const cloudTransfer = vm.runInNewContext(source + '\ncloudTransfer', {
    S, auth: { currentUser: user }, transferEndpoint: 'https://example.invalid',
    AbortController, clearTimeout, setTimeout,
    fetch: async () => ({
      ok: true,
      blob: async () => { S.cid = 'b'; return new Blob(['données fictives']); },
    }),
  });
  await assert.rejects(cloudTransfer('GET', 'companies/a/projects/p/files/f'), /Session de transfert modifiée/);
});
