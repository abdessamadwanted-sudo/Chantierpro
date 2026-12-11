// Global Fix P1 — couches (overlay.js) : calcul pur + Chromium (O01–O06). Aucun assouplissement : de vraies mesures de position.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url'; import test from 'node:test'; import assert from 'node:assert/strict';
const here = path.dirname(fileURLToPath(import.meta.url)), www = path.resolve(here, '../www'), req = createRequire(import.meta.url);
const Ov = req('../www/js/overlay.js');

test('place : bas par défaut, bascule en haut si pas de place, reste dans l\'écran', () => {
  const vp = { left: 0, top: 0, right: 400, bottom: 800 };
  const a = Ov.place({ left: 20, top: 100, right: 120, bottom: 140 }, { w: 200, h: 200 }, vp);
  assert.equal(a.placement, 'bottom'); assert.equal(a.top, 146);
  const b = Ov.place({ left: 20, top: 700, right: 120, bottom: 740 }, { w: 200, h: 300 }, vp);
  assert.equal(b.placement, 'top'); assert.ok(b.top >= 8 && b.top + 300 <= 700);
  const c = Ov.place({ left: 380, top: 100, right: 400, bottom: 140 }, { w: 250, h: 100 }, vp);
  assert.ok(c.left + c.width <= 392 && c.left >= 8, 'collision bord droit');
  const d = Ov.place({ left: 300, top: 100, right: 396, bottom: 140 }, { w: 200, h: 100 }, vp, { align: 'end' });
  assert.ok(d.left + d.width <= 392);
  const e = Ov.place({ left: 0, top: 100, right: 100, bottom: 140 }, { w: 200, h: 2000 }, vp);
  assert.ok(e.maxH <= 800 - 140, 'hauteur bornée à l\'espace disponible');
});
test('pile : on ferme uniquement la couche du dessus', () => {
  const s = Ov.createStack(), log = [];
  s.push({ close: () => log.push('a') }); s.push({ close: () => log.push('b') });
  assert.equal(s.size(), 2); s.closeTop(); assert.deepEqual(log, ['b']); assert.equal(s.size(), 1);
  s.push({ close: () => log.push('c') }); assert.equal(s.closeAll('x'), 2); assert.deepEqual(log, ['b', 'c', 'a']); assert.equal(s.size(), 0);
});
test('aucun z-index ≥ 40 écrit en dur dans les CSS (jetons --z-* uniquement)', () => {
  const files = [path.join(www, 'styles.css'), ...fs.readdirSync(path.join(www, 'css')).filter(f => f.endsWith('.css')).map(f => path.join(www, 'css', f))];
  const bad = [];
  for (const f of files) fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => { for (const m of l.matchAll(/z-index:\s*(\d+)/g)) if (+m[1] >= 40) bad.push(`${path.basename(f)}:${i + 1} z-index:${m[1]}`); });
  assert.deepEqual(bad, [], 'utiliser var(--z-…)');
});
test('ui.js : sheet() passe par Overlay (pile, focus, défilement)', () => {
  const ui = fs.readFileSync(path.join(www, 'js/ui.js'), 'utf8'); assert.match(ui, /Overlay\.register\(\{ kind: 'sheet'/);
  assert.match(fs.readFileSync(path.join(www, 'index.html'), 'utf8'), /js\/overlay\.js/);
});

let chromium; try { ({ chromium } = await import('playwright')); } catch { try { ({ chromium } = req(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright')); } catch {} }
const harness = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${fs.readFileSync(path.join(www, 'styles.css'), 'utf8')}</style><style>${fs.readFileSync(path.join(www, 'css/quantum-glass.css'), 'utf8')}</style><style>${fs.readFileSync(path.join(www, 'css/service-dock.css'), 'utf8')}</style>
<style>.tw{height:300px;overflow:auto;transform:translateZ(0);backdrop-filter:blur(2px)} table{border-collapse:collapse;width:900px} th,td{height:40px;border:1px solid #555;padding:4px} .stk{position:sticky;left:0;top:0;z-index:17;background:#223}</style></head><body>
<div id="app"><div class="tw" id="tw"><table><thead><tr><th class="stk"><div class="sgd" style="position:relative"><button class="sgd-cur" id="cur">Services</button><div class="sgd-menu" hidden id="pm"><button class="sgd-mi" id="mi1">Item A</button><button class="sgd-mi">Item B</button></div></div></th><th>B</th></tr></thead><tbody>${Array.from({ length: 30 }, (_, i) => `<tr><td class="stk">L${i}</td><td><button id="b${i}">act${i}</button></td></tr>`).join('')}</tbody></table></div></div>
<div id="sheet-root"></div><script>document.getElementById('cur').onclick=()=>{const m=document.getElementById('pm');m.hidden=!m.hidden;};</script></body></html>`;
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { s.setHeader('content-type', 'text/html'); return s.end(harness); } const f = path.join(www, u); if (f.startsWith(www) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.setHeader('content-type', 'text/javascript'); return s.end(fs.readFileSync(f)); } s.statusCode = 404; s.end(); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port + '/';
const b = chromium ? await chromium.launch() : null;
const T = b ? test : test.skip;
let p, errs = [];
const boot = async () => { p = await (await b.newContext({ viewport: { width: 420, height: 800 } })).newPage(); errs = []; p.on('pageerror', e => errs.push(String(e))); await p.goto(base); for (const f of ['js/ui.js', 'js/overlay.js']) await p.addScriptTag({ url: base + f }); };
const topAt = (sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && (e === document.querySelector(s) || document.querySelector(s).contains(e)); }, sel);

T('O01 menu dans une cellule collante (overflow+transform+backdrop) : devant, non rogné', async () => {
  await boot();
  await p.click('#cur'); await p.waitForTimeout(100);
  const info = await p.evaluate(() => { const m = document.getElementById('pm'), r = m.getBoundingClientRect(); return { inRoot: m.parentNode.id === 'overlay-root', r: { l: r.left, t: r.top, rt: r.right, bt: r.bottom }, vw: innerWidth, vh: innerHeight }; });
  assert.ok(info.inRoot, 'menu déplacé dans #overlay-root'); assert.ok(info.r.l >= 0 && info.r.rt <= info.vw && info.r.t >= 0 && info.r.bt <= info.vh, 'dans l\'écran');
  assert.ok(await topAt('#mi1'), 'premier item réellement au premier plan (elementFromPoint)');
  await p.click('#mi1'); // choisir ne casse rien
  await p.evaluate(() => { document.getElementById('pm').hidden = true; });
  assert.equal(await p.evaluate(() => document.getElementById('pm').parentNode.id !== 'overlay-root'), true, 'remis à sa place');
  assert.deepEqual(errs, []);
});
T('O01b popover ancré sur un bouton de ligne : devant le tableau', async () => {
  await boot();
  await p.evaluate(() => { window.__pop = Overlay.popover(document.getElementById('b3'), '<button class="opt" id="po1">Ouvrir</button><button class="opt">Supprimer</button>', {}); });
  assert.ok(await topAt('#po1'));
  assert.equal(await p.evaluate(() => Overlay.depth()), 1);
});
T('O02 modale puis aperçu : ordre des couches et retour', async () => {
  await boot();
  await p.evaluate(() => { window.__s = sheet('<button id="inSheet">dans la feuille</button>', { title: 'Doc' }); showImage('data:image/gif;base64,R0lGODlhAQABAAAAACw=', 'x'); document.querySelector('.lightbox').id = 'lb'; });
  assert.ok(await p.evaluate(() => { const r = document.querySelector('#lb').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + 5); return !!e && !!e.closest('#lb'); }), 'aperçu (réel showImage) au-dessus de la feuille');
  assert.equal(await p.evaluate(() => { const l = parseInt(getComputedStyle(document.getElementById('lb')).zIndex, 10), s = parseInt(getComputedStyle(document.querySelector('.sheet-bg')).zIndex, 10); return l > s; }), true);
  await p.evaluate(() => document.getElementById('lb').remove()); await p.waitForTimeout(400);
  assert.ok(await topAt('#inSheet'), 'retour à la feuille');
});
T('O03 défilement / rotation : le popover suit son ancre et reste visible', async () => {
  await boot();
  await p.evaluate(() => { window.__pop = Overlay.popover(document.getElementById('b2'), '<button class="opt">X</button><button class="opt">Y</button>', {}); });
  const y0 = await p.evaluate(() => document.querySelector('.ov-pop').getBoundingClientRect().top);
  await p.evaluate(() => { document.getElementById('tw').scrollTop = 30; }); await p.waitForTimeout(120);
  const y1 = await p.evaluate(() => document.querySelector('.ov-pop').getBoundingClientRect().top);
  assert.ok(Math.abs((y0 - y1) - 30) <= 2, `suit le défilement (${y0}→${y1})`);
  await p.setViewportSize({ width: 800, height: 380 }); await p.waitForTimeout(150);
  const r = await p.evaluate(() => { const e = document.querySelector('.ov-pop').getBoundingClientRect(); return { b: e.bottom, r: e.right, w: innerWidth, h: innerHeight }; });
  assert.ok(r.b <= r.h && r.r <= r.w, 'visible après rotation');
  await p.evaluate(() => { document.getElementById('tw').scrollTop = 5000; }); await p.waitForTimeout(100);   // ancre sortie du cadre : pas d'erreur
  assert.deepEqual(errs, []);
});
T('O04 Retour Android : ferme seulement la couche du dessus', async () => {
  await boot();
  await p.evaluate(() => { window.__s = sheet('<button id="sb">x</button>', { title: 'T' }); window.__pop = Overlay.popover(document.getElementById('sb'), '<button class="opt">z</button>', {}); });
  assert.equal(await p.evaluate(() => Overlay.depth()), 2);
  await p.evaluate(() => goBack());
  assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('.ov-pop').length, document.querySelectorAll('.sheet-bg').length, Overlay.depth()]), [0, 1, 1], 'popover fermé, feuille intacte');
  await p.evaluate(() => goBack());
  assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('.sheet-bg').length, Overlay.depth(), BackStack.length]), [0, 0, 0]);
});
T('O04b Échap ferme la couche du dessus', async () => {
  await boot();
  await p.evaluate(() => { sheet('<p>a</p>', { title: 'A' }); sheet('<p>b</p>', { title: 'B' }); });
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => document.querySelectorAll('.sheet-bg').length), 1);
});
T('O05 focus et défilement restaurés à la fermeture', async () => {
  await boot();
  await p.evaluate(() => { document.getElementById('tw').scrollTop = 120; document.getElementById('b6').focus(); window.__s = sheet('<p>x</p>', { title: 'T' }); document.getElementById('tw').scrollTop = 0; });
  await p.evaluate(() => window.__s.close());
  const r = await p.evaluate(() => ({ st: document.getElementById('tw').scrollTop, id: document.activeElement.id }));
  assert.equal(r.st, 120); assert.equal(r.id, 'b6');
});
T('O06 changement d\'espace / déconnexion : aucune couche orpheline', async () => {
  await boot();
  await p.evaluate(() => { sheet('<p>x</p>', { title: 'T' }); Overlay.popover(document.getElementById('b1'), '<button class="opt">z</button>', {}); document.getElementById('cur').click(); });
  await p.evaluate(() => Overlay.closeAll('changement d\'espace'));
  const r = await p.evaluate(() => ({ s: document.querySelectorAll('.sheet-bg').length, o: document.getElementById('overlay-root').children.length, d: Overlay.depth(), bs: BackStack.length, au: Overlay.audit().orphans.length }));
  assert.deepEqual(r, { s: 0, o: 0, d: 0, bs: 0, au: 0 });
});
test('fermeture du navigateur', async () => { if (b) await b.close(); srv.close(); });
