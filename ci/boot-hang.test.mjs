// v1.0.393 : démarrage — une base locale qui ne répond jamais (stockage du téléphone indisponible) ne bloque plus l'ouverture sans fin :
// DB rend une erreur claire au bout de 12 s, et une base saine fonctionne comme avant.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), www = path.resolve(here, '../www');
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright')); }
const fails = []; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails.push(m); };
const src = fs.readFileSync(path.join(www, 'js/db.js'), 'utf8');
const b = await chromium.launch();
const page = async () => { const p = await b.newPage(); await p.route('http://st.test/**', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' })); await p.goto('http://st.test/'); return p; };
// 1. base saine : écriture puis lecture
{ const p = await page();
  const r = await p.evaluate(async (src) => { try { (0, eval)(src + ';window.__DB = DB;'); await __DB.put('projects', { id: 'p1', name: 'Tour' }); return (await __DB.get('projects', 'p1') || {}).name; } catch (e) { return 'ERR ' + e.message; } }, src);
  ok(r === 'Tour', 'base saine : écriture puis lecture (' + r + ')'); await p.close(); }
// 2. ouverture qui ne répond jamais : erreur claire en ~12 s, pas d'attente infinie
{ const p = await page();
  const r = await p.evaluate(async (src) => { indexedDB.open = () => ({}); (0, eval)(src + ';window.__DB = DB;'); const t0 = Date.now();
    try { await Promise.race([__DB.get('projects', 'x'), new Promise((_, rej) => setTimeout(() => rej(new Error('toujours bloqué après 20 s')), 20000))]); return 'résolu ?'; }
    catch (e) { return { name: e.name, msg: e.message, s: Math.round((Date.now() - t0) / 1000) }; } }, src);
  ok(r && r.name === 'TimeoutError' && r.s >= 11 && r.s <= 16, 'ouverture sans réponse : erreur claire après ~12 s (' + JSON.stringify(r) + ')'); await p.close(); }
await b.close(); if (fails.length) { console.log('ECHEC', fails.length); process.exit(1); } console.log('Démarrage : base locale sans réponse OK');
