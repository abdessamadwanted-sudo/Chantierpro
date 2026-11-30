# Espaces Qualité V3 · Suivi technique en recette

SiteTeam conserve son identifiant Android `com.siteteam.app`, ses bases locales et son mécanisme OTA. La recette utilise la même application avec des émulateurs et des comptes fictifs. Le tableau personnel réutilise l’écran **Suivi technique** et sa grille existante. Il est accessible dans **Mon espace** et, pour les responsables habilités, depuis la fiche d’un collaborateur dans l’organigramme. Il utilise la session Firebase du lecteur. La synthèse du responsable regroupe les zones déléguées. Chaque accès depuis une fiche cible uniquement la personne sélectionnée. L’accès s’ajoute aux parcours et volets Administratif, Terrain, Commun et aux autres volets des services.

## Référence Premium Glass V3

| Fichier de l’archive | Constat et décision de recette |
| --- | --- |
| `CODEX_HANDOFF.md` | Les exemples illustrent les besoins métier. Les noms de postes, le périmètre des échantillons et les étapes proposées servent à préparer les lots. Les accès effectifs sont déterminés par les règles Firebase. |
| `index.html` | La simulation change de profil par liste déroulante. SiteTeam conserve le compte authentifié et ouvre une consultation hiérarchique depuis la fiche existante. |
| `style.css` | Le lot reprend le Bleu Nuit, le Bleu Électrique et le Cyan dans un panneau local, avec dégradé, icônes SVG existantes, accordéons et contraste clair/sombre. Les surfaces ont un fond sans flou pour limiter le coût de rendu Android. |
| `app.js` | `allowed`, `scoped` et les actions en mémoire illustrent des parcours fictifs. Le filtrage client de l’exemple ne sert à aucune décision d’accès. Le panneau utilise les types, libellés, états et dates de `reception.js`. Il conserve les autres moteurs et vues historiques. |
| `README.md` et aperçus PNG | Utiliser les scénarios de comparaison T01/T02 et Direction avec des comptes fictifs indépendants. Les captures de CI proviennent de SiteTeam dans Chromium, dans le profil standard puis avec la fonction de recette activée. |

Le lot se base sur `siteteam` et applique les invariants de [la PR documentaire #374](https://github.com/abdessamadwanted-sudo/Chantierpro/pull/374). Les précédents lots Qualité sur les volets, l’organigramme et les raccourcis sont déjà intégrés. La branche Premium Glass historique est associée à [la PR #14 fermée](https://github.com/abdessamadwanted-sudo/Chantierpro/pull/14). Les nouveaux styles s’appliquent aux composants actuels quand le pilote est actif dans l’organisation.

## Données et autorisations du pilote

- `companies/{cid}/projects/{pid}/qualityReceptionScopes/{uid}` porte les zones accordées au membre. Le titulaire et l’administrateur peuvent lire l’habilitation. Le délégué authentifié peut lister les seules affectations qui le désignent. Les délégations historiques `supervised` sont conservées jusqu’à la première affectation administrée du titulaire.
- `companies/{cid}/projects/{pid}/qualityReceptionMembers/{uid}/zones/{zone}/receptions/{rid}` contient une journée de réception fictive par périmètre, au format du module d’origine. C’est la source unique du pilote. Aucun transfert de données, fichier copié, import historique ou double écriture. Le scénario émulateur provisionne ses données fictives et vérifie ensuite la gestion des habilitations via l’interface.
- Les règles vérifient l’organisation active, le membre, son service Qualité, le projet, l’abonnement, le droit Réception et le périmètre nominatif. Une consultation hiérarchique exige l’intersection des zones dûment attribuées à la cible et déléguées au lecteur. Un titulaire autorisé peut créer ses journées, ajouter ou modifier des lignes en brouillon ou après un renvoi. Les habilitations sont administrées depuis les fiches de l’organigramme. Les réceptions historiques gardent leurs chemins, règles et outils.
- La lecture utilise le serveur et charge les journées par tranche de 30 par tableau et zone. Elle ne verse aucune réception dans IndexedDB ou les sauvegardes. Le panneau efface l’affichage au passage hors ligne ou en arrière-plan. Il revalide à la réouverture, au retour au premier plan, via « Actualiser » et chaque minute sur la vue ouverte. Cette vue a un délai de rafraîchissement maximal d’une minute en ligne après une révocation. Les nouvelles lectures sont réévaluées côté serveur.
- Pour les organisations Business ou Enterprise, une délégation administrée est requise même pour la direction. Un intitulé de poste ou l’administration de l’organisation ne suffisent pas. Les règles Firestore et le service de transfert exigent `qualityV3 = true` sur le document de l’organisation. La valeur est absente par défaut et réservée à une administration serveur autorisée. La désactivation ferme l’accès et conserve les données déjà créées. Les autres organisations utilisent les parcours existants.

## Même écran, tableaux personnels

L’interface réutilise `renderReceptions` pour les onglets Réception et Bétonnage, la recherche, les filtres Niveau et Zone, l’indicateur PV et les groupes mois/jour montrés dans les références Android. `receptionGrid` rend la grille à colonnes du tableau journalier dans les vues projet et personnelle. Le sélecteur de périmètre permet à un responsable autorisé de retrouver une zone et son titulaire.

Le bouton « + » crée un tableau distinct par titulaire, zone, date et type. La date et le type déterminent l’identifiant Firestore pour empêcher une création concurrente en double. Le titulaire renseigne et corrige Niveau, Ouvrage, Statut, Observations et, selon le type, Réceptionné avec ou Classe béton. Firestore vérifie l’affectation de la zone, la révision et la modification d’une seule ligne. Les contrôles et les menus du tableau historique restent présents sur l’écran d’origine. Le tableau personnel accepte des références aux plans et pièces existants. Les téléversements privés utilisent le service de transfert de recette. Les tableaux personnalisés sont disponibles dans le bureau individuel. Leur intégration comme onglets du Suivi technique terrain reste à traiter.

## Affectations depuis l’organigramme

Dans la fiche Qualité, le bouton **Affectation Qualité** est disponible pour l’administrateur de l’organisation active. Il associe la fiche à un compte existant du service, à une ou plusieurs zones du projet et, si nécessaire, à un responsable délégué. Le niveau Réception 3 est requis pour déléguer la validation. Décocher toutes les zones retire l’affectation. La première affectation administrée remplace les délégations de la recette initiale. Les tables et leurs fichiers restent conservés.

La transaction compare la révision et ajoute au journal l’auteur, l’heure serveur, le compte délégué et les zones. Les règles séparent administration des affectations et lecture des tableaux. Une ancienne délégation de recette ne rétablit pas les accès d’un membre dont l’affectation a été retirée. Les règles réévaluent le service, le projet, les droits et la session active.

## Partage, exports et références existantes

- Le titulaire partage un tableau avec un compte Qualité nommé du même projet. Le destinataire ouvre la référence dans **Mon espace** avec sa propre session. Firestore autorise uniquement la lecture de ce tableau et vérifie les affectations actives. Le retrait invalide la référence pour les nouvelles lectures. Le titulaire retrouve les partages et les retraits récents dans l’historique du tableau. Une vue ouverte se ferme hors ligne, au passage en arrière-plan ou au prochain contrôle (30 secondes).
- Le titulaire peut exporter son tableau en PDF ou CSV après relecture serveur. Les moteurs d’export historiques sont réutilisés. L’export personnel porte sur les lignes du tableau et les cellules CSV susceptibles de déclencher une formule sont neutralisées. Sur Android, l’export utilise le sélecteur natif existant. Un fichier exporté reste sous la responsabilité de son destinataire.
- **Plans et pièces** rattache des éléments déjà synchronisés du projet par identifiant stable. Firestore vérifie l’existence de la source et le droit Plans ou Fichiers lors de l’association. À l’ouverture, le client relit la référence et la source côté serveur, puis vérifie la version locale. Aucun binaire n’est copié. Le titulaire peut retirer l’association, dont la trace reste consultable. Le partage nominatif du tableau n’inclut aucune référence ou pièce.

### Pièces privées dans la recette connectée

Le bouton **Pièces privées** est disponible si l’organisation est éligible, si l’application dispose d’un endpoint du service de transfert approuvé et si le stockage est activé. Le titulaire d’un brouillon ou d’un tableau renvoyé peut ajouter ou retirer des fichiers avec les droits Réception et Fichiers de modification. La consultation exige les droits lecture et une attribution ou délégation encore valide. Le partage d’une référence de tableau ne donne aucun octroi sur les fichiers privés.

Le service enregistre le fichier dans un chemin par organisation, projet, titulaire, zone et tableau. Il vérifie les droits au début du transfert et dans la transaction qui enregistre la pièce. Firestore expose les métadonnées aux seuls comptes habilités. Les clients écrivent les métadonnées via le service. Le retrait conserve une trace et invalide immédiatement les lectures au service, même si le retrait physique prend du retard. Un incident réseau au moment de l’enregistrement peut laisser un fichier non référencé inaccessible.

Le test de transfert couvre HTTP/2 et le stockage sur émulateurs, avec refus après désactivation de l’organisation. La configuration de distribution garde l’endpoint désactivé tant que #354 et le propriétaire n’ont pas validé le service. La configuration du service et de son bucket, le contrôle du compte de service et la validation sur Android font partie du passage en production.

## Bureau Qualité et éléments du jour

- Dans l’organigramme, l’option **Ouvrir l’espace administratif individuel** autorise un bureau nominatif, même quand le titulaire n’a aucune zone de réception. Une délégation est explicite et en lecture seule dans le bureau. Les règles revalident le projet actif, le service, l’affectation et les droits de chaque module. La révocation conserve les références et les tableaux. Aucune autorisation de réception n’est créée par ce bureau.
- Depuis **Mon espace**, le bureau ajoute une synthèse, la GED par références, les tâches du périmètre choisi et leurs échéances. Les pièces et tâches restent dans leurs moteurs historiques. Les modèles et lignes de tableaux individuels réutilisent Document Studio et le formulaire de saisie des Suivis. Les lignes sont enregistrées côté serveur avec horodatage, auteur et contrôle de concurrence. Les fichiers existants gardent leur chemin, leur propriétaire et leurs droits.
- **PV du jour** et **Photos du jour** rattachent le PDF ou l’image de projet déjà disponible. Chaque association est horodatée et révocable, et les associations spécifiques du jour sont verrouillées à la soumission. Avec le transfert privé activé, ces menus permettent aussi de déposer un PDF ou de sélectionner ou prendre une photo. L’intégration HTTP/2 est testée sur émulateurs. La prise de vue sur Android réel reste à valider.

## Premium Glass

La palette Bleu Nuit, Bleu Électrique et Cyan des deux références est appliquée aux composants réels du Service Qualité pour les organisations autorisées. Elle couvre les volets de service, l’organigramme et ses fiches, les filtres et groupes mensuels du Suivi technique, « Mon espace », les cartes de la Documentation Qualité existante et les menus de recette concernés et les outils existants de tâches et de planning. Le thème clair et sombre utilise les couleurs du mode actif. Les animations de chevrons suivent la préférence de mouvement et les surfaces conservent un fond lisible sans flou. Les autres volets, routes et thèmes restent disponibles.

## Soumission et validation

- Une journée provisionnée commence en brouillon. Avec le droit Réception au niveau 2 ou plus, le titulaire soumet sa journée et peut la soumettre de nouveau après renvoi. Un responsable distinct peut valider ou renvoyer pour correction avec le niveau 3 ou plus, une délégation sur la zone et l’autorisation explicite `review: true` pour le membre. Le bouton de consultation reste disponible aux responsables dont la délégation couvre uniquement la lecture.
- Firestore borne chaque écriture au champ `workflow`. Il exige l’état prédécesseur, la révision suivante, l’UID authentifié et l’heure du serveur. Les événements précédents sont conservés dans l’ordre et affichés dans l’historique. Une journée validée termine le circuit. Les règles refusent les écritures sur les lignes pendant une soumission ou une validation, les suppressions et l’auto-validation.
- La transaction vérifie la révision affichée et le contenu affichés avant d’écrire, y compris si Firestore relance la transaction suite à une écriture concurrente. En cas de refus ou de conflit, le panneau relit l’état effectif. Les actions de validation exigent une connexion. Les justificatifs et le motif de correction restent des travaux distincts.

## Reproduire la recette

1. Lancer les émulateurs Firebase Auth, Firestore et Storage avec `ci/firebase.json`, les règles extraites via `node ci/rules.mjs` et le projet fictif `siteteam`. Servir `www` sur le port local 8765 comme dans Tests SiteTeam.
2. Exécuter `node ci/rules-test.mjs`, puis `node ci/quality-receptions-test.mjs`. Le second test crée quatre comptes fictifs et vérifie SiteTeam avec Firebase Auth, Firestore et le navigateur.
3. Comparer les captures `ci-out/quality-v3`. Vérifier la vue personnelle T01 à 360 px, la création et l’édition d’un tableau distinct T02, le dépliage des mois, la coupure réseau, la vue consolidée, la fiche consultée en mode sombre et le circuit soumission → renvoi → nouvelle soumission → validation. Contrôler les quatre événements d’historique et l’UID authentifié après décision. Depuis une fiche d’organigramme, réaffecter une zone et vérifier la révocation. Tester PDF, CSV, partage et retrait avec deux comptes, et ouverture d’une pièce déjà synchronisée.
4. Vérifier en émulateur le parcours de la même application avant et après activation de l’organisation, dans un profil navigateur déjà utilisé. Vérifier la persistance d’une réception historique après redémarrage et le refus d’une lecture privée après désactivation. Exécuter `node --test ci/ota-compatibility.test.mjs` pour tester le chargement du paquet, une empreinte native incompatible, une archive incomplète et le retour au paquet installé. La future distribution suivra la procédure OTA existante dans une PR de publication distincte, après validation de #354 et accord du propriétaire.

## Lots suivants

| Lot | Dépendance et critères |
| --- | --- |
| Invitations, postes et sièges | Raccorder le poste vacant et le compte invité aux affectations Qualité après activation. Tester les cumuls et le dernier siège concurrent. |
| Réceptions complètes et tableaux | Étendre les références du jour à la génération directe de PV, intégrer les tableaux comme onglets Terrain et préparer la restauration. Vérifier report d’ouvrages, consolidation, corbeille, export et restauration avec une politique serveur applicable à chaque jour et à chaque pièce liée. Valider une stratégie de migration avant de toucher aux réceptions historiques, qui peuvent mélanger plusieurs zones. |
| Postes administratifs, documents, planning et tâches | Étendre le bureau livré aux dossiers et à l’archivage avancés, à l’affectation des tâches par le responsable, au Gantt individuel et aux exports des registres. Tester les accès nominatifs et partagés, l’absence de validation technique par défaut et la conservation du hors ligne historique. |
| Plans, annotations et calques | Garder une seule référence immuable du plan et historiser les versions de calques avec attribution. Vérifier les droits sur les annotations et objets via le transfert #373 sur Firebase et Cloud Run de recette. |
| Cache, migration et déploiement | Valider le cloisonnement IndexedDB, les brouillons hors ligne, les suppressions, les sauvegardes et l’audit des consultations. Tester Android réel et obtenir l’accord du propriétaire ainsi que la validation de [#354](https://github.com/abdessamadwanted-sudo/Chantierpro/issues/354) avant toute ouverture. |
