# Quality Pro — pièces documentaires et dossiers qualité (1.0.379, candidate)

Intégré aux tableaux historiques de Suivi technique (Réception ferraillage / Bétonnage). Aucune donnée existante n'est migrée ni supprimée :
les nouveaux champs d'une ligne sont facultatifs (`ctl`, `ctlHist`, `stHist`, `report`, `reserve`) ; les pièces gardent leurs anciens champs
(`photoIds`, `anomIds`, `retourIds`, `croquisId`, `topoFiles`, `laboFiles`, `listingFiles`).

## Ce qui a été ajouté
- `www/js/qzip.js` : ZIP réel sans compression (octets d'origine), ZIP64, CRC-32 et SHA-256 par tranches de 1 Mo, noms sûrs, collisions gérées,
  annulation, bordereau CSV, manifeste JSON, liste des pièces manquantes.
- `www/js/qdossier.js` : états de pièce, collecte, bordereau XLSX (fflate + GenUI existant), synthèse PDF (jsPDF existant), PDF compilé (pdf-lib existant),
  scan multipage (moteur `scanDocuments` existant → PDF), gestionnaire de pièces d'une cellule, générateur de dossier.
- `www/js/fsmeter.js` : compteur passif des lectures / écritures / écouteurs / refus « quota » Firestore (affiché dans Réglages › Synchronisation).
- `reception.js` : cellules photo / croquis / fiches / listing cliquables, statut en icône avec sélecteur, anneau de complétude, colonnes
  (masquage, largeur), colonnes Zone · NIV · Ouvrage figées, plein écran, entrée « Dossier qualité ».

## Règles de validation documentaire
absent → à contrôler (pièce importée) → complet (coche verte) **uniquement** après contrôle par une personne ayant le niveau « Valider » du module
Suivi technique. Ajouter, remplacer ou supprimer une pièce invalide le contrôle. États : absent · à contrôler · complet · non conforme · N/A.
Chaque contrôle est tracé (auteur, date, motif). Le SHA-256 de l'original est enregistré à l'import et comparé à l'export (« ALTÉRÉ » signalé).

## Dossier qualité
Arborescence : `Projet / Zone / Niveau / Ouvrage / Étape technique / Catégorie / Z01_RDC_P104_FicheTopo_20261210_R01.pdf`.
Contenu : originaux, `00_Manifeste.json` (SHA-256), `00_Bordereau.csv` + `.xlsx`, `00_Synthese.pdf`, `00_Dossier_compile.pdf` (option),
`00_Pieces_manquantes.csv`. Jamais de faux justificatif : absent / libéré vers Drive / altéré = signalé.
Modes : complet, pièces seules, photos et croquis seuls, catégories choisies ; périmètre : projet, tableau, ouvrages choisis, zone, niveau, lot, période ; option « un ZIP par zone ».
Livraison : Android = fichier écrit par tranches de 1,5 Mo dans le cache puis feuille de partage Android (Enregistrer dans Fichiers / Drive / WhatsApp…) ; navigateur = téléchargement.

## Tests (voir CI)
`ci/qzip.test.mjs` (ZIP/ZIP64 relus par Python et `unzip`, 6 000 pièces), `ci/qdossier-ui.test.mjs` (Chromium : import PDF + photo réels, octets identiques,
téléchargement individuel et groupé, contrôle, invalidation, dossier complet, partage Android simulé en tranches, redémarrage, statut, colonnes, captures `ci-out/qd/`),
`ci/reception-docs.test.mjs`, `ci/fsmeter.test.mjs`.

## Limites connues
- Rien n'est validé sur un téléphone ou une tablette réels (Huawei) : le partage Android est testé avec un plugin simulé ; à vérifier sur appareil.
- Le contrôle (droit « Valider ») est appliqué côté application, comme les autres modules ; les règles Firestore n'ont pas été modifiées.
- Pas encore : déplacement et ajout de colonnes personnalisées (masquage et largeur : oui) ; annotations non destructives des photos ; révisions nommées
  (le rang d'import `rev` est enregistré, l'écran de révisions reste à faire) ; zoom dédié (aperçu existant de l'application) ; import Excel du tableau.
- Les pièces restent sur le téléphone (IndexedDB) ; leur synchronisation dépend du circuit existant (Drive) et n'a pas été modifiée.
- Quota Firestore : le blocage de reprise existait déjà (15 → 30 → 60 min) ; ajout d'un jitter ±15 %, du compteur d'usage et d'un bandeau qui ne recouvre plus le bouton +.
  Les vrais chiffres de production ne peuvent pas être mesurés depuis ici : relever le compteur après une journée d'usage.
