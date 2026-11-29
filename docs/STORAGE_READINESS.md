# SiteTeam — préparation du stockage

## Étape 1 : observabilité locale
L'inventaire utilise DB.fileMetadata() pour parcourir les fichiers sans conserver les blobs. Il distingue les octets locaux, les références Drive et SiteTeam Cloud, les tailles distantes inconnues et les fichiers sans référence distante. Ces chiffres ne sont ni des volumes facturables, ni une preuve de sauvegarde distante. Aucun changement de schéma ou de droits. Tests ajoutés, CI et appareil réel à vérifier.

## Étape 2a : synchronisation moins gourmande
DB.fileSyncRecords() conserve les champs nécessaires à la synchronisation et les références distantes, sans conserver les blobs dans la liste. Le contrôle initial Drive, l'envoi des métadonnées modifiées, la sélection des téléchargements et la libération du cache utilisent des inventaires légers. Les fichiers sélectionnés sont relus individuellement avant intervention, les téléchargements restent limités à deux à la fois, les règles de rétention ne changent pas. Les listes d'envoi sont vidées avant les étapes de réception. Tests de projection et de seuil ajoutés.

Limites : la première phase d'envoi charge encore DB.all('files'), certaines vues déclenchent un préchargement, les transferts natifs/Drive historiques utilisent parfois du base64. Le contrôle de concurrence avant l'écriture après téléchargement réduit le risque de conflit mais n'est pas une transaction atomique. La CI et un appareil Android réel restent nécessaires ; aucun quota serveur n'est activé.

## Étapes suivantes
1. Mesurer l'usage Firebase de production et comparer les règles déployées avec celles du dépôt.
2. Auditer les opérations qui chargent encore tous les fichiers et vérifier les restaurations sur appareil distinct.
3. Concevoir une comptabilité de stockage côté serveur par organisation, avec réservation atomique avant upload, finalisation idempotente et réconciliation des objets.
4. Tester le cloisonnement entre organisations, l'accès révocable, la reprise des uploads et la charge progressive.
5. N'annoncer des quotas garantis qu'après validation de ces étapes.

Les quotas des packs restent indicatifs. Aucune nouvelle infrastructure provisionnée ni facturation activée. Voir aussi FEATURES_INVENTORY.md, KNOWN_ISSUES.md et SECURITY_NOTES.md.

## Audit #350 et gate #354

L’issue #350 décrit les domaines de contrôle mais ne contient pas le rapport numéroté F2–F5. Conserver ces références ouvertes jusqu’au rapprochement avec le rapport source. Les constats ci-dessous s’appuient sur la branche SiteTeam et des données fictives.

| Gravité | Constat et scénario | Correction et preuve |
| --- | --- | --- |
| P0 | `www/js/sync.js`, fin d’envoi Drive ou Cloud. Un envoi démarre, puis le fichier local est remplacé ou supprimé avant le retour réseau. Une réécriture complète peut reprendre la copie ancienne. | Enregistrer uniquement les champs de transfert, dans une transaction qui relit la révision, le projet et les références. Cas IndexedDB réel sur modification et suppression. Une réutilisation d’identifiant avec la même révision et un blob de même type et taille reste à traiter. |
| P0 | `www/js/team.js`, `cloudUpload`, et `www/js/sync.js`, délais Drive. Un transfert dépassant le délai peut encore écrire son objet. Deux appareils peuvent envoyer vers le même chemin Storage. | Les nouveaux envois Cloud ont des références indépendantes et les règles du dépôt interdisent l’écrasement d’une référence versionnée. Les anciennes références conservent leurs droits. Le test sur émulateur vérifie deux envois parallèles. La reprise Drive, les essais terrain et la réconciliation des objets devenus orphelins restent ouverts. |
| P1 | `www/js/sync.js`, file Cloud et inventaires. Un PDF volumineux peut sortir de la file Cloud après l’étape Drive alors qu’il est encore stocké localement. | Inventaire Cloud recalculé après Drive et lecture d’un fichier par worker. La sélection Drive initiale lit toujours tous les blobs. Mesurer la RAM sur Android avec PDF A0 avant de conclure. |
| P1 | `www/js/sync.js`, reprise historique et contrôle Drive. Les anciennes entrées de reprise ne portent ni révision ni identifiant d’espace. La vérification distante et l’écriture locale peuvent observer deux états différents. | Les nouvelles entrées de reprise incluent la base, le projet et la révision. Conserver une preuve séparée pour les anciens journaux, le contrôle hebdomadaire et les uploads Android en arrière-plan. |
| P1 | `www/js/db.js`, suppression et purge. Une interruption après suppression ou une modification pendant la purge peuvent laisser une suppression non propagée ou rejouer un état ancien. | Lots IndexedDB distincts pour tombstones et purge. Tester encore la propagation distante, l’arrêt de l’application et la restauration sur autre appareil. |
| P2 | `.github/workflows/build-siteteam.yml` et `release/siteteam.json`. Le changement de version est la frontière entre intégration et distribution. | Cinq tests de politique de publication exécutés. La preuve terrain OTA, la restauration et le rollback restent à produire avec le propriétaire. |
