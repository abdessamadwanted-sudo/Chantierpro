# Matrice de couverture — assistant v2

Généré par `node ci/ai-coverage.mjs` (ne pas éditer à la main). « Testé » = au moins une phrase du corpus `ci/fixtures/ai-agent-corpus.jsonl` le déclenche dans `ci/ai-agent-eval.mjs` (hôte en mémoire — **pas** vérifié sur l’appareil).

## Capacités

| Capacité | Risque | Testée (corpus) | Écriture / confirmation |
|---|---|---|---|
| `nav.section` | read | oui | lecture seule |
| `resource.open` | read | oui | lecture seule |
| `resource.search` | read | oui | lecture seule |
| `data.count` | read | oui | lecture seule |
| `ui.present` | read | oui | lecture seule |
| `data.query` | read | oui | lecture seule |
| `reception.open_day` | read | non | lecture seule |
| `reception.add_row` | write | oui | aperçu + confirmation + annulation 15 min |
| `plans.create_level` | write | oui | aperçu + confirmation + annulation 15 min |
| `task.set_status` | write | oui | aperçu + confirmation + annulation 15 min |
| `reception.remove_row` | write | oui | aperçu + confirmation + annulation 15 min |

## Pages ouvrables (nav.section)

| Cible | Phrase de test dans le corpus |
|---|---|
| `plans` | oui |
| `tracking` | non — reliée au lexique, sans phrase de test |
| `pouring` | oui |
| `bim` | non — reliée au lexique, sans phrase de test |
| `models3d` | non — reliée au lexique, sans phrase de test |
| `quality` | oui |
| `planning` | oui |
| `tasks` | oui |
| `photos` | oui |
| `reports` | oui |
| `forms` | non — reliée au lexique, sans phrase de test |
| `labo` | oui |
| `hse` | oui |
| `rfi` | non — reliée au lexique, sans phrase de test |
| `visa` | non — reliée au lexique, sans phrase de test |
| `finance` | non — reliée au lexique, sans phrase de test |
| `calc` | non — reliée au lexique, sans phrase de test |
| `meetings` | non — reliée au lexique, sans phrase de test |
| `attendance` | oui |
| `tce` | non — reliée au lexique, sans phrase de test |
| `progress` | non — reliée au lexique, sans phrase de test |
| `dashboard` | oui |
| `clauses` | non — reliée au lexique, sans phrase de test |
| `library` | non — reliée au lexique, sans phrase de test |
| `docs` | non — reliée au lexique, sans phrase de test |
| `alerts` | oui |
| `due` | non — reliée au lexique, sans phrase de test |
| `anomalies` | non — reliée au lexique, sans phrase de test |
| `tools` | non — reliée au lexique, sans phrase de test |
| `home` | non — reliée au lexique, sans phrase de test |
| `reception` | non — reliée au lexique, sans phrase de test |

## Non relié (volontairement)

- Modifier / supprimer en général : réponse honnête « non connecté », ouverture de la page proposée. Reliés seulement : clôturer / rouvrir une réserve (`task.set_status`) et retirer une ligne de réception « en attente » sans pièce (`reception.remove_row`), tous deux avec aperçu, confirmation et annulation.
- `category.create` du kit V2 : aucune fonction d’application vérifiée correspondante.
- Appels réseau, ouverture d’autres applications du téléphone, LLM local natif (llama.cpp/GGUF) : non livrés.
