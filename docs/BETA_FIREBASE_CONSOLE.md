# SiteTeam — Validation Firebase et Android avant la bêta privée

Référence d’audit : branche `siteteam` après fusion de la PR #368, commit `b708aa7e57090a31c24f23fde744ca04f3cdc406`. Le candidat `v1.0.351-rc.6` existe dans le [run 46292370425](https://github.com/abdessamadwanted-sudo/Chantierpro/actions/runs/46292370425). Il précède la fusion et utilise la configuration standard. Pour une recette connectée, générer un paquet avec le profil de recette exclusivement.

## Conclusions des sept documents

| Document Claude | Constat sur la branche de référence |
| --- | --- |
| FIREBASE_AUDIT | La PR #368 est fusionnée. Le candidat annoncé manquant est disponible. L’exposition du Drive collectif est confirmée dans le code de référence. La révision actuellement déployée dans Firebase reste à relever dans la Console. |
| FIREBASE_ARCHITECTURE | Team et Super Admin utilisent la configuration Team, le module Licences initialise une seconde application Firebase vers le même projet. Chantier partage ce projet. Conserver les chemins `licences` et `suivi`. |
| AUTH_PERMISSIONS_PACKS | L’activation Pack associe consommation, utilisateur et espace dans un même lot Firestore. Les codes bêta exigent un email vérifié. Les droits et la révocation dépendent des règles et chemins concernés. L’administration serveur reste liée à une adresse codée en dur. |
| FIREBASE_STAGING_GUIDE | La préparation de recette crée une copie avec un autre ID Android, une autre origine WebView et deux configurations Firebase raccordées au même projet de recette. Google Drive, Apps Script et OTA restent désactivés dans cette variante. Le pont Android de recette n’expose pas les méthodes d’autorisation Google Drive. |
| BETA_READINESS_REPORT | Les tests sur émulateur et Chromium couvrent les refus, la synchronisation et la restauration. Les limites réelles, la reprise sur Android et la vérification des endpoints historiques restent des critères de décision. |
| firestore.rules | La copie de Claude précède notamment les protections Pack atomiques et les mises à jour des droits sur les objets. Utiliser le fichier régénéré à partir de `team.js`. |
| storage.rules | La copie de Claude est identique, après suppression des espaces de bord, aux règles du commit de référence. Cela ne confirme pas leur déploiement. |

## 1. Relever l’état de production en lecture seule

1. Dans Firebase Console, ouvrir le projet actuellement utilisé par SiteTeam et Chantier. Dans **Paramètres du projet → Général**, relever l’ID projet. Dans **Utilisateurs et autorisations**, relever les propriétaires et les comptes techniques.
2. Ouvrir **Firestore Database → Règles**, copier la version active dans un dossier privé et relever sa date. Faire de même dans **Storage → Règles** pour le bucket actif. Comparer aux fichiers `docs/firebase/*.rules` du commit candidat. Si un écart concerne aussi Chantier, le consigner avant toute publication. Conserver l’état précédent pour restauration. Cette étape se fait intégralement en lecture seule.
3. Ouvrir **Authentication → Mode de connexion** et relever les fournisseurs activés, puis **Authentication → Utilisateurs** pour identifier l’UID de l’administrateur autorisé. Ne consigner aucun email personnel, jeton ou code dans l’issue.
4. Ouvrir **Firestore Database → Utilisation**, **Storage → Utilisation** et **Utilisation et facturation**. Relever le plan, les lectures/écritures, le stockage, le trafic et le budget. Dans Google Cloud Console, vérifier **IAM et administration → Quotas et limites système**, **Facturation → Budgets et alertes**, puis les rapports du projet. Les alertes de budget signalent la dépense. Prévoir des seuils d’alerte et examiner une montée en charge sur données fictives avant d’inviter des utilisateurs. Le plafond Storage par objet des règles (moins de 50 Mio sur les fichiers de projet) et les limites Packs de l’application se contrôlent séparément.

## 2. Préparer le projet de recette

1. Dans Firebase Console, cliquer sur **Ajouter un projet**. Choisir un identifiant inédit `siteteam-staging-…`. Laisser Analytics désactivé si inutile. Choisir la région approuvée pour Firestore et Storage et vérifier le plan requis par Storage. Ne copier aucune donnée de production.
2. Dans **Paramètres du projet → Général → Vos applications → Ajouter une application → Web**, donner le nom « SiteTeam Recette ». Récupérer les six champs SDK de l’application Web et les placer dans un fichier local au format `ci/fixtures/staging-firebase.json`. Remplacer l’adresse fictive d’administration par une adresse de test contrôlée et distincte. Ce fichier contient uniquement les paramètres publics du SDK et l’adresse de test. Aucun compte de service ni mot de passe.
3. Dans **Authentication → Commencer → Mode de connexion**, activer **Adresse e-mail/Mot de passe**. Créer des comptes fictifs pour l’administration, les responsables, les membres, les partenaires et une seconde organisation. Vérifier les emails nécessaires aux codes bêta.
4. Dans **Firestore Database → Créer une base**, choisir le mode production initial. Dans **Storage → Commencer**, créer le bucket de recette prévu et accepter l’autorisation de lecture Firestore pour le service Storage si Firebase la demande. Confirmer que l’ID du projet affiché est celui de recette.
5. Préparer la copie de compilation comme ci-dessous. Dans **Firestore Database → Règles**, coller le fichier généré `docs/firebase/firestore.rules` de cette copie puis cliquer **Publier**. Répéter dans **Storage → Règles** avec `docs/firebase/storage.rules`. Relever les révisions et vérifier que l’adresse d’administration dans les règles est exclusivement celle de recette. Créer ensuite les espaces et projets fictifs dans l’application. Les règles de production font l’objet d’une validation distincte.

## 3. Construire et tester la variante Android

Development utilise les émulateurs locaux et les données générées des tests. Staging utilise le projet dédié et une distribution APK privée. Production conserve son application, son origine, son projet Firebase partagé avec Chantier et son circuit de livraison officiel. Le script de recette transforme seulement une copie de build. L’application Android officielle conserve son identifiant, le nom de base IndexedDB et son mécanisme de repli OTA.

Depuis le commit contenant le script, préparer un dossier vide distinct. Suivre les prérequis SDK de [BUILD_INSTRUCTIONS.md](BUILD_INSTRUCTIONS.md).

```bash
git archive HEAD | tar -x -C /chemin/vers/copie-recette
node ci/prepare-staging.mjs /chemin/vers/profil-recette.json /chemin/vers/copie-recette
cd /chemin/vers/copie-recette
npm install --no-audit --no-fund
npm run copy-libs
node ci/rules.mjs
npx cap add android
npx cap sync android
cd android
./gradlew assembleDebug
```

Pour une recette complète des périphériques, appliquer aussi les permissions caméra et audio illustrées dans le workflow APK Recette. Vérifier le paquet `com.siteteam.app.staging`, le certificat et le SHA-256 avec les outils SDK. L’artefact CI au profil fictif sert à vérifier le paquet, le démarrage et la coexistence. Pour les tests connectés, utiliser un APK construit avec le projet réel de recette et des comptes fictifs. Les deux appareils doivent recevoir le même APK. Avec une clé debug différente entre deux builds, Android exige une signature compatible ou une réinstallation. Exporter les données de recette avant tout changement de certificat.

Suivre [BETA_ANDROID_VALIDATION.md](BETA_ANDROID_VALIDATION.md) sur deux téléphones, en utilisant l’ID de recette pour `adb`. Vérifier d’abord la coexistence avec le paquet officiel, l’absence des données officielles dans la recette, et l’absence de trafic de recette vers Firebase de production, Drive et les canaux OTA publics. Le circuit de recette initial distribue l’APK seulement. Un essai OTA ultérieur exige un manifeste, un ZIP, une provenance et un hébergement isolés, liés à l’empreinte native de la variante. Vérifier le repli après 25 secondes avant d’activer un éventuel canal OTA de recette.

## 4. Fermer le Drive collectif historique avant la bêta

1. Faire l’inventaire des déploiements Apps Script collectifs, propriétaires et dossiers associés. Distinguer les déploiements de SiteTeam, les imports explicites et les déploiements encore utilisés par Chantier. Exporter depuis le compte Google propriétaire les fichiers distants qui n’existent plus sur les appareils. Vérifier quelques tailles et empreintes, puis vérifier une restauration fictive.
2. La correction candidate coupe la consommation des anciens réglages côté SiteTeam et interdit l’accès client au document Drive collectif dès déploiement de ses règles Firestore. Les anciens réglages et fichiers restent en place. La coupure côté Firebase ne révoque pas les accès déjà mémorisés à un déploiement Apps Script.
3. Après validation du périmètre, ouvrir chaque projet Apps Script SiteTeam concerné avec le compte propriétaire. Aller à **Déployer → Gérer les déploiements → sélectionner l’ancien déploiement Web → Archiver**. Révoquer ou faire tourner le secret partagé par la procédure du propriétaire. Vérifier depuis un ancien APK de test que l’accès collectif est refusé et qu’une installation Chantier témoin fonctionne toujours. Si un déploiement est partagé, isoler d’abord Chantier et faire valider sa reprise avant fermeture. Tout endpoint collectif encore opérationnel bloque la bêta.
4. Le futur Drive d’équipe exige un serveur qui vérifie un jeton Firebase et sa révocation. Sur chaque opération, vérifier l’utilisateur actif, l’organisation, l’espace, l’expiration, le projet et les droits sur l’objet. Résoudre le dossier et l’objet côté serveur, puis exécuter l’action autorisée avec des identifiants Google hébergés côté serveur et limités aux dossiers dédiés. Refuser par défaut, borner débit et tailles, et journaliser la décision sans jetons ni codes. Tester au minimum les refus inter-organisations, les opérations hors rôle, les objets d’un autre projet et les membres révoqués. Le Drive individuel historique relève des droits Google de son titulaire. La recette initiale s’appuie sur Firebase Storage et les archives locales.

## 5. Administration, révocation et signature

- Sécuriser l’identité Google propriétaire et l’accès GitHub avec le second facteur, une récupération hors ligne et un second compte IAM habilité par le propriétaire. Dans la recette, vérifier la récupération Auth et la reconnexion au même UID. Prévoir une évolution des règles vers des UID ou des claims serveur et un accès de secours contrôlé. La règle d’administration historique est liée à une adresse. Conserver la compatibilité de Chantier lors de tout changement sur un projet partagé.
- En recette, depuis **Authentication → Utilisateurs**, désactiver un compte de test. Faire révoquer ses sessions par Firebase Admin SDK depuis un environnement autorisé. Vérifier trois cas distincts sur les appareils : session déjà ouverte, jeton renouvelé et reconnexion. Tester aussi le blocage d’organisation, l’expiration d’adhésion et la révocation des codes. Les tokens en cache, les données hors ligne et les règles historiques exigent une validation par chemin. Un compte supprimé puis recréé reçoit un nouvel UID. Préserver les références avec une procédure administrateur contrôlée.
- L’ancien certificat debug sert à la continuité des installations historiques. Utiliser une clé privée de distribution pour les futurs APK, ou Play App Signing avec clé d’envoi indépendante pour les AAB. Restreindre l’accès aux secrets à un environnement de build approuvé. Publier une empreinte et un checksum seulement après validation. Tester la mise à jour à données constantes sur chaque version Android cible avec les signatures réelles et leur chaîne de rotation prise en charge. Si elle est impossible, valider un export et une restauration avec un nouveau paquet avant toute annonce. Ne signer aucun nouveau lot de production tant que le propriétaire n’a pas validé cette migration.

La décision de bêta exige une CI verte, la confirmation des règles effectivement actives, la fermeture des endpoints collectifs concernés, une recette Android à deux appareils sans accès croisé ni perte de données, la validation des quotas et la récupération administrateur. La publication suit une décision séparée.
