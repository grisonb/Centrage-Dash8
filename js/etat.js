// État d'un centrage (ce que le pilote saisit) et passage vers les cases du tableur.
import { VALEURS } from './donnees.js';
import { FEUILLE_VALEURS, valeur, versionDisponible, AVIONS } from './moteur.js';
import { FEUILLES } from './modele-impression.js';

// ------------------------------------------------------------ description des versions (écran)
const rangsPax = Array.from({ length: 16 }, (_, i) => ({ r: 82 + i, A: 'O' + (82 + i), E: 'P' + (82 + i), B: 'Q' + (82 + i), sieges: 4 }));
const PAX = {
  co: { A: 'P77', E: 'R77' },
  stewards: [{ cle: 'P78', nom: 'Steward av.', r: 78, pos: 'av' }, { cle: 'P79', nom: 'Steward arr.', r: 79, pos: 'arr' }],
  rangs: rangsPax, helice: 4,
  soutes: [
    { id: 'galley', cle: 'O99', r: 99, nomCase: 'C99', nom: 'CPT1/Galley' },
    { id: 'cpt2', cle: 'O100', r: 100, nom: 'CPT 2' },
    { id: 'pend', cle: 'O98', r: 98, nom: 'Penderie', base: 30 },
    { id: 'cpt3', cle: 'O101', r: 101, nom: 'CPT 3' },
    { id: 'cpt4', cle: 'O102', r: 102, nom: 'CPT 4', lest: true },
  ],
  palettes: [],
};
const coCombi = { A: 'P80', E: 'R80' };
export const DEF = {
  'Pax': PAX, 'Pax +Tank': PAX,
  'Fret': {
    co: coCombi, stewards: [{ cle: 'P81', nom: 'Steward av.', r: 81, pos: 'av' }], rangs: [],
    palettes: Array.from({ length: 14 }, (_, i) => ({ cle: 'S' + (84 + i), r: 84 + i, n: i + 1 })),
    soutes: [
      { id: 'pend', cle: 'P98', r: 98, nom: 'Penderie', base: 30 },
      { id: 'cpt3', cle: 'P99', r: 99, nom: 'CPT 3', sous: 'Ballmat' },
      { id: 'cpt4', cle: 'P100', r: 100, nom: 'CPT 4', sous: 'Comp 2', lest: true },
    ],
  },
  'Combi': null, 'Combi + Tank': null,
  'ECA': {
    co: coCombi, stewards: [{ cle: 'P81', nom: 'Steward av.', r: 81, pos: 'av' }],
    rangs: Array.from({ length: 4 }, (_, i) => ({ r: 84 + i, A: 'O' + (84 + i), E: 'P' + (84 + i), B: 'Q' + (84 + i), sieges: 4 })),
    palettes: Array.from({ length: 3 }, (_, i) => ({ cle: 'O' + (89 + i), r: 89 + i, n: i + 1 })),
    soutes: [
      { id: 'pend', cle: 'P92', r: 92, nom: 'Penderie', base: 30 },
      { id: 'cpt3', cle: 'P93', r: 93, nom: 'CPT 3', sous: 'Ballmat' },
      { id: 'cpt4', cle: 'P94', r: 94, nom: 'CPT 4', sous: 'Comp 2', lest: true },
    ],
  },
  'ABE': {
    co: coCombi, stewards: [{ cle: 'P81', nom: 'Siège PSC av.', r: 81, pos: 'av' }], rangs: [], palettes: [],
    retardant: { cle: 'S85', r: 85, nom: 'Soute à retardant ou eau' },
    soutes: [
      { id: 'pend', cle: 'P86', r: 86, nom: 'Penderie', base: 30 },
      { id: 'cpt3', cle: 'P87', r: 87, nom: 'CPT 3' },
      { id: 'cpt4', cle: 'P88', r: 88, nom: 'CPT 4', lest: true },
    ],
  },
};
DEF['Combi'] = DEF['Combi + Tank'] = {
  co: coCombi, stewards: [{ cle: 'P81', nom: 'Steward av.', r: 81, pos: 'av' }],
  rangs: [1, 2, 4, 4, 4, 4].map((s, i) => ({ r: 84 + i, A: 'O' + (84 + i), E: 'P' + (84 + i), B: 'Q' + (84 + i), sieges: s })),
  palettes: Array.from({ length: 9 }, (_, i) => ({ cle: 'O' + (91 + i), r: 91 + i, n: i + 1 })),
  soutes: [
    { id: 'pend', cle: 'P100', r: 100, nom: 'Penderie', base: 30 },
    { id: 'cpt1', cle: 'P101', r: 101, nomCase: 'C101', nom: 'CPT1' },
    { id: 'cpt2', cle: 'P102', r: 102, nomCase: 'C102', nom: 'CPT2' },
    { id: 'cpt3', cle: 'P103', r: 103, nom: 'CPT 3', sous: 'Ballmat' },
    { id: 'cpt4', cle: 'P104', r: 104, nom: 'CPT 4', sous: 'Comp 2', lest: true },
  ],
};

// ------------------------------------------------------------ outils
export const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export function aujourdhui() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${p(d.getFullYear() % 100)}`;
}
/** jj/mm/aa → n° de série du tableur (null si la date n'est pas valable). */
export function serieDate(txt) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec((txt || '').trim());
  if (!m) return null;
  const a = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const t = Date.UTC(a, Number(m[2]) - 1, Number(m[1]));
  const d = new Date(t);
  if (d.getUTCDate() !== Number(m[1])) return null;
  return Math.round((t - Date.UTC(1899, 11, 30)) / 86400000);
}
export const struct = (version, indicatif) => {
  const fv = FEUILLE_VALEURS[version];
  return { zfw: valeur(fv, 'K17', indicatif), tow: valeur(fv, 'Q17', indicatif), ldw: valeur(fv, 'E31', indicatif) };
};
export const immat = indicatif => valeur('Valeurs Pax', 'E3', indicatif);
export const mrMre = indicatif => valeur('Valeurs Pax', 'Q73', indicatif);
export { versionDisponible, AVIONS };

export function nouvelEtat(indicatif = 'MILAN 78') {
  return {
    id: nouvelId(), cree: Date.now(), modifie: Date.now(),
    version: 'Pax', indicatif, trajet: '', vol: '', date: aujourdhui(), equipage: '',
    carbu: { dl: null, etape: null },
    maxJour: {}, // par version : { zfw, tow, ldw } (vide = max structuraux de l'avion)
    charges: {}, // par version : cases du tableur → valeur
    cdm: Array.from({ length: 11 }, () => ({ dest: '', spec: '', cpt: '', masse: '' })),
    conditions: Array.from({ length: 7 }, () => ({ rang: '', restriction: '' })),
    si: Array(6).fill(''), notes: Array(6).fill(''), prepare: '', approuve: '',
    clignote: false,
  };
}

export const charges = (e, v = e.version) => (e.charges[v] ??= {});
export function maxJour(e, v = e.version) {
  const s = struct(v, e.indicatif), m = e.maxJour[v] || {};
  return { zfw: m.zfw ?? s.zfw, tow: m.tow ?? s.tow, ldw: m.ldw ?? s.ldw, struct: s };
}

const num = v => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? undefined : Number(v));

/** Cases du tableur pour le moteur de calcul. */
export function saisiesMoteur(e, v = e.version) {
  const m = maxJour(e, v);
  const s = { U4: e.indicatif, W8: m.zfw, AC8: m.tow, AI8: m.ldw };
  if (num(e.carbu.dl) !== undefined) s.H13 = num(e.carbu.dl);
  if (num(e.carbu.etape) !== undefined) s.AI9 = num(e.carbu.etape);
  e.cdm.forEach((l, i) => { if (num(l.masse) !== undefined) s['U' + (38 + i)] = num(l.masse); });
  for (const [k, val] of Object.entries(charges(e, v))) if (num(val)) s[k] = num(val);
  return s;
}

/** Toutes les cases saisies, pour l'impression (en-tête, CDM, SI, notes…). */
export function saisiesFeuille(e, v = e.version) {
  const s = saisiesMoteur(e, v);
  const equip = FEUILLES[v].cases.find(k => k.saisie && k.r === 3 && (k.a === 'AB4' || k.a === 'AC4'));
  const t = (a, val) => { if (val !== '' && val !== null && val !== undefined) s[a] = val; };
  t('B4', e.trajet); t('M4', e.vol);
  if (equip) t(equip.a, e.equipage);
  t('AH4', serieDate(e.date));
  e.cdm.forEach((l, i) => { const r = 38 + i; t('N' + r, l.dest); t('P' + r, l.spec); t('T' + r, l.cpt); });
  e.conditions.forEach((l, i) => { const r = 38 + i; t('X' + r, l.rang); t('Z' + r, l.restriction); });
  e.si.forEach((l, i) => t('Y' + (29 + i), l));
  ['D45', 'B46', 'B47', 'B48', 'B49', 'B50'].forEach((a, i) => t(a, e.notes[i]));
  t('AB47', e.prepare); t('AB49', e.approuve);
  return s;
}

/** « Étape suivante » : copie du centrage, carburants vidés (à ressaisir, ils clignotent). */
export function etapeSuivante(e) {
  const c = JSON.parse(JSON.stringify(e));
  c.id = nouvelId(); c.cree = c.modifie = Date.now();
  c.carbu = { dl: null, etape: null };
  c.clignote = true;
  return c;
}

export const valeursAvions = VALEURS;
