import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import 'firebase/compat/firestore';

const [published, candidate] = process.argv.slice(2).map(path => resolve(path));
const [baselineMeta, candidateMeta] = await Promise.all(
  [published, candidate].map(async path => JSON.parse(await readFile(resolve(path, 'ota.json')))));
const host = '127.0.0.1';
let webRoot = resolve(published, 'web');
const mimes = new Map([['.html','text/html'],['.js','text/javascript'],['.css','text/css'],['.json','application/json'],['.wasm','application/wasm'],['.svg','image/svg+xml']]);
const server = createServer(async (request, response) => {
  const path = new URL(request.url, 'http://127.0.0.1').pathname;
  const requestFile = resolve(webRoot, '.' + (path === '/' ? '/index.html' : path));
  if (!requestFile.startsWith(webRoot + sep)) return response.writeHead(404).end();
  try {
    const data = await readFile(requestFile);
    response.writeHead(200, { 'Content-Type': mimes.get(extname(path === '/' ? 'index.html' : path)) || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(data);
  } catch { response.writeHead(404).end(); }
});
const env = await initializeTestEnvironment({ projectId: 'siteteam', firestore: {host, port:8080} });
const browser = await chromium.launch();
await new Promise(ready => server.listen(0, host, ready));
const origin = `http://${host}:${server.address().port}`;
try {
  const nonce = Date.now().toString(36);
  const email = `recette-ota-${nonce}@example.test`, password = 'fixture-ota-2026';
  const signup = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fixture', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({email,password,returnSecureToken:true}),
  });
  assert.equal(signup.status, 200);
  const uid = (await signup.json()).localId;
  const cid = 'ota-organisation-' + nonce, pid = 'ota-projet-' + nonce;
  const project = {id:pid,name:'Projet OTA fictif', type:'batiment', zones:'zone-01', teamEnabled:false, teamUids:[], affectations:[], updatedAt:1};
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore(), company = db.collection('companies').doc(cid), parent = company.collection('projects').doc(pid);
    const batch = db.batch();
    batch.set(db.collection('users').doc(uid), {companyId:cid, personalCid: 'fixture-personal-' + uid,
      workspaces: [{cid, name:'Organisation OTA fictive', kind:'org'}]});
    batch.set(company, { name:'Organisation OTA fictive', kind:'org', orgType:'entreprise', ownerUid:uid,
      plan:'enterprise', planStatus:'actif', services:['qualite'] });
    batch.set(company.collection('members').doc(uid), { name:'Compte fictif', role:'techqualite',
      service:'qualite', allProjects:true, admin:false, perms:{projet:1, files:1, reception:2} });
    batch.set(parent, {name:project.name,teamEnabled:false});
    await batch.commit();
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 800 }, reducedMotion: 'reduce' });
  const crashes = [];
  page.on('pageerror', error => crashes.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).hostname === host ? route.continue() : route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('askedName', '1');
    const hideBanner = () => {
      const style = document.createElement('style');
      style.textContent = '.firebase-emulator-warning{display:none!important}';
      document.head.append(style);
    };
    document.addEventListener('DOMContentLoaded', hideBanner, { once: true });
    localStorage.setItem('splash.sched', '{"mode":"off"}');
    localStorage.setItem('team.annSeen', JSON.stringify(Date.now()));
  });
  await page.goto(origin + '/?emu=1');
  await page.locator('[name=email]').fill(email);
  await page.locator('[name=pw]').fill(password);
  await page.locator('.tm-login [data-a=go]').click();
  await page.waitForFunction(() => typeof Team !== 'undefined' && Team.ready());
  await page.evaluate(async fixture => {
    await DB.putRaw('projects', fixture);
    await DB.putRaw('receptions', {id:'jour-historique', projectId:fixture.id, type:'Ferraillage', date:'2026-11-30',
      rows:[{id:'r1', element:'Ouvrage avant OTA', zone:'zone-01', niv:'RDC', status:'pending', noCarry:true}]});
    await DB.putRaw('files', {id:'doc-historique', projectId:fixture.id, name:'Pièce avant OTA.txt',
      updatedAt:1, blob:new Blob(['donnée avant mise à jour'],{type:'text/plain'})});
  }, project);
  async function checkData(version) {
    await page.waitForFunction(expected => typeof Team !== 'undefined' && Team.ready() && APP_VERSION === expected, version);
    await page.locator('#boot').waitFor({ state: 'hidden' });
    return page.evaluate(async ({ cid, pid, uid }) => {
      const p = await DB.get('projects', pid);
      const d = await DB.get('receptions', 'jour-historique');
      const f = await DB.get('files', 'doc-historique');
      return {
        project: p, reception: d, file: f && { name: f.name, type: f.blob.type, bytes: await f.blob.text() },
        sameAccount: Team.uid() === uid && Team.cid() === cid, access: Team.canProject(pid),
        qualityV3: typeof Team.qualityV3,
      };
    }, { cid, pid, uid });
  }

  async function checkControls(glass) {
    await page.locator('#boot').waitFor({ state: 'hidden' });
    await page.evaluate(fixture => {
      for (const overlay of document.querySelectorAll('.sheet-bg')) overlay.remove();
      App.project = fixture;
      App.section = 'reception';
      return renderSection();
    }, project);
    const reception = page.locator('#content .kseg [data-k=reception]');
    const beton = page.locator('#content .kseg [data-k=beton]');
    await reception.waitFor();
    assert.equal(await page.locator('#content.qv-reception').count(), Number(glass));
    assert.equal(await reception.locator('svg').count(), 1);
    const buttons = page.locator('#content .kseg button, #content .fbar button, #content [data-sb]');
    const labels = await buttons.allTextContents();
    const filter = page.locator('#content [data-f=niv]');
    const background = await filter.evaluate(el => getComputedStyle(el).backgroundImage);
    if (glass) assert.match(background, /linear-gradient/);
    await filter.click();
    const menu = page.locator('.sheet-bg .sheet').last();
    await menu.getByText('Filtrer par niveau', { exact: true }).waitFor();
    assert.equal(await menu.evaluate(el => el.classList.contains('qv-glass-menu')), glass);
    const options = await menu.locator('.opt').allTextContents();
    await menu.getByRole('button', { name: 'Tous les niveaux' }).click();
    await menu.waitFor({ state: 'hidden' });
    await beton.click();
    await page.locator('#content .kseg [data-k=beton].on').waitFor();
    assert.equal(await page.evaluate(() => App.section), 'beton');
    await reception.click();
    await page.locator('#content .kseg [data-k=reception].on').waitFor();
    assert.equal(await page.evaluate(() => App.section), 'reception');
    return { labels, options };
  }

  // Laisse la publication précédente réconcilier son cache avant de prendre la référence.
  await page.reload();
  const before = await checkData(baselineMeta.version);
  assert.equal(before.sameAccount, true);
  assert.equal(before.access, true);
  assert.equal(before.qualityV3, 'undefined');
  assert.equal(before.reception.rows[0].element, 'Ouvrage avant OTA');
  assert.equal(before.file.bytes, 'donnée avant mise à jour');
  const controls = await checkControls(false);

  webRoot = resolve(candidate, 'web');
  await page.reload();
  assert.deepEqual(await checkData(candidateMeta.version), before);
  assert.deepEqual(await checkControls(true), controls);
  await page.evaluate(() => applyTheme('siteteam'));
  assert.equal(await page.locator('html.th-net').count(), 1);
  assert.deepEqual(await checkControls(true), controls);
  await page.context().setOffline(true);
  assert.deepEqual(await checkData(candidateMeta.version), before);
  await page.context().setOffline(false);

  webRoot = resolve(published, 'web');
  await page.reload();
  assert.deepEqual(await checkData(baselineMeta.version), before);
  assert.deepEqual(await checkControls(false), controls);
  assert.deepEqual(crashes, []);
  console.log('OTA et rollback : identité, projet, réception, binaire, menus et parcours conservés.');
} finally {
  await browser.close();
  await env.cleanup();
  server.close();
}
