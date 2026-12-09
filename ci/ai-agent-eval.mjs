// Évaluation MESURÉE de l'agent v2 sur un corpus de formulations libres (darija / français / anglais / mixte).
//   node ci/ai-agent-eval.mjs [--min=0.85]
// Le corpus (ci/fixtures/ai-agent-corpus.jsonl) a été rédigé par le développeur après l'implémentation : ce n'est PAS un corpus indépendant
// d'utilisateurs réels, et les chiffres ne prouvent pas une précision en production. Un 2e jeu, externe, vient du kit V2 (zones / modules).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createFakeHost } from './ai-agent-fakehost.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(import.meta.url);
const Agent = require('../www/js/ai-agent.js');
const NOW = new Date('2026-12-09T12:00:00Z');
const min = +(process.argv.find(a => a.startsWith('--min=')) || '--min=0.85').split('=')[1];
const lines = fs.readFileSync(path.join(here, 'fixtures/ai-agent-corpus.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const lat = [], fam = {}, miss = [];
const subset = (got, exp) => Object.entries(exp).every(([k, v]) => k === 'row0' ? got.rows && Object.entries(v).every(([a, b]) => got.rows[0][a] === b) : k === 'nrows' ? got.rows && got.rows.length === v : got[k] === v);
async function run(t) { const host = createFakeHost(); const ag = Agent.createAgent(host, { now: () => NOW, autoRun: false }); const t0 = performance.now(); const r = await ag.propose(t); lat.push(performance.now() - t0); return r; }
for (const c of lines) {
  const r = await run(c.t); let ok;
  const step = r.steps && r.steps[0];
  if (c.s && !c.a) ok = r.status === c.s;
  else if (c.s) ok = r.status === c.s && step && step.action === c.a && (!c.args || subset(step.args, c.args));
  else ok = (r.status === 'preview' || r.status === 'verified') && step && step.action === c.a && (!c.args || subset(step.args, c.args));
  (fam[c.f] = fam[c.f] || { ok: 0, n: 0 }).n++; if (ok) fam[c.f].ok++; else miss.push(`[${c.f}] « ${c.t} » attendu ${c.a || c.s} obtenu ${r.status}:${step ? step.action + JSON.stringify(step.args).slice(0, 90) : (r.text || '').slice(0, 40)}`);
}
// jeu externe du kit : zones / modules (mappage explicite des modules qui existent dans SiteTeam)
const MODMAP = { Plans: 'plans', 'Suivi technique': 'tracking', 'Bibliothèque': 'library', 'Service Qualité': 'quality', Planning: 'planning', HSE: 'hse' };
const kitPath = process.env.KIT_CORPUS || '/tmp/claude-0/v2/SiteTeam_AI_V2/corpus/examples.jsonl';
let kit = null;
if (fs.existsSync(kitPath)) {
  kit = { zone: { ok: 0, n: 0 }, module: { ok: 0, n: 0 }, skipped: 0 };
  for (const l of fs.readFileSync(kitPath, 'utf8').trim().split('\n')) {
    const o = JSON.parse(l); if (o.expected_action !== 'resource.open') continue;
    const host = createFakeHost(); const ag = Agent.createAgent(host, { now: () => NOW, autoRun: false });
    if (o.kind === 'zone') { if (!/^Zone (1|11)$/.test(o.entity)) { kit.skipped++; continue; } const r = await ag.propose(o.text); const st = r.steps && r.steps[0]; kit.zone.n++; if (st && st.action === 'resource.open' && st.args.rid === (o.entity === 'Zone 1' ? 'Z1' : 'Z11')) kit.zone.ok++; else miss.push(`[kit-zone] « ${o.text} » → ${r.status}:${st ? st.action + JSON.stringify(st.args) : ''}`); }
    else if (o.kind === 'module') { if (!MODMAP[o.entity]) { kit.skipped++; continue; } const r = await ag.propose(o.text); const st = r.steps && r.steps[0]; kit.module.n++; if (st && st.action === 'nav.section' && st.args.target === MODMAP[o.entity]) kit.module.ok++; else miss.push(`[kit-module] « ${o.text} » → ${r.status}:${st ? st.action + JSON.stringify(st.args) : ''}`); }
  }
}
lat.sort((a, b) => a - b); const q = p => lat[Math.min(lat.length - 1, Math.floor(p * lat.length))];
let ok = 0, n = 0; console.log('Évaluation agent v2 (corpus rédigé par le développeur — voir en-tête)');
for (const [k, v] of Object.entries(fam)) { ok += v.ok; n += v.n; console.log(`  ${k.padEnd(12)} ${v.ok}/${v.n} = ${(100 * v.ok / v.n).toFixed(1)} %`); }
console.log(`  TOTAL        ${ok}/${n} = ${(100 * ok / n).toFixed(1)} %`);
if (kit) console.log(`  kit zones    ${kit.zone.ok}/${kit.zone.n} · kit modules (mappés) ${kit.module.ok}/${kit.module.n} · ignorés (module/zone inexistant dans SiteTeam ou fixture) ${kit.skipped}`);
console.log(`  latence propose() : p50 ${q(0.5).toFixed(1)} ms · p95 ${q(0.95).toFixed(1)} ms · max ${lat[lat.length - 1].toFixed(1)} ms (hôte en mémoire, Node — PAS mesuré sur Android)`);
miss.forEach(m => console.log('  ✗ ' + m));
const kitOk = !kit || ((kit.zone.ok + kit.module.ok) / Math.max(1, kit.zone.n + kit.module.n) >= min);
if (ok / n < min || !kitOk) { console.log(`\nSous le seuil ${min}`); process.exit(1); }
