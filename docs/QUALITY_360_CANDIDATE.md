# Quality 360° Enterprise · candidate de convergence

Base siteteam cd39081a13be3e8aa8555b5c256cec73fc7c80f0. Branche agent/quality-360-candidate. Le SHA affiché sur la PR est la référence de recette.

## Provenance

| Source | Reprise |
| --- | --- |
| #375 · 575e70312229bc0be619a0243dad672cdd51aa45 | Espaces nominatifs, délégations, suivis privés, tests, accès serveur et présentation déjà présente dans la PR. |
| #377 · 1a8cf1d40e77076acce1a25e7ac7d1f3d44af9a8 | Blocage Firestore, protection des objets Storage versionnés et rapport d’intégration. Règles et tests appliqués à team.js, puis exports régénérés sur la combinaison. |
| #376 · af9e4559f56edc5e89be7f06b9dc742782022737 | Protection de la capture de pointeur, du zoom à distance nulle et des transformations SVG du visualiseur. Double de PDF.js corrigé, contrôle de fermeture et test navigateur multipage. Refus HTTP attendus vérifiés par leur requête, écran et identité. Les règles de la branche support, son workflow de publication, son numéro de version et les substitutions compatibles 1.0.350 restent dans la PR de maintenance. |

La branche conserve les moteurs, les vues et les données des tableaux historiques dans le périmètre déjà couvert par #375. La vue Quality 360° ne dessine aucun tableau et n’écrit aucune donnée métier. Elle laisse les rubriques, routes historiques, clés de préférences et schémas identiques à ceux de #375. Le cas nominal des tableaux historiques reste exercé dans le parcours navigateur. Le test de convergence contrôle également un vrai pincement Chromium, des matrices SVG finies et la recherche dans un PDF multipage.

## Point d’intégration UI

- www/js/quality-360-route.js expose Quality360Route.register(mount). Sans enregistrement, la route renvoie aux outils du projet et l’entrée est absente.
- Le pack appelle register avec une fonction synchrone. La fonction reçoit root, signal, project, sections et openSection. root est un élément .q360, project un objet figé id/name, sections une liste figée de destinations autorisées. Le pack peut retourner une fonction synchrone de démontage. Ses tâches asynchrones observent signal et leurs résultats tardifs sont abandonnés.
- Ne modifier que les descendants de root. Préfixer chaque règle CSS par .q360. Les écouteurs ajoutés par le pack utilisent signal ou sont libérés par la fonction de retour. Aucun rendu global, changement de section direct, persistance, écriture backend ou accès aux collections privées dans le composant graphique.
- Le routeur porte la section quality360. L’entrée apparaît dans le volet Qualité existant avec un pack enregistré, le vrai plan Enterprise, qualityV3 et svcqual actifs, le projet courant admissible et le droit de section valide. Les partenaires et la simulation de plan ne confèrent aucun accès.
- openSection ouvre un écran existant autorisé, notamment réception, documents, espace personnel, plans et organigramme. Les droits et l’identité sont relus lors de l’action. Quitter la section, revenir à l’accueil, perdre l’accès ou quitter la page interrompt le composant et rend la main au routeur. Ce contrat n’accorde aucun droit serveur.

## Recette #354 sur le SHA candidat

| Ordre | Actions dans l’environnement isolé | Preuve attendue |
| --- | --- | --- |
| 1. Geler la référence | Relever SHA complet, CI, projet Firebase de recette du propriétaire, bucket, comptes fictifs et identité de service. Exporter la révision actuelle des règles. Générer Firestore et règles Storage de recette depuis une copie du SHA candidat, avec le profil contrôlé dans docs/BETA_FIREBASE_CONSOLE.md et ci/prepare-staging.mjs. | Comparaison des règles préparées et réellement publiées dans la console de recette. L’accès Storage direct de recette reste fermé. Aucune donnée ou coordonnée de production dans la recette. |
| 2. Vérifier Firebase | Après autorisation du propriétaire, publier uniquement dans le projet de recette. Activer qualityV3 sur l’organisation fictive et préparer les droits des membres nominatifs, responsables, partenaire et compte hors périmètre. Rejouer les décisions lecture/écriture par projet, zone, service et membre. | Journal synthétique des autorisations, refus, lecture après délégation et refus après révocation. Rejouer la suspension et la modification de la configuration sans utiliser les anciens jetons comme preuve de révocation. |
| 3. Vérifier Cloud Run et le bucket | Déployer le service du même SHA uniquement en recette, identité de service limitée au bucket et à Firestore de recette. Renseigner les origines autorisées et le profil connecté. Vérifier transfert des PV/photos, taille, lecture, suppression d’un objet fictif, expiration, concurrence et refus interservice. Vérifier séparément IAM, CORS, URL historiques et absence de lecture directe. | Révision Cloud Run, résultats des cas autorisés et refusés, preuve que les nouveaux objets restent privés. Utiliser le service authentifié pour dépasser la limite de deux lectures Firestore des règles Storage directes. |
| 4. Android réel | Sur deux téléphones de recette, utiliser le profil approuvé du même SHA. Tester reconnexion, changement de compte et d’espace, offline et reprise, contraste/toucher, pincement et PDF lourd. Rejouer réception, bétonnage, décoffrage, pièce jointe, bureau délégué et suivi privé. Restaurer une archive fictive sur le second appareil. | Versions Android, SHA du paquet, captures fictives et contrôle des données avant/après. L’OTA de maintenance #376 a son protocole séparé. Si l’OTA est ajouté au profil de recette, vérifier empreinte, démarrage et rollback sur le paquet réellement utilisé. |
| 5. Gate | Rapprocher les preuves avec docs/BETA_354_VALIDATION.md, notamment quotas, migration Drive, révocation des accès historiques et signature. | Décision explicite du propriétaire avant ouverture, fusion ou publication. |

La CI ne déploie rien. Les accès Firebase/Cloud Run de recette, les téléphones et l’accord du propriétaire restent nécessaires pour les preuves réelles. Le pack UI est attendu avant de pouvoir valider son rendu et ses actions.
