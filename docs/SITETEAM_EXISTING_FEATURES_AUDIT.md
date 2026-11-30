# Audit de l’existant SiteTeam

Référence examinée `cd39081a13be3e8aa8555b5c256cec73fc7c80f0` sur `origin/siteteam`. L’analyse suit les points d’entrée, les modules chargés, les modèles locaux et distants, les règles, les composants natifs, les dépendances et les tests. La profondeur des vérifications varie par fonctionnalité. Une présence dans le catalogue, un titre de test ou une capture ne suffit pas à prouver un parcours. Aucun accès aux données réelles ni aux consoles de production. La Phase 0 reste ouverte dans [#354](https://github.com/abdessamadwanted-sudo/Chantierpro/issues/354).

**Lecture du tableau.** F = existante et opérationnelle dans le périmètre indiqué, P = partielle, I = interface ou catalogue seulement, A = absente, C = correction ou refactorisation nécessaire. B = vérification navigateur, E = règles ou service sur émulateurs, U = test isolé, S = lecture statique seulement. Les tests Web et les émulateurs ne valident pas les appareils ni les règles déployées.

## Moteurs, accès et données

| Fonction | État et preuve | Sources et limites |
| --- | --- | --- |
| Démarrage, rendu et navigation | F · B | `index.html` charge des scripts globaux ordonnés, `app.js` (`SECTIONS`, `openProject`), `ui.js` (pile retour, menus et feuilles). Couplage DOM et globals à préserver lors des évolutions. |
| Auth, inscription, déconnexion et suppression | F · B/E | `team.js` connexion et onboarding, Firebase Auth, `ci/st.mjs` (inscription et suppression), `rules-test.mjs` (identité et accès). Réinitialisation par email présente, livraison et récupération réelles S. |
| Vérification email | P · E | `team.js` (`sendEmailVerification`, `applyPackCode`). Exigence établie pour certains codes bêta. Généralisation à l’inscription, reprise du lien et gestion du renvoi à valider. |
| Espace personnel permanent Basic et évolution Pro | F pour l’identité et les parcours existants · B/E | `team.js` identité personnelle, `packpick.js`, `mesespaces.js`, tests d’espace principal, codes Pack et comptes de pack. Matrice réelle de continuité des fichiers, quotas et retour de pack à compléter. |
| Séparation des espaces et repli hors ligne | F · B/U | `Team` sélection d’espace et base associée, `DB`, `Sync`, `ci/switch-space.test.mjs`, `ci/db-test.mjs`. IndexedDB `chantier` v7 et bases par espace, magasins projet, fichiers, plans, tâches, formulaires, réceptions, éléments, tombstones, Document Studio et ModelCore. Cache lié à l’identité, vérification sur terminal partagé requise. |
| Organisation, hiérarchie et permissions | F · B/E | `team.js` (`managePostes`, `memberForm`, `lvl`, `canSection`, `canProject`), `org.js`, `affectations.js`. Le document `members` conserve le poste, les postes secondaires, le responsable, le service, les missions, les droits 0–4, les projets et l’échéance. Délégation et refus vérifiés. Revoir cycles, sous-périmètres et historique complet. |
| Multi-organisations | P · B/E | Partenaires et groupements du projet, droits cumulés dans Firestore, exemples BET et titulaire. Business collaboratif interne et capacité de partenariat existent dans des périmètres distincts. L’offre Business multi-organisation vendable reste une décision produit, à séparer du partage Enterprise actuel. |
| Entreprise et services | P · B/E | `obtainAutonomeSvc`, `svcKeys`, `allSvc`, codes de service, demandes et migration `kind:service`. Activation par service ou formule complète existe comme droit d’accès. Souscriptions facturées et renouvellements indépendants A. |
| Invitations, codes et quotas | P · B/E | `invites` et `packCodes` (nominatifs selon le parcours, expiration, révocation, consommation atomique et email vérifié pour bêta). `PLANS` et limites d’interface ne constituent pas un registre transactionnel des sièges ou des octets. |
| Super Admin, gestion Packs et fonctions | P · B/E | `admin.js`, `team.js` (`PLANS`, `ensurePackAccount`, flags), `packpick.js`, `catalog.js`, `matrix.js`, `studio.js`. Administration, blocages, demandes, packs et journal existent. Catalogue et matrice documentent ou simulent des fonctions. Relève opérateur, facturation, séparation des rôles et quotas serveur restent à établir. |
| Licences Chantier et partage externe | P · B/E | `licence.js`, `licences/{code}/suivi`, `shares`, partenaires dédiés. Distinguer licence historique, siège SiteTeam, invitation et lien de projet. Compatibilité Chantier à préserver. |
| Synchronisation et sauvegarde | F · B/E/U | `Sync.run`, `Team.push/pull`, `DB`, `Backup`. JSON distant sous `companies/{cid}/projects/{pid}/m/{mod}/r/{id}`, horodatage serveur, reprise, tombstones et références binaires. `db-test` couvre purge, courses, export/restauration. Protocole réel Android et reprise OTA restent ouverts. |
| Drive personnel et script historique | P · B simulé, U | `gdrive.js`, `sync.js`, `bgup.js`, plugin natif OAuth + WorkManager. `ci/fake-drive.mjs` couvre les contrats de simulation. Distribution de la clé collective supprimée, anciens déploiements à inventorier et révoquer par le propriétaire. Drive réel et arrière-plan physique à valider. |
| Storage professionnel | P · B/E/U | `Team.cloudUpload/cloudDownload/cloudRemove`, références `sref` immuables, `services/storage-transfer/{access,handler,server}.mjs`, tests HTTP et émulateurs. Passerelle HTTP/2 et octrois par service intégrés en recette. Bucket et IAM réels, anciens liens, migration historique et appareil requis. |
| Dashboards et raccourcis | P · B | `siteteam.js` (`renderProjectTools`, `bottomNav`, `openDash`), `app.js`, `briefing.js`, `orgdir.js`, `monespace.js`. Barre réordonnable et filtres existants. Les rôles Qualité demandent des métriques opérationnelles et un filtre unique réévalué après changement de droits. |
| Plateformes, notifications et releases | P · U/B | Capacitor 6 Android généré, partage, fichiers, biométrie, notifications locales, modules natifs Drive et écran sécurisé. `modules.js` OTA, `ci/prepare-staging.mjs`, `ci/release-version.test.mjs`. APK Staging de contrôle vérifié par CI. Push distant Connect, parcours iOS et rollback terrain à établir. |

## Fonctionnalités métier

| Fonction | État et preuve | Sources et limites |
| --- | --- | --- |
| Projet, zones, lots, ouvrages et avancement | F/P · B | `wizard.js`, `lots.js`, `localisation.js`, `affectations.js`, `avancement.js`, `av47.js`, `orgcrews.js`. Modèles locaux utilisables, référentiel unifié et délégation par sous-périmètre P. |
| Plans, versions, annotations, calques, DAO | F/P · B/U | `viewer.js` (`openPlanViewer`, `planNavInfo`), `planrev.js`, `cmpv.js`, `stack.js`, `dwg.js`, `dxf.js`, `hsespatial.js`. Dessin et calage existants. Collaboration temps réel, historique par opération, preuves Android A0 manquants. |
| ModelCore, PDF Stack, IFC, coffrage | P · B/U | `modelcore3d.js`, `modelcore-pdfstack.js`, worker IFC, `m3d.js`, `ci/modelcore3d.test.mjs`, `ci/modelcore-ifc.test.mjs`. Des chemins modèles, imports et réouverture locale sont testés. Partage multi-utilisateur et performances terrain restent à vérifier. |
| Réserves, tâches, anomalies et planning | F/P · B | `app.js`, `tools.js`, `anomalies.js`, `tabproj.js`, `planning.js`, `planimport.js`, `plantrack.js`. Motif, preuve, assignation, échéance et vues existent par module. Boucle NC → action corrective → vérification d’efficacité P. |
| Réception, checklists, PV et bétonnage | F/P · B/E | `reception.js`, `pvsrv.js`, `pvgen.js`, `pvsmart.js`, `bon.js`, `bons.js`, `fiches.js`, `forms`. Le navigateur et les règles testent des étapes de soumission, validation, impossibilité d’auto-validation et lecture seule. Historique réglementaire, multi-signature et consentement terrain P. |
| Documentation Qualité et pièces | F/P · B | `qualite.js` (`render`, `renderMZ`, `sendToDocs`), `fichiers.js`, `siteteam.js`. Parties, missions, zones, rubriques, recherche, archivage et journal local. Version de document métier, droits spécifiques et corbeille restaurable P/A. |
| Scan, OCR et modèles | P · B/U/S | `scanDocuments`, `scanAuto`, `autocases.js` et `document-studio.js` (tests isolés), `suivis.js`, OCR local ModelCore et OCR PV avec dépendance externe. Aucun parcours complet prouvé de GED OCR indexée, multi-pages, langues et recherche sécurisée sur appareil. |
| Registres et laboratoire | P · B partiel/S | `reg.js`, `materiaux.js`, `espace.js`. Registre Labo, outils matériaux et volet partiel. Chaîne échantillon → méthode → résultat → seuil → décision signée et traçabilité métrologique A. |
| Tableaux et reporting | F/P · B/U | `rub.js`, `suivis.js`, `fin.js`, `weekly.js`, `suiviq.js`, `orgdir.js`. Exports contextuels et feuilles locales. KPI Qualité unifiés, format d’export gouverné et rapprochement des droits P. |
| Autres secteurs | F/P · B/S | Topo, centrale, HSE, pointage, Finance/TCE, matériel, carrière, calculs et photo existent à des profondeurs distinctes. Les parcours ne prouvent aucune ouverture automatique de service. Fiches de catalogue sans moteur dédié I, à filtrer via les états de fonctions. |
| Connect | P pour réunions à lien externe · B simulé | `Visio.edit/render/joinInApp` et scénario « réunion en ligne » vérifient les paramètres et l’affichage. Jitsi est intégré en iframe avec variante d’ouverture externe, sans autorisation RTC SiteTeam propre. Audio/vidéo natifs, rooms serveur, partage d’écran, co-annotation et tableau blanc temps réel A. `sketch.js` et `notes.js` restent des moteurs locaux réutilisables. |

## Dépendances, preuves et dette

- Application vanilla et plugins Capacitor. PDF.js et pdf-lib fournissent lecture et génération PDF, web-ifc et workers fournissent l’import IFC, code WASM tiers pour DWG, Tesseract pour OCR, SDK Firebase compat pour Auth et données. `package.json`, `package-lock.json`, `www/vendor`, `www/index.html`. Examiner licence, version, téléchargement, intégrité et fonctionnement hors ligne de chaque dépendance lors des lots concernés.
- Droits d’affichage, de données et d’octets sont distincts. La matrice de catalogue ne remplace pas les règles. Les contraintes sensibles doivent couvrir lecture directe, mutation, fichiers et exports. `FIRESTORE_RULES` / `STORAGE_RULES`, `services/storage-transfer/access.mjs`.
- Les anciennes descriptions `EXISTING_ARCHITECTURE.md` et `DATABASE_SCHEMA.md` contiennent des références historiques au Drive collectif et à une version IndexedDB antérieure. Les sources exécutables, règlements extraits et logs courants servent de référence à cet audit.
- La [CI exacte du commit](https://github.com/abdessamadwanted-sudo/Chantierpro/actions/runs/46324989008) prouve 334 vérifications de règles, 18 IndexedDB et le scénario Chromium complet. `ci/st.mjs` contient aussi des diagnostics sans assertion. `ci/verdict.test.mjs` vérifie les échecs nommés et l’absence du marqueur de fin. Aucun test de terrain n’est déduit de ces résultats.

## Index des sources applicatives

Inventaire de navigation par famille. Les états par capacité et preuves spécifiques figurent dans les tableaux. Les workers et composants de présentation n’ont pas chacun un scénario autonome.

- **Identité, règles, stockage et administration** — `www/js/admin.js`, `www/js/backup.js`, `www/js/bgup.js`, `www/js/db.js`, `www/js/gdrive.js`, `www/js/licence.js`, `www/js/mesespaces.js`, `www/js/modules.js`, `www/js/monespace.js`, `www/js/packpick.js`, `www/js/roles.js`, `www/js/storage.js`, `www/js/sync.js`, `www/js/team.js`.

- **Rendu, moteur métiers et catalogue** — `www/js/app.js`, `www/js/catalogue.js`, `www/js/catalogue-organisations.js`, `www/js/catalog.js`, `www/js/espace.js`, `www/js/fx.js`, `www/js/i18n.js`, `www/js/link-viewer.js`, `www/js/matrix.js`, `www/js/siteteam.js`, `www/js/splash.js`, `www/js/studio.js`, `www/js/ui.js`, `www/js/wizard.js`.

- **Organisation, planning et productivité** — `www/js/affectations.js`, `www/js/autoalerts.js`, `www/js/briefing.js`, `www/js/career.js`, `www/js/dossier.js`, `www/js/game.js`, `www/js/gestion.js`, `www/js/lotsuivi.js`, `www/js/org.js`, `www/js/orgcrews.js`, `www/js/orgdir.js`, `www/js/planimport.js`, `www/js/planning.js`, `www/js/plantrack.js`, `www/js/pro.js`, `www/js/reseau.js`, `www/js/tabproj.js`.

- **Qualité, formulaires et documents** — `www/js/anomalies.js`, `www/js/autocases.js`, `www/js/bon.js`, `www/js/bons.js`, `www/js/clauses.js`, `www/js/cpssmart.js`, `www/js/document-studio.js`, `www/js/fiches.js`, `www/js/fichiers.js`, `www/js/materiaux.js`, `www/js/pvgen.js`, `www/js/pvsmart.js`, `www/js/pvsrv.js`, `www/js/qualite.js`, `www/js/reception.js`, `www/js/reg.js`, `www/js/rub.js`, `www/js/scan.js`, `www/js/suiviq.js`, `www/js/suivis.js`, `www/js/tools.js`, `www/js/weekly.js`.

- **Plans, photos, avancement et modèles** — `www/js/av47.js`, `www/js/avancement.js`, `www/js/avplans.js`, `www/js/avpro.js`, `www/js/avqty.js`, `www/js/calc.js`, `www/js/cmpv.js`, `www/js/dwg-worker.js`, `www/js/dwg.js`, `www/js/dxf.js`, `www/js/fer.js`, `www/js/hseplans.js`, `www/js/hsespatial.js`, `www/js/inbox.js`, `www/js/localisation.js`, `www/js/lots.js`, `www/js/lvcmp.js`, `www/js/m3d.js`, `www/js/modelcore-ifc-worker.js`, `www/js/modelcore-pdfstack.js`, `www/js/modelcore3d-templates.js`, `www/js/modelcore3d.js`, `www/js/photo.js`, `www/js/photobatch.js`, `www/js/photopins.js`, `www/js/photoq.js`, `www/js/planrev.js`, `www/js/plansbox.js`, `www/js/poutre3d.js`, `www/js/ruler.js`, `www/js/stack.js`, `www/js/viewer.js`.

- **Communication et notes** — `www/js/notes.js`, `www/js/sketch.js`, `www/js/visio.js`.

- `www/js/fin.js` — Finance, TCE et exports. Couverture partielle, voir le tableau ci-dessous.

Les composants Android se trouvent dans `native/gdrive-auth` (autorisation Drive, transfert arrière-plan, écran sécurisé). Les intégrations Telegram et WhatsApp sont isolées dans `integrations/`; elles ne démontrent aucune notification push ou salle Connect. Les scripts de construction et de recette sont dans `.github/workflows` et `ci/`.

## Parcours secondaires et variantes de route

Les identifiants lisibles ci-dessous viennent de `app.js/SECTIONS`. Une route masquée peut être appelée par un outil ou un onglet et reste soumise aux droits. Les preuves B/U désignent les cas cités, pas toutes les variantes d’un écran.

| Routes ou capacités complémentaires | État | Parcours ou limite vérifiable |
| --- | --- | --- |
| `dashboard`, `ptools`, `monespace`, `settings` | F/P · B | Accueil et rôles dans `ST`, affichage d’outils et menu d’espace dans `st.mjs`. Vue unifiée des actions métier P. |
| `org`, `team`, `orgs`, `histo`, `equipes` | F/P · B/E | Zoom/hiérarchie, partenaire, journal et affectations testés. `OrgCrews` inclut effectifs, rendements et périmètres. Rejeu causal complet du journal P. |
| `avancement`, `lotsuivi`, `suiviq`, `localisation` | F · B partiel | Scénarios zones, sélection de niveaux/lots et avancement journalier. Baselines de calcul sur chantiers réels S. |
| `planning`, `pointage`, `tabproj` | F/P · B partiel | Regroupement, planning et tableau d’attente présents. `planimport.js` supporte plusieurs sources. Validation terrain et liaison unifiée des échéances P. |
| `plans`, `hseplans`, `models3d`, `maquette` | F/P · B/U | Des tests couvrent plan/zoom/calques et certains imports. Le moteur de maquette natif et le PDF lourd restent à valider par plateforme. |
| `photos`, `tb_photos` et photo en arrière-plan | F/P · B | Classement, pin, tableau, export et dossier Drive simulés. `BgUploadWorker` et autorisations natives restent à exécuter sur Android réel. |
| `tb_alertes`, `tb_points`, `tb_due` | F/P · B partiel/S | Alertes et points locaux, notifications planifiées. Push multi-utilisateur et moteur d’escalade A. |
| `tasks`, `constat`, `tb_anom` | F/P · B/E | Réserves, constats et regroupements d’anomalies. Droits serveur par module testés. Actions correctives vérifiées et historique qualité global P. |
| `clauses`, `fichiers`, `docq` | F/P · B | Fichiers et documentation testés, clause/CPS présent. L’OCR complet de la GED et sa recherche cloisonnée A. |
| `reception`, `beton`, `forms` | F/P · B/E | Journées, PV, contrôles et validation. Liaison historique de toutes les versions métier P. |
| `reports`, rapports hebdomadaires et rubriques | F/P · B partiel | Rapports dans `pro.js`, exports et tableaux dans `weekly.js` et `rub.js`. Preuves de rapprochement par rôle et format P. |
| `reunions`, `rfi`, `visa`, `avenants`, `st` | F/P · S/B partiel | Moteur partagé `reg.js`, éléments au tableau projet. Validation métier et précision des droits par état selon registre à compléter. |
| `labo`, `materiaux`, `gestion`, `calc` | F/P · B partiel/S | Rubriques et calculs opérants en local, extraits éprouvés dans les scénarios chantier. Chaîne de décision Labo et traçabilité réglementaire non démontrées. |
| `finance`, `tce` | F/P · B partiel/S | Fonctions et visibilités documentées, exports et modèle dans `fin.js`. Rapprochement par devise, traitement concurrent et facture réelle hors preuve. |
| `hse` | F/P · B | Volets et calques HSE examinés dans le navigateur. Notifications terrain et procédure d’incident à valider. |
| `visio` | P · B simulé | Lien, horaire et formulaire présents. Capture/RTC réel, push et collaboration A. |
| Carrière, dossier pro et réseau | F/P · B partiel/S | `career.js`, `dossier.js`, `reseau.js` offrent profils/CV/contacts. Disponibilité et parcours externes à confirmer. |
| Studio, matrice et catalogue | I pour simulation d’autorisation, F pour consultation · B/U | Architecture Studio et les catalogues sont des repères. `ci/catalogue-organisations-test.cjs` couvre le catalogue technique isolé. Préparer un contrat commun plutôt qu’un second moteur de droits. |
| Automatisation | P · S | `autoalerts.js` prépare un aperçu local et `integrations/` porte des prototypes distincts. Pas de preuve de workflow multi-service déployé. |
| Calculs ferraillage, DAO et croquis | F/P · B partiel/S | Moteurs `fer`, `poutre3d`, `dwg/dxf`, `sketch`. Chantiers complexes, autonomie WASM/OCR et calcul réglementaire à valider. |
| Réglages natifs, accessibilité, thèmes et langues | F/P · B partiel/S | `ui.js`, `i18n.js`, `splash.js`, `fx.js`, écran sécurisé natif. Recette RTL complète, contraste, appareil modeste et refus des permissions requis. |
