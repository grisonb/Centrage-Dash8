// Valeurs de toutes les cases d'une feuille de version, comme le tableur les afficherait :
// saisies du centrage, résultats du moteur, et petites formules des pages 2 à 4 (recopies, IF, MIN).
// Sert à l'impression et aux alertes « case rouge » (mises en forme conditionnelles du tableur).

import { valeur, FEUILLE_VALEURS } from './moteur.js';
import { FEUILLES } from './modele-impression.js';

export const ERREUR_VALEUR = { erreur: '#VALEUR!' };

// ------------------------------------------------------------ adresses
export function colIndex(l) {
  let n = 0;
  for (const ch of l) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}
export function colNom(i) {
  let s = '';
  i += 1;
  while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); }
  return s;
}
export function decoupe(adr) {
  const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(adr);
  return { c: colIndex(m[1]), r: Number(m[2]) - 1 };
}

// ------------------------------------------------------------ formules (sous-ensemble du tableur)
function jetons(f) {
  const t = [];
  let i = 0;
  while (i < f.length) {
    const ch = f[i];
    if (ch === ' ') { i++; continue; }
    if (ch === '[') {
      const j = f.indexOf(']', i);
      t.push({ ref: f.slice(i + 1, j) });
      i = j + 1;
    } else if (ch === '"') {
      let j = i + 1, s = '';
      while (j < f.length) {
        if (f[j] === '"' && f[j + 1] === '"') { s += '"'; j += 2; continue; }
        if (f[j] === '"') break;
        s += f[j++];
      }
      t.push({ chaine: s });
      i = j + 1;
    } else if (/[0-9.]/.test(ch)) {
      const m = /^[0-9]*\.?[0-9]+(E[+-]?[0-9]+)?/i.exec(f.slice(i));
      t.push({ nombre: Number(m[0]) });
      i += m[0].length;
    } else if (/[A-Za-z]/.test(ch)) {
      const m = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(f.slice(i));
      t.push({ nom: m[0].toUpperCase() });
      i += m[0].length;
    } else if (f.startsWith('<>', i) || f.startsWith('<=', i) || f.startsWith('>=', i)) {
      t.push({ op: f.slice(i, i + 2) }); i += 2;
    } else {
      t.push({ op: ch }); i++;
    }
  }
  return t;
}

const estVide = v => v === null || v === undefined || v === '';
function nombre(v) {
  if (v && v.erreur) return v;
  if (estVide(v)) return 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return ERREUR_VALEUR;
}
function compare(a, b) {
  // Ordre du tableur : vide = 0 ; nombres < textes ; textes sans casse.
  if (estVide(a)) a = typeof b === 'string' ? '' : 0;
  if (estVide(b)) b = typeof a === 'string' ? '' : 0;
  const ta = typeof a === 'string', tb = typeof b === 'string';
  if (ta !== tb) return ta ? 1 : -1;
  if (ta) { const x = a.toLowerCase(), y = b.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; }
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Évalue une formule « =… » du tableur. lire(feuille, adresse) donne la valeur d'une case. */
export function evaluer(formule, lire, feuilleCourante) {
  const t = jetons(formule.replace(/^=/, ''));
  let p = 0;
  const voir = () => t[p];
  const prendre = () => t[p++];
  const attendre = op => { const j = prendre(); if (!j || j.op !== op) throw new Error('formule : ' + formule); };

  function ref(texte) {
    // [.A1], [.$A$1], [$'Valeurs Pax'.E3], [$ABE.$S$93], [.A1:.B2]
    const m = /^(?:\$?'([^']+)'|\$?([^.']+))?\.(\$?[A-Z]+\$?\d+)(?::(?:\$?'[^']+'|\$?[^.']+)?\.(\$?[A-Z]+\$?\d+))?$/.exec(texte);
    if (!m) throw new Error('référence inconnue ' + texte);
    const feuille = m[1] || m[2] || feuilleCourante;
    const a1 = m[3].replace(/\$/g, '');
    if (!m[4]) return lire(feuille, a1);
    const a = decoupe(a1), b = decoupe(m[4].replace(/\$/g, ''));
    const plage = [];
    for (let r = a.r; r <= b.r; r++) for (let c = a.c; c <= b.c; c++) plage.push(lire(feuille, colNom(c) + (r + 1)));
    return { plage };
  }
  function primaire() {
    const j = prendre();
    if (!j) throw new Error('formule incomplète ' + formule);
    if (j.ref !== undefined) return ref(j.ref);
    if (j.nombre !== undefined) return j.nombre;
    if (j.chaine !== undefined) return j.chaine;
    if (j.op === '(') { const v = comparaison(); attendre(')'); return v; }
    if (j.op === '-') { const v = nombre(primaire()); return v.erreur ? v : -v; }
    if (j.op === '+') return primaire();
    if (j.nom) {
      if (j.nom === 'TRUE' || j.nom === 'VRAI') return true;
      if (j.nom === 'FALSE' || j.nom === 'FAUX') return false;
      attendre('(');
      const args = [];
      if (!(voir() && voir().op === ')')) {
        args.push(comparaison());
        while (voir() && voir().op === ';') { prendre(); args.push(comparaison()); }
      }
      attendre(')');
      return fonction(j.nom, args);
    }
    throw new Error('jeton inattendu dans ' + formule);
  }
  function puissance() { return primaire(); }
  function produit() {
    let v = puissance();
    while (voir() && (voir().op === '*' || voir().op === '/')) {
      const op = prendre().op; const b = nombre(puissance()); const a = nombre(v);
      if (a.erreur) v = a; else if (b.erreur) v = b;
      else if (op === '/' && b === 0) v = { erreur: '#DIV/0!' };
      else v = op === '*' ? a * b : a / b;
    }
    return v;
  }
  function addition() {
    let v = produit();
    while (voir() && (voir().op === '+' || voir().op === '-')) {
      const op = prendre().op; const b = nombre(produit()); const a = nombre(v);
      v = a.erreur ? a : b.erreur ? b : op === '+' ? a + b : a - b;
    }
    return v;
  }
  function concat() {
    let v = addition();
    while (voir() && voir().op === '&') { prendre(); const b = addition(); v = texteDe(v) + texteDe(b); }
    return v;
  }
  function comparaison() {
    let v = concat();
    while (voir() && ['=', '<>', '<', '>', '<=', '>='].includes(voir().op)) {
      const op = prendre().op; const b = concat();
      const c = compare(v, b);
      v = { '=': c === 0, '<>': c !== 0, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[op];
    }
    return v;
  }
  function fonction(nom, args) {
    if (nom === 'IF' || nom === 'SI') {
      const c = args[0];
      const vrai = typeof c === 'boolean' ? c : (typeof c === 'number' ? c !== 0 : !estVide(c));
      return vrai ? (args.length > 1 ? args[1] : true) : (args.length > 2 ? args[2] : false);
    }
    if (nom === 'MIN' || nom === 'MAX' || nom === 'SUM' || nom === 'SOMME') {
      const n = [];
      for (const a of args) {
        if (a && a.plage) { for (const x of a.plage) if (typeof x === 'number') n.push(x); }
        else { const x = nombre(a); if (x.erreur) return x; n.push(x); }
      }
      if (nom === 'MIN') return n.length ? Math.min(...n) : 0;
      if (nom === 'MAX') return n.length ? Math.max(...n) : 0;
      return n.reduce((s, x) => s + x, 0);
    }
    throw new Error('fonction non gérée ' + nom);
  }
  const v = comparaison();
  if (p !== t.length) throw new Error('formule mal lue ' + formule);
  return v && v.plage ? v.plage[0] : v;
}
const texteDe = v => (estVide(v) ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v));

// ------------------------------------------------------------ valeurs d'une feuille
const INDEX = new Map();
function indexFeuille(version) {
  if (!INDEX.has(version)) {
    const m = new Map();
    for (const k of FEUILLES[version].cases) m.set(k.a, k);
    INDEX.set(version, m);
  }
  return INDEX.get(version);
}

/**
 * Lecteur des cases de la feuille « version ».
 * saisies : cases tapées (adresse → valeur), calcul : résultat du moteur (c), indicatif : MILAN xx.
 */
export function lecteurFeuille(version, saisies, calcul, indicatif) {
  const idx = indexFeuille(version);
  const memo = new Map();
  const zfwCases = zfwAdresses(version);
  function lire(feuille, adr) {
    if (feuille !== version) {
      if (feuille.startsWith('Valeurs')) {
        if (calcul && zfwCases && feuille === FEUILLE_VALEURS[version]) {
          if (adr === zfwCases.masse) return calcul.zfw.masse;
          if (adr === zfwCases.mac) return calcul.zfw.mac;
        }
        return valeur(feuille, adr, indicatif);
      }
      throw new Error('feuille inconnue ' + feuille);
    }
    if (memo.has(adr)) return memo.get(adr);
    memo.set(adr, null); // garde contre les boucles
    let v = null;
    const k = idx.get(adr);
    if (saisies && adr in saisies && !estVide(saisies[adr])) v = saisies[adr];
    else if (k && k.saisie) v = k.fixe ?? null; // case de saisie laissée vide : rien à imprimer
    else if (calcul && adr in calcul && adr !== 'version') v = calcul[adr];
    else {
      if (k) {
        if (k.f) {
          try { v = evaluer(k.f, lire, version); } catch (e) { v = { erreur: 'Err' }; }
          if (estVide(v)) v = 0; // une formule qui renvoie une case vide affiche 0
        } else if (k.fixe) v = k.fixe;
        else if (k.nombre !== undefined) v = k.nombre;
        else if (k.texte) v = k.texte.map(p => p.map(x => x.t).join('')).join('\n');
      }
    }
    memo.set(adr, v);
    return v;
  }
  const f = adr => lire(version, adr);
  f.ref = (feuille, adr) => lire(feuille, adr);
  return f;
}

// Point sans carburant du graphique : cases de la feuille « Valeurs » (masse, % MAC) calculées par le moteur.
const ZFW = {
  'Pax': { masse: 'X23', mac: 'T25' }, 'Pax +Tank': { masse: 'X24', mac: 'T26' }, 'Fret': { masse: 'X24', mac: 'T26' },
  'Combi': { masse: 'AC52', mac: 'Y54' }, 'Combi + Tank': { masse: 'X66', mac: 'T68' }, 'ECA': { masse: 'X66', mac: 'T68' },
  'ABE': { masse: 'X24', mac: 'T26' },
};
export const zfwAdresses = version => ZFW[version];

// ------------------------------------------------------------ cases rouges (mises en forme conditionnelles)
/** Ensemble des adresses que le tableur colorerait (fond rose) pour ce centrage. */
export function casesRouges(version, lire) {
  const rouges = new Set();
  const vide = v => v === null || v === undefined || v === '';
  for (const regle of FEUILLES[version].mfc) {
    for (const [de, a] of regle.plages) {
      const d = decoupe(de), f = decoupe(a);
      for (let r = d.r; r <= f.r; r++) {
        for (let c = d.c; c <= f.c; c++) {
          const adr = colNom(c) + (r + 1);
          const v = lire(adr);
          if (vide(v) || (v && v.erreur)) continue;
          for (const cond of regle.conds) {
            const m = /^(>=|<=|<>|!=|>|<|=)(.*)$/.exec(cond.v);
            if (!m) continue;
            const b = decoupe(cond.base);
            const seuil = valeurSeuil(m[2], r - b.r, c - b.c, lire);
            const k = compare(v, seuil);
            const ok = { '>': k > 0, '<': k < 0, '>=': k >= 0, '<=': k <= 0, '=': k === 0, '<>': k !== 0, '!=': k !== 0 }[m[1]];
            if (ok) { rouges.add(adr); break; }
          }
        }
      }
    }
  }
  return rouges;
}
function valeurSeuil(txt, dr, dc, lire) {
  txt = txt.trim();
  if (/^".*"$/.test(txt)) return txt.slice(1, -1);
  if (/^-?[0-9.]+$/.test(txt)) return Number(txt);
  const m = /^\[\.(\$?)([A-Z]+)(\$?)(\d+)\]$/.exec(txt);
  if (m) {
    const c = colIndex(m[2]) + (m[1] ? 0 : dc);
    const r = Number(m[4]) - 1 + (m[3] ? 0 : dr);
    const v = lire(colNom(c) + (r + 1));
    return v === null || v === undefined || v === '' ? 0 : v;
  }
  return txt;
}
