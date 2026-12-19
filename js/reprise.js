// Reprise du chargement entre deux versions « sœurs » (v1.7) : Pax ↔ Pax + Tank, Combi ↔ Combi + Tank.
// Seul l'écran change : les cases reprises sont les mêmes cases du tableur, le calcul n'est pas touché.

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
  for (const cle of ['bagages', 'sieges']) {
    const s = (e[cle] || {})[de] || {}, t = {};
    for (const [k, v] of Object.entries(s)) if (cVers.has(k)) t[k] = JSON.parse(JSON.stringify(v));
    (e[cle] ??= {})[vers] = t;
  }
  // max du jour : ceux tapés par le pilote (sinon les max structuraux de « vers »)
  const mj = (e.maxJour || {})[de];
  if (mj && Object.values(mj).some(x => x !== undefined && x !== null)) (e.maxJour ??= {})[vers] = { ...mj };
  else if (e.maxJour) delete e.maxJour[vers];
  return [...nonRepris];
}
