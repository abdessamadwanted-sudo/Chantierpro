// Test navigateur (Playwright, vrai CSS/JS de www/) du moteur d'interface générative et de l'agent dans la conversation.
//   node ci/ai-genui-ui-test.mjs ci-out/genui
// Vérifie : rendu responsive 360 px / tablette, aucune exécution de HTML/JS venant d'une spec, filtre/tri/sélection, graphiques,
// arbre, Gantt, formulaire → action structurée, exports réels (PDF / XLSX / CSV), visionneuse image, aperçu + confirmation + annulation.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), www = path.resolve(here, '../www');
const out = path.resolve(process.argv[2] || 'ci-out/genui'); fs.mkdirSync(out, { recursive: true });
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = require(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright')); }
const fflate = require('../www/vendor/fflate.min.js');
const fails = [], check = (ok, msg) => { console.log((ok ? 'OK   ' : 'FAIL ') + msg); if (!ok) fails.push(msg); };
const fake = fs.readFileSync(path.join(here, 'ai-agent-fakehost.mjs'), 'utf8').replace('export function createFakeHost', 'window.createFakeHost = function');

const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="file://${www}/styles.css"><link rel="stylesheet" href="file://${www}/css/ai-core.css"><link rel="stylesheet" href="file://${www}/css/ai-genui.css">
<style>body{margin:0;background:#06202c;color:#e6f7ff;min-height:100vh;font:15px system-ui}#list{display:flex;flex-direction:column;gap:10px;padding:10px;box-sizing:border-box;max-width:100vw}</style></head>
<body><div id="list"></div>
<script src="file://${www}/vendor/fflate.min.js"></script><script src="file://${www}/vendor/jspdf.umd.min.js"></script>
<script src="file://${www}/js/ai-agent-nlu.js"></script><script src="file://${www}/js/ai-genui.js"></script><script src="file://${www}/js/ai-agent.js"></script><script src="file://${www}/js/ai-agent-host.js"></script><script src="file://${www}/js/ai-agent-ui.js"></script>
<script>${fake}
window.__calls = []; window.__acts = [];
window.__env = (extra) => Object.assign({ lang: 'fr', onAction: a => window.__acts.push(['act', a]), onOpen: r => window.__acts.push(['open', r]), onExport: (f, s) => window.__acts.push(['export', f]) }, extra || {});
window.__render = (spec, env) => { const G = window.SiteTeamGenUI; const v = G.validateSpec(spec, { actions: new Set(['nav.section', 'resource.open', 'plans.create_level']) }); const box = document.createElement('div'); box.className = 'ai-msg bot ai-gu'; document.getElementById('list').append(box); const r = G.createRenderer(Object.assign(window.__env(), env || {})).render(v.spec, box); return { errors: v.errors, box, r }; };
window.__pwn = undefined;
</script></body></html>`;
const file = path.join(out, 'harness.html'); fs.writeFileSync(file, html);
const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
const open = async (vp, opts = {}) => { const ctx = await browser.newContext({ viewport: { width: vp[0], height: vp[1] }, deviceScaleFactor: 2, hasTouch: vp[0] < 700, acceptDownloads: true, ...opts }); const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(String(e))); await page.goto('file://' + file); return { ctx, page, errors }; };

const SPEC = {
  v: 1, title: 'Réserves du projet', blocks: [
    { type: 'alert', level: 'warn', title: '2 réserves en retard', text: 'À traiter avant la réception.', actions: [{ label: 'Voir', action: { id: 'nav.section', args: { target: 'tasks', status: 'late' } } }] },
    { type: 'dashboard', title: 'Synthèse', blocks: [
      { type: 'kpis', tiles: [{ label: 'Total', value: 12 }, { label: 'En retard', value: 2, tone: 'danger', action: { id: 'nav.section', args: { target: 'tasks', status: 'late' } } }, { label: 'Terminées', value: 7, tone: 'ok' }] },
      { type: 'chart', title: 'Statut', kind: 'donut', labels: ['Ouvertes', 'En retard', 'Terminées'], series: [{ name: 'Réserves', values: [3, 2, 7] }] },
      { type: 'chart', title: 'Par niveau', kind: 'stacked', labels: ['RDC', 'R+1', 'R+2', 'R+3', 'R+4', 'R+5', 'R+6', 'R+7', 'R+8', 'R+9'], series: [{ name: 'En attente', values: [1, 2, 3, 1, 0, 2, 4, 1, 2, 3] }, { name: 'OK', values: [3, 2, 1, 4, 5, 3, 1, 2, 2, 1] }] },
    ] },
    { type: 'table', title: 'Liste', select: true, columns: [{ key: 'title', label: 'Titre' }, { key: 'status', label: 'Statut', type: 'status' }, { key: 'due', label: 'Échéance', type: 'date' }, { key: 'n', label: 'N°', type: 'number' }],
      rows: Array.from({ length: 60 }, (_, i) => ({ title: i === 3 ? 'Fissure voile axe D3×D10' : 'Réserve ' + (60 - i), status: i % 3 ? 'open' : 'late', due: '2026-12-' + String(1 + (i % 28)).padStart(2, '0'), n: i, _open: { kind: 'task', rid: 'T' + i, projectId: 'P1' } })) },
    { type: 'tree', title: 'Organigramme', nodes: [{ id: 'r', parentId: null, label: 'Entreprise Atlas', badge: '5' }, { id: 'a', parentId: 'r', label: 'Conducteur', badge: '2' }, { id: 'b', parentId: 'r', label: 'Chef de chantier' }, { id: 'a1', parentId: 'a', label: 'Karim' }, { id: 'a2', parentId: 'a', label: 'Sara' }, { id: 'b1', parentId: 'b', label: 'Omar', open: { kind: 'project', rid: 'P1' } }] },
    { type: 'gantt', title: 'Échéances', today: '2026-12-09', items: [{ id: '1', label: 'Fissure voile', start: '2026-11-20', end: '2026-12-01', status: 'late', progress: 40, open: { kind: 'task', rid: 'T1' } }, { id: '2', label: 'Nettoyage dalle', start: '2026-12-02', end: '2026-12-20', status: 'doing', progress: 20 }, { id: '3', label: 'Réception R+6', start: '2027-01-05', end: '2027-02-10', status: 'todo' }] },
    { type: 'form', title: 'Nouveau niveau', fields: [{ key: 'name', label: 'Nom du niveau', required: true }], submit: { label: 'Créer', action: { id: 'plans.create_level', args: { projectId: 'P1' } }, bind: { name: 'name' } } },
    { type: 'fiche', title: 'Plan coffrage R+3', rows: [{ label: 'Niveau', value: 'R+3' }, { label: 'Zone', value: '1' }], open: { kind: 'plan', rid: 'PL1' } },
    { type: 'document', title: 'Aperçu', resource: { kind: 'plan', rid: 'PL1' } }, { type: 'bim3d', title: 'Maquette', resource: { kind: 'plan', rid: 'PL1' } },
  ],
};

for (const [name, vp] of [['mobile-360', [360, 740]], ['tablette-820', [820, 1180]]]) {
  const { ctx, page, errors } = await open(vp);
  const res = await page.evaluate(async spec => { const r = window.__render(spec, { getFileUrl: async () => window.createFakeHost().present.fileUrl() }); await new Promise(r => setTimeout(r, 400)); return { errors: r.errors }; }, SPEC);
  check(res.errors.length === 0, `${name} : spec complète valide (${res.errors.join(' | ')})`);
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, blocks: document.querySelectorAll('.gu-block').length, svgs: document.querySelectorAll('svg').length, small: [...document.querySelectorAll('button, .gu-input')].filter(b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5) && !b.closest('.gu-seg'); }).map(b => (b.className + ':' + b.textContent).slice(0, 40)) }));
  check(m.sw <= m.iw + 1, `${name} : aucun défilement horizontal de la page (${m.sw} ≤ ${m.iw})`);
  check(m.blocks >= 9 && m.svgs >= 3, `${name} : ${m.blocks} blocs, ${m.svgs} SVG rendus`);
  check(m.small.length === 0, `${name} : cibles tactiles ≥ 44 px (${m.small.slice(0, 4).join(', ')})`);
  await page.screenshot({ path: path.join(out, `${name}-complet.png`), fullPage: true });

  // tableau : filtre / tri / sélection / voir plus / ouverture
  const t = await page.evaluate(async () => {
    const tb = document.querySelector('.gu-tbl'); const bl = tb.closest('.gu-block'); const rows = () => bl.querySelectorAll('tbody tr').length; const o = { first: rows() };
    const inp = bl.querySelector('input[type=search]'); inp.value = 'fissure'; inp.dispatchEvent(new Event('input')); o.filtered = rows(); inp.value = ''; inp.dispatchEvent(new Event('input'));
    bl.querySelector('.gu-btn.gu-sm:not(.gu-ghost)').click(); o.more = rows();
    const ths = [...bl.querySelectorAll('.gu-th')]; ths[3].click(); ths[3].click(); o.sortedDesc = bl.querySelector('tbody tr td:nth-child(5)').textContent;   // colonne N° (avec case de sélection)
    const cb = bl.querySelectorAll('tbody input[type=checkbox]'); cb[0].click(); cb[1].click(); o.info = bl.querySelector('.gu-info').textContent;
    bl.querySelector('tbody tr').click(); return o;
  });
  check(t.first === 25 && t.more === 50, `${name} : pagination « voir plus » (${t.first} → ${t.more})`);
  check(t.filtered === 1, `${name} : filtre texte`); check(t.sortedDesc === '59', `${name} : tri numérique décroissant (${t.sortedDesc})`); check(/2 sélectionné/.test(t.info), `${name} : sélection (${t.info})`);
  // graphiques
  const c = await page.evaluate(() => { const ch = [...document.querySelectorAll('.gu-chart')][1]; const bl = ch.closest('.gu-block'); const n0 = bl.querySelectorAll('rect.gu-bar-r').length; bl.querySelector('.gu-leg').click(); const n1 = bl.querySelectorAll('rect.gu-bar-r').length; bl.querySelector('rect.gu-bar-r').dispatchEvent(new MouseEvent('click', { bubbles: true })); const read = bl.querySelector('.gu-read').textContent; const zoomBtn = [...bl.querySelectorAll('.gu-row .gu-btn')].find(b => b.textContent === '+'); zoomBtn.click(); const n2 = bl.querySelectorAll('rect.gu-bar-r').length; return { n0, n1, read, n2, pie: document.querySelectorAll('path.gu-seg').length }; });
  check(c.n1 < c.n0, `${name} : légende interactive masque une série (${c.n0} → ${c.n1})`); check(/En attente|OK/.test(c.read), `${name} : lecture au toucher (${c.read})`); check(c.n2 < c.n1 + 1 && c.pie === 3, `${name} : zoom du graphique et camembert (${c.n2}, ${c.pie} secteurs)`);
  // arbre
  const tr = await page.evaluate(() => { const bl = document.querySelector('.gu-tree'); const cnt = () => bl.querySelectorAll('.gu-node').length; const o = { start: cnt() }; bl.querySelectorAll('.gu-tog')[0].click(); o.collapsed = cnt(); [...bl.querySelectorAll('.gu-bar .gu-btn')].find(b => b.textContent === '⊞').click(); o.all = cnt(); const inp = bl.querySelector('input'); inp.value = 'omar'; inp.dispatchEvent(new Event('input')); o.hit = bl.querySelectorAll('.gu-nrow.hit').length; o.z0 = bl.querySelector('.gu-root').style.getPropertyValue('--gz'); [...bl.querySelectorAll('.gu-bar .gu-btn')].find(b => b.textContent === '+').click(); o.z1 = bl.querySelector('.gu-root').style.getPropertyValue('--gz'); return o; });
  check(tr.collapsed < tr.all && tr.all === 6 && tr.hit === 1 && +tr.z1 > +tr.z0, `${name} : arbre (repli ${tr.collapsed}, tout ${tr.all}, recherche, zoom)`);
  // gantt
  const g = await page.evaluate(() => { const bl = document.querySelector('.gu-gscroll').closest('.gu-block'); const svg = bl.querySelector('svg'); const w0 = +svg.getAttribute('width'); [...bl.querySelectorAll('.gu-row .gu-btn')].find(b => b.textContent === '+').click(); const w1 = +bl.querySelector('svg').getAttribute('width'); bl.querySelector('rect.gu-gbar').dispatchEvent(new MouseEvent('click', { bubbles: true })); return { w0, w1, read: bl.querySelector('.gu-read').textContent, today: !!bl.querySelector('.gu-today') }; });
  check(g.w1 > g.w0 && g.today && /Fissure voile|Nettoyage|Réception/.test(g.read), `${name} : Gantt (zoom ${g.w0}→${g.w1}, ligne du jour, lecture)`);
  // formulaire → action structurée
  const f = await page.evaluate(() => { window.__acts.length = 0; const fm = document.querySelector('form.gu-frm'); fm.requestSubmit(); const err1 = fm.querySelector('.gu-err').textContent; const n1 = window.__acts.length; fm.elements.name.value = 'R+9'; fm.requestSubmit(); return { err1, n1, acts: JSON.parse(JSON.stringify(window.__acts)) }; });
  check(/requis/i.test(f.err1) && f.n1 === 0, `${name} : formulaire : champ requis bloque l'envoi`); check(f.acts.length === 1 && f.acts[0][1].id === 'plans.create_level' && f.acts[0][1].args.name === 'R+9' && f.acts[0][1].args.projectId === 'P1', `${name} : formulaire → action structurée liée`);
  const d = await page.evaluate(async () => { await new Promise(r => setTimeout(r, 300)); const bl = document.querySelector('.gu-document'); return { img: !!bl.querySelector('img.gu-img'), zoom: bl.querySelectorAll('.gu-row .gu-btn').length }; });
  check(d.img && d.zoom >= 3, `${name} : visionneuse image avec zoom (${d.zoom} boutons)`);
  check(errors.length === 0, `${name} : aucune erreur JS (${errors.join('|').slice(0, 120)})`);
  await ctx.close();
}

// ---- sécurité : rien n'est interprété
{
  const { ctx, page, errors } = await open([360, 740]);
  const r = await page.evaluate(() => {
    const evil = '<img src=x onerror="window.__pwn=1"><script>window.__pwn=2<\/script>';
    const v = window.__render({ v: 1, title: evil, blocks: [
      { type: 'text', text: evil }, { type: 'alert', level: 'danger', title: evil, text: evil },
      { type: 'table', title: evil, columns: [{ key: 'a', label: evil }], rows: [{ a: evil }] }, { type: 'chart', title: evil, kind: 'bar', labels: [evil], series: [{ name: evil, values: [1] }] },
      { type: 'tree', title: evil, nodes: [{ id: 'a', parentId: null, label: evil, sub: evil, badge: evil }] }, { type: 'kpis', tiles: [{ label: evil, value: evil }] },
      { type: 'script', src: 'x' }, { type: 'text', text: 'x', onclick: 'window.__pwn=3' }, { type: 'actions', items: [{ label: 'x', action: { id: 'drop.database', args: {} } }] },
    ] });
    return { errors: v.errors.length, pwn: window.__pwn, imgs: v.box.querySelectorAll('img, script, iframe, object, embed, link, style').length, hasText: v.box.textContent.includes('<img src=x'), onattrs: [...v.box.querySelectorAll('*')].filter(e => [...e.attributes].some(a => /^on/i.test(a.name))).length, hrefs: v.box.querySelectorAll('[href], [src]').length };
  });
  check(r.errors === 3, `sécurité : 3 blocs illégitimes écartés (${r.errors})`); check(r.pwn === undefined, 'sécurité : aucun code de la spec exécuté'); check(r.imgs === 0 && r.onattrs === 0 && r.hrefs === 0, `sécurité : aucune balise/attribut dangereux injecté (${r.imgs}/${r.onattrs}/${r.hrefs})`); check(r.hasText, 'sécurité : le contenu apparaît comme TEXTE littéral');
  check(errors.length === 0, 'sécurité : aucune erreur JS'); await ctx.close();
}

// ---- exports réels (PDF / XLSX / CSV) via l'interface de l'agent
{
  const { ctx, page } = await open([360, 740]);
  await page.evaluate(() => { const h = window.createFakeHost(); window.__ui = window.SiteTeamAgentUI.create({ agentHost: h, doc: document, el: (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }, list: document.getElementById('list'), addMsg: (r, t) => { const d = document.createElement('div'); d.className = 'ai-msg bot'; d.textContent = t; document.getElementById('list').append(d); }, close() {} }); });
  const spec = { v: 1, title: 'Réserves Atlas', blocks: [{ type: 'table', title: 'Liste', columns: [{ key: 'a', label: 'Titre' }, { key: 'n', label: 'N', type: 'number' }], rows: [{ a: 'Fissure & <voile>', n: 3 }, { a: '=cmd|x', n: 4 }] }] };
  for (const fmt of ['xlsx', 'csv', 'pdf']) {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.evaluate(([f, s]) => window.__ui.exportSpec(f, s, 'fr'), [fmt, spec])]);
    const p = path.join(out, dl.suggestedFilename()); await dl.saveAs(p); const buf = fs.readFileSync(p);
    if (fmt === 'xlsx') { const z = fflate.unzipSync(new Uint8Array(buf)); check(!!z['xl/worksheets/sheet1.xml'] && /Fissure &amp; &lt;voile&gt;/.test(fflate.strFromU8(z['xl/worksheets/sheet1.xml'])), `export XLSX réel : ${dl.suggestedFilename()} (${buf.length} o)`); fs.writeFileSync(path.join(out, 'export-test.xlsx'), buf); }
    if (fmt === 'csv') { const t = buf.toString('utf8'); check(t.startsWith('﻿') && /'=cmd/.test(t), `export CSV réel : formule neutralisée (${dl.suggestedFilename()})`); }
    if (fmt === 'pdf') check(buf.slice(0, 5).toString() === '%PDF-' && buf.length > 800, `export PDF réel : ${dl.suggestedFilename()} (${buf.length} o)`);
  }
  await ctx.close();
}

// ---- agent dans la conversation : aperçu → confirmation → exécution vérifiée → annulation ; clarification ; lecture riche
{
  const { ctx, page, errors } = await open([360, 740]);
  await page.evaluate(() => { const h = window.createFakeHost(); window.__h = h; const list = document.getElementById('list'); const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
    window.__ui = window.SiteTeamAgentUI.create({ agentHost: h, doc: document, el, list, addMsg: (r, t) => { list.append(el('div', 'ai-msg bot', t)); }, close() {} });
    window.__assistant = { ask: async () => ({ status: 'clarify', intent: 'unknown', text: 'inconnu', lang: 'fr' }) }; });
  const ask = t => page.evaluate(t => window.__ui.route(t, window.__assistant).then(r => ({ agent: !!r.agent, status: r.status })), t);
  let r = await ask('فتح 10/12 ودير plancher R+6 axe d3*D10'); check(r.agent && r.status === 'preview', `agent : aperçu affiché (${JSON.stringify(r)})`);
  const plan = await page.evaluate(() => ({ card: !!document.querySelector('.ai-plan'), add: document.querySelector('.ai-plan-add')?.textContent, days: window.__h.S.receptions.length, buttons: [...document.querySelectorAll('.ai-plan button')].map(b => [b.textContent, b.getBoundingClientRect().height]) }));
  check(plan.card && /Plancher axe D3×D10/.test(plan.add) && plan.days === 1, `agent : diff visible, aucune écriture avant confirmation (${plan.add})`);
  check(plan.buttons.length === 2 && plan.buttons.every(b => b[1] >= 43.5), 'agent : boutons Confirmer / Annuler ≥ 44 px');
  await page.screenshot({ path: path.join(out, 'agent-apercu.png') });
  await page.evaluate(() => document.querySelector('.ai-plan .ai-ok').click()); await page.waitForTimeout(600);
  const ex = await page.evaluate(() => ({ days: window.__h.S.receptions.length, row: window.__h.S.receptions.find(d => d.date === '2026-12-10')?.rows[0], undo: !!document.querySelector('.ai-undo'), txt: [...document.querySelectorAll('.ai-msg')].map(x => x.textContent).join(' | ') }));
  check(ex.days === 2 && ex.row && ex.row.status === 'pending' && ex.undo, `agent : écriture exécutée et vérifiée, statut « pending », bouton d'annulation (${ex.row && ex.row.status})`);
  await page.evaluate(() => document.querySelector('.ai-undo').click()); await page.waitForTimeout(400);
  check(await page.evaluate(() => window.__h.S.receptions.length) === 1, 'agent : annulation exécutée (tableau créé par l\'agent retiré)');
  // lecture riche : tableau interactif issu de données réelles
  r = await ask('وريني جدول ديال les réserves'); await page.waitForTimeout(300);
  const rich = await page.evaluate(() => ({ table: document.querySelectorAll('.ai-gu .gu-tbl tbody tr').length, titles: [...document.querySelectorAll('.ai-gu .gu-tbl tbody tr td')].map(x => x.textContent).slice(0, 3) }));
  check(rich.table === 3, `agent : tableau de réserves affiché depuis les données (${rich.table} lignes)`);
  // clarification par projet
  await page.evaluate(() => { window.__h.S.ctx.projectId = null; }); r = await ask('ajoute plancher R+4'); const ch = await page.evaluate(() => document.querySelectorAll('.ai-agchoices .ai-chip').length);
  check(r.status === 'clarify' && ch === 2, `agent : une seule question avec ${ch} choix de projet`);
  await page.screenshot({ path: path.join(out, 'agent-conversation.png'), fullPage: true });
  check(errors.length === 0, `agent : aucune erreur JS (${errors.join('|').slice(0, 120)})`); await ctx.close();
}
await browser.close();
if (fails.length) { console.log(`\n${fails.length} échec(s)`); process.exit(1); } console.log('\nTous les contrôles passent');
