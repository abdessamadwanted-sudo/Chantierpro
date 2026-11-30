# Préserver l’interface SiteTeam pendant la Phase 2

La V2 Bleu Cyan fournit une référence visuelle et des exemples d’interaction. La structure de référence reste celle de l’application sur `siteteam`. Qualité est le premier terrain d’étude, avec les volets Administratif, Terrain, Commun et tout autre volet disponible dans chaque contexte. Les maquettes présentent des parcours illustratifs. Une omission dans le prototype ne vaut jamais décision de retrait, de déplacement ou de fusion.

## Périmètre à conserver

| Élément | Référence actuelle | Preuve à fournir avant intégration |
| --- | --- | --- |
| Services et volets | `www/js/siteteam.js`, notamment `renderProjectTools`, `svcSplit` et `svcAcc` | Relever les services, leur ordre, leurs volets et les outils de chaque volet. Comparer les états ouvert, fermé, vide et restreint. |
| Structure par pack, organisation et service | `www/js/team.js`, `www/js/siteteam.js`, conditions de routage dans `www/js/app.js` | Comparer Basic, Pro, Business et Enterprise dans leurs contextes pertinents. Vérifier l’affichage par poste et droits effectifs, y compris quand un outil est masqué ou en lecture seule. |
| Menus, cartes et navigation | `www/js/ui.js`, `www/js/app.js`, `www/js/siteteam.js` | Vérifier les menus déroulants, les actions de carte, le retour, les accès directs et les destinations. Tester aussi clavier et tactile. |
| Organigramme et outils métier | `www/js/org.js`, `www/js/team.js`, `app.js/SECTIONS` | Comparer les nœuds, le zoom, le déplacement, les fiches et les actions disponibles. Retrouver chaque outil à son emplacement habituel avec les mêmes droits. |

Améliorer les composants en place par petites étapes. Appliquer la palette saturée Bleu Nuit, Bleu Électrique et Cyan, avec des dégradés CSS, des pictogrammes SVG et un effet Glass discret, sans violet. Prévoir une surface de repli sans flou pour les appareils Android modestes. Rattacher une nouvelle fonction au volet ou au parcours existant qui correspond à son usage, avec son point d’entrée et ses permissions explicités.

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
