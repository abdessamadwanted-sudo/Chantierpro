# SiteTeam Development local

Ce circuit utilise IndexedDB, Firebase Emulator et un serveur HTTP sur votre ordinateur. Il ne demande ni forfait Blaze, ni Cloud Run, ni hébergement. Les mises à jour passent par USB avec `adb reverse`. L’ordinateur doit être allumé et accessible pendant la vérification et le téléchargement.

Le paquet Android `com.siteteam.app.development` a son propre bac à sable et sa propre origine WebView. L’application officielle et ses données restent dans `com.siteteam.app`. Un premier APK Development est indispensable. Ensuite, une mise à jour du contenu web réutilise la même installation, la base locale et la clé publique qu’elle contient. Un changement natif ou de clé demande un nouvel APK Development.

Les comptes, organisations et ouvrages de démonstration résident dans le projet émulateur `demo-siteteam-dev`. Le profil force l’utilisation des émulateurs pour Auth, Firestore et le panneau d’administration. Le partage Cloud, le serveur d’attestation, Drive, les scripts collectifs et l’OTA public restent désactivés. L’administration V6 peut être activée dans les données fictives. Le gate [#354](https://github.com/abdessamadwanted-sudo/Chantierpro/issues/354) reste le protocole de validation de la bêta et de la production.

## Préparer la première installation

Prérequis locaux gratuits. Node.js 22, Java 17, Android SDK avec les outils de compilation, `adb`, OpenSSL et Firebase CLI 13. Exécuter les commandes depuis la racine du dépôt. Garder la clé de signature des ZIP hors du dépôt. L’APK contient la clé publique seulement.

```sh
KEY_DIR="$HOME/.siteteam-development"
mkdir -p "$KEY_DIR"
chmod 700 "$KEY_DIR"
# À exécuter une seule fois pour ce canal.
if [ ! -e "$KEY_DIR/ota.pem" ]; then
  (umask 077; openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out "$KEY_DIR/ota.pem")
fi
openssl pkey -in "$KEY_DIR/ota.pem" -pubout -out "$KEY_DIR/ota.pub.pem"

DEV_COPY=$(mktemp -d)
git archive HEAD | tar -x -C "$DEV_COPY"
(cd "$DEV_COPY" && npm install --package-lock-only)
node ci/development/channel.mjs prepare "$DEV_COPY" "$KEY_DIR/ota.pub.pem" 0.0.1
(cd "$DEV_COPY" && npm ci && npm run copy-libs && CI=true npx cap add android)
node ci/development/android.mjs "$DEV_COPY"
(cd "$DEV_COPY" && npx cap sync android && cd android && ./gradlew assembleDebug)
adb install -r "$DEV_COPY/android/app/build/outputs/apk/debug/app-debug.apk"
```

Sur le même ordinateur, ouvrir trois terminaux. Définir `DEV_COPY` et `KEY_DIR` dans les terminaux qui les utilisent, ou remplacer ces variables par leurs chemins.

1. Générer les règles dans cette copie et démarrer les émulateurs.

   ```sh
   cd "$DEV_COPY"
   node ci/rules.mjs
   firebase emulators:start --config ci/firebase.json --only auth,firestore,storage --project demo-siteteam-dev
   ```

2. Depuis le dépôt, charger les données fictives et servir le profil local. Le script de chargement préserve les données déjà saisies pendant la recette.

   ```sh
   FEED="$KEY_DIR/feed"
   mkdir -p "$FEED"
   node ci/development/seed.mjs
   node ci/development/serve.mjs "$DEV_COPY/www" "$FEED"
   ```

3. Brancher le téléphone, autoriser le débogage USB sur ce poste et ouvrir les ports de retour.

   ```sh
   for port in 8080 9099 9199 8766; do adb reverse tcp:$port tcp:$port; done
   ```

Ouvrir **SiteTeam Development** et se connecter avec `site-dev@example.invalid` ou `terrain-dev@example.invalid`. Le mot de passe fictif est `recette-locale-fictive-2026`. Si le projet fictif n’apparaît pas tout de suite, lancer **Synchroniser** pour éviter d’attendre le premier cycle automatique. Pour tester au navigateur, ouvrir `http://127.0.0.1:8766/`. Le navigateur et l’APK partagent les émulateurs, avec deux bases IndexedDB locales distinctes. Pour conserver les émulateurs entre deux sessions, choisir un dossier hors dépôt et ajouter `--import` après le premier export, ainsi que `--export-on-exit` au démarrage.

Le workflow **SiteTeam Development isolé** peut fournir un APK et un feed de contrôle signés avec une clé éphémère. Ils permettent de rejouer une mise à jour de contrôle sur téléphone. Les futures mises à jour personnelles nécessitent l’APK initial construit avec votre propre clé publique.

### Rejouer l’artefact de contrôle sur Android

Le lot de recette reprend la candidate web de la PR [#404](https://github.com/abdessamadwanted-sudo/Chantierpro/pull/404). Extraire l’artefact et exécuter ces commandes depuis sa racine, sur l’ordinateur connecté au téléphone. Le dossier `recette/` contient le profil des émulateurs et les outils locaux.

```sh
sha256sum -c SHA256SUMS
firebase emulators:start --config recette/firebase.json --only auth,firestore,storage --project demo-siteteam-dev
```

Une fois les émulateurs démarrés, lancer les commandes suivantes dans un autre terminal.

```sh
node recette/seed.mjs
adb install -r SiteTeam-Development.apk
for port in 8080 9099 9199 8766; do adb reverse tcp:$port tcp:$port; done
node recette/serve.mjs feed
```

Ouvrir **SiteTeam Development**, se connecter avec le compte fictif, puis lancer **Vérifier maintenant**. Le dossier `feed/` reste associé à l’APK livré dans cet artefact. Le serveur en mode `feed` répond aux requêtes OTA du téléphone. Pour ouvrir aussi l’application dans un navigateur, utiliser la copie `www` préparée localement et fournir ce répertoire comme premier argument de `serve.mjs`.

### Vérifier le repli après un échec de démarrage

1. Terminer l’installation de l’OTA normale **0.0.2**. Fermer et rouvrir SiteTeam Development, vérifier que **0.0.2** est toujours affichée et noter une donnée fictive à retrouver après le test.
2. Arrêter uniquement le serveur `serve.mjs` avec `Ctrl+C`, puis exécuter `node recette/serve.mjs feed-repli` depuis la racine de l’artefact. Laisser les émulateurs et la redirection USB actifs.
3. Dans SiteTeam Development, choisir **Vérifier maintenant**. L’OTA de contrôle **0.0.3** est signée avec la même clé. Sa page de test déclenche la fermeture automatique après 25 secondes. Garder l’application au premier plan pendant l’essai.
4. Rouvrir l’application et vérifier le retour à **0.0.2**, la donnée fictive conservée et le refus de **0.0.3** lors d’une nouvelle vérification. Noter le modèle du téléphone et le résultat. Pour revenir au flux normal, arrêter le serveur puis relancer `node recette/serve.mjs feed`.

## Envoyer une mise à jour

Depuis le dépôt, préparer une nouvelle copie du commit à tester et incrémenter la version web. Utiliser la même clé que pour la première installation.

```sh
NEXT_COPY=$(mktemp -d)
git archive HEAD | tar -x -C "$NEXT_COPY"
cp "$DEV_COPY/package-lock.json" "$NEXT_COPY/package-lock.json"
node ci/development/channel.mjs prepare "$NEXT_COPY" "$KEY_DIR/ota.pub.pem" 0.0.2
(cd "$NEXT_COPY" && npm ci && npm run copy-libs)
node ci/development/channel.mjs bundle "$NEXT_COPY" "$KEY_DIR/ota.pem" "$KEY_DIR/feed"
```

Dans **Réglages → Version de l’application → Vérifier maintenant**, SiteTeam Development lit le manifeste local. Il vérifie la signature P-256, le canal, l’identité Android, l’empreinte native et la version croissante. Il contrôle ensuite le SHA-256 et la taille du ZIP avant toute décompression et limite le contenu extrait. Une interruption avant la bascule laisse la version active. Un paquet qui n’affiche pas d’écran après 25 secondes déclenche la fermeture de l’application et garde le chemin natif précédemment validé. À la réouverture, la version échouée reste écartée. Pour la remplacer, publier une version Development supérieure. Les données IndexedDB ne sont pas migrées par ce mécanisme.

Le serveur écoute seulement sur la boucle locale. Il sert les paquets signés en lecture seule. Garder la clé privée et les données de développement en dehors du dossier servi.

## Vérifications

`node --test ci/development-ota.test.mjs ci/ota-compatibility.test.mjs` exerce la signature, le rejet d’un ZIP modifié, le refus d’une version non croissante, une interruption d’écriture et le watchdog de retour arrière. Le test réseau USB et la relance après rollback doivent être reproduits sur un Android physique.
