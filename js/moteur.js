// Moteur de calcul du centrage — reprise exacte des formules du tableur « LFKB-LFOE rev 34 ».
// Une fonction par version. Chaque fonction reçoit les cases saisies (mêmes adresses que le tableur,
// ex. { U4: 'MILAN 78', O83: 4, H13: 4900 }) et renvoie toutes les cases calculées sous leur adresse
// du tableur (ex. c.H35 = masse sans carburant, c.AK45 = % MAC au décollage).
// Les cases des feuilles « Valeurs … » (point sans carburant du graphique) sont rendues sous « V.xxx ».
// Pleine précision : aucun arrondi ici (l'affichage arrondit comme le tableur).
// Toutes les formules sont reprises telles quelles du tableur, sans aucune correction.

import { VALEURS } from './donnees.js';

export const LBS = 2.204622;
export const VERSIONS = ['Pax', 'Pax +Tank', 'Fret', 'Combi', 'Combi + Tank', 'ECA', 'ABE'];
export const FEUILLE_VALEURS = {
  'Pax': 'Valeurs Pax', 'Pax +Tank': 'Valeurs Pax +Tank', 'Fret': 'Valeurs Fret', 'Combi': 'Valeurs Combi',
  'Combi + Tank': 'Valeurs Combi +Tank', 'ECA': 'Valeurs ECA', 'ABE': 'Valeurs ABE',
};
export const AVIONS = [73, 74, 75, 76, 77, 78, 79, 80].map(n => `MILAN ${n}`);

// Addition de gauche à droite, comme « a+b+c » dans le tableur.
const somme = (...t) => t.reduce((a, b) => a + b);
const mac = bras => ((bras - 374.116) / 94.512) * 100;

/** Valeur d'une case « Valeurs … » pour un indicatif (chaîne de recherche du tableur rejouée). */
export function valeur(feuille, adr, indicatif) {
  const t = VALEURS[feuille]?.[adr];
  if (!t) throw new Error(`Valeur inconnue ${feuille}!${adr}`);
  // Formule reprise telle quelle du tableur.
  return indicatif in t ? t[indicatif] : t['MILAN 80'];
}

/** La version existe-t-elle pour cet avion dans le tableur (masse à vide numérique) ? */
export function versionDisponible(version, indicatif) {
  const fv = FEUILLE_VALEURS[version];
  return typeof valeur(fv, 'Q3', indicatif) === 'number';
}

function lecteur(e) {
  return a => {
    const v = e[a];
    if (v === undefined || v === null || v === '') return 0;
    const n = Number(v);
    if (!Number.isFinite(n)) throw new Error(`Saisie non numérique ${a}`);
    return n;
  };
}

function erreurIndispo(version, u4) {
  const err = new Error(`Le tableur n'a pas de masse à vide pour ${u4} en version ${version}.`);
  err.indisponible = true;
  return err;
}

// Haut de la feuille de chargement, commun à toutes les versions.
function haut(c, g) {
  c.W8 = g('W8'); c.AC8 = g('AC8'); c.AI8 = g('AI8'); c.AI9 = g('AI9'); c.H13 = g('H13');
  c.W9 = c.H13;
  c.W11 = c.W8 + c.W9;
  c.AC11 = c.AC8;
  c.AI11 = c.AI8 + c.AI9;
}
function hautSuite(c) {
  c.H15 = c.H11 + c.H13;
  c.W13 = c.H15; c.AC13 = c.H15; c.AI13 = c.H15;
  c.W15 = c.W11 - c.W13;
  c.AC15 = c.AC11 - c.AC13;
  c.AI15 = c.AI11 - c.AI13;
  c.T29 = Math.min(c.W11, c.AC11, c.AI11) - c.H15;
}
function bas(c, g) {
  c.D36 = c.W8; c.H37 = c.H13; c.H39 = c.H35 + c.H37; c.D40 = c.AC8; c.H41 = c.AI9;
  c.H43 = c.H39 - c.H41; c.D44 = c.AI8;
  // Total des CDM (U38 à U48) : noté seulement, ne change pas le calcul (comme le tableur).
  c.U49 = somme(...[38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48].map(r => g('U' + r)));
}
// Ligne de masse : S (kg), X (lbs), AC (bras), AG (moment).
function ligne(c, r, masse, bras) {
  c['S' + r] = masse;
  c['X' + r] = c['S' + r] * LBS;
  c['AC' + r] = bras;
  c['AG' + r] = c['X' + r] * c['AC' + r];
}
const atterrissageCarbu = c => ((c.H13 - c.AI9) * LBS) * 405;

// ---------------------------------------------------------------- Pax et Pax +Tank
function paxCommun(version, e) {
  const g = lecteur(e);
  const u4 = e.U4;
  const fv = FEUILLE_VALEURS[version];
  const V = adr => valeur(fv, adr, u4);
  // Formule reprise telle quelle du tableur.
  const VP = adr => valeur('Valeurs Pax', adr, e.U4_PAX ?? u4);
  const c = { version, U4: u4 };
  c.Q4 = V('E3'); c.U5 = V('K3'); c.H6 = V('Q3'); c.Y7 = V('K17'); c.AE7 = V('Q17'); c.AK7 = V('E31');
  if (typeof c.H6 !== 'number') throw erreurIndispo(version, u4);
  c.H9 = V('E17');
  c.mrmre = version === 'Pax' ? V('Q73') : 'MRE';
  haut(c, g);
  // Équipage
  c.P76 = 2; ligne(c, 76, c.P76 * 90, -69);
  c.P77 = g('P77'); c.R77 = g('R77'); ligne(c, 77, (c.P77 * 85) + (c.R77 * 35), -36);
  c.P78 = g('P78'); ligne(c, 78, c.P78 * 85, 9);
  c.P79 = g('P79'); ligne(c, 79, c.P79 * 85, 690);
  c.H8 = c.S76 + c.S78 + c.S79;
  // Rangs 82 à 97
  const mr = c.mrmre === 'MR';
  const mre = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16, 17, 18, 19];
  for (let i = 0; i < 16; i++) {
    const r = 82 + i;
    c['O' + r] = g('O' + r); c['P' + r] = g('P' + r); c['Q' + r] = g('Q' + r);
    c['I' + r] = version === 'Pax' ? (mr ? i + 1 : mre[i]) : mre[i];
    const bras = r === 82 ? VP('K31') : c['AC' + (r - 1)] + 33;
    ligne(c, r, (c['O' + r] * 85) + (c['P' + r] * 35) + c['Q' + r], bras);
  }
  c.O98 = g('O98'); c.O99 = g('O99'); c.O100 = g('O100'); c.O101 = g('O101'); c.O102 = g('O102');
  ligne(c, 98, 30 + c.O98, -12);
  c.C99 = VP('Q31');
  ligne(c, 99, c.O99, VP('E73'));
  ligne(c, 100, c.O100, VP('K73'));
  ligne(c, 101, c.O101, 754.8);
  ligne(c, 102, c.O102 + c.H9, 807);
  c.L98 = 72; c.L101 = V('Q45'); c.L102 = V('E59'); c.L103 = V('K59');
  c.S103 = c.S101 + c.S102;
  ligne(c, 104, c.H13, 405);
  const R = (col, rs) => rs.map(r => c[col + r]);
  c.O105 = somme(c.P77, ...R('O', [82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97]));
  c.P105 = somme(c.R77, ...R('P', [82, 83, 84, 86, 85, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97]));
  c.Q105 = somme(...R('Q', [82, 83, 84, 86, 85, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97]));
  const lignes = [76, 77, 78, 79, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 104];
  c.S105 = somme(...R('S', lignes));
  c.X105 = c.S105 * LBS;
  c.AG105 = somme(...R('AG', lignes));
  c.AC105 = c.AG105 / c.X105;
  c.S106 = c.S105 - c.AI9;
  c.X106 = c.S106 * LBS;
  c.AG106 = somme(...R('AG', [76, 77, 78, 79, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 96, 95, 97, 98, 99, 100, 101, 102]), atterrissageCarbu(c));
  c.AC106 = c.AG106 / c.X106;
  c.S108 = c.H6; c.X108 = c.S108 * LBS; c.AC108 = VP('Q59'); c.AG108 = c.X108 * c.AC108;
  c.S109 = c.S105; c.X109 = c.X105; c.AC109 = c.AC105; c.AG109 = c.AG105;
  c.S110 = c.S108 + c.S109; c.X110 = c.X108 + c.X109; c.AG110 = c.AG108 + c.AG109; c.AC110 = c.AG110 / c.X110;
  c.S111 = c.S108 + c.S106; c.X111 = c.S111 * LBS; c.AG111 = c.AG108 + c.AG106; c.AC111 = c.AG111 / c.X111;
  c.AG113 = mac(c.AC110); c.AG116 = mac(c.AC111);
  c.AK45 = c.AG113; c.AK46 = c.AG116;
  // Feuille de chargement
  c.H11 = c.H6 + c.S76 + (c.S98 - c.O98) + (c.S102 - c.O102);
  hautSuite(c);
  c.C21 = c.O105; c.F21 = c.P105; c.N21 = c.S99; c.R21 = c.S100; c.V21 = c.S101; c.AA21 = c.S102; c.AF21 = c.S98; c.AJ21 = c.Q105;
  c.I21 = c.N21 + c.R21 + c.V21 + c.AA21 + c.AF21 + c.AJ21;
  for (const col of ['C', 'F', 'I', 'N', 'R', 'V', 'AA', 'AF', 'AJ']) c[col + 27] = c[col + 21];
  c.I29 = (c.C27 * 85) + (c.F27 * 35);
  c.I31 = c.I27 + c.I29; c.T31 = c.I31; c.H33 = c.H11; c.T33 = c.T29 - c.T31;
  c.H35 = c.H33 + c.S79 + c.S78 + c.I31 - (c.S98 - c.O98) - (c.S100 - c.O100) - (c.S102 - c.O102);
  bas(c, g);
  c.AC45 = c.C27 + c.F27;
  // Feuille « Valeurs » : point sans carburant du graphique
  const z = {};
  z.moment = c.AG105 - c.AG104; z.masse = c.S105 - c.S104; z.lbs = c.X105 - c.X104; z.bras1 = z.moment / z.lbs;
  z.momentT = c.AG108 + z.moment; z.masseT = c.S108 + z.masse; z.lbsT = c.X108 + z.lbs; z.bras = z.momentT / z.lbsT;
  z.mac = mac(z.bras);
  c.zfw = { masse: z.masseT, mac: z.mac, detail: z };
  return c;
}

export const calculPax = e => paxCommun('Pax', e);
export const calculPaxTank = e => paxCommun('Pax +Tank', e);

// ---------------------------------------------------------------- Fret
export function calculFret(e) {
  const g = lecteur(e);
  const u4 = e.U4;
  const V = adr => valeur('Valeurs Fret', adr, u4);
  const c = { version: 'Fret', U4: u4 };
  c.Q4 = V('E3'); c.U5 = V('K3'); c.H6 = V('Q3'); c.Y7 = V('K17'); c.AE7 = V('Q17'); c.AK7 = V('E31');
  if (typeof c.H6 !== 'number') throw erreurIndispo('Fret', u4);
  c.H9 = V('E17');
  haut(c, g);
  c.P79 = 2; ligne(c, 79, c.P79 * 90, -69);
  c.P80 = g('P80'); c.R80 = g('R80'); ligne(c, 80, (c.P80 * 85) + (c.R80 * 35), -36);
  c.P81 = g('P81'); ligne(c, 81, c.P81 * 85, 9);
  c.H8 = c.S79 + c.S81 + c.S80;
  for (let i = 0; i < 14; i++) {
    const r = 84 + i;
    let bras;
    if (r === 84) bras = V('K31');
    else if (r === 85) bras = 131.5;
    else if (r === 97) bras = 695.25;
    else bras = c['AC' + (r - 1)] + 47;
    ligne(c, r, g('S' + r), bras);
  }
  c.P98 = g('P98'); c.P99 = g('P99'); c.P100 = g('P100');
  ligne(c, 98, 30 + c.P98, -12);
  ligne(c, 99, c.P99, 754.8);
  ligne(c, 100, c.P100 + c.H9, 807);
  c.S101 = c.S99 + c.S100;
  ligne(c, 102, c.H13, 405);
  const R = (col, rs) => rs.map(r => c[col + r] ?? 0);
  const L = [79, 80, 81, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 102];
  c.S103 = somme(...R('S', L)); c.X103 = c.S103 * LBS; c.AG103 = somme(...R('AG', L)); c.AC103 = c.AG103 / c.X103;
  c.S104 = c.S103 - c.AI9; c.X104 = c.S104 * LBS;
  // AG73 à AG76, AG82, AG83 : cases vides du tableur (0)
  c.AG104 = somme(...R('AG', [73, 74, 75, 76, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 93, 92, 94, 95, 96, 97, 98, 99, 100]), atterrissageCarbu(c));
  c.AC104 = c.AG104 / c.X104;
  c.S106 = c.H6; c.X106 = c.S106 * LBS; c.AC106 = V('Q59'); c.AG106 = c.X106 * c.AC106;
  c.S107 = c.S103; c.X107 = c.X103; c.AC107 = c.AC103; c.AG107 = c.AG103;
  c.S108 = c.S106 + c.S107; c.X108 = c.X106 + c.X107; c.AG108 = c.AG106 + c.AG107; c.AC108 = c.AG108 / c.X108;
  c.S109 = c.S106 + c.S104; c.X109 = c.S109 * LBS; c.AG109 = c.AG106 + c.AG104; c.AC109 = c.AG109 / c.X109;
  c.AG111 = mac(c.AC108); c.AG114 = mac(c.AC109);
  c.AK45 = c.AG111; c.AK46 = c.AG114;
  c.H11 = c.H6 + c.S79 + (c.S98 - c.P98) + (c.S100 - c.P100);
  hautSuite(c);
  const cols = ['C', 'E', 'G', 'I', 'K', 'M', 'O', 'Q', 'S', 'U', 'W', 'Y', 'AA', 'AC'];
  cols.forEach((col, i) => { c[col + 21] = c['S' + (84 + i)]; });
  c.AE21 = c.S101; c.AG21 = c.S98;
  for (const col of [...cols, 'AE', 'AG']) c[col + 27] = c[col + 21];
  c.AI27 = somme(c.AE27, c.AC27, c.AA27, c.Y27, c.W27, c.U27, c.S27, c.Q27, c.O27, c.M27, c.K27, c.I27, c.G27, c.E27, c.C27, c.S98);
  c.H31 = c.AI27 - c.AG27 - c.AE27; c.T31 = c.H31; c.H33 = c.H11; c.T33 = c.T29 - c.T31;
  // Formule reprise telle quelle du tableur.
  c.H35 = c.H33 + c.S81 + c.S80 + c.H31 + (c.S98 - 30) + c.S99 + (c.S100 - 100);
  bas(c, g);
  c.AC45 = c.AI27 - (c.S98 - 0 /* formule reprise telle quelle du tableur */) - (c.S100 - 100);
  // Page 4 (plan cabine)
  c.O244 = c.S79 + c.S80 + c.S81; c.T244 = c.S101; c.O248 = c.S98 - 30;
  c.T248 = somme(c.T244, c.O248, ...R('S', [84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97]));
  const z = {};
  z.moment = c.AG103 - c.AG102; z.masse = c.S103 - c.S102; z.lbs = c.X103 - c.X102; z.bras1 = z.moment / z.lbs;
  z.momentT = c.AG106 + z.moment; z.masseT = c.S106 + z.masse; z.lbsT = c.X106 + z.lbs; z.bras = z.momentT / z.lbsT;
  z.mac = mac(z.bras);
  c.zfw = { masse: z.masseT, mac: z.mac, detail: z };
  return c;
}

// ---------------------------------------------------------------- Combi et Combi + Tank
function combiCommun(version, e) {
  const g = lecteur(e);
  const u4 = e.U4;
  const fv = FEUILLE_VALEURS[version];
  const V = adr => valeur(fv, adr, u4);
  const c = { version, U4: u4 };
  // Formule reprise telle quelle du tableur.
  c.Q4 = version === 'Combi' ? V('E3') : '';
  c.U5 = V('K3'); c.H6 = V('Q3'); c.Y7 = V('K17'); c.AE7 = V('Q17'); c.AK7 = V('E31');
  if (typeof c.H6 !== 'number') throw erreurIndispo(version, u4);
  c.H9 = V('E17');
  c.mrmre = V('Q73');
  c.C101 = version === 'Combi' ? 'CPT1' : V('Q31');
  c.C102 = version === 'Combi' ? 'CPT2' : V('V31');
  haut(c, g);
  c.P79 = 2; ligne(c, 79, c.P79 * 90, -69);
  c.P80 = g('P80'); c.R80 = g('R80'); ligne(c, 80, (c.P80 * 85) + (c.R80 * 35), -36);
  c.P81 = g('P81'); ligne(c, 81, c.P81 * 85, 9);
  c.H8 = c.S79 + c.S81 + c.S80;
  const mr = c.mrmre === 'MR';
  const num = mr ? [101, 102, 1, 2, 3, 4] : [1, 2, 3, 4, 5, 6];
  for (let i = 0; i < 6; i++) {
    const r = 84 + i;
    c['O' + r] = g('O' + r); c['P' + r] = g('P' + r); c['Q' + r] = g('Q' + r);
    c['I' + r] = num[i];
    ligne(c, r, (c['O' + r] * 85) + (c['P' + r] * 35) + c['Q' + r], r === 84 ? V('K31') : c['AC' + (r - 1)] + 33);
  }
  [319.5, 366.5, 413.5, 460.5, 507.5, 554.5, 601.5, 648.5, 695.5].forEach((bras, i) => {
    const r = 91 + i; c['O' + r] = g('O' + r); ligne(c, r, c['O' + r], bras);
  });
  for (const r of [100, 101, 102, 103, 104]) c['P' + r] = g('P' + r);
  ligne(c, 100, 30 + c.P100, -12);
  // Formule reprise telle quelle du tableur.
  ligne(c, 101, c.P101, 17.5);
  ligne(c, 102, c.P102, 52.5);
  ligne(c, 103, c.P103, 754.8);
  ligne(c, 104, c.P104 + c.H9, 807);
  ligne(c, 105, c.H13, 405);
  const R = (col, rs) => rs.map(r => c[col + r]);
  const L = [79, 80, 81, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105];
  c.S106 = somme(...R('S', L)); c.X106 = c.S106 * LBS; c.AG106 = somme(...R('AG', L)); c.AC106 = c.AG106 / c.X106;
  c.S107 = c.S106 - c.AI9; c.X107 = c.S107 * LBS;
  c.AG107 = somme(...R('AG', [79, 80, 81, 84, 85, 86, 87, 88, 89, 91, 92, 93, 95, 94, 96, 97, 98, 99, 100, 101, 102, 103, 104]), atterrissageCarbu(c));
  c.AC107 = c.AG107 / c.X107;
  c.S109 = c.H6; c.X109 = c.S109 * LBS; c.AC109 = V('Q59'); c.AG109 = c.X109 * c.AC109;
  c.S110 = c.S106; c.X110 = c.X106; c.AC110 = c.AC106; c.AG110 = c.AG106;
  c.S111 = c.S109 + c.S110; c.X111 = c.X109 + c.X110; c.AG111 = c.AG109 + c.AG110; c.AC111 = c.AG111 / c.X111;
  c.S112 = c.S109 + c.S107; c.X112 = c.S112 * LBS; c.AG112 = c.AG109 + c.AG107; c.AC112 = c.AG112 / c.X112;
  c.AG114 = mac(c.AC111); c.AG117 = mac(c.AC112);
  c.AK45 = c.AG114; c.AK46 = c.AG117;
  c.H11 = c.H6 + c.S79 + c.H9 + (c.S100 - c.P100);
  hautSuite(c);
  c.B21 = (somme(...R('O', [84, 85, 86, 87, 88, 89]))) * 85 + (somme(...R('Q', [84, 85, 86, 87, 88, 89])));
  c.D21 = (somme(...R('P', [84, 85, 86, 87, 88, 89]))) * 35;
  c.G21 = c.S101; c.I21 = c.S102;
  ['K', 'M', 'O', 'Q', 'S', 'U', 'W', 'Y', 'AA'].forEach((col, i) => { c[col + 21] = c['S' + (91 + i)]; });
  c.AC21 = c.S103; c.AE21 = c.S104; c.AG21 = c.S100;
  c.H26 = c.B21 + c.D21;
  c.T26 = somme(c.G21, c.I21, c.K21, c.M21, c.O21, c.Q21, c.S21, c.U21, c.W21, c.Y21, c.AA21, c.AC21, c.AE21, c.S100);
  c.H29 = c.H26; c.H31 = c.T26; c.T31 = c.H31; c.H33 = c.H11; c.T33 = c.T29 - c.T31;
  c.H35 = c.H33 + c.H31 + c.H29 + c.S81 + c.S80 - (c.S100 - c.P100) - (c.S101 - c.P101) - c.H9;
  bas(c, g);
  c.AC45 = c.H29 + c.H31;
  const z = {};
  z.moment = c.AG106 - c.AG105; z.masse = c.S106 - c.S105; z.lbs = c.X106 - c.X105; z.bras1 = z.moment / z.lbs;
  z.momentT = c.AG109 + z.moment; z.masseT = c.S109 + z.masse; z.lbsT = c.X109 + z.lbs; z.bras = z.momentT / z.lbsT;
  z.mac = mac(z.bras);
  c.zfw = { masse: z.masseT, mac: z.mac, detail: z };
  return c;
}
export const calculCombi = e => combiCommun('Combi', e);
export const calculCombiTank = e => combiCommun('Combi + Tank', e);

// ---------------------------------------------------------------- ECA
export function calculECA(e) {
  const g = lecteur(e);
  const u4 = e.U4;
  const V = adr => valeur('Valeurs ECA', adr, u4);
  const c = { version: 'ECA', U4: u4 };
  c.Q4 = V('E3'); c.U5 = V('K3'); c.H6 = V('Q3'); c.Y7 = V('K17'); c.AE7 = V('Q17'); c.AK7 = V('E31');
  if (typeof c.H6 !== 'number') throw erreurIndispo('ECA', u4);
  c.H9 = V('E17');
  c.mrmre = V('Q73');
  haut(c, g);
  c.P79 = 2; ligne(c, 79, c.P79 * 90, -69);
  c.P80 = g('P80'); c.R80 = g('R80'); ligne(c, 80, (c.P80 * 85) + (c.R80 * 35), -36);
  c.P81 = g('P81'); ligne(c, 81, c.P81 * 85, 9);
  c.H8 = c.S79 + c.S81 + c.S80;
  const num = c.mrmre === 'MR' ? [101, 102, 1, 2] : [1, 2, 3, 4];
  for (let i = 0; i < 4; i++) {
    const r = 84 + i;
    c['O' + r] = g('O' + r); c['P' + r] = g('P' + r); c['Q' + r] = g('Q' + r);
    c['I' + r] = num[i];
    ligne(c, r, (c['O' + r] * 85) + (c['P' + r] * 35) + c['Q' + r], r === 84 ? V('K31') : c['AC' + (r - 1)] + 33);
  }
  [601.5, 648.5, 695.5].forEach((bras, i) => { const r = 89 + i; c['O' + r] = g('O' + r); ligne(c, r, c['O' + r], bras); });
  for (const r of [92, 93, 94]) c['P' + r] = g('P' + r);
  ligne(c, 92, 30 + c.P92, -12);
  ligne(c, 93, c.P93, 754.8);
  ligne(c, 94, c.P94 + c.H9, 807);
  ligne(c, 95, c.H13, 405);
  const R = (col, rs) => rs.map(r => c[col + r]);
  const L = [79, 80, 81, 84, 85, 86, 87, 89, 90, 91, 92, 93, 94, 95];
  c.S96 = somme(...R('S', L)); c.X96 = c.S96 * LBS; c.AG96 = somme(...R('AG', L)); c.AC96 = c.AG96 / c.X96;
  c.S97 = c.S96 - c.AI9; c.X97 = c.S97 * LBS;
  c.AG97 = somme(...R('AG', [79, 80, 81, 84, 85, 86, 87, 89, 90, 91, 92, 93, 94]), atterrissageCarbu(c));
  c.AC97 = c.AG97 / c.X97;
  c.S99 = c.H6; c.X99 = c.S99 * LBS; c.AC99 = V('Q59'); c.AG99 = c.X99 * c.AC99;
  c.S100 = c.S96; c.X100 = c.X96; c.AC100 = c.AC96; c.AG100 = c.AG96;
  c.S101 = c.S99 + c.S100; c.X101 = c.X99 + c.X100; c.AG101 = c.AG99 + c.AG100; c.AC101 = c.AG101 / c.X101;
  c.S102 = c.S99 + c.S97; c.X102 = c.S102 * LBS; c.AG102 = c.AG99 + c.AG97; c.AC102 = c.AG102 / c.X102;
  c.AG104 = mac(c.AC101); c.AG107 = mac(c.AC102);
  c.AK45 = c.AG104; c.AK46 = c.AG107;
  c.H11 = c.H6 + c.S79 + c.H9 + (c.S92 - c.P92);
  hautSuite(c);
  c.B21 = (somme(...R('O', [84, 85, 86, 87]))) * 85 + (somme(...R('Q', [84, 85, 86, 87])));
  c.D21 = (somme(...R('P', [84, 85, 86, 87]))) * 35;
  c.K21 = c.S89; c.M21 = c.S90; c.O21 = c.S91; c.AC21 = c.S93; c.AE21 = c.S94; c.AG21 = c.S92;
  c.H26 = c.B21 + c.D21;
  // G21, I21, Q21 à AA21 : cases vides du tableur (0)
  c.T26 = somme(0, 0, c.K21, c.M21, c.O21, 0, 0, 0, 0, 0, 0, c.AC21, c.AE21, c.S92);
  c.H29 = c.H26; c.H31 = c.T26; c.T31 = c.H31; c.H33 = c.H11; c.T33 = c.T29 - c.T31;
  c.H35 = c.H33 + c.H31 + c.H29 + c.S81 + c.S80 - (c.S92 - c.P92) - c.H9;
  bas(c, g);
  c.AC45 = c.H29 + c.H31;
  const z = {};
  z.moment = c.AG96 - c.AG95; z.masse = c.S96 - c.S95; z.lbs = c.X96 - c.X95; z.bras1 = z.moment / z.lbs;
  z.momentT = c.AG99 + z.moment; z.masseT = c.S99 + z.masse; z.lbsT = c.X99 + z.lbs; z.bras = z.momentT / z.lbsT;
  z.mac = mac(z.bras);
  c.zfw = { masse: z.masseT, mac: z.mac, detail: z };
  return c;
}

// ---------------------------------------------------------------- ABE
export function calculABE(e) {
  const g = lecteur(e);
  const u4 = e.U4;
  const V = adr => valeur('Valeurs ABE', adr, u4);
  const c = { version: 'ABE', U4: u4 };
  c.Q4 = V('E3'); c.U5 = V('K3'); c.H6 = V('Q3'); c.Y7 = V('K17'); c.AE7 = V('Q17'); c.AK7 = V('E31');
  if (typeof c.H6 !== 'number') throw erreurIndispo('ABE', u4);
  c.H9 = V('E17');
  haut(c, g);
  c.P79 = 2; ligne(c, 79, c.P79 * 90, -69);
  c.P80 = g('P80'); c.R80 = g('R80'); ligne(c, 80, (c.P80 * 85) + (c.R80 * 35), -36);
  c.P81 = g('P81'); ligne(c, 81, c.P81 * 85, 9);
  c.H8 = c.S79;
  ligne(c, 85, g('S85'), V('E73'));
  c.P86 = g('P86'); c.P87 = g('P87'); c.P88 = g('P88');
  ligne(c, 86, 30 + c.P86, -12);
  c.L87 = 1179; // libellé repris tel quel du tableur
  ligne(c, 87, c.P87, 754.8);
  ligne(c, 88, c.P88 + c.H9, 807);
  ligne(c, 89, c.H13, 405);
  c.S90 = somme(c.S79, c.S80, c.S81, c.S85, c.S86, c.S87, c.S88, c.S89);
  c.X90 = c.S90 * LBS;
  // Décollage : formule reprise telle quelle du tableur.
  c.AG90 = somme(c.AG79, c.AG80, c.AG85, c.AG86, c.AG88, c.AG89);
  c.AC90 = c.AG90 / c.X90;
  c.S91 = c.S90 - c.AI9; c.X91 = c.S91 * LBS;
  // Atterrissage : formule reprise telle quelle du tableur.
  c.AG91 = somme(c.AG79, c.AG80, c.AG85, c.AG86, c.AG87, c.AG88, atterrissageCarbu(c));
  c.AC91 = c.AG91 / c.X91;
  c.S93 = c.H6; c.X93 = c.S93 * LBS; c.AC93 = V('Q59'); c.AG93 = c.X93 * c.AC93;
  c.S94 = c.S90; c.X94 = c.X90; c.AC94 = c.AC90; c.AG94 = c.AG90;
  c.S95 = c.S93 + c.S94; c.X95 = c.X93 + c.X94; c.AG95 = c.AG93 + c.AG94; c.AC95 = c.AG95 / c.X95;
  c.S96 = c.S93 + c.S91; c.X96 = c.S96 * LBS; c.AG96 = c.AG93 + c.AG91; c.AC96 = c.AG96 / c.X96;
  c.AG98 = mac(c.AC95); c.AG101 = mac(c.AC96);
  c.AK45 = c.AG98; c.AK46 = c.AG101;
  c.H11 = c.H6 + c.H8 + c.H9 + 30;
  hautSuite(c);
  c.D21 = c.S85; c.J21 = c.S80 + c.S81; c.P21 = c.S87; c.S21 = c.S88; c.V21 = c.S86;
  c.T26 = somme(c.D21, c.J21, c.P21, c.S21, c.V21);
  c.H29 = 0; // formule reprise telle quelle du tableur
  c.H31 = c.T26 - c.H9 - 30; c.T31 = c.H31; c.H33 = c.H11; c.T33 = c.T29 - c.T31;
  // Masse sans carburant : formule reprise telle quelle du tableur.
  c.H35 = c.H33 + c.S80 + c.S81 + c.S85 + c.P86 + c.P88;
  bas(c, g);
  c.AC45 = c.H29 + c.H31;
  // Page 4 : total fret (formule reprise telle quelle du tableur)
  c.Q193 = c.S85; c.J223 = c.S79 + c.S80; c.O226 = c.S87; c.J227 = c.S86; c.O228 = c.S88;
  c.T230 = c.Q193 + (c.O228 - 150) + (c.J227 - 30);
  const z = {};
  z.moment = c.AG90 - c.AG89; z.masse = c.S90 - c.S89; z.lbs = c.X90 - c.X89; z.bras1 = z.moment / z.lbs;
  z.momentT = c.AG93 + z.moment; z.masseT = c.S93 + z.masse; z.lbsT = c.X93 + z.lbs; z.bras = z.momentT / z.lbsT;
  z.mac = mac(z.bras);
  c.zfw = { masse: z.masseT, mac: z.mac, detail: z };
  return c;
}

export const CALCULS = {
  'Pax': calculPax, 'Pax +Tank': calculPaxTank, 'Fret': calculFret, 'Combi': calculCombi,
  'Combi + Tank': calculCombiTank, 'ECA': calculECA, 'ABE': calculABE,
};

/** Calcule une version. Renvoie { ok, c } ou { ok:false, message }. */
export function calculer(version, saisies) {
  try {
    return { ok: true, c: CALCULS[version](saisies) };
  } catch (err) {
    return { ok: false, indisponible: !!err.indisponible, message: err.message };
  }
}
