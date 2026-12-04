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

## Rectificatif propriétaire V3.1 — PRIORITAIRE sur toute représentation antérieure (04/12/2026)
**Une seule barre d'outils : la vraie barre historique SiteTeam.** Le propriétaire refuse les trois petites tuiles Plans / Maquette 3D / CPS sous le titre Qualité, visibles dans la capture de recette. Ce bloc `common()` / `.q-common` doit disparaître de l'accueil, des bureaux et des sous-pages. Dans `www/js/siteteam.js`, réutiliser strictement `ST.renderProjectTools`, `.st-qa`, `.st-qa-b`, `qaSpecOf`, `qaSave`, les vraies icônes et les gestes d'appui long. Garder le bandeau hors du panneau Qualité, en haut de l'écran projet, y compris en contexte service lorsque prévu par la navigation existante. Ne pas écraser les préférences `qa.ord`, `qa.hid`, `qa.add`. Ne pas reconstruire une imitation de ce bandeau. Plans et Maquette 3D restent des outils généraux disponibles via les routes historiques. Le bandeau reste personnalisable comme avant.
**CPS** : classer dans le référentiel commun > Documentation technique > CPS & Normes (route existante `clauses`), avec PAQ & Procédures, Agréments & Visas, Archives & DOE ; les rubriques non raccordées sont indiquées comme telles. Ce classement n'est pas un bureau personnel. Ne pas forcer CPS dans la barre du haut ; un raccourci déjà choisi par l'utilisateur n'est pas supprimé.
Catégories du service : Management (Direction, organigramme, bureaux, tâches, planning), Technique (Suivi technique, tableaux, organisation spatiale), Documentation (GED, dossiers ouvrages, récolement, références communes). Les deux pôles et les six tuiles principales restent visibles dans la même disposition.
**Couleurs** : Directeur = fond bleu #2058A6 (pas cyan), texte et icône blanc ; pôles et tuiles = #17354D ; cyan réservé au trait, connecteur et pictogrammes. Vérifier `getComputedStyle` et la cascade globale dans le vrai WebView : pas de gradient cyan imposé par un style button global, pas de voile ni de surbrillance permanente. Utiliser des sélecteurs spécifiques au composant sans modifier le thème global.
**Recette bloquante** : capture entière depuis le vrai header Outils du projet jusqu'aux catégories sous l'organigramme (pas un crop du panneau). Tester appui long, ajout/retrait/réorganisation, ouverture Plans/Maquette/CPS selon droits, absence de `.q-common`, classement commun CPS, navigation bureau/retour. Comparer avec le screenshot du propriétaire du vrai SiteTeam, non avec une maquette seule.

## V4 — contrat complet des bureaux, 4 décembre 2026
Ce rectificatif complète V3.1. Une seule barre générale historique, sans mini-barre dans Qualité. Le prototype `index.html` contient désormais les parcours complets de référence (données fictives, session mémoire, aucun Firebase). Les écrans métier de production doivent utiliser les moteurs existants, sans copier la logique de démonstration.

| Écran | Critère d'acceptation |
|---|---|
| Projet / service | Vrai header et vraie barre st-qa multicolore, organigramme central, six tuiles, catégories Management / Technique / Documentation technique. Aucun double bandeau. |
| Direction | Accès aux pôles, postes, N+1, bureaux autorisés. Pas de compte emprunté. |
| Pôle administratif / terrain | Liste nominative des personnes et postes vacants ; ouvrir le bureau correspondant. |
| Bureau individuel | Carte d'identité #17354D, titre blanc, pictogramme et état cyan ; modules réordonnables, arborescence, navigation retour. |
| Classement administratif | Modèle facultatif : Laboratoire (béton 7j/28j, compactage, sols), Terrassement (fonds de fouilles, fiches, PV topo), Gros œuvre (réceptions ferraillage, bétonnage, PV), Documentation (agréments, CPS/normes comme lien commun, PAQ), Récolement (préparation, validés, archives). Créer/renommer/sous-dossiers librement. Ne pas imposer ces noms ni dupliquer le CPS. |
| Plans de ma zone | Liste des zones réellement affectées, références filtrées au référentiel plans commun, rubrique documents à classer si autorisée. Ne jamais créer de faux plan. |
| Bibliothèque de modules | Ajout, retrait visuel, ordre et restauration ; Suivi technique accessible aux administratifs autorisés. Pas de suppression des données ni élévation de droits. |
| Suivi technique | Tableaux historiques inchangés, types nouveaux, renommer, colonnes/lignes, déplacer, affichage horizontal/vertical, dimensions ; reprendre les fonctionnalités testées, signaler celles non disponibles. Identifiants stables, aucune perte de données, permissions et conflit de révision. |
| Récolement | Sélection réelle par ouvrage, zone, niveau, lot, période, nature ; pièces manquantes, sommaire, bordereau et formats existants. Aucun export fictif. |

### Design strict
Toutes les nouvelles pages (bureau, GED, dossiers, personnalisation, tableaux personnalisés, récolement) reprennent les mêmes jetons V3.1 : fond #081525, carte #17354D, directeur #2058A6, contour #67D4E8, accent #22D3EE. Titre lisible, 44px de cible tactile, pictogrammes SVG, pas de violet, pas de filtre lumineux, pas de style bouton global qui transforme le bleu en cyan. Le tableau historique conserve son propre thème. L'interface française est LTR. Vérifier le rendu réel avec styles calculés et captures entières, pas seulement le fichier de référence.

### Recette fonctionnelle à fournir dans #381
- Parcours intégral depuis Mes projets, ouvrir Qualité > administratif > bureau > dossier > sous-dossier, créer/renommer, importer une pièce fictive de test dans l'environnement isolé et vérifier persistance/révocation.
- Qualité > terrain > technicien > plans de zone > plan réellement autorisé ; un utilisateur hors périmètre ne doit pas voir les données.
- Ajouter Suivi technique à un bureau administratif autorisé, le retirer et le réajouter sans perte. Tester l'ordre et la restauration.
- Ouvrir un tableau historique puis créer un type personnalisé (fonds de fouilles), saisir une ligne, changer noms/ordre, tester dimensions et orientation si livrées. Vérifier les valeurs inchangées et les exports réellement supportés.
- Préparer un récolement à partir des pièces autorisées ; tester le bordereau et ne pas annoncer PDF/ZIP tant que non réalisés.
- Captures complètes des huit parcours sur Android/Chromium 360/390/768px + desktop. CI stricte, APK de recette, gate #354 et décision du propriétaire avant publication.
- La référence est un contrat UX et non une preuve de fonctionnement sur Android ou en production.


## Intégration réelle V4 — complément
Le CSS de cette référence inclut les règles opaques du correctif applicatif. Les catégories et le profil de bureau de la candidate lisent les DTO autorisés ; le prototype reste fictif. Les différences métier non raccordées sont documentées dans QUALITY_360_FINAL_INTEGRATION.md.
