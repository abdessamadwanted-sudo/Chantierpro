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
<script>window.__AI_NO_AUTOMOUNT = true;</script><script src="file://${www}/js/ai-core.js"></script><script src="file://${www}/js/ai-voice.js"></script><script src="file://${www}/js/ai-ui.js"></script>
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
  // 1.0.371 : le bouton se range à l'endroit libre le plus bas — jamais sur un bouton de l'app (« + » flottant, barre du bas)
  await page.evaluate(() => { const b = document.createElement('button'); b.className = 'fab'; b.id = 'test-fab'; b.textContent = '+'; b.style.cssText = 'position:fixed;right:20px;bottom:24px;width:64px;height:64px;z-index:50'; document.body.append(b); });
  await page.waitForTimeout(1300);
  const fab2 = await page.locator('#st-ai-fab').boundingBox(), app = await page.locator('#test-fab').boundingBox();
  const hit = !(fab2.x + fab2.width <= app.x || app.x + app.width <= fab2.x || fab2.y + fab2.height <= app.y || app.y + app.height <= fab2.y);
  check(!hit && fab2.y + fab2.height <= vp[1], `${name} : le bouton ne recouvre pas le « + » de l'app et reste dans l'écran`);
  await page.evaluate(() => document.getElementById('test-fab').remove());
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

// ---- voix locale (plugin SiteTeamVoice simulé) : états, niveau du micro, envoi automatique, conversation continue, modèle absent, repli
{
  const stub = (cfg) => `<script>
(function(){
  const H = {}; window.__events = []; window.__listens = 0; window.__cfg = ${JSON.stringify(cfg)};
  const emit = (n, d) => (H[n] || []).forEach(f => f(d));
  const P = {
    status: async () => ({ sdk: 29, release: '10', manufacturer: 'HUAWEI', model: 'VOG-L29', abi: 'arm64-v8a', cores: 8, micPermission: true, gms: false, hms: true, systemRecognizer: false, recognitionServices: [], whisperLib: window.__cfg.lib, models: [{ id: 'base', sizeMB: 142, label: 'Équilibré', installed: window.__cfg.model, loaded: false }], ttsReady: true }),
    requestMic: async () => ({ granted: true }),
    addListener: async (n, cb) => { (H[n] = H[n] || []).push(cb); return { remove: () => { H[n] = H[n].filter(x => x !== cb); } }; },
    listen: async (o) => { window.__listens++; emit('state', { state: 'listening' }); for (let i = 1; i <= 4; i++) { emit('level', { v: i / 4, speaking: true }); await new Promise(r => setTimeout(r, 120)); }
      emit('state', { state: 'transcribing', audioMs: 7000 }); await new Promise(r => setTimeout(r, 300)); return Object.assign({ text: window.__cfg.text, reason: 'ok', language: 'ar', audioMs: 1800, decodeMs: 700, bytes: 57600, capturedMs: 1800, rmsDb: -38, peakDb: -12, maxDb: -20, noiseFloorDb: -52, source: 'MIC', model: 'base', segments: 1 }, window.__cfg.result || {}); },
    whisperTest: async () => ({ ok: true, model: 'base', sizeMB: 142, loadMs: 900, decodeMs: 400, rc: 0, system: 'NEON = 1' }),
    stop: async () => {}, speak: async () => ({ spoken: true }), stopSpeak: async () => {}, downloadModel: async () => ({ installed: true }), deleteModel: async () => ({}), cancelDownload: async () => {},
  };
  if (window.__cfg.noWeb) { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; }
  window.Capacitor = { isPluginAvailable: n => n === 'SiteTeamVoice', Plugins: { SiteTeamVoice: P } };
})();
</script>`;
  async function scenario(cfg, fn) {
    const h = html.replace('<script>window.__AI_NO_AUTOMOUNT', stub(cfg) + '<script>window.__AI_NO_AUTOMOUNT');
    const f = path.join(out, 'harness-voice.html'); fs.writeFileSync(f, h);
    const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto('file://' + f); await page.evaluate(() => window.__mount()); await page.waitForTimeout(1300);
    await page.click('#st-ai-fab'); await page.waitForTimeout(300);
    await fn(page); check(errs.length === 0, 'voix locale : aucune erreur JavaScript ' + errs.join(' | '));
    await ctx.close(); fs.rmSync(f, { force: true });
  }
  await scenario({ lib: true, model: true, text: 'ouvre les plans' }, async page => {
    check((await page.locator('#st-ai-panel .ai-status, #st-ai-panel [role=status]').first().innerText()).includes('whisper'), 'voix locale : le moteur annoncé est whisper local');
    const states = new Set(); await page.exposeFunction('__seen', s => states.add(s));
    await page.evaluate(() => { new MutationObserver(() => { const d = document.querySelector('#st-ai-panel').dataset.voice; if (d) window.__seen(d); }).observe(document.querySelector('#st-ai-panel'), { attributes: true, attributeFilter: ['data-voice'] }); });
    await page.click('#st-ai-panel .ai-mic'); await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(out, 'ai-voice-listening.png') });
    await page.waitForTimeout(450);
    check(await page.locator('#st-ai-panel .ai-note').count() === 1 && (await page.locator('#st-ai-panel .ai-note').innerText()).includes('0:07'), 'message vocal : bulle « 🎤 0:07 » visible pendant la transcription');
    await page.screenshot({ path: path.join(out, 'ai-voice-note.png') });
    await page.waitForTimeout(1100);
    check((await page.locator('#st-ai-panel .ai-note').innerText()).includes('ouvre les plans'), 'message vocal : la bulle porte le texte compris');
    check(await page.locator('#st-ai-panel .ai-msg.me').filter({ hasText: 'ouvre les plans' }).count() === 1, 'message vocal : le message n\'est pas dupliqué');
    check(['listening', 'transcribing', 'understanding'].every(x => states.has(x)), 'voix locale : états écoute → transcription → compréhension (' + [...states].join(',') + ')');
    check((await page.locator('#st-ai-panel .ai-msg.me').allInnerTexts()).some(t => t.includes('ouvre les plans')), 'voix locale : le texte transcrit est envoyé automatiquement');
    check((await page.evaluate(() => window.__listens)) === 1, 'voix locale : une seule écoute (pas de conversation continue par défaut)');
  });
  await scenario({ lib: true, model: false, text: '', noWeb: true }, async page => {
    await page.click('#st-ai-panel .ai-mic'); await page.waitForTimeout(600);
    check(await page.locator('#st-ai-panel .ai-sheet .ai-model button').first().isVisible(), 'voix locale : modèle absent → réglages Voix avec bouton Télécharger');
    check((await page.locator('#st-ai-panel .ai-msg.bot').allInnerTexts()).some(t => t.includes('téléchargez')), 'voix locale : message clair demandant le téléchargement');
    await page.screenshot({ path: path.join(out, 'ai-voice-model.png') });
  });
  // secours : modèle absent mais un autre moteur existe (navigateur) → repli automatique annoncé, sans bloquer l'utilisateur
  await scenario({ lib: true, model: false, text: '' }, async page => {
    await page.evaluate(() => { const F = function () { this.start = () => { window.__webStarted = true; }; this.stop = () => { }; }; window.webkitSpeechRecognition = F; window.SpeechRecognition = F; });
    await page.click('#st-ai-panel .ai-mic'); await page.waitForTimeout(600);
    const t = (await page.locator('#st-ai-panel .ai-msg.bot').allInnerTexts()).join(' ');
    check(/Repli automatique/.test(t) && await page.evaluate(() => window.__webStarted === true), 'voix : modèle absent + autre moteur → repli automatique (annoncé) vers la reconnaissance du navigateur');
  });
  // texte vide malgré un signal : message technique détaillé (octets, RMS, whisper) et repli, jamais le message générique
  await scenario({ lib: true, model: true, text: '', noWeb: true, result: { reason: 'ok', rmsDb: -33, peakDb: -9, bytes: 76800, capturedMs: 2400, segments: 0, attempts: ['auto:0 car.', 'ar:0 car.', 'fr:0 car.'] } }, async page => {
    await page.click('#st-ai-panel .ai-mic'); await page.waitForTimeout(1500);
    const t = (await page.locator('#st-ai-panel .ai-msg.bot').allInnerTexts()).join(' ');
    check(/76800 octets/.test(t) && /RMS -33 dB/.test(t) && /Whisper : modèle base/.test(t), 'voix : échec de transcription → détails mesurés (octets PCM, RMS, durée, whisper) : ' + t.slice(0, 120));
    check(!/^Je n'ai rien entendu\.?$/.test(t.trim()) && /Whisper n.a reconnu aucun texte|ما فهم/.test(t), 'voix : plus de message générique quand la transcription échoue');
  });
  // silence numérique du micro : cause nommée
  await scenario({ lib: true, model: true, text: '', noWeb: true, result: { reason: 'no_speech', maxDb: -120, rmsDb: -120, peakDb: -120, bytes: 0, capturedMs: 0 } }, async page => {
    await page.click('#st-ai-panel .ai-mic'); await page.waitForTimeout(1500);
    const t = (await page.locator('#st-ai-panel .ai-msg.bot').allInnerTexts()).join(' ');
    check(/silence|signal|إشارة/.test(t), 'voix : micro muet (silence numérique) → cause explicite');
  });
  // sélecteur de moteur + mode Push-to-Talk dans les réglages
  await scenario({ lib: true, model: true, text: 'ouvre les plans', noWeb: true }, async page => {
    await page.click('#st-ai-panel .ai-gear, #st-ai-panel [aria-label="Réglages"]'); await page.waitForTimeout(300);
    const txt = await page.locator('#st-ai-panel .ai-sheet').innerText();
    check(/Moteur de reconnaissance/.test(txt) && /Mode du micro/.test(txt) && /Vérifier le moteur/.test(txt) && /Tester la voix/.test(txt), 'voix : réglages = moteur (auto/Whisper/Android), mode (appui / Push-to-Talk), vérification du moteur, test de la voix');
    await page.selectOption('#st-ai-panel .ai-sheet select >> nth=2', 'ptt'); await page.click('#st-ai-panel .ai-sheet .ai-btn.pri:has-text("Fermer")'); await page.waitForTimeout(200);
    const box = await page.locator('#st-ai-panel .ai-mic').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.waitForTimeout(400);
    const during = await page.evaluate(() => window.__listens);
    await page.mouse.up(); await page.waitForTimeout(1400);
    check(during === 1 && (await page.locator('#st-ai-panel .ai-msg.me').allInnerTexts()).some(t => t.includes('ouvre les plans')), 'voix : Push-to-Talk — maintenir démarre l\'écoute, relâcher termine et envoie');
  });
  await scenario({ lib: false, model: false, text: '' }, async page => {
    await page.click('#st-ai-panel .ai-mic'); await page.waitForTimeout(600);
    const t = (await page.locator('#st-ai-panel .ai-msg.bot').allInnerTexts()).join(' ');
    check(!/téléchargez/.test(t), 'voix locale : lib native absente → pas de demande de modèle (repli vers les autres moteurs)');
  });
}
await browser.close();
fs.rmSync(file, { force: true });
if (fails.length) { console.error('\n' + fails.length + ' échec(s)'); process.exit(1); }
console.log('\nUI AI CORE OK');
