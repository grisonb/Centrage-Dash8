// Reprise du chargement entre deux versions « sœurs » (v1.7) : Pax ↔ Pax + Tank, Combi ↔ Combi + Tank.
// Seul l'écran change : les cases reprises sont les mêmes cases du tableur, le calcul n'est pas touché.

import { migrer, convertir, adapter } from './sieges.js';

export const SOEURS = { 'Pax': 'Pax +Tank', 'Pax +Tank': 'Pax', 'Combi': 'Combi + Tank', 'Combi + Tank': 'Combi' };
export const sontSoeurs = (de, vers) => SOEURS[de] === vers;

/** Cases de chargement d'une version (dessin de l'écran) → libellé lisible. */
function casesChargement(d) {
  const m = new Map();
  // noms de l'écran : « JS » (v1.12) et « PSC Avt. / Arr. » (v1.10) ; l'impression garde les noms du tableur
  m.set(d.co.A, 'JS'); m.set(d.co.E, 'JS');
  for (const s of d.stewards) m.set(s.cle, s.pos === 'arr' ? 'PSC Arr.' : 'PSC Avt.');
  d.rangs.forEach((r, i) => { for (const k of [r.A, r.E, r.B]) m.set(k, `Rang ${r.nom ?? i + 1}`); });
  for (const s of d.soutes) m.set(s.cle, s.nom);
  for (const p of d.palettes) m.set(p.cle, `Palette ${p.n}`);
  if (d.retardant) m.set(d.retardant.cle, d.retardant.nom);
  return m;
}

/**
 * Reprend dans la version « vers » le chargement de la version « de » (état e modifié sur place).
 * defDe / defVers : descriptions des deux versions (DEF). Le contenu propre à « vers » (cases qui ne sont
 * pas des cases de chargement de « de ») est gardé. Renvoie la liste de ce qui n'a pas pu être repris.
 */
export function reprendreChargement(e, de, vers, defDe, defVers) {
  const src = e.charges[de] || {};
  const cDe = casesChargement(defDe), cVers = casesChargement(defVers);
  const dst = { ...(e.charges[vers] || {}) };
  const nonRepris = new Set();
  for (const k of cDe.keys()) {
    const v = Number(src[k]) || 0;
    if (cVers.has(k)) { if (v) dst[k] = src[k]; else delete dst[k]; } else if (v) nonRepris.add(cDe.get(k));
  }
  e.charges[vers] = dst;
  // détail des bagages et place de chaque siège : repris pour les rangs qui existent dans « vers »
  // (v1.15 : sièges remis sur le nombre de sièges du rang de « vers », cargo compris)
  migrer(e);
  const nSieges = new Map(defVers.rangs.map(r => [r.B, r.sieges]));
  for (const cle of ['bagages', 'sieges']) {
    const s = (e[cle] || {})[de] || {}, t = {};
    for (const [k, v] of Object.entries(s)) if (cVers.has(k)) t[k] = cle === 'sieges' && nSieges.has(k) ? adapter(JSON.parse(JSON.stringify(v)), nSieges.get(k)) : JSON.parse(JSON.stringify(v));
    (e[cle] ??= {})[vers] = t;
  }
  // max du jour : ceux tapés par le pilote (sinon les max structuraux de « vers »)
  const mj = (e.maxJour || {})[de];
  if (mj && Object.values(mj).some(x => x !== undefined && x !== null)) (e.maxJour ??= {})[vers] = { ...mj };
  else if (e.maxJour) delete e.maxJour[vers];
  return [...nonRepris];
}

/**
 * v1.14 (C73) : rôle de chaque case de chargement d'une version → case. Le rôle désigne la même chose dans toutes les
 * versions : « JS|A », « PSC Arr. », « Rang 5|A » (adultes) / « |E » (enfants) / « |B » (kg), soute (son id), palette.
 */
function roles(d) {
  const m = new Map();
  m.set('JS|A', d.co.A); m.set('JS|E', d.co.E);
  for (const s of d.stewards) m.set(s.pos === 'arr' ? 'PSC Arr.' : 'PSC Avt.', s.cle);
  d.rangs.forEach((r, i) => { const n = `Rang ${r.nom ?? i + 1}`; m.set(n + '|A', r.A); m.set(n + '|E', r.E); m.set(n + '|B', r.B); });
  for (const s of d.soutes) m.set('soute:' + s.id, s.cle);
  for (const p of d.palettes) m.set('Palette ' + p.n, p.cle);
  if (d.retardant) m.set('retardant', d.retardant.cle);
  return m;
}
/**
 * v1.14 (C73) : copie la CHARGE de l'étape « src » dans l'étape « dst » (modifiée sur place), dans la version de dst :
 * sièges (adultes, enfants, bagages par siège), rangs cargo, soutes / Galley / CPT / P, JS et PSC. La charge de dst est
 * REMPLACÉE ; carburant, max du jour, trajet, vol, date, avion et version de dst ne changent pas. defSrc / defDst :
 * descriptions des deux versions (DEF, avec le n° affiché de chaque rang dans « nom »). Une case est copiée dans la case
 * qui a le même rôle (même rang, même soute…) ; renvoie la liste de ce qui n'existe pas dans la version de dst.
 */
export function copierChargement(src, dst, defSrc, defDst) {
  const vs = src.version, vd = dst.version;
  const rS = roles(defSrc), rD = roles(defDst), noms = casesChargement(defSrc);
  const ch = (src.charges || {})[vs] || {}, t = { ...((dst.charges || {})[vd] || {}) };
  for (const k of rD.values()) delete t[k]; // ancienne charge de dst effacée
  const non = new Set(), vers = new Map(); // case de src → case de dst
  for (const [role, k] of rS) {
    const v = Number(ch[k]) || 0;
    if (rD.has(role)) vers.set(k, rD.get(role));
    if (!v) continue;
    if (rD.has(role)) t[rD.get(role)] = ch[k]; else non.add(noms.get(k));
  }
  (dst.charges ??= {})[vd] = t;
  // bagages par siège et place de chaque siège (rangés par la case des kg du rang). v1.15 : sièges lus dans le nouvel
  // ordre (C82), nombre de sièges cargo (C81) compris, remis sur le nombre de sièges du rang de dst
  migrer(dst);
  const nSieges = new Map(defDst.rangs.map(r => [r.B, r.sieges]));
  for (const cle of ['bagages', 'sieges']) {
    const sc = (cle === 'sieges' ? convertir(src) : (src[cle] || {}))[vs] || {}, r = {};
    for (const [k, v] of Object.entries(sc)) if (vers.has(k)) {
      const k2 = vers.get(k), c = JSON.parse(JSON.stringify(v));
      r[k2] = cle === 'sieges' && nSieges.has(k2) ? adapter(c, nSieges.get(k2)) : c;
    }
    (dst[cle] ??= {})[vd] = r;
  }
  return [...non];
}
