// v1.15 (C81, C82) : place des sièges d'un rang, quand l'APPLI place elle-même des personnes ou du cargo (fenêtre du
// rang, « Reproduire aux rangs », copie du chargement). Ne sert qu'au dessin : le calcul reste par rang (adultes, enfants,
// kg), comme le tableur.
// - Ordre de remplissage d'un rang de 4 (sièges 0 à 3 de haut en bas sur le dessin : hublot haut, couloir haut, couloir
//   bas, hublot bas) : 1 = hublot côté haut ; 2 = les deux hublots ; 3 = les deux hublots + couloir côté haut ; 4 = plein.
//   Rang de 2 (côté bas : couloir, hublot) : hublot puis couloir. Rang de 1 : le siège.
// - Adultes d'abord, puis enfants, puis bagages posés sur un siège, dans cet ordre ; cargo (C81) : 'C' sur N sièges.
// - Les sièges choisis un par un au doigt ne bougent pas (ils sont gardés tels quels dans « sieges »).
// - Étapes d'avant la 1.15 (sans « ordreSieges ») : un rang placé par l'appli l'était dans l'ordre des sièges (0, 1, 2…) ;
//   il est redessiné dans le nouvel ordre (même contenu, le calcul ne change pas). La conversion est écrite (« migrer »)
//   à la première modification de l'étape ; avant, elle est faite seulement pour l'affichage (« convertir »).
export const ORDRE_SIEGES = 2;
export const ordreRemplissage = n => (n === 4 ? [0, 3, 1, 2] : n === 2 ? [1, 0] : Array.from({ length: n }, (_, j) => j));
// v1.16 (C92) : CARGO, rang de 4 : 1 = hublot côté haut ; 2 = hublot + couloir côté haut (côte à côte) ; 3 = ces deux
// + hublot côté bas ; 4 = plein. Les passagers gardent l'ordre ci-dessus (2 personnes = les deux hublots).
export const ordreCargo = n => (n === 4 ? [0, 1, 3, 2] : ordreRemplissage(n));
/** Sièges d'un rang cargo : k sièges 'C' dans l'ordre du cargo. Toujours recalculé : le cargo n'est jamais placé au doigt. */
export function placerCargo(n, k) {
  const arr = Array(n).fill(''), o = ordreCargo(n);
  for (let i = 0; i < Math.min(k, n); i++) arr[o[i]] = 'C';
  return arr;
}
/** Tableau des n sièges, la liste placée dans l'ordre de remplissage ('' = vide). */
export function placer(n, liste) {
  const arr = Array(n).fill(''), o = ordreRemplissage(n);
  liste.slice(0, n).forEach((x, k) => { arr[o[k]] = x; });
  return arr;
}
const plein = x => x !== '' && x !== null && x !== undefined;
/** Rang placé par l'appli avant la 1.15 : occupants à la suite (adultes, enfants, bagages), sièges vides après. */
function ancienPlacement(t) {
  if (!Array.isArray(t)) return false;
  const k = t.findIndex(x => !plein(x));
  const occ = k < 0 ? t : t.slice(0, k);
  if (occ.length < 2 || t.slice(occ.length).some(plein)) return false;
  const rang = x => (x === 'A' ? 0 : x === 'E' ? 1 : 2);
  return occ.every((x, i) => i === 0 || rang(x) >= rang(occ[i - 1]));
}
/** Sièges d'une étape lus dans le nouvel ordre (copie ; l'étape n'est pas modifiée). */
export function convertir(e) {
  const s = (e && e.sieges) || {};
  if (e && e.ordreSieges >= ORDRE_SIEGES) return s;
  const r = {};
  for (const [v, rangs] of Object.entries(s)) {
    r[v] = {};
    for (const [k, t] of Object.entries(rangs || {})) r[v][k] = ancienPlacement(t) ? placer(t.length, t.filter(plein)) : t;
  }
  return r;
}
/** Écrit la conversion dans l'étape (avant de la modifier en 1.15). */
export function migrer(e) {
  if (!e || e.ordreSieges >= ORDRE_SIEGES) return e;
  if (e.sieges) e.sieges = convertir(e);
  e.ordreSieges = ORDRE_SIEGES;
  return e;
}
/** Sièges d'un rang remis sur n sièges (autre version : rang de 2 au lieu de 4…) en gardant leur contenu. */
export function adapter(t, n) {
  if (!Array.isArray(t) || t.length === n) return t;
  const occ = t.filter(plein);
  if (occ.length && occ.every(x => x === 'C')) return placerCargo(n, occ.length); // v1.16 : cargo dans son ordre
  return placer(n, occ);
}
