// Génère docs/AI_COVERAGE_MATRIX.md : pour chaque cible de navigation et chaque capacité de l'agent, état réel (relié / testé / non relié).
//   node ci/ai-coverage.mjs           → écrit le fichier ;   node ci/ai-coverage.mjs --check → échoue s'il est périmé
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Agent = require('../www/js/ai-agent.js');
const corpus = fs.readFileSync(new URL('./fixtures/ai-agent-corpus.jsonl', import.meta.url), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const navTested = new Set(corpus.filter(c => c.a === 'nav.section' && c.args).map(c => c.args.target));
const capTested = new Set(corpus.filter(c => c.a).map(c => c.a));
const rows = [];
rows.push('# Matrice de couverture — assistant v2', '', 'Généré par `node ci/ai-coverage.mjs` (ne pas éditer à la main). « Testé » = au moins une phrase du corpus `ci/fixtures/ai-agent-corpus.jsonl` le déclenche dans `ci/ai-agent-eval.mjs` (hôte en mémoire — **pas** vérifié sur l’appareil).', '', '## Capacités', '', '| Capacité | Risque | Testée (corpus) | Écriture / confirmation |', '|---|---|---|---|');
for (const c of Agent.listCaps()) rows.push(`| \`${c.id}\` | ${c.risk} | ${capTested.has(c.id) ? 'oui' : 'non'} | ${c.risk === 'read' ? 'lecture seule' : 'aperçu + confirmation + annulation 15 min'} |`);
rows.push('', '## Pages ouvrables (nav.section)', '', '| Cible | Phrase de test dans le corpus |', '|---|---|');
for (const t of Agent.SECTION_TARGETS) rows.push(`| \`${t}\` | ${navTested.has(t) ? 'oui' : 'non — reliée au lexique, sans phrase de test'} |`);
rows.push('', '## Non relié (volontairement)', '', '- Modifier / supprimer en général : réponse honnête « non connecté », ouverture de la page proposée. Reliés seulement : clôturer / rouvrir une réserve (`task.set_status`) et retirer une ligne de réception « en attente » sans pièce (`reception.remove_row`), tous deux avec aperçu, confirmation et annulation.', '- `category.create` du kit V2 : aucune fonction d’application vérifiée correspondante.', '- Appels réseau, ouverture d’autres applications du téléphone, LLM local natif (llama.cpp/GGUF) : non livrés.', '');
const out = rows.join('\n'), file = new URL('../docs/AI_COVERAGE_MATRIX.md', import.meta.url);
if (process.argv.includes('--check')) { if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== out) { console.error('docs/AI_COVERAGE_MATRIX.md périmé : lancer node ci/ai-coverage.mjs'); process.exit(1); } console.log('matrice à jour'); }
else { fs.writeFileSync(file, out); console.log('écrit docs/AI_COVERAGE_MATRIX.md'); }
