# Préparation de la bêta privée SiteTeam

## Activation des codes pack

Le Pack Manager et le Super Admin existants restent les points d’émission et de révocation. Pour la cohorte pilote, sélectionner « Code bêta individuel » dans le gestionnaire de codes. Le serveur exige une adresse réservée, une seule utilisation et une échéance de 30 jours au plus. Le code bêta exige une adresse vérifiée dans le jeton Auth. Le destinataire peut demander un lien de confirmation depuis l’écran du code et le ressaisir après vérification. Les codes historiques conservent leurs conditions.

L’activation et la consommation sont dans le même lot Firestore. Les règles vérifient l’état avant et après, l’adresse réservée, l’expiration, le pack ou service et le document espace ciblé. Le reçu de consommation comporte le compteur, l’utilisateur, l’heure serveur et l’espace. Une révocation après consommation requiert aussi le retrait de l’accès dans l’espace concerné. La délivrance du lien de vérification par e-mail reste à tester sur le projet Firebase de recette. Les identifiants de codes restent des secrets d’activation à exclure des journaux de vérification et des captures de production.

## Compatibilité et mise en service

- Comparer les exports des règles Firestore et Storage réellement publiées aux fichiers régénérés du commit candidat. Vérifier les blocs Chantier `licences` et `suivi`. Conserver les exports antérieurs et identifier leur révision.
- Valider les règles et le client ensemble sur un projet Firebase de test distinct ou en émulateurs. L’APK historique écrit l’activation et la consommation séparément. Les nouvelles règles refusent ces écritures. Les anciennes règles refusent le nouveau champ de consommation du lot atomique. Les usages ordinaires avec les anciens APK sont à vérifier avant la bascule.
- Suspendre l’émission et l’activation de nouveaux codes pendant la fenêtre de bascule. Le propriétaire valide la PR de publication groupée et coordonne l’installation de la version avec la mise en place des règles. Vérifier l’usage d’un code pilote, son refus après consommation et les opérations ordinaires Chantier, puis rouvrir les activations.
- Si la bascule échoue, suspendre les activations et suivre la procédure OTA/APK. Une restauration des anciennes règles réintroduirait la consommation séparée. Maintenir la suspension jusqu’au rétablissement du couple client/règles et conserver les consommations déjà enregistrées.

## Preuves requises avant les invitations

| Domaine | Preuve attendue |
| --- | --- |
| Données | Sauvegarde réelle et restauration vérifiée sur un autre appareil, migrations sur une copie, OTA et retour arrière |
| Fichiers | Transferts Drive et Cloud concurrents, mise hors ligne, arrêt, reprise, changement d’espace, remplacement et suppression multi-appareils |
| Identité | Inscription, récupération et continuité de l’UID, espace personnel, révocation et changement de compte sur appareil partagé |
| Isolation | Refus Firestore et Storage entre comptes et organisations, droits Drive vérifiés indépendamment |
| Exploitation | Règles déployées comparées, test Android réel par le propriétaire, mémoire avec PDF A0, volumes IndexedDB et coût Firebase |
| Publication | CI verte, publication groupée autorisée et validée, démarrage avec cinq collègues après validation du propriétaire |

## Autorisations Storage et quotas en recette Firebase

Le [service Storage autorise deux documents Firestore au maximum par évaluation de règle](https://firebase.google.com/docs/storage/security/rules-conditions#enhance_with_cloud_firestore). Les règles actuelles peuvent consulter l’utilisateur, l’adhésion, l’organisation, le projet ou le partenariat selon le chemin. L’émulateur accepte des cas qui dépassent deux documents. Valider lecture, envoi et suppression avec un titulaire, un membre et un partenaire sur le vrai bucket de recette avant activation.

Les règles candidates appliquent l’expiration d’adhésion du partenaire et de l’espace titulaire avec les documents déjà consultés. Firestore vérifie aussi la disponibilité de l’organisation partenaire. Le même contrôle Storage demande une autre représentation des droits. Prévoir des droits effectifs calculés côté serveur dans un document par utilisateur et projet, avec révocation cohérente, ou un service d’autorisation qui transmet les fichiers après vérification des droits. Garder le stockage partagé hors du périmètre bêta tant que ses accès positifs et négatifs ne sont pas confirmés sur le service réel.

Les limites de nombre de membres et de projets des Packs sont contrôlées dans l’interface par le parcours qui les applique. Le volume en Go du Pack est indicatif. Les règles Storage imposent une taille strictement inférieure à 50 Mio par objet de projet. Avant de promettre un quota global par organisation, mesurer l’usage réel et prévoir un contrôle serveur par réservation et écriture validée.
