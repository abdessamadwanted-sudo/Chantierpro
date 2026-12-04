# Quality 360° — Référence visuelle propriétaire V3 (4 décembre 2026)

**Normatif pour la couche UI de la candidate #381.** Ne pas substituer un thème générique ou pâle. Référence : trois captures du prototype ChatGPT fournies par le propriétaire le 04/12, hors chrome de ChatGPT et barre système. Les images originales contiennent du contexte personnel et ne sont pas recopiées dans ce dépôt public ; le rendu vectoriel et la palette ci-joints en transcrivent les zones utiles. Aucun nom de client ou donnée chantier réelle dans le prototype. Le français reste LTR (ne pas reproduire l'inversion RTL de la capture ChatGPT).

## Livrables
- `index.html` : référence HTML autonome avec navigation organigramme, bureaux, modules et exemples fictifs.
- `reference.css` : valeurs et composants CSS à transposer dans le scope Qualité existant (.q360). Ne pas importer globalement ni remplacer les styles des autres services.
- Aucun branchement Firebase, aucune mutation métier dans cette maquette. Ne pas intégrer les données fictives dans l'application.

## Couleurs normatives (échantillonnées/normalisées d'après les captures)
| Zone | HEX |
|---|---|
| Fond application existant (ne pas remplacer) | #13161D |
| Conteneur Intervenants | #0D1F33 |
| Entête Intervenants | #102C42 |
| Ligne organisation/service | #13283B |
| Fond panneau Qualité | #081525 |
| Carte pôle / outil Qualité | #17354D |
| Carte Directeur | #2058A6 |
| Cyan contour et pictogrammes | #67D4E8 |
| Connecteurs et accent | #22D3EE |
| Texte principal | #F2F7FC |
| Texte secondaire | #AFC0D0 |
| Séparateur | #344D65 |

Barre **générale** existante : garder ses vrais styles, couleurs, ordre, tailles, icônes et appui long. Les couleurs illustratives de la capture sont Plans #265DC2, Suivi #B72B48, Maquette #2566CE, Modèles #168447. Ne pas recolorer toute l'application en cyan ; aucun violet dans la nouvelle zone Qualité seulement. Pas de voile blanc, pas d'opacité globale, pas de dégradé gris/blanc, pas de flou réduisant le contraste. Ombre sombre subtile, aplats saturés, trait cyan net. Les zones désactivées restent lisibles et portent un état explicite.

## Organisation / interactions
- Préserver intégralement Accueil, Mes projets, header, logo, pack, navigation, Outils du projet et liste d'intervenants. Ne pas ajouter un second header concurrent.
- Dans Entreprise BTP > Service Qualité, panneau arrondi de 22px bord cyan 1.5px, titre, carte Directeur pleine largeur, connecteur cyan en T, deux pôles côte à côte (administratif / terrain), séparateur, grille de 3 modules par ligne.
- Carte Directeur pleine largeur bleu saturé, pictogramme blanc, poids 750 ; cartes pôles 132px min, pictogrammes cyan, libellés blancs. Tuiles 91px min, rayon 17px, pictogrammes SVG vectoriels 30px, espaces 10px, minimum tactile 44px. Sur desktop élargir la grille et le padding sans changer la hiérarchie.
- Plans, Maquette 3D, CPS : référentiel commun du projet, non supprimable par la personnalisation nominative. Ouverture des routes réelles, droits serveur. Ne pas dupliquer les documents.
- Organigramme réel : Directeur -> pôles -> postes/membres nominatifs ; N+1, postes vacants, délégation. Cliquer sur un poste ouvre son bureau autorisé, pas un menu mort. Exemples de la maquette uniquement.
- Bureau nominatif : ajouter/masquer/réordonner les modules autorisés (Suivi technique disponible aux administratifs autorisés), sans effacement des données. Aucun gain de permission par personnalisation. Persister par identité, organisation, projet, service dans le mécanisme validé ; états hors-ligne/révocation explicites.
- Administratif : dossiers/sous-dossiers libres (rapports labo, fiches réception, fonds de fouilles, terrassement, etc.) et actions existantes. Terrain : zones affectées, réceptions, bétonnage, décoffrage. Les dossiers ne contiennent pas de fausses données.
- Suivi : ouvrir les tableaux historiques, conserver exactement leur contenu, style, comportements (repères, PV, photos, croquis, partage, report, annulation). Réutiliser SuivisPerso/DocumentStudio/Quality Receptions. Pour nouveaux types : titres, colonnes/lignes, ordre, dimensions, orientation et export là où réellement supportés. Préserver identifiants et valeurs.
- Récolement : regroupement autorisé par zone/ouvrage/lot/période/nature, bordereau et export disponible. Distinguer le non implémenté.
- Ne jamais substituer des boutons sans action, ni annoncer BIM, GED, export ou communication opérationnels si non raccordés.

## Critères de recette visuelle
1. Captures du **vrai rendu intégré** Android/Chromium 360x800, 390x844, tablette 768px et desktop. Vérifier le header, le bandeau général, le panneau Qualité, deux pôles, un bureau administratif, un bureau terrain, la bibliothèque des modules, un tableau historique, un tableau personnalisé.
2. Comparer côte à côte avec index.html et les captures du propriétaire (sans chrome ChatGPT). Contrôler les aplats #081525, #17354D, #2058A6 et le contour #67D4E8 avec les styles calculés. Refuser le rendu délavé. Aucun violet dans le panneau Qualité, aucun fond blanc global, aucun texte tronqué. Les tableaux historiques conservent leurs couleurs propres.
3. Vérifier le contraste texte, la cible tactile 44px, la navigation retour, le scroll horizontal limité aux barres/tableaux, absence de débordement à 360px, et la non-régression des écrans hors Qualité.
4. Exécuter les tests réels et de permissions/révocation de la candidate #381 ; ne pas affaiblir le verdict. Respecter AGENTS.md et gate #354. Pas de fusion/publication automatique.

**Intégration :** importer les références dans la candidate #381 après revue de convergence. Les documents constituent le contrat UX, pas la preuve de fonctionnalités ou d'un APK publié. La PR de référence ne doit modifier ni le code applicatif ni le manifeste release. Les captures réelles intégrées sont exigées avant l'accord propriétaire.