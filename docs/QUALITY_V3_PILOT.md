# SiteTeam Qualité V3 · Projet pilote Enterprise BTP

La recette utilise le code de la PR #375, une organisation fictive et une instance Firebase isolée. La preuve Android finale doit porter sur une installation `com.siteteam.app` et sur le mécanisme OTA existant. Le [protocole #354](BETA_354_VALIDATION.md), la validation du propriétaire et l’autorisation de l’entreprise précèdent l’utilisation de données de chantier réelles.

## État des neuf lots

| Lot | Disponible dans la candidate | Critère restant |
| --- | --- | --- |
| 1 · Direction | Organigramme du projet, pôles et fiches, N+1, missions, droits par zone, révocation historisée, supervision des bureaux et du Terrain sur délégation. | Invitation nominative avec e-mail vérifié et consommation atomique du dernier siège. Remplacement tracé d’un titulaire et affectations structurées par niveau, lot et ouvrage. |
| 2 · Espaces | Suivi nominatif Réception/Bétonnage, tableaux par titulaire et zone, bureau administratif, registres, rattachement de plans et justificatifs, tâches et échéances. | Rattacher réserves, non-conformités et rapports aux vues individuelles. Compléter courriers, diffusion et indices documentaires. |
| 3 · GED | Références vers les documents existants avec filtrage des archives et regroupement par dossier. Les moteurs historiques ont leurs propres fonctions de classement et de numérisation. | Parcours GED individuel complet avec sous-dossiers, scan, recherche, versions, corbeille, restauration et règles d’accès sur chaque opération. Valider la migration Drive et l’intégrité des originaux. |
| 4 · Planning | Échéances individuelles et consolidées à partir des tâches référencées, attribution depuis l’organigramme, Gantt projet historique, exports PDF et CSV du suivi et PDF/Excel des échéances de la page de supervision. | Gantt individuel, rappels, rapports consolidés exhaustifs et génération de PV depuis le tableau nominatif. |
| 5 · Plans | Visionneuse, historique des indices du moteur existant, références de plans dans le Suivi. | ACL par calque et auteur, gestion des conflits, historique collaboratif et test sur PDF vectoriel A0. |
| 6 · Connect | Étude de faisabilité à poursuivre avec le propriétaire. | Valider identité et jetons limités à chaque salon, SDK natif par OS, notifications, isolation audio/vidéo, partage d’écran, politique de conservation et coût du pilote avant intégration. |
| 7 · Premium Glass | Palette bleue et cyan sur les vues Qualité traitées, CSS local au pilote, volets et routes historiques préservés. | Vérifier toutes les interfaces concernées sur tablette et Android 10 réel, mesures de fluidité et comparaison des captures restantes. |
| 8 · Enterprise BTP | Services et packs existants, composants réutilisés pour le bureau, les tableaux, les références et la supervision. | Démontrer le parcours création d’organisation → Directeur Qualité → équipe → chantier pilote. Les déclinaisons métiers viennent après cette validation. |
| 9 · Recette | Firebase et Storage en émulateurs, Chromium, IndexedDB et simulation OTA avec retour arrière. | Recette Android sur appareils physiques, Firebase et Cloud Run isolés, restauration, contrôle Drive et feu vert #354. |

La vérification des codes bêta dans Firebase couvre un autre parcours que les invitations d’équipe. Le contrôle de quota côté client dans `checkLimit('users')` ne garantit pas le dernier siège quand deux invitations sont traitées en même temps. Le futur circuit d’invitation nominative doit lier le code au destinataire vérifié et réserver ou consommer le siège côté serveur dans la même opération que le contrôle d’expiration et d’usage unique.

## Checklist à exécuter

- [ ] Créer deux organisations fictives isolées, deux projets dans l’organisation pilote, un Directeur Qualité, deux techniciens, un Document Controller et un compte extérieur. Relever les identifiants du commit, des règles et du paquet.
- [ ] Dans la seule recette isolée, préparer le pack Enterprise BTP et activer `companies/{cid}.qualityV3` sur l’organisation fictive via un administrateur serveur. Vérifier que l’organisation témoin Enterprise avec service Qualité autorisé voit le panneau V4 et garde l’accès aux outils du projet, tandis que ses bureaux et données nominatives restent protégés.
- [ ] Sur chaque fiche, associer le compte et les zones ou ouvrir le bureau. Vérifier N+1, missions, historique et délégation explicite. Chercher un tableau, un registre ou une pièce depuis le compte hors périmètre et vérifier le refus serveur.
- [ ] Donner deux bureaux au Directeur. Rattacher le même fichier ou la même tâche aux deux bureaux et vérifier le comptage distinct. Vérifier les échéances, l’accès aux bureaux depuis la synthèse et le retrait immédiat des droits à l’actualisation.
- [ ] Créer un tableau Ferraillage et un tableau Bétonnage sur la même date. Créer un tableau personnalisé puis le renommer et lui ajouter une colonne facultative. Vérifier cellules et vues historiques après redémarrage.
- [ ] Tester pièces historiques, archivage, capture, PDF multipage, ouverture et export. Relever les cas partiels du lot GED. Vérifier le contenu et les références des sources avant et après.
- [ ] Refaire l’ouverture, la soumission, le renvoi, la validation et la révocation sur deux appareils autorisés. Rejouer les scénarios d’expiration, d’interruption de transfert, de changement d’espace, de restauration et de retour OTA.
- [ ] Comparer les captures avant et après en clair et sombre sur téléphone, tablette et ordinateur. Vérifier les volets Administratif, Terrain, Commun, les routes et les menus. Relever le modèle de l’appareil et la version Android/WebView.
- [ ] Consigner chaque écart dans #354 et joindre la preuve. Valider les règles candidates dans Firebase de recette et le profil Cloud Run de recette avant toute décision de publication.

## Préparation de SiteTeam Connect

Commencer par une messagerie à faible consommation, liée au projet et au service, avec règles de lecture et de retrait distinctes des rôles operatoires. Pour la visioconférence, comparer les SDK WebView ou Capacitor de LiveKit et une intégration native. Mesurer la stabilité des permissions caméra et micro, la reprise après arrière-plan et le partage d’écran via MediaProjection sur Android. Valider le cycle des jetons, la confidentialité, les notifications et la révocation sur appareils physiques. Chiffrer le pilote avec le nombre de participants simultanés, les minutes par participant, le trafic sortant, l’enregistrement, le stockage et la durée de conservation. Une infrastructure et un budget approuvés précèdent les essais de communication réelle.
