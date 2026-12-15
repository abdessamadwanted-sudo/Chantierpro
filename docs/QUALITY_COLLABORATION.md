# Quality Collaboration — Service Qualité multi-utilisateur

## v1.0.394 — premier parcours utilisable (Suivi technique partagé)

Reprise du travail de la PR #478 (fermée, jamais fusionnée), revue et complétée. La PR #451 (fusionnée) avait posé la fusion à trois voies et le panneau Collaboration : réutilisés.

### Nouveautés de ce lot
- **Inviter un membre** (Collaboration › Missions) : rôle + zones ; « Copier le code » / « Partager l'invitation » (partage natif, destinataire choisi par le propriétaire, aucun envoi automatique) ; liste en attente / acceptée / expirée / révoquée, relance du partage, révocation.
- **Usage unique garanti côté serveur** : l'adhésion et le marquage « utilisé par moi » du code partent dans le même lot ; les règles exigent les deux (`getAfter`). Deux téléphones qui valident le même code en même temps : un seul entre.
- **Conflit même cellule** : la valeur serveur est gardée dans le tableau, la mienne va dans Collaboration › Conflits (Garder l'actuelle / Soumettre ma correction avec motif). Plus d'écrasement au renvoi suivant.
- **Refus serveur** (mission révoquée / suspendue, zone retirée, colonne non autorisée) : modification gardée sur le téléphone, signalée dans Conflits, jamais envoyée ailleurs ; les autres lignes continuent.
- **État visible** dans le tableau : « ✓ Synchronisé », « ⏳ N en attente de synchronisation », « ⚠ N à traiter » ; dernier auteur dans la fiche de la ligne.
- **Activation sûre** : après l'activation, l'application vérifie que les règles publiées connaissent `qualityRows` ; sinon elle remet l'état précédent (« Règles Firebase non publiées : la collaboration reste fermée »). Migration interrompue : collaboration refermée, lignes déjà reprises conservées, relance sans doublon.
- Règles : lecture d'une ligne absente autorisée au membre actif du projet (création en transaction) sans révéler de contenu ; contrôles calculés une fois par requête (limite de 1000 expressions).

### Projet Firebase et compatibilité Chantier
- SiteTeam et Chantier utilisent le **même projet Firebase `siteteam`** (Chantier : `licences`, `suivi`, droits `licOwner`). Ce lot ne modifie aucune de ces règles ; les tests de règles existants (licences, Super Admin, partenaires) restent dans `ci/rules-test.mjs`.
- **Publication des règles** : non faite par Claude (aucun identifiant Firebase / Google Cloud disponible, aucun déploiement de règles dans la CI). À faire par le propriétaire : Console Firebase › projet **siteteam** › Firestore › Règles › coller `ci/firestore.rules` (généré par `node ci/rules.mjs` depuis `FIRESTORE_RULES` de `www/js/team.js`, copie dans `docs/firebase/firestore.rules`) › Publier. Storage : inchangé.
- Sans publication : l'application fonctionne comme avant ; seule l'activation de la collaboration est refusée proprement. Une invitation reste possible (l'ancien code de règles accepte aussi l'adhésion en lot).

### Sauvegarde et retour arrière
1. Avant l'activation : synchroniser une fois sur le téléphone de l'administrateur (les jours de réception sont sur le serveur) puis, pour une copie hors ligne, Paramètres du projet › bouton « Envoyer / enregistrer le fichier » (sauvegarde complète du projet `.chantier.zip` : jours, pièces, photos).
2. Activation = **ajout** de documents `qualityRows` (rev 1 + historique « migration ») ; aucun jour, fichier, photo ou document n'est supprimé ou réécrit. Relancer ne crée aucun doublon (ID stable de la ligne).
3. Retour arrière : Collaboration › Missions › **Désactiver**. Le projet repart en mode historique (jours de réception complets). Les `qualityRows` restent sur le serveur (historique) et seront repris tels quels à une nouvelle activation.
4. Avant de désactiver : l'administrateur synchronise une fois, pour que les modifications des techniciens restreints soient recopiées dans les jours historiques.

### Guide rapide (darija)
1. **فين كاين « Inviter »** : دخل للمشروع › Suivi technique › الأيقونة ديال Collaboration فوق الجدول › onglet **Missions** › **Inviter un membre**.
2. **الكود** : ختار الشخص الجديد، الدور (Terrain / Administratif / Mixte / Consultation) والـ zones › **Copier le code** ولا **Partager l'invitation** (نتا اللي كتختار لمن تصيفطو). الكود صالح 7 أيام ومرة وحدة.
3. **الشخص الآخر** : كينزل SiteTeam، كيدخل بالحساب ديالو، **Rejoindre avec un code** › كيلصق الكود. من بعد، نتا كتحل Missions باش تتطبق المهمة ديالو.
4. **التجربة على جوج تيليفونات** : نفس المشروع، كل واحد يزيد ولا يبدل ligne فالجدول ويدير synchro › الآخر يدير synchro ويشوف التغيير. جربو حتى نفس الخانة فنفس الوقت.
5. **كيفاش تعرف** : فوق الجدول كتبان « ✓ Synchronisé » ولا « ⏳ … en attente de synchronisation » ولا « ⚠ … à traiter » (conflit ولا refus) › كليكي عليها باش يتحل panneau Collaboration › Conflits.

## v1.0.393 (base, PR #478 non fusionnée) — source commune serveur, rôles et zones appliqués par les règles

> Cette section complète le rapport du lot précédent (plus bas) : **cette fois les règles Firestore sont modifiées et doivent être publiées.**

### Principe
- **Une seule source par projet** : chaque ouvrage (ligne de réception) devient un document serveur
  `companies/{cid}/projects/{pid}/qualityRows/{rowId}` : `{ id, dayId, date, type, zone, t: {champs terrain}, a: {champs administratifs}, rev, by, at, createdBy, createdAt, deleted }`.
  L'identifiant est l'ID stable de la ligne (jamais recréé) ; aucune duplication par technicien.
- **Historique** : sous-collection `h/{hid}` (révision, auteur, heure serveur, champs modifiés, conflits) — ajout seul, jamais modifié ni supprimé.
- **Missions côté serveur** : `project.qcollab = { uid: { role, zones[], state } }`, dérivé des affectations (`Team.saveAffectations`, transaction).
  Rôles : `responsable`, `mixte`, `terrain`, `administratif`, `consultation` ; états `active`, `suspended`, `revoked`. Une mission terminée reste listée `revoked`.
- **Activation projet par projet** (`project.qcollabOn`, administrateur seulement) : sans activation, le fonctionnement historique est inchangé.

### Champs
- Administratifs (`a`) : `pvIds pvFiles pvPdfId topoFiles implFiles laboFiles listingFiles pvRecu pvRecuAt pvExist pvLivre pvLivreAt ctl coll collHist docMeta prelev livr livrHist topo labo listing` — structures complètes, jamais réduites à des booléens.
- Terrain (`t`) : toutes les autres colonnes de ligne (ouvrage, niveau, partie, statut, observation, responsable, photos, réserves, retours, croquis…).
- La zone n'est modifiable que par un responsable / administrateur (transfert).

### Ce que le serveur impose (règles Firestore)
- Lecture / liste : membre actif, droit Réception ≥ Voir, accès au projet, et zone dans la mission (ou mission sans zone, ou responsable).
- Création : rôle avec terrain (`terrain`, `mixte`, `responsable`), zone autorisée, `rev == 1`, auteur = soi, heure = serveur, aucun champ administratif sauf si le rôle les autorise.
- Mise à jour : `rev` + 1 obligatoire (pas d'écriture à l'aveugle), seuls `t, a, zone, rev, by, at, deleted` changent, `t` seulement si rôle terrain, `a` seulement si rôle administratif, `zone`/`deleted` seulement responsable ; suppression interdite.
- Mission suspendue ou révoquée : toute lecture/écriture de lignes refusée par le serveur.
- `qcollab` / `qcollabOn` : modifiables par l'administrateur seulement ; un non-administrateur ne peut pas créer un projet collaboratif.
- Utilisateur restreint : les jours de réception « opaques » (`m/reception/r/receptions__…`) lui sont refusés dans un projet collaboratif (il ne lit que ses zones via `qualityRows`) ; modèles et dossiers (`dsmodeles`, `dsdossiers`) restent lisibles.
- Isolation : chemins sous `companies/{cid}/projects/{pid}` ; aucune lecture inter-projets ni inter-organisations.

### Synchronisation (hors ligne conservé)
- Les modifications restent locales (IndexedDB `chantier`, magasin `receptions`) ; à la synchro, chaque ligne modifiée part dans une **transaction** :
  lecture serveur → fusion par champ à trois voies (base = dernier état serveur connu, magasin `collab_base`) → écriture `rev + 1` + historique.
- Même champ modifié des deux côtés avec des valeurs différentes : la valeur serveur est gardée, la mienne est placée dans « Conflits » (panneau Collaboration) ; listes d'identifiants de pièces fusionnées sans perte.
- Après chaque réception (pull), les lignes autorisées sont projetées dans les tableaux locaux ; les lignes avec une modification locale en attente ne sont pas écrasées.
- Les responsables écrivent aussi le jour opaque (copie historique) ; les utilisateurs restreints n'écrivent que `qualityRows`.

### Migration (non destructive, idempotente)
- « Activer la collaboration » (Collaboration → Missions) : chaque ligne existante du projet est reprise en document `rev 1` (historique « migration ») si elle n'existe pas encore ; relancer ne crée rien de plus.
- Rien n'est supprimé : les jours opaques restent sur le serveur et sur les téléphones. Désactiver remet le fonctionnement historique sans perte.
- Journal : `companies/{cid}/audit` (`qcollab_activation`, compteurs).

### Navigation
- Barre du haut « Suivi technique » → **Matrice générale** (tout ce qui est autorisé, filtre Technicien en plus des filtres existants).
- Radial « Suivi technique » → **Mon suivi technique** (zones de la mission) ; badge de mission dans la vue du jour.
- Panneau Collaboration (en-tête des tableaux) → onglet Missions : source commune, collaborateurs, rôle/zones, Transférer, Suspendre/Reprendre, Révoquer, Ajouter un collaborateur (membre existant ou code d'invitation : 7 jours, usage unique, identité du compte qui l'utilise), liste des invitations (en attente / acceptée / expirée / révoquée).
  Une invitation porte une **proposition** de mission ; elle n'accorde aucun droit : l'administrateur l'applique (une seule fois) à l'ouverture de l'onglet.

### À faire par le propriétaire avant la recette
1. **Publier les règles Firestore** de cette version (`ci/firestore.rules`, générées depuis `FIRESTORE_RULES` dans `www/js/team.js`) dans la console Firebase. Sans cela, l'activation est refusée (« publiez les règles »).
2. Storage : règles inchangées dans cette version.
3. Installer le candidat (Développement) sur les téléphones de recette, puis activer la collaboration sur **un projet de test**.

### Recette multi-téléphones (A Responsable, B Terrain zones 1-2, C Administratif zones 1-2)
1. A : Collaboration → Missions → Ajouter un collaborateur → « Nouvelle personne » (B terrain, zones 1, 2) ; idem C (administratif, zones 1, 2). Envoyer les codes.
2. B et C : Rejoindre avec un code. A : rouvrir Missions → les missions sont appliquées. A : « Activer la collaboration ».
3. B crée un ouvrage zone 1 → synchro → il apparaît chez C et A.
4. C ajoute PV + Listing → B et A les voient.
5. B change le statut pendant que C marque le PV livré → aucune perte.
6. B tente une ligne zone 3 / un champ PV : refus (interface et serveur).
7. Ajouter D (zone 3) ; transférer la zone 2 de B vers D ; vérifier l'historique.
8. Révoquer C : ses écritures sont refusées ; ses pièces restent.
9. Mode avion chez B, modifier, se reconnecter → fusion.
10. Export Excel et PDF depuis A ; vérifier l'isolation avec un 2e projet et une 2e organisation.

---

## Lot précédent — rapport d'intégration (fusion à trois voies, panneau Collaboration)

Lot : `SiteTeam_Quality_Collaboration.zip` (ARCHITECTURE.md, RECETTE.md, PROMPT_CLAUDE.md). Branche `agent/quality-collaboration`.
**Rien n'est publié ni activé par OTA officielle. Aucune règle Firestore/Storage n'est modifiée (donc rien à publier dans la console).**

## 1. Ce que ce lot corrige réellement

**Cause racine de la perte de données entre techniciens** (lue dans `team.js` / `db.js`, reproduite par les tests) :
- l'envoi écrivait l'enregistrement **entier** (un jour de réception = toutes ses lignes dans `data` JSON) avec `batch.set`, **sans lire le serveur** ;
- la réception gardait le plus récent par `updatedAt` (`db.applyRemoteRecord`).
Conséquence : deux appareils qui modifient le même jour (même ouvrage ou ouvrages voisins) → le dernier qui envoie écrase l'autre, y compris un appareil resté hors ligne puis reconnecté avec un `updatedAt` plus ancien.

**Correction** (`www/js/collab.js`, `www/js/collab-app.js`, câblage dans `team.js` / `sync.js`) :
- envoi des réceptions dans **une transaction** : lecture du document distant + **fusion à trois voies** (base = dernier état commun, local, distant) + écriture + entrée d'audit atomiques ;
- champs différents → tout est conservé ; même champ des deux côtés → **conflit explicite** (valeur actuelle gardée, la mienne mise de côté, résolution « garder l'actuelle » / « soumettre ma correction » avec motif obligatoire, tracée) ;
- listes d'identifiants (photos, pièces) → fusion d'ensembles ; lignes fusionnées **par identifiant stable**, jamais par position ; ligne modifiée d'un côté et supprimée de l'autre → la modification est conservée ;
- `operationId` déterministe + liste bornée des 20 dernières opérations portée par le document : un rejeu (ACK perdu) = une seule mutation et un seul audit ;
- contention : le SDK rejoue 5 fois ; ensuite recul exponentiel borné + jitter ; si tout échoue, l'envoi est repris à la synchro suivante (rien n'est perdu, `pushAt` n'avance pas) ;
- réception : un enregistrement modifié localement et pas encore envoyé est **fusionné** avec la version reçue au lieu d'être écrasé ;
- stockage local (IndexedDB **v8**, magasins `collab_base` et `collab_ops`, jamais synchronisés) : base de fusion, journal des opérations (synced / merged / duplicate / error / contention / quarantine) et conflits ; isolé par compte (`uid`) et organisation (`cid`) ; purge par espace ;
- lignes historiques sans identifiant : identifiant **déterministe** (jour + zone + niveau + élément + n° d'occurrence), identique sur tous les appareils (pas de doublon après fusion) ; migration à blanc puis application dans le panneau, additive, idempotente, sans toucher `updatedAt`.

**Interface** (bouton « Collaboration » dans la barre du tableau de réception, panneau en feuille ; le radial, la barre, le tableau et Crystal Cyan ne changent pas) :
Mes ouvrages (filtrés par mes zones) · À compléter (dérivé, une ligne par ouvrage et pièce) · Conflits · Missions (rôle + zones par membre, transfert de zones avec motif) · Historique (statuts/contrôles locaux + journal serveur pour les administrateurs) · Synchro (compteurs, quota, interrupteur de repli, migration).

**Fiabilité Firestore** : les 3 écouteurs `onSnapshot` de `watchAccess` (membre, profil, organisation) ne se désabonnaient jamais au changement d'espace ; ils sont maintenant arrêtés (évite l'accumulation d'écouteurs et de lectures).

## 2. Audit quota Firestore — baseline

**Ce qui a été mesuré** : rien en production (le bac à sable n'a pas accès à Firebase). Le compteur `FsMeter` (1.0.379) mesurera lectures/écritures/écouteurs/refus par jour sur les appareils.
**Ce qui est établi par lecture du code** (`sync.js` / `team.js`) : une synchronisation d'équipe, toutes les **5 min** quand l'application est visible, fait :
- lecture des membres (N), de l'organisation (1), des projets (P) ;
- **une requête par projet et par module lisible** (13 modules : projet, plans, reserves, reception, forms, rapports, files, topo, centrale, materiel, pointage, hse, equipe), même si le résultat est vide (une requête vide coûte 1 lecture) ;
- à l'envoi : 2 écritures par enregistrement (enregistrement + audit).

Modèle indicatif (hypothèses : P = 5 projets, 8 h d'écran visible = 96 synchros/jour, rien de modifié ; hors écritures et fichiers) :

| Utilisateurs | Lectures / jour (modèle) |
|---|---|
| 5 | ≈ 37 000 |
| 20 | ≈ 177 000 |
| 100 | ≈ 1 650 000 |

Formule : `96 × (P×13 + P + N + 2)` par utilisateur. Ce n'est **pas une promesse de gratuité** ni une mesure : à confirmer avec `FsMeter` et la grille tarifaire en vigueur. Cela explique très probablement le « quota dépassé » des captures (le palier gratuit est de l'ordre de dizaines de milliers de lectures/jour pour tout le projet), mais **la cause n'est confirmée que par une mesure réelle**.

**Effet de ce lot sur le quota** : un envoi de réception coûte désormais **1 lecture de plus** (la lecture de la transaction) ; l'écriture + l'audit restent 2 écritures ; en contention, chaque rejeu relit (mesuré : 100 clients simultanés sur un même jour = 4 325 lectures pour 100 envois, double Firestore). Les écouteurs ne s'accumulent plus. **La baisse du coût de lecture n'est PAS dans ce lot** : elle demande une décision (voir §6).

## 3. Mapping du modèle existant (aucune migration destructive)

| Cible (ARCHITECTURE.md) | Existant réutilisé |
|---|---|
| ouvrage (id stable, zone, niveau, élément) | ligne `rows[]` d'un jour de réception ; `id` de ligne (déterministe si absent) |
| reception | `receptions` (jour, type, lignes) — document `m/reception/r/receptions__<id>` |
| document / revision | pièces `files` (1.0.379 : `rev`, `sha256`, `ctl`, historique) |
| affectation | `project.affectations[]` (+ champs `collab`, `zones`, `de`, `motif`) |
| audit | `projects/{pid}/audit/{opId}` (create-only ; enrichi : `fields` avant/après minimisés, `op`, `motif`, `merged`) |
| task | dérivée (`Collab.todo`) : clé déterministe, **aucune écriture** (pas de fan-out) |
| réserve, labo 7j/28j, PV commun lié à plusieurs ouvrages | **non modélisés à part** (voir §6) |

## 4. Permissions : ce qui est réellement appliqué

- **Serveur** : les règles existantes (inchangées) contrôlent le **module** (`reception` niveau ≥ 2 pour écrire), l'appartenance au projet / à l'équipe et l'expiration. **Elles ne contrôlent pas la zone ni le champ** : le contenu est une chaîne JSON `data`, que Firestore ne peut pas valider champ par champ.
- **Client** : la politique pure `Collab.can/missions` (union des missions, refus par défaut, zone, champ, dates de validité, historique conservé) est testée et sert au filtrage de l'espace personnel et des « à compléter ». Elle **n'est pas une sécurité** : un client modifié pourrait écrire hors périmètre dans son module.
- **Conséquence** : les scénarios S01 (refus serveur par champ/rôle) et S03 par règles **ne sont pas satisfaits** ; ils exigent de passer les champs sensibles hors de la chaîne JSON (documents séparés par catégorie) puis des règles `getAfter`. Aucun contournement ni affaiblissement des règles n'a été fait.
- **Audit** : create-only côté règles (aucune règle `update`/`delete` → refus), donc un administrateur de projet ne peut pas modifier ni supprimer une entrée ; **mais un client peut créer de fausses entrées** (`by == uid` seulement). L'audit n'est **pas inviolable** sans Cloud Function (Blaze non activé, non demandé).

## 5. Migration, retour arrière

- **Données serveur** : aucune migration. Le document écrit garde le format historique (`store,id,projectId,kind,updatedAt,deleted,data,by,srv`) + un seul champ ajouté `ops` (ignoré par les anciennes versions) — vérifié par test.
- **Local** : IndexedDB v7 → v8, **additive** (2 magasins) ; testé dans Chromium avec une vraie base v7 contenant projets/réceptions/tâches : tout est conservé.
- **Identifiants de ligne** : migration à blanc (`CollabApp.migrate(true)`) puis application ; idempotente ; identifiants déterministes.
- **Feature flag / retour arrière** : panneau › Synchro › « Fusion par champ » (`st.collab = 0`) rétablit l'envoi historique ; les écritures faites avec la fusion restent lisibles par l'ancien code. Pas de perte des nouvelles écritures au retour arrière (même format). Le test automatisé vérifie le format, pas un scénario complet de rétrogradation d'application.

## 6. Limites et suite recommandée

1. **Document « chaud »** : toutes les lignes d'un jour vivent dans un seul document (limite 1 MiB, contention). Mesuré (double) : 20 envois simultanés OK ; 100 simultanés : 54 échecs au 1er tour, convergence en 3 tours. Remède : une ligne = un document (migration de modèle, à décider).
2. **Coût de lecture** : remplacer les 13 requêtes par projet par un marqueur de changement par projet (un seul document ou un écouteur par projet) — demande une mesure `FsMeter` puis une évolution des règles (à publier par le propriétaire).
3. **Sécurité par zone/champ et audit inviolable** : voir §4.
4. Hors périmètre de ce lot, **non réalisés** : entité ouvrage distincte, labo 7 j / 28 j distincts, PV commun lié par identifiants (le PV du jour existant reste porté par le jour), réserves comme entité, vues personnelles éditables séparées, upload/Storage avec reprise (les pièces 1.0.379 restent en IndexedDB et suivent le circuit de synchronisation des fichiers existant), Android réel.
5. Les écouteurs sont corrigés ; aucune mesure « avant/après » en production n'existe encore.

## 7. Recette (RECETTE.md) — état réel

Légende : ✅ exécuté ici · ⚠️ partiel · ❌ non exécuté.

| ID | État | Preuve / limite |
|---|---|---|
| C01 | ✅ | `ci/collab.test.mjs` (4 sessions, transactions concurrentes) et `ci/collab-ui.test.mjs` (2 appareils Chromium, IndexedDB réelle) |
| C02 | ✅ | idem : conflit explicite, valeur actuelle conservée, correction motivée tracée |
| C03 | ⚠️ | 20 et 100 clients sur **double Firestore** (pas de réseau, pas d'émulateur) ; mesures dans la sortie du test |
| C04 | ⚠️ | brouillon + base survivent au redémarrage, rejeu sans doublon ; **coupure réseau réelle non testée** |
| C05 | ⚠️ | quarantaine, isolation par compte, purge testées ; le refus d'écriture après révocation reste celui des règles existantes (non rejoué ici) ; `Team.push` filtre déjà par droits actuels |
| C06 | ✅ | un seul audit et une seule mutation |
| S01–S04 | ❌ | émulateur Firestore indisponible dans le bac à sable ; S01 non satisfaisable (voir §4) ; S04 : lecture des règles uniquement |
| D01 | ❌ | pas d'upload Storage dans ce lot |
| D02 | ⚠️ | complétude exacte (N/A, rejeté, acceptée) testée sur la logique ; révisions : seul `rev` existe |
| D03 | ❌ | PV commun multi-ouvrages et labo 7/28 j non réalisés |
| E01 / E02 | ⚠️ | export réel livré en 1.0.379 (ZIP/PDF/XLSX testés) ; non re-validé sur Android |
| Q01 | ⚠️ | backoff existant (`ci/st.mjs`, v1.0.347, CI) + jitter 1.0.379 ; non rejoué ici |
| Q02 | ⚠️ | correction + test de lecture du code ; pas de mesure d'écouteurs en navigation réelle |
| M01 | ✅ | identifiants de ligne : dry-run, répétition, déterminisme ; migration IndexedDB v7→v8 |
| M02 | ⚠️ | format conservé (test) ; pas de scénario applicatif de rétrogradation |
| U01 | ❌ | Android réel / émulateur non disponible |
| U02 | ⚠️ | A crée, B reçoit après synchro (serveur simulé) ; « tâche unique » = calcul dérivé |
| U03 | ✅ | correction motivée visible dans le journal : motif, avant/après, auteur |

Commandes : `node --test ci/collab.test.mjs` ; `node ci/collab-ui.test.mjs` (Chromium, captures dans `ci-out/collab/`). Tests historiques non modifiés ; `ci/rules-test.mjs` et `ci/st.mjs` (émulateurs) tournent dans la CI de la PR.
