# Architecture cible SiteTeam Phase 2

Proposition documentaire à valider après les preuves terrain de [#354](https://github.com/abdessamadwanted-sudo/Chantierpro/issues/354). Les noms d’entités ci-dessous désignent des responsabilités fonctionnelles. Leurs chemins, migrations et droits seront spécifiés dans des lots séparés.

## Frontières et moteurs

| Frontière | Source à réutiliser | Contrat cible |
| --- | --- | --- |
| Identité durable | Firebase Auth, profil `Team`, récupération existante | L’UID identifie la personne. Séparer profil, session, organisation active et droits. Les invitations et le renouvellement d’email se rattachent au même UID. |
| Espaces et droits | `Team`, règles Firestore, `Org`, `Affectations` | L’espace actif est un contexte, jamais une preuve d’accès. Le serveur vérifie membre, rôle, projet, service, périmètre, état et niveau à chaque opération protégée. La révocation ferme aussi export, notification et fichier. |
| Fonctionnalités et commerce | `PLANS`, flags, `PackPick`, `Catalog`, `Matrix`, `admin.js` | Séparer catalogue, droits souscrits, expérimentation, capacités serveur et permission de la personne. Afficher le motif de verrouillage. Une simulation du Super Admin utilise des données fictives et laisse les droits intacts. |
| Expérience | `app.js/SECTIONS`, `ST`, `ui.js`, `MonEspace`, `Briefing` | Une navigation par contexte et responsabilités, routes stables, point d’entrée Qualité depuis projet et équipe. Composants accessibles réutilisés après validation des maquettes. |
| Données et fichiers | `DB`, `Sync`, `Backup`, `GDrive`, `storage-transfer` | Données locales disponibles hors ligne. Firestore arbite les droits et états partagés. Le stockage professionnel conserve les références versionnées et sert les octets sous contrôle du titulaire. |

### Identité, Basic et Pro

Conserver l’espace personnel permanent qui appartient à l’UID et son identifiant lors des montées Basic → Pro et des renouvellements. Un changement d’abonnement actualise les capacités, pas l’identité ni les identifiants de projet. En fin d’accès Pro, définir avec le propriétaire quelles vues demeurent lisibles et exportables. Garder les données, les liens et l’archive. Avant migration, relever UID, espaces, projets, références et hashes synthétiques, puis rejouer upgrade, expiration, renouvellement, restauration et changement d’appareil. Préserver les espaces existants créés selon d’anciens parcours.

Évaluer Google Sign-In comme fournisseur Auth optionnel, avec rattachement explicite au même UID et séparation stricte du consentement OAuth Drive. Tester conflits d’identité et retrait du consentement Drive indépendamment de la connexion.

Établir une machine à états lisible pour inscription, adresse à vérifier, invitation en attente, actif et bloqué. Firebase Auth envoie le lien et la réinitialisation. Le serveur vérifie les claims pour les opérations exigeant un email confirmé. Gérer lien expiré, adresse modifiée, session hors ligne et reprise après ouverture sur un autre appareil. Réserver les messages détaillés aux contextes authentifiés. Retour au même UID lors de la récupération. Un compte supprimé/recréé ne récupère aucun droit automatiquement par email.

### Business et Enterprise

Business cible une organisation titulaire qui collabore avec d’autres organisations sur un projet via le partenariat existant. Le titulaire reste propriétaire des données. Chaque externe conserve son identité et son appartenance dans son organisation, avec consentement, modules et dates explicites. L’accès résulte de l’intersection du droit partenaire, des droits du membre et du projet. La prise en charge du coût par l’hôte est une option de la référence V2. Valider cette règle et les modules professionnels facultatifs avec le propriétaire avant d’élargir les capacités Business, en préservant les droits Enterprise existants.

Enterprise associe une souscription à l’organisation et des droits à un service ou à l’offre complète. Réutiliser `svcKeys` et `allSvc` comme état d’accès actuel. Séparer à terme période de facturation, entitlement effectif, nombre de sièges attribués et usage de stockage. Le service A pourra expirer sans changer l’organisation du service B, ses données ou ses utilisateurs. Définir effet d’une expiration et d’un impayé, renouvellement, cumul et conversion vers la formule complète. Toute écriture de facturation ou d’autorisation est serveur, idempotente et auditée. La référence V2 propose une vente manuelle suivie d’un code nominatif. Distinguer l’expiration du code de la période d’abonnement et consigner le renouvellement. La vente et le prestataire de paiement restent des décisions du propriétaire.

### Control Center, codes et quotas

Conserver les consoles actuelles et séparer opérateur, administrateur d’organisation, administrateur de service, support et Super Admin. Prévoir récupération, accès de secours contrôlé et révocation vérifiable. Tirer parti du journal existant sans consigner codes, jetons, URL à jeton, secrets ni contenu client. L’état de catalogue (`matrix/catalog/studio`), l’ouverture d’un flag et l’achat du service ont des rôles distincts. L’autorisation effective suit une décision centralisée et couvre aussi les applis anciennes.

Une invitation nominative est associée à un destinataire authentifié, une organisation, un rôle, des dates et un périmètre. Le quota de sièges réserve une place à la création et convertit la réservation à l’acceptation dans une opération idempotente. Expiration et révocation libèrent une réservation une seule fois. Sérialiser les acceptations concurrentes sur la dernière place. Le quota de stockage nécessite réservation d’octets, confirmation, libération et rapprochement. Conserver le plafond strict par fichier du service et distinguer quota commercial et limite technique.

## Smart Shortcut Engine

Reprendre la barre de `ST.renderProjectTools`, l’ordre et le masquage utilisateur, les actions de `SECTIONS` et les conditions existantes de `Team.canSection`. Décrire chaque outil par identifiant stable, route, sous-domaine, capacité requise, actions, comportement hors ligne et états de disponibilité. Résoudre dans cet ordre contexte courant, ouverture, entitlement, service, projet et poste/permissions effectives, puis préférences d’affichage. Les préférences sont séparées par identité et contexte. Une préférence devenue interdite est inerte. Si un droit revient, l’outil peut retrouver son ordre. Tester le changement de compte, de pack ou de service pendant une opération, plus l’accès par route profonde et par raccourci. La barre ne représente jamais l’autorisation serveur.

## Stockage et transition

Drive personnel reste une intégration séparée. Aucun partage professionnel par lien à jeton permanent ou clé collective. Un Drive partagé appartenant à l’organisation peut faire l’objet d’une étude séparée si l’organisation le contrôle, avec IAM et procédure de transfert vérifiés. Les nouveaux fichiers professionnels passent par le service authentifié une fois la recette réelle validée. Préserver l’ancien `sref`, le cache IndexedDB, le téléchargement à la demande, les tombstones, la sauvegarde et le rollback. Mapper les fichiers non classés avec un inventaire vérifié avant déplacement. Les lectures, écritures, suppressions et exports doivent respecter les mêmes frontières. Utiliser un identifiant immuable par version, une création conditionnelle et une opération de métadonnées idempotente pour rattacher l’objet. Suivre les échecs partiels et tester reprise après interruption, réconciliation et accès révoqué. La séparation entre fichiers personnels et professionnels doit être lisible aux personnes qui exportent et restaurent.

Les décisions structurantes, risques et tests par lot sont dans le [backlog](SITETEAM_IMPLEMENTATION_BACKLOG.md). Les maquettes [UX/UI](SITETEAM_UX_UI_MASTER_PLAN.md) sont indépendantes de l’application.
