# Audit #350 — lot correctif 1, F1

## Périmètre

Branche `agent/audit-350-f1-switch-sync`, issue de `siteteam` au commit
`2cdeb7d8ac36fe75e4bce5a7952c17fcf554afae`. Seul F1 est traité : attente d'une
synchronisation déjà active avant changement d'espace. Aucun changement de stack,
schéma, règles, manifeste, signature, bibliothèque métier ou organigramme Phase 2c.
F2–F5 restent hors lot. Aucune fusion ni publication.

## Comportement corrigé

Auparavant, un second `Sync.run()` retournait aussitôt lorsqu'un passage était actif.
Le changement d'espace pouvait donc écrire companyId et recharger avant sa fin.

`run()` conserve maintenant une promesse commune à tous les appelants. Une réservation
synchrone `pauseForSpaceChange()` capture le run actif, ou demande un dernier passage
normal s'il n'y en a pas, avant tout await. Elle bloque les nouveaux départs, même forcés,
et la planification. Le listener de visibilité ne remet pas de nouveaux fichiers à
WorkManager pendant cette réservation. Les callbacks déjà enregistrés passent eux aussi
par le verrou de run. Les gardes démarrage, mode secours, offline et quota sont conservées.

`switchTo()` attend la promesse capturée avec la limite existante de 12 secondes.
Une expiration ferme le chargement et reste dans l'espace courant, sans soumettre
l'écriture de companyId. Le run existant continue ; sa fin tardive ne bascule pas l'espace.
En cas d'échec, les verrous sont libérés et la planification normale peut reprendre.
Après succès, les verrous restent actifs jusqu'au déchargement de la page pour éviter
un départ automatique ou un second clic entre la confirmation et le reload.

## Tests de concurrence et de non-régression

Commande autonome : `node ci/switch-space.test.mjs`. Les dix scénarios exécutent le code
réel de Sync et switchTo dans une VM, avec promesses contrôlées, horloge et services fictifs :

1. Appels concurrents : même promesse, un seul run, aucun retour anticipé.
2. Run actif : aucune écriture avant sa fin ; doubles clics ignorés ; blocage du manuel,
   du planificateur, du callback de démarrage et de la remise WorkManager pendant l'écriture.
3. Aucun run actif : dernier passage attendu avant la bascule.
4. Timeout du run : zéro écriture/reload, chargement fermé, fin tardive sans bascule, retry possible.
5. Écriture refusée : pas de reload, déverrouillage, synchro et nouvelle tentative possibles.
6. Timeout d'écriture : espace de l'interface conservé et aucun reload sur réponse tardive ;
   aucune seconde bascule ou nouvelle synchro tant que cette écriture reste pendante,
   déverrouillage après son règlement.
7. Espace déjà courant : aucune opération.
8. Hors ligne puis retour réseau pendant la bascule : aucun nouveau run.
9. Libération idempotente de la réservation et reprise normale.
10. Gardes mode secours et quota conservées.

La suite est aussi attendue par `ci/st.mjs` dans la section `errors v1.0.350` reconnue
par le verdict existant, sans modification de `ci/verdict.mjs`. Le test antérieur de timeout
est conservé et son double Sync utilise la nouvelle réservation.

## Compatibilité PR #349

La PR #349 reste non fusionnée. Vérification locale dans un second checkout détaché au
commit `e30b5c3c92cc0092e5d212268e9c349c8566d2d1` :

- Le test de concurrence échoue avant le patch (second run déjà terminé).
- Le patch des seuls fichiers sync.js/team.js s'applique sans conflit.
- Les dix scénarios passent ensuite ; syntaxe des deux fichiers valide.

La branche corrective ne contient aucun commit ni changement fonctionnel de #349.
Cette vérification de compatibilité ne remplace pas la CI d'une future combinaison de PR.

## Validation locale exécutée

- Dix scénarios F1 : réussis sur la base siteteam corrigée et sur #349 avec le patch F1.
- Syntaxe des 103 fichiers `www/js/*.js` : réussie.
- `node --test ci/release-version.test.mjs` : cinq tests réussis.
- `node ci/guards.mjs` : réussi.
- `node ci/rules.mjs` : extraction réussie ; copie documentaire Firestore générée rétablie
  à son état initial pour ne pas inclure de modification de règles dans ce lot.
- `git diff --check` : réussi.

Environnement local : Windows, Node 24.22.3 ; CI prévue sous Node 20.
Java, Playwright et les outils Firebase ne sont pas disponibles localement : le parcours
complet `ci/st.mjs`, `ci/db-test.mjs` et `ci/rules-test.mjs` n'ont pas été exécutés localement.
La PR déclenche la CI Tests SiteTeam, qui fournit leur verdict distinct.
Android réel, APK et production non testés ; aucun accès à des données réelles.

## Limites

Cette réservation attend le run JavaScript, pas la terminaison d'une opération distante
déjà abandonnée par son propre timeout, ni un travail natif déjà remis à WorkManager.
Leur annulation et finalisation relèvent des lots de transfert ultérieurs.

La limite de 15 secondes sur l'acquittement de companyId est conservée. Une écriture
Firestore déjà soumise ne peut pas être annulée par Promise.race : les verrous restent
actifs jusqu'au règlement de cette écriture afin d'éviter une seconde bascule concurrente.
Un acquittement tardif
ne recharge pas l'interface, mais l'écriture peut exister côté serveur et être observée
au prochain démarrage. Le test ne prétend pas garantir son annulation serveur. La garantie
F1 « timeout sans bascule » porte sur l'attente du run, avant cette écriture.

Les erreurs de synchronisation continuent d'être présentées par Sync comme auparavant ;
attendre la fin d'un run n'affirme pas que toutes les données ont été envoyées avec succès.
Les futurs travaux de concurrence de transfert doivent rester dans des lots séparés.
