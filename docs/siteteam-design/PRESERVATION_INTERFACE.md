# Préserver l’interface SiteTeam pendant la Phase 2

La V2 Bleu Cyan fournit une référence visuelle et des exemples d’interaction. La structure de référence reste celle de l’application sur `siteteam`. Qualité est le premier terrain d’étude, avec les volets Administratif, Terrain, Commun et tout autre volet disponible dans chaque contexte. Les maquettes présentent des parcours illustratifs. Une omission dans le prototype ne vaut jamais décision de retrait, de déplacement ou de fusion.

## Périmètre à conserver

| Élément | Référence actuelle | Preuve à fournir avant intégration |
| --- | --- | --- |
| Services et volets | `www/js/siteteam.js`, notamment `renderProjectTools`, `svcSplit` et `svcAcc` | Relever les services, leur ordre, leurs volets et les outils de chaque volet. Comparer les états ouvert, fermé, vide et restreint. |
| Structure par pack, organisation et service | `www/js/team.js`, `www/js/siteteam.js`, conditions de routage dans `www/js/app.js` | Comparer Basic, Pro, Business et Enterprise dans leurs contextes pertinents. Vérifier l’affichage par poste et droits effectifs, y compris quand un outil est masqué ou en lecture seule. |
| Menus, cartes et navigation | `www/js/ui.js`, `www/js/app.js`, `www/js/siteteam.js` | Vérifier les menus déroulants, les actions de carte, le retour, les accès directs et les destinations. Tester aussi clavier et tactile. |
| Organigramme et outils métier | `www/js/org.js`, `www/js/team.js`, `app.js/SECTIONS` | Comparer les nœuds, le zoom, le déplacement, les fiches et les actions disponibles. Retrouver chaque outil à son emplacement habituel avec les mêmes droits. |

Améliorer les composants en place par petites étapes. Appliquer la palette saturée Bleu Nuit, Bleu Électrique et Cyan, avec des dégradés CSS haute définition, des icônes vectorielles SVG et un effet Glass maîtrisé, sans violet. Prévoir une surface de repli sans flou pour les appareils Android modestes. Rattacher une nouvelle fonction au volet ou au parcours existant qui correspond à son usage, avec son point d’entrée et ses permissions explicités.

## Correspondance des écrans

Les identifiants ci-dessous désignent les entrées existantes de `SECTIONS` dans `www/js/app.js`, sauf indication contraire. Les ajouts proposés commencent par Qualité et restent à valider sur maquette. L’inventaire de chaque service et de ses volets complète cette carte avant intégration.

| Écran actuel et point d’entrée | Écran ou ajout proposé | Parcours à retrouver |
| --- | --- | --- |
| Tableau de bord projet (`dashboard`) et Tableau de bord depuis « Plus » (`ST.openDash`, dans `www/js/siteteam.js`) | Indicateurs projet et vues Qualité par responsabilité depuis le tableau de bord existant | Chaque point d’entrée, les cartes actuelles et leurs actions, ainsi que le retour depuis « Plus ». |
| Outils du projet (`ptools`, `ST.renderProjectTools`) | Accès complémentaire à une synthèse du service Qualité | Les volets Administratif, Terrain, Commun et tout autre volet présent, avec leurs outils, les menus déroulants, la barre de raccourcis et les états ouvert ou fermé. Aucun renvoi automatique vers le dashboard. |
| Organigramme (`org`, `renderOrg` dans `www/js/org.js`) et Équipe (`team`) | Pôles et postes configurables dans l’organigramme, avec accès à la vue individuelle depuis la fiche autorisée | Les sélecteurs, le zoom, le déplacement, la navigation des nœuds, les fiches et les actions d’équipe. La fiche reste accessible indépendamment du dashboard. |
| Mon espace (`monespace`) | Synthèse du poste en complément des missions et responsabilités | L’accès direct, les droits existants et les missions. Les indicateurs mènent à l’écran métier d’origine. |
| Organisations du projet (`orgs`) | Contexte d’organisation et de service affiché dans la synthèse | Les sélecteurs, les actions de partenariat et le contexte actif. Changer de vue conserve l’organisation sélectionnée, sauf action explicite de l’utilisateur. |
| Plans (`plans`), Suivi technique (`reception`, `beton`), PV & contrôles (`forms`), Laboratoire (`labo`) | Indicateurs et files d’actions pour le terrain et la validation | L’ouverture directe des outils, les sous-vues, les actions métier existantes et leurs permissions. Un lien vers un contrôle ouvert depuis une carte mène à l’outil autorisé correspondant. |
| Réserves / Tâches (`tasks`), Planning (`planning`), Table de projet (`tabproj`) et Historique (`histo`) | Alertes d’échéance, suivi des écarts et reporting | Les listes, filtres, vues d’origine, droits et accès à l’historique. Les compteurs renvoient aux vues autorisées. |
| Documentation & archives (`docq`, `ST.renderDocs`) et Fichiers (`fichiers`) | Synthèse de complétude et nouveaux usages GED dans les parcours documentaires | Les accès distincts, les menus et les actions de chaque écran avec les droits existants. |

Pour chaque ligne, rejouer les parcours avant/après dans les packs et contextes concernés à partir de données fictives. Vérifier les destinations des routes et raccourcis, le retour, les cartes, les menus, les états des volets, le clavier et le tactile. Vérifier l’accès positif et le refus avec un compte restreint, ainsi que le comportement hors ligne là où il existe. Un nouveau dashboard peut devenir un accès supplémentaire uniquement après validation de sa maquette et des comparatifs par le propriétaire.

## Fiche de comparaison pour chaque proposition

| Champ | À renseigner |
| --- | --- |
| Contexte | Pack, type d’organisation, service, poste, droits, écran et viewport |
| Existant | Route, composant, liste ordonnée des volets et outils, interactions, capture ou test de référence |
| Proposition | Maquette, composants conservés, changements visuels et emplacement des nouvelles fonctions |
| Écarts | Tout ajout, suppression, déplacement, fusion ou remplacement d’outil. Préciser l’impact sur la navigation, les permissions et le hors-ligne. |
| Vérification | Comparatif côte à côte, inventaire avant/après et scénarios de non-régression pour chaque contexte affecté |
| Décision | Validation explicite du propriétaire pour les changements graphiques et structurels. Noter le périmètre accepté. |

Toute suppression, tout déplacement, toute fusion ou tout remplacement d’outil exige un accord préalable du propriétaire. Les captures et l’inventaire de référence se font avec des données fictives. L’intégration reste conditionnée à la validation réelle de [l’issue #354](https://github.com/abdessamadwanted-sudo/Chantierpro/issues/354) et à l’accord du propriétaire sur la proposition. Le travail en cours reste documentaire.
