// Mise en forme des saisies de la ligne vol, pendant la frappe.
// Chaque format garde seulement les caractères utiles (lettres ou chiffres), les regroupe et pose
// les séparateurs tout seuls. Après un effacement, aucun séparateur n'est ajouté en fin de texte :
// on revient donc avant le « - » ou le « / » normalement.

const lettres = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z]/g, '');
const chiffres = s => s.replace(/[^0-9]/g, '');

const FORMATS = {
  // 2 codes OACI : LFTH-LFKB
  trajet: { garder: lettres, max: 8, groupes: [4, 4], sep: '-' },
  // jj/mm/aa
  date: { garder: chiffres, max: 6, groupes: [2, 2, 2], sep: '/' },
  // 4 trigrammes au plus : AAA/BBB/CCC/DDD
  equipage: { garder: lettres, max: 12, groupes: [3, 3, 3, 3], sep: '/' },
  // n° de vol : chiffres seulement
  vol: { garder: chiffres, max: 3, groupes: [3], sep: '' },
  // n° de FDM (v1.8) : 023/2026
  fdm: { garder: chiffres, max: 7, groupes: [3, 4], sep: '/' },
  // trigramme (v1.8) : 3 lettres
  tri: { garder: lettres, max: 3, groupes: [3], sep: '' },
};

/**
 * N° de FDM complété à la fin de la saisie (v1.8) : « 23 » ou « 023 » → « 023/2026 » (année en cours),
 * « 0232026 » → « 023/2026 ». Année incomplète : année en cours. Rien tapé : ''.
 */
export function completerFdm(brut, annee = new Date().getFullYear()) {
  const c = chiffres(String(brut || ''));
  if (!c) return '';
  if (c.length === 7) return `${c.slice(0, 3)}/${c.slice(3)}`;
  return `${c.slice(0, 3).padStart(3, '0')}/${annee}`;
}

function grouper(utiles, f, efface) {
  let out = '', i = 0;
  for (const n of f.groupes) {
    if (i >= utiles.length) break;
    out += utiles.slice(i, i + n);
    i += n;
    // séparateur : entre deux groupes, ou en fin quand un groupe vient d'être complété en tapant
    if (f.sep && i < f.max && (i < utiles.length || (!efface && i === utiles.length))) out += f.sep;
  }
  return out;
}

/**
 * Met en forme une saisie. nom : trajet | date | equipage | vol. brut : texte tapé.
 * curseur : position du curseur dans brut. efface : vrai si la dernière frappe est un effacement.
 * Renvoie { texte, curseur }.
 */
export function formater(nom, brut, curseur = brut.length, efface = false) {
  const f = FORMATS[nom];
  const utiles = f.garder(brut).slice(0, f.max);
  const avant = Math.min(f.garder(brut.slice(0, curseur)).length, utiles.length);
  const texte = grouper(utiles, f, efface);
  // curseur : après le même nombre de caractères utiles (et après un séparateur qui suit, en frappe)
  let pos = 0, vus = 0;
  while (pos < texte.length && vus < avant) { if (texte[pos] !== f.sep) vus++; pos++; }
  if (!efface) while (pos < texte.length && texte[pos] === f.sep) pos++;
  return { texte, curseur: pos };
}

/** Longueur maximale affichée (séparateurs compris). */
export const longueurMax = nom => grouper('X'.repeat(FORMATS[nom].max), FORMATS[nom], true).length;
