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
const setView = (p, key) => p.locator(`.qg-seg button[data-view="${key}"]`).click();
const setTheme = (p, key) => p.locator('.qg-theme').selectOption(key);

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
        home: !!q('.qg-home'), backDisabled: q('.qg-back').disabled, themeText: q('.qg-theme').selectedOptions[0].textContent, options: [...q('.qg-theme').options].map(o => o.textContent),
        tabs: [...document.querySelectorAll('.qg-views button')].map(b => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')),
        hud: document.querySelector('.qg-hud-row, .qg-explorer') ? 'present' : 'absent', viewsInStage: !!q('.qg-stage > .qg-views'), count: q('.qg-count').textContent, status: q('.qg-status').innerText.replace(/\s+/g, ' '), accent,
        tileImage: cs.backgroundImage, tileDistinct: new Set([...document.querySelectorAll('.st-qa-b')].map(b => getComputedStyle(b).backgroundImage)).size === document.querySelectorAll('.st-qa-b').length, tileHeight: tile.getBoundingClientRect().height, tileLabel: getComputedStyle(tile.querySelector('span')).color,
      };
    });
    check(protocol.title === 'Service Qualité' && protocol.crumb === 'SiteTeam / Service Qualité', `${name} : en-tête « ${protocol.title} » et fil « ${protocol.crumb} »`);
    check(protocol.home && protocol.backDisabled, `${name} : bouton accueil et retour (inactif à la racine)`);
    check(near(rgb(protocol.titleColor), [189, 140, 255], 2), `${name} : titre coloré par le thème Quantum (${protocol.titleColor})`);
    check(protocol.themeText === 'Quantum // Design Protocol' && JSON.stringify(protocol.options) === JSON.stringify(['Quantum // Design Protocol', 'Amethyst // Design Protocol', 'Sapphire // Design Protocol', 'Matrix // Design Protocol']), `${name} : thèmes en liste déroulante « X // Design Protocol »`);
    check(JSON.stringify(protocol.tabs) === JSON.stringify(['Liste', 'Icônes 3D', 'Radial*']), `${name} : onglets Liste · Icônes 3D · Radial (${protocol.tabs})`);
    check(protocol.hud === 'absent' && protocol.viewsInStage && protocol.count === '8 catégories' && /QUANTUM_ENGINE \/ READY/.test(protocol.status), `${name} : textes HUD de la maquette (${protocol.hud} | ${protocol.count})`);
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
    check(motion.sweep === 0 && motion.ring === '22s' && motion.name === 'qg-spin', `${name} : aucun balayage radar rotatif, anneau 22 s (${motion.ring})`);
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
    const saved = await p.evaluate(() => localStorage.getItem('st.qg.theme'));
    check(saved === 'Matrix', 'le thème choisi est mémorisé');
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
  // Icônes 3D
  await setView(p, 'grid');
  const tiles = await p.locator('.qg-tile').count();
  check(tiles === 8, `${name} grille 3D : 8 tuiles`);
  const crystal = await p.locator('.qg-tile').first().evaluate(t => ({ gradients: t.querySelectorAll('linearGradient').length, paths: t.querySelectorAll('path').length, shadow: getComputedStyle(t.querySelector('.qg-folder')).filter, size: t.getBoundingClientRect().height }));
  check(crystal.gradients === 2 && crystal.paths >= 5 && crystal.shadow !== 'none', `${name} grille 3D : dossier en relief (dégradés, reflet, ombre)`);
  await p.screenshot({ path: path.join(out, `${name}-icones3d-quantum.png`) });
  if (name === 'mobile-360') { await setTheme(p, 'Matrix'); await p.screenshot({ path: path.join(out, `${name}-icones3d-matrix.png`) }); await setTheme(p, 'Quantum'); }
  await context.close();
}

// ---------- 2b. Police de repli large : aucun débordement ni chevauchement ----------
for (const [name, [w, h]] of Object.entries(viewports)) {
  const context = await browser.newContext(ctxOptions(w, h));
  const p = await open(context, FULL, 'police-large-' + name);
  await p.addStyleTag({ content: WIDE }); await p.waitForTimeout(300);
  for (const view of ['radial', 'list', 'grid']) {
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
      const b = document.querySelector('.sgd-b'), r = b.getBoundingClientRect(), ic = b.querySelector('i svg').getBoundingClientRect(), t = parseFloat(getComputedStyle(b.querySelector('span')).fontSize);
      const track = document.querySelector('.sgd-track'), act = document.querySelector('.sgd-b.on');
      return { w: r.width, h: r.height, icon: ic.width, text: t, gap: parseFloat(getComputedStyle(track).columnGap), scroll: track.scrollWidth > track.clientWidth, active: act && act.dataset.svc, ind: act && act.querySelector('.sgd-ind').getBoundingClientRect().width,
        colors: [...document.querySelectorAll('.sgd-b i')].map(i => getComputedStyle(i).color), more: document.querySelector('.sgd-more').getBoundingClientRect().height,
        page: document.documentElement.scrollWidth <= document.documentElement.clientWidth, count: document.querySelectorAll('.sgd-b').length };
    });
    check(m.w >= 55 && m.w <= 80 && m.h >= 54 && m.h <= 64 && m.icon >= 20 && m.icon <= 24 && m.text >= 10 && m.text <= 12 && m.gap >= 4 && m.gap <= 6, `${name} dock : boutons ${Math.round(m.w)}×${Math.round(m.h)} px, icône ${Math.round(m.icon)} px, texte ${m.text} px, espacement ${m.gap} px`);
    check(m.h >= 44 && m.more >= 44 && new Set(m.colors).size === m.count, `${name} dock : zones tactiles ≥ 44 px, une couleur d'icône par service`);
    check(m.active === 'hse' && m.ind > 10, `${name} dock : indicateur lumineux sous le service actif`);
    check(m.page && (w >= 1000 || m.scroll), `${name} dock : défilement horizontal interne, aucun débordement de page`);
    await p.locator('.sgd-more').click();
    check(await p.locator('.sgd-mi').count() === ids.length && await p.locator('.sgd-menu').isVisible(), `${name} dock : menu déroulant avec les ${ids.length} services`);
    await p.locator('.sgd-mi', { hasText: 'Service Finance' }).click();
    check(JSON.stringify(await p.evaluate(() => window.__sel)) === '["fin"]' && await p.locator('.sgd-menu').isHidden(), `${name} dock : sélection depuis le menu, menu refermé`);
    await p.locator('.sgd-b[data-svc="topo"]').click();
    check(JSON.stringify(await p.evaluate(() => window.__sel)) === '["fin","topo"]', `${name} dock : sélection d'un service dans la barre`);
    await p.locator('.sgd-more').click(); await p.locator('.sgd-mi', { hasText: 'Méthodes' }).click();
    const labelOk = await p.evaluate(() => [...document.querySelectorAll('.sgd-b:not(.on) span')].every(sp => { const b = sp.closest('.sgd-b'); return getComputedStyle(sp).color === getComputedStyle(b.querySelector('i')).color; }));
    check(JSON.stringify(await p.evaluate(() => [window.__sel, window.__off])) === '[["fin","topo"],["methodes"]]' && labelOk, `${name} dock : libellés dans la couleur du service ; service à activer → onInactive, jamais onSelect`);
    await p.screenshot({ path: path.join(out, `${name}-service-dock.png`), clip: { x: 0, y: 0, width: w, height: 190 } });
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
    await p.evaluate(() => { window.__tools = []; document.querySelectorAll('.st-tool').forEach(b => b.onclick = () => window.__tools.push(b.dataset.tool)); });
    const mounted = await p.evaluate(() => ServiceHub.mount(document.getElementById('wrap'), document.querySelector('.st-svc-node'), icon));
    await p.waitForTimeout(400);
    const st = await p.evaluate(() => {
      const vis = sel => { const e = document.querySelector(sel); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0; };
      return { hub: !!document.querySelector('.st-qg-hub .qg'), title: document.querySelector('.qg-title strong').textContent, color: getComputedStyle(document.querySelector('.qg-title strong')).color,
        originals: document.querySelectorAll('.st-tool').length, originalsVisible: vis('.st-tool') || vis('details.st-qs'), card: vis('.st-svc-node > summary'), back: vis('.st-focus-back'), ctx: vis('.st-focus-context'), set: vis('.st-qs-set'),
        overflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth };
    });
    check(mounted && st.hub && st.title === 'Service Travaux' && near(rgb(st.color), [255, 180, 94], 3), `${name} hub service : Quantum monté sur les volets réels, titre aux couleurs du service (${st.color})`);
    check(st.originals === 7 && !st.originalsVisible && !st.card && !st.back && !st.ctx && st.set, `${name} hub service : 7 outils d'origine conservés (masqués), carte du service / retour / contexte retirés, répartition accessible`);
    check(st.overflow, `${name} hub service : aucun débordement horizontal`);
    await p.locator('.qg-views button[data-view="list"]').click();
    await p.locator('.qg-card', { hasText: 'Terrain' }).click();
    await p.locator('.qg-card', { hasText: 'Béton' }).click();
    check(JSON.stringify(await p.evaluate(() => window.__tools)) === '["beton"]', `${name} hub service : un clic sur « Béton » déclenche le vrai bouton d'origine`);
    await p.screenshot({ path: path.join(out, `${name}-hub-service-travaux.png`) });
    check(errors2.length === 0, `${name} hub service : aucune erreur JavaScript${errors2.length ? ' : ' + errors2[0] : ''}`);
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
  await setView(p, 'grid'); await p.waitForTimeout(600);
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
