# SiteTeam — préparation du stockage

## Étape 1 : observabilité locale
L'inventaire utilise DB.fileMetadata() pour parcourir les fichiers sans conserver les blobs. Il distingue les octets locaux, les références Drive et SiteTeam Cloud, les tailles distantes inconnues et les fichiers sans référence distante. Ces chiffres ne sont ni des volumes facturables, ni une preuve de sauvegarde distante. Aucun changement de schéma ou de droits. Tests ajoutés, CI et appareil réel à vérifier.

## Étape 2a : synchronisation moins gourmande
DB.fileSyncRecords() conserve les champs nécessaires à la synchronisation et les références distantes, sans conserver les blobs dans la liste. Le contrôle initial Drive, l'envoi des métadonnées modifiées, la sélection des téléchargements et la libération du cache utilisent des inventaires légers. Les fichiers sélectionnés sont relus individuellement avant intervention, les téléchargements restent limités à deux à la fois, les règles de rétention ne changent pas. Les listes d'envoi sont vidées avant les étapes de réception. Tests de projection et de seuil ajoutés.

Limites : certaines vues déclenchent un préchargement, les transferts natifs/Drive historiques utilisent parfois du base64. Le contrôle de concurrence avant l'écriture après téléchargement réduit le risque de conflit mais n'est pas une transaction atomique. La CI et un appareil Android réel restent nécessaires ; aucun quota serveur n'est activé.

## Étape 2b : listes d'envoi légères
La préparation Drive et Cloud utilise des métadonnées, puis chaque transfert relit uniquement le fichier sélectionné. Le contrôle hebdomadaire Drive utilise aussi les métadonnées. Un nouvel inventaire avant Cloud évite de perdre une référence locale relâchée par le worker Drive. Les critères historiques (rangement, doublons photo, droits, seuil de taille) restent en place. Une vérification de révision réduit les écrasements pendant les transferts, sans constituer une transaction atomique. Tests des critères et de l'absence de DB.all('files') dans Sync ajoutés.

Limites : les vues projet préchargent encore des fichiers, les transports existants peuvent encoder en base64 et un timeout Drive ne garantit pas l'annulation du transfert. Pas de reprise inter-session des uploads, de quota serveur ni de mesure RAM sur Android réel. Le mécanisme historique de reprise par références et la concurrence entre téléchargement et édition nécessitent un audit complémentaire.

## Étapes suivantes
1. Mesurer l'usage Firebase de production et comparer les règles déployées avec celles du dépôt.
2. Auditer les opérations qui chargent encore tous les fichiers et vérifier les restaurations sur appareil distinct.
3. Concevoir une comptabilité de stockage côté serveur par organisation, avec réservation atomique avant upload, finalisation idempotente et réconciliation des objets.
4. Tester le cloisonnement entre organisations, l'accès révocable, la reprise des uploads et la charge progressive.
5. N'annoncer des quotas garantis qu'après validation de ces étapes.

Les quotas des packs restent indicatifs. Aucune nouvelle infrastructure provisionnée ni facturation activée. Voir aussi FEATURES_INVENTORY.md, KNOWN_ISSUES.md et SECURITY_NOTES.md.
