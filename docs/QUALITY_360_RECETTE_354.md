# Quality 360° · Recette isolée #354

La [recette #354](https://github.com/abdessamadwanted-sudo/Chantierpro/issues/354) reste ouverte. Ce protocole complète les [étapes Firebase Console](BETA_FIREBASE_CONSOLE.md), la [matrice Android](BETA_ANDROID_VALIDATION.md) et le [plan de restauration](BETA_354_VALIDATION.md). Utiliser deux appareils, des données synthétiques et des comptes fictifs. Relever chaque résultat avec date, modèle, Android, WebView, SHA, versions de règles, révision Cloud Run et identifiant du scénario. Retirer jetons, URL de transfert et identifiants sensibles des captures.

## 1. Installer et identifier l’artefact

Télécharger `SiteTeam-staging-profil-fictif` dans **Actions → APK SiteTeam Recette**. Vérifier `sha256sum -c SHA256SUMS`, `aapt2 dump packagename SiteTeam-staging.apk` (`com.siteteam.app.staging`) et `apksigner verify --print-certs SiteTeam-staging.apk`. Associer le commit de `SOURCE_COMMIT` au run de tests. L’APK CI utilise un profil fictif et une signature de recette. Il valide l’installation isolée et le démarrage. Poursuivre les parcours en ligne uniquement avec la copie configurée pour la recette réelle.

## 2. Brancher la recette réelle, accès propriétaire

1. Dans Firebase Console, ouvrir un projet isolé `siteteam-staging-…`. Créer Auth email/mot de passe, Firestore et un bucket privé. Enregistrer l’application Web de recette. Préparer localement le profil public pour `ci/prepare-staging.mjs`, avec le compte fictif d’administration et l’origine HTTPS du Cloud Run de recette.
2. Dans un checkout jetable du même SHA, appliquer le profil avec `node ci/prepare-staging.mjs <profil-local> <copie>`. Générer les règles avec `node ci/rules.mjs` dans la copie. Dans le seul projet Staging, appliquer les règles Firestore générées et vérifier que le Storage direct reste fermé. Vérifier que le profil, les permissions IAM et les endpoints n’utilisent aucun projet Chantier ou SiteTeam de production.
3. Suivre le [guide Cloud Run](../services/storage-transfer/README.md). Utiliser une identité de service dédiée, limitée aux lectures d’autorisation et aux objets du bucket Staging. Restreindre les origines au client Staging, configurer Auth et contrôler les journaux sans données sensibles. Enregistrer la révision et réaliser le build du même commit avec ce profil. Garder Drive collectif et OTA public hors du circuit de recette.

## 3. Cas à exécuter sur deux appareils

| Test | Preuve attendue |
| --- | --- |
| A et B, deux organisations et deux projets ; techniciens avec zones distinctes ; direction et bureau | Console, historiques et droits reproduisent la matrice fictive. Les résultats ne contiennent que les zones et références de l’identité active. Les fiches d’équipe restent limitées au service du pack. |
| Désaffecter une zone, retirer la délégation et un module, bloquer un compte, changer d’organisation avec écrans ouverts | Nouvelle lecture refusée ou mise à jour sans la donnée retirée. L’ancien espace ne réapparaît pas au retour en ligne ou après changement de compte. |
| Cloud Run avec token Firebase de recette | Lecture, transfert et suppression autorisés avec bon compte, projet et module. Contrôler l’objet final, taille et SHA-256. Refus sans token, après révocation, hors projet et hors organisation. Vérifier qu’un ancien transfert préparé ne reste pas utilisable après révocation. L’accès Storage direct doit être refusé. |
| Android, fichiers et usages historiques | Installer à côté de SiteTeam officiel. Tester permissions Android, PDF multipage, pincement, repères SVG, photo, export, réception ferraillage, suivi bétonnage et décoffrage. Exécuter une modification hors ligne, resynchroniser sur le second appareil, puis vérifier conflit et intégrité. |
| Sauvegarde et restauration | Comparer identifiants et hashes avant et après restauration. Rejouer archive tronquée, interruption et données locales déjà présentes. Tester le retour à l’APK de référence de recette avec une sauvegarde vérifiée. |
| OTA | Conserver le canal public intact. Pour la recette OTA, utiliser le protocole de [repli dédié](BETA_354_VALIDATION.md#android-restauration-et-repli-ota) avec APK, ZIP et serveur isolés. Vérifier refus sur signature, version ou empreinte incompatibles et la conservation IndexedDB. |
| Compatibilité Chantier et validation | Le propriétaire compare les règles actives en lecture seule et exécute le témoin Chantier. Clore la recette après preuves et décision du propriétaire. |

Le pack graphique à venir devra rejouer la matrice de révocation et les tests d’affichage vide, hors ligne et indisponible. La candidate d’adaptateurs s’exécute dans la suite navigateur avec un composant de test.
