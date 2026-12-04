# Quality 360° Enterprise · candidate de recette

Cette branche converge sur la candidate #380 (incluant #378 et #379) et reprend le Design V4 de #382 et le commit applicatif `6a69fea`. La barre horizontale du projet, son appui long, l’accueil, la sélection du pack et l’arbre des intervenants conservent leurs points d’entrée. Quality 360° reste derrière l’habilitation Entreprise, projet, Service Qualité et flag de pilote.

| Fonction | État de la candidate |
| --- | --- |
| Interface Quality 360° | Panneau monté dans le Service Qualité sous `.q360.qv3`, CSS normatif et pictogrammes SVG repris de la référence. Le header et la barre générale restent les éléments SiteTeam. Parcours et captures à 360, 390, 768 et 1280 px. |
| Plans 2D, maquette 3D, CPS | Référentiel commun, accès aux moteurs et routes existants selon permission. Aucun de ces trois outils dans le catalogue personnel. |
| Organigramme | Pôles administratif et terrain, Directeur Qualité, N+1 existant, fiches interactives et affectations via les contrôles existants. Les administrateurs habilités peuvent ajouter un poste vacant et le déclarer pourvu dans la fiche avant l'affectation nominative. |
| Espaces et raccourcis | Ajout, masquage, déplacement et restauration des raccourcis autorisés. Les préférences résident sur l’appareil par compte, organisation, projet et service. Aucun contenu métier n’est stocké dans ces réglages. Pas de synchronisation des préférences entre appareils. |
| Suivi technique historique | Réception ferraillage, Programme de bétonnage et Décoffrage par les routes existantes. Les onglets SuivisPerso historiques restent accessibles depuis Suivi technique. |
| Registres nominatifs | Création, renommage, ajout et renommage de colonnes, réorganisation des colonnes avec les mêmes identifiants, édition des valeurs et de la date, copie de ligne avec nouvel identifiant, tri et filtre sur les 100 dernières lignes chargées. Export PDF ou XLSX pour le titulaire après relecture serveur. La réception nominative conserve ses outils existants pour les pièces, photos et références de plans. |
| Tableaux avancés | Le registre offre les vues horizontale et verticale et le réglage de largeur des colonnes et de hauteur des lignes pour l’affichage. Le déplacement de lignes entre tableaux et le changement du type d’une colonne existante restent à traiter. Les types continuent à être choisis à la création de la colonne. |
| Bureau documentaire | Raccourcis vers la GED et les références de bureau. Affichage des sous-dossiers déjà présents dans les références. Le classement par partie d’ouvrage et rubriques, l’ajout de pièces, les scans existants et le déplacement par rubrique s’effectuent dans la GED du projet. |
| GED avancée | Arborescence personnelle libre, création, renommage, copie et déplacement de classements de références existantes, avec rattachement après contrôle serveur. Les dossiers et classements locaux se conservent sur l’appareil, par compte et projet. L’import et le scan passent par la GED existante. La synchronisation des dossiers personnels entre appareils, la duplication des fichiers binaires et le partage de dossiers sont hors de cette candidate. |
| Récolement disponible | Sélection des références lisibles du bureau, sommaire et bordereau Excel par ouvrage, zone, niveau, lot, période ou nature. Les métadonnées manquantes sont signalées. Le contrôle exhaustif des pièces attendues par ouvrage et les formats PDF/ZIP de récolement restent hors du lot. |
| Supervision | Indicateurs réels bornés aux autorisations et à la couverture indiquée dans le tableau de bord. Aucun compteur simulé. |

## Référence propriétaire V4

Le parcours Plans de ma zone expose les derniers indices portant une zone ou reliés à un local avec zone explicite. Il recoupe les affectations serveur et vérifie la révision locale avant l’ouverture dans le lecteur existant. Les plans sans métadonnée de rattachement restent accessibles selon leurs droits via le référentiel commun.

Les [sources de #382](quality360-visual-v3/index.html) restent consultables en documentation. Le CSS normatif est repris à l’identique sous `www/css/quality360.css`, les symboles SVG sont repris avec des identifiants préfixés. L’interface intégrée reprend la structure de la référence et obtient ses libellés métier, ses droits et ses actions du projet actif.

## Recette Android et gate #354

1. Télécharger l’artefact de recette du commit testé. Vérifier `SHA256SUMS`, `SOURCE_COMMIT` et le paquet `com.siteteam.app.staging`. Installer le profil fictif à côté de l’application officielle pour valider le démarrage. Le profil fictif ne permet pas de tester la connexion réelle.
2. Pour la recette connectée, construire ce même arbre avec un Firebase de test et le service Cloud Run isolé. Appliquer les règles de recette à ce projet exclusivement. Suivre le [protocole #354](QUALITY_360_RECETTE_354.md) et la [matrice Android](BETA_ANDROID_VALIDATION.md).
3. Sur deux appareils, ouvrir un projet fictif. Comparer l’accueil, les raccourcis généraux et l’arbre des intervenants. Dans Quality 360°, créer un poste vacant, le pourvoir et lui affecter un compte fictif. Vérifier qu’un technicien extérieur au périmètre reste refusé, puis retirer la délégation dans une session ouverte.
4. Ajouter, masquer et réordonner les modules. Contrôler que les données survivent à la réouverture et au changement d’identité. Créer un registre avec deux colonnes, les permuter, copier une ligne, filtrer, trier et ouvrir les exports. Rejouer les trois tableaux historiques avec pièces, PV, croquis et plans fictifs.
5. Vérifier GED, bordereau, transferts positifs et refus, coupure réseau, resynchronisation, restauration depuis une sauvegarde fictive et repli OTA isolé. Relever les preuves et comparer les règles déployées en lecture seule. Conserver la production et Chantier hors du projet Staging.

La CI et l’APK de profil fictif couvrent la recette automatisée. Firebase, Cloud Run, Storage déployés, Android réel, restauration sur appareil et repli OTA réel restent ouverts dans #354. La publication et la fusion demandent la décision finale du propriétaire.

| Groupe de critères #354 | Preuve présente et validation restante |
| --- | --- |
| Phase 0 · #353, F2–F5, concurrence, cache et tombstones | Correctifs intégrés dans la base de la candidate. Suite automatisée de non-régression. Le pointage F2–F5 et la preuve de non-perte sur deux appareils restent ouverts dans l’issue. |
| Phase 0 · hors ligne et changement d’espace | Scénarios automatisés de perte de connexion, reconnexion, isolation et révocation. Rejouer interruption et changement d’identité avec deux appareils. |
| Phase 0 · migrations, sauvegarde, restauration et OTA | Tests IndexedDB et compatibilité OTA du dépôt. Restauration sur Android, signature de distribution, réinstallation et rollback sur canal de recette restent à valider. |
| Phase 0 · PDF et performance | Gestes, lecture multipage et SVG vérifiés en Chromium. Mesures RAM Android, PDF A0, quotas et consommation Firebase/IndexedDB à relever sur le profil connecté. |
| Phase 1 · identité, Super Admin, Pack Manager | Parcours et refus automatisés. Confirmer récupération du même UID, code nominatif à usage unique, révocation, journal et accès d’urgence dans le projet isolé. |
| Phase 1 · Firestore, Storage, Cloud Run, Drive et Chantier | Tests sur émulateurs et transfert authentifié. Comparaison des règles réellement déployées, transfert et révocation sur Cloud Run, ancien accès Drive, migration des références et témoin Chantier à valider. |
| Phase 1 · charge et autorisation de diffusion | Charge progressive et budget à mesurer. Appareils réels, restauration démontrée et décision propriétaire restent requis avant toute invitation bêta. |


## Correctif graphique V4 propriétaire
Le panneau applicatif n'a plus de mini-bandeau. La barre historique de projet reste inchangée. CPS & Normes est une destination du référentiel commun dans Documentation technique ; Management et Technique sont des catégories sous les six tuiles. La palette opaque est appliquée dans le CSS réel, y compris les bureaux Qualité existants. Le bureau courant affiche l'identité et les zones issues des DTO autorisés, ainsi que le classement existant si accessible. Les opérations GED restent dans les moteurs autorisés. La page de plans est une destination commune : le filtrage automatique par zone, l'arborescence libre avancée, les dimensions/transposition des registres et le récolement complet ne sont pas revendiqués. Les assertions visuelles et de bandeau ont été ajoutées ; leur verdict CI et l'Android réel restent à obtenir.
