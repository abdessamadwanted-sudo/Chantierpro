// 1.0.395 — Service Qualité « Perle » (DESIGN.md / DESIGN.png) : rendu réel (CSS de l'application dans l'ordre de index.html,
// quantum-nav.js + qespaces.js) sur téléphone étroit, téléphone, tablette et PC. Vérifie : aucun texte technique au centre,
// couleurs des catégories, animation conservée (anneau + points mobiles), Espaces → groupes → personnes issues de l'organigramme,
// cloche dans le cadre avec compteur réel, Plans · Éco · micro en bas DANS le cadre, cibles ≥ 44 px, aucun chevauchement.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), www = path.resolve(here, '../www');
const out = path.resolve(process.argv[2] || 'ci-out/pearl'); fs.mkdirSync(out, { recursive: true });
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright')); }
const fails = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails.push(m); };
const index = fs.readFileSync(path.join(www, 'index.html'), 'utf8');
const css = [...index.matchAll(/href="((?:css\/)?[\w.-]+\.css)"/g)].map(m => m[1]).filter(f => fs.existsSync(path.join(www, f)));
ok(css.includes('css/pearl-quality.css'), 'pearl-quality.css chargé par index.html');
const team = [
  { id: 'n1', name: 'Directeur Q', poste: 'dirq', service: 'qual', branche: '' },
  { id: 'n2', name: 'Lina', poste: 'tsq', service: 'qual', branche: 'chantier', zones: ['Est'], niveaux: ['R+1'] },
  { id: 'n3', name: 'Zineb', poste: 'respq', service: 'qual', branche: 'admin' },   // responsable ET administrative : deux vues, une identité
  { id: 'n4', name: 'Poste vacant', poste: 'tsq', service: 'qual', branche: 'chantier', vacant: true },
  { id: 'x1', name: 'Hors qualité', poste: 'chef', service: 'trav', branche: '' },
];
const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="file://${www}/">
${css.map(f => `<link rel="stylesheet" href="file://${www}/${f}">`).join('\n')}</head><body style="margin:0">
<div id="app" class="q-premium-shell q-service-brand q-pearl"><div class="topbar"><div class="tb-title"><b class="q-brand-title">SITE<em>TEAM</em><span class="q-service-mark" id="mark"></span></b><div class="tb-crumb">Organisation › Projet de recette › Service Qualité</div></div><div id="tbActions"><button class="iconbtn q-alerts">!<b>3</b></button></div></div>
<nav class="q-premium-shell q-crystal-fixed-tools"><div class="st-qa qa-m">${['Plans', 'Suivi technique', 'Maquette 3D', 'Modèles 3D', 'Avancement', 'Planning'].map((l, i) => `<button class="st-qa-b" style="--c:#2563eb"><i>${i}</i><span>${l}</span></button>`).join('')}</div></nav>
<div class="content" id="content"><div class="q360"><div class="q-project-layout"><main class="q-project-content"><div class="q-home-cats" id="h"></div></main></div></div></div></div>
<button id="plansFab">P</button><button id="st-ai-fab" class="ai-fab">M</button>
<script>/*RICHE*/localStorage.setItem('st.design', 'riche');</script><script src="file://${www}/js/dock-icons3d.js"></script><script src="file://${www}/js/quantum-nav.js"></script><script src="file://${www}/js/qespaces.js"></script>
<script>
window.__opened = []; window.__team = ${JSON.stringify(team)};
const icon = n => '<svg class="i" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/></svg>';
document.getElementById('mark').innerHTML = DockIcons3D.badge('quality', '', 'q-pearl-mark');
const entries = [['home','Accueil','home'],['team','Espaces professionnels','team'],['admin','Espaces administratifs','folder'],['spatial','Périmètres terrain','layers'],['direction','Organigramme','team'],['technical','Suivi technique','layers'],['administrative','Suivi administratif','table'],['laboratory','Laboratoire','form'],['library','Bibliothèque générale','folder'],['recolement','Récolement','folder'],['planning','Planning','calendar'],['tasks','Mes tâches','tasks']];
const espaces = QEspaces.radialNode({ team: window.__team });
const nodes = QuantumNav.qualityRegistry(entries, { order: ['technical','library','recolement','direction','espaces','spatial','planning'], extra: [espaces], nest: { espaces: ['admin','team'] }, decorate: QEspaces.decorate });
window.__nodes = nodes;
window.__plans = 0; window.__mic = 0; window.__bell = 0;
document.getElementById('plansFab').onclick = () => window.__plans++; document.getElementById('st-ai-fab').onclick = () => window.__mic++;
QuantumNav.mount(document.getElementById('h'), { title: 'Service Qualité', nodes, icon, pearl: true, open: id => window.__opened.push(id),
  footActions: [{ place: 'left', cls: 'qg-fplans', label: 'Plans', html: DockIcons3D.badge('dashboard'), onClick: () => document.getElementById('plansFab').click() },
    { place: 'right', cls: 'qg-fmic', label: 'Assistant vocal', html: DockIcons3D.badge('voice'), onClick: () => document.getElementById('st-ai-fab').click(), visible: () => true }] });
QEspaces.bell(document.getElementById('content'), 10, () => window.__bell++);
</script></body></html>`;
const file = path.join(out, 'harnais-perle.html'); fs.writeFileSync(file, html);
const b = await chromium.launch();
const VIEWS = [['etroit-320', 320, 640], ['mobile-412', 412, 915], ['tablette-820', 820, 1180], ['pc-1440', 1440, 900]];
for (const [name, w, h] of VIEWS) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('file://' + file); await p.waitForTimeout(400);
  const m = await p.evaluate(() => {
    const st = document.querySelector('.qg-stage'), r = st.getBoundingClientRect(), cs = getComputedStyle(st), app = getComputedStyle(document.getElementById('app'));
    const nodes = [...document.querySelectorAll('.qg-radial .qg-node')], discs = nodes.map(n => n.querySelector('.qg-disc').getBoundingClientRect());
    let overlap = 0; for (let i = 0; i < discs.length; i++) for (let j = i + 1; j < discs.length; j++) { const a = discs[i], c = discs[j]; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) overlap++; }
    const fills = Object.fromEntries(nodes.map(n => [n.dataset.n, getComputedStyle(n.querySelector('.qg-disc')).fill]));   // 1.0.400 : verre pastel — la teinte de la catégorie porte le contour
    const glassOk = nodes.every(n => { const d = getComputedStyle(n.querySelector('.qg-disc')), sh = n.querySelector('.qg-shine'); return d.fill !== app.backgroundColor && d.fill !== cs.backgroundColor && !/255, 255, 255/.test(d.fill) && (!sh || getComputedStyle(sh).display === 'none'); });   // 1.0.402 : disque plein, jamais la couleur du fond
    const text = document.querySelector('.qg-radial').textContent;
    const foot = document.querySelector('.qg-footbar'), inside = el => { const q = el.getBoundingClientRect(); return q.left >= r.left && q.right <= r.right && q.top >= r.top && q.bottom <= r.bottom; };
    const plans = document.querySelector('.qg-fplans'), eco = document.querySelector('.qg-eco'), mic = document.querySelector('.qg-fmic'), bell = document.querySelector('.qg-alert-bell');
    const pr = plans.getBoundingClientRect(), er = eco.getBoundingClientRect(), mr = mic.getBoundingClientRect(), br = bell.getBoundingClientRect(), nav = document.querySelector('.qg-navrow').getBoundingClientRect();
    const ring = document.querySelector('.qg-seg-ring');
    return { stageImg: cs.backgroundImage, border: cs.borderTopColor, radius: cs.borderTopLeftRadius, appBg: app.backgroundColor, overflowX: document.documentElement.scrollWidth - innerWidth,
      n: nodes.length, overlap, fills, glassOk, hasTech: /ACTIVE_MODULE|NODES|SELECT CATEGORY/.test(text), core: [...document.querySelectorAll('.qg-core-t')].map(t => t.textContent).join(' '),
      motion: document.querySelectorAll('.qg-radial animateMotion').length, particles: document.querySelectorAll('.qg-particle').length, ringGone: !ring, t3d: document.querySelectorAll('.qg-radial .qg-t3d').length, floatAnim: (document.querySelector('.qg-radial .qg-t3d') ? getComputedStyle(document.querySelector('.qg-radial .qg-t3d')).animationName : 'none'),
      footIn: !!foot && inside(foot), order: pr.right <= er.left && er.right <= mr.left, mid: Math.abs((er.left + er.right) / 2 - (r.left + r.right) / 2) < 30,
      t44: [pr, er, mr, br].every(x => x.height >= 44 && x.width >= 44), bellRight: br.right > nav.right - 80 && br.top < r.top + 90, bellBadge: bell.querySelector('b').textContent,
      bellBg: getComputedStyle(bell).backgroundColor, bellIn: inside(bell), stageW: r.width, shine: document.querySelectorAll('.qg-radial .qg-shine').length, dots: document.querySelectorAll('.qg-radial .qg-dot').length,
      out: [...st.querySelectorAll('button, button > b, button > svg, .qg-node .qg-disc, .qg-node text, .qg-core-a, .qg-foot')].filter(e => e.getClientRects().length && !inside(e)).map(e => e.className.baseVal || e.className || e.textContent), fabsHidden: getComputedStyle(document.getElementById('plansFab')).display === 'none' && getComputedStyle(document.getElementById('st-ai-fab')).display === 'none',
      glass: [getComputedStyle(st).backdropFilter || getComputedStyle(st).webkitBackdropFilter, getComputedStyle(document.querySelector('.topbar')).backdropFilter || '', getComputedStyle(document.querySelector('.st-qa')).backdropFilter || ''],
      headerHidden: getComputedStyle(document.querySelector('#tbActions .q-alerts')).display === 'none', mark: !!document.querySelector('#mark svg.q-pearl-mark'), stageBottom: r.bottom, vh: innerHeight };
  });
  ok(m.overflowX <= 0, `${name} : aucun défilement horizontal (${m.overflowX}px)`);
  ok(m.border === 'rgb(24, 166, 188)' && parseFloat(m.radius) >= 22, `${name} : cadre perle à filet turquoise #18A6BC, rayon ${m.radius}`);   // 1.0.399 Perle brillant
  // 1.0.402 (exigence du propriétaire) : fond uni, ni dégradé de couleurs ni blanc, pour que les catégories ressortent
  ok(m.appBg === 'rgb(238, 241, 245)' && m.stageImg === 'none', `${name} : fond clair uni #EEF1F5, cadre sans dégradé de couleurs (${m.appBg}, ${m.stageImg})`);
  ok(m.n === 8 && m.overlap === 0, `${name} : 8 catégories sans chevauchement (${m.n}, ${m.overlap})`);
  // 1.0.399 (exigence du propriétaire, maquette Perle brillant) : // ACTIVE_MODULE, 8 NODES et [ SELECT CATEGORY ] reviennent
  // 1.0.402 (exigence du propriétaire) : plus de // ACTIVE_MODULE, NODES, [ SELECT CATEGORY ] ni d'anneau pointillé ; icônes 3D vectorielles
  ok(!m.hasTech && /Service Qualité/.test(m.core) && m.ringGone, `${name} : centre « Service Qualité » seul, sans textes techniques ni anneau pointillé (${m.core})`);
  ok(m.motion === 8 && m.particles === 8 && m.t3d === 8 && m.floatAnim !== 'none', `${name} : animation conservée (${m.particles} points mobiles) + 8 tuiles 3D flottantes (${m.floatAnim})`);
  ok(m.footIn && m.order && m.mid, `${name} : Plans · Éco · micro en bas, DANS le cadre, Éco centré`);
  // pc-1440 : le harnais place le cadre dans la colonne latérale (215 px) faute de barre latérale — contrôles de taille limités aux cadres ≥ 300 px
  if (m.stageW >= 300) ok(m.t44, `${name} : cibles Plans / Éco / micro / cloche ≥ 44 px`);
  if (m.stageW >= 300) ok(m.bellRight && m.bellBadge === '10' && m.bellIn, `${name} : cloche rouge en haut à droite, dans le cadre, compteur réel (${m.bellBadge})`);
  ok(m.fabsHidden && m.headerHidden, `${name} : boutons flottants et indicateur d'en-tête non doublonnés`);
  ok(m.glass.every(v => !/blur\(/.test(v)), `${name} : Perle brillant — cadre, en-tête et raccourcis nets, sans flou (${m.glass.join(' | ')})`);
  if (m.stageW >= 300) ok(!m.out.length, `${name} : aucun bouton ni pictogramme hors du cadre ${m.out.join(',')}`);
  ok(m.shine === 0 && m.dots === 16, `${name} : aucun reflet blanc sur les catégories (1.0.400–402), points d'attache (${m.shine} reflets, ${m.dots} points)`);
  ok(m.mark, `${name} : pictogramme Qualité (fiche cochée + casque) dans l'en-tête`);
  if (name === 'mobile-412') {
    const artwork = await p.evaluate(async () => {
      const icons = [...document.querySelectorAll('.qg-node svg.crystal-radial .crystal-face')];
      const frames = new Set(icons.map(face => face.style.backgroundPosition));
      const planche = new Image();
      const url = icons[0] && getComputedStyle(icons[0]).backgroundImage.match(/url\("(.*)"\)/)?.[1];
      if (!url) throw Error('Planche des icônes cristal introuvable');
      planche.src = url;
      await planche.decode();
      return { distinct: frames.size, size: [planche.width, planche.height].join('x'),
        shortcuts: document.querySelectorAll('.qg-fbtn .crystal-icon').length,
        bell: !!document.querySelector('.qg-alert-bell .crystal-icon') };
    });
    ok(artwork.distinct === 8 && artwork.size === '384x1344' && artwork.shortcuts === 2 && artwork.bell,
      'Les 8 catégories ont leur image, la planche WebP se décode, Plans, micro et cloche utilisent les icônes cristal');
    const want = { technical: 'rgb(126, 34, 168)', library: 'rgb(21, 101, 184)', recolement: 'rgb(46, 125, 31)', direction: 'rgb(179, 90, 10)', espaces: 'rgb(10, 111, 143)', spatial: 'rgb(176, 36, 79)', planning: 'rgb(163, 35, 106)', more: 'rgb(0, 119, 125)' };   // 1.0.399 : teintes saturées (exigence du propriétaire)
    ok(Object.entries(want).every(([k, v]) => m.fills[k] === v), 'couleurs des 8 catégories (contour) ' + JSON.stringify(m.fills));
    ok(m.glassOk, 'catégories : disque plein à leur couleur, distinct du fond, aucun reflet blanc');
    await p.click('.qg-fplans'); await p.click('.qg-fmic'); await p.click('.qg-alert-bell');
    ok(await p.evaluate(() => [window.__plans, window.__mic, window.__bell].join()) === '1,1,1', 'Plans, micro et cloche gardent leurs actions réelles');
    await p.screenshot({ path: path.join(out, name + '-accueil-perle.png') });
    await p.click('.qg-eco');
    ok(await p.evaluate(() => (getComputedStyle(document.querySelector('.qg-stage')).backdropFilter || 'none') === 'none'), 'mode Éco : plus de flou (économie batterie), surface pleine');
    await p.click('.qg-eco');
    await p.locator('.qg-node[data-n=espaces]').click(); await p.waitForTimeout(300);
    const groups = await p.$$eval('.qg-radial .qg-node', e => e.map(x => x.getAttribute('aria-label')));
    ok(['Administratif', 'Terrain', 'Responsables'].every(g => groups.some(l => l.startsWith(g))) && groups.some(l => l.startsWith('Espaces admin')), 'Espaces → Administratif / Terrain / Responsables + anciens Espaces admin. (' + groups.join(' | ') + ')');
    await p.screenshot({ path: path.join(out, name + '-espaces.png') });
    await p.locator('.qg-node[data-n="qesp:g:resp"]').click(); await p.waitForTimeout(300);
    const resp = await p.$$eval('.qg-radial .qg-node', e => e.map(x => x.dataset.n));
    ok(resp.includes('qesp:p:n1') && resp.includes('qesp:p:n3') && !resp.includes('qesp:p:x1'), 'Responsables : issus de l\'organigramme (hors autres services) ' + resp.join(','));
    await p.locator('.qg-node[data-n="qesp:p:n3"]').click();
    ok((await p.evaluate(() => window.__opened)).join() === 'qesp:p:n3', 'toucher une personne ouvre son espace (même identité depuis plusieurs vues)');
    await p.screenshot({ path: path.join(out, name + '-responsables.png') });
  } else await p.screenshot({ path: path.join(out, name + '-accueil-perle.png') });
  ok(!errs.length, `${name} : aucune erreur JavaScript ${errs.join('|')}`);
  await p.close();
}
// ---- 1.0.409 : design « sobre » par défaut (exigence du propriétaire 22/12 : le 3D était exagéré, couleurs et textes peu clairs)
// Le rendu « riche » ci-dessus reste testé (réglage Apparence → Design → Riche). Ici : réglage par défaut, classe posée comme par index.html.
{
  const sob = html.replace("<script>/*RICHE*/localStorage.setItem('st.design', 'riche');</script>", "<script>localStorage.removeItem('st.design'); if (localStorage.getItem('st.design') !== 'riche') document.documentElement.classList.add('st-sobre');</script>");
  const f2 = path.join(out, 'harnais-sobre.html'); fs.writeFileSync(f2, sob);
  for (const [name, w, h] of [['sobre-mobile-412', 412, 915], ['sobre-tablette-820', 820, 1180]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }); const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.goto('file://' + f2); await p.waitForTimeout(400);
    const m = await p.evaluate(() => {
      const st = document.querySelector('.qg-stage'), app = getComputedStyle(document.getElementById('app')), tb = getComputedStyle(document.querySelector('.topbar'));
      const vis = el => { const c = getComputedStyle(el); return c.display !== 'none' && c.visibility !== 'hidden'; };
      const txt = [...document.querySelectorAll('.qg-radial text')].filter(vis).map(t => t.textContent).join(' ');
      const lum = rgb => { const v = (rgb.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number); return (v[0] * 299 + v[1] * 587 + v[2] * 114) / 1000; };
      return { cls: document.documentElement.classList.contains('st-sobre'), crystal: document.querySelectorAll('.crystal-icon, .d3i').length,
        appBg: app.backgroundColor, tbBg: tb.backgroundColor, stage: lum(getComputedStyle(st).backgroundColor), hud: /ACTIVE_MODULE|NODES|SELECT CATEGORY/.test(txt),
        ring: [...document.querySelectorAll('.qg-seg-ring')].filter(vis).length, spin: (() => { const r = document.querySelector('.qg-seg-ring'); return r ? getComputedStyle(r).animationName : ''; })(), stBottom: Math.round(innerHeight - st.getBoundingClientRect().bottom), title: lum(getComputedStyle(document.querySelector('.q-brand-title')).color),
        nodes: document.querySelectorAll('.qg-radial .qg-node').length, overflowX: document.documentElement.scrollWidth - innerWidth };
    });
    ok(m.cls && m.crystal === 0, `${name} : design sobre par défaut, aucune icône cristal / 3D (${m.crystal})`);
    ok(m.appBg === 'rgb(244, 246, 249)' && m.tbBg === 'rgb(255, 255, 255)' && m.stage < 80, `${name} : fond clair, en-tête blanc, cadre du radial nuit profonde (comme à l'origine) ${JSON.stringify(m)}`);
    ok(!m.hud && m.title < 80, `${name} : aucun texte technique (ACTIVE_MODULE…), titre sombre lisible`);
    ok(m.ring === 1 && m.spin === 'qg-spin', `${name} : anneau pointillé d'origine visible et animé (${m.ring} ${m.spin})`);
    ok(m.stBottom >= 0 && m.stBottom <= 40, `${name} : le cadre descend jusqu'en bas de l'écran (marge ${m.stBottom} px)`);
    ok(m.nodes >= 3 && m.overflowX <= 0, `${name} : catégories présentes, rien ne déborde`);
    await p.screenshot({ path: path.join(out, name + '.png') });
    ok(!errs.length, `${name} : aucune erreur JavaScript ${errs.join('|')}`);
    await p.close();
  }
}
await b.close(); if (fails.length) { console.log('ECHEC', fails.length); process.exit(1); } console.log('Service Qualité Perle OK');
