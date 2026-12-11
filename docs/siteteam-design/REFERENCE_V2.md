# Analyse de la référence SiteTeam Design V2 Bleu Cyan

L’archive fournie sert de référence de conception. Lecture de `README.md`, `docs/CODEX_HANDOFF.md`, `docs/DESIGN_SYSTEM.md`, `docs/QUALITY_MASTER_PLAN.md`, `docs/VALIDATION.md` et du prototype `index.html`, `tokens.css`, `style.css`, `app.js`. Les captures montrent les compositions grand écran et mobile. Le handoff décrit aussi des lots futurs. Ils restent soumis à l’issue #354 et à la décision du propriétaire. Les libellés, rôles et chiffres de démo ne définissent ni droits ni tarifs.

## Écarts et décisions

| Sujet de la référence | État ou preuve de la référence | Réutiliser, adapter ou créer | Risque et validation |
| --- | --- | --- | --- |
| Palette, cartes et contexte | Jetons exacts dans `tokens.css`, icônes et cartes dans `style.css/app.js` | Adapter le prototype documentaire aux jetons V2 et supprimer le violet. Côté produit, partir de `www/styles.css`, `ui.js/icon`, `app.js` et de l’identité existante. | Contraste clair/sombre, focus, 200 %, couleurs avec libellés, performance sur Android modeste. |
| Packs et identité | Sélecteurs de démo et cartes d’offres | Réutiliser `team.js`, `PLANS`, `packpick.js`, `mesespaces.js`. Adapter les réponses à l’onboarding et au changement de contexte. | Les sélecteurs ne changent aucun droit réel. Ne pas confondre Google Auth et OAuth Drive. |
| Raccourcis | Catalogue et persistance locale par pack/service/rôle, filtre illustratif | Réutiliser `ST.renderProjectTools`, `SECTIONS` et `Team.canSection`. Le prototype permet l’ajout, le retrait et le réordonnancement par contexte en mémoire. | Vérifier le même droit sur route, API et raccourci. Les quatre catalogues de démo ne sont pas des ACL. |
| Organigramme, postes et invitations | Création et édition locale, poste vacant, quota fictif et zoom | Réutiliser `org.js`, `Team.managePostes`, `memberForm`, `affectations.js`. Adapter fiche, poste vacant et invitations. Créer la réservation atomique des sièges. | Préserver zoom, pan et export du produit. Vérifier cycles, délégation, perte d’accès et historique. |
| Réceptions, tableaux et laboratoires | Registre local modifiable, export CSV, statuts distincts | Réutiliser `reception.js`, `pvsrv.js`, `bon.js`, `reg.js`, `materiaux.js` et `rub.js`. Créer les liens de traçabilité manquants. | CSV fictif ne démontre ni export métier complet, ni validation. Préserver la séparation entre PV de contrôle et bon de coulage. |
| GED | Dossiers de démonstration, actions scan/import illustrées | Réutiliser `qualite.js`, `fichiers.js`, `scan.js`, `autocases.js` et `storage-transfer`. Créer contrat de version, index filtré et corbeille. | Garder original, archive et permissions. Le ZIP ne démontre aucun scan réel ni synchronisation. |
| Plans | SVG et repères locaux | Réutiliser visionneuse PDF, `planrev.js`, PDF Stack, calques. Créer un modèle partagé d’opérations. | Éviter de remplacer le PDF par le SVG. Tester A0, indice immuable, concurrence et reprise. |
| Connect | Agenda et commandes simulées, notes locales | Réutiliser `visio.js`, `notes.js` et `sketch.js`. Créer plus tard service d’autorisation de salle et transport RTC après pilote. | Aucune garantie de confidentialité ou de révocation dans la démo. Pas de caméra ni micro. |

## Correspondance avec les lots de l’archive

- Q01 et Q02 correspondent à Q1 et Q2 du [backlog](../SITETEAM_IMPLEMENTATION_BACKLOG.md). Q03 correspond à Q2 et A3.
- Q04 correspond à Q5. Q05 et Q06 correspondent à Q3. Q07 correspond à Q4 et Q6. Q08 correspond à Q4 et Q6.
- Q09 correspond à C1–C3 et reste une étude séparée après les preuves Qualité. Q10 correspond à Q7 et exige la validation réelle.

Les deux prototypes partagent la direction V2. Le prototype de la PR conserve une navigation autonome, couvre six profils Qualité, les états locaux de réunion et le tableau blanc en mémoire. Les dossiers, annotations et plans y servent à discuter les interactions. L’archive reste la référence complémentaire pour le catalogue de raccourcis, l’édition de poste et de dossier, le registre et le CSV. La persistance dans le navigateur utilisée par l’archive n’est pas reprise dans le prototype de la PR.

## Portes de décision

Au relevé, la CI du commit `cd39081` est verte, #372 et #373 sont intégrées, [#371](https://github.com/abdessamadwanted-sudo/Chantierpro/pull/371) reste ouverte. La recette réelle Firebase et Cloud Run, le Drive historique, les appareils Android, la signature et la validation du propriétaire restent dans [#354](https://github.com/abdessamadwanted-sudo/Chantierpro/issues/354). Aucun développement produit, déploiement ou publication ne découle de ce document. Valider avec le propriétaire la couleur, les rôles, les libellés et les parcours Qualité avant toute intégration.

Le [protocole de préservation](PRESERVATION_INTERFACE.md) s’applique à chaque proposition issue de la V2, y compris lorsqu’un écran illustratif montre moins de volets ou d’outils que l’application actuelle.
