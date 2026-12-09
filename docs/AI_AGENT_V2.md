# Assistant SiteTeam v2 — agent + Generative UI

Branche `agent/ai-universal-v2`. Complète l'assistant existant (ai-core / ai-ui / Whisper), sans le remplacer.

## Architecture
- `ai-agent-nlu.js` : normalisation fr/ar/darija, lexique de concepts BTP, entités (niveaux R+n, zones, axes « D3×D10 », dates), index hybride (BM25 + concepts + trigrammes), contexte de conversation, mémoire consentie, passages (RAG) avec neutralisation des injections.
- `ai-agent.js` : capacités (`nav.section`, `resource.open`, `resource.search`, `data.count`, `ui.present`, `reception.open_day`, `reception.add_row`, `plans.create_level`), validation de schéma, planificateur déterministe, fournisseur LLM local optionnel (JSON contraint, validé comme le reste).
- `ai-agent-host.js` : pont vers les données réelles (`DB`, `Team`), filtrage par permissions, audit local (200 entrées / utilisateur).
- `ai-genui.js` + `css/ai-genui.css` : moteur d'interface générative. Spécification JSON `{v:1, blocks[]}` validée par un registre fermé (texte, alerte, KPI, tableau, graphique, arbre/organigramme, formulaire, fiche, document, plan2d, bim3d, gantt, actions, dashboard). Rendu uniquement par `createElement/textContent` (aucun `innerHTML`, aucun HTML/JS du modèle). Exports CSV / XLSX / PDF.
- `ai-agent-ui.js` : cartes de plan, choix, rendu riche dans la conversation.

## Flux d'écriture
proposition → plan figé (TTL 120 s, usage unique) → aperçu (diff) → confirmation explicite → ré-autorisation + contrôle d'identité du contexte → exécution → relecture de vérification → audit → annulation 15 min. Rejouer un plan renvoie le résultat précédent (pas de double écriture).

## Évaluation (mesurée, avec ses limites)
`node ci/ai-agent-eval.mjs` : 63 phrases du corpus développeur + 64 phrases synthétiques du kit V2 (zones 1/11, modules mappés).
Résultat à la livraison : 63/63 et 64/64 ; latence propose() p50 ≈ 2 ms, p95 ≈ 6 ms (Node, hôte en mémoire). **Le corpus a été rédigé et ajusté par le développeur : ce n'est pas une mesure de précision en production ni sur Android.** Index de 5 013 documents : construction ≈ 620 ms, recherche ≈ 39 ms (Node).

## Inventaire opérationnel
Voir `docs/AI_COVERAGE_MATRIX.md` (généré). 

## Limites connues
- Pas de pont natif llama.cpp/GGUF : statut LLM « indisponible », aucun score LLM mesuré.
- Visionneuse PDF intégrée : dépend de pdf.js chargé à l'exécution, non vérifiée en CI (image et repli vérifiés).
- plan2d / bim3d : cartes qui ouvrent la visionneuse existante, pas de rendu DWG/DXF/IFC en ligne.
- Organigramme issu de `project.team` ; Gantt construit à partir des réserves avec échéance.
- Modification / suppression : seulement clôturer/rouvrir une réserve et retirer une ligne de réception « en attente » sans photo ni PV (aperçu + confirmation + annulation 15 min). Suppression de plans, dossiers, photos, formulaires : non connectée (réponse honnête).
- Rien n'a été validé sur le Huawei réel ; la voix reste à confirmer par le propriétaire.

## Logs, APK / OTA, retour arrière
- Journal d'audit : Réglages ▸ Assistant ▸ Journal (export). 
- Changements JS uniquement → OTA suffit ; un changement natif exige un nouvel APK.
- Retour arrière : publier une version de release précédente (PR de release séparée) ; l'agent peut être coupé en passant `opts.agent=false` à `ai-ui.mount`.

## Message vocal (style WhatsApp) et vitesse de transcription
- Dès la fin de l'enregistrement, une bulle « 🎤 0:07 · transcription… N s » reste dans le fil ; le texte compris la remplace et la commande est envoyée à l'agent. La transcription continue si le panneau est fermé. La durée de transcription réelle s'affiche dans la bulle (à rapporter après essai sur le téléphone).
- Natif (nouvel APK requis) : `audio_ctx` ramené à la durée réelle + 30 % (la fenêtre de 30 s n'est plus traitée en entier) et horodatages désactivés. Le test hôte de CI vérifie que le texte reste correct et affiche le rapport de durée mode rapide / fenêtre complète **sur la machine de CI, pas sur le téléphone**. Le gain réel sur le Huawei n'est pas mesuré.
