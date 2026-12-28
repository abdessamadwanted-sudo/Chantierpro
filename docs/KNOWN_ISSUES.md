## Accueil Qualité 1.0.418

Écran blanc signalé sur tablette au retour de Plans. Test du conteneur masqué et du double appui sur Principale. Cause exacte sur le matériel du propriétaire non confirmée.

## Plans et lisibilité 1.0.417

Le filtre lotF ne montait pas le panneau en mode Tous. Couverture du lot, sous-lot et retour à Tous. Vérification visuelle sur WebView physique à confirmer.

## Qualité 1.0.416

Accueil vide signalé sur tablette. Couverture automatisée du retour de page en portrait et paysage. Le modèle et la version WebView du terminal signalé restent à confirmer.

## Qualité 1.0.415

Les raccourcis du registre dépendent du droit de réception. Manquants ouvre les PV en attente, les autres pièces figurent dans la matrice. Le classement local reste propre à l’appareil.

## Accueil Qualité 1.0.413

Bibliothèque qualité · le mode graphite est fixe. Les anciens réglages de lumière et de teinte sont ignorés. Le classement ajouté par rayon reste local.

Corrigé : la version 1.0.412 limitait les livres à la page Bibliothèque générale de Qualité 360. Le hub standard conservait uniquement le radial.

## Bibliothèque Qualité

Les étagères personnelles sont locales au compte, à la société et au projet sur cet appareil. Utiliser l’arborescence commune pour partager les dossiers. Les zones prédéfinies sont des repères de classement, pas des enregistrements terrain.

## Perle / Espaces 1.0.395 — limites
- Refus de section (Maquette) : imposé par l'application et figé par les règles à l'adhésion ; côté serveur, Plans et Maquette partagent le module `plans` (les données de la maquette ne sont pas séparées par les règles).
- Règles Firestore modifiées (adhésion : clés autorisées et refus de section recopiés) : à publier par le propriétaire, non publiées par Claude.
- Rapprochement invitation → poste : fait quand le directeur / l'administrateur ouvre Espaces ou un profil (pas automatiquement côté serveur).
- Groupement (mandataire / membres / externes) : non couvert par ce lot.
- Rendu vérifié en navigateur simulé (320, 412, 820, 1440 px) ; non vérifié sur téléphone Android réel, iOS ni Web publié.

## Démarrage 1.0.393
- Cause racine des erreurs « The transaction was aborted » au démarrage (1.0.392, téléphone Huawei) non confirmée : stockage interne indisponible ou plein suspecté. Le nouveau rapport (étapes + stockage) doit la préciser. Non testé sur le téléphone réel.

## Collaboration Suivi technique 1.0.394 — limites
- **Règles Firestore non publiées par Claude** (aucun accès au projet Firebase `siteteam` depuis l'environnement de travail) : tant que le propriétaire ne les publie pas, « Activer la collaboration » est refusé proprement et le projet reste en mode historique (rien ne change).
- Storage inchangé : les pièces (PV, Listing, photos…) restent protégées par les règles Storage existantes **par projet et par module**, pas par zone ni par rôle terrain / administratif.
- Périmètre = zones seulement (pas encore niveau / partie d'ouvrage) ; types Ferraillage et Bétonnage (pas de « Décoffrage » dans la Réception V9 actuelle).
- Révocation pendant le hors-ligne : les modifications refusées restent sur le téléphone et sont signalées (Collaboration › Conflits) ; les données déjà téléchargées avant la révocation restent lisibles sur ce téléphone (non effacées à distance).
- Groupement (mandataire / entreprises membres) : non couvert par ce lot au-delà des partages existants.
- Jamais testé sur téléphones Android / Huawei réels : émulateurs Firebase + Chromium (CI), Node.
- Un membre du projet **sans mission** dans un projet collaboratif garde l'accès historique complet (compatibilité) ; donner une mission pour le restreindre.
- Utilisateur restreint : relit toutes les lignes de ses zones à chaque synchro (5000 max, pas d'incrémental, pas d'index composite) ; zones limitées à 30 par mission pour la requête.
- Seul l'administrateur de l'organisation modifie les missions (pas un responsable qualité non administrateur).
- L'isolation par zone des jours « opaques » n'existe que dans les projets où la collaboration est activée.
- Pré-affectation d'invitation appliquée quand l'administrateur ouvre l'onglet Missions (pas automatiquement côté serveur).

## V9 Réception — limites
- Jamais testé sur téléphone Android / Huawei réel : Chromium 360 / 390 / 412 px, paysage 844×390, tablette 768, bureau 1280, Node et CI.
- Colonnes « Photos » et « Réserves » ouvrent le même gestionnaire de pièces (photos + photos d'anomalie, catégorie historique unique) ; les compteurs restent séparés.
- Préférences de colonnes mémorisées par utilisateur **sur l'appareil** (pas synchronisées entre appareils).
- Scanner (bords, perspective, rotation) inchangé ; aucun SDK natif ajouté → OTA.
- Undo/redo : historique local de l'écran (pas d'opérations compensatoires serveur en cas de modification concurrente) ; la fusion collaborative existante (collab.js) reste le garde-fou.
- Projet actif : réouvert seulement au démarrage (droits vérifiés par `Access.canRestore`) ; la réouverture après synchronisation ajoutée en 1.0.391 est retirée (elle pouvait relancer un projet dont l'accès venait d'être retiré → refus Firestore en boucle).
- ZIP d'un seul jour : racine datée puis `Ouvrages/` ; sur une période, « Par date » reste le classement par défaut.

## V7 One Release — limites
- Jamais testé sur téléphone Android / Huawei réel : seulement Chromium (360 / 390 / 412 px, paysage 844×390), Node et CI. Rendu WebView, pinch et performances de défilement à vérifier sur l'appareil.
- Vue compacte réservée à la réception ferraillage ; le bétonnage garde sa grille détaillée.
- Matrix : « Entreprise » n'existe pas comme champ de ligne, donc absente de la matrice ; les livraisons antérieures à cette version ne sont connues que par l'ancien interrupteur « PV livré » (sans destinataire ni référence) ; les réceptions sans date d'événement ne sont pas reconstituées (couverture affichée).
- Matrix : agrégats calculés à l'ouverture (pas d'agrégat incrémental serveur) ; gros projets non mesurés.
- Fiches Topo sans sous-type (« Fiche Topo ») ne comptent pour aucune des trois étapes.
- Scanner : inchangé (détection des bords, perspective, rotation existantes) ; pas de SDK natif ajouté.
- Import Excel : première feuille uniquement, 2000 lignes maximum, formules non évaluées (valeurs en cache).

## Excel avec logo
- Le logo n'apparaît que sur la feuille Synthèse (pas sur les feuilles Réceptions / Jour). Rendu vérifié sous LibreOffice uniquement, pas sur Excel ni appareil Android.

## Limites de la 1.0.365

- Catégories personnalisées enregistrées sur l'appareil uniquement (pas de synchronisation entre appareils ni utilisateurs).
- La répartition Administratif / Terrain / Commun n'a plus d'accès visible dans l'interface (elle reste dans le code masqué).
- Erreur « Délai dépassé (connexion lente ?) [projets …] » vue sur capture : non investiguée (timeout réseau Firestore).
- Rendu sur appareil réel non vérifié ; gate #354 ouvert.

## Limites de la 1.0.364

- Barres sticky (accès rapide, niveaux des Plans) vérifiées en harnais navigateur ; comportement sur appareil réel non vérifié (dépend du conteneur de défilement de l'app).
- Le bandeau rouge « Accès refusé par le serveur » vu sur une capture n'a pas été investigué (alerte Firebase, indépendante du design).
- Gate #354 reste ouvert.

# KNOWN_ISSUES — SiteTeam

## Service Dock complet · limites de la 1.0.363

- Le dock affiche tout le catalogue de services (couleurs du contrat). Un service non activé dans l'organisation reste visible, sans cadenas ; l'appui explique comment l'activer (administrateur : ouvre Organisation › Services). Aucun faux écran n'est ouvert pour un service sans outils.
- Le balayage radar rotatif est retiré du radial (anneau segmenté et particules conservés). Carte « Service Qualité · volets accessibles », « Retour aux projets » et contexte retirés des pages du service Qualité.

## Compact Glass Service Dock · limites de la 1.0.362

- Seul le service Qualité affiche le hub Quantum : choisir un autre service dans le dock ouvre son panneau historique, sans hub ni radar aux couleurs du service (aucun faux écran). Les services non configurés (Méthodes, Matériel, Achats, RH, Administration, Bibliothèque, BIM) sont déclarés dans le registre mais n'apparaissent que s'ils existent réellement dans le projet.
- Le dock n'apparaît qu'avec au moins deux services accessibles. Contrôle visuel sur appareil réel à consigner dans [#354](https://github.com/abdessamadwanted-sudo/Chantierpro/issues/354).

## Quantum Glass 360° · limites de la 1.0.361

- Le hub Quantum est branché sur le service Qualité. Le service Travaux (DCE, marchés, métrés, planning, attachements, décomptes, DOE) n'a pas de hub Quantum : le composant `QuantumNav` est générique, mais un registre Travaux fondé sur ses routes réelles reste à construire et à tester. Aucun écran fictif n'est présenté.
- Le contrôle visuel de la CI utilise un harnais à données fictives. La recette sur Android 10 réel (360 et 412 px, fluidité sur appareil modeste) reste à consigner dans [#354](https://github.com/abdessamadwanted-sudo/Chantierpro/issues/354). Le gate #354 (règles déployées, recette sur deux Android) reste ouvert.
- Le filtre « Mes ouvrages » et la supervision du Directeur restent des filtres d'interface ; l'application côté serveur dépend des règles Firestore, jamais publiées depuis ce dépôt sans validation.

## Correctif web · Contrôles de publication

- Le correctif conserve les règles Firestore et Storage du dépôt, l’identifiant Android officiel et les bases locales. La concordance avec les règles effectivement déployées et le repli de cette candidate sur Android physique restent à vérifier dans [#354](https://github.com/abdessamadwanted-sudo/Chantierpro/issues/354).

## Crystal Cyan · recette et fonctionnalités restantes

- Le déplacement GED conserve le sous-arbre et permet une destination dont le chemin compte jusqu’à cinq ancêtres, y compris pour un dossier historique plus profond. La recherche par dossier reste bornée à la tranche chargée.
- L’archive des anciennes révisions requiert le service de transfert existant avec le projet de recette validé et une source Storage versionnée. Une ancienne révision écrasée ou une pièce disponible uniquement sur Drive ne peut pas être recréée. La vérification des archives en recette réelle reste à faire.
- Le gate [#354](https://github.com/abdessamadwanted-sudo/Chantierpro/issues/354) requiert les règles réellement déployées et les tests de mise à jour et de rollback sur deux Android. L’OTA publique demeure séparée de la recette.

## Quality 360° · Validation restante

Le pack graphique est intégré à la candidate. La version de recette doit être vérifiée avec les services Firebase, Storage et Cloud Run configurés pour Staging, puis sur deux appareils. Les indicateurs globaux et les DTO des modèles et de l’avancement restent indisponibles. Voir [la matrice #354](QUALITY_360_RECETTE_354.md).

La projection administrative V6 couvre les lignes Terrain partagées déjà synchronisées. Les fiches V6 ont des identifiants durables et acceptent des justificatifs visés par pièce. Leur matrice affiche les pièces reçues, acceptées, rejetées ou révisées, par type. Le rattachement des lignes historiques, les exigences par ouvrage, les échéances et les résultats des rapports multi-ouvrages restent à intégrer. La passation V6 couvre un périmètre spatial entre comptes déjà membres. Les invitations de remplacement, l’intérim daté et la reprise des anciens tableaux et tâches nécessitent encore un flux dédié. Les règles candidates sont à vérifier dans le projet Firebase de recette. Voir [le contrat V6](QUALITY_V6_DELIVERY_CONTRACT.md).

## Suivi technique professionnel · limites de recette

L’administration des habilitations est disponible dans l’organigramme des organisations autorisées. Les dépôts de pièces privées exigent un service de transfert validé. Le motif métier de correction, la génération de PV et la validation Android de la capture, le Gantt individuel, les fonctions GED avancées et la migration des tableaux historiques restent à traiter. La validation Firebase, Cloud Run et Android réel s’inscrit dans #354. Voir [les lots restant à traiter](QUALITY_SPACES_V3_STAGING.md#lots-suivants).

La supervision affiche une page de délégations avec une fenêtre bornée de journées et de références. Les rapports consolidés exhaustifs et le circuit d’invitation nominative avec siège atomique restent à livrer. Voir la [checklist pilote](QUALITY_V3_PILOT.md).

## Cache de synchronisation

Le lot de purge atomique couvre la course IndexedDB entre inventaire, modification et suppression. La validité effective des références distantes et les restaurations sur Android restent à vérifier.

## Audit #350 — hydratation des fichiers (lot indépendant)

Les téléchargements à la demande et ceux de la synchronisation utilisent désormais une transaction IndexedDB unique pour vérifier que le fichier existe toujours, que sa révision, son projet et ses références distantes n'ont pas changé, et qu'aucun blob local n'est déjà présent. L'écriture et la mise à jour des drapeaux sont atomiques. Les lectures à la demande relisent l'état courant après le transfert. Tests ajoutés dans ci/db-test.mjs : succès, suppression, modification, transfert, changement de référence et blob local déjà présent. CI et Android réel à vérifier. Ce lot ne corrige ni les uploads, ni la purge du cache, ni la réutilisation éventuelle d'un identifiant supprimé avec exactement les mêmes métadonnées. PR #349 inchangée.

## Audit #350 — F1 : attente du run actif (correctif en validation)

Le second `Sync.run()` ne rend plus la main avant le run actif. `Team.switchTo()` réserve la
synchronisation avant de l'attendre : aucun nouveau run ni nouvelle remise à WorkManager par
le listener de visibilité pendant la bascule ; verrou conservé jusqu'au reload après succès.
Un timeout de synchronisation conserve l'espace courant, sans écriture de companyId ; une fin
tardive du run ne déclenche pas de bascule. Dix scénarios locaux passent, y compris sur le code
de la PR #349 avec le seul patch F1 appliqué, sans fusion. CI complète et Android restent à valider.
Les autres constats F2–F5 de l'audit ne sont pas corrigés par ce lot. Un timeout de l'écriture
Firestore déjà soumise ne peut pas annuler cette écriture ; l'interface ne recharge pas sur
confirmation tardive. Voir `AUDIT_350_F1.md` pour les limites et tests.

## Phase 2b (équipes projet)

Publier les règles Firestore ET Storage avant de définir la première équipe nominative. Un appareil hors ligne utilise la dernière politique reçue ; un retrait prend effet côté serveur immédiatement et côté interface à la prochaine synchronisation. La définition d'une équipe exige une connexion.

Constatés en lisant le code et les builds (octobre 2026). « Non vérifié » = soupçonné, non reproduit.

| # | Problème | Où | Impact | Statut |
|---|---|---|---|---|
| 1 | **Signatures différentes jusqu'à v1.0.8** : chaque APK signé par une clé debug aléatoire (perdue) | build-siteteam.yml (avant le 23/10/2026) | Impossible d'installer une mise à jour par-dessus une version ≤ 1.0.8 : désinstallation obligatoire une fois | **Corrigé** à partir de v1.0.9 (clé fixe + vérification d'empreinte) |
| 2 | Connexion IndexedDB unique jamais rouverte : erreur « database connection is closing » pendant une longue synchro | www/js/db.js | Synchro bloquée jusqu'au redémarrage de l'app | **Corrigé** en v1.0.11 : réouverture + 3 essais, attente de fin de transaction ; testé (ci/db-test.mjs) |
| 3 | Partage externe : la règle Firestore autorise le destinataire à réécrire **tout** le tableau `responses` | règles `shares/{code}` | Un destinataire pourrait effacer l'historique des réponses | **Corrigé** (ajout seulement), testé — effectif après publication des règles |
| 4 | Partage externe : le destinataire ne voit **aucun document** du projet, seulement la description | team.js | Fonction limitée à un journal d'échanges | Limite connue (v1) |
| 5 | Requête `shares where cid == and pid ==` sans index déclaré | team.js `projectShares` | Possible erreur « index requis » | **Non vérifié** en production |
| 6 | Formules (Basic/Pro…) affichées sans aucune limite appliquée | team.js `PLANS` | Quotas non respectés | Simulé |
| 7 | `targetSdk` 34 < API 36 exigée par Google Play (depuis le 31/08/2026) | projet Android généré (Capacitor 6) | Publication Play impossible | Non traité |
| 8 | Pas de suppression de compte | team.js | Exigence Google Play | **Corrigé** dans l'app (Mon compte › Supprimer mon compte), testé E2E ; page web de suppression encore à faire |
| 9 | Module « Emploi & carrière » présent dans le dépôt mais **non chargé** par index.html | career.js | Code mort | Non traité |
| 10 | `pages.yml` déclenché sur une branche inexistante | .github/workflows | Pas de version web publiée pour SiteTeam | Volontaire (à décider) |
| 11 | Avant connexion, `Team.lvl()` renvoie 4 (tout autorisé côté interface) | team.js | Affichage seulement ; le serveur refuse | Mineur |
| 12 | Invitations et partages sans date d'expiration automatique | team.js | Codes valables indéfiniment jusqu'à usage/suppression | Non traité |
| 13 | Le premier build `export-source-snapshot` (20/10) a échoué : erreur de syntaxe YAML | workflow | Aucun | Corrigé |
| 14 | `__APP_VERSION__` visible en exécution hors CI | app.js | Cosmétique | Normal |
| 15 | **Projet Firebase partagé avec l'app Chantier** (collections `licences`, `suivi`) : les anciennes règles SiteTeam auraient bloqué les codes CH | règles Firestore | Codes CH refusés si publiées | **Corrigé** : règles unifiées testées (ci/rules-test.mjs, 29 vérifications) — **à publier par le propriétaire** |
| 16 | Le repère de réception Firestore avançait même si l'enregistrement local échouait | team.js `pull`, sync.js | Données reçues perdues | **Corrigé** v1.0.11 |
| 17 | Les tags `siteteam-v*` pointaient vers un commit de `main` | build-siteteam.yml | Traçabilité | **Corrigé** (`target_commitish`) |
| 18 | Réserve sans priorité affichée « Pundefined » | app.js (liste des réserves) | Cosmétique | Non traité |
| 19 | Outils repris de Chantier (v1.0.12) : beaucoup de données (avancement, finance, registres, rubriques…) sont dans la fiche projet ; Firestore limite un document à 1 Mo | sync Firestore (`projects`) | Un très gros projet pourrait ne plus se synchroniser | À surveiller — découpage prévu |
| 20 | Rubriques Financier / TCE / avenants / sous-traitants : masquées selon le module « finance », mais leurs données sont dans la fiche projet (lisible par tout membre du projet côté serveur) | team.js, règles | Protection d'affichage seulement | À traiter avec les interfaces par service |
| 21 | Mise à jour depuis l'app : nécessite que le dépôt GitHub reste public (téléchargement des releases) | modules.js | — | Connu |
| 22 | Verrou par service autonome (v1.0.3xx) : ne vaut que si `config/plans.pro.open` reste **faux** dans Super Admin › Réglages › « Packs ouverts au public » (le propriétaire teste toujours en Super Admin, qui contourne tout ; un vrai utilisateur ne voit l'effet que si Pro est bien fermé) | admin.js (ctrl), team.js (planOpen) | Si Pro est resté ouvert, le verrou par service n'a aucun effet pour les vrais utilisateurs | **À vérifier par le propriétaire** après fusion |
| 23 | Verrou par service autonome (v1.0.3xx) : `codePlanOk` (FIRESTORE_RULES) a changé — **règles non publiées automatiquement** | team.js (FIRESTORE_RULES) | Sans publication, l'ancien comportement (pas de verrou par service côté serveur) reste actif malgré le nouveau code client | **À publier par le propriétaire** dans la console Firebase après fusion |
| 24 | **Corrigé** — ثغرة « ＋ Nouveau service autonome » (Mes espaces) : `Team.createService` était appelable directement (UI et règle Firestore) par n'importe quel compte, créant gratuitement n'importe quel service du catalogue payant | mesespaces.js, team.js (`obtainAutonomeSvc`, FIRESTORE_RULES `companies.create`) | Contournement complet du verrou par service (issue 22/23 ci-dessus) | **Corrigé** côté client (`Team.obtainAutonomeSvc`) et côté serveur (règle `companies.create`) — **règles à republier par le propriétaire** après fusion (même publication que les issues 22/23) |
| 25 | Point 17 : la suspension/réactivation d'une Entreprise (`admin.js`, Statut) agit sur l'Entreprise entière, pas service par service | admin.js (`orgCard`), team.js (modèle `svcKeys`) | Suspendre une Entreprise coupe l'accès à TOUS ses services débloqués à la fois — pas de suspension indépendante d'un seul service à l'intérieur d'une même Entreprise | Limite connue de cette version, à signaler au propriétaire ; non construit |
| 26 | Point 17 : aucun parcours de bout en bout (`ci/st.mjs`) pour la nouvelle Entreprise (onboarding, catalogue « Ajouter », présentation, demande/code) | ci/st.mjs | Seules les règles Firestore sont testées automatiquement (`ci/rules-test.mjs`) ; le parcours dans l'app n'est couvert que par vérification manuelle | **Corrigé** — parcours ajouté (section L/M, `ci/st.mjs`) |
| 27 | « Mon abonnement » (Organisation) demande explicitement du propriétaire (21/11/2026) : voir le pack actuel et demander/activer un pack supérieur (Business, Enterprise) depuis l'application, pas seulement par code pack ou panneau d'administration | www/js/team.js (`openCompany`, onglet `abo`), admin.js (`reqs`) | Réservé aux Organisations « réelles » (`kind` « org », assistant stepOrg/stepSvcs) — volontairement absent pour une Entreprise « Pro Service autonome » (`kind` « entreprise », point 17), dont le modèle (un service débloqué à la fois) n'a pas de pack global unique à faire monter de gamme | Testé (`ci/st.mjs`, section « Mon abonnement (organisation) ») |
| 28 | Business/Enterprise restent fermés au public par défaut (`config/plans.<pack>.open`) même après le 27 ci-dessus | config/plans (Firestore) | Une Organisation ne peut demander Business/Enterprise que si le propriétaire les a ouverts (Contrôle de l'application) | Comportement voulu, pas un bug — à ouvrir par le propriétaire quand il le décide |
| 29 | Demande explicite du propriétaire (22/11/2026) : un compte garde son espace Basic (jamais supprimé automatiquement) et peut, à côté, créer un espace Entreprise (Pro Service autonome) et/ou un espace Business (Organisation) — PAS un seul compte fusionné avec les 4 packs dedans | www/js/team.js (`onboardScreen({add:true})`, déjà utilisé par « Changer d'espace »), nouveau lien « Besoin d'un autre type de pack ? » dans l'onglet « Mon abonnement » | Ce mécanisme multi-espaces existait déjà (chaque espace garde ses données à part, aucun n'est supprimé) ; ce qui manquait était juste la découvrabilité depuis « Mon abonnement » | Corrigé — testé (`ci/st.mjs`, section « Besoin d'un autre type de pack ») |
| 30 | OPC (Ordonnancement, Pilotage, Coordination) n'existait qu'en tant que *service* à l'intérieur d'une Entreprise (point 17, `aut_15`), pas comme organisme à part entière | www/js/team.js (`ORG_TYPES`, `TM_ROLES`, `SHARE_ENTITIES`, `PARTNER_SVC_AUTO`) | Une organisation OPC ne pouvait pas se créer comme type (comme BET/Architecte/MOA/Bureau de contrôle), ni être invitée sur un projet avec ce rôle précis | **Corrigé** — ajout additif (aucun type/rôle existant modifié), testé (`ci/st.mjs`, log « OPC proposé ») |
| 31 | Demande explicite du propriétaire (24/11/2026) : délégation + audit formalisés — aucun journal des changements de statut Administrateur, de permissions, ni des retraits de membres | www/js/team.js (`editMember`, `removeMember`) | Un administrateur ne pouvait pas vérifier qui a donné/retiré un statut Administrateur, modifié des permissions, ou retiré un membre, ni quand | **Corrigé** — journal `companies/{cid}/audit` (règle Firestore déjà préparée et testée, jusqu'ici inutilisée) désormais alimenté par `Team.logAudit()` et consultable (administrateurs seulement) via « Réglages › 📜 Journal d'audit » (`Team.openAuditLog()`) ; testé (`ci/st.mjs`, section « journal d'audit », y compris refus de lecture par un compte non-administrateur) |
| 32 | Demande explicite du propriétaire (24/11/2026, soir) : la « Vue Direction (générale) » (point 4 du ZIP Ultimate) n'affichait que des totaux globaux, sans détail par service | www/js/siteteam.js (`directionHTML`, `dirBind`) | Un administrateur ne pouvait pas voir en un coup d'œil quel service (Qualité, Travaux, HSE…) est en retard ou a des alertes | **Corrigé** — nouveau bloc « Par service » sous les 4 KPI globaux : une ligne par service actif (`Team.companyServices()`), avec avancement / décisions en attente / alertes. Attribution au mieux (le modèle de données n'a pas de champ « service » direct sur les tâches) : tâche via correspondance du nom saisi dans « Responsable » (`task.assignee`) avec un membre de ce service ; décision via l'auteur du formulaire (`f.aut`, uid fiable). Testé (`ci/st.mjs`, section « Vue Direction : ventilation par service ») |
| 33 | Demande explicite du propriétaire (24/11/2026, soir) : retirer « Pro Service autonome » de l'inscription — tout passe désormais par Entreprise (« Créer mon Entreprise » puis « Ajouter un service »), Pro redevient l'upgrade individuel simple de Basic | www/js/team.js (`afterPlan`, ex-`stepProKind`/`stepAutonomeSvc`) | L'inscription proposait un raccourci redondant avec « Mes espaces › Créer mon Entreprise » (déjà la voie normale depuis le point 17) | **Corrigé** — l'étape de choix « Individuel / Service autonome » est retirée ; Pro va directement à l'étape métier (comme avant le point 16). Les comptes déjà créés par l'ancien mécanisme direct (`kind: 'service'`) sont convertis automatiquement en Entreprise normale (`kind: 'entreprise'`) à leur prochain chargement (`Team.migrateServiceKind`), sans aucune perte de données (projets, membres inchangés) ; leur `svcKey` est conservé pour que leurs volets dédiés (Qualité/Travaux/HSE/Topo/Labo/Études/Finance) continuent de s'afficher exactement comme avant (`siteteam.js`, condition `proSvc` basée sur `svcKey` plutôt que sur `kind`). Testé (`ci/st.mjs`, section « migration service→entreprise ») |
| 34 | Signalé par le propriétaire (24/11/2026, nuit, capture d'écran) : en entrant dans le service Qualité d'une vraie Entreprise (pack Business/Enterprise), l'« Outils du projet » affichait l'interface standard (catégories génériques) au lieu des volets dédiés Administratif/Terrain/Commun (violet) déjà construits | www/js/team.js (`FLAG_DEFAULT.svcqual`/`svctravaux`/`svchse`) · ci/st.mjs (section « Mises en service ») | Le drapeau MAÎTRE qui affiche ces volets (`svcqual`) était resté « dev » (réservé au Super Admin) alors que ses drapeaux compagnons (organigramme Qualité, documentation automatique) avaient déjà été activés en « pub » — l'équipe pouvait utiliser l'organigramme et la documentation sans jamais voir les volets eux-mêmes. En corrigeant ce test, un second bug latent (sans rapport avec le compte réel du propriétaire) a été débusqué dans `Team.canSection` (siteteam.js) : en mode Aperçu (« st.preview », réservé au Super Admin) SANS rôle précisé, `tmRoleOf(undefined)` retombe sur un rôle à 0 droit et masque TOUT le groupe Qualité — invisible jusqu'ici car le test existant (« Qualité volets ») ne faisait que journaliser, sans jamais faire échouer la CI | **Corrigé** — `svcqual`, `svctravaux` et `svchse` (les 3 services prioritaires confirmés par le propriétaire) passent à « pub » par défaut pour Business et Enterprise ; les autres services (Topographie, Laboratoire, Études, Finance) restent fermés par défaut comme avant. Testé (`ci/st.mjs`, section « Mises en service », avec un rôle « patron » dans l'aperçu, fidèle à `ST.startPreview` en production) |
| 35 | Suite du signalement du propriétaire sur son compte réel « Ghomari » : après la correction du point 34, le volet Qualité apparaissait bien, mais Travaux et HSE apparaissaient AUSSI, alors que cette Entreprise n'avait choisi que Qualité à l'origine (demande du propriétaire : « خاص يلقا غير داكشي ذيال service مختار », pas dépendant du panneau d'administration global) | www/js/siteteam.js (`renderProjectTools`, nouveau `svcChosen`/`SVC_TM_KEY`) | Le volet dédié d'un service (Qualité/Travaux/HSE) ne vérifiait que le drapeau GLOBAL du pack (« pub » pour tout Business/Enterprise, point 34), jamais si CETTE Entreprise avait elle-même choisi ce service à son inscription (`company.services`, écran « Services » de l'onboarding, `Team.companyServices()`) — une Entreprise n'ayant demandé que Qualité recevait quand même Travaux et HSE en plus, dès que ces drapeaux étaient ouverts pour tout le monde | **Corrigé** — un volet dédié ne s'affiche désormais que si (a) le drapeau du pack est « pub » ET (b) `company.services` de cette Entreprise contient le service correspondant. Le Service autonome (point 17, un compte entièrement dédié à un seul service via code/accès) n'est pas concerné : il garde son propre verrou (`svcKeys`/`allSvc`), différent du choix de services à l'onboarding. Testé (`ci/st.mjs`, section « Mises en service par choix de l'Entreprise ») |

## Plateformes réellement testées
- **Chromium (Playwright), viewport téléphone 390×800**, contre émulateurs Firebase — dernier résultat enregistré
  le 14/10/2026 : scénario complet sans erreur (`errors []`).
- **Android** : APK installés et utilisés par le propriétaire (retours d'usage dans le projet) ; aucun test automatisé sur appareil.
- Tablette Android, iPhone/iPad, navigateurs desktop : **non vérifié**.

## PDF Stack — limites initiales
Les pages PDF sont affichées comme textures de résolution bornée à 1536 px sur leur plus grand côté. La loupe de précision relit une région du PDF original, ce qui ne recrée pas les détails perdus d'un scan. Le calage à deux points est une similitude 2D sans déformation ; vérifier un troisième point indépendant et les altitudes. La session est temporaire, sans sauvegarde ni liaison aux plans du projet pour l'instant. Aucun IFC ou volume structurel n'est généré à partir des PDF.


### PDF Stack — import des niveaux (correctif en validation)
Le lecteur doit passer par `pdfReadyA()` pour initialiser son worker au premier démarrage. Le sélecteur de niveaux lit les métadonnées du projet courant et récupère le PDF original à la demande via DB.get. Si le PDF original manque, synchroniser ou importer depuis le téléphone. Limite portée à 60 Mo/fichier et 8 plans/session; textures à 1024 px à partir du 5e plan. Les gros scans peuvent encore dépasser la mémoire disponible. Essai réel Android et PDF de stade non réalisé.


### ModelCore X — projet réel et niveaux (en validation)
- Entrée « Mon projet » indépendante des démonstrations BIM : création d'un espace PDF vide associé au projet SiteTeam, sans géométrie fictive. Aucune dépendance aux dossiers de niveaux existants.
- Barre latérale Tous / RDC / R+…; création de 1 à 16 niveaux, ajout de niveaux personnalisés et réglage de leur altitude. Un PDF par niveau (60 Mo maximum), depuis le téléphone ou les plans du projet. Calage A/B et distance réelle requis avant affichage; sélectionner Tous superpose les plans aux altitudes définies.
- Magasin local IndexedDB `mcworkspaces` (migration additive v7, isolé par base d'espace et id projet). Sauvegarde des PDF, pages, niveaux et repères, restauration à la réouverture. Suppression avec le projet SiteTeam. Pas de synchronisation, de partage serveur ni de sauvegarde Drive de cet espace local; garder les originaux. Les imports IFC/JSON et maquettes fictives restent accessibles via l'entrée BIM séparée. Limite mémoire des gros PDF et validation sur Android réel encore ouvertes.
- Parcours CI : formulaire de création, barre de niveaux, import PDF par le champ fichier, calage, filtrage, superposition, réouverture et nettoyage. Les tests doivent passer avant livraison.


### Vue en plan PDF du niveau (en validation)
Depuis un niveau avec PDF importé, bouton « Vue en plan » ou PDF dans la liste : ouvre le lecteur SiteTeam `showPdf` plein écran au-dessus de ModelCore, sur la page exacte du PDF original, même sans calage. Zoom tactile, double tap, déplacement, rendu HD par tuiles et recherche textuelle sur cette page. Fermer le lecteur revient au niveau sélectionné sans modifier le calage ni la caméra; la vue Dessus 3D reste distincte. Le lecteur suspend les nouveaux rendus de la scène sous-jacente et libère ses ressources à la fermeture. Test navigateur : ouverture de la page 2 d'un PDF multipage, présence d'encre et retour à l'état précédent. Qualité/performances sur Android et grands PDF réels encore à valider.


### Extension des niveaux personnalisés
Mon projet accepte désormais 16 niveaux (session PDF Stack historique : 8). Saisie facultative de noms du bas vers le haut, par exemple SSL, Mezz, RDC, R+1… R+9; renommage et altitude éditables. Si RDC est nommé, il sert de zéro provisoire; les altitudes initiales déduites du pas choisi doivent être corrigées d'après les plans réels. Textures 3D limitées à 768 px pour un projet configuré à plus de 8 niveaux; le lecteur Vue en plan conserve le PDF original. Le test unitaire couvre les 12 noms du stade, mais le chargement de 12 PDF A0 réels en simultané et la mémoire Android ne sont pas encore validés.


### Navigation continue en Vue en plan
Barre latérale des niveaux dans le lecteur PDF lui-même, niveaux non importés désactivés, zoom tactile et boutons +/−/ajuster, retour 3D. Changement direct de PDF/page, sans repasser par la scène. Si les deux plans sont calés, transfert du point au centre du viewport et de l'échelle métrique par similitude commune, sous réserve des bords du papier et de la plage de zoom disponible. Sans calage ou si le point tombe hors de la page cible, la nouvelle page s'ouvre ajustée. Une seule page PDF est lue à la fois. Tests unitaires du transfert (rotation/échelle) et parcours navigateur de navigation/zoom ajoutés. Essai tactile et performance sur les PDF réels Android encore nécessaires.


### Calage par point commun (en validation)
Le projet réel utilise par défaut un point homologue A par niveau. Le premier plan fixe l'origine et l'échelle papier commune, saisie une seule fois (1:N, conversion depuis les points PDF). Les autres plans se placent par translation sur le même point à leur altitude. Même échelle papier et orientation indispensables; vérifier un second repère indépendant, car le mode ne déduit ni rotation ni déformation. Si échelle/orientation diffèrent, choisir le mode avancé deux points; le changement de méthode exige confirmation et recalage des plans, sans supprimer fichiers ni repères. Les sessions PDF Stack historiques restent en deux points. Persistance locale de la méthode et de l'échelle, compatibilité des sauvegardes précédentes. Tests unitaires et navigateur ajoutés. Le dernier scénario de navigation PDF avait échoué (zoom transféré et sélecteur CSS du bouton 3D); correctifs en validation. Pas de validation sur les PDF du chantier ni sur Android réel.


Voir `STORAGE_READINESS.md` pour les limites de l'inventaire de stockage et les prochaines étapes de préparation à la charge (28/11/2026).

## Activation des codes pack

Les anciens APK activent et consomment les codes séparément. Le nouveau chemin nécessite la mise en service coordonnée des règles Firestore et du client. Voir [préparation de la bêta privée](BETA_PRIVATE_READINESS.md).

## Restauration de sauvegarde avant la bêta

Les nouvelles archives contiennent les éléments métier du magasin `items`. Les archives antérieures peuvent ne pas les contenir. La création d’une nouvelle archive d’espace s’interrompt si un fichier distant référencé reste indisponible. Le test restaure un ZIP dans un profil Chromium neuf. La restauration par-dessus une base synchronisée, les interruptions d’import, les archives réelles sur Drive et la recette Android restent à vérifier.

### Objets Cloud orphelins

Un arrêt après un nouvel envoi Cloud et avant l’enregistrement local de sa référence peut laisser un objet sans document associé. Le client réutilise une référence de reprise lorsqu’elle a été journalisée. Les objets sans référence connue sont conservés en l’absence d’une réconciliation serveur validée. Leur volume et le coût de stockage restent à mesurer avant une montée en charge.

### Drive collectif et recette privée

La synchronisation SiteTeam n’utilise plus les configurations Apps Script historiques. Les réglages conservés et les fichiers déjà stockés ne sont pas supprimés. Avant une bêta, le propriétaire doit sauvegarder les fichiers distants concernés, publier les règles SiteTeam validées et archiver les déploiements collectifs encore actifs sans interrompre Chantier. Le mode Google personnel conserve les droits accordés par Google. Voir [la procédure Firebase et Android](BETA_FIREBASE_CONSOLE.md).

### Quality V6 — limites de la liaison de rapports
Sélection de deux ouvrages du même périmètre par opération ; catalogue GED borné à 150 documents et matrice paginée. Les liens à une ancienne révision ne sont pas écrasés : un circuit explicite de révision demeure à réaliser. La recette Firebase réelle, le stockage et le gate #354 restent obligatoires. Aucun déploiement des règles ou OTA par ce lot.

### Bibliothèque générale V6 — couverture restante
La vue commune initiale est bornée à 50 dossiers et 50 liens par niveau, et la sélection à 150 fichiers GED. Les parents et liens sont immuables pour protéger les données ; déplacement, corbeille/restauration, gestionnaires délégués, arborescences prédéfinies, historique complet des versions binaires, accès à l'interface depuis les autres services et pagination restent à intégrer. La règle nouvelle n'est pas déployée en production. Gate #354 ouvert.

### V6 — limites corbeille et préparation de récolement
Corbeille limitée aux références documentaires, non aux dossiers et binaires. Le journal mémorise les révisions, mais ne restaure pas un binaire ancien absent de la GED. Déplacement des dossiers, gestion déléguée de la bibliothèque, pagination et archivage des révisions binaires restent à réaliser. Le pré-contrôle par ouvrage n'est pas un dossier soumis/validé : exigences non persistées, lecture bornée, liaison des contrôles Terrain et réserves, workflow de visa, PDF/ZIP et archives finales restent ouverts. Aucune règle déployée ni OTA publiée ; recette réelle #354 ouverte.

### V6 — limite du dossier de préparation
Le serveur protège les états du brouillon et les rôles, mais la demande de revue n'est qu'une demande : la complétude de la matrice est vérifiée côté interface, pas encore attestée par un service serveur de validation. Il ne faut pas l'utiliser comme preuve de conformité ni de paiement. Le visa final, les exigences contractuelles approuvées, la liaison aux contrôles Terrain/réserves, l'instantané binaire immuable, les exports PDF/ZIP et l'archivage restent ouverts. Gate #354 et recette réelle obligatoires.

### V6 — exports et gate de publication
Les exports préparatoires PDF/ZIP sont bornés et nécessitent les binaires locaux dans leur révision exacte ; ils ne constituent pas une preuve d'archivage ou de validation définitive. Pas de validation serveur exhaustive des exigences contractuelles, réserves et contrôles Terrain, pas d'instantané immuable de décompte/DOE. La CI du lot bibliothèque initial acf6564 est verte ; les runs b2ce4b3 et 6390be2 ont échoué sur le sélecteur ambigu du navigateur dans une fiche ouvrage. Le correctif c67f3cc ne supprime aucune assertion et doit être confirmé par la CI suivante. Les règles Firebase/Storage et Cloud Run réels et la recette sur deux Android restent à prouver (#354). Pas de publication OTA par cette PR.

### V6 — limites de l'attestation documentaire serveur

L'attestation de recette couvre les rubriques déclarées dans un dossier soumis et la validité de leurs visas et révisions GED au moment de la transaction. Elle ne clôture pas les exigences contractuelles, les contrôles Terrain, les réserves ou le décompte. Elle ne capture aucun binaire immuable. Les pièces historiques demeurent à leur emplacement. Restent à livrer la référence contractuelle approuvée, le visa final et la réouverture tracée, l'archive binaire immuable, les décomptes, ainsi que les déplacements et versions binaires de la bibliothèque. Le service Cloud Run est limité au projet et au bucket de recette. Le gate #354 exige de vérifier la révision effectivement déployée de Firestore, Storage et Cloud Run avec des données fictives, puis l'installation compatible, l'OTA et le rollback sur Android réel avant publication.

### Quality 360° — périmètre de l'OTA compatible

Le ZIP de préparation peut être conservé par son destinataire. Ses empreintes servent à vérifier le contenu exporté. Le visa final, le rapprochement contractuel des pièces avec les décomptes et l'archive binaire immuable restent réservés à un service validé. Le filtre documentaire porte sur la tranche chargée. La mise à jour n'active aucun service Cloud Run et ne publie aucune règle Firebase. La bibliothèque commune et les autres fonctions Firestore propres à V6 conservent leur activation explicite par pilote Enterprise. Les contrôles réels du gate bêta #354 restent ouverts.

## 1.0.366
- Sur petits écrans (< 840 px de haut) un léger défilement vertical de la page de service reste possible (cibles tactiles ≥ 44 px prioritaires).
- Plans : testé en DOM simulé uniquement ; « catégorie » = sélecteur de type existant (STR · Structure…).
- Bandeaux rouges « Quota Firestore dépassé » : quota gratuit Firebase, non traité.
- Cause réelle du décalage horizontal sur appareil non reproduite ; protection défensive overflow-x ajoutée.

## SiteTeam AI Core
- Corpus d'évaluation synthétique : holdout à la première exécution 83,3 % ; aucune mesure sur de vrais locuteurs ni sur Android 10 réel.
- Voix native non livrée (PR séparée, nouvel APK requis). Web Speech peut utiliser le réseau.
- Les actions de modification sont désactivées ; l'ouverture d'autres applications du téléphone n'est pas prise en charge.
- SiteTeam Voice (whisper.cpp) : compilé en CI mais jamais exécuté sur Android 10 / Huawei ; vitesse et précision en darija inconnues ; « Hey SiteTeam » non implémenté ; la synthèse vocale arabe peut manquer sans services Google.
- Assistant v2 : corpus d'évaluation rédigé par le développeur (pas de vrais utilisateurs, pas d'Android réel) ; pas de LLM local natif ; modifier/supprimer non connecté ; voir docs/AI_AGENT_V2.md.
- Message vocal / vitesse : gain de `audio_ctx` mesuré seulement relativement en CI (x86) ; durée réelle sur Huawei VOG-L29 inconnue (affichée dans la bulle du message vocal). Le correctif natif exige un nouvel APK.

## AI v3 — découverte dynamique + moteur de requêtes (limites connues)
- Pas de LLM local natif (llama.cpp/GGUF) : non livré, statut « indisponible ». Compréhension = NLU hybride + moteur de requêtes.
- Adapters `datasets` réels (avancement, zones, alertes) testés avec faux hôte seulement ; non validés sur Android/Huawei.
- « زيد catégorie topographie » : pas de création de catégorie de réserve (texte libre) → clarification honnête, pas d'action.
- Corpus d'évaluation écrit par le développeur : ce n'est pas une précision de production.

## Accueil / cadre graphique (1.0.374)
- Changer de service dans un projet passe désormais par l'accueil (le sélecteur n'est plus dans le cadre).
- Le service choisi sur l'accueil s'applique à l'ouverture d'un projet ; la répartition des raccourcis par service (QA_SVC, siteteam.js) est une proposition à valider sur l'appareil.
- Menu ≡ : la liste des services (capture 1 du propriétaire) n'a pas été modifiée ; à confirmer quel écran exact doit être retiré.
- 1.0.375 : « tout ce qui est propre au service » à l'accueil = application du service à l'ouverture d'un projet (raccourcis et service ciblé) ; l'accueil lui-même (liste des projets) n'est pas filtré par service.
- 1.0.376 : non fait (demandé) — services 100 % indépendants (projets, fichiers, data, shell par service) et packs ouvert/verrouillé : changement de modèle de données à planifier ; la liste des services de l'accueil suit déjà les services choisis à l'inscription (7 services connus de SVC_SHELLS seulement).
- 1.0.376 : thème sans blanc tapageur appliqué aux boutons, au panneau Plans et aux lots ; le tableau de Réception reste clair (feuille de calcul) et d'autres écrans clairs peuvent subsister.
- 1.0.376 : Réception — les pièces Topo/Labo/Listing sont stockées localement (DB files, role recdoc) ; leur synchronisation Drive/Firestore n'est pas vérifiée (quota Firestore dépassé sur l'appareil du propriétaire).
- 1.0.376 : l'aperçu blanc des plans n'a pas de cause confirmée (génération de miniature PDF) ; le placeholder évite le carré blanc mais ne garantit pas l'aperçu réel.
- 1.0.377 : services indépendants — fait seulement : packs (tout ouvert), champ `service` des projets et filtre de l'accueil après choix explicite. Pas encore : barre/graphique/réglages indépendants par service, services supplémentaires (Direction, Matériel, RH… outils à définir), verrou payant, collaboration entre services (plan : Project « plan-services-independants-et-packs »). Les écrans qui listent des projets hors accueil (menus, recherche, assistant) ne sont pas filtrés par service.

- (1.0.378) Miniatures de plans : si elles restent vides, le texte sous « PDF » indique la raison ; non validé sur téléphone/tablette réels.

- (1.0.379) Quality Pro non validé sur appareil réel ; déplacement / ajout de colonnes, annotations non destructives et écran de révisions : à faire ; contrôle des pièces appliqué côté application (règles Firestore inchangées).

## 1.0.379 — Rotation du radial
- Anneau et orbite ralentis sur téléphone (orbite 150 s, anneau 200 s) et tablette (200 s / 260 s), à la demande du propriétaire. Contrat visuel : anneau ≥ 72 s. Non validé sur appareil réel.

## Quality Collaboration (candidate)
- Les permissions par zone et par champ ne sont **pas** appliquées côté serveur (règles par module, contenu en chaîne JSON) : politique côté client seulement.
- L'audit est create-only (non modifiable) mais un client peut créer de fausses entrées ; pas de Cloud Function.
- Un jour de réception reste un document unique : contention et limite de taille ; au-delà d'une centaine d'envois simultanés, des envois sont repris à la synchro suivante.
- Le coût de lecture de la synchronisation (13 requêtes par projet toutes les 5 min) n'est pas réduit dans ce lot ; le quota réel reste à mesurer avec `FsMeter`.
- Labo 7 j / 28 j, PV commun lié à plusieurs ouvrages, réserves comme entité, upload Storage avec reprise : non réalisés.

## Quality Export Center (1.0.381, candidate)
- Aucune validation sur appareil Android / Huawei réel : la remise du fichier (écriture par tranches + feuille de partage) est testée par simulation des plugins Capacitor seulement.
- « En attente » (pièce) = contrôle non réalisé (Attente / Reporté) ; il n'existe pas encore de donnée « Labo 7 j / 28 j » : une pièce Labo absente sur un contrôle réalisé est « Manquant ».
- Statut « Attente » regroupe « Non réceptionné » et « En cours » (bétonnage) ; « Reporté » = ligne reportée non validée. « Réserve » regroupe aussi « Avec défaut » (bétonnage).
- Le PV du jour (niveau tableau, partagé) est copié dans `PV_du_jour/<date>/` et jamais attribué à un ouvrage : la colonne PV d'un ouvrage ne compte que ses propres PV.
- Le logo est le tracé vectoriel du modèle fourni (SITE / TEAM bleu) ; le logo bitmap/SVG dégradé de l'application n'est pas repris dans les PDF.
- Le fuseau « Africa/Casablanca » vient de la base de fuseaux de l'appareil (Intl) : la date du jour proposée et la date d'ajout des pièces suivent cette base. Les dates de réception sont des dates calendaires, indépendantes du fuseau.
- Pas de reprise partielle d'un ZIP interrompu : l'export est recommencé (mémoire bornée, annulation propre, aucun fichier partiel remis). Pas de découpage automatique : au-delà de ≈ 400 Mo l'écran invite à réduire la période / filtrer par zone ou niveau.
- Les exports PDF / CSV historiques du tableau gardent leurs anciens libellés de statut (non uniformisés dans ce lot).

## Global Fix (candidate)
- Aucune validation Android / Huawei réelle (persistance du projet, couches, caméra, scanner). Voir `docs/GLOBAL_FIX.md` (limites et matrice de tests).
- Restauration du projet actif seulement au démarrage de l'application ; anciens projets sans champ `teamEnabled` toujours absents de la requête Firestore dédiée.
- Seuls les menus `.plv-menu`, `.sgd-menu`, `.h2-svc-menu` sont portés hors des barres collantes ; `Capture.add` (liens stables) n'est pas encore branché sur chaque champ de pièces.

## Quality V7 — Phase 1
- Phase 2 non livrée : sous-types Topo (Implantation / coffrage / contrôle après coulage), Labo 7J/28J par prélèvement avec échéances J+7/J+28, thème « Crystal Cyan » intermédiaire, assistant d'export (sélection par pièce, logo société).
- PDF complet : fichiers très volumineux assemblés en mémoire (risque sur appareil modeste) ; images non JPEG/PNG converties via canvas ; PDF protégés / corrompus non intégrés (signalés). Aucune validation Android / Huawei.
- Rollback : revenir à la release précédente (OTA JS uniquement, aucun changement de schéma IndexedDB ni de règles Firestore) ; les champs `coll` / `collHist` ajoutés aux lignes sont ignorés par les anciennes versions.

## Quality V7 — Phase 2
- Non livré : thème « Crystal Cyan » intermédiaire, tableau de suivi général (filtres / colonnes / plein écran), assistant d'export étendu (sélection par pièce, logo société), scanner automatique (détection de bords).
- Échéances Labo calculées sur dates ISO (jour calendaire, fuseau Casablanca à l'affichage) ; pas de notification de retard.
- Pas de rattachement automatique du résultat au prélèvement : choix manuel. Pas de migration des anciens fichiers Labo (restent « Fiche Labo » sans âge).
- Rollback : revenir à la release précédente ; `docMeta` / `prelev` sont ignorés par les anciennes versions (aucune donnée perdue).

## Quality V7 — Phase 3
- Non livré : tableau de suivi général partagé (filtres / recherche / tri / colonnes / plein écran), logo société dans les exports, sélection fichier par fichier, scanner à détection automatique des bords.
- Crystal Cyan non étendu au reste de l'application (évite de casser `visual-contract`) ; contraste vérifié par conception, pas mesuré par outil.
- Rollback : release précédente (CSS / JS uniquement, aucune donnée touchée).

## Quality V7 — Tri du tableau
- Tri actif uniquement dans la vue du jour (pas dans le tableau partagé en lecture seule) ; remis à l'ordre d'origine à chaque ouverture. Les déplacements de ligne ↑↓ agissent sur l'ordre d'origine, pas sur l'ordre trié.
- Non livré : sélection multiple de lignes, logo société dans les exports, sélection fichier par fichier, scanner à détection automatique des bords.
- Rollback : release précédente (JS / CSS seulement).

## Quality V7 — Lot final
- Étapes Topo : « Implantation » = pièces de la catégorie Implantation ; « Impl. coffrage » / « Après coulage » = fiches Topo étiquetées ; les fiches Topo non étiquetées restent visibles dans la colonne historique « Fiche Topo » et ne comptent pas dans les 3 étapes.
- Statuts Attente / Reporté suivent la spec écrite (⏳ / ↪ rouge) ; la capture de direction utilise un calendrier bleu : à trancher par le propriétaire.
- Logo société : stocké au niveau du projet (`qLogoId`), affiché dans les PDF ; absent de l'Excel / du ZIP. Pas de rendu validé sur téléphone.
- Sélection multiple : statut seulement (pas de suppression en lot). Tri : vue du jour uniquement.
- Rollback : release précédente (JS / CSS ; `docMeta`, `prelev`, `qLogoId` ignorés par les anciennes versions).

## 1.0.398
- Type d'ouvrage déduit du nom (Poteau, Semelle, Voile courbe…) ; un nom non reconnu est classé « Autres ».
- « Tous les niveaux » affiche chaque niveau en carte ouverte (pas de repli global).
- Miniatures de plans régénérées au premier affichage (cache `thumbs-v2`) : premier passage plus lent sur un gros projet.
- Pas de nouvelle règle Firestore dans ce lot ; les règles des versions 1.0.394 / 1.0.395 restent à publier par le propriétaire si ce n'est pas fait.
- Rendu non validé sur téléphone réel.

## 1.0.399
- Le tableau du jour (plein écran) garde le thème de l'application ; la palette Perle s'applique à l'accueil, aux listes du service et aux Plans.
- Coche PV = « PV reçu » (même donnée que le bouton Reçu existant).
- Rendu non validé sur téléphone réel (polices agrandies Huawei à vérifier).

## 1.0.401
- Le cercle gris visible en haut à droite sur la vidéo du propriétaire est le « dock de navigation » du système Huawei (bouton flottant), pas un élément de SiteTeam : il se désactive dans les réglages du téléphone (Accessibilité › Dock de navigation).
- Le tableau du jour plein écran garde le thème de l'application.

## 1.0.402
- Le radial des Plans s'affiche de 2 à 12 niveaux ; au-delà, seul le sélecteur de niveau reste.
- Le type d'ouvrage saisi est conservé tel quel (« Semelle isolée » et « Semelle filante » restent distincts) ; sans saisie, il est déduit du nom.
- Rendu non validé sur téléphone réel.

- 1.0.409 (design sobre) : vérifié sur les harnais (accueil Qualité, page service, Plans, journée de réception, matrice) ; les écrans moins fréquents peuvent garder des fonds sombres codés en dur — à signaler pour correction.
- 1.0.411 (design Bento) : vérifié dans un navigateur (360, 390 et 820 px) avec un espace fictif ; non vérifié sur téléphone réel (Huawei, Android 10). Les écrans ouverts par-dessus une rubrique (visionneuse de plan, éditeurs, 3D) gardent leur présentation.
