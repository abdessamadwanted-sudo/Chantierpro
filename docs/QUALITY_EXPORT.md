# Quality Export Center (1.0.381)

Intégration du kit « SiteTeam_Dossier_Qualite_Pro » (modèles fictifs 11/12/2026 et 09–11/12) dans le système d'export existant (`qdossier.js` / `qzip.js`), sans dupliquer les moteurs ni les données : les contrôles viennent de la collection `receptions` (lignes = ouvrages), les pièces de la table `files` (octets d'origine).

## Modules
| Fichier | Rôle |
|---|---|
| `www/js/qxlsx.js` | écriture XLSX native (styles, dates réelles, filtre auto, volets figés, titres répétés, paysage A3, mise en forme conditionnelle, formules, neutralisation des formules saisies) |
| `www/js/qreport.js` | statuts, dates Du/Au Africa/Casablanca, filtres, états de pièces, PDF général (A3 paysage) et fiche individuelle (A4), classeur, arborescence, manifeste, construction du ZIP |
| `www/js/qdossier.js` | écran `openExportCenter`, collecte (champs `rawStatus`, `rep`, `resp`, `dayId`), livraison (`deliver` : Android écriture par tranches + partage, web : téléchargement) |

## Règles de données
- Statut unique : `statusOf(ligne)` → Validé (ok) / Réserve (reserve) / Reporté (`repFrom` ou `report` et non validé) / Attente (le reste).
- Date de contrôle = date du tableau (`day.date`), jamais la date d'ajout de la pièce (affichée à part dans le manifeste, en date Africa/Casablanca).
- Pièce : Disponible (≥ 1 fichier lisible), Inaccessible (fichiers connus mais non lisibles sur l'appareil), Manquant (contrôle réalisé sans pièce), En attente (contrôle Attente / Reporté, pièce pas encore due), N/A (marqué sans objet ; exclu du dénominateur). La réception technique n'est pas la conformité documentaire.
- Aucun fichier, PV ou photo n'est inventé : une pièce absente ou inaccessible n'apparaît que dans les rapports et `Pieces_manquantes.csv`.
- Les originaux sont copiés octet pour octet (ZIP sans compression, SHA-256 et CRC par tranches de 1 Mo) ; l'empreinte est comparée à celle de l'import (« conforme à l'import » / « ALTÉRÉ »).

## Sécurité
Chemins par `QZip.safe` (pas de `..`, `\`, `/` initial, caractères de contrôle), collisions insensibles à la casse résolues par suffixe, formules Excel (`= + - @`) neutralisées en XLSX et CSV, aucune URL signée ni secret dans le manifeste, export refusé si le niveau d'accès « réception » est nul, filtrage strict par `projectId` (isolation entre projets).

## Recette (état)
| Scénario | État |
|---|---|
| Journalier 11/12 : validés, réserve, reporté, pièces présentes / absentes, dossiers cohérents | Testé (Node + Chromium) |
| Période 09–11 incluse, plage inversée, vide, mêmes ouvrages sur plusieurs dates, changement de niveau, noms identiques | Testé |
| Passage de minuit Casablanca | Testé par propriétés (le décalage vient de la base de fuseaux de l'appareil) |
| PDF multipage, accents, observations longues, pas de signature, en-tête répété, 500 lignes | Testé |
| XLSX : dates, filtre, volets, titres, paysage, formules, mise en forme conditionnelle ; ouverture LibreOffice | Testé (recalcul LibreOffice : 0 erreur) |
| Hash original = hash dans le ZIP ; altération détectée ; pièce inaccessible ; annulation | Testé |
| Isolation multi-projets, accès révoqué, noms malveillants, formules Excel, zip-slip | Testé |
| Android / Huawei réels, réseau coupé réel, stockage plein réel, quota réel | **Non testé** |
| Firebase émulateur (règles) | **Non testé** (inchangées) |
| Anciens exports (ZIP historique, PDF/CSV) | Inchangés ; test d'attendus mis à jour pour la catégorie « Implantation » |

## Limites
Voir `docs/KNOWN_ISSUES.md` (section Quality Export Center).
