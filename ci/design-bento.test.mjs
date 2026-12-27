// 1.0.411 — Design « Bento » : test sur l'application RÉELLE (www/index.html), espace fictif injecté dans la page de test seulement.
// Vérifie : chiffres de l'accueil calculés sur les données, priorités qui ouvrent la bonne page, barre du bas (3 à 5 onglets, libellés,
// 48 px, onglet actif, rien ne la recouvre), lisibilité (contraste) et absence de débordement sur toutes les rubriques, design « Riche » et thème sombre intacts.
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const pw = process.env.PLAYWRIGHT_PATH ? createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH) : await import('playwright');
const { chromium } = pw; void pathToFileURL;
const www = path.resolve(import.meta.dirname, '../www'), out = process.argv[2] || path.resolve(import.meta.dirname, '../ci-out/bento'); fs.mkdirSync(out, { recursive: true });
const T = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(www, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(www) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}/`;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const b = await chromium.launch();

async function open(w, h, { design = '', theme = '' } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, serviceWorkers: 'block' }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.route('**/*', async r => { const u = r.request().url();
    if (!u.startsWith(base) && !/^(blob|data):/.test(u)) return r.abort();   // aucun appel extérieur
    if (/\/js\/team\.js/.test(u)) { let s = fs.readFileSync(path.join(www, 'js/team.js'), 'utf8'); const i = s.indexOf('  const S = { user: null'), j = s.indexOf('\n', i); if (i < 0) throw new Error('état Team introuvable'); return r.fulfill({ contentType: 'application/javascript', body: s.slice(0, j) + ' globalThis.__S = S;' + s.slice(j) }); }
    return r.continue(); });
  await p.addInitScript(([d, t]) => { localStorage.setItem('askedName', '1'); localStorage.setItem('splash.sched', '{"mode":"off"}'); if (d) localStorage.setItem('st.design', d); if (t) localStorage.setItem('theme', t); }, [design, theme]);
  await p.goto(base + 'index.html'); await p.waitForFunction(() => globalThis.__S && typeof renderHome === 'function' && typeof DB !== 'undefined' && document.querySelector('.tm-login'), null, { timeout: 30000 });
  await p.evaluate(async () => {
    const S = __S; Object.assign(S, { user: { uid: 'u1', email: 'a@example.test' }, cid: 'c1', ready: true, company: { id: 'c1', name: 'Entreprise fictive', kind: 'org', orgType: 'entreprise', services: ['qualite'], svcKeys: ['qualite'], ownerUid: 'u1', plan: 'enterprise', planStatus: 'actif' }, me: { uid: 'u1', name: 'Test', role: 'patron', admin: true } }); S.members = [S.me];
    Object.assign(Team, { canSection: () => true, lvl: () => 3, isAdmin: () => true, svcOpen: () => true, canProject: () => true, canInvite: () => true });
    document.querySelectorAll('.tm-login, .fullpage, .sheet-bg').forEach(e => e.remove());
    globalThis.pvReminder = async () => {};   // le rappel des PV (testé dans st.mjs) recouvrirait l'écran pendant les mesures
    const pr = await DB.put('projects', { id: 'p1', name: 'Projet fictif', type: 'batiment' }); void pr;
    const old = new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10), row = (id, status) => ({ id, element: 'Voile ' + id, status, zone: 'A', niv: 'RDC' });
    await DB.put('folders', { id: 'f1', projectId: 'p1', name: 'RDC' }); await DB.put('plans', { id: 'pl1', projectId: 'p1', folderId: 'f1', name: 'Plan RDC' });
    await DB.put('receptions', { id: 'd1', projectId: 'p1', type: 'Ferraillage', date: todayISO(), rows: [row('a', 'ok'), row('b', 'reserve'), row('c', 'pending')] });
    await DB.put('receptions', { id: 'd2', projectId: 'p1', type: 'Ferraillage', date: old, rows: [row('d', 'ok'), row('e', 'ok'), row('f', 'ok')] });
    for (let i = 0; i < 4; i++) await DB.put('tasks', { projectId: 'p1', title: 'Réserve ' + i, status: i < 3 ? 'open' : 'done', num: i + 1 });
    App.project = null; await renderHome();
  });
  await p.waitForTimeout(700); const clean = () => p.evaluate(() => document.querySelectorAll('.sheet-bg, .fullpage').forEach(e => e.remove())); await clean();
  const sec = async s => { await p.evaluate(async s => { document.querySelectorAll('.sheet-bg, .fullpage').forEach(e => e.remove()); if (!App.project) await openProject(await DB.get('projects', 'p1')); App.section = s; App.search = ''; await renderSection(); }, s); await p.waitForTimeout(350); await clean(); };
  return { p, errs, sec, clean, ctx };
}
// lisibilité : contraste réel du texte (fond calculé, dégradés moyennés) et largeur de page
const audit = () => {
  const P = s => { const m = (s.match(/[\d.]+/g) || []).map(Number), q = /^color\(srgb/.test(s) ? 255 : 1; return [m[0] * q, m[1] * q, m[2] * q, m[3] ?? 1]; };
  const L = c => { const f = c.slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; }, over = (a, z) => [0, 1, 2].map(i => a[i] * a[3] + z[i] * (1 - a[3])).concat(1);
  const bg = e => { const st = []; for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x), g = (c.backgroundImage.match(/(rgba?\([^)]*\)|color\(srgb[^)]*\))/g) || []).map(P); if (g.length) { const m = [0, 1, 2, 3].map(i => g.reduce((a, v) => a + v[i], 0) / g.length); st.push(m); if (m[3] > .95) break; } const q = P(c.backgroundColor); if (q[3] > 0) { st.push(q); if (q[3] >= .99) break; } } return st.reverse().reduce((r, q) => over(q, r), [255, 255, 255, 1]); };
  const bad = [];
  for (const e of document.querySelectorAll('#app *')) { const t = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(''); if (!/[\p{L}\d]/u.test(t) || e.closest('svg, .qg-stage, [disabled]')) continue;
    const c = getComputedStyle(e), r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || c.visibility === 'hidden' || +c.opacity < .3) continue; let f = false; for (let x = e; x; x = x.parentElement) if (getComputedStyle(x).filter !== 'none') f = true; if (f) continue;
    const z = bg(e), a = L(over(P(c.color), z)), d = L(z), k = (Math.max(a, d) + .05) / (Math.min(a, d) + .05); if (k < 3) bad.push(k.toFixed(1) + ' ' + (e.className || e.tagName) + ' « ' + t.slice(0, 20) + ' »'); }
  return { bad: [...new Set(bad)], over: document.documentElement.scrollWidth - innerWidth };
};

for (const [w, h] of [[360, 780], [820, 1180]]) {
  const { p, errs, sec, clean, ctx } = await open(w, h), n = w + ' px : ';
  const home = await p.evaluate(() => ({ main: document.querySelector('.bt-main b')?.textContent, sub: document.querySelector('.bt-main small')?.textContent, t: [...document.querySelectorAll('.bt-t:not(.bt-main) b')].map(x => x.textContent), pr: [...document.querySelectorAll('.bt-p')].map(x => x.querySelector('b').textContent + ' | ' + x.querySelector('em').textContent), nav: [...document.querySelectorAll('.st-bnav span')].map(x => x.textContent).join('|') }));
  ok(home.main === '8' && home.sub === '5 PV · 3 réserves' && home.t.join() === '2,3', n + 'accueil : chiffres calculés sur les données (5 PV manquants + 3 réserves, 2 réceptions du jour) ' + JSON.stringify(home));
  ok(home.pr[0] === '5 PV à récupérer | 3 en retard' && home.pr[1] === '3 réserves à lever | Ouvertes', n + 'priorités : PV en retard d\'abord, puis réserves');
  ok(await p.locator('.bt-h').isVisible() && await p.locator('.brand .bt').isVisible(), n + 'titre « Priorités » et marque SITETEAM visibles');
  ok(home.nav === 'Projets|Pro|Équipe|Réglages', n + 'barre du bas de l\'accueil inchangée');
  await p.screenshot({ path: path.join(out, `accueil-${w}.png`) });
  await p.click('.bt-p:nth-child(2)'); await p.waitForTimeout(700); await clean();
  ok(await p.evaluate(() => App.section === 'tasks' && App.project.id === 'p1'), n + 'toucher une priorité ouvre la bonne page du projet');
  const nav = await p.evaluate(() => { const B = [...document.querySelectorAll('.st-pnav [data-pn]')]; return { l: B.map(x => x.textContent.trim()).join('|'), min: Math.min(...B.map(x => Math.min(x.getBoundingClientRect().height, x.getBoundingClientRect().width))), on: B.filter(x => x.classList.contains('on')).map(x => x.dataset.pn).join(), hit: B.every(x => { const r = x.getBoundingClientRect(); return x.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }), fab: (() => { const f = document.querySelector('.fab'), a = f && f.getBoundingClientRect(); return !a || a.bottom <= document.querySelector('.st-pnav').getBoundingClientRect().top + 6; })() }; });
  ok(nav.l === 'Projet|Plans|Suivi|Réserves|Menu' && nav.min >= 48 && nav.on === 'tasks' && nav.hit && nav.fab, n + 'barre du projet : 5 onglets avec libellés, ≥ 48 px, actif visible, rien ne la recouvre ' + JSON.stringify(nav));
  for (const [k, want] of [['plans', 'plans'], ['suivi', 'reception'], ['home', 'ptools']]) { await p.click(`.st-pnav [data-pn=${k}]`); await p.waitForTimeout(700); await clean(); const g = await p.evaluate(() => [App.section, document.querySelector('.st-pnav .on')?.dataset.pn]); ok(g[0] === want && g[1] === k, n + `onglet ${k} → ${want} (${g})`); }
  ok(await p.evaluate(() => { const s = document.querySelector('.qg-stage'); return !s || s.getBoundingClientRect().bottom <= document.querySelector('.st-pnav').getBoundingClientRect().top + 2; }), n + 'le radial s\'arrête au-dessus de la barre');
  await p.screenshot({ path: path.join(out, `projet-${w}.png`) });
  if(await p.locator('.sl-cabinet').count()){
    ok(await p.evaluate(()=>getComputedStyle(document.querySelector('#app > .topbar')).backgroundImage.includes('gradient')),n+'cadre porcelaine');
    await p.locator('.st-qa [data-sl-link=matrix]').click();
    await p.waitForSelector('.sl-register .rmx');
    ok(await p.locator('.sl-pages [data-page=matrix][aria-pressed=true]').count()===1,n+'accès direct à la matrice du registre');
    await sec('ptools');
  }
  await p.click('.st-pnav [data-pn=menu]'); await p.waitForSelector('.drawer'); ok(true, n + 'onglet Menu ouvre le menu du projet'); await p.evaluate(() => document.querySelectorAll('.drawer, .drawer-bg').forEach(e => e.remove()));
  await sec('reception'); const sh = await p.evaluate(() => { const s = document.querySelector('.sharebar'); return !!s && getComputedStyle(s).position === 'static' && !!s.closest('.rf-bar'); }); ok(sh, n + 'Partager est dans la rangée Filtres · Exporter, plus au-dessus des chiffres');
  await p.screenshot({ path: path.join(out, `suivi-${w}.png`) });
  const list = await p.evaluate(() => Object.keys(SECTIONS).filter(k => SECTIONS[k].available?.() !== false && sectionOn(k))), bad = [];
  for (const s of list) { try { await sec(s); } catch (e) { bad.push(s + ' : ' + e.message.split('\n')[0]); continue; } const a = await p.evaluate(audit); if (a.bad.length) bad.push(s + ' : ' + a.bad.slice(0, 3).join(' ; ')); if (a.over > 1) bad.push(s + ' : déborde de ' + a.over + ' px'); }
  ok(list.length > 30 && !bad.length, n + `${list.length} rubriques : s'ouvrent, texte lisible, rien ne déborde ${bad.slice(0, 8).join(' || ')}`);
  ok(!errs.length, n + 'aucune erreur JavaScript ' + [...new Set(errs)].slice(0, 4).join(' | ')); await ctx.close();
}
for (const [o, l] of [[{ design: 'riche' }, 'design Riche'], [{ theme: 'siteteam-dark' }, 'thème sombre']]) {
  const { p, sec, ctx } = await open(390, 844, o); const h = await p.evaluate(() => !!document.querySelector('.bto') || getComputedStyle(document.querySelector('.brand .bt')).display === 'none'); await sec('reception');
  const g = await p.evaluate(() => ({ cls: document.documentElement.className, nav: !!document.querySelector('.st-pnav'), share: (e => e && getComputedStyle(e).position)(document.querySelector('.sharebar')) }));
  ok(!h && !g.nav && g.share === 'fixed', l + ' : présentation d\'origine conservée ' + JSON.stringify(g)); await ctx.close();
}
await b.close(); srv.close(); if (fails) { console.log('ECHEC', fails); process.exit(1); } console.log('Design Bento OK');
