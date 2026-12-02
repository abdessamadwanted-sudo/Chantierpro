# SiteTeam Quality 360° Enterprise — rapport d’intégration

## Référence Git et état

Audit du 2 décembre 2026, heure de Casablanca. Dépôt abdessamadwanted-sudo/Chantierpro. Branche cible **siteteam**, SHA audité **cd39081a13be3e8aa8555b5c256cec73fc7c80f0**. Branche du lot **agent/quality-360-integration**, créée à ce SHA. Le code du lot est au SHA **27e716fece611de0d370c5483bd0a64b318822f5**, suivi de mises à jour de ce rapport. [PR #377](https://github.com/abdessamadwanted-sudo/Chantierpro/pull/377) Les preuves ci-dessous distinguent la référence intégrée, les PR ouvertes et ce lot.

| Référence | État et portée |
| --- | --- |
| #373 | Fusionnée sur le SHA audité. Transfert Storage authentifié, droits serveur par projet et service, profil optionnel de recette. [PR #373](https://github.com/abdessamadwanted-sudo/Chantierpro/pull/373) |
| #372, #370, #369 | Fusionnées. Verdict strict, expirations des partenaires, confinement Drive collectif et Android de recette. [#372](https://github.com/abdessamadwanted-sudo/Chantierpro/pull/372) · [#370](https://github.com/abdessamadwanted-sudo/Chantierpro/pull/370) · [#369](https://github.com/abdessamadwanted-sudo/Chantierpro/pull/369) |
| #368 à #355 | Lots intégrés. Références Cloud (#368), réception atomique (#367), file Drive (#366), contrôle Drive (#365), codes bêta (#364), restauration (#363 et #362), identité du cache (#361), références d’envoi (#360), espace personnel (#359), activation atomique (#358), protections de restauration/cache (#357 à #355). [Historique de siteteam](https://github.com/abdessamadwanted-sudo/Chantierpro/commits/siteteam/) |
| #375 | Brouillon vers siteteam, SHA 575e70312229bc0be619a0243dad672cdd51aa45, CI verte. Espaces nominatifs, délégations, suivis privés et Premium Glass restent en revue. [PR](https://github.com/abdessamadwanted-sudo/Chantierpro/pull/375) · [CI](https://github.com/abdessamadwanted-sudo/Chantierpro/actions/runs/46589528196) |
| #376 | Brouillon vers support/siteteam-v1.0.350, SHA af9e4559f56edc5e89be7f06b9dc742782022737, CI OTA verte avec l’APK public 1.0.350. [PR](https://github.com/abdessamadwanted-sudo/Chantierpro/pull/376) · [CI](https://github.com/abdessamadwanted-sudo/Chantierpro/actions/runs/46647871377) |
| Autres PR ouvertes | #374 documentation, #371 profil Android et verrou Storage, #349 préparation Storage, #336 ModelCore, #213 Feature Matrix, #210 Pack Manager. [PR ouvertes](https://github.com/abdessamadwanted-sudo/Chantierpro/pulls) |
| #354 | Ouverte. Validation Firebase déployé, Cloud Run et Android réel à faire. [Gate de recette](https://github.com/abdessamadwanted-sudo/Chantierpro/issues/354) |

## Sécurité, fonctionnement et corrections

| Domaine | Existant | Corrigé ou limitation |
| --- | --- | --- |
| Firestore | Adhésion, échéance, organisation, projet, équipe nominative, module et niveau. Un partenaire cumule l’adhésion à son espace actif et l’octroi du titulaire. Le PV utilise auteur, état et responsable. | Le profil d’un compte bloqué reste présent tant que le blocage est actif. La suppression ordinaire du profil reste autorisée à son titulaire non bloqué. Les blocs Chantier licences/suivi sont préservés. |
| Storage direct | Le chemin historique porte le projet. Les règles évaluent les droits files, plans ou photos. | Les objets existants vobj_<32 hex> refusent remplacement et modification de métadonnées. Les références historiques restent compatibles. La suppression autorisée reste disponible et la règle ne garantit pas l’immuabilité après suppression. |
| Transfert Storage de recette | Le serveur relit compte, organisations, membre, projet, partenaire, service, octroi et configuration à chaque requête. Les écritures directes Firebase Storage sont fermées dans le profil de recette. | Les octrois du service et storagePolicy/default.requireService bornent les nouveaux envois. Les anciennes écritures/lectures directes n’ont pas d’isolation par service. |
| Rôles et invitations | Niveaux 0 à 4, codes bornés par le rôle et les projets, approbation pour un délégué, échéances, droits de gestion de l’équipe immédiate. | Une zone de l’organigramme ou une préférence visuelle est un filtre métier. Le cloisonnement nominatif exige des règles côté serveur. |
| Offline et conflits | IndexedDB par espace. Le changement d’espace attend le passage actif de Sync. Le profil de secours exige l’UID reconnu. Pull incrémental, tombstones et application transactionnelle des enregistrements. | Le conflit se résout au niveau de l’enregistrement. Les tests locaux couvrent modification et suppression concurrentes, révision de fichier, hydratation, purge protégée et changement d’espace. Une journée de réception porte plusieurs lignes. Toute collaboration simultanée par cellule nécessite un contrat serveur distinct. Vérifier la révocation après un retour réseau. |
| Sauvegarde et OTA | Backup exporte et restaure avec validation et transaction par projet. Migrations IndexedDB additives, schéma v7. L’OTA confirme la compatibilité native et le démarrage avant persistance, avec garde de 25 secondes. | L’essai OTA de #376 prouve le parcours de son paquet. Pour ce lot, compiler et tester la combinaison exacte sur Android de recette avant toute publication. |

### Fichiers modifiés

- **www/js/team.js** contient les deux règles sources.
- **ci/storage.rules**, **docs/firebase/firestore.rules**, **docs/firebase/storage.rules** sont régénérés par node ci/rules.mjs.
- **ci/rules-test.mjs** vérifie le blocage conservé et ses refus, le remplacement et les métadonnées d’une version, ainsi que la compatibilité d’un objet historique.
- **QUALITY-360-INTEGRATION-REPORT.md** documente l’intégration. Le lot laisse les vues, styles, applicationId, identifiants et schémas existants intacts.

### Preuves et statut

| Exécution | Verdict |
| --- | --- |
| SHA de référence cd39081a13be3e8aa8555b5c256cec73fc7c80f0 | Tests SiteTeam post-intégration verts. [CI 46324989008](https://github.com/abdessamadwanted-sudo/Chantierpro/actions/runs/46324989008) |
| Build Android de recette sur la référence | Vert. [CI 46324988886](https://github.com/abdessamadwanted-sudo/Chantierpro/actions/runs/46324988886) |
| Tests unitaires locaux du lot | 17 réussis. Politique de version, verdict, annulation de transfert et autorisations serveur. Vérification syntaxe et garde-fous en complément. |
| Émulateurs locaux | 336 vérifications de règles Firestore et Storage et 18 vérifications IndexedDB réussies. La restauration d’une archive réelle a retrouvé le projet, l’élément métier et les octets du fichier dans un deuxième profil Chromium. |
| Intégration Storage HTTP/2 | Le scénario avec Auth, Firestore et Storage émulés a validé envoi, lecture, taille limite, refus hors service, retrait de l’octroi, désactivation du stockage et du compte. |
| CI du lot | [Run du commit de code](https://github.com/abdessamadwanted-sudo/Chantierpro/actions/runs/46977309966) · [Verdict sur la tête de la PR #377](https://github.com/abdessamadwanted-sudo/Chantierpro/pull/377/checks). Les scripts locaux ont terminé avec le code 0. Le lanceur Firebase local a signalé une erreur à son arrêt après les résultats. |
| Journal navigateur de la référence | Le scénario complet a un marqueur de fin. Son journal agrégé signale déjà la capture de pointeur, le double de lecteur PDF et des échelles SVG invalides. Le verdict standard reste vert sur cette référence. #376 corrige ces cas sur sa branche de maintenance, sans les apporter ici. [Journal de référence](https://github.com/abdessamadwanted-sudo/Chantierpro/actions/runs/46324989008/artifacts/15336172116) |
| Cible réelle | Exports des règles publiées, bucket, Cloud Run, Android réel et restauration sur second appareil restent à vérifier. |

## Architecture et arborescence actuelle

| Fichier | Responsabilité et point d’intégration |
| --- | --- |
| www/index.html, www/styles.css | Chargement dans l’ordre des scripts globaux. CSS commun. Prévoir une portée q360 dédiée. |
| www/js/app.js | App, SECTIONS, openProject et renderSection. Routes ptools, reception, beton, docq, monespace, org, plans. |
| www/js/siteteam.js | ST, renderProjectTools, SVC_SHELLS, bibliothèque, barre horizontale .st-qa et boutons .st-qa-b. Service qual avec flag svcqual, volets Administratif, Terrain et Commun. |
| www/js/reception.js | Suivi technique, Réception ferraillage, Bétonnage, Décoffrage, exports et repères. |
| www/js/suivis.js, document-studio.js, tabproj.js | Moteurs des onglets personnalisés, modèles et de la vue projet. |
| www/js/qualite.js, fichiers.js, rub.js | Documentation, pièces, rubriques, classement et dossiers. |
| www/js/monespace.js, org.js, affectations.js | Espace individuel, organigramme, fiches métier et équipes projet. |
| www/js/viewer.js, planimport.js, plansbox.js | Plans, liens, repères, annotations et boîtes de plans. |
| www/js/photo.js, photoq.js, photopins.js | Capture, sauvegarde locale et file, pièces photo, dossiers et repères. |
| www/js/sketch.js, ui.js | Croquis, icônes, sheets, menus, dialogue et pile de retour Android. |
| www/js/team.js, db.js, sync.js, backup.js, modules.js | Droits et sync, IndexedDB, restauration et OTA. |
| services/storage-transfer/access.mjs et handler.mjs | Service de transfert authentifié de recette. |

La navigation projet passe par **SECTIONS.ptools → ST.renderProjectTools(root)**. Le tiroir et la bibliothèque rejoignent les mêmes routes. Le pack, les droits, les outils et les services configurés filtrent le rendu. Les préférences qa.ord, qa.hid et qa.add appartiennent à la barre historique. Placer l’entrée Quality 360° dans le service actif et ouvrir une vue dédiée dans le routeur existant.

**Suivi technique** reste le chemin des tableaux historiques. La route reception appelle renderReceptions en Ferraillage. Le segment .kseg bascule sur la route beton et le même moteur en Bétonnage. Le bandeau .dcf-ban appelle openDecof depuis cette vue. Le décoffrage suit les champs decof et decofAt de la ligne, ainsi que decofDays du projet. SuivisTabs ajoute les onglets existants à la même barre. Garder toutes les colonnes, filtres, plannings par jour, exports, partages, pièces, croquis, repères, états et actions.

### Signatures internes à réutiliser

| Signature | Contrat |
| --- | --- |
| openProject(p, sec), renderSection() | Projet et clé de section, droit projet/section et retour. Toute entrée Quality 360° repasse par ce routeur. |
| ST.renderProjectTools(root), ST.configuredServices(company), ST.projectServiceLabel() | Outils dans le conteneur projet, liste des services et libellé du contexte. |
| renderReceptions(root, kind = 'Ferraillage'), openReceptionDay(day, opts = {}), openDecof(p) | Moteurs historiques. Les données et interactions restent dans les écrans existants. |
| receptionPdf(p, day), receptionCsv(p, day), recPinFlow(day, r, K, {save, refresh, plan}) | Exports historiques et placement d’un repère. |
| SuivisTabs.tabsHtml(p), SuivisTabs.bind(root,p), SuivisTabs.render(root,p,kind) | Onglets personnalisés. App.recTab vaut {pid,id} et appartient à ce moteur. |
| openPlanViewer(plan, ctx), showPdf(blob, caption, opts), openSketch({title,data,projectId,board}) | Visionneuses et croquis. Résoudre le périmètre document avant l’appel. |
| ST.renderDocs(root), QualiteDocs.render(root), QualiteDocs.renderMZ(root), MonEspace.render(root), MonEspace.meOf(p) | Documents, missions/zones, espace individuel et fiche du membre local. |
| renderOrg(root), orgFiche(p,m,canE,save,redraw), Affectations.open(project = null), Affectations.current(p) | Organigramme, fiche et périmètre d’affectation actif. |
| Team.canProject(pid), Team.canSection(section), DB.get(store,id), DB.byProject(store,projectId), DB.put(store,obj) | Passer par les garde-fous et mutations métier connus. Donner des DTO aux composants visuels. |
| sheet(html,{onMount,title}), menu(title,options,mo), formSheet(title,fields,opts), pushBack(fn), goBack(), icon(name), esc(value) | Composants UI et sortie des chaînes utilisateur échappée. |
| Backup.exportProject(projectId,onProgress,opts), Backup.inspect(blob), Backup.importFile(file,onProgress,{replaceAll,only}) | Sauvegarde et restauration existantes, avec contrôles et confirmation. |

### Schémas

- Firestore Auth résout users/{uid} et l’espace actif. companies/{cid}/members/{uid} porte role, admin, perms, projects, allProjects, until, et éventuellement managerUid et canInvite. companies/{cid}/postes/{pk} est le catalogue local. invites/{code} et requests/{uid} gèrent l’adhésion. Le service métier du poste et le droit d’accès sont des décisions distinctes.
- companies/{cid}/projects/{pid} porte teamEnabled, teamUids et affectations. Les données mutualisées sont sous m/{mod}/r/{store}__{id}, avec projectId, store, id, kind, updatedAt, deleted, data, by, srv et champs de validation PV. data est du JSON. Historique sous audit/{aid}, partenaires sous partners/{organisation}. Module reception pour receptions, plans pour plans et links, files pour files.
- Storage historique sur companies/{cid}/projects/{pid}/files/{fid}. Le transfert de recette accepte aussi …/services/{scope}/files/{fid}. Les droits s’expriment sous le projet par storageServices/{scope}, storageServices/{scope}/members/{uid} et storagePolicy/default. Les clients ne renseignent pas directement les octrois administratifs.
- IndexedDB v7. Premier espace dans chantier, suivants dans chantier_<organisation> selon st.db. Magasins projects, folders, plans, tasks, links, files, forms, reports, receptions, items, tomb, fflags, dsmodeles, dsdossiers, mcworkspaces. receptions possède {id,projectId,date,type,rows}. Préserver les références de pièces, croquis et repères, ainsi que sref et driveId.

## Instructions au pack UI préparé par ChatGPT

1. Livrer une vue autonome Quality 360°, un gabarit HTML, CSS sous une racine .q360, ressources déclarées et un adaptateur de montage/démontage. Le dépôt charge des scripts vanilla sans bundler. Utiliser exclusivement des données fictives dans l’exemple.
2. Définir chaque interaction comme un événement et son DTO. Recevoir projet, service, capacités effectives et état en ligne en entrée. Le routeur appelle les modules autorisés. Pour un agrégat nouveau, documenter source, droit, fraîcheur, état vide et comportement offline. Prévoir écran chargé, vide, indisponible, refus et erreur.
3. Les raccourcis Suivi technique, Documentation, Mon espace, Plans et Organigramme appellent les vues historiques. Le pack peut proposer des métriques et liens. Les écritures, filtres de sécurité, IDs, chemins Storage et données métier restent dans les moteurs. Exclure les copies des tableaux et toute règle CSS visant globalement .kseg, .mcard, .st-qa ou les feuilles.
4. Livrer les variantes à 360, 390 et 768 px, les interactions tactiles, le focus clavier, les contrastes et thèmes, les états membre en lecture, titulaire, responsable délégué, partenaire et accès retiré. Préserver les trois volets et l’ordre personnel de la barre.
5. Pour un espace privé par titulaire/zone, décrire le contrat attendu de #375 et afficher l’indisponibilité tant que le serveur n’est pas intégré. Utiliser les écrans historiques pour navigation jour, ouvrage, repère et pièce.

## Conditions avant intégration ou publication

- Comparer les règles réellement déployées aux sources candidates. Les évaluations Storage directes peuvent dépasser les deux lectures Firestore du service réel. L’émulateur ne prouve pas ce plafond. Pour le périmètre service, garder l’accès direct de recette fermé, contrôler le transfert authentifié et tester suspension/révocation sur un vrai bucket isolé.
- Les URL historiques de téléchargement à jeton et les caches constitués demandent une procédure de révocation distincte. Vérifier multi-organisation, multi-projet, multi-service, retrait de membre, révocation partenaire et conflit offline sur les appareils de recette. Faire une restauration sur un second appareil.
- Intégrer après réception du pack UI et revue de ses dépendances à #375. Examiner les correctifs tactiles et SVG de #376 en lot ciblé sur siteteam avant la recette des plans. Préserver les conditions de #354 et demander l’autorisation requise avant toute publication.
