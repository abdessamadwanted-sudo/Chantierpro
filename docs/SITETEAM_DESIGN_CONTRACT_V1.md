# SiteTeam — Contrat de design V1 (Quantum Glass 360°)

Statut : **contractuel**, décidé par le propriétaire le 08/12/2026. Il s'applique à toute évolution de l'interface de SiteTeam à partir de la 1.0.361.

## 1. Références officielles
Le prototype interactif, son code, les captures et la vidéo sont la référence de conception. Une interface « inspirée » ne suffit pas : l'identité visuelle, la qualité graphique et les comportements doivent être reproduits fidèlement.

| Référence | Fichier dans le dépôt |
|---|---|
| Capture prioritaire de la liste | `docs/quantum-glass/references/PRIORITE_liste.jpg` |
| Vidéo prioritaire du radar (3,26 s, thème Matrix) | `docs/quantum-glass/references/PRIORITE_motion.mp4` et `PRIORITE_motion_frames.jpg` |
| Prototype interactif (HTML, CSS, JS) | `docs/quantum-glass/prototype/` |
| Jetons du design system | `docs/quantum-glass/tokens.css` |
| Contrat et recette d'origine | `docs/quantum-glass/CONTRAT_ORIGINAL.md`, `RECETTE_ORIGINALE.md` |

Les références Wanted AI ne servent qu'à la qualité graphique et au mouvement, jamais à son graphe d'identités.

## 2. Obligations
1. Réutiliser le CSS, les SVG, les composants et le JavaScript du prototype autant que possible. L'implémentation est `www/js/quantum-nav.js` et `www/css/quantum-glass.css`, issue du prototype.
2. Quantum Glass : fond Obsidian `#080b15`, surfaces `#141829`, bordures `#333951`, texte `#e7eaf8`. Ni fond blanc, ni bleu marine uniforme, ni néon excessif.
3. Couleurs multicolores conservées en thème Quantum (violet électrique `#bd8cff`, cyan `#42e4ff`, émeraude `#64f2b0`, ambre `#ffb45e`, saphir `#709aff`, rose `#f58bc7`). Thèmes monochromes : Amethyst, Sapphire, Matrix (vert `#49ff82`).
4. Icônes de dossiers Crystal 3D en relief (dégradés, reflet, ombre), pictogramme dédié à chaque métier.
5. Radar animé (décision du propriétaire 1.0.363 : le balayage rotatif est retiré) : anneau segmenté 18–24 s (22 s), particules 2–4 s le long des rayons, nœuds immobiles, transitions 160–280 ms. Seuls `transform` et `opacity` sont animés. Les animations sont suspendues hors écran, coupées par `prefers-reduced-motion` et par l'option « Éco ».
6. Trois modes de navigation conservés : **Radial**, **Liste**, **Icônes 3D**, plus fil d'Ariane, retour, recherche et menu déroulant. Le graphe n'est jamais obligatoire.
7. Liste : cartes pleine largeur `#16192b`, rayon 14 px, hauteur compacte 54–70 px, icône dans un carré teinté de 38 px, chevron de la même couleur (décision du propriétaire 1.0.362 : plus compact). Miroir en RTL (icône à droite, chevron à gauche).
8. Arborescence réelle : identifiants stables = routes existantes, déjà filtrées par les droits. Une catégorie ne contient que ses enfants. Une destination finale ouvre immédiatement le vrai module (Suivi technique ouvre le vrai tableau, jamais un écran graphique vide). Au-delà de huit enfants, le radar se pagine et la liste complète reste disponible.
9. Aucune fonctionnalité historique supprimée. Le header et la barre de raccourcis historiques sont conservés.
10. Cibles tactiles ≥ 44 px, libellés sans troncature, corps 14–16 px, contraste lisible, navigation au clavier. Les couleurs décoratives ne remplacent jamais un statut métier (texte et icône).
11. Aucune dépendance à un CDN. Polices locales si présentes (Rajdhani, Orbitron, JetBrains Mono), sinon piles système. Compatible WebView Android 10, SVG/CSS/JS vanilla.

### Maquette « Design Protocol » (vidéo du propriétaire, 08/12/2026)
- En-tête du hub : bouton accueil à gauche, titre du module coloré par le thème avec fil d'Ariane « SiteTeam / Service Qualité », bouton retour à droite.
- Thème choisi dans une liste déroulante « Quantum // Design Protocol » (Quantum, Amethyst, Sapphire, Matrix). Onglets Liste · Icônes 3D · Radial.
- HUD : `// ACTIVE_MODULE`, `N NODES`, `[ SELECT CATEGORY ]`, `QUANTUM_ENGINE / READY`, puis « N catégories ». Décision du propriétaire (1.0.362) : `[ CATEGORY_NAVIGATION.EXE ]`, `360°` et `[ MODULE_EXPLORER ]` sont retirés ; le sélecteur Liste · Icônes 3D · Radial se place dans le cadre du graphique, en haut ; le radar est centré et fixe (sticky) sur téléphone.
- Barre de raccourcis historique (Maquette 3D, Suivi technique, Plans, Bibliothèque…) en tuiles de verre sombre avec pictogrammes fins, mêmes routes qu'avant.
- Sur téléphone, le titre du projet et les accès directs existants restent visibles mais sur une seule ligne compacte, afin que le radar soit visible dès l'ouverture.

## 3. Visual Acceptance Gate (obligatoire avant toute publication)
Une CI fonctionnelle verte ne vaut pas validation graphique.

1. `node ci/visual-contract.mjs` rend le vrai CSS et le vrai JavaScript de `www/` sur 360, 412, 820 et 1440 px. Il mesure la conformité (couleur des cartes comparée à la capture de référence, rayons, tailles, chevauchements, cibles tactiles, mouvement, thèmes, RTL, clavier, recherche, menu déroulant, changement de catégorie, accès direct aux routes, mouvement réduit, mode Éco) et échoue au moindre écart. Il enregistre captures, extraits de radar et vidéo dans `ci-out/visual/` (artefact « resultats-tests » de la CI).
2. Le parcours complet `ci/quality-receptions-test.mjs` vérifie dans l'application intégrée que chaque nœud correspond à une route réelle, que les trois modes et les quatre thèmes existent.
3. Avant publication, les captures produites sont comparées visuellement aux références. En cas de non-conformité : identifier précisément les différences, corriger les composants concernés, relancer les tests visuels et fonctionnels, répéter jusqu'à satisfaction. **Une version graphiquement dégradée n'est jamais publiée**, même si les fonctionnalités sont opérationnelles.
4. Toute modification des jetons ou des composants Quantum met à jour ce fichier, le script et les références dans la même PR.

## 4. Limites connues
- Les captures de la CI utilisent un harnais avec données fictives et le vrai code de l'application ; elles ne remplacent pas la recette sur un téléphone Android réel, à consigner dans le ticket #354.
- Le service Travaux n'a pas encore de hub Quantum : le composant est générique (registre de nœuds), mais le registre Travaux doit être construit sur les routes Travaux réelles avant intégration. Voir `docs/KNOWN_ISSUES.md`.
