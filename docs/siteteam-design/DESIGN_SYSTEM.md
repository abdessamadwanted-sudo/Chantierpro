# Design System SiteTeam — proposition

## Identité et règles visuelles

Le prototype reprend le bleu d’action, la base ardoise et l’accent violet des outils Qualité. Il conserve la logique de cartes métier, de feuilles, de menus et de hiérarchie par couleur. L’accent métier identifie une famille et garde un libellé visible. Les états s’expriment toujours par texte, icône et couleur.

| Jeton | Sombre | Clair | Usage |
| --- | --- | --- | --- |
| Fond | `#0d1422` | `#eef2f9` | Application |
| Surface | `#172235` | `#ffffff` | Cartes, champs, listes |
| Texte | `#edf2fc` | `#172238` | Information et contraste |
| Secondaire | `#a9b7cc` | `#455873` | Métadonnées |
| Action | `#a8c4ff` | `#214fa6` | Action et mise au point |
| Qualité | `#cbb5ff` | `#6439a2` | Pôle et parcours Qualité |
| Succès / attente / danger | `#80dbba` / `#f3cb85` / `#ffa1ad` | `#166d54` / `#794a06` / `#9d2638` | Statut et alertes |
| Séparateur | `#344563` | `#d6deed` | Bordures et limites |

- Typographie système Inter si disponible, puis Segoe UI, Roboto et système. Texte 15–16 px, aides 13–14 px, titre d’écran 26–36 px, métriques 24–36 px en chiffres tabulaires. Proposer 200 % de zoom, chaînes longues et lecture RTL en recette.
- Échelle d’espacement 4, 8, 12, 16, 24, 32 px. Rayons 10 px pour champs, 14–18 px pour cartes. Cible min. 44 × 44 px pour les actions terrain. Icônes simples 18–24 px avec légende, pictogrammes métier colorés, même silhouette en clair et sombre. Reprendre `ui.js/icon` dans le produit après inventaire.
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

Ouvrir le fichier HTML local. Tester clair/sombre, choix d’un pack et d’un service, six rôles Qualité, réduction/réorganisation des raccourcis, navigation clavier et viewport téléphone 360 px. Dans Équipe, sélectionner un poste, modifier le zoom, déplacer horizontalement et ajouter un poste sous son N+1. Ouvrir chaque route et tester les contrôles fictifs de documents, plans et réunions. Les écrans simulés n’accèdent à aucun compte, média, stockage ou serveur. Le prototype ne persiste pas les changements après rechargement.
