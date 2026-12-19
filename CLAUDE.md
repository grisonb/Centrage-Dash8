# Centrage Dash 8 — notes pour Claude

PWA iPad (Safari, paysage, hors ligne) qui refait le centrage des DASH 8 Q400 MR / MRE de la Sécurité civile,
**à l'identique** du tableur officiel « LFKB-LFOE rev 34 ». L'utilisateur est pilote, pas développeur :
écrire en français simple.

## Règles absolues
- Dépôt **public**. Les données avions (masses, bras, limites, immatriculations MILAN 73 à 80) peuvent être dans le code.
- N'entrent **jamais** dans git : le .ods, ses exports PDF, les trigrammes d'équipage, des centrages réels.
  Tout cela va dans `donnees-privees/` (ignoré). Avant tout commit : `git ls-files` et vérifier.
- Ne jamais chercher ni contourner le mot de passe des feuilles protégées.
- Aucun push ni création de dépôt GitHub sans le « OK » écrit de l'utilisateur.
- Les chiffres doivent rester identiques au tableur : masses au kg, % MAC à 1e-6. Les erreurs du tableur sont
  reproduites ; leur liste est dans un fichier **privé** (`donnees-privees/ERREURS-TABLEUR.md`).
  Ne jamais publier cette liste (ni dans un fichier suivi, ni dans un message de commit).

## Organisation
- `js/moteur.js` : une fonction de calcul par version, cases nommées comme le tableur (c.H35, c.AK45…). Pleine précision.
- `js/donnees.js` : valeurs des feuilles « Valeurs … » par indicatif (généré par `outils/generer-donnees.py`).
- `js/feuille.js` : lecteur de cases (saisies → moteur → formules du modèle) et cases rouges (mises en forme conditionnelles).
- `js/modele-impression.js` : modèle des 4 pages imprimées (généré par `outils/extraire-impression.py` depuis le .ods privé).
- `js/impression.js` (mise en page façon LibreOffice) → `js/rendu.js` (SVG pour l'écran, PDF via pdf-lib).
- `js/dessins-avion.js` : plans cabine vectoriels qui remplacent les images du tableur à l'impression.
  Exception : la photo de l'avion de la page 1 (`images/avion-page1.jpg`, tirée du .ods par `outils/extraire-photo.mjs`).
- `js/saisie.js` : mise en forme des saisies de la ligne vol (trajet, n° de vol, date, équipage).
- `js/soutes-max.js` : max des soutes (tableau « MAX » de la page 4 du tableur), pour la fenêtre d'une soute.
- Bagages des passagers d'un rang PAX : `E.bagages[version][case B] = { n, p }` (écran seulement) ; la case B reçoit n × p.
- Cas comparatifs bagages : `genererCasBagages()` (tests/cas.mjs) → `donnees-privees/attendus-bagages.json`,
  vérifiés par `ATTENDUS=donnees-privees/attendus-bagages.json node tests/moteur.test.mjs`.
- `js/etat.js` (centrage saisi → cases du tableur), `js/cabine.js` (dessin interactif), `js/enveloppe.js`,
  `js/alertes.js`, `js/stockage.js`, `js/app.js` (écran et fenêtres).
- `sw.js` : cache hors ligne ; **changer VERSION dans `sw.js` et `js/version.js` à chaque livraison**, et ajouter tout
  nouveau fichier à la liste FICHIERS.

## Tests
- `npm test` : moteur et toutes les cases des feuilles comparés aux valeurs recalculées par LibreOffice
  (`donnees-privees/attendus.json`, produit par `outils/attendus-libreoffice.mjs` avec le LibreOffice Windows en UNO).
- `npm run test:app` : tests WebKit (Playwright côté Windows via `outils/nodew.sh`), profil iPad.
- `npm run comparer-impression -- --sans-lo` : PDF appli contre PDF LibreOffice, images côte à côte dans
  `donnees-privees/impression/`.
- `outils/nodew.sh tests/hauteur.cjs` : bas de l'écran à 1080 × 810 (la page ne doit jamais défiler).
- `outils/nodew.sh tests/synchro.test.cjs` : synchro entre deux iPads simulés (`nouvelIpad()` : service worker bloqué,
  appels au NAS interceptés et servis par `tests/faux-nas.cjs`, même protocole que le script PHP privé, version 2 avec
  mot de passe). Trigrammes et mots de passe inventés seulement. Jamais le vrai NAS : tous les autres tests appellent
  `protegerNas()` (tout appel au NAS échoue dans la page).
  Avec le vrai script PHP v2 en local : `sh donnees-privees/nas-centrage-sync-v2/tests/avec-vrai-php.sh`.
- v1.9 (décision) : l'adresse du NAS est écrite dans l'appli (`js/synchro.js`). Aucun CHEMIN du NAS, aucun mot de passe
  dans le dépôt ; le mot de passe de l'équipe est tapé dans l'appli (menu ☰) et gardé sur l'iPad.
- `outils/nodew.sh tests/cas-sieges.cjs` : 3 cas saisis siège par siège → `donnees-privees/cas-sieges.json`, à passer
  dans LibreOffice (CAS_JSON / SORTIE_JSON) puis `ATTENDUS=… node tests/moteur.test.mjs`.
- LibreOffice n'est pas installé dans WSL : on utilise celui de Windows (python.exe de LibreOffice + UNO).
