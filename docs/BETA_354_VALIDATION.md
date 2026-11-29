# Préparation de la recette privée SiteTeam

## Storage partagé

Firebase Storage limite une évaluation à deux documents Firestore. Les règles présentes peuvent en lire davantage, notamment pour un partenaire. La [limite Firebase](https://firebase.google.com/docs/storage/security/rules-conditions#enhance_with_cloud_firestore) s’applique même quand l’émulateur accepte le scénario. Conserver les règles de production en lecture seule. Le build de recette livré ferme toutes les opérations Storage dans ses règles générées et désactive le partage de fichiers dans l’application. Firestore, la base locale et les archives locales restent disponibles.

Le [service de transfert Firebase](../services/storage-transfer/README.md) applique ces contrôles pour la recette. Il vérifie les permissions avant de transférer sur un bucket privé avec une identité de service limitée aux objets SiteTeam. Lire les données d’autorisation dans une même transaction ou un instantané cohérent. Appliquer pour chaque lecture, envoi, modification ou suppression le blocage du compte, les échéances et états des espaces, le rôle, l’affectation au projet, le statut partenaire et le niveau de permission. Résoudre le chemin côté serveur avec les identifiants du projet. Conserver le refus par défaut et contrôler aussi les requêtes tardives, concurrentes ou répétées. Le client ne reçoit aucun lien permanent donnant accès au fichier. Conserver les opérations atomiques et la limite de taille, vérifier les transferts proches de 50 Mio, la révocation concurrente et le traitement des liens déjà émis. Valider séparément les accès du compte de service et l’accès direct refusé. Une projection de droits dans deux documents reste envisageable si la mise à jour et la révocation sont atomiques avec chaque mutation d’autorisation. La propagation asynchrone laisse une fenêtre d’accès et ne suffit pas.

## Sauvegarder et migrer Drive

1. Côté propriétaire, inventorier projet, organisation, dossier, identifiant Drive, taille, révision et emplacement local. Séparer les éléments Google natifs des binaires et les fichiers disponibles uniquement à distance. Consigner les erreurs et les doublons sans enregistrer les URL ou clés d’accès.
2. Geler les écritures sur le lot à migrer. Exporter depuis l’identité Google propriétaire vers un espace chiffré à accès limité. Pour les documents Google natifs, garder les originaux et exporter un format relisible. Garder deux copies et un inventaire daté. Vérifier comptages, tailles et SHA-256 des exportations binaires, puis ouvrir des échantillons.
3. Tester le processus sur données fictives. Utiliser un dossier de destination privé distinct par organisation. Copier avec un journal de correspondance source/destination et contrôler l’appartenance de chaque objet au bon projet avant de remplacer les références. Reprendre une migration sur les entrées non confirmées et contrôler les doublons. Empêcher une ancienne référence de réactiver un accès après révocation.
4. Vérifier l’ouverture et la restauration depuis deux comptes autorisés et le refus depuis une organisation extérieure. Garder les anciens dossiers intacts pendant la période de validation. En cas d’écart, revenir aux références sauvegardées via le compte propriétaire et garder les déploiements collectifs fermés.

## Révoquer les anciens Apps Script

1. Dans chaque projet Apps Script, ouvrir **Déployer → Gérer les déploiements** et classer chaque version web sous SiteTeam, Chantier, ou usage partagé à confirmer. Relever son propriétaire et les versions d’APK qui l’utilisent.
2. Faire un test témoin Chantier avant toute modification. Si un déploiement ou une clé sert aux deux applications, sortir SiteTeam de ce déploiement ou migrer Chantier sur un déploiement réservé, puis valider séparément la reprise de Chantier. Ne pas retirer une autorisation de compte Google partagée globalement.
3. Après récupération des fichiers, archiver tous les déploiements web historiques propres à SiteTeam depuis le compte propriétaire. Révoquer ou renouveler les clés restantes et identifier les anciennes versions encore actives. Vérifier qu’un ancien client SiteTeam fictif échoue, tandis que le témoin Chantier fonctionne toujours. En cas d’incident Chantier, revenir à son déploiement dédié et escalader au propriétaire.

## Migrer la signature Android

Comparer les certificats existants sur appareils et l’APK source avec `apksigner verify --print-certs`. Créer une clé privée sous contrôle du propriétaire. Pour Play, séparer clé de signature et clé d’envoi, avec récupération, droits minimaux et procédure d’approbation. Pour distribution privée, conserver une copie chiffrée hors ligne et signer sur un runner protégé, puis associer l’empreinte, le SHA-256 et le commit à chaque APK. La clé historique exposée ne constitue pas une preuve de provenance.

Sur appareils témoins, sauvegarder les projets et fichiers, vérifier les empreintes, puis tester la mise à jour avec une chaîne de rotation compatible sur chaque version Android visée. Si la chaîne est impossible ou incompatible, préparer un paquet distinct sous contrôle du propriétaire, installer côte à côte et valider export, import et identité au même UID avant tout retrait de l’ancien. Conserver une copie installable de référence et vérifier la restauration. Tester aussi refus d’un APK mal signé et refus d’un downgrade. Documenter le parcours retenu et les versions Android testées. Aucun changement de signature officielle tant que cette recette n’est pas validée.

## Firebase Console pour le propriétaire

1. **Production, lecture seule**. Ouvrir Firestore **Règles → Historique**, puis Storage **Règles**. Sauvegarder versions et dates et vérifier la présence des chemins Chantier `licences` et `suivi`. Relever **Utilisation et facturation** et les alertes du projet.
2. **Recette**. Créer un projet `siteteam-staging-…` indépendant. Activer **Authentication → Fournisseurs → E-mail/Mot de passe** et créer plusieurs comptes fictifs. Dans **Paramètres du projet → Vos applications**, créer une appli Web et récupérer ses paramètres SDK publics. Utiliser la procédure [Firebase complète](BETA_FIREBASE_CONSOLE.md) pour générer la copie de build.
3. **Règles de recette**. Sur ce projet uniquement, créer Firestore et le bucket, puis coller les deux fichiers générés. Les règles Storage de ce candidat ferment le bucket. Relever les versions et vérifier que la Console affiche bien le projet de recette avant tout clic sur **Publier**. En production, la publication nécessitera une validation séparée.
4. **Super Admin**. Vérifier l’accès de secours IAM, la récupération Auth du même UID et le journal des actions. Tester séparément le blocage du compte, la révocation des sessions, l’expiration des droits et la reconnexion. Mesurer le volume et les coûts sur les comptes fictifs.

## Android, restauration et repli OTA

Utiliser deux appareils et le même APK vérifié, puis noter modèle, version Android et WebView, commit, empreinte APK, versions des règles et profils testés. Garder l’installation de référence séparée. Exécuter [la matrice Android](BETA_ANDROID_VALIDATION.md) avec des fichiers fictifs et contrôler les opérations négatives aussi. Préparer une archive valide avec un inventaire d’identifiants et de hashes, une archive tronquée et une base contenant des modifications locales. Vérifier la restauration dans un profil vierge, après interruption et en présence de données déjà locales. Contrôler le contenu restauré et la conservation de la base en cas d’erreur. Ne consigner aucun jeton ni code.

Le candidat garde l’OTA désactivé. Préparer ultérieurement une variante de recette sur un hôte dédié, sans repli sur le canal public, avec un APK de référence et un ZIP web liés à la même empreinte native. Tester une mise à jour réussie, un ZIP corrompu, une empreinte native incorrecte, une coupure pendant téléchargement et un paquet qui n’affiche aucun écran. Vérifier le repli automatique après 25 secondes, la persistance de la base locale et le démarrage au lancement suivant. Garder à disposition l’APK de secours signé avec le même certificat et un numéro de version acceptable pour Android, ainsi qu’une sauvegarde vérifiée.

## Tableau de suivi #354

| Critère | État et preuve restante |
| --- | --- |
| #353, uploads concurrents, références, cache et tombstones | Correctifs intégrés précédemment. Suite locale sur l’arbre #369–#370 et parcours à deux appareils requis pour preuve terrain. |
| Audit #350, F2–F5 | Relever dans la recette les preuves par scénario. Garder ouvert tout cas non couvert et toute régression. |
| Hors ligne, interruption et changement d’espace | Vérifier en alternant deux appareils et deux identités, avec interruption pendant transfert. |
| Sauvegarde, restauration, migration et OTA | IndexedDB et ZIP testés en navigateur. Éprouver les archives historiques, la migration de signature et le repli OTA sur appareils. |
| RAM, A0, Firebase et IndexedDB | Mesurer PSS Android, taille des bases, activité Firestore/Storage et quotas sur des données fictives. |
| Inscription, identité durable, espace personnel et entreprise | Rejouer création et reconnexion au même UID, changement de compte et cache partagé sur appareils. |
| Super Admin, Pack Manager et journal | Tester récupération, révocation effective, journal et droits. Contrôler code nominatif, usage unique, expiration, pack, service et consommation atomique. |
| Isolation et accès négatifs | Rejouer comptes bloqués, opérations hors rôle, inter-organisations, partenaire expiré et session déjà ouverte. |
| Comparaison règles actives et compatibilité Chantier | Relevé Console et test témoin Chantier à faire par le propriétaire. |
| Drive historique | Sauvegarde, correspondance des fichiers et archivage par propriétaire des scripts à faire. |
| Storage et révocation de liens | Fermé dans le candidat. Corriger l’architecture, valider accès positifs et négatifs sur le vrai bucket et traiter les liens déjà émis. |
| Charge et budget | Tester 5 utilisateurs fictifs, puis 20/50/100 par paliers après validation du précédent. Mesurer erreurs, latence, utilisation et coût. |
| Distribution privée, signature et OTA | Valider la clé privée et le parcours de migration. Aucun APK officiel déployé. |
| Validation finale | CI technique verte, zéro perte et zéro défaut critique connu, serveur validé, restauration et terrain réussis, décision explicite du propriétaire avant cinq invitations. Phase 2 ensuite. |


Une fusion autorisée dont le titre contient `[recette interne]` lance la suite technique et l’APK de contrôle depuis le SHA intégré. Le travail de publication Pages est alors ignoré. Conserver l’artefact et son fichier `SOURCE_COMMIT` avec les résultats de tests.
