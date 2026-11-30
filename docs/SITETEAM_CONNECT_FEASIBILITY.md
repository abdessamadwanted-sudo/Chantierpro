# SiteTeam Connect — étude de faisabilité

## Point de départ et décision proposée

`visio.js` (`roomUrl`, `edit`, `render`, `joinInApp`), `notes.js`, `sketch.js`, le lecteur PDF et les notifications locales sont les points de réutilisation. Le scénario « réunion en ligne » de `ci/st.mjs` couvre la préparation d’une réunion et son interface. Le code ouvre Jitsi via iframe ou lien externe, avec hôte configurable et invitations WhatsApp. Le lien actuel n’établit pas une ACL de salle liée à Firebase. Le test ne mesure ni appel réel, ni captation d’écran, ni synchronisation concurrente. Préserver les réunions historiques lors d’un changement de fournisseur et garder les nouvelles salles fermées tant que la révocation n’a pas été éprouvée.

Proposer un pilote LiveKit Cloud sur le projet fictif une fois les interfaces et le budget approuvés. Un SFU facilite les appels collectifs en évitant un maillage de connexions entre clients. Le SDK JavaScript est une piste Web et Capacitor au premier plan. Le démarrage en arrière-plan, les appels entrants fiables et le partage d’écran nécessitent des essais spécifiques, et potentiellement un pont natif Android et Swift. L’autohébergement reste une option conditionnée par la capacité à exploiter SFU, TURN, TLS, supervision et capacité régionale. [LiveKit SFU](https://docs.livekit.io/reference/internals/livekit-sfu/)

| Plateforme | Chemin à valider | Critères du pilote |
| --- | --- | --- |
| Web | HTTPS et action utilisateur pour sélectionner l’écran, permissions navigateur propres à chaque session | Firefox, Chromium et Safari cibles. Arrêt depuis le système, capture d’onglet/fenêtre, partage audio selon capacités. [API Web](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia) |
| Android | Affichage WebView pour le pilote audio/vidéo, pont MediaProjection pour capture native et service de premier plan selon version | Tester Android 14+, refus, consentement par capture, rotation, appel interrompu, économie d’énergie et temps processeur. Vérifier explicitement la politique de capture des écrans protégés. [Android MediaProjection](https://developer.android.com/media/grow/media-projection) |
| iOS | Étudier SDK Swift, capture intégrée et extension Broadcast Upload selon périmètre et versions cibles. Vérifier ReplayKit et solutions Apple sur l’OS retenu | Appareil réel, signature et extension, consentement, arrêt système et changement d’app. Le dépôt actuel ne constitue pas une livraison iOS. [LiveKit screen sharing](https://docs.livekit.io/transport/media/screenshare/) · [Extensions Apple](https://developer.apple.com/documentation/technologyoverviews/app-extensions) |

## Moteurs à réutiliser et séparation des données

- **Salons et appels.** Créer une réunion contextuelle depuis l’organigramme ou le projet en réutilisant le sélecteur `Visio`. Réunions 1:1 et collectives partagent un modèle avec participants, modérateurs, date, fuseau, durée, récurrence éventuelle, ordre du jour et périmètre. Privé par défaut. Un canal interservices résulte d’une invitation et d’une vérification de tous ses périmètres. Une invitation n’élargit aucun accès à un plan ou à un document.
- **Agenda et rappels.** Une réunion confirmée produit invitations, états de réponse, rappels et entrée agenda. Distinguer notifications locales, push FCM/APNs et canaux existants. Prévoir jeton appareil, désinscription et rotation, identifiant d’envoi idempotent, préférence de rappel et traitement des annulations. La notification contient un minimum de données puis ouvre la route authentifiée.
- **Plans et tableau blanc.** Réutiliser `viewer.js`, `planrev.js`, PDF Stack et `sketch.js`. La salle référence un plan et une version immuable. Présence, curseurs et gestes transitoires empruntent un canal éphémère. Les annotations persistantes ont un identifiant d’opération, un auteur, un calque, des coordonnées normalisées et une version. Le serveur valide les mutations, les déduplique et produit un instantané pour la reprise. Comparer verrou optimiste et modèle d’opérations convergentes lors d’un atelier. Tester deux éditions concurrentes, changements de révision, reconnexion et révocation.
- **Notes et décisions.** Distinguer note personnelle privée, notes partagées, décisions et actions assignées. Réutiliser le moteur de tâches et de documents, en gardant le lien vers la réunion. Valider le compte rendu en version datée, droits par rôle, journal, archive et export. Stockage de l’organisation pour les pièces. Notes personnelles et états transitoires exclus du compte rendu automatique.

## Sécurité et exploitation

Le service d’autorisation vérifie Firebase Auth, l’adhésion et sa révocation, l’organisation active, les périmètres, invitation et fenêtre de réunion. Il émet un jeton signé à durée courte pour une salle et des capacités explicites (rejoindre, publier, souscrire, modérer). Ne jamais inclure la clé LiveKit dans le bundle. À la révocation, retirer le participant de la salle et invalider l’émission ultérieure. Vérifier spécifiquement la réutilisation d’un jeton selon Cloud ou autohébergement. Les webhooks doivent être authentifiés et dédupliqués. La signalisation et les événements techniques ne contiennent aucun contenu sensible. [LiveKit — jetons et grants](https://docs.livekit.io/frontends/reference/tokens-grants/)

Privilégier aucun enregistrement par défaut. Pour l’activer, définir le consentement, l’indicateur visible, le responsable, la rétention, l’effacement, la région et les conditions de partage. Évaluer séparément transport chiffré, chiffrement de bout en bout et possibilité d’archiver/enregistrer. Les exigences de l’organisation et les contraintes d’exploitation peuvent différer selon le mode. Limiter participants, concurrence, durée, taille du tableau blanc, génération des exports, débit vidéo et dépenses par organisation. Tester permission caméra/micro refusée, appareil perdu, changement de réseau, expulsion, captures protégées et arrière-plan. Observer latence, pertes, gel et batterie par plateforme.

## Estimation indicative et paramètres à relever

Participants-minutes = nombre de réunions × durée × présence moyenne. Trafic descendant décimal en Go ≈ secondes-participants × Mbps reçus / 8 000. Ce chiffre exclut l’overhead, qui dépend des pistes réellement souscrites. Les enregistrements, stockage, téléchargements, push et exploitation s’ajoutent. Profil vidéo reçu supposé 0,9 Mbps par participant, audio léger supposé 0,08 Mbps.

| Scénario mensuel fictif | Volume | Réception approximative |
| --- | --- | --- |
| Pilote audio, 30 réunions × 30 min × 4 | 3 600 participants-minutes | 2,16 Go |
| Pilote vidéo, mêmes sessions | 3 600 participants-minutes | 24,3 Go |
| Extension vidéo, 120 × 45 min × 8 | 43 200 participants-minutes | 291,6 Go |

Pour budgéter, appliquer à ces volumes le forfait, ses inclusions et ses tarifs régionaux au moment du choix. Exemple de sensibilité purement arithmétique pour l’extension, intégralement facturée : avec 0,001 USD/min et 0,15 USD/Go supposés, environ 87 USD hors forfait, enregistrement et taxes. Ces coefficients sont des hypothèses de simulation. Mesurer en pilote la durée connectée, le débit descendant réel, les pics, le Wi-Fi/4G et la consommation par salle. Fixer un plafond de concurrence et des alertes avant d’élargir. Pour l’autohébergement ajouter instances, transfert sortant, TURN, sauvegarde, exploitation et astreinte. [Facturation LiveKit](https://docs.livekit.io/deploy/admin/billing/) · [Quotas LiveKit](https://docs.livekit.io/deploy/admin/quotas-and-limits/) · [Tarifs LiveKit](https://livekit.io/pricing)

Ordre proposé après Qualité et validation du propriétaire : faisabilité audio 1:1 sur Web et Android, réunions privées multi-participants, puis capture par plateforme, puis collaboration sur plans et tableau blanc. Le [backlog](SITETEAM_IMPLEMENTATION_BACKLOG.md) définit les portes de décision. Aucun moteur Connect n’est introduit par cette préparation.
