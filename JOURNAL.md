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

## 17/12/2026 — version 1.2

Remarques après les premiers essais sur iPad. Aucun calcul changé.
- Pas de zoom : ni double toucher, ni pincement (iPad Safari et appli sur l'écran d'accueil).
- Trajet : 2 codes OACI, majuscules, « - » posé tout seul (« lfthlfkb » → « LFTH-LFKB »), 9 caractères maximum.
- N° de vol : petite case centrée, clavier numérique, chiffres seulement.
- Date : clavier numérique, « 171226 » → « 17/12/26 », case rouge si la date est impossible ; date du jour pré-remplie.
- Équipage : « / » tous les 3 lettres, majuscules, 5 trigrammes maximum, case assez large.
  Mise en forme des saisies dans `js/saisie.js` (testée par `tests/saisie.test.mjs`).
- Corbeille rouge à gauche de « Centrages » : « Tout effacer », « Effacer le chargement » ou « Annuler ».
  Les centrages enregistrés ne sont jamais touchés (l'effacement crée un nouveau centrage).
- Masses : « masse / max » en rouge, trait rouge au bout de chaque barre, marge dessous (maquette v3).
- « kg » affiché dans les cases de masse (plus petit, gris).
- Cases hors du dessin de l'avion en bleu pastel ; jaune gardé dans l'avion et pour le clignotement du carburant.
- Impression page 1 : la photo d'origine du tableur (Pax, Pax + Tank et Fret, les seules versions où elle figure)
  remplace le dessin, même place et même taille. Extraite par `outils/extraire-photo.mjs` → `images/avion-page1.jpg`
  (sans métadonnées). Le logo n'est pas repris.
- Fichiers de calcul inchangés (vérifié avec git) : les 91 cas comparatifs n'ont pas été relancés.
- Tests WebKit : 132 vérifications réussies ; saisies : 18 vérifications.

## 17/12/2026 — version 1.3

Aucun calcul changé.
- Fenêtre d'un rang : en haut à droite, « Total avion : N pax » avec le détail adultes · enfants.
  Il change à chaque toucher (adultes, enfants, PAX/CARGO, rangs cochés) et montre ce qu'il y aura après OK.
  Même règle que le résumé de l'écran : CO + rangs ; les stewards ne sont pas comptés.
- Fenêtre d'un rang : trois boutons « Vider le rang » (rouge), « Annuler » (gris, ne change rien), « OK » (vert, le plus grand).
  Les pavés des soutes, palettes et retardant avaient déjà « Annuler ». CO et stewards n'ont pas de fenêtre (un toucher change directement).
- Fichiers de calcul inchangés (vérifié avec git) : les 91 cas comparatifs n'ont pas été relancés.
- Tests WebKit : 145 vérifications réussies.

## 17/12/2026 — version 1.4

Remarques après essais sur iPad. Formules du moteur inchangées.
- Ligne vol : chaque case a la largeur de son contenu ; équipage limité à 4 trigrammes.
- Case « Masses » : bandeau vert « Masse de base » avec le détail Vide + PNT + Penderie + Lest (somme vérifiée
  pour tous les avions et toutes les versions) ; masses dans une pastille verte, orange ou rouge.
- Max conditions du jour : « Max 26 308 kg » en rouge sous chaque libellé.
- Résumé sur 2 lignes : adultes et enfants avec leur masse ; bagages + fret (cargo des sièges, CPT 3, CPT 4 sans
  le lest, palettes ; pas le galley, le CPT 2 ni la penderie).
- Fenêtre d'une soute : barres « masse / max » mises à jour pendant la frappe (max du tableau « MAX » de la page 4,
  par avion ; « pas de max » quand le tableur écrit « - »). Données dans `js/soutes-max.js`.
- Fenêtre d'un rang : « Annuler » sur fond rouge ; ligne « Bagages » (nombre de passagers avec bagage) et
  poids par bagage tapé ; la case B du rang reçoit nombre × poids, comme dans le tableur. Valise et poids dessinés
  sous le n° du rang. La fenêtre tient sans défilement sur un iPad 1080 × 810.
- « Étape suivante » demande si l'on copie le chargement (Oui, copier / Non, cabine vide / Annuler) ;
  trajet pré-rempli avec l'arrivée précédente, n° de vol + 1.
- 15 nouveaux cas LibreOffice (passagers et bagages dans le même rang, 3 par version à rangs) : aucun écart.
  Fichiers de calcul inchangés : les 91 anciens cas n'ont pas été relancés.
- Tests WebKit : 193 vérifications réussies.

## 17/12/2026 — version 1.5

Remarques après essais sur iPad. Aucun calcul changé.
- Liste des centrages : ordre fixe (date du vol la plus récente en haut, puis n° de vol croissant) ; « ouvert » marqué.
- Tous les boutons « Fermer » et « Annuler » : fond rouge, texte blanc.
- « À propos », « CDM et remarques », « Détail du calcul », « Aperçu impression » et « Imprimer » supprimés.
  Les anciennes données CDM, notes et signatures sont ignorées : tableaux vides à l'impression.
- « Centrages » remplacé par « ‹ Étape 1 / 4 › » : étapes = centrages de la même date, par n° de vol ;
  l'étape en cours est enregistrée avant de changer ; toucher « Étape » ouvre la liste.
- Bandeau « Masse de base » en vert pastel, titre plus gros ; barres des masses de la masse de base (0 %) au max (100 %).
- Bouton bleu « Feuille de centrage » : 4 pages A4 en plein écran, défilement au doigt, « Partager / Imprimer »
  (feuille de partage de l'iPad) et « Fermer ». PDF nommé « <trajet> rév. 34.pdf » (ou « Centrage rév. 34.pdf »).
  Le PDF est préparé à l'ouverture de l'écran, pour que la feuille de partage s'ouvre tout de suite au toucher.
- Fichiers de calcul inchangés (vérifié avec git) ; cas LibreOffice non relancés.
- Tests WebKit : 215 vérifications réussies.

## 17/12/2026 — version 1.6

Remarques après essai de la v1.5 sur iPad 9 (1080 × 810 points, paysage). Aucun calcul changé, impression inchangée.
- Écran principal entier sur 1080 × 810 (barre d'état iOS de 24 points comprise), sans défilement :
  bas du bouton « Feuille de centrage » à 739 points sur 786 (avion vide) et 773 sur 786 (avion très chargé,
  alertes affichées). Cases rouges du tableur et « Hors enveloppe » : une ligne par alerte (texte complet au toucher).
- Phrase d'avertissement du bas supprimée (la version reste dans le badge).
- Résumé des masses sur une seule ligne, à droite de la ligne vol, à la place de la phrase d'aide.
  Sa taille baisse si la place manque (15 px au plus, 9,5 px au moins) : à 1080 points, 13 px avion vide,
  10 px pour un chargement courant, 9,5 px avion plein. Textes de la ligne vol en 15 px au lieu de 16.
- Barre du haut : badge, versions, « ‹ Étape n / N › » centré, puis « Étape suivante » et la poubelle à droite.
- Fichiers de calcul inchangés (vérifié avec git) ; cas LibreOffice non relancés.
- Tests WebKit : 227 vérifications réussies.

## 19/12/2026 — version 1.7

Saisie siège par siège et reprise du chargement entre versions Tank. Aucun calcul changé, impression inchangée.
- Hauteur (iPad 9, 1080 × 810, barre d'état ôtée) : bas du bouton « Feuille de centrage » 739,4 → 738,8 points
  (avion vide) et 773,4 → 772,8 (avion très chargé), sans défilement. Le dessin, plus haut de 3,4 points
  (cercles « + »), est compensé par 2 points de marge en moins en haut et en bas du cadre de la cabine.
- C34 : Pax ↔ Pax + Tank et Combi ↔ Combi + Tank reprennent le chargement (cases du tableur, bagages, place des
  sièges, max du jour tapés). Ces versions ont les mêmes rangs et soutes : rien ne manque. Message si une
  case n'existe pas dans la version d'arrivée (js/reprise.js, tests/reprise.test.mjs).
- C35 : siège du CO dessiné au cockpit, libellé « CO » dessous ; toucher inchangé (vide → adulte → enfant → vide).
- C36 : toucher un siège : vide → adulte → enfant → vide, à sa place exacte (place mémorisée par siège,
  calcul toujours par rang). Appui long 0,5 s : fenêtre du siège (Vide, Adulte, Enfant, Bagage + poids ; dernier
  poids proposé). Rang CARGO : la fenêtre du rang s'ouvre. Cercle « + » sous chaque rang (27 points, zone de
  toucher 33 × 31). « zone hélice » au-dessus du rang. Siège portant un bagage : un toucher ouvre sa fenêtre.
- 3 cas saisis siège par siège dans WebKit (Pax, Pax + Tank, Combi, bagages sur sièges) comparés à LibreOffice :
  aucune différence (tests/cas-sieges.cjs).
- Tests WebKit : 271 vérifications réussies.

## 19/12/2026 — version 1.8

Menu ☰, synchro par n° de FDM, avion plus grand. Aucun calcul changé, impression inchangée.
- Hauteur (iPad 9, 1080 × 810, barre d'état ôtée) : avant, bas du bouton « Feuille de centrage » 738,8 / 772,8 points
  (vide / très chargé) ; après, l'écran remplit exactement 786 / 786 points dans les deux cas, sans défilement.
  La place du gros bouton va d'abord à l'avion (1 068 points de large au lieu d'environ 1 038), puis aux 3 cases du bas.
  iPad mini en paysage (1133 × 744) : défilement de 87 points en v1.7, 38 points maintenant (hors règle absolue).
- C38 : versions (arrondi 6, indisponibles en pointillés) dans la ligne avion, après l'avion et l'immatriculation ;
  trajet, vol, date et équipage dans la barre du haut, après le badge. Résumé à droite de la ligne avion.
- C39 : l'écran affiche « M73 » … « M80 » ; impression inchangée.
- Avion : même dessin, cadré sur le fuselage, bord à bord. Zone de toucher = case entière : siège côté hublot
  34 × 36 points, sièges côté couloir 34 × 23 à 26 (plus haut impossible sans changer le dessin : sièges serrés),
  « + » 34 × 33, CO 52 × 75, soutes inchangées.
- Gros bouton « Feuille de centrage » : première ligne du menu ☰.
- C37 : menu ☰ (glisse depuis la droite, par-dessus l'écran) : Feuille de centrage, Connexion mission (trigramme,
  n° de FDM « 023/2026 », adresse du NAS gardée sur l'iPad comme dans la Fiche Suivi Vol, MAJ), Historique de
  l'étape (Revenir), Centrages enregistrés, Fermer. Pastille sur ☰ : verte, orange, rouge, ou rien sans FDM.
  MAJ seulement au toucher : envoie mes étapes modifiées puis reçoit celles des autres ; une modification locale
  n'est jamais écrasée ; si mon envoi remplace la version d'un autre, l'app le dit et elle reste dans l'historique.
  Suppression synchronisée (version « supprimée » dans l'historique). Écran vide jamais envoyé.
- Script du NAS et paquet d'installation : privés (donnees-privees/, hors dépôt), testés en local seulement.
  PHP 7.3 non disponible ici : syntaxe vérifiée à la main, tests avec PHP 8.5 (33 vérifications), simulation de
  l'installation et du retour arrière (9 vérifications).
- Tests : WebKit 285 vérifications ; synchro entre deux iPads simulés 47 vérifications (faux NAS) et 46 avec le vrai
  script PHP local ; saisie 31 ; calculs : aucun écart. Fichiers de calcul inchangés (vérifié avec git).

## 19/12/2026 — version 1.9

Mot de passe de la synchro, adresse du NAS intégrée, avion plus haut. Aucun calcul changé, impression inchangée.
- Hauteur (iPad 9, 1080 × 810, barre d'état ôtée) : 786 / 786 points avant et après, vide et très chargé, sans défilement.
  Avion 1 068 × 156,0 → 1 068 × 169,7 points ; place libre dans les cases du bas (très chargé) 13 / 147 / 75 / 83 →
  13 / 133 / 62 / 69. iPad mini en paysage (hors règle) : défilement 38 → 52 points.
- C42 : dessin étiré en hauteur autour de l'axe (fuselage +12,7 %), sièges de même taille, espace visible d'environ 3,8
  points entre les 2 sièges collés de chaque côté. Zones de toucher : hublot 34 × 39, couloir 34 × 27 (haut) et
  34 × 29,5 (bas), autre siège du bas 34 × 29,5 (avant : 34 × 36, 34 × 23, 34 × 26) ; « + » 34 × 32,5 ; CO 52 × 85.
- C43 : adresse du NAS écrite dans l'appli ; case « Adresse du NAS » supprimée (adresse tapée en 1.8 ignorée).
- C41 : case « Mot de passe » (masquée, bouton œil, « Oublier sur cet iPad »), gardée sur l'iPad, envoyée dans un
  en-tête HTTPS. Messages : « Mot de passe incorrect », « Trop d'essais, réessaie dans 15 min », rappel « au moins
  10 caractères ». L'appli demande d'abord sa version au NAS : NAS en version 1 → envoi sans mot de passe (l'appli 1.9
  marche avant la mise à jour du NAS).
- Script du NAS version 2 et paquet de mise à jour : privés (donnees-privees/, hors dépôt), testés en local seulement
  (PHP 8.5 ; PHP 8.0 indisponible ici) : 52 vérifications PHP, simulation v1 → v2, changement du mot de passe et retour
  arrière (24 vérifications).
- Tests : garde-fou dans tous les tests WebKit (aucun appel au NAS ne peut partir de la page) ; les iPads simulés de la
  synchro bloquent le service worker et passent par un faux NAS intercepté dans le navigateur.
  WebKit 293 vérifications ; synchro 67 (faux NAS) et 62 avec le vrai script PHP local ; saisie 32 ; calculs : aucun écart.

## 19/12/2026 — version 1.10

- Barre du haut : « Étape n / N » devient un vrai bouton (cadre bleu arrondi) ; il ouvre seulement la liste des
  centrages, dans une fenêtre à part (Ouvrir / Supprimer / + Nouveau centrage, Fermer rouge). La liste quitte le menu ☰.
- Versions : disponibles sur fond gris clair, choisie en bleu plein, indisponibles en blanc pointillé.
- Menu ☰, Connexion mission : Mon Trigramme, N° de FDM, bouton MAJ vert (flèche ronde dessinée, qui tourne pendant
  la MAJ) avec « Dernière MAJ », puis Mot de Passe (œil) et « Oublier sur cet iPad ». Petits textes gris supprimés.
- Avion : cases Galley / CPT1 / CPT2 et Penderie agrandies dans la place libre (toutes versions, textes plus gros,
  toute la case se touche) ; « PSC Avt. » / « PSC Arr. » à l'écran (impression inchangée) ; « RANG » et n° de rang
  centrés dans l'allée (n° + kg centrés ensemble).
- « Masse de Base » : titre de la taille de la valeur, bandeau pas plus haut.
- Hauteur à 1080 × 810 inchangée : 786 / 786, sans défilement, à vide et très chargé.
- Aucun calcul, aucune impression, rien côté NAS ne change. Tests : écran 317/317, synchro faux NAS 66/66,
  synchro avec le script PHP v2 local 63/63 ; tous les tests bloquent les appels au vrai NAS.

## 19/12/2026 — version 1.11

- Changer d'étape au doigt : glisser vers la gauche = étape suivante, vers la droite = étape précédente (au moins
  80 points, nettement horizontal). Un glissé ne touche jamais un siège, n'ouvre rien, annule l'appui long ; rien si une
  fenêtre, le menu ou la feuille est ouvert, ni pendant une saisie. Petite animation, rebond à la 1re / dernière étape.
  Le texte de l'écran principal n'est plus sélectionnable (sauf les champs), sinon un glissé pouvait déplacer du texte.
- Dessin : sièges des rangs 55 × 40 unités (≈ 28 × 20 points ; v1.10 : 22 × 16), 6 points entre deux rangs (v1.10 : 12),
  rangs décalés vers l'arrière jusqu'au siège PSC Arr. ; cases avant au moins aussi grandes, plus hautes.
- Les 3 cases du bas prennent la hauteur de leur contenu (marge de 7 points en bas) ; l'avion passe de 170 à 210 points
  de haut, cadre aéré (allée 42 points au lieu de 30, « + » décollés, libellés moins collés). Pire cas mesuré (avion
  surchargé, alerte rouge, hors enveloppe) : encore 11 points de réserve à 1080 × 810.
- iPad plus larges (textes des cases plus grands) : si la page dépassait l'écran, le dessin rapetisse juste ce qu'il faut.
- Aucun calcul, aucune impression, rien côté NAS ne change. Tests : écran 349/349, hauteur 54/54 (7 versions et
  disposition MR, à vide et très chargé), synchro faux NAS 66/66 ; tous les tests bloquent les appels au vrai NAS.

## 19/12/2026 — version 1.12

- Dessin : la masse cargo / bagages d'un rang est écrite AU-DESSUS du fuselage, centrée sur sa colonne, sur la ligne de
  « zone hélice » (marron, taille 18, réduite si besoin pour tenir dans la colonne) ; la toucher ouvre le rang. Si le rang
  hélice ou un voisin a une masse, « zone hélice » monte d'une ligne : rien ne se chevauche. Dans l'allée : « RANG » + n°.
- Sièges des rangs 61 × 40 unités (≈ 31 × 20 points ; v1.11 : 28), 4 points entre deux rangs ; PSC Avt., PSC Arr. et
  le siège du cockpit ont exactement la même taille, chacun dans son sens.
- À l'écran « CO » devient « JS » (Jump Seat) ; l'impression garde « CO ».
- Menu ☰ en sections (titre gris + trait) : Feuille de centrage, Connexion mission (Trigramme, FDM, ligne MAJ : texte à
  gauche, bouton vert à droite), Mot de passe de l'équipe, Historique ; libellés plus gros, alignés devant leur case.
- Mot de passe : bouton bleu « Valider » (ou touche Entrée) qui vérifie SEULEMENT le mot de passe auprès du NAS, en un
  appel, sans envoyer ni recevoir de chargement (demande déjà comprise par centrage-sync.php v2, NAS inchangé), puis le
  garde sur l'iPad s'il est bon. Ensuite « Mot de passe enregistré ✓ » : plus jamais réaffiché (ni case, ni points, ni
  œil) ; « Changer » rouvre une case vide. Un mot de passe gardé en 1.11 passe directement à « enregistré ✓ ».
- Aucun calcul, aucune impression, rien côté NAS ne change. Tests : écran 360/360, hauteur 54/54 (pas de défilement,
  7 versions + MR, à vide et très chargé), synchro faux NAS 85/85, avec le vrai PHP v2 en local 82/82 ; tous les tests
  bloquent les appels au vrai NAS.

## 19/12/2026 — version 1.13

- Plusieurs MISSIONS sur l'iPad : une mission = ses étapes + son n° de FDM (facultatif) + son nom. Nom affiché
  « FDM 023/2026 » si un n° est saisi, sinon le nom tapé (l'ancien nom reste en petit sous le nom FDM). Deux missions de
  l'iPad n'ont jamais le même n° de FDM (message + « Ouvrir cette mission »).
- Menu ☰ : nouvelle section « Mission » (nom en gros + « Changer de mission ») sous Feuille de centrage. La fenêtre
  liste les missions (la plus récente en haut, l'ouverte marquée) : Ouvrir, Renommer, Supprimer (confirmation rouge ;
  la mission ouverte ne se supprime pas ; efface sur cet iPad seulement, jamais sur le NAS), « + Nouvelle mission »
  (n° de FDM ou nom ; elle s'ouvre vide, avec l'avion et la version de la mission précédente).
- « Étape n / N », flèches, glissé, liste des centrages : seulement la mission ouverte (par date puis n° de vol). La
  synchro suit la mission ouverte et son n° de FDM ; sans n° : « Saisis un n° de FDM pour synchroniser », aucun appel.
  Le champ « mission » est propre à l'iPad : il n'est jamais envoyé au NAS. Trigramme et mot de passe : communs.
- Passage en 1.13 : tout ce qui est sur l'iPad devient UNE mission (« FDM xxx/aaaa » si un n° était enregistré, sinon
  « Mission du JJ/MM ») sans réécrire les étapes ; copie des anciennes données gardée jusqu'à la vérification ; en cas
  d'échec, l'appli continue avec les anciennes données et réessaie au démarrage suivant. Plus de limite de 200 centrages :
  rien ne s'efface tout seul.
- Aucun calcul, aucune impression, rien côté NAS ne change.

## 19/12/2026 — version 1.14

- Bug de l'avion qui rapetissait après une MAJ (≈ 2/3 jusqu'au redémarrage) : la place était mesurée une seule fois,
  avec la hauteur VISIBLE de l'écran, réduite quand le clavier de l'iPad est ouvert (iOS ne prévient pas la page quand
  il se referme) ou pendant le premier dessin d'une relance. Maintenant : hauteur de l'écran sans clavier, et nouvelle
  mesure dès que la place change. Test qui échouait avant (avion à 140 points au lieu de 216) et passe après : MAJ
  réussie, refusée, NAS injoignable, clavier ouvert, relance après mise à jour, menu, changement de mission, rotation,
  à 1080 × 810 et 1366 × 1000.
- Menu ☰ : texte de la ligne MAJ aligné à droite, collé au bouton vert ; « MOT DE PASSE » descend tout en bas, juste
  au-dessus de Fermer, en section déroulante (fermée ; sa ligne montre « enregistré ✓ » vert ou « à saisir » orange ;
  ouverte d'office sans mot de passe ou après un refus du NAS) ; ligne de détail sous le nom de la mission.
- « Changer de mission » : fenêtre centrée de 620 points (coins arrondis, ombre, fond assombri, liste qui défile
  dedans), vrais boutons Ouvrir / Renommer / Supprimer (rouge), pastille verte « ouverte » ; Renommer et Nouvelle
  mission : cases sur toute la largeur, libellé au-dessus.
- « Étapes de la mission » : copie du chargement d'une autre étape (charge seulement : passagers, bagages, cargo,
  soutes, Galley, CPT, P, JS, PSC ; ni carburant, ni max du jour, ni trajet / vol / date / avion / version ; entre
  versions différentes, chaque case va dans le même rang / la même soute, le reste est listé), avec confirmation.
- Le n° d'étape = le n° de vol : « Étape 4 / 5 » = n° de l'étape / n° de la dernière ; « ⊕ Insérer une étape ici »
  avant la 1re, entre deux étapes et à la fin (les suivantes +1) ; supprimer : les suivantes −1 ; changer le vol de la
  1re renumérote les suivantes ; « Étape suivante » ajoute à la fin. Les étapes renumérotées partent à la MAJ comme
  des modifications normales.
- Autre iPad : toutes les 30 s (appli ouverte, au premier plan, menu et fenêtres fermés, mission avec FDM déjà passée
  par une MAJ, mot de passe enregistré), lecture
  seule auprès du NAS (une demande « maj » sans envoi : centrage-sync.php v2 n'écrit rien). Nouvelle version d'un autre
  trigramme : pastille orange + bandeau « Modifié par XYZ à 16:05 (étape 3) » avec Récupérer / Refuser. Rien ne change
  tout seul ; arrêt à l'arrière-plan et après un refus du mot de passe ; NAS injoignable : silence.
- MAJ : si le NAS a, pour une étape que j'envoie, une version plus récente faite par un autre iPad, question avec
  « Récupérer la sienne », « Envoyer la mienne », « Annuler ». « Récupérer la sienne » n'envoie RIEN pour cette étape :
  sa version (déjà lue sur le NAS) remplace la mienne sur l'iPad, et la mienne est gardée sur cet iPad seulement
  (Historique, bouton « Reprendre »). Ainsi la dernière version du NAS reste la sienne, avec son trigramme : l'autre
  iPad ne reçoit rien et ne voit pas « modifié par » moi (un « revenir » du NAS v2 aurait porté mon trigramme).
  Vérifié par un test à deux iPads, sur le faux NAS et avec le vrai script PHP v2 en local.
- Sièges plus hauts à l'écran : 31 × 26,4 points (20,3 avant) ; allée 42 points et 9 points entre les sièges d'une
  paire gardés, fuselage plus haut. Dans le pire cas (alertes rouges affichées, il ne reste qu'environ 1 point) les
  sièges gardent leur taille : les écarts se resserrent d'abord, puis l'allée (30 points), sans défilement.
- Aucun calcul, aucune impression, rien côté NAS ne change.

## 19/12/2026 — version 1.15

- Rang en CARGO : ligne « Sièges occupés par le cargo (sur les 4 du rang) » avec 4 boutons 1 à 4 (petits sièges
  dessinés), 4 par défaut et pour les anciennes données. Seuls ces sièges sont marron avec une valise sur le dessin.
  Le calcul ne change pas (les kg restent au bras du rang). Le nombre suit « Reproduire aux rangs », la copie du
  chargement et l'export / import. La Feuille n'imprime pas les sièges : impression inchangée.
- Ordre de placement quand l'appli place elle-même (fenêtre du rang, Reproduire, copie) : 1 = hublot côté haut,
  2 = les deux hublots, 3 = + couloir côté haut, 4 = plein ; adultes, puis enfants, puis bagages posés sur un siège.
  Les sièges choisis au doigt ne bougent pas. Les rangs placés par l'appli avant la 1.15 sont redessinés dans ce
  nouvel ordre (même contenu, même calcul).
- Case « Poids par bagage » toujours normale (blanche, même hauteur que la case kg du cargo), même à 0 ou vide.
- Claviers : case kg et touches dans un cadre jaune pâle ; touches carrées 62 × 62, 6 par ligne, blanches à bord
  jaune ; ⌫ et C plus jaunes ; même style partout. Fenêtre du rang entière à 1080 × 810 (espacements resserrés).
- Sièges du dessin + 10 % (34 × 29 points, 31 × 26,4 avant), tous pareils ; allée jamais plus étroite qu'avant ;
  aucun défilement dans les 7 versions + MR, pire cas compris.
- Palettes : n° tout en haut, masse en gros à la verticale (un chiffre par ligne, puis « kg »), même taille pour
  toutes. Fenêtre de la palette : « Palette 32 kg / Couverture 17 kg / Filet 9 kg / 2 Chaussettes 78 kg » (texte
  seulement) ; « Max du tableur (M80, …) ».
- Poubelle : « Réinitialiser Chargement » (garde carburant, max du jour, trajet, vol, date, équipage, avion,
  version), « Supprimer cette Étape » (les suivantes renumérotées), « Supprimer toutes les Étapes » (2e confirmation
  rouge ; la mission quitte cet iPad seulement, rien n'est effacé sur le NAS). « Tout effacer » retiré.
- Exporter / Importer remplacent MAJ : plus aucune fusion automatique. Exporter envoie toute la mission (étapes
  supprimées, insérées, renumérotées) et devient LA version du NAS (question si quelqu'un a exporté après mon dernier
  import / export). Importer remplace toute la mission de l'iPad par la dernière version exportée (question si des
  modifications non exportées seraient perdues). Pastille orange « non exporté ». Le bandeau prévient seulement
  (« Nouvelle version exportée par XYZ à 17:30 », bouton Importer, croix) et ne change jamais rien seul ; il est
  placé sous la barre du haut. Vérifié avec le vrai centrage-sync.php v2 en local, sans le modifier.
- Aucun calcul, aucune impression, rien côté NAS ne change.

## 19/12/2026 — version 1.16

- Bug : sur PC (Chrome Windows, souris), le dessin de l'avion ne réagissait plus aux clics, depuis la 1.14. Cause : le
  recalcul de la taille de l'avion (1.14, C78 et C72) redessinait l'avion en grand « pour voir » puis le resserrait.
  Avec les vraies barres de défilement de Chrome Windows, quand l'avion en grand faisait juste dépasser la page, la barre
  apparaissait puis disparaissait sans fin : l'avion était redessiné jusqu'à 120 fois par seconde, les sièges remplacés
  entre l'appui et le relâchement de la souris, et Chrome n'envoyait plus le clic (au doigt, l'iPad envoie le toucher
  d'un coup : pas touché). Typiquement : fenêtre Chrome plein écran sur un écran 1920 × 1080 (1920 × 960 utiles).
  Correction : le resserrement est calculé sans dessiner, l'avion n'est redessiné que s'il change, et la place de la
  barre de défilement est toujours réservée sur PC. Test avec de vrais clics de souris (Chromium avec barres de
  défilement, 4 tailles de fenêtre) et de vrais touchers (WebKit) : il échoue sur la 1.15 et passe en 1.16.
- Cargo : « 2 » = deux sièges côte à côte (hublot + couloir du côté haut) ; 3 = + hublot côté bas ; passagers inchangés.
  Anciens rangs cargo redessinés. Bouton choisi : fond beige, bordure marron foncé ; petits sièges 20 % plus gros.
- Palettes : chiffres et « kg » dans le bleu du n° de palette.
- Historique de la MISSION dans le menu (un export = une ligne), lignes touchables : aperçu et « Reprendre cette
  version ». Le NAS v2 ne renvoie les données que de la dernière version : chaque iPad garde donc 7 jours une copie
  complète des versions qu'il exporte, importe, ou que le bandeau voit passer (même demande au NAS, aucune en plus).
  Une version jamais vue par cet iPad ne peut pas être reprise (message clair). Reprendre ne fait aucun appel au NAS ;
  la mission est ensuite « non exportée ».
- Aucun calcul, aucune impression, rien côté NAS ne change.

## 20/12/2026 — version 1.17

- Résumé du chargement en 3 pastilles sur la ligne de l'avion : passagers (bleu), cargo (marron), charge totale (bleu
  marine). L'ancienne ligne finissait par « = Bagages + Fret » : elle oubliait les passagers (défaut d'affichage).
  Cargo = rangs cargo + palettes + soutes (penderie au-delà de 30 kg, CPT 4 sans le lest). Charge totale = passagers +
  bagages + cargo. Elle est plus petite que la « charge marchande » du tableur, qui compte aussi penderie 30 + lest
  (formule du tableur, non modifiée). Onglets « Pax+Tank », « Combi+Tank », immatriculation sans espaces.
- Fenêtre du rang : case passagers + case cargo (total de l'avion, détail en kg, rangs cargo, lest rappelé non compté),
  en direct pendant la frappe et avec « Reproduire aux rangs ». Fenêtre pas plus haute qu'avant.
- Claviers : case kg à la largeur du clavier, cadre jaune resserré et centré (tous les claviers).
- Ouverture d'une étape : la version et l'avion étaient déjà enregistrés dans l'étape et voyagent avec Exporter /
  Importer. Mais toucher un onglet de version change la version de l'étape même sans rien taper : l'étape se rouvrait
  alors sur cette version vide. Maintenant, si la version enregistrée est vide et qu'une autre a des données, l'étape
  s'ouvre sur celle-ci (la dernière modifiée), partout : démarrage, Changer de mission, Importer, Reprendre, < >,
  glissement.
- Aucun calcul, aucune impression, rien côté NAS ne change.

## 20/12/2026 — version 1.18

- Pastille cargo de l'écran principal : « kg » après chaque valeur du détail, comme dans la fenêtre du rang
  (« cab. 480 kg · CPT3 1 000 kg · CPT4 0 kg »).
- Texte centré dans les 3 pastilles (passagers, cargo, charge totale) et dans les deux cases en haut de la fenêtre du rang.
- Pastilles plus hautes (45 px au lieu de 26 à 33), prises dans la marge libre au-dessus et au-dessous de la bande :
  la bande garde sa hauteur, l'avion ne bouge pas et ne rapetisse pas. Gros chiffre 20 px (avant 12 à 17), détail
  jusqu'à 13 px (avant 8 à 10,5), marge intérieure en haut et en bas (le détail n'est plus coupé).
  Chargement très chargé (6 éléments de cargo) : le détail rapetisse d'abord (8 px au moins), puis le gros chiffre
  (13 px au moins) ; toujours une seule ligne de détail.
- Onglets de version un peu resserrés (12 px). Zone de toucher de 45 pt de haut (invisible) : un toucher juste
  au-dessus ou au-dessous d'un onglet le choisit.
- Aucun calcul, aucune impression, rien côté NAS ne change. Erreurs du tableur toujours reproduites telles quelles.

## 20/12/2026 — version 1.19

- Carte Masses : plus de titre « MASSES », la bulle « Masse de Base » est tout en haut. Bulle du bas renommée
  « Charge Offerte restante » (même valeur), sans la petite ligne « charge offerte − charge marchande ». À l'écran
  seulement : la feuille imprimée garde ses mots.
- Ordre des barres : Décollage, Atterrissage, puis Sans carburant ; même ordre dans « Max conditions du jour », chaque
  case en face de sa barre. Chaque barre lit toujours son propre max.
- Titres des barres 18 px (avant 14), libellés Carburant et Max du jour 17 px (avant 14), gras, bleu marine foncé.
  « Max … kg » rouges inchangés.
- Carte Masses aérée avec la place gagnée : espaces réguliers de 14 px, barres 20 px (avant 16), « marge » 15 px
  (avant 13). Hauteur des cartes inchangée : l'avion garde sa taille. Colonne de gauche un peu plus large (262 px au
  lieu de 228 sur iPad 9 ; 282 au lieu de 270 sur grand écran) pour que « Sans carburant » tienne sur une ligne.
- Aucun calcul, aucune impression, rien côté NAS ne change.

## 20/12/2026 — version 1.20

- Écran principal (maquette écran v2), écran seulement :
  - Masse de Base en couleur neutre (gris-bleu, texte bleu marine). Le vert reste pour les valeurs qui peuvent
    passer orange / rouge.
  - Cartes Carburant et Max conditions du jour : cases plus grandes (42 px de haut au lieu de 32, chiffres 20 px au
    lieu de 16, 104 px de large au lieu de 76), lignes réparties sur toute la hauteur ; colonne de gauche 282 px
    (avant 262). « Max … kg » rouges inchangés.
  - Valeurs des masses et de la Charge Offerte restante en chiffres noirs ; la pastille garde la couleur d'état.
  - Titres CARBURANT, MAX CONDITIONS DU JOUR, CENTRAGE en bandeau bleu marine, texte blanc 15 px.
  - Graphique de centrage : un point qui sort des axes est posé au bord du cadre, avec une flèche et sa valeur en
    rouge (% MAC à gauche / à droite, kg en haut / en bas). Bandeau « Hors enveloppe » non tronqué : une ligne courte
    par point (« ATT 56,55 % trop arrière (limite 23,2 %) ») ; le texte complet s'ouvre au toucher.
  - Bande du haut : bouton « M80 » (44 pt, 19 px) avec l'immatriculation dessous (« F-ZBMM ») ; MR / MRE retiré de la
    bande, visible dans la liste du sélecteur (« M80 · F-ZBMM · MRE »). Onglets de version de 44 pt, texte 15 px ;
    zone de toucher = l'onglet visible (la zone invisible de la 1.18 est retirée). S'il manque de la place, les
    marges des onglets se resserrent d'abord, puis le détail des pastilles ; dans un chargement extrême, la ligne de
    détail la plus longue finit par « … » : une pastille ne recouvre jamais un onglet.
  - Hauteur de l'avion inchangée.
- Donnée avion : lest du MILAN 80 en version Fret : 220 kg. Les autres avions et versions ne changent pas.
- Rien côté NAS.

## 20/12/2026 — version 1.21

- Bande du haut :
  - bouton avion et onglets descendus : petite marge au-dessus (≈ 5 px), entièrement visibles. La bande passe de 35
    à 44 px en prenant les 6 px qui la séparaient du dessin et 3 px de l'écart avec la barre du haut : hauteur totale
    et taille de l'avion inchangées (iPad, 786 points utiles).
  - onglets de taille et de place fixes dans les 7 versions, quel que soit le chargement. Avant, l'onglet ouvert,
    écrit en gras, était plus large de 2 à 4 px et poussait les suivants, et la marge intérieure se resserrait
    (9 → 7 → 5 px) selon la place prise par les pastilles. Maintenant : marge intérieure fixe, largeur du texte en
    gras réservée ; ce sont les pastilles qui s'adaptent.
  - plus de pastille du total ; pastilles pax et cargo avec le détail en petites colonnes (nom en petit au-dessus,
    masse en gras dessous) : « 4 Ad », « 0 Enf », « Bag », « Cab », « Galley », « CPT2 », « Pend », « Pal », « CPT3 »,
    « CPT4 » (majuscule, sans point). Pastilles de 50 px (45 avant). Jamais de « … ».
- Fenêtre du rang : même présentation en colonnes ; case pax à côté de « Rang N », case cargo sur toute la largeur
  dessous (2 lignes de colonnes au-delà de 6 éléments), rangs et lest en petite ligne. Même largeur (520) en PAX et
  en CARGO ; tient dans l'écran avec le clavier.
- Barres de masse : longueur = masse max structurale ; trait rouge à la max du jour, partie au-delà hachurée claire ;
  marge comptée par rapport à la max du jour ; au-delà de la max structurale, barre pleine rouge.
- Graphique de centrage : étiquette à gauche du point quand elle dépasserait à droite, gardée dans le cadre, écartée
  des autres : toujours entière, jamais de recouvrement.
- Aucun calcul ne change, l'impression non plus. Rien côté NAS.

## 20/12/2026 — version 1.22

- Écran, 7 versions : « Charge Offerte restante » = la plus petite des 3 marges affichées sous les barres (Décollage,
  Atterrissage, Sans carburant, chacune par rapport à sa max du jour). Rouge si négative. Exemple : décollage
  29 000 kg pour une max du jour de 29 000 kg → 0 kg. Masses et % MAC inchangés ; la feuille imprimée garde ses
  chiffres (charge offerte, charge disponible).
- Fenêtre du rang moins haute (elle défilait sur l'iPad, 786 points utiles, dans le cas le plus haut : PAX,
  bagages, clavier, 7 rangs à reproduire) : jusqu'à 4 éléments, le détail cargo est sur la même ligne que
  « Cargo … kg » ; boutons 0 à 4, touches du clavier et espaces un peu resserrés.
- Anciens tests (1.17 à 1.21, test général) relancés et adaptés aux changements voulus des 1.21 et 1.22.
- Aucun changement de calcul des masses, ni de l'impression. Rien côté NAS.

## 20/12/2026 — version 1.23

- Barres de masse sur une échelle commune : une seule échelle pour Décollage, Atterrissage et Sans carburant, de
  0 kg (à gauche) à la plus grande des 3 max structurales ; chaque barre s'arrête à SA max structurale (M80 Pax :
  29 574 / 28 123 / 26 308 kg → environ 100 % / 95 % / 89 %). Remplissage = masse, trait rouge = max du jour,
  hachures au-delà ; au-delà de la max structurale, barre pleine rouge. Sous chaque barre : « marge X kg · max
  structurale Y kg ».
- Aucun calcul ne change, l'impression non plus. Rien côté NAS.

## 20/12/2026 — version 1.24

- Barres de masse : la ligne des masses (pastille et « / … kg max ») finit au bout de SA barre, comme les barres sur
  l'échelle commune. Sur iPad, espaces de cette ligne un peu resserrés pour que « Sans carburant » (barre la plus
  courte) tienne.
- Aucun calcul ne change, l'impression non plus. Rien côté NAS.

## 20/12/2026 — version 1.25

- Alertes qui clignotent lentement (≈ 1 s rouge plein, 1 s rouge pâle) tant qu'elles durent : barre de masse et sa
  pastille au-dessus de la max du jour, cases % MAC hors enveloppe, « Charge Offerte restante » négative. Même avec
  « Réduire les animations » sur l'iPad. Animation CSS seulement : l'avion n'est pas redessiné.
- Bandeau « Cases rouges du tableur » supprimé sous l'avion. Chaque alerte reste visible ailleurs : barres et pastilles,
  % MAC, cases « Max conditions du jour », cadres rouges du dessin (rangs, soutes, palettes, soute à retardant). Les
  alertes qui n'avaient pas d'autre affichage clignotent maintenant sur leur case : total CPT 3 + CPT 4 (cadres sur CPT 3
  et CPT 4), charge cargo totale (pastille Cargo), max du jour en rouge (« / … kg max » de la barre).
- Masses au-dessus des rangs : même taille pour tous les rangs, quelle que soit la valeur (taille où « 9 999 kg »
  tient) ; même règle pour les masses Galley / CPT 1 / CPT 2 et les palettes.
- Ligne « marge … · max structurale … » : finit au bout de sa barre.
- « Sans Carburant » écrit avec un C majuscule partout à l'écran (l'impression ne change pas).
- Menu ☰ : « MASSE ET CENTRAGE MISSIONS » et « PARTAGE MASSE ET CENTRAGE MISSION » ; titres de section en bandeau bleu
  marine, texte blanc gras ; espaces entre sections un peu resserrés.
- Mission « comme un document » : boutons « Nouvelle Mission », « Sauvegarde Locale Mission », « Charger Mission ».
  Les modifications depuis la dernière sauvegarde (brouillon) restent enregistrées en continu et sont reprises à la
  réouverture (« Modifications non sauvegardées reprises ») ; « ● non sauvegardé » à côté du nom. Nouvelle / Charger avec
  des modifications : « Sauvegarder la mission en cours sur l'iPad ? » (Sauvegarder / Ne pas sauvegarder / Annuler).
  Exporter sauvegarde d'abord ; Importer avec des modifications non sauvegardées pose la question habituelle
  (« Tes modifications depuis ton dernier export seront perdues. Importer quand même ? »). Missions déjà
  sur l'iPad : gardées telles quelles et considérées comme sauvegardées.
- Fenêtre « Étapes de la mission » : plus de « Insérer une étape ici » après la dernière étape ; contour noir fin sur
  « + Nouvelle étape ».
- Fenêtre du rang : touches du clavier de nouveau carrées (56 × 56).
- Tests : test général relancé ; attendus mis à jour pour les changements voulus des versions 1.22 à 1.25.
- Aucun calcul ne change, l'impression non plus. Rien côté NAS.

## 21/12/2026 — version 1.26

- Donnée avion : lest du MILAN 80 en version Fret de nouveau à 100 kg, valeur du tableur (rév. 34). Tous les lests
  (7 versions, MILAN 73 à 80) sont identiques à ceux du tableur.
- Conséquence (Fret, MILAN 80 seulement) : masse de base 120 kg plus basse ; masses sans carburant, décollage et
  atterrissage 240 kg plus basses (le lest est aussi compté dans le CPT 4) ; centrage plus avant. Feuille imprimée :
  seules les valeurs qui dépendent de ce lest changent.
- Rien d'autre ne change. Rien côté NAS.

## 21/12/2026 — version 1.27

- Sauvegarde des missions sur l'iPad : seul « Sauvegarde Mission » écrit la sauvegarde d'une mission (et aussi Exporter,
  qui sauvegarde d'abord, l'import et la création d'une mission) ; chaque mission a la sienne.
- Poubelle : « Effacer toutes les Étapes » (avant : « Supprimer toutes les Étapes ») efface tout ce qui est à l'écran et
  ouvre une page blanche, comme Nouvelle Mission. La mission sauvegardée reste dans « Charger Mission », avec son nom.
  S'il y a des modifications non sauvegardées : « Sauvegarder la mission en cours sur l'iPad ? » d'abord. Une page
  blanche quittée sans rien y taper n'est pas gardée dans la liste.
- Supprimer une mission de l'iPad : seulement depuis la liste de « Charger Mission », avec confirmation.
- « Renommer » (Charger Mission) renomme aussi la mission sauvegardée.
- Menu ☰ : « Sauvegarde Locale Mission » devient « Sauvegarde Mission » ; les 3 boutons en couleur, pleins, texte blanc
  gras : Nouvelle Mission vert, Sauvegarde Mission bleu marine, Charger Mission orange.
- Importer : la version importée devient la sauvegarde de la mission (pas de « non sauvegardé ») ; les autres missions
  ne bougent pas.
- Pastille ☰ : verte après « Importer » depuis le bandeau « Nouvelle version exportée par… » (elle restait orange).
- ECA n'existe pas sur les MILAN 73 et 74 (Q400 MR), comme Pax+Tank : dans la liste des avions, les avions où la
  version ouverte n'existe pas sont grisés (« pas en ECA »). Une étape dans une version qui n'existe pas sur son avion
  s'ouvre avec un message clair, sans l'ancien écran dessous.
- Case « Max conditions du jour » en rouge (au-dessus de la max structurale) : elle clignote, comme les autres alertes.
- Aucun calcul ne change, l'impression non plus. Rien côté NAS.

## 21/12/2026 — version 1.28

- Poubelle : chacune des 3 actions demande confirmation (« Réinitialiser le chargement de l'étape N ? »,
  « Supprimer l'étape N ? », « Effacer toutes les étapes ? »), bouton rouge pour agir, « Annuler » ne change rien.
  Avec des modifications non sauvegardées, « Effacer toutes les étapes » ouvre seulement la fenêtre
  « Sauvegarder la mission en cours sur l'iPad ? » (jamais deux fenêtres de suite).
- Menu ☰ : le nom de la mission est une zone de saisie (vide : « Mission sans nom » en gris) ; validé en quittant la
  case ou par Entrée ; renomme aussi la mission sauvegardée, comme « Renommer ».
- « Sauvegarde Mission » en bleu vif (#1E6FD9), plus le bleu marine des bandeaux.
- Partage : « N° de FDM ou Nom Mission ». Une mission s'exporte / s'importe avec un n° de FDM (comme avant) ou avec un
  nom (lettres, chiffres, espaces, tiret, 30 caractères au plus) ; majuscules, accents et espaces en trop ne comptent
  pas. Le NAS n'accepte qu'une clé au format d'un n° de FDM : un nom y est ramené par l'appli à une clé de même forme,
  d'« année » 5000 à 9999 (jamais une vraie FDM). Les missions déjà exportées par n° de FDM ne changent pas.
- Fenêtre du rang : dans « Reproduire ce chargement aux rangs », la pastille du rang zone hélice est entourée de
  pointillés rouges (aussi sélectionnée, ou rang en cours).
- Aucun calcul ne change, l'impression non plus. Rien côté NAS.

## 21/12/2026 — version 1.29

- Boutons sans « + » : « Nouvelle Étape » (fenêtre « Étapes de la mission ») et « Nouvelle Mission » (fenêtre
  « Charger Mission »), tous deux avec un contour noir fin. Les boutons ronds sous les rangs ne changent pas.
- Aucun calcul ne change, l'impression non plus. Rien côté NAS.

## 21/12/2026 — version 1.30

- Plus d'état orange « presque au max » : une valeur est verte si elle est inférieure ou égale à sa limite (même à 1 kg
  près), rouge (clignotant) au-delà. Concerne les 3 barres Décollage, Atterrissage, Sans Carburant (barre, pastille kg,
  « marge … ») et les petites barres des soutes dans leurs fenêtres. Les autres indicateurs étaient déjà vert / rouge.
- Les oranges qui ne sont pas des alertes de limite ne changent pas (Charger Mission, pastille ☰ « à exporter »,
  messages d'information, sièges Enfant).
- Écran seulement : aucun calcul ne change, l'impression non plus. Rien côté NAS.

## 21/12/2026 — version 1.31

- Présentation TÉLÉPHONE (iPhone et Android) : même appli, même adresse, même calcul, mêmes missions, même partage NAS.
  Elle se met toute seule sur un écran de moins de 600 points de large (tous les téléphones en portrait ; le plus petit
  iPad fait 744), ou sur un téléphone tenu en paysage (moins de 500 de haut, au plus 1 000 de large, écran tactile).
  L'iPad et le PC ne changent pas (captures comparées avant / après, 7 versions + MR, menu, fenêtres).
- Écran du téléphone (portrait), la page défile : barre fixe en haut (version, ‹ Étape ›, poubelle, ☰) avec le bandeau
  résultat (Décollage, Atterrissage, Sans Carburant, % MAC D/L, % MAC ATT, enveloppe ; vert / rouge clignotant comme sur
  iPad) ; avion et versions ; pastilles Pax / Cargo ; avion dessiné à la verticale, nez en haut (dessin iPad tourné d'un
  quart de tour, textes à l'endroit) pour les 7 versions, numérotation MR comprise ; puis Carburant, Max conditions du
  jour, Masses, Centrage.
- Toucher un élément du dessin ouvre la même fenêtre que sur iPad. Fenêtres à la largeur de l'écran, boutons ≥ 40 points.
  La ligne du vol (terrains, n° de vol, date, équipage) et « Étape suivante » passent en haut du menu ☰.
- Tenu en paysage : présentation téléphone, bandeau résultat sur une seule ligne.
- Installation : manifeste en toutes orientations (avant : paysage imposé, ce qui aurait tourné l'appli installée sur un
  téléphone Android ; Safari sur iPad n'utilise pas ce réglage). Nouveau fichier `js/cabine-telephone.js`, dans le cache
  hors ligne.
- Aucun calcul ne change, l'impression non plus. Rien côté NAS.

## 21/12/2026 — version 1.32

- Nouvelle version publiée : à l'ouverture de l'appli, avant le premier toucher, elle s'affiche tout de suite (avant : il
  fallait ouvrir l'appli deux fois). Si elle arrive après le premier toucher, l'appli ne se recharge JAMAIS toute seule :
  un petit bouton « Nouvelle version prête » apparaît en bas à gauche, à toucher quand on veut. La saisie et le brouillon
  de la mission sont conservés. Sans réseau ou réseau mauvais : rien ne bouge, aucune boucle de rechargement.
  Vaut à partir de la 1.32 : le passage 1.31 → 1.32 demande encore deux ouvertures.
- Nom de l'appli installée sur l'écran d'accueil : « Weight & Balance » (iPad, iPhone, Android, PC). Les titres dans
  l'appli ne changent pas.
- Rien d'autre ne change (calcul, impression, affichage iPad / PC).

## 21/12/2026 — version 1.33

- Nom court de l'appli installée (sous l'icône) et titre pour l'écran d'accueil Apple : « Weight & Bal », qui s'affiche
  en entier sous l'icône du téléphone (« Weight & Balance » était coupé : trop large). Le nom complet reste
  « Weight & Balance ». Rien d'autre ne change.

## 22/12/2026 — version 1.34

- Téléphone (iPad et PC inchangés) :
  - avant de l'avion comme le dessin du tableur / de l'iPad tourné (nez pointu, pare-brise, chevrons du cockpit, double
    cloison), JS au milieu dans l'axe ;
  - avion plus étroit : mêmes sièges, allée réduite à la largeur du n° de rang ; ⊕ au bout de chaque rang, à gauche hors
    du fuselage (même fenêtre qu'en touchant le rang) ; masses des rangs à droite ;
  - avion à gauche sur 2 lignes, 7 versions en grille 4 × 2 de cases identiques (« Pax / + Tank », « Combi / + Tank ») ;
  - la ligne du vol et « Étape suivante » reviennent sur la page (plus dans le menu ☰), sur 2 lignes ;
  - ordre de la page : barre du haut, vol, avion et versions, Carburant, bandeau résultat, pastilles Pax / Cargo, avion
    dessiné, Max conditions du jour, Masses, Centrage. En défilant, la barre, le bandeau résultat et les pastilles
    restent collés en haut (environ 180 points, ≤ 25 % de l'écran) ; pastilles plus compactes (détail sur une ligne) ;
  - barre du haut sur une ligne même avec des n° de vol à 3 chiffres.
- Tous supports : dans la ligne du vol à l'écran, la date vient avant les aéroports. Impression inchangée.
- Aucun calcul ne change. Rien côté NAS.

## 22/12/2026 — version 1.35

- Nez de l'avion d'après le tableur, sur tous les supports : ogive pointue, trait en travers près de la pointe, pare-brise
  en V (2 vitres), vitres latérales (traits droits vers un petit rectangle contre la cloison), double cloison.
  - Téléphone : dessin v9 (vertical, nez en haut), JS au milieu.
  - PC : nez long dans la place libre à gauche du dessin, allongé selon la place (fenêtre Chrome agrandie : nez long
    complet), sans réduire ni déplacer l'avion ; nez court s'il n'y a pas de place (plein écran 1920 × 1080).
  - iPad : nez court (le dessin occupe déjà la largeur). La cabine et le JS ne bougent pas.
- Téléphone :
  - ligne du vol avec une petite étiquette au-dessus de chaque case (Date, Terrains, N° vol, Équipage), sans « · » ;
    ligne 1 : Date | Terrains | N° vol ; ligne 2 : Équipage + « Étape suivante », bords alignés ;
  - ⊕ à droite de chaque rang ; masses des rangs et « zone hélice » à gauche ;
  - correction : les fenêtres (rang, soutes, claviers, menu…) passaient sous la barre du haut collée ; elles s'ouvrent
    désormais entières, au-dessus de tout, et leurs boutons du bas restent visibles.
- Aucun calcul ne change, l'impression non plus. Rien côté NAS.

## 22/12/2026 — version 1.36

- Correction (tous supports) : dans une mission de plusieurs étapes, changer la date d'une étape la déplaçait (les étapes
  étaient rangées par date) : la flèche › ou ‹ ne faisait plus rien, et après rechargement l'ordre était changé
  (ex. 2, 3, 1). Défaut présent depuis la 1.13, sans lien avec la 1.34.
- Les étapes restent désormais dans l'ordre de la mission : n° d'étape (case « vol ») si toutes les étapes en ont un,
  sinon ordre de création (une étape insérée prend sa place). La date ne sert plus à ranger les étapes.
- Vérifié : date de la 1re, du milieu, de la dernière étape (plus tôt, plus tard, incomplète, effacée), terrains, n° de vol,
  mission avec et sans n° de vol, avant et après rechargement, sur iPad, PC et téléphone.
- Aucun calcul ne change, l'impression non plus. Rien côté NAS.

## 26/12/2026 — version 1.37

- Une couleur de fond par case (tous supports) : carburant turquoise ; max conditions du jour : Décollage vert,
  Atterrissage bleu, Sans Carburant violet. Case en dépassement toujours rouge clignotante, case de carburant à remplir
  toujours jaune clignotante.
- iPad (1100 points de large ou moins) : le « kg » de la case max Sans Carburant ne touche plus le bord droit ; les trois
  cases max ont la même largeur et la même marge (tailles des chiffres et hauteur de page inchangées).
- Aucun calcul ne change, l'impression non plus. Rien côté NAS.

## 26/12/2026 — version 1.38

- Menu ☰ (tous supports) : chaque partie dans sa propre carte blanche (bord gris clair arrondi, ombre légère), 12 points
  d'espace entre les cartes ; les bandeaux bleu foncé restent. « Fermer » seul, tout en bas.
- Textes, boutons et comportements du menu inchangés. iPad et PC : le menu tient toujours sans défiler, mot de passe
  fermé ; téléphone : comme avant.
- Aucun calcul ne change, l'impression non plus. Rien côté NAS.

## 26/12/2026 — version 1.39

- Menu ☰, carte « Partage » : bouton « Importer depuis Suivi » : lit les étapes de l'appli Fiche Suivi Vol qui ont le même
  n° de FDM (un nom de mission ne suffit pas). Sens unique : rien n'est envoyé, modifié ni effacé dans Suivi.
- Résumé avant d'importer (étapes à créer, cases à remplir, ancienne → nouvelle valeur), puis Importer ou Annuler.
- Rempli : date, terrains, n° de vol (= n° d'étape), équipage, carburant décollage, carburant étape. Une valeur tapée n'est
  jamais remplacée ; une valeur importée et pas retouchée suit les changements faits dans Suivi ; la date mise par l'appli
  compte comme vide.
- Étape supprimée dans Suivi : signalée, gardée. Terrains différents tapés ici : signalé, rien n'est posé sur l'étape.
- Mot de passe du Carnet de vol demandé une fois, gardé sur l'appareil ; refusé : oublié, aucun nouvel essai automatique.
- La carte « Partage » est un peu resserrée pour que le menu tienne toujours sur iPad.
- Aucun calcul ne change, l'impression non plus. Rien à installer côté NAS.

## 26/12/2026 — version 1.40

- Ligne « Suivi : 12 pax · fret 300 kg » sous les pastilles Pax / Cargo : nombre de pax tapé dans Suivi et total du fret,
  repris par « Importer depuis Suivi ». Information seule : rien n'est placé sur l'avion ; rien si non renseigné.
- Dès qu'il y a quelque chose à bord, un écart avec le centrage est signalé par « ≠ » en ocre (jamais de rouge).
- « × » : masquée sur cette étape ; elle revient à un import où les valeurs de Suivi ont changé.
- iPad et PC : dans la place libre sous la pastille Cargo, rien ne bouge ; téléphone : une ligne sous les pastilles.
- Test général « app » remis à jour (ordre des étapes de la 1.36, couleurs de la 1.37) : il va de nouveau jusqu'au bout.
- Aucun calcul ne change, l'impression non plus. Rien côté NAS.

## 26/12/2026 — version 1.41

- C173 : « Importer depuis Suivi » place les PSC (« 2 + 14 » : 2 PSC + 14 passagers), annoncés dans le résumé avant tout
  changement :
  - Pax, Pax+Tank : avec passagers, 1 PSC au siège steward avant, 2 PSC avant et arrière ; sans passager, 1 PSC au jump
    seat, 2 PSC au 1er rang de chaque côté de l'allée ;
  - ECA, Combi, Combi+Tank : 1 PSC au plus (steward avant avec passagers, jump seat sans) ; Fret : 1 PSC au plus, toujours au
    jump seat ; ABE : aucun. Suivi en annonce plus : seulement ce qui est permis, et le résumé le dit.
- « 2 + » jamais modifié dans Suivi = 2 PSC (dit dans le résumé).
- Siège occupé ou réglé à la main : rien n'y est placé, signalé. Les PSC posés par l'import suivent Suivi au réimport, jusqu'à
  ce qu'un de ces sièges soit touché ici. « Réinitialiser Chargement » efface aussi ces repères.
- C174 : version changée après un import : les PSC se replacent tout seuls selon la règle de la nouvelle version, avec les
  valeurs du dernier import (hors ligne aussi) ; petit message si elle en prend moins que Suivi. Pas si le pilote a réglé un
  PSC de l'étape, ni après « Réinitialiser Chargement » (jusqu'au prochain import). Le reste du chargement : comme avant.
- PSC posés au jump seat ou au 1er rang : pas comptés comme passagers dans la comparaison de la ligne « Suivi ».
- Mêmes cases et mêmes masses qu'au doigt : aucun calcul ne change, l'impression non plus. Rien côté NAS.

## 27/12/2026 — version 1.42

- C175 : « Importer depuis Suivi » prend les carburants tels qu'affichés sur la fiche : Décollage = « fuelTOAffiche »,
  Étape = « etapeFuelAffiche » (kg ; rien d'affiché : rien d'importé). « fuelTO » seul ne sert plus.
- Fiche ancienne sans ces champs : lecture d'avant, et le résumé dit « Carburant non confirmé : ouvre la fiche dans Suivi puis
  réimporte ».
- Le reste de l'import ne change pas ; calcul et impression non plus.

## 27/12/2026 — version 1.43

- C176 : « Importer depuis Suivi » lit les nouveaux champs de la fiche (absents : rien n'en est déduit) :
  - avion : toujours en première ligne du résumé, en gras ; étape mise sur cet avion s'il n'a pas été choisi ici ;
  - configuration : étape mise dans cette version si elle n'a pas été choisie ici, si elle existe sur l'avion et si la cabine
    n'est pas déjà chargée (Pax ↔ Pax + Tank et Combi ↔ Combi + Tank : chargement repris) ; sinon le résumé le dit ; les PSC
    suivent la règle de la version (C174) ;
  - équipage : CDB/PIL de la FDM + PSC de la fiche ; nombre de trigrammes différent du nombre de PSC : signalé en ocre ;
  - refuelling : contrôle seul : étape sans refuelling dont le décollage dépasse de plus de 100 kg l'atterrissage de l'étape
    d'avant : signalé en ocre ; étape avec refuelling : petite mention.
- Avion et version choisis à la main : notés dans l'étape, l'import ne les change plus.
- Aucun calcul ne change, l'impression non plus. Rien côté NAS ni dans Fiche Suivi Vol.

## 27/12/2026 — version 1.44

- Correction : en se mettant à jour, l'appli effaçait tous les caches du site, y compris ceux des autres applis (qui ne
  s'ouvraient alors plus hors ligne). Elle n'efface plus que ses propres anciennes versions.
- Vérifié : aucun autre endroit ne vide les caches ou le stockage d'une autre appli.

## 27/12/2026 — version 1.45

- Mode intégré (C179) : l'appli peut s'afficher dans un panneau de Fiche Suivi Vol (`?integre=fiche`, dans une iframe).
  Barre réduite avec « < Fiche » ; les étapes arrivent par message (format version 1, js/integre.js), sans NAS ni mot de
  passe, avec les mêmes règles que « Importer depuis Suivi ». Résumé seulement s'il y a quelque chose à changer. La mission
  est sauvegardée avant de rendre la main. Jamais de rechargement tout seul dans ce mode.
- Messages acceptés seulement de la page qui contient l'iframe et de l'adresse du site.
- Deux fenêtres ouvertes à la fois : la liste des missions est relue avant d'être modifiée (une mission créée dans l'autre
  fenêtre n'est plus effacée).
- Téléphone (C177) : glisser le doigt change d'étape partout sur la page ; jamais si la page a défilé pendant le geste.
- Appli seule sur iPad et PC : aucun changement (photos identiques).

## 27/12/2026 — version 1.46

- Mode intégré seulement (C180) : « < Fiche » (à gauche) remplacé par « Fiche », entre la poubelle et ☰, aux couleurs du
  bouton « W&B » de la Fiche. Même effet : mission sauvegardée, puis retour. Appli seule : aucun changement.

## 27/12/2026 — version 1.47

- Feuille de centrage (C181) : « Partager / Imprimer » demande « Cette étape » ou « Toutes les étapes (N) » (un seul PDF,
  dans l'ordre de la mission). Une seule étape : aucune question. Les deux PDF sont préparés à l'ouverture de la feuille ;
  le bouton « Toutes les étapes » s'allume quand le sien est prêt (le partage iOS doit suivre le toucher).
- Si une étape n'a pas de calcul (version impossible sur son avion), pas de PDF complet : l'étape est nommée.
- Calcul et mise en page des pages : aucun changement.

## 27/12/2026 — enquête C182 (aucun changement de l'appli)

- Barre du haut parfois floue dans le panneau de la Fiche (iPad) : aucun voile, flou ni transparence du W&B n'y reste
  (tests/avec-fiche.test.cjs : vraie Fiche + vrai W&B, barre identique au pixel près après 11 manœuvres). Cause la plus
  probable : le flou qu'iPadOS 26 pose lui-même en haut des applis installées ; c'est la page principale (la Fiche) qui
  peut l'éviter. Pas reproductible hors d'un vrai iPad.
- « Modifications non sauvegardées reprises. » : l'appli a été rechargée avec du travail non sauvegardé ; rien n'est perdu.

## 28/12/2026 — version 1.48

- PDF exportés (C183) : « W&B » devant le nom, une étape ou toutes, appli seule ou dans la Fiche. Le reste du nom et les
  pages ne changent pas. Aucun PDF n'est envoyé à la synchro.
- Mode intégré : la Fiche est prévenue de l'étape ouverte : message « etape » (format 1) à chaque changement, et même
  champ « id » dans « fermer ». Étape sans fiche dans le dernier envoi de la Fiche : pas d'id. Une Fiche plus ancienne
  ignore ce message. Appli seule : aucun changement.

## 28/12/2026 — version 1.49

- « Importer depuis Suivi » retiré du menu ☰ (C183), appli seule et dans la Fiche ; la carte est resserrée. Le bouton est
  seulement masqué dans la page (« hidden ») : le code de l'import n'est ni supprimé ni modifié. Les étapes envoyées par
  la Fiche sont reprises comme avant.

## 28/12/2026 — version 1.50

- Mission supprimée puis recréée dans la Fiche (C184) : les fiches ont de nouveaux id. L'étape dont la fiche n'existe
  plus est recollée à la fiche libre de même date, mêmes terrains et même n° d'étape : chargement et valeurs tapées
  gardés, règles d'import habituelles, résumé avant. Plusieurs possibilités : rien n'est recollé, et le résumé le dit.
- Mission déjà doublée : le résumé propose de retirer l'étape du même vol où rien n'a été fait. Les deux remplies : gardées.
- Ouvert depuis la Fiche : une seule lecture du NAS (celle d'Importer, sans envoi ; 4 s au plus). Pas de mission ici : la
  version du NAS est reprise, puis recollée. Mission ici et version du NAS pas encore vue : « Récupérer celle du NAS » ou
  « Garder la mienne » (plus redemandé pour cette version). Sans mot de passe, trigramme ou réseau : on continue, une
  ligne le dit. Aucun changement côté NAS ni côté Fiche.

## 30/12/2026 — version 1.51

- Barre du haut parfois floue sur iPad, appli seule (C185) : bande fixe invisible de 12 points en haut de la page, de la
  couleur de la barre ; les touchers passent dessous. Page remise en haut après le clavier, une fenêtre, le menu ou la
  feuille (iPad ; pas sur téléphone, où la page défile). Absente dans la Fiche. À confirmer sur un vrai iPad.
- « Étape suivante » (C186) : un seul bouton, dans la fenêtre « Étape n/N » (à la place de « Nouvelle Étape »), bleu sur
  bleu pastel ; mêmes choix : copier, cabine vide, annuler.
- Nom Mission et N° FDM dans la barre (C187) : mêmes données et mêmes règles que le menu ☰. Dans la barre, une valeur sans
  « / » est refusée, case en rouge. Dans la Fiche : n° de FDM affiché, pas modifiable (barre et menu). Téléphone : sur la
  2e ligne de la barre.
- Après la saisie du n° de vol, le premier toucher sur « Étape n/N » n'est plus perdu.

## 30/12/2026 — version 1.52 : mise à jour des masses depuis le fichier du tableur (C190)

- Menu ☰, juste au-dessus de « Mot de passe » : partie déroulante « Mise à jour des masses » (fermée au départ ; une seule des
  deux ouverte à la fois) : trigramme, n° de rév. plus grand que la rév. installée, mot de passe de mise à jour (jamais gardé,
  effacé à la fermeture du menu et après chaque essai), « Choisir le fichier du tableur », « Revenir à la rév. précédente ».
- `js/lire-tableur.js` : lecture d'un .ods ou .xlsx dans l'appli, sans réseau ni bibliothèque. Toute la disposition est
  comparée (titres, formules, nombres écrits dans les feuilles : `js/reperes-tableur.js`, produit par
  `outils/generer-reperes.mjs`, et `js/modele-impression.js`) ; une seule différence, une valeur manquante ou impossible :
  fichier refusé en entier. Seules les cases que l'appli utilise sont gardées.
- `js/revision.js` : données actives. Les données intégrées (rév. 34) servent de secours ; une rév. reçue est contrôlée
  (empreinte SHA-256, valeurs plausibles), gardée sur l'appareil, puis prend leur place dans les mêmes cases. Moteur, feuille et
  impression inchangés. Bandeau, feuille, impression et noms des PDF : n° de la rév. active.
- `js/maj-masses.js` : tableau « ancien → nouveau » (seulement ce qui change) avant l'envoi ; installation ici seulement après
  l'accord du NAS. Toutes les applis, seules ou dans la Fiche, avec ou sans mot de passe d'équipe : une petite demande à
  l'ouverture puis toutes les 30 s au premier plan ; installation et message quand aucune saisie ni fenêtre n'est ouverte.
- Avec un NAS resté en version 2, ou sans réseau : comme avant, sans message.
- Une valeur écrite directement dans une feuille imprimée (bras de soute, « Max … kg ») n'est pas une donnée reprise : si elle
  change dans le tableur, le fichier est refusé et il faut une nouvelle version de l'appli.
- Essais : `tests/v152.test.cjs` (faux NAS version 3) ; les parties qui lisent un vrai fichier demandent les fichiers privés.

## 31/12/2026 — version 1.53 : mise à jour des masses coupée (C191)

- Partie « Mise à jour des masses » masquée dans le menu ☰, appli seule et dans la Fiche ; le menu reprend ses mesures de la
  1.51. Tout le code est gardé (lecture du fichier, envoi, retour, réception).
- Plus aucune demande de rév. au NAS. Seules les données intégrées (rév. 34) servent ; une autre rév. gardée sur un appareil
  est effacée à l'ouverture.
- Un seul réglage pour tout remettre : `MAJ_MASSES` dans `js/version.js`.
- `tests/v153.test.cjs` ; `tests/v152.test.cjs` continue de vérifier le code gardé, avec le réglage remis à true.

## 31/12/2026 — version 1.54 : carburant à remplir (C192), clé de partage (C194)

- Cases Carburant vides : elles clignotent comme pour une étape suivante, et s'arrêtent de la même façon, aussi à la création
  d'une mission, après « Effacer toutes les Étapes », « Supprimer cette Étape » si l'étape affichée est vide, et « Réinitialiser
  Chargement » si le carburant est vide. Une case remplie ne clignote jamais.
- Clé de partage (`cle()` dans `js/missions.js`) : le n° de FDM s'il est rempli, sinon le Nom Mission (règle de la 1.28). Avant,
  un nom tapé dans la case Nom Mission ne servait pas au partage. « Mission du 21/12 » (nom donné par l'appli) n'est pas une clé.
- Un nom tapé dans la case du menu « N° de FDM ou Nom Mission » devient le Nom Mission. Missions d'avant, partagées par nom :
  ce nom passe dans Nom Mission, même clé sur le NAS ; l'ancien nom affiché est gardé (`nomAvant`).
- Import par nom : le Nom Mission reste celui tapé. Deux missions d'un appareil sans n° de FDM n'ont jamais le même nom.
- Clé changée après un échange (FDM ajouté, nom changé) : question avant le prochain Exporter ; l'ancienne version reste sur
  le NAS. Format du NAS inchangé.
- `tests/v154.test.cjs`.
