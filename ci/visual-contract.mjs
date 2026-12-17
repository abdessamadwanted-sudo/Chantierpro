// Visual Acceptance Gate — docs/SITETEAM_DESIGN_CONTRACT_V1.md
// Rend le vrai CSS/JS de l'application (www/) dans un harnais minimal, mesure la conformité au contrat Quantum Glass
// (références docs/quantum-glass/references) et enregistre des captures mobile / tablette / PC et un extrait de mouvement.
// Une CI fonctionnelle verte ne vaut pas validation graphique : ce script échoue si le rendu s'écarte du contrat.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const www = path.resolve(here, '../www');
const refs = path.resolve(here, '../docs/quantum-glass/references');
const out = path.resolve(process.argv[2] || 'ci-out/visual');
fs.mkdirSync(out, { recursive: true });
let chromium;
try { ({ chromium } = await import('playwright')); }
catch { ({ chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright')); }

const failures = [], notes = [];
const check = (ok, message) => { if (!ok) failures.push(message); notes.push((ok ? 'OK   ' : 'FAIL ') + message); };
const rgb = value => { const n = (value.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number); return /^color\(srgb/.test(value) ? n.map(v => Math.round(v * 255)) : n; };
const near = (a, b, tolerance) => a.length === 3 && b.length === 3 && a.every((v, i) => Math.abs(v - b[i]) <= tolerance);

const FULL = [['home', 'Accueil Qualité', 'home'], ['team', 'Espaces professionnels', 'team'], ['admin', 'Espaces administratifs', 'folder'],
  ['spatial', 'Périmètres terrain', 'layers'], ['direction', 'Organigramme & affectations', 'team'], ['technical', 'Suivi général', 'layers'],
  ['administrative', 'Suivi administratif', 'table'], ['laboratory', 'Laboratoire', 'form'], ['library', 'Bibliothèque générale', 'folder'],
  ['recolement', 'Récolement et archives', 'folder'], ['planning', 'Planning', 'calendar'], ['tasks', 'Mes tâches', 'tasks'],
  ['histo', 'Historique', 'history'], ['memberships', 'Memberships', 'team'], ['settings', 'Paramètres', 'settings']];
const SMALL = FULL.filter(([key]) => ['home', 'technical', 'library', 'planning', 'tasks'].includes(key));

function page(menu) {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${['styles.css', 'css/quality360.css', 'css/quality360-integration.css', 'css/premium-glass.css', 'css/quality-project.css', 'css/quantum-glass.css']
    .map(file => `<link rel="stylesheet" href="file://${www}/${file}">`).join('\n')}
<style>html,body{margin:0;height:100%}#app{min-height:100%}</style></head><body>
<div id="app" class="q-premium-shell q-service-brand"><div class="topbar dark"><div class="tb-title"><b class="q-brand-title">SITE<em>TEAM</em></b></div></div><nav class="q-premium-shell q-crystal-fixed-tools"><div class="st-qa qa-m" id="shortcuts" style="--n:4"></div></nav><div class="content" id="content" style="padding:0 12px"></div></div>
<script src="file://${www}/js/ui.js"></script>
<script>
window.esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
window.opened = [];
document.getElementById('shortcuts').innerHTML = [['maquette', 'Maquette 3D', 'cube', '#2563eb'], ['reception', 'Suivi technique', 'layers', '#be123c'], ['plansqa', 'Plans', 'plans', '#4f46e5'], ['library', 'Bibliothèque', 'folder', '#16a34a']]
  .map(([k, l, i, c]) => '<button class="st-qa-b" data-a="' + k + '" style="--c:' + c + '"><i>' + icon(i) + '</i><span>' + l + '</span></button>').join('');
window.Quality360Route = { register(m) { window.__mount = m; return () => {}; }, navigate(k) { window.opened.push(k); return true; }, menu() { return ${JSON.stringify(menu)}; } };
</script>
<script src="file://${www}/js/quantum-nav.js"></script>
<script src="file://${www}/js/quality360-ui.js"></script>
<script>
const adapters = new Proxy({}, { get: (t, k) => k in t ? t[k] : (() => Promise.resolve({ status: 'empty' })) });
Object.assign(adapters, {
  capabilities: () => ({ status: 'ready', data: { v6: true, director: false, privateAccess: false, teams: 'available', links: {}, historical: {}, edit: true } }),
  open: () => true, actorName: () => 'Recette',
});
const root = document.getElementById('content'); root.className = 'q360 qv3'; root.setAttribute('data-quality360-inline', '');
window.__mount({ root, signal: new AbortController().signal, project: { name: 'Hassan 22' }, adapters, registerNavigation() {} });
</script></body></html>`;
}

const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
const viewports = { 'mobile-360': [360, 740], 'mobile-412': [412, 860], 'tablette-820': [820, 1180], 'pc-1440': [1440, 900] };
const ctxOptions = (w, h, extra = {}) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 2, ...extra });
const errors = [];

async function open(context, menu, name) {
  const file = path.join(out, `harnais-${name}.html`);
  fs.writeFileSync(file, page(menu));
  const p = await context.newPage();
  p.on('pageerror', e => errors.push(name + ' : ' + e.message));
  await p.goto('file://' + file);
  await p.locator('.qg').waitFor();
  return p;
}
// Les polices installées diffèrent selon la machine : le contrôle est refait avec une police de repli large.
const WIDE = '*{font-family:"DejaVu Sans",Verdana,sans-serif !important}';
const setView = (p, key) => p.evaluate(k => QuantumNav.setView(k), key);   // 1.0.375 : le choix Radial / Liste vit dans Paramètres › Apparence (API QuantumNav.setView)
// Plus de sélecteur de thème (1.0.364) : les thèmes CSS restent testés en posant data-theme directement.
const setTheme = (p, key) => p.evaluate(k => { document.querySelector('.qg').dataset.theme = k; }, key);

// ---------- 1. Références : couleurs mesurées sur la capture prioritaire ----------
const refPage = await (await browser.newContext()).newPage();
const refData = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(refs, 'PRIORITE_liste.jpg')).toString('base64');
const sample = await refPage.evaluate(async src => {
  const image = new Image(); image.src = src; await image.decode();
  const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
  const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
  const at = (x, y) => [...context.getImageData(x, y, 1, 1).data].slice(0, 3);
  return { card: at(250, 285), cardLab: at(250, 440), cyanTile: at(560, 345), gap: at(350, 245), w: image.width, h: image.height };
}, refData);
notes.push('Référence liste : ' + JSON.stringify(sample));

// ---------- 2. Liste premium (téléphone) ----------
for (const [name, [w, h]] of Object.entries(viewports)) {
  const context = await browser.newContext(ctxOptions(w, h));
  const p = await open(context, FULL, name);
  // Radial par défaut
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(overflow <= 0, `${name} : aucun débordement horizontal (${overflow}px)`);
  const nodes = await p.locator('.qg-node').evaluateAll(list => list.map(n => n.dataset.n));
  check(nodes.length === 8 && nodes.at(-1) === 'more', `${name} : radial à 8 nœuds dont la catégorie « Plus de modules » (${nodes.join(',')})`);
  check(!nodes.includes('home'), `${name} : l'accueil n'est pas un nœud`);
  await p.screenshot({ path: path.join(out, `${name}-radial-quantum.png`), fullPage: false });

  if (name === 'mobile-360') {
    const wide = w >= 1000, dup = await p.getByRole('heading', { name: 'Service Qualité', exact: true }).isVisible() && await p.getByRole('navigation', { name: 'Actions Qualité' }).isVisible();
    check(dup === wide && await p.locator('.qg-title strong').isVisible(), `${name} : bandeau et accès doublons ${wide ? 'visibles sur PC' : 'retirés sur téléphone/tablette'} ; le titre du hub reste visible`);
    const radarBox = await p.locator('.qg-radial').boundingBox();
    check(radarBox.y + radarBox.height * 0.6 < h, `${name} : le radar est visible dès l'ouverture (y=${Math.round(radarBox.y)})`);
    // maquette « Design Protocol » : en-tête, thème en liste, onglets, HUD, barre historique en verre sombre
    const protocol = await p.evaluate(() => {
      const q = sel => document.querySelector(sel), accent = getComputedStyle(q('.qg')).getPropertyValue('--accent').trim();
      const tile = q('.st-qa-b'), cs = getComputedStyle(tile);
      return {
        title: q('.qg-title strong').textContent, titleColor: getComputedStyle(q('.qg-title strong')).color, crumb: q('.qg-crumb').innerText.replace(/\s+/g, ' '),
        home: !!q('.qg-home'), backDisabled: q('.qg-back').disabled, themeSelect: !!q('.qg-theme'),
        tabs: [...document.querySelectorAll('.qg-views button')].map(b => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')),
        hud: document.querySelector('.qg-hud-row, .qg-explorer') ? 'present' : 'absent', viewsInStage: !!q('.qg-views'), count: q('.qg-count').textContent, status: q('.qg-status').innerText.replace(/\s+/g, ' '), accent,
        tileImage: cs.backgroundImage, tileDistinct: new Set([...document.querySelectorAll('.st-qa-b')].map(b => getComputedStyle(b).backgroundImage)).size === document.querySelectorAll('.st-qa-b').length, tileHeight: tile.getBoundingClientRect().height, tileLabel: getComputedStyle(tile.querySelector('span')).color,
      };
    });
    check(protocol.title === 'Service Qualité' && protocol.crumb === 'SiteTeam / Service Qualité', `${name} : en-tête « ${protocol.title} » et fil « ${protocol.crumb} »`);
    check(protocol.home && protocol.backDisabled, `${name} : bouton accueil et retour (inactif à la racine)`);
    check(near(rgb(protocol.titleColor), [189, 140, 255], 2), `${name} : titre coloré par le thème Quantum (${protocol.titleColor})`);
    const bar = await p.evaluate(() => { const qa = document.querySelector('.st-qa'), b = document.querySelector('.st-qa-b'), r = b.getBoundingClientRect(), sp = b.querySelector('span'); return { sticky: getComputedStyle(qa).position, w: r.width, h: r.height, icon: b.querySelector('i').getBoundingClientRect().width, wraps: sp.scrollWidth <= sp.clientWidth + 1 }; });
    check(bar.sticky === 'sticky' && bar.w <= 72 && bar.h <= 90 && bar.icon <= 30, `${name} : barre d'accès rapide fixe (sticky), tuiles ${Math.round(bar.w)}×${Math.round(bar.h)} px, icône ${Math.round(bar.icon)} px (${bar.sticky})`);
    check(protocol.themeSelect === false, `${name} : plus de sélecteur « Design Protocol » (thème Quantum unique)`);
    check(protocol.tabs.length === 0 && !protocol.viewsInStage, `${name} : plus de sélecteur « Liste / Radial » dans le graphique (réglage dans Paramètres › Apparence)`);
    check(protocol.hud === 'absent' && protocol.count === '8 catégories' && !/QUANTUM_ENGINE/.test(protocol.status), `${name} : plus de « QUANTUM_ENGINE / READY » (${protocol.hud} | ${protocol.count})`);
    check(/^linear-gradient\(/.test(protocol.tileImage) && protocol.tileHeight >= 44 && protocol.tileDistinct, `${name} : barre de raccourcis d'origine conservée, une teinte de verre distincte par tuile`);
    await p.screenshot({ path: path.join(out, `${name}-barre-et-entete.png`), clip: { x: 0, y: 0, width: w, height: Math.min(h, 560) } });
    // chevauchements et cibles tactiles
    const geometry = await p.locator('.qg-node').evaluateAll(list => list.map(n => {
      const disc = n.querySelector('.qg-disc').getBoundingClientRect(), hit = n.querySelector('.qg-hit').getBoundingClientRect(), text = [...n.querySelectorAll('.qg-label')].map(t => t.getBoundingClientRect());
      return { id: n.dataset.n, disc: [disc.x, disc.y, disc.width, disc.height], hit: [hit.width, hit.height], text: text.map(r => [r.x, r.y, r.width, r.height]) };
    }));
    let overlap = 0;
    for (let i = 0; i < geometry.length; i++) for (let j = i + 1; j < geometry.length; j++) {
      const [ax, ay, aw, ah] = geometry[i].disc, [bx, by, bw, bh] = geometry[j].disc;
      if (ax < bx + bw && bx < ax + aw && ay < by + bh && by < ay + ah) overlap++;
    }
    check(overlap === 0, `${name} : aucun chevauchement entre les nœuds du radial`);
    check(geometry.every(g => g.hit[0] >= 44 && g.hit[1] >= 44), `${name} : cibles tactiles des nœuds ≥ 44 px`);
    check(geometry.every(g => g.text.every(([x, , tw]) => x >= g.disc[0] - 1 && x + tw <= g.disc[0] + g.disc[2] + 1)), `${name} : libellés contenus dans leur nœud (aucune troncature)`);
    // mouvement : nœuds stables, radar en rotation, particules
    const before = geometry.map(g => g.disc.map(v => Math.round(v)));
    const frame = async tag => { const clip = await p.locator('.qg-radial').boundingBox(); await p.screenshot({ path: path.join(out, `radar-${tag}.png`), clip }); return fs.readFileSync(path.join(out, `radar-${tag}.png`)); };
    const f0 = await frame('t0'); await p.waitForTimeout(1500); const f1 = await frame('t1'); await p.waitForTimeout(1500); const f2 = await frame('t2');
    check(!f0.equals(f1) && !f1.equals(f2), `${name} : l'anneau et les particules évoluent entre les images`);
    const after = await p.locator('.qg-node .qg-disc').evaluateAll(list => list.map(n => { const r = n.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(v => Math.round(v)); }));
    check(JSON.stringify(after) === JSON.stringify(before), `${name} : positions des nœuds stables pendant l'animation`);
    const motion = await p.evaluate(() => ({
      ring: getComputedStyle(document.querySelector('.qg-seg-ring')).animationDuration,
      name: getComputedStyle(document.querySelector('.qg-seg-ring')).animationName, sweep: document.querySelectorAll('.qg-radar, .qg-sweep').length, particles: [...document.querySelectorAll('animateMotion')].map(a => a.getAttribute('dur')),
    }));
    check(motion.sweep === 0 && parseFloat(motion.ring) >= 72 && motion.name === 'qg-spin', `${name} : aucun balayage radar rotatif, anneau très lent (≥ 72 s) (${motion.ring})`);
    check(motion.particles.length === 8 && motion.particles.every(d => parseFloat(d) >= 2 && parseFloat(d) <= 4), `${name} : 8 particules de 2 à 4 s (${motion.particles.join(',')})`);
    // suspension hors écran (l'écran entier est de toute façon remplacé quand la page est masquée)
    await p.evaluate(() => { document.querySelector('.qg').style.marginTop = '4000px'; });
    await p.waitForTimeout(400);
    check(await p.locator('.qg.qg-paused').count() === 1, `${name} : animations suspendues quand le radar est hors écran`);
    await p.evaluate(() => { document.querySelector('.qg').style.marginTop = ''; });
    await p.waitForTimeout(300);
    check(await p.locator('.qg.qg-paused').count() === 0, `${name} : animations reprises quand le radar redevient visible`);
    // typographie et jetons
    const tokens = await p.evaluate(() => { const s = getComputedStyle(document.querySelector('.qg')); return ['--bg', '--surface', '--border', '--text'].map(k => s.getPropertyValue(k).trim()); });
    check(JSON.stringify(tokens) === JSON.stringify(['#080b15', '#141829', '#333951', '#e7eaf8']), `${name} : jetons Quantum Obsidian (${tokens.join(' ')})`);
    const shell = await p.evaluate(() => getComputedStyle(document.querySelector('#app')).backgroundColor);
    check(near(rgb(shell), [8, 11, 21], 3), `${name} : fond de la coque Obsidian, pas de bleu marine uniforme (${shell})`);
    // 4 thèmes
    const colours = {};
    for (const theme of ['Quantum', 'Amethyst', 'Sapphire', 'Matrix']) {
      await setTheme(p, theme);
      colours[theme] = await p.locator('.qg-node .qg-disc').evaluateAll(list => [...new Set(list.map(n => getComputedStyle(n).stroke))]);
      await p.screenshot({ path: path.join(out, `${name}-radial-${theme.toLowerCase()}.png`) });
    }
    check(colours.Quantum.length >= 5, `Quantum : accents multicolores (${colours.Quantum.length} teintes)`);
    check(colours.Matrix.length === 1 && near(rgb(colours.Matrix[0]), [73, 255, 130], 2), `Matrix : vert monochrome (${colours.Matrix})`);
    check(colours.Amethyst.length === 1 && colours.Sapphire.length === 1 && colours.Amethyst[0] !== colours.Sapphire[0], 'Amethyst et Sapphire : monochromes distincts');
    await setTheme(p, 'Quantum');

    // interactions : catégorie, retour, fil d'Ariane, accès direct aux vrais modules
    await p.locator('.qg-node[data-n="more"]').click();
    check((await p.locator('.qg-crumb').innerText()).includes('Plus de modules'), 'changement de catégorie : fil d’Ariane mis à jour');
    check(await p.locator('.qg-node').count() === 7, 'la catégorie ne contient que ses enfants (7 modules)');
    await p.locator('.qg-back').click();
    check(await p.locator('.qg-node').count() === 8, 'retour à la racine');
    await p.locator('.qg-node[data-n="technical"]').click();
    check(JSON.stringify(await p.evaluate(() => window.opened)) === '["technical"]', 'Suivi technique ouvre immédiatement la route réelle, sans écran intermédiaire');
    await p.locator('.qg-node[data-n="more"]').click();
    await p.locator('.qg-node[data-n="planning"]').click();
    check((await p.evaluate(() => window.opened)).at(-1) === 'planning', 'un module d’une catégorie ouvre sa route réelle');
    // clavier
    await p.locator('.qg-back').click();
    await p.locator('.qg-node').first().focus();
    await p.keyboard.press('ArrowRight');
    check(await p.evaluate(() => document.activeElement?.dataset.n) === 'administrative', 'clavier : flèches entre les nœuds');
    await p.keyboard.press('Enter');
    check((await p.evaluate(() => window.opened)).at(-1) === 'administrative', 'clavier : Entrée ouvre le module');
    // recherche et menu déroulant (repliés derrière la loupe pour laisser le radar visible)
    check(!(await p.locator('.qg-find').isVisible()), 'recherche repliée par défaut');
    await p.locator('.qg-find-toggle').click();
    await p.locator('.qg-search').fill('labo');
    check(await p.locator('.qg-card[data-n="laboratory"]').count() === 1, 'recherche : « labo » trouve Laboratoire');
    await p.locator('.qg-search').fill('hist');
    check(await p.locator('.qg-card[data-n="histo"]').count() === 1, 'recherche : un module de la catégorie est trouvé depuis la racine');
    await p.locator('.qg-search').fill('');
    await p.locator('.qg-jump').selectOption('recolement');
    check((await p.evaluate(() => window.opened)).at(-1) === 'recolement', 'menu déroulant : accès direct à un module');
  }

  // Liste
  await setView(p, 'list');
  await p.screenshot({ path: path.join(out, `${name}-liste-quantum.png`) });
  const card = await p.locator('.qg-card').first().evaluate(c => {
    const s = getComputedStyle(c), g = c.querySelector('.qg-glyph').getBoundingClientRect(), ch = c.querySelector('.qg-chev').getBoundingClientRect(), r = c.getBoundingClientRect();
    return { bg: s.backgroundColor, radius: s.borderTopLeftRadius, height: r.height, width: r.width, glyph: [g.width, g.height], glyphLeft: g.x, chevLeft: ch.x,
      glyphColor: getComputedStyle(c.querySelector('.qg-glyph svg')).stroke, chevColor: getComputedStyle(c.querySelector('.qg-chev')).color, parent: c.parentElement.getBoundingClientRect().width };
  });
  check(near(rgb(card.bg), [22, 25, 43], 2) && near(rgb(card.bg), sample.card, 12), `${name} liste : carte #16192b conforme à la référence mesurée (${card.bg} ~ ${sample.card})`);
  check(card.radius === '14px' && card.height >= 54 && card.height <= 70, `${name} liste : rayon 14 px, hauteur compacte 54–70 px`);
  check(card.glyph[0] === 38 && card.glyph[1] === 38, `${name} liste : icône dans un carré teinté de 38 px`);
  check(card.glyphColor === card.chevColor, `${name} liste : chevron de même couleur que l'icône`);
  check(card.glyphLeft < card.chevLeft, `${name} liste (LTR) : icône à gauche, chevron à droite`);
  if (w < 800) check(card.width >= card.parent * 0.95, `${name} liste : cartes pleine largeur`);
  const tile = await p.locator('.qg-glyph').nth(2).evaluate(g => getComputedStyle(g).backgroundColor);
  notes.push(`${name} : tuile teintée ${tile}`);
  if (name === 'mobile-360') {
    const tint = await p.locator('.qg-card').nth(1).evaluate(c => getComputedStyle(c.querySelector('.qg-glyph')).backgroundColor);
    check(near(rgb(tint), sample.cyanTile, 22), `liste : teinte de l'icône cyan proche de la référence (${tint} ~ ${sample.cyanTile})`);
    // RTL : icône à droite, chevron à gauche (capture de référence)
    await p.evaluate(() => { document.documentElement.dir = 'rtl'; });
    const rtl = await p.locator('.qg-card').first().evaluate(c => ({ glyph: c.querySelector('.qg-glyph').getBoundingClientRect().x, chev: c.querySelector('.qg-chev').getBoundingClientRect().x,
      flip: getComputedStyle(c.querySelector('.qg-chev svg')).transform }));
    check(rtl.glyph > rtl.chev && rtl.flip !== 'none', 'liste (RTL) : icône à droite, chevron à gauche et inversé');
    await p.screenshot({ path: path.join(out, `${name}-liste-rtl.png`) });
    await p.evaluate(() => { document.documentElement.dir = 'ltr'; });
    await setTheme(p, 'Matrix'); await p.screenshot({ path: path.join(out, `${name}-liste-matrix.png`) });
    const mc = await p.locator('.qg-card').first().evaluate(c => getComputedStyle(c.querySelector('.qg-chev')).color);
    check(near(rgb(mc), [73, 255, 130], 2), 'liste Matrix : accents verts');
    await setTheme(p, 'Quantum');
  }
  // Mode « Icônes 3D » retiré de l'interface (1.0.365, demande du propriétaire) : Liste et Radial uniquement.
  await context.close();
}

// ---------- 2b. Police de repli large : aucun débordement ni chevauchement ----------
for (const [name, [w, h]] of Object.entries(viewports)) {
  const context = await browser.newContext(ctxOptions(w, h));
  const p = await open(context, FULL, 'police-large-' + name);
  await p.addStyleTag({ content: WIDE }); await p.waitForTimeout(300);
  for (const view of ['radial', 'list']) {
    await setView(p, view);
    const extra = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(extra <= 0, `${name} (police large, ${view}) : aucun débordement horizontal (${extra}px)`);
  }
  await context.close();
}

// ---------- 3. Profil à peu de modules : liste à plat sans catégorie « Plus » ----------
{
  const context = await browser.newContext(ctxOptions(390, 800));
  const p = await open(context, SMALL, 'peu-de-modules');
  const ids = await p.locator('.qg-node').evaluateAll(list => list.map(n => n.dataset.n));
  check(JSON.stringify(ids) === '["technical","library","planning","tasks"]', 'profil restreint : seuls les modules autorisés apparaissent, sans « Plus »');
  await context.close();
}

// ---------- 4. Mouvement réduit et économie ----------
{
  const context = await browser.newContext(ctxOptions(390, 800, { reducedMotion: 'reduce' }));
  const p = await open(context, FULL, 'mouvement-reduit');
  const state = await p.evaluate(() => ({ radar: getComputedStyle(document.querySelector('.qg-seg-ring')).animationName, particles: document.querySelectorAll('animateMotion').length }));
  check(state.radar === 'none' && state.particles === 0, 'prefers-reduced-motion : aucune animation, particules fixes');
  await context.close();
  const eco = await browser.newContext(ctxOptions(390, 800));
  const q = await open(eco, FULL, 'economie');
  await q.locator('.qg-eco').click();
  const ecoState = await q.evaluate(() => ({ radar: getComputedStyle(document.querySelector('.qg-seg-ring')).animationName, particles: document.querySelectorAll('animateMotion').length }));
  check(ecoState.radar === 'none' && ecoState.particles === 0, 'option Éco : animations coupées');
  await eco.close();
}

// ---------- 4b. Compact Glass Service Dock : dimensions du contrat, défilement, menu, sélection ----------
{
  const ids = [['qual', 'Service Qualité'], ['travaux', 'Service Travaux'], ['hse', 'Service HSE'], ['etu', 'Service Études'], ['topo', 'Service Topographique'], ['labo', 'Service Laboratoire'], ['fin', 'Service Finance'], ['methodes', 'Méthodes']];
  for (const [name, w, h] of [['mobile-360', 360, 800], ['mobile-412', 412, 860], ['pc-1440', 1440, 900]]) {
    const context = await browser.newContext(ctxOptions(w, h));
    const p = await context.newPage();
    const dockHtml = path.join(out, `harnais-dock-${name}.html`);
    fs.writeFileSync(dockHtml, `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <link rel="stylesheet" href="file://${www}/styles.css"><link rel="stylesheet" href="file://${www}/css/service-dock.css"></head><body style="margin:0;background:#080b15;padding:10px"><div id="h" style="position:relative"></div>
      <script src="file://${www}/js/service-dock.js"></script></body></html>`);
    await p.goto('file://' + dockHtml);
    await p.waitForFunction(() => window.CompactGlassServiceDock);
    await p.evaluate(items => { window.__sel = []; window.__off = []; CompactGlassServiceDock.mount(document.getElementById('h'), { items: items.map(([key, label]) => ({ id: 'id-' + key, key, label, available: key !== 'methodes' })), active: 'id-hse', onSelect: it => window.__sel.push(it.key), onInactive: it => window.__off.push(it.key) }); }, ids);
    await p.waitForTimeout(500);
    const m = await p.evaluate(() => {
      const cur = document.querySelector('.sgd-cur'), r = cur.getBoundingClientRect(), host = document.getElementById('h').getBoundingClientRect();
      return { h: r.height, w: r.width, right: Math.abs(host.right - r.right) < 14, label: cur.querySelector('span').textContent, color: getComputedStyle(cur.querySelector('i')).color,
        tabs: document.querySelectorAll('.sgd-b').length, menuHidden: document.querySelector('.sgd-menu').hidden, page: document.documentElement.scrollWidth <= document.documentElement.clientWidth };
    });
    check(m.h >= 44 && m.w <= 230 && m.right && m.tabs === 0, `${name} dock : un seul bouton compact (${Math.round(m.w)}×${Math.round(m.h)} px) aligné à droite, plus de barre de services`);
    check(m.label === 'HSE' && m.menuHidden && m.page, `${name} dock : seul le service actif est visible, menu fermé, aucun débordement`);
    await p.locator('.sgd-cur').click();
    const v = await p.evaluate(() => { const it = [...document.querySelectorAll('.sgd-mi')].map(i => i.getBoundingClientRect()); return { n: it.length, vertical: it.every((r, k) => k === 0 || r.top > it[k - 1].top + 20), colors: new Set([...document.querySelectorAll('.sgd-mi i')].map(i => getComputedStyle(i).color)).size, inView: it.every(r => r.left >= 0 && r.right <= innerWidth) }; });
    check(v.n === ids.length && v.vertical && v.inView && await p.locator('.sgd-menu').isVisible(), `${name} dock : menu vertical avec les ${ids.length} services, dans l'écran`);
    check(v.colors === ids.length, `${name} dock : une couleur d'icône par service`);
    await p.locator('.sgd-mi', { hasText: 'Service Finance' }).click();
    check(JSON.stringify(await p.evaluate(() => window.__sel)) === '["fin"]' && await p.locator('.sgd-menu').isHidden(), `${name} dock : sélection depuis le menu, menu refermé`);
    await p.locator('.sgd-cur').click(); await p.locator('.sgd-mi', { hasText: 'Méthodes' }).click();
    check(JSON.stringify(await p.evaluate(() => [window.__sel, window.__off])) === '[["fin"],["methodes"]]', `${name} dock : service à activer → onInactive, jamais onSelect`);
    await p.locator('.sgd-cur').click(); await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(out, `${name}-service-dock.png`), clip: { x: 0, y: 0, width: w, height: 520 } });
    await context.close();
  }
}

// ---------- 4c. Design Quantum généralisé aux services (ServiceHub) ----------
{
  const svg = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="4" width="16" height="16" rx="3"/></svg>';
  const tool = (k, l) => `<button class="st-tool" data-tool="${k}" style="--c:#4ade80"><i class="st-ico">${svg}</i><span>${l}</span></button>`;
  const volet = (v, t, tools) => `<details class="st-qs" data-qs="${v}" open><summary><i class="st-qs-ic">${svg}</i><span><b>${t}</b><small>x</small></span><em>${tools.length}</em></summary><div class="st-tgrid">${tools.map(([k, l]) => tool(k, l)).join('')}</div></details>`;
  for (const [name, w, h] of [['mobile-390', 390, 844], ['tablette-820', 820, 1180]]) {
    const context = await browser.newContext(ctxOptions(w, h));
    const p = await context.newPage();
    const errors2 = []; p.on('pageerror', e => errors2.push(String(e)));
    const hubHtml = path.join(out, `harnais-hub-${name}.html`);
    fs.writeFileSync(hubHtml, `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${['styles.css', 'css/quality360.css', 'css/premium-glass.css', 'css/quantum-glass.css', 'css/service-dock.css'].map(f => `<link rel="stylesheet" href="file://${www}/${f}">`).join('')}</head>
<body style="margin:0;background:#080b15"><div id="app"><div class="content" id="content" style="padding:0 12px"><div class="st-ptools-p" id="panel"><section class="st-service-focus" data-service-focus="travaux" id="wrap">
<button class="st-focus-back" data-a="svcback">Retour aux services</button><div class="st-focus-context">Projet · Enterprise · Service Travaux</div>
<details class="st-tcat st-svc-node" data-sg="travaux" open style="--c:#4ade80"><summary class="st-tcat-h"><span class="st-node-icon"></span><span class="st-node-copy"><b>Service Travaux</b><small>3 volets accessibles</small></span></summary>
<div class="st-volets" id="vol"><div class="st-tree-connector"></div>
${volet('travaux.adm', 'Administratif', [['planning', 'Planning'], ['reunions', 'Réunions'], ['gestion', 'Gestion']])}
${volet('travaux.ter', 'Terrain', [['avancement', 'Avancement'], ['beton', 'Béton'], ['calc', 'Calculs & Topo'], ['materiaux', 'Matériaux']])}
<button class="st-qs-set" data-a="qsset">⚙️ Répartition Administratif / Terrain / Commun</button></div></details></section></div></div></div>
<script src="file://${www}/js/ui.js"></script><script src="file://${www}/js/quantum-nav.js"></script><script src="file://${www}/js/service-dock.js"></script></body></html>`);
    await p.goto('file://' + hubHtml);
    await p.waitForFunction(() => typeof ServiceHub !== 'undefined' && typeof QuantumNav !== 'undefined' && typeof icon !== 'undefined');
    await p.evaluate(() => { window.__tools = []; window.__set = 0; document.querySelectorAll('.st-tool').forEach(b => b.onclick = () => window.__tools.push(b.dataset.tool)); const o = document.querySelector('.st-qs-set'); if (o) o.onclick = () => { window.__set++; }; });
    const mounted = await p.evaluate(() => ServiceHub.mount(document.getElementById('wrap'), document.querySelector('.st-svc-node'), icon));
    await p.waitForTimeout(400);
    await p.evaluate(() => CompactGlassServiceDock.adopt());
    const st = await p.evaluate(() => {
      const vis = sel => { const e = document.querySelector(sel); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0; };
      return { hub: !!document.querySelector('.st-qg-hub .qg'), title: document.querySelector('.qg-title strong').textContent, color: getComputedStyle(document.querySelector('.qg-title strong')).color,
        originals: document.querySelectorAll('.st-tool').length, originalsVisible: vis('.st-tool') || vis('details.st-qs'), card: vis('.st-svc-node > summary'), back: vis('.st-focus-back'), ctx: vis('.st-focus-context'), set: vis('.st-qs-set'), gear: !!document.querySelector('.qg-gear'),
        overflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth };
    });
    check(mounted && st.hub && st.title === 'Service Travaux' && near(rgb(st.color), [255, 180, 94], 3), `${name} hub service : Quantum monté sur les volets réels, titre aux couleurs du service (${st.color})`);
    check(st.originals === 7 && !st.originalsVisible && !st.card && !st.back && !st.ctx && !st.set && !st.gear, `${name} hub service : 7 outils d'origine conservés (masqués), carte du service / retour / contexte et barre Répartition retirés de l'écran`);
    check(st.overflow, `${name} hub service : aucun débordement horizontal`);
    await p.evaluate(() => QuantumNav.setView('list'));
    await p.locator('.qg-card', { hasText: 'Terrain' }).click();
    await p.locator('.qg-card', { hasText: 'Béton' }).click();
    check(JSON.stringify(await p.evaluate(() => window.__tools)) === '["beton"]', `${name} hub service : un clic sur « Béton » déclenche le vrai bouton d'origine`);
    // Dock des services dans le cadre (à la place du titre) + 🔔 dans la rangée d'outils
    await p.evaluate(() => {
      const h = document.createElement('div'); h.id = 'dockhost'; document.getElementById('panel').prepend(h);
      CompactGlassServiceDock.mount(h, { items: [['travaux', 'Service Travaux'], ['qual', 'Service Qualité'], ['hse', 'Service HSE']].map(([key, label]) => ({ id: 'id-' + key, key, label, available: true })), active: 'id-travaux', onSelect() {}, onInactive() {} });
      const bar = document.createElement('div'); bar.className = 'pt-bar'; bar.innerHTML = '<button class="pt-sq" data-x="data">🔔 <b>7</b></button>'; document.getElementById('panel').prepend(bar);
      CompactGlassServiceDock.adopt();
    });
    // 1.0.374 : le sélecteur de service quitte le cadre (choix sur l'accueil) ; « + » et 🔔 vivent DANS le cadre (même rangée que accueil · recherche · retour · avant)
    const slot = await p.evaluate(() => { const qg = document.querySelector('.qg'), act = qg.querySelector('.qg-stage > .qg-navrow'), bell = act && act.querySelector('.qg-bell'), add = act && act.querySelector('.qg-add'), dock = document.querySelector('.sgd'),
        r = bell && bell.getBoundingClientRect(), a = add && add.getBoundingClientRect();
      return { act: !!act, bell: !!bell, add: !!add, dockOut: !dock || (!dock.closest('.qg') && (dock.hidden || getComputedStyle(dock).display === 'none')), noOld: !document.querySelector('.pt-bar .pt-sq'), titleHidden: getComputedStyle(qg.querySelector('.qg-title strong')).position === 'absolute' || getComputedStyle(qg.querySelector('.qg-head')).position === 'absolute',
        inFrame: !!r && !!a && r.right <= innerWidth && a.left >= 0 && r.height >= 40 && a.height >= 40 && Math.abs((r.top + r.height / 2) - (a.top + a.height / 2)) < 8 }; });
    check(slot.act && slot.bell && slot.add && slot.dockOut && slot.noOld && slot.titleHidden && slot.inFrame, `${name} hub service : « + » et 🔔 DANS le cadre (cibles ≥ 44 px, même rangée), sélecteur de service retiré du cadre`);
    // Catégories personnalisées : « + » ajoute une catégorie (vide ou liée), visible aussitôt ; liée → ouvre le vrai outil
    check(await p.locator('.qg-add').isVisible(), `${name} hub service : bouton « + » pour ajouter une catégorie dans le cadre`);
    await p.locator('.qg-add').click();
    await p.locator('.qg-sheet-input[type="text"]').fill('Ma catégorie');
    await p.locator('.qg-sheet-ok').click();
    check(await p.locator('.qg-card', { hasText: 'Ma catégorie' }).count() === 1 && await p.locator('.qg-sheet').count() === 0, `${name} hub service : catégorie « Ma catégorie » ajoutée au niveau affiché`);
    await p.locator('.qg-add').click();
    await p.locator('.qg-sheet-input[type="text"]').fill('Raccourci béton');
    await p.locator('.qg-sheet select').selectOption({ label: 'Terrain › Béton' }).catch(async () => { await p.locator('.qg-sheet select').selectOption({ index: 1 }); });
    await p.locator('.qg-sheet-ok').click();
    await p.locator('.qg-card', { hasText: 'Raccourci béton' }).click();
    const linked = await p.evaluate(() => window.__tools);
    check(linked.length === 2 && linked[1] === linked[0], `${name} hub service : catégorie liée → ouvre le même outil (${linked})`);
    await p.locator('.qg-card', { hasText: 'Ma catégorie' }).click();
    check(await p.locator('.qg-title strong').textContent() === 'Ma catégorie', `${name} hub service : une catégorie personnalisée vide s'ouvre sans erreur (centre = « Ma catégorie »)`);
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(out, `${name}-hub-service-categorie-vide.png`) });
    await p.screenshot({ path: path.join(out, `${name}-hub-service-travaux.png`) });
    check(errors2.length === 0, `${name} hub service : aucune erreur JavaScript${errors2.length ? ' : ' + errors2[0] : ''}`);
    await context.close();
  }
}

// ---------- 4d. Plans : niveaux en bouton déroulant, catégorie à côté, repli, alertes, icônes colorées (1.0.366) ----------
{
  for (const [name, w, h] of [['mobile-390', 390, 844], ['tablette-820', 820, 1180]]) {
    const context = await browser.newContext(ctxOptions(w, h));
    const p = await context.newPage();
    const html = path.join(out, `harnais-plans-${name}.html`);
    const lv = [['0-SSL', '#38bdf8', 3, 0], ['1-MEZZ', '#a78bfa', 2, 2], ['2-RDC', '#34d399', 1, 0], ['R+1', '#fbbf24', 2, 5], ['R+2', '#fb7185', 2, 0], ['R+3', '#f472b6', 2, 0], ['R+4', '#60a5fa', 1, 0], ['R+5', '#fb923c', 1, 0], ['R+6', '#2dd4bf', 1, 0]];
    const ic = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7h6l2 2h10v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/></svg>';
    const al = n => n ? `<em class="plv-al${n > 3 ? ' red' : ''}">${ic}<b>${n}</b></em>` : '';
    fs.writeFileSync(html, `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${['styles.css', 'css/quantum-glass.css'].map(f => `<link rel="stylesheet" href="file://${www}/${f}">`).join('')}</head>
<body style="margin:0;background:#080b15"><div id="app"><div id="content" style="height:100dvh;overflow:auto;padding:0 12px"><div style="height:60px"></div>
<label class="search"><input type="search" aria-label="Rechercher un plan" placeholder="Rechercher un plan…"></label>
<nav class="plv"><div class="plv-row"><div class="plv-sel"><button class="plv-cur" aria-expanded="false" style="--fc:${lv[3][1]}"><i class="plv-ic">${ic}</i><span><b>R+1</b><small>2 plans</small></span>${al(5)}<u class="plv-chev">${ic}</u></button><button class="plv-act plv-more" aria-label="Options du niveau">${ic}</button><button class="plv-act plv-add" aria-label="Nouveau niveau">${ic}</button></div>
<button class="plv-fold" aria-expanded="true"><u>${ic}</u></button></div>
<div class="plv-menu" hidden>${lv.map(([n, c, k, a]) => `<button class="plv-mi${n === 'R+1' ? ' on' : ''}" style="--fc:${c}"><i class="plv-ic">${ic}</i><span><b>${n}</b><small>${k} plan${k > 1 ? 's' : ''}</small></span>${al(a)}</button>`).join('')}</div>
<div class="plv-cat"><details class="lot-tacc"><summary class="lot-tbox"><span>STR · Structure / béton armé</span><small>1</small></summary><div class="lot-pick">liste</div></details></div></nav>
<div id="folders"><div class="card fcard lvl-only open"><div class="folder-head">bandeau</div><div class="fbody"><div class="plan-grid fw"><div class="ptile">P1</div></div></div></div></div><div style="height:1800px"></div></div></div>
<script>
const cur = document.querySelector('.plv-cur'), menu = document.querySelector('.plv-menu');
const tacc = document.querySelector('.lot-tacc');
cur.onclick = () => { if (menu.hidden) tacc.open = false; menu.hidden = !menu.hidden; cur.setAttribute('aria-expanded', String(!menu.hidden)); };
tacc.addEventListener('toggle', () => { if (tacc.open) { menu.hidden = true; cur.setAttribute('aria-expanded', 'false'); } });
document.querySelector('.plv-fold').onclick = () => { document.getElementById('folders').classList.toggle('plv-folded'); };
</script></body></html>`);
    await p.goto('file://' + html);
    const m = await p.evaluate(() => { const bar = document.querySelector('.plv'), c = document.querySelector('.plv-cur'), t = document.querySelector('.plv-cat .lot-tbox'), cr = c.getBoundingClientRect(), tr = t.getBoundingClientRect();
      const fullTxt = e => e.scrollWidth <= e.clientWidth + 1 && getComputedStyle(e).textOverflow !== 'ellipsis';
      return { sticky: getComputedStyle(bar).position, h: cr.height, side: tr.left >= cr.right - 1, below: tr.top >= cr.bottom - 1, full: fullTxt(document.querySelector('.plv-cur b')) && fullTxt(document.querySelector('.plv-cat .lot-tbox > span')) && tr.width >= cr.width, actions: !!document.querySelector('.plv-more') && !!document.querySelector('.plv-add'), head: getComputedStyle(document.querySelector('.fcard .folder-head')).display, page: document.documentElement.scrollWidth <= document.documentElement.clientWidth, row: document.querySelector('.plv-row').scrollWidth <= document.querySelector('.plv-row').clientWidth + 1 }; });
    check(m.sticky === 'sticky' && m.h >= 40 && !m.side && m.below, `${name} Plans : bouton niveau (${Math.round(m.h)} px) puis « Types » en pleine largeur dessous, barre sticky`);
    check(m.full && m.actions, `${name} Plans : textes Niveau / Types complets (non tronqués) et boutons ⋯ + niveau présents`);
    check(m.head === 'none' && m.page && m.row, `${name} Plans : bandeau de dossier masqué, aucun débordement`);
    const searchPalette = await p.evaluate(() => {
      function searchColors() {
        const search = document.querySelector('.search');
        const input = search.querySelector('input');
        return [getComputedStyle(search).backgroundColor, getComputedStyle(input).color, getComputedStyle(input, '::placeholder').color];
      }
      const ocean = searchColors();
      document.documentElement.classList.add('th-net');
      const ice = searchColors();
      document.documentElement.classList.remove('th-net');
      return { ocean, ice };
    });
    const luminance = color => rgb(color).reduce((sum, channel, i) => {
      const value = channel / 255;
      return sum + [.2126, .7152, .0722][i] * (value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    }, 0);
    const readable = ([background, ...texts]) => texts.every(color => {
      const values = [luminance(background), luminance(color)];
      return (Math.max(...values) + .05) / (Math.min(...values) + .05) >= 4.5;
    });
    check(searchPalette.ocean[0] === 'rgb(26, 29, 34)'   /* 1.0.398 : palette graphite (bleu retiré, exigence du propriétaire) */ && searchPalette.ice[0] === 'rgb(245, 250, 255)' &&
      readable(searchPalette.ocean) && readable(searchPalette.ice),
    `${name} Plans : contraste du champ de recherche ≥ 4,5:1 dans les palettes océan et claire (${JSON.stringify(searchPalette)})`);
    await p.locator('.plv-cur').click();
    const v = await p.evaluate(() => { const it = [...document.querySelectorAll('.plv-mi')].map(i => i.getBoundingClientRect()), mn = document.querySelector('.plv-menu').getBoundingClientRect();
      return { n: it.length, vertical: it.every((r, k) => k === 0 || r.top > it[k - 1].top + 20), inView: mn.left >= 0 && mn.right <= innerWidth, colors: new Set([...document.querySelectorAll('.plv-mi .plv-ic')].map(i => getComputedStyle(i).color)).size, icBg: getComputedStyle(document.querySelector('.plv-mi .plv-ic')).backgroundImage.includes('gradient'), alerts: document.querySelectorAll('.plv-mi .plv-al').length, redAlert: !!document.querySelector('.plv-mi .plv-al.red') }; });
    const acc = await p.evaluate(() => { const mn = document.querySelector('.plv-menu'), ct = document.querySelector('.plv-cat').getBoundingClientRect(); return { pos: getComputedStyle(mn).position, pushes: ct.top >= mn.getBoundingClientRect().bottom - 1 }; });
    check(acc.pos === 'static' && acc.pushes, `${name} Plans : le menu Niveau pousse le contenu (pas de superposition)`);
    await p.locator('.plv-cat .lot-tbox').click(); await p.waitForTimeout(150);
    check(await p.locator('.plv-menu').isHidden() && await p.evaluate(() => document.querySelector('.lot-tacc').open), `${name} Plans : ouvrir « Types » referme « Niveau » (accordéon)`);
    await p.locator('.plv-cur').click();
    check(await p.evaluate(() => !document.querySelector('.lot-tacc').open) && await p.locator('.plv-menu').isVisible(), `${name} Plans : ouvrir « Niveau » referme « Types » (accordéon)`);
    check(v.n === 9 && v.vertical && v.inView, `${name} Plans : menu vertical des 9 niveaux, dans l'écran`);
    check(v.colors >= 1 && v.icBg, `${name} Plans : icônes de niveau colorées (${v.colors} teintes) en verre (dégradé)`);
    check(v.alerts === 2 && v.redAlert, `${name} Plans : icône d'alerte par niveau concerné (${v.alerts}), rouge quand urgent`);
    await p.screenshot({ path: path.join(out, `${name}-plans-niveaux.png`), clip: { x: 0, y: 0, width: w, height: 560 } });
    await p.locator('.plv-cur').click();
    await p.locator('.plv-fold').click();
    check(await p.locator('#folders').isHidden() && await p.locator('.plv-cat .lot-tbox').isVisible(), `${name} Plans : replier le niveau masque ses plans, la catégorie reste accessible`);
    await p.locator('.plv-fold').click();
    check(await p.locator('#folders').isVisible(), `${name} Plans : déplier le niveau`);
    await p.evaluate(() => { document.getElementById('content').scrollTop = 400; });
    const top = await p.evaluate(() => Math.round(document.querySelector('.plv').getBoundingClientRect().top));
    check(top <= 1, `${name} Plans : la barre reste fixée en haut au défilement (top ${top})`);
    await context.close();
  }
}

// ---------- 4e. Page d'un service dans l'app (barre fixe + cadre) : pas de débordement horizontal, rangée unique, dock sous la barre ----------
{
  const ic = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="4" width="16" height="16" rx="3"/></svg>';
  const tool = (k, l) => `<button class="st-tool" data-tool="${k}" style="--c:#4ade80"><i class="st-ico">${ic}</i><span>${l}</span></button>`;
  const tiles = ['Plans', 'Suivi technique', 'Maquette 3D', 'Modèles 3D', 'Avancement', 'Planning', 'Bibliothèque', 'Photos en masse', 'Autre'].map((l, k) => `<button class="st-qa-b" data-a="q${k}" style="--c:${['#6366f1', '#e11d48', '#2563eb', '#16a34a', '#6366f1', '#16a34a', '#16a34a', '#f59e0b', '#0ea5e9'][k]}"><i>${ic}</i><span>${l}</span></button>`).join('');
  for (const [name, w, h] of [['mobile-360', 360, 780], ['mobile-412', 412, 892], ['tablette-820', 820, 1180], ['mobile-court-390', 390, 600]]) {
    const context = await browser.newContext(ctxOptions(w, h));
    const p = await context.newPage();
    const errors3 = []; p.on('pageerror', e => errors3.push(String(e)));
    const html = path.join(out, `harnais-page-service-${name}.html`);
    fs.writeFileSync(html, `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${['styles.css', 'css/quality360.css', 'css/quality360-integration.css', 'css/premium-glass.css', 'css/quality-project.css', 'css/quantum-glass.css', 'css/service-dock.css'].map(f => `<link rel="stylesheet" href="file://${www}/${f}">`).join('')}</head>
<body style="margin:0"><div id="app" class="q-premium-shell q-service-brand"><div class="topbar dark"><div class="tb-title"><b class="q-brand-title">SITE<em>TEAM</em></b><div class="tb-crumb">Sgtm › Grande stade Casablanca › Service Qualité</div></div><div id="tbActions"></div></div>
<div class="content" id="content"><div class="st-ptools-p" id="panel"><div class="st-hd"><b>Projet</b></div><div class="st-qa qa-m" style="--n:9">${tiles}</div><p class="st-thint2">Appui long sur la barre</p>
<div class="pt-bar"><button class="pt-sq" data-x="data">🔔 <b>7</b></button></div>
<section class="st-service-focus" data-service-focus="qual" id="wrap"><details class="st-tcat st-svc-node st-sub qv-service" data-sg="qual" open style="--c:#38d8d3"><summary class="st-tcat-h"><span class="st-node-icon">I</span><span class="st-node-copy"><b>Service Qualité</b><small>3 volets accessibles</small></span></summary>
<div class="st-volets"><div class="st-tree-connector"></div>
<details class="st-qs" data-qs="a" open><summary><i class="st-qs-ic">${ic}</i><span><b>Administratif</b></span></summary><div class="st-tgrid">${tool('r', 'RFI')}${tool('v', 'Visas')}</div></details>
<details class="st-qs" data-qs="t" open><summary><i class="st-qs-ic">${ic}</i><span><b>Terrain</b></span></summary><div class="st-tgrid">${tool('b', 'Béton')}${tool('c', 'Calculs')}</div></details>
<button class="st-qs-set" data-a="qsset">⚙️ Répartition</button></div></details></section></div></div></div>
<script src="file://${www}/js/ui.js"></script><script src="file://${www}/js/quantum-nav.js"></script><script src="file://${www}/js/service-dock.js"></script></body></html>`);
    await p.goto('file://' + html);
    await p.waitForFunction(() => typeof ServiceHub !== 'undefined' && typeof icon !== 'undefined');
    await p.evaluate(() => {
      ServiceHub.mount(document.getElementById('wrap'), document.querySelector('.st-svc-node'), icon);
      const hh = document.createElement('div'); document.getElementById('panel').prepend(hh);
      CompactGlassServiceDock.mount(hh, { items: [['qual', 'Service Qualité'], ['travaux', 'Service Travaux'], ['hse', 'Service HSE']].map(([key, label]) => ({ id: 'i' + key, key, label, available: true })), active: 'iqual', onSelect() {}, onInactive() {} });
      CompactGlassServiceDock.adopt();
    });
    await p.waitForTimeout(500);
    const m = await p.evaluate(() => { const c = document.getElementById('content'), de = document.documentElement, qg = document.querySelector('.qg'), head = qg.querySelector('.qg-stage > .qg-navrow'),
        parts = ['.qg-add', '.qg-bell'].map(sel => head.querySelector(sel)).filter(Boolean), r = parts.map(e => e.getBoundingClientRect()),
        nav = ['.qg-home', '.qg-find-toggle', '.qg-back', '.qg-fwd'].map(sel => qg.querySelector('.qg-stage > .qg-navrow ' + sel)).filter(Boolean), nr = nav.map(e => e.getBoundingClientRect());
      return { sw: Math.max(de.scrollWidth - de.clientWidth, c.scrollWidth - c.clientWidth), parts: parts.length, navParts: nav.length, navRow: nr.every(b => Math.abs(b.top + b.height / 2 - (nr[0].top + nr[0].height / 2)) < 8) && nr.every(b => b.left >= 0 && b.right <= innerWidth), single: (() => { const r = ['.qg-add', '.qg-home', '.qg-find-toggle', '.qg-bell', '.qg-back', '.qg-fwd'].map(x => qg.querySelector('.qg-stage > .qg-navrow ' + x)).filter(Boolean).map(e => e.getBoundingClientRect()); return r.length === 6 && r.every(b => Math.abs(b.top + b.height / 2 - (r[0].top + r[0].height / 2)) < 8 && b.left >= 0 && b.right <= innerWidth); })() && !qg.querySelector('.qg-views'), navInStage: !!qg.querySelector('.qg-stage > .qg-navrow') && !qg.querySelector('.qg-head .qg-home'), oneRow: r.every(b => Math.abs(b.top + b.height / 2 - (r[0].top + r[0].height / 2)) < 8), inFrame: r.every(b => b.left >= 0 && b.right <= innerWidth), small: r.every(b => b.height <= 48), sticky: getComputedStyle(document.querySelector('.st-qa')).position, dockZ: parseInt(getComputedStyle(document.querySelector('.sgd')).zIndex, 10) || 0, barZ: parseInt(getComputedStyle(document.querySelector('.st-qa')).zIndex, 10) || 0, fitV: c.scrollHeight - c.clientHeight, tile: document.querySelector('.st-qa-b').getBoundingClientRect().width }; });
    check(m.sw <= 0, `${name} page service : aucun défilement horizontal de la page (${m.sw}px)`);
    check(m.parts === 2 && m.oneRow && m.inFrame && m.small, `${name} page service : + et 🔔 dans la rangée unique du cadre (${m.parts} éléments)`);
    check(m.navParts === 4 && m.navRow && m.navInStage && m.single, `${name} page service : + · accueil · recherche · 🔔 · retour · avant sur UNE seule rangée dans le cadre (${m.navParts} + 2 éléments), graphique sans sélecteur d'affichage`);
    check(m.sticky === 'sticky' && (w >= 700 ? m.tile >= 100 : m.tile <= 62), `${name} page service : accès rapide fixe (tuile ${Math.round(m.tile)} px)`);
    if (h >= 840) check(m.fitV <= 8, `${name} page service : tout tient à l'écran sans défilement vertical (${m.fitV}px de trop)`);
    else {
      await p.evaluate(() => { document.getElementById('content').scrollTop = 120; });
      const topEl = await p.evaluate(() => { const bar = document.querySelector('.st-qa').getBoundingClientRect(), e = document.elementFromPoint(bar.left + bar.width / 2 + 20, bar.top + bar.height / 2); return !!e && !!e.closest('.st-qa'); });
      check(topEl, `${name} page service : au défilement, la barre fixe reste au-dessus du cadre et du dock`);
    }
    await p.screenshot({ path: path.join(out, `${name}-page-service.png`) });
    check(errors3.length === 0, `${name} page service : aucune erreur JavaScript${errors3.length ? ' : ' + errors3[0] : ''}`);
    await context.close();
  }
}

// ---------- 5. Vidéo de recette du mouvement ----------
{
  const videos = path.join(out, 'video');
  const context = await browser.newContext({ ...ctxOptions(390, 800, { deviceScaleFactor: 1 }), recordVideo: { dir: videos, size: { width: 390, height: 800 } } });
  const p = await open(context, FULL, 'video');
  await p.waitForTimeout(2500);
  await p.locator('.qg-node[data-n="more"]').click(); await p.waitForTimeout(800);
  await p.locator('.qg-back').click(); await p.waitForTimeout(500);
  await setView(p, 'list'); await p.waitForTimeout(600);
  await setTheme(p, 'Matrix'); await p.waitForTimeout(600);
  await setView(p, 'radial'); await p.waitForTimeout(2500);
  await context.close();
}
await browser.close();

check(errors.length === 0, 'aucune erreur JavaScript pendant les parcours' + (errors.length ? ' : ' + errors.slice(0, 3).join(' | ') : ''));
const report = notes.join('\n') + '\n' + (failures.length ? `VISUAL CONTRACT FAIL — ${failures.length} écart(s)\n` : 'VISUAL CONTRACT OK — conformité mesurée\n');
fs.writeFileSync(path.join(out, 'visual-contract.txt'), report);
console.log(report);
process.exit(failures.length ? 1 : 0);
