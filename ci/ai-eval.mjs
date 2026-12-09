// Évaluation reproductible du routeur SiteTeam AI (corpus SYNTHÉTIQUE : aucun locuteur réel, aucun audio).
// Usage : node ci/ai-eval.mjs [--json sortie.json] [--verbose]. Code de sortie 1 si un seuil n'est pas atteint.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const AI = require('../www/js/ai-core.js');
const read = f => fs.readFileSync(new URL('./fixtures/' + f, import.meta.url), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));

export function labelOf(p) {
  if (p.kind === 'command') return p.intents[0].action;
  if (p.kind === 'project_candidate') return 'unknown';   // sans la liste des projets, un mot isolé reste inconnu
  return p.kind;
}
function argsOf(p) { return p.kind === 'command' ? (p.intents[0].args || {}) : p.kind === 'entity_only' ? (p.args || {}) : {}; }
export function evaluate(rows) {
  const per = { total: rows.length, ok: 0, byLang: {}, byIntent: {}, failures: [] };
  for (const r of rows) {
    const p = AI.parse(r.text), got = labelOf(p), a = argsOf(p);
    const argsOk = Object.entries(r.args || {}).every(([k, v]) => String(a[k]) === String(v));
    const ok = got === r.expected && argsOk;
    per.byLang[r.lang] ??= { n: 0, ok: 0 }; per.byIntent[r.expected] ??= { n: 0, ok: 0 };
    per.byLang[r.lang].n++; per.byIntent[r.expected].n++;
    if (ok) { per.ok++; per.byLang[r.lang].ok++; per.byIntent[r.expected].ok++; }
    else per.failures.push({ id: r.id, text: r.text, expected: r.expected + (Object.keys(r.args || {}).length ? JSON.stringify(r.args) : ''), got: got + JSON.stringify(a) });
  }
  per.accuracy = per.total ? per.ok / per.total : 0;
  return per;
}
// Seuils : dev (réglé sur ce corpus) très haut ; holdout (jamais utilisé pour régler) = plancher mesuré à la première exécution, à ne pas laisser baisser.
export const THRESHOLDS = { dev: 0.97, holdout: 0.80 };
if (process.argv[1] && process.argv[1].endsWith('ai-eval.mjs')) {
  const out = { engine: AI.ENGINE, date: new Date().toISOString().slice(0, 10), note: 'Corpus synthétique : mesure de non-régression du routeur, PAS une précision sur locuteurs réels.' };
  let fail = false;
  for (const set of ['dev', 'holdout']) {
    const r = evaluate(read(`ai-corpus-${set}.jsonl`));
    out[set] = r;
    console.log(`${set}: ${r.ok}/${r.total} = ${(100 * r.accuracy).toFixed(1)} %  (seuil ${(100 * THRESHOLDS[set]).toFixed(0)} %)`);
    for (const [l, v] of Object.entries(r.byLang)) console.log(`  langue ${l}: ${v.ok}/${v.n} = ${(100 * v.ok / v.n).toFixed(1)} %`);
    if (process.argv.includes('--verbose') || set === 'holdout') for (const f of r.failures) console.log(`  ✗ [${f.id}] « ${f.text} » attendu ${f.expected} · obtenu ${f.got}`);
    if (r.accuracy < THRESHOLDS[set]) { fail = true; console.log(`FAIL ${set} sous le seuil`); }
  }
  const i = process.argv.indexOf('--json'); if (i > 0) { fs.mkdirSync(new URL('../', import.meta.url).pathname + 'ci-out', { recursive: true }); fs.writeFileSync(process.argv[i + 1], JSON.stringify(out, null, 1)); }
  process.exit(fail ? 1 : 0);
}
