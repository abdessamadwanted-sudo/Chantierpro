# Quality 360° V6 — référence UX cumulative du propriétaire

Lire avec [le contrat V6](../QUALITY_V6_DELIVERY_CONTRACT.md) et [la maquette HTML autonome](index.html). Ouvrir index.html localement dans un navigateur. Les données sont entièrement fictives ; cette reconstruction rassemble les vues discutées dans le chat. Elle n'est ni une copie pixel à pixel des composants interactifs du chat, ni le moteur de production. Ne pas copier son modèle d'autorisation ou son stockage en mémoire dans l'application. Les exigences du contrat et les précisions ci-dessous prévalent sur tout écart ou simplification de la maquette.

## 1 — Identité et navigation impératives
- Reprendre l'identité V4 existante : bleu nuit #081525 ; surfaces #13283B et #17354D ; directeur #2058A6 ; accents #67D4E8 / #22D3EE ; texte #F2F7FC ; séparateurs #344D65. Relief discret, icônes vectorielles cohérentes, pas de violet sur les nouvelles surfaces Qualité, pas de voile blanc ni de redesign des packs.
- Header historique, hamburger, accueil, notifications, fil Entreprise › Projet › Service. Cartes et lignes compactes, navigation retour cohérente, état actif, adaptation mobile/tablette/web ; aucun écran vide ou bouton trompeur.
- Barre générale historique conservée : Principale, Plans, Suivi technique, Maquette 3D, Modèles 3D, Avancement, Planning et raccourcis existants. Appui long, ajout/masquage/réorganisation historiques conservés. Couleurs historiques inchangées. La barre appartient exclusivement à l'espace autorisé du directeur, pas au bureau collaborateur ; un délégué ne l'obtient pas automatiquement. Aucun second moteur de Suivi technique.
- Menu directeur : Espace Directeur, Espace Équipe, Bibliothèque générale, Gestion des accès et affectations, Notifications, Paramètres ; raccourcis vers suivis et archives sans duplication de données. Principale ouvre la supervision/organigramme. Menu collaborateur : Espace Équipe, Mon bureau, Bibliothèque générale, Notifications, Paramètres, accès métier autorisés. Un invité arrive dans Espace Équipe, avec son bureau immédiatement accessible ; ne voit pas le tableau de bord direction.
- Directeur : carte bleue centrale, branches Administratif et Terrain reliées visuellement, équipes et effectifs réels, organigramme zoomable existant. Directeur et responsables autorisés peuvent inspecter le bureau d'un poste avec le périmètre de ce poste, pas celui de leur propre compte. Délégué : bureau individuel + entrée Administration déléguée séparée et limitée.

## 2 — Écrans et parcours à livrer
| Écran | Interface et actions |
|---|---|
| Menu / accueil | Barre historique directeur uniquement ; accès rapide selon profil et service ; pas de doublons inutiles |
| Direction | Organigramme, deux pôles, postes vacants, N+1, affectations, délégations, indicateurs réels, actions de supervision |
| Pôle Terrain / Administratif | Liste dynamique des responsables et collaborateurs, recherche, bureau individuel ; création de poste dans la limite du pack |
| Bureau Terrain | Suivi technique (même moteur), plans autorisés, ouvrages, photos/PV, tâches, planning, dossiers professionnels ; raccourcis personnalisables |
| Bureau Administratif | Suivi administratif, dossiers qualité, PV laboratoire / topo, documents reçus, scan/import, récolement, archives, tâches, planning, dossiers libres |
| Création et invitation | Poste vide ou titulaire, N+1, périmètres multiples, rôle, invitation nominative à usage unique et expiration ; identité personnelle distincte |
| Délégations | Un ou plusieurs responsables, Terrain et/ou Administratif, périmètre précis, actions indépendantes et révocation ; droits non auto-extensibles |
| Affectations et passation | Carte des périmètres, transfert partiel, aperçu avant/après, date et motif, remplacement, suspension, intérim, retrait, réintégration, invitations, anciens membres, journal |
| Suivi technique général | Famille → registre → filtres de périmètre et type d'ouvrage ; moteur de tableau historique sans régression ni réécriture |
| Suivi administratif | Même référentiel, mêmes lignes et valeurs Terrain en lecture ; matrice de rapports et taux distincts reçu/validé, recherche des manquants, export |
| Fiche ouvrage | Référence, identifiant durable, emplacement, lot, type, quantité et unité, responsables, contrôles, plans/maquette, pièces, historique |
| Détail contrôle | Statut, date, PV/indice, réceptionné avec, observations, photos, pin, croquis, réserves et pièces liées |
| Détail justificatif | Manquant/attendu/reçu/à vérifier/validé/rejeté/N/A motivé, ouverture de la pièce, source, indice, version, auteur et visa |
| PV Laboratoire | Registre transversal des essais, prélèvements, éprouvettes, résultats, PDF multi-ouvrages, échéances 7/28j et autres, non-conformités |
| PV Topographie | Implantation, levés avant/après, contrôle géométrique, références et indices, plan/pin, visa, lien aux ouvrages, rapports multiples |
| Bibliothèque générale | Racine libre, arborescence récursive, recherche, breadcrumb, créer/renommer/déplacer/copier, versions, import, gestionnaires, permissions et corbeille |
| Dossiers professionnels | Organisation par poste et par ouvrage, pas de duplication de références, documents reçus, scan PDF/USB/PC/Drive, classement |
| Récolement | Sélection par lot/périmètre/période/ouvrage, exigences, pièces manquantes, réserves, sommaire, bordereau, soumission et visa, export Excel/PDF/ZIP réel |
| Archives | Dossiers validés conservés, consultation selon droits, réouverture tracée, anciens auteurs conservés |
| Configuration universelle | Assistant existant : type, fiche, structure spatiale, lots, services, modèles de suivis, bibliothèque, équipe et récapitulatif |

## 3 — Exemples de classement et structure adaptables
- Bâtiment : bâtiment → bloc → niveau → local → ouvrage.
- Stade : secteur → zone → bloc → niveau → ouvrage.
- Route/Voirie : tronçon → section → PK début/fin → couche → ouvrage.
- Hôpital : bâtiment → niveau / service hospitalier → local → équipement.
- Barrage : ouvrage principal → secteur → plot → cote → partie d'ouvrage.
- Pont : ouvrage → appui/travée → partie → élément ; Dalot : ouvrage → PK → cellule → partie d'ouvrage.
- Industrie : unité → installation → système → équipement ; VRD : réseau → tronçon → PK/regard → élément.
- Tunnel, port, ferroviaire et modèle libre. Structure personnalisable, niveaux facultatifs, périmètre stable et indépendant du libellé. Les lots sont un axe distinct. Aucun Zone obligatoire. Modèles de départ seulement, pas de données fictives ou de droits implicites.
- Catégories indicatives : Terrassement (fond de fouille, remblai, compactage), Fondations (semelles, radiers, longrines, pieux), Gros œuvre (poteaux, voiles, poutres, dalles, escaliers), Préfabrication (gradins, prédalles, moules), Charpente métallique, Étanchéité, VRD, Lots techniques, Finitions, autres libres. Fond de fouille relève du terrassement par défaut ; lien vers fondation correspondante et classement configurable.
- Suivis indépendants selon exigences réelles : réception géotechnique/fond de fouille, terrassement, compactage, ferraillage, coffrage, bétonnage, décoffrage, topo, labo, soudure, réseaux, étanchéité, FNC/réserves/constats, personnalisés. Catégories et types personnalisables ; pas de contrôles inapplicables imposés.

## 4 — Tableaux et documents
- Terrain : préserver exactement toutes les colonnes et interactions présentes dans le moteur historique, notamment ID, zone/périmètre, NIV, élément, axes/files, dates, PV/indice, statut, réceptionné avec, observations, photo/PJ, croquis, pin, bétonnage, selon le registre existant. Conserver sélection, appui long, ajout/suppression contrôlée lignes/colonnes, déplacement, copie/collage, annulation/rétablissement, largeur/hauteur, orientation, zoom, filtres, exports et historiques réellement disponibles. Toute capacité non existante à intégrer sans remplacement.
- Administratif : colonnes terrain liées en lecture et colonnes documentaires par nature/ouvrage. Les coches ouvrent les rapports, ne sont pas des booléens indépendants des pièces. État de présence séparé du résultat technique et de l'acceptation. Plusieurs rapports par case ; un rapport peut desservir plusieurs ouvrages sans dupliquer les fichiers. Références de rapports, contrôles distincts et auteur durable. Distinction entre ouvrage physique, ligne de contrôle, article de marché, lot, quantité et unité.
- Exemple P12 : Gros œuvre › Poutre › Zone 04 › Bloc A › RDC › Axe 4/Fil B ; contrôle ferraillage, coffrage, bétonnage, décoffrage, topo, labo. Le technicien modifie le contrôle ; l'administratif voit automatiquement les mêmes valeurs, ajoute les pièces. Exemple FF01 : Terrassement, réception géotechnique, levé fond de fouille, topo, essais selon exigence ; pas de colonnes béton obligatoires.
- PV labo : frais, résistance 7j/28j, autres échéances configurables, prélèvement/éprouvette, référence bétonnage, Proctor, compactage, identification, portance, GNT, enrobés. PV topo et listing béton, bons et fiches de réception. Aucun seuil de conformité générique, critères contractuels et décision habilitée.
- Les deux fichiers Excel donnés par le propriétaire servent seulement de références de pratique, pas de nomenclature universelle. Import avec aperçu, mapping, contrôle des doublons, conservation historique et validation, sans inventer de champs.

## 5 — Bibliothèque commune, libre et versionnée
Marchés & pièces contractuelles (CPS, CCTP, CCAP, CPC, BPU/DQE) ; Normes & réglementation (NM, EN, NF, ISO, Eurocodes, DTU) ; PAQ & procédures (PCE, ITP, modes opératoires, instructions, plans de contrôle) ; Matériaux & agréments (fiches techniques, certificats, formulations, fournisseurs) ; Plans & études (architecture, structure, techniques, calcul, BIM, synthèse) ; Modèles de documents (réceptions, PV, rapports, check-lists, FNC, bordereaux) ; Bibliothèque des ouvrages ; Archives & historique. Ces dossiers initiaux restent facultatifs, renommables, extensibles et adaptés au projet. Aucun contenu normatif protégé préchargé. Un gestionnaire peut créer des sous-dossiers à toute profondeur, déplacer/copier dans une destination autorisée et gérer les versions sans dupliquer inutilement les binaires. Le directeur voit les éléments autorisés ; autres services partagent le référentiel selon permissions.

## 6 — Scénarios de recette visuelle et fonctionnelle
1. Directeur : hamburger → Espace Directeur → Terrain/Administratif → poste ; vérifier que la barre historique n'est pas dupliquée.
2. Collaborateur : invitation réelle acceptée → Espace Équipe → bureau ; pas d'accès direction non autorisé.
3. Transfert zone 03 de TECH-01 (01/02/03) vers TECH-02 (04/05/06), puis transfert d'un PK sur projet route ; accès recalculés, données et auteurs conservés, tâches ouvertes réattribuées ou soumises à décision explicite.
4. Remplacement TECH-02 : ancien compte révoqué, poste maintenu, nouveau compte distinct invité et accepté ; pas de réécriture des anciens PV. Suspension, intérim, révocation et accès depuis appareils déjà ouverts.
5. Terrain : barre générale → Suivi technique → Gros œuvre → Ferraillage → filtre zone, niveau, type ; ajouter/modifier un ouvrage et conserver les gestes du tableau historique.
6. Administratif : Suivi administratif → même ouvrage, même état terrain ; clic Labo 28j → rapport PDF reçu puis vérification ; afficher manquants et échéances ; ouvrir PV topo et listing béton.
7. Laboratoire : rapport couvrant plusieurs ouvrages et essais ; lier une seule pièce, contrôler les accès et les révisions, résultats reçus mais rejetés correctement affichés.
8. Bibliothèque : créer un sous-dossier dans CPS, déplacer/renommer/copier, importer une référence, vérifier l'indice et les droits d'un autre service ; refaire avec projet barrage.
9. Récolement : dossier incomplet bloqué ; dossier conforme soumis/retourné/validé et archivé ; ouvrir sommaire, Excel, PDF et ZIP réels.
10. Voirie, Pont, Barrage, Dalot et Hôpital : structure, lots, suivis, accès et références adaptés ; aucun besoin de Zone fixe ; tests données anciennes, offline, deux Android, web, isolation et rollback.

## 7 — Livraison
Le HTML est un guide d'interface interactif, pas une spécification exhaustive de comportement. Certains écrans y sont des aperçus (plans/BIM/planning/exports, droits et gestion fine des versions notamment), et certaines interactions sont simplifiées ; **toutes les exigences du contrat doivent être réalisées dans les moteurs réels avant publication**, avec captures et tests de recette. Aucun faux bouton ni exemple présenté comme fonctionnel en production. Ne pas publier cette maquette comme mise à jour. Respecter AGENTS.md, gate #354 et séparation PR fonctionnelle/release.