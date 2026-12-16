# Plan directeur SiteTeam Quality Management

Qualité est le premier service de référence. Il doit démontrer la continuité entre équipe, périmètres, travail terrain, validation, preuve et historique. Les autres services pourront réutiliser les moteurs et ajouter leurs propres modèles. Seules des données fictives entrent dans les ateliers et prototypes.

## Organigramme et responsabilités

L’organigramme existant devient le point d’entrée. Réutiliser les vues par service et hiérarchie, zoom/déplacement, `managePostes`, la fiche membre, `memberForm` et `Affectations.open`. Proposer deux pôles initiaux configurables, Administratif et Chantier, avec postes éditables et désactivables. Une personne peut cumuler des postes, avec un N+1 et des délégations datées. Valider les cycles et les changements rétroactifs, préserver les missions et décisions historiques, limiter toute délégation au périmètre et aux niveaux du délégant. La référence V2 ajoute des exemples tels que Responsable QMS, Inspecteur et Archives. Les configurer comme postes avec responsabilités explicites plutôt que comme interfaces obligatoires. Retirer un membre n’efface pas ses traces. Les invitations nominatives réutilisent Auth et `invites`, avec réservation d’un siège, date limite et action de révocation auditée.

Les pôles **Administratif** et **Chantier** relèvent de l’organigramme. Les volets **Administratif**, **Terrain**, **Commun** et les autres volets existants restent les entrées métier du service. Chaque dashboard ci-dessous complète ces entrées et renvoie aux outils existants dans le périmètre autorisé. Appliquer l’[invariant de préservation](SITETEAM_PHASE2_ARCHITECTURE.md#invariant-de-préservation-des-interfaces) à chaque maquette Qualité.

Une fiche rassemble contact professionnel, rattachement, responsables, missions, habilitations, affectations, accès et historique. Son espace individuel est une vue de l’organisation, filtrée par l’identité et le périmètre. Les données professionnelles restent sous le contrôle de l’organisation. Lier les affectations à des identifiants stables de projet, zone, niveau, lot et ouvrage. Les affectations vivent sur une durée et l’historique conserve les anciennes références lorsque le libellé ou le découpage change.

| Rôle proposé | Vue et actions principales | Frontière |
| --- | --- | --- |
| Directeur Qualité | Organigramme, couverture des contrôles, capacité d’équipe, dossiers critiques, tendances, arbitrages | Organisation et projets délégués. Délégation et validation avec trace. |
| Chef Qualité | Planning journalier, affectations, visas, file de PV, réserves en retard | Projets et secteurs attribués. Répartition et validation selon délégation. |
| Ingénieur | Plans aux bons indices, contrôles complexes, analyse des écarts, actions correctives | Affectations et niveau de validation explicites. |
| Technicien | Mes tâches, checklists, plans et calques autorisés, photos, saisie hors ligne | Zones et tâches assignées. Soumission sans auto-validation. |
| Document Controller | GED, indices, diffusion, complétude, recherche, archivage et restauration | Documentation des projets accordés. Circuit de publication séparé de la décision technique. |
| Administratif | Invitations suivies, tableaux, échéances, pièces et préparation des exports | Accès à l’information nécessaire. Aucun droit d’approbation technique implicite. |

## Chaîne de contrôle

1. **Programmer.** Lier planning, tâche et contrôle à l’ouvrage, à un indice de plan, une version de checklist et un responsable. Réutiliser `planning.js`, les affectations, le tableau projet et les notifications locales. Proposer échéance/escalade et calendrier sans dupliquer les tâches. La notification affiche uniquement les données encore accessibles après authentification.
2. **Exécuter.** Réutiliser `viewer.js`, `planrev.js`, `hsespatial.js`, `reception.js`, `pvsrv.js`, `bon.js` et Document Studio pour les annotations, calques, réceptions, checklists, bons de coulage et PV. En hors-ligne, conserver un brouillon avec un identifiant idempotent. Les validations restent serveur. Une version de plan utilisée par une preuve reste retrouvable après publication d’un nouvel indice.
3. **Valider et traiter l’écart.** États proposés brouillon, soumis, à corriger, approuvé/refusé, clôturé. Séparer auteur et valideur, enregistrer le motif et le périmètre au moment de la décision, valider les transitions avec une version attendue. Relier toute NC à la preuve, au responsable, à l’échéance et aux actions correctives. Clôturer après vérification d’efficacité par un acteur habilité. Garder le lien avec le déclencheur quand une réserve est requalifiée.
4. **Laboratoire et matériaux.** Étendre le registre `reg.js` et le suivi `materiaux.js` pour lier lot matière, prélèvement, équipement, méthode, laboratoire, mesure, unité, seuil et décision. Une correction versionne le résultat, l’ancienne mesure reste lisible. Tester hors tolérance, valeur manquante, doublon et provenance. Les mesures à 7 et 28 jours sont des exemples réservés aux méthodes qui les prescrivent. Les décisions de conformité nécessitent le référentiel métier approuvé.
5. **Consolider.** Réutiliser `rub.js`, `suivis.js`, `weekly.js`, `orgdir.js` et les générateurs. Comptes rendus, exports Excel/PDF et KPI sont calculés sur des données filtrées et datées. Texte et table accessibles, définition des indicateurs, unités, fuseau et filtres sur les exports. Tester égalité entre dashboard, écran détaillé et fichier exporté.

## GED et preuves

Étendre plutôt que recopier `qualite.js`, `fichiers.js`, `scan.js`, `autocases.js` et `Backup`. Dossier logique hiérarchique avec identifiant stable, catégorie, projet, service et contrôle d’accès. Séparer document, version, octets et métadonnées OCR. Scan multipage avec aperçu, nouvel ordre, reprise d’une page et export PDF. OCR par worker avec langues et budget mémoire validés, index filtré par droits et texte modifiable sans altérer l’original. La copie entre dossiers crée une référence vérifiée ou une nouvelle version selon la politique métier. Déplacement et renommage ne changent pas l’identité du document. Corbeille et rétention sont des états métier avec restauration et purge contrôlée. Conserver les décisions de diffusion et la version visible dans chaque preuve.

| Objet logique | Réutiliser | Règle à vérifier |
| --- | --- | --- |
| Mission et affectation | Membre, poste, affectation et projet existants | Délégation datée et bornée, pas de cycle, pas de mission hors périmètre. |
| Contrôle, PV et décision | Réceptions, formulaires et workflow actuel | Révision liée au plan et au modèle. Auteur et valideur distincts selon politique. |
| NC et action | Réserve, constat, anomalie | Responsable, échéance et preuve de résolution, transition atomique avec version attendue. |
| Document et version | Fichier, GED Qualité, références Storage | Octets immuables et autorisation à la lecture, y compris aperçus, OCR et exports. |
| Événement d’audit | Journaux projet/administration et horodatage serveur | Auteur, objet, décision, état et périmètre. Accès auditeur, rétention et export sécurisé. Les clients ne réécrivent pas l’historique. |

Définir avec le propriétaire délais, signatures, modèles propres au chantier et conservation réglementaire avant codage. Réaliser le pilote avec deux projets, deux organisations partenaires, tous les profils, deux appareils et un cycle complet avec perte de réseau, conflit, révocation et restauration. Ouvrir un second service métier uniquement après validation du modèle Qualité et de sa charge opérationnelle.
