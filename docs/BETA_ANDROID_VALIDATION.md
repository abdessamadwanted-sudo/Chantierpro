# Recette Android de la bêta privée SiteTeam

Cette recette s’exécute sur deux appareils Android dédiés, avec des documents et comptes fictifs dans le même projet Firebase de recette. Noter les modèles, versions d’Android et de WebView, le commit candidat, l’empreinte de l’APK et la révision des règles. Préparer un Super Admin de recette, un administrateur, un membre à droits limités et un compte d’une autre organisation.

## Préparation

1. Vérifier `sha256sum -c SHA256SUMS` et la signature avec `apksigner verify --print-certs SiteTeam.apk`. Comparer l’empreinte au fichier `certs.txt`.
2. Vérifier les configurations Firebase et Drive avant toute connexion. Le candidat de référence conserve la configuration de compilation du dépôt. La recette connectée exige un paquet configuré pour le projet de recette, ses règles et un Drive fictif.
3. Sur un téléphone de recette, partir d’une installation de référence contenant un projet témoin, un PDF, une photo, un élément métier et un projet ModelCore. Exporter la sauvegarde et relever les identifiants témoins et les tailles de fichiers. Installer le candidat par `adb install -r SiteTeam.apk`. Contrôler que les données locales et l’identité sont toujours présentes.
4. Sur le second téléphone, démarrer avec une installation vierge ou un profil Android dédié. Utiliser l’APK de même commit et la même révision Firebase que sur le premier.

## Cycles à valider

| Cas | Manipulation | Résultat attendu |
| --- | --- | --- |
| Migration et UID | Fermer et rouvrir après installation, se reconnecter et récupérer le compte de recette | Même UID et même espace personnel, données témoins présentes |
| Permissions et espaces | Connecter successivement l’administrateur, le membre limité puis le compte d’une autre organisation sur le même appareil | Accès selon rôle, projet et espace, blocage côté serveur hors périmètre, aucun projet du compte précédent dans l’accueil |
| Codes et Pack Manager | Émettre un code réservé et limité à un usage, tester compte destinataire et autre compte, lancer deux activations simultanées | Une activation confirmée au maximum, activation et consommation concordantes, aucune mutation du mauvais espace |
| Expiration et révocation | Essayer un code expiré et un code révoqué, retirer l’accès d’un membre connecté puis le faire se reconnecter | Codes refusés, refus des lectures et écritures protégées dès que le serveur est joignable |
| Drive et Cloud | Charger puis remplacer un fichier sur A pendant que B le télécharge. Refaire avec une suppression, en inversant A et B | Référence distante et fichier local correspondent à la révision retenue, aucun fichier supprimé ne réapparaît |
| Hors ligne et interruption | Couper le réseau pendant l’envoi et pendant la réception, fermer le processus, rouvrir puis rétablir le réseau | Les modifications locales subsistent, la reprise converge sans doublon, l’espace affiché correspond au compte |
| Restauration | Exporter le ZIP sur A, importer sur B. Vérifier projet, éléments métier, fichiers et hashes. Réessayer avec une archive tronquée dans un profil contenant une copie du projet | L’archive valide restaure les témoins. L’archive tronquée conserve le projet local |
| Périphériques | Refuser puis autoriser caméra et micro. Tester import de fichier, partage vers SiteTeam et mise en arrière-plan | Gestion du refus lisible, reprise après autorisation, aucune perte de document |
| PDF A0 et stockage | Ouvrir un A0 vectoriel et un A0 scanné fictifs, faire un zoom, fermer et répéter trois fois. Capturer `adb shell dumpsys meminfo com.siteteam.app` au repos, à l’ouverture et après fermeture | Aucun arrêt ni zone blanche durable. Conserver les mesures PSS, les tailles IndexedDB et le modèle du téléphone |
| OTA et repli | Sur l’environnement de recette uniquement, servir le manifeste et le ZIP associés à l’empreinte native de l’APK. Tester une mise à jour visible puis un paquet témoin qui n’atteint aucun écran | La première version persiste. Le paquet en échec est signalé après 25 s et le lancement suivant récupère une version utilisable avec données intactes |

## OTA en environnement isolé

Le code natif WorkManager a changé. Installer la v1.0.351-rc.5 par APK pour tester la migration depuis v1.0.350. Le suffixe de recette désactive le chemin de recherche des mises à jour publiques. Le ZIP fourni a la même empreinte native que l’APK candidat.

Préparer ensuite, sur une branche de recette, deux bundles web de versions distinctes partageant cette partie native et pointant tous deux vers Firebase de recette. Activer le débogage WebView sur l’APK de recette uniquement. Héberger les fichiers `ota.json` et `www.zip` sur un serveur HTTPS de recette accessible aux téléphones. Depuis le WebView de recette, appeler le chemin `otaInstall` avec le manifeste et l’archive de ce serveur, en fournissant la taille exacte de `www.zip`. Relever `WebView.getServerBasePath()` avant et après la relance.

Pour le repli, garder le dernier APK de recette et exporter une copie des témoins. Construire un ZIP de test qui charge le garde OTA de `index.html` sans atteindre d’écran fonctionnel et conserver une entrée de manifeste cohérente. Vérifier l’arrêt à 25 s, la réouverture et les données témoins. Le téléphone doit être dédié et les configurations publiques bloquées durant la recette connectée.

Pour chaque cas, consigner résultat, appareil, rôle, heure, révision, état du réseau et égalité des fichiers. Retirer codes et identifiants sensibles des traces. La recette exige zéro perte de données, zéro accès hors périmètre et zéro défaut critique ouvert. Après la recette, le contrôle des règles déployées et du budget précède toute décision d’inviter cinq collègues.
