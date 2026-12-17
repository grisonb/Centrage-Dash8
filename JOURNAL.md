# Journal

## 17/12/2026 — version 1.0

- Lecture du tableur Rév 34 (7 versions, feuilles Valeurs, BOW, mises en forme conditionnelles, graphiques).
  LibreOffice absent de WSL : utilisation du LibreOffice Windows en mode sans écran (UNO), sur une **copie**
  du tableur dans `donnees-privees/`. Les cases de saisie ne sont pas protégées : aucun refus, aucun mot de passe.
- Moteur de calcul (`js/moteur.js`), une fonction par version, erreurs du tableur reproduites.
  91 cas (13 par version) recalculés par LibreOffice : 0 écart de masse, 0 écart de % MAC (même à 1e-9).
- Évaluation de toutes les formules des feuilles imprimées (`js/feuille.js`) : 18 928 cases comparées, 0 différence.
- Impression 4 pages A4 reconstruite depuis le modèle du tableur (mises en page, bordures, formats de nombres,
  cases roses, graphique d'enveloppe). Comparée page par page aux PDF de LibreOffice (8 cas).
  Différences restantes : date jj/mm/aa (voulu), plans cabine et photo redessinés en vectoriel, logo absent.
- Application : écran principal (maquette v20), fenêtre de rang (v21), détail du calcul (v9), CDM et remarques,
  aperçu, impression PDF (partage iPad), liste des centrages, étape suivante, hors ligne.
- Tests WebKit : 79 vérifications. Défauts trouvés et corrigés en route :
  - quitter un champ texte redessinait la cabine et faisait perdre le toucher suivant ;
  - le pavé numérique ajoutait les chiffres à l'ancienne valeur (4500 → 450 080) : la première touche remplace désormais ;
  - message d'enveloppe « 13,80 % trop avant, limite 13,8 % » : 3 décimales quand l'arrondi tombe sur la limite.

## 17/12/2026 — publication

- Dépôt public grisonb/Centrage-Dash8 créé avec l'accord écrit de l'utilisateur, GitHub Pages activé :
  https://grisonb.github.io/Centrage-Dash8/
- Vérifié avant publication : ni .ods, ni PDF, ni trigrammes suivis par git.
- `tests/en-ligne.cjs` : le site publié s'ouvre dans WebKit, calcule et fonctionne hors ligne.

## 17/12/2026 — version 1.1

- La liste des erreurs du tableur devient privée (`donnees-privees/`) et a été retirée de tout l'historique git.
  Les erreurs restent reproduites à l'identique par l'appli.
- Contrôle de confidentialité des fichiers suivis : aucun nom, adresse, téléphone, mail, trigramme ni logo.
- Icônes de l'appli toutes tirées de l'icône de référence (16, 32, 152, 167, 180, 192, 512 px).
- « v1.1 · Rév. 34 » affiché dans le bandeau ; bouton ⓘ « À propos » avec la phrase d'avertissement (écran seulement).
  Révision du tableur écrite à un seul endroit : `js/version.js`.
- Bandeau tenant sur une ligne de 1024 à 1366 px de large (tous les iPad en paysage).
- Fichiers de calcul inchangés (moteur, données, formules, impression) : les 91 cas comparatifs n'ont pas été relancés.
- Tests WebKit : 92 vérifications réussies.
