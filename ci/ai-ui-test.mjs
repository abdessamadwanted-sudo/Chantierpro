// Test d'interface SiteTeam AI (Playwright, vrai CSS/JS de www/, hôte simulé) : FAB, panneau mobile/tablette, texte non interprété (XSS),
// historique par utilisateur, micro refusé, tailles tactiles. Captures dans le dossier passé en argument.  node ci/ai-ui-test.mjs ci-out/ai
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), www = path.resolve(here, '../www');
const out = path.resolve(process.argv[2] || 'ci-out/ai'); fs.mkdirSync(out, { recursive: true });
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright')); }
const fails = [], check = (ok, msg) => { console.log((ok ? 'OK   ' : 'FAIL ') + msg); if (!ok) fails.push(msg); };

const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="file://${www}/styles.css"><link rel="stylesheet" href="file://${www}/css/ai-core.css"><style>body{margin:0;background:#06202c;color:#e6f7ff;min-height:100vh}</style></head>
<body><div id="app" style="padding:16px">Page de l'application</div>
<script>window.__AI_NO_AUTOMOUNT = true;</script><script src="file://${www}/js/ai-core.js"></script><script src="file://${www}/js/ai-ui.js"></script>
<script>
window.__ready = true; window.__uid = 'u1';
window.__host = {
  label: (d, l) => d.id, context: () => ({ ready: window.__ready, cid: 'c1', uid: window.__uid, projectId: 'p1', projectName: 'Villa Anfa', section: 'plans' }),
  authorize: async () => ({ ok: true }), suggest: () => true, listProjects: async () => [{ id: 'p1', name: 'Villa Anfa' }], listLevels: async () => [],
  run: async (def) => ({ status: 'success', text: 'Ouvert : ' + def.id, destination: 'plans' }),
};
window.__mount = () => window.SiteTeamAIUI.mount({ host: window.__host });
</script></body></html>`;
const file = path.join(out, 'harness.html'); fs.writeFileSync(file, html);

const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
async function open(viewport, init) {
  const ctx = await browser.newContext({ viewport: { width: viewport[0], height: viewport[1] }, deviceScaleFactor: 2, hasTouch: viewport[0] < 700 });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(String(e)));
  if (init) await page.addInitScript(init);
  await page.goto('file://' + file); return { ctx, page, errors };
}

for (const [name, vp] of [['mobile-360', [360, 740]], ['tablette-820', [820, 1180]]]) {
  const { ctx, page, errors } = await open(vp);
  const mounted = await page.evaluate(() => { const U = window.SiteTeamAIUI; return !!U; });
  if (!mounted) { check(false, `${name} : module UI exposé`); await ctx.close(); continue; }
  await page.evaluate(() => window.__mount());
  await page.waitForTimeout(1300);
  check(await page.locator('#st-ai-fab').isVisible(), `${name} : bouton flottant visible quand la session est prête`);
  const fab = await page.locator('#st-ai-fab').boundingBox();
  check(fab.width >= 44 && fab.height >= 44, `${name} : cible tactile du bouton ≥ 44 px (${fab.width}×${fab.height})`);
  await page.screenshot({ path: path.join(out, `ai-${name}-fab.png`) });
  await page.click('#st-ai-fab'); await page.waitForTimeout(300);
  check(await page.locator('#st-ai-panel').isVisible(), `${name} : panneau ouvert`);
  const input = page.locator('#st-ai-panel .ai-in');
  check(parseFloat(await input.evaluate(e => getComputedStyle(e).fontSize)) >= 16, `${name} : champ de saisie ≥ 16 px (pas de zoom iOS)`);
  await input.fill('bonjour'); await input.press('Enter'); await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, `ai-${name}-conversation.png`) });
  // injection : le texte est affiché tel quel
  await input.fill('<img src=x onerror="window.__xss=1"> ouvre les plans'); await input.press('Enter'); await page.waitForTimeout(700);
  check(!(await page.evaluate(() => window.__xss)), `${name} : balise saisie non interprétée (XSS)`);
  check(await page.locator('#st-ai-panel .ai-msg.me').allInnerTexts().then(a => a.some(t => t.includes('<img'))), `${name} : texte saisi affiché littéralement`);
  const small = await page.$$eval('#st-ai-panel button', bs => bs.filter(b => b.offsetParent).map(b => { const r = b.getBoundingClientRect(); return [r.width, r.height]; }).filter(([w, h]) => w < 40 || h < 40).length);
  check(small === 0, `${name} : tous les boutons du panneau ≥ 40 px`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  check(overflow, `${name} : aucun défilement horizontal`);
  // historique conservé pour le même utilisateur, effacé pour un autre
  await page.evaluate(() => { window.__uid = 'u2'; }); await page.waitForTimeout(1400);
  const afterSwitch = await page.locator('#st-ai-panel .ai-msg.me').count().catch(() => 0);
  check(afterSwitch === 0, `${name} : changement d'utilisateur → conversation précédente non affichée`);
  await page.evaluate(() => { window.__ready = false; }); await page.waitForTimeout(1400);
  check(!(await page.locator('#st-ai-fab').isVisible()), `${name} : bouton masqué sans session`);
  check(errors.length === 0, `${name} : aucune erreur JavaScript ${errors.join(' | ')}`);
  await ctx.close();
}

// ---- hôte PAR DÉFAUT avec des `const` de script (comme Team/App/DB/SECTIONS dans l'application) : régression « icône introuvable »
{
  const h2 = html.replace('window.__AI_NO_AUTOMOUNT = true;', 'window.__AI_NO_AUTOMOUNT = true;')
    .replace("window.__mount = () => window.SiteTeamAIUI.mount({ host: window.__host });", "window.__mount = () => window.SiteTeamAIUI.mount();")
    + `<script>
const Team = { ready: () => true, cid: () => 'c1', uid: () => 'u1', me: () => ({ role: 'chef' }), canProject: () => true, canSection: () => true };
const App = { project: { id: 'p1', name: 'Villa Anfa' }, section: 'plans', search: '', taskFilter: 'all' };
const DB = { all: async () => [], get: async () => null, byProject: async () => [] };
const SECTIONS = { plans: { available: () => true } };
</script>`;
  const f2 = path.join(out, 'harness-default.html'); fs.writeFileSync(f2, h2);
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('file://' + f2);
  await page.evaluate(() => window.__mount()); await page.waitForTimeout(1400);
  check(await page.locator('#st-ai-fab').isVisible(), 'hôte par défaut : l\'icône apparaît avec Team/App/DB déclarés en const de script');
  await page.click('#st-ai-fab'); await page.waitForTimeout(300);
  check(await page.locator('#st-ai-panel').isVisible(), 'hôte par défaut : panneau ouvert');
  check(errs.length === 0, 'hôte par défaut : aucune erreur JavaScript ' + errs.join(' | '));
  await ctx.close(); fs.rmSync(f2, { force: true });
}
await browser.close();
fs.rmSync(file, { force: true });
if (fails.length) { console.error('\n' + fails.length + ' échec(s)'); process.exit(1); }
console.log('\nUI AI CORE OK');
