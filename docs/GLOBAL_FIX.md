# Global Fix — persistance du projet actif, couches (overlays), capture universelle de pièces

Branche `agent/global-scan-persistence-overlay`. Statut : **candidate, non validée sur appareil Android / Huawei réel.**

## P0 — Disparition du projet actif
**Cause réelle (reproduite au niveau logique, `ci/access.test.mjs`)** : `Team.projectIds()` remplaçait entièrement `S.projectTeams` (liste d'accès) par le dernier résultat Firestore, même quand il venait du cache (`metadata.fromCache`), d'une réponse transitoire/vide, d'une réponse arrivée dans le désordre après changement d'espace, ou quand un projet créé localement n'était pas encore envoyé. Or `Team.canProject(pid)` renvoie `false` pour tout projet absent de `S.projectTeams` : `openProject()` / `renderSection()` renvoyaient alors vers l'accueil (les données restaient intactes dans IndexedDB).
**Correctif** : `www/js/access.js` (module pur) — `reconcile()` (seule une liste *authentique* peut retirer un accès ; cache, erreur réseau, réponse périmée ne retirent jamais), garde de génération (`begin/valid`), états `loading/ready/offline/syncing/transientError/accessRevoked`, journal des transitions sans jeton, référence active par `env|uid|organisation` (`setActive/canRestore`), cache d'accès jamais partagé entre comptes/organisations (`projectTeamsFor`), purge à la déconnexion. `app.js` : mémorise le projet actif à l'ouverture, l'oublie sur retour explicite à l'accueil, le restaure au démarrage si présent, autorisé et récent (< 30 j) — le bouton « Restaurer projet » reste un secours. Les règles Firestore ne sont pas modifiées.
**Limites** : reproduction au niveau du module pur, pas via la fermeture `Team` avec un double Firebase ; restauration au démarrage (WebView relancée) seulement ; la requête `teamEnabled == false` ignore toujours les anciens documents sans ce champ (antérieur, non modifié).

## P1 — Couches (overlays)
- Jetons `--z-*` dans `styles.css` (60 valeurs ≥ 40 migrées, ordre relatif conservé) ; test `ci/overlay.test.mjs` interdit tout nouveau `z-index ≥ 40` en dur.
- `www/js/overlay.js` : pile unique (Échap, Retour Android via `BackStack`), `#overlay-root` hors tableaux, `Overlay.popover(ancre, contenu)` repositionné au défilement / redimensionnement / `visualViewport` avec collision de bord, restauration focus + défilement (jamais de focus sur un champ texte), `closeAll()` à la déconnexion et au changement d'espace, `audit()` des orphelins.
- Les menus existants `.plv-menu`, `.sgd-menu`, `.h2-svc-menu` sont sortis automatiquement du contexte d'empilement des barres collantes (déplacés dans `#overlay-root` en position fixe tant qu'ils sont ouverts). `sheet()` passe par la pile.
- **Limites** : les autres menus absolus de l'application (hors ces trois) n'ont pas tous été audités ; les visionneuses PDF (`z-index` en ligne 1000000+) restent hors jetons.

## P2 — Capture universelle de pièces
- Entrée commune `pickSource` : **Photographier / Scanner / Galerie / Fichier** (tous les champs qui l'utilisent). « Photographier » ne rogne jamais d'office ; « Scanner » utilise `scan.js` (détection par seuillage d'Otsu + plus grand composant, 4 poignées, homographie, filtres) ; pas de second passage si déjà scanné.
- `www/js/capture.js` : validation (type, taille 25 Mo, signature réelle du fichier), empreinte SHA-256, liens stables (`organizationId, projectId, ouvrageId, moduleId, recordId, fieldId, attachmentId`), garde de contexte (la pièce reste liée à la portée figée à l'ouverture), revue multipage (réordonner / supprimer / ajouter, PDF multipage via pdf-lib), enregistrement **atomique** fichier + enregistrement de file (`DB.captureCommit`, IndexedDB v9 `captureq`), doublons ignorés, reprise au redémarrage, essais bornés (6, délai exponentiel), état d'envoi dérivé du fichier réellement envoyé. API : `Capture.add(scope, opts)`.
- **Limites** : `Capture.add` est livré et testé mais seuls les champs passant par `pickSource` ont l'entrée à 4 choix ; la migration de chaque champ vers `Capture.add` (liens stables partout) reste à faire. Détection automatique : méthode Otsu historique, testée sur images synthétiques ; aucune détection automatique de bord « live » ni capture auto, pas de OpenCV.js (évalué : ≈ 8 Mo WASM, charge à la demande possible, non intégré faute de mesure sur appareil). Pas de Web Worker. Permission caméra refusée : message + alternatives (heuristique de retour rapide, non validée sur Android). Intégration aux exports ZIP/PDF du dossier ouvrage non étendue aux nouvelles pièces `captureq`. Règles Storage/Firestore non modifiées (contrôle MIME/taille côté serveur : existant, non réévalué).

## Matrice TESTS.md
| Test | Statut | Preuve |
|---|---|---|
| P01 redémarrage → projet retrouvé | PASS (logique, Node) | `access.test.mjs` ; appareil : NOT RUN |
| P02 arrière-plan / reprise | NOT RUN | restauration au démarrage seulement |
| P03 coupure réseau + liste vide | PASS (logique) | `access.test.mjs` |
| P04 expiration jeton | NOT RUN | erreur ≠ révocation (logique) |
| P05 vieille réponse ignorée | PASS (logique) | garde de génération |
| P06 changement de compte/organisation | PASS (logique) | `access.test.mjs` |
| P07 révocation confirmée / déconnexion | PASS (logique) | `access.test.mjs` |
| P08 OTA / retour arrière | NOT RUN | |
| O01 menu en cellule collante | PASS (Chromium) | `overlay.test.mjs` |
| O02 modale puis aperçu | PASS (Chromium) | idem |
| O03 défilement / rotation | PASS (Chromium émulé) | idem ; clavier virtuel Android : NOT RUN |
| O04 Retour : couche du dessus seulement | PASS (Chromium) | idem |
| O05 focus + défilement restaurés | PASS (Chromium) | idem |
| O06 pas d'orphelin | PASS (Chromium) | idem |
| S01 photo non rognée / S03 repli manuel | PASS partiel | entrée à 4 choix ; rendu caméra : NOT RUN |
| S02 document incliné | NOT RUN sur photo réelle | détection historique |
| S04 multipage / PDF | PASS (Chromium) | `capture.test.mjs` |
| S05 import PDF/photo | partiel | prévisualisation existante |
| S06 hors-ligne puis reprise | PASS (IndexedDB réel, redémarrage simulé) | `capture.test.mjs` |
| S07 tri pendant la capture | PASS (logique) | portée figée |
| S08 changement de projet | PASS (logique) | garde |
| S09 fichier interdit | PASS | validation + signature |
| S10 export dossier ouvrage | NOT RUN | |
| S11 permission caméra refusée | NOT RUN sur appareil | message + alternatives codés |
| S12 Android 10 / Web réels, mémoire | NOT RUN | |
| R01 suites historiques | voir PR / CI | |

## Note sur `ci/st.mjs`
Depuis la restauration du projet actif (P01), un rechargement avec un projet ouvert rouvre ce projet (comportement voulu). Les étapes de `ci/st.mjs` qui rechargent la page et attendent l'accueil (`.home2`) simulent donc d'abord un retour explicite à l'accueil (`leaveProject()`), l'assertion `.home2` elle-même est inchangée. Aucune assertion affaiblie.

## Suite (1.0.383) — liens stables sur les champs existants
- `saveImageFile` / `addPhotos` (donc toutes les pièces PV, topo, labo, listing, croquis, réserves, levées, réceptions, notes, constats, qualité, suivis, pvsrv…) enregistrent désormais `capture = {organizationId, projectId, ouvrageId, moduleId, recordId, fieldId}` dans l'enregistrement du fichier et une ligne `captureq` (attachmentId = id du fichier, empreinte SHA-256, état d'envoi). Champs avec identifiants explicites : réception (PV et anomalies/réparations), suivis (PV et photos), qualité (pièces), pvsrv, constats, levées, retours d'anomalies. Autres champs : `moduleId` déduit de la source, `recordId` vide (lien au projet seulement).
- L'empreinte est calculée à l'enregistrement, avant la compression en arrière-plan de `PhotoQ` (elle n'est donc pas celle du fichier compressé final).
- Export dossier : aucun nouveau bloc ; les pièces qualité restent exportées par les mécanismes existants. L'inclusion explicite des pièces `captureq` hors qualité n'est pas faite (S10 reste NOT RUN).
- Reprise après arrière-plan : si le processus n'est pas tué, l'état en mémoire est conservé ; s'il est tué, le rechargement restaure le projet (P0).
