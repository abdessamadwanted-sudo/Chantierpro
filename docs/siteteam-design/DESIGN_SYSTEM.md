# Design System SiteTeam — proposition

## Identité et règles visuelles

La référence V2 fixe le Bleu Nuit, le Bleu Électrique et le Cyan. Le Cyan identifie le Service Qualité. Aucun violet dans les deux thèmes, les dégradés ou les accents de la maquette. Le prototype conserve la logique de cartes métier, de feuilles, de menus et de hiérarchie par couleur. L’accent métier identifie une famille et garde un libellé visible. Les états s’expriment toujours par texte, icône et couleur.

| Jeton | Sombre | Clair | Usage |
| --- | --- | --- | --- |
| Fond | `#10151E` | `#EDF2F8` | Application |
| Surface | `#172332` | `#FFFFFF` | Cartes, champs, listes |
| Panneau / surélévation | `#1B2B3E` / `#24384C` | `#F4F8FC` / `#E4EDF7` | Relief discret |
| Texte | `#F1F6FC` | `#142638` | Information et contraste |
| Secondaire | `#A8B9CC` | `#486079` | Métadonnées |
| Action | `#528EF0` | `#175BC0` | Bleu Électrique |
| Qualité | `#64D9ED` | `#087D96` | Cyan, pôle et parcours Qualité |
| Succès / attente / danger | `#38C98A` / `#F2BD61` / `#F16A74` | `#087B50` / `#9B6107` / `#B62838` | Statuts et contraintes |
| Séparateur | `#344E64` | `#BACDDD` | Bordures et limites |

Distinguer l’action pleine du texte des liens. En sombre, employer `#A6D0FF` pour les liens et le Bleu Nuit sur les boutons pleins. En clair, employer le Bleu Électrique pour les liens et du blanc sur les boutons pleins. Les raccourcis portent des pictogrammes linéaires et un libellé, avec le vert pour le terrain, le bleu pour les plans et le bleu pétrole pour les documents. Réserver le rouge aux alertes et à la destruction.

- Typographie système Inter si disponible, puis Segoe UI, Roboto et système. Texte 15–16 px, aides 13–14 px, titre d’écran 26–36 px, métriques 24–36 px en chiffres tabulaires. Proposer 200 % de zoom, chaînes longues et lecture RTL en recette.
- Échelle d’espacement 4, 8, 12, 16, 24, 32 px. Rayons 10 px pour champs, 14–18 px pour cartes. Cible minimale 44 × 44 px, viser 48 × 48 px pour les actions terrain. Icônes simples 18–24 px avec légende, pictogrammes métier colorés, même silhouette en clair et sombre. Reprendre `ui.js/icon` dans le produit après inventaire.
- Glass UI discret sur en-têtes et surfaces légères. Une surface opaque de repli doit toujours exister. Aucun flou requis pour interagir, aucune animation continue. Transitions opacity/transform de 120–180 ms. Respect du mouvement réduit. Pas d’ombre lourde par nœud du graphe. Le prototype utilise des fonds et dégradés CSS sans dépendance réseau.
- Vérifier WCAG AA, contraste, parcours clavier visible, récupération du focus, libellés et lecture des erreurs. Tables, graphe et plans acceptent un défilement local, pas un débordement global.

## Composants et états

Bouton principal par écran, bouton discret ou menu pour actions secondaires, désactivation avec motif explicite, formulaire à labels persistants et validation près du champ, carte métier avec titre et situation, badges textuels, sélecteur de contexte, onglets, tableau filtrable, ruban de raccourcis, arbre de dossier, fiche latérale et organigramme. Pour chaque composant prévoir survol, focus, actif, désactivé, chargement, vide, erreur, accès refusé, données hors ligne et conflit. Une confirmation vise la décision sensible et affiche le périmètre. Une suppression documentaire va vers la corbeille selon droits. Afficher l’indice actif dans les plans et l’état local/partagé de l’enregistrement.

## Cartographie

| Entrée | Pages et actions | Retours |
| --- | --- | --- |
| Accès | Connexion, inscription, récupération, onboarding, choix du pack | Retour à l’accès, reprise au dernier état vérifié |
| Contexte | Organisations et services, création ou invitation, changement d’espace | Vue d’accueil de l’espace actif |
| Accueil | Dashboard par pack et poste, raccourcis filtrés et préférences | Projet, fiche de tâche, équipe |
| Équipe Qualité | Organigramme, liste, zoom/déplacement, création de poste, fiche, N+1, invitations | Fil d’Ariane depuis projet ou service, retour focus au nœud |
| Terrain | Zones, lots, ouvrages, tâches, plans et annotations | Fiche de périmètre, dashboard individuel |
| Documents | Explorateur, recherche, versions, archive et corbeille | Dossier, document, origine du contrôle |
| Données | Tableaux, filtres, rapport et export | Vue filtrée et source des indicateurs |
| Contrôle | Super Admin, packs, services, quotas et historique | Contexte visible, simulation distincte des droits |
| Connect | Salons, agenda, réunion, appels, partage, tableau blanc et notes | Invitation, dossier ou organigramme d’origine |

## Recette du prototype

Ouvrir le fichier HTML local. Tester clair/sombre, choix d’un pack et d’un service, six rôles Qualité, réduction/réorganisation des raccourcis, navigation clavier et viewport téléphone 360 px. Dans Équipe, sélectionner un poste, modifier le zoom, déplacer horizontalement et ajouter un poste sous son N+1, puis simuler une invitation sur un poste vacant. Vérifier que les raccourcis restent distincts par contexte. Ouvrir chaque route et tester les contrôles fictifs de documents, plans et réunions. Les écrans simulés n’accèdent à aucun compte, média, stockage ou serveur. Le prototype ne persiste pas les changements après rechargement.
