// v1.41 (C173) : « Importer depuis Suivi » : PSC placés selon la version et les passagers annoncés par Suivi.
// - Écran seulement : les PSC occupent des sièges qui existent déjà (mêmes cases, mêmes masses) ; le calcul ne change pas.
// - Places : js (jump seat), av / arr (sièges steward), r1h / r1b (1er rang, sièges côté allée, haut / bas du dessin).
// - e.psc[version] = { import: places posées par l'import, main: places réglées à la main, fige: vrai dès que le pilote a
//   touché une place posée par l'import (l'import ne change alors plus aucun PSC de cette étape dans cette version),
//   pilote: vrai dès qu'il a réglé un PSC (place posée par l'import, siège steward ou place prévue pour un PSC à ce
//   moment-là ; un passager mis au jump seat ou au 1er rang n'en est pas un) : plus de replacement automatique (C174) }.
const PAX = ['Pax', 'Pax +Tank'];
/** Nombre de PSC que prend chaque version. */
export const pscMax = v => (PAX.includes(v) ? 2 : v === 'ABE' ? 0 : 1);
/** Places à contrôler dans une version. */
export const placesDe = v => (PAX.includes(v) ? ['js', 'av', 'arr', 'r1h', 'r1b'] : ['js', 'av']);
/** Places voulues : n PSC annoncés, pax passagers. */
export function placesVoulues(v, n, pax) {
  const k = Math.min(n, pscMax(v));
  if (!k) return [];
  if (v === 'Fret') return ['js'];
  if (pax > 0) return k === 2 ? ['av', 'arr'] : ['av'];
  return k === 2 ? ['r1h', 'r1b'] : ['js'];
}
const NOM = { js: 'jump seat', av: 'siège steward avant', arr: 'siège steward arrière', r1h: '1er rang côté allée (haut)', r1b: '1er rang côté allée (bas)' };
export function nomPlaces(l) {
  const a = x => l.includes(x), t = [];
  if (a('js')) t.push(NOM.js);
  if (a('av') && a('arr')) t.push('sièges steward avant et arrière'); else for (const x of ['av', 'arr']) if (a(x)) t.push(NOM[x]);
  if (a('r1h') && a('r1b')) t.push('1er rang, de chaque côté de l\'allée'); else for (const x of ['r1h', 'r1b']) if (a(x)) t.push(NOM[x]);
  return t.join(' et ');
}
const memo = (e, v = e.version) => { const m = (e.psc || {})[v] || {}; return { import: m.import || [], main: m.main || [], fige: !!m.fige, ...(m.pilote ? { pilote: true } : {}) }; };

/**
 * Ce que l'import ferait des PSC de l'étape e (rien n'est modifié). psc = { n, base (« 2 + » jamais modifié dans Suivi), pax } ;
 * etat(place) : '' si libre, sinon l'occupant. Renvoie { poser, retirer, texte ('' : rien à dire), notes }.
 */
export function preparerPsc(e, psc, etat) {
  const v = e.version, m = memo(e), voulu = placesVoulues(v, psc.n, psc.pax), notes = [], max = pscMax(v);
  const nom = `${psc.n} PSC${psc.base ? ' (« 2 + » de base dans Suivi)' : ''}`;
  if (psc.n > max) notes.push(`Suivi : ${nom}, cette version n'en prend ${max ? 'qu\'un' : 'aucun'}`);
  if (m.fige) return { poser: [], retirer: [], texte: nom, notes: [...notes, 'PSC réglés à la main ici : laissés tels quels'] };
  const miens = m.import.filter(x => etat(x)), retirer = miens.filter(x => !voulu.includes(x));
  let poser = [];
  // siège steward occupé à la main, ailleurs que prévu : ce PSC est déjà à bord, il n'est pas compté deux fois
  const deja = placesDe(v).filter(x => (x === 'av' || x === 'arr') && etat(x) && !miens.includes(x) && !voulu.includes(x));
  if (voulu.length && deja.length) notes.push(`${nomPlaces(deja)} déjà occupé${deja.length > 1 ? 's' : ''} : aucun autre PSC placé`);
  else for (const x of voulu) {
    if (miens.includes(x)) continue;
    if (etat(x)) notes.push(`${NOM[x]} déjà occupé : rien n'y est placé`);
    else if (m.main.includes(x)) notes.push(`${NOM[x]} réglé à la main : rien n'y est placé`);
    else poser.push(x);
  }
  const t = [];
  if (poser.length) t.push(`${psc.n > max ? `${voulu.length} PSC` : nom} → ${nomPlaces(voulu.filter(x => poser.includes(x) || miens.includes(x)))}`);
  else if (voulu.length && voulu.every(x => miens.includes(x))) t.push(`${voulu.length} PSC déjà en place : ${nomPlaces(voulu)}`);
  else if (voulu.length) t.push(nom);
  if (retirer.length) t.push(`${psc.n ? '' : '0 PSC dans Suivi, '}libéré : ${nomPlaces(retirer)}`);
  return { poser, retirer, texte: t.join(' · '), notes, pilote: voulu.some(x => m.main.includes(x)) };
}
/** Note ce que l'import vient de faire. */
export function noterImport(e, plan, etat) {
  if (!plan.poser.length && !plan.retirer.length && !plan.pilote) return;
  const m = memo(e);
  if (plan.pilote) m.pilote = true;
  (e.psc ??= {})[e.version] = { ...m, import: [...m.import.filter(x => etat(x) && !plan.retirer.includes(x)), ...plan.poser] };
}
/** Places changées par le pilote (avant / apres : photos des places) : elles sont à lui. */
export function noterMain(e, avant, apres) {
  const ch = Object.keys(avant).filter(x => avant[x] !== apres[x]);
  if (!ch.length) return;
  const m = memo(e), p = e.suivi && e.suivi.psc, siens = [...m.import, 'av', 'arr', ...(p ? placesVoulues(e.version, p.n, p.pax) : [])];
  if (ch.some(x => siens.includes(x))) m.pilote = true;
  (e.psc ??= {})[e.version] = { ...m, import: m.import.filter(x => !ch.includes(x)), main: [...new Set([...m.main, ...ch])], fige: m.fige || ch.some(x => m.import.includes(x)) };
}
/** v1.41 (C174) : le pilote a-t-il réglé des PSC de cette étape, dans une version ou une autre ? */
export const toucheMain = e => Object.values(e.psc || {}).some(m => m && m.pilote);
/** Version sœur (chargement repris) : les places gardent leur origine. */
export function suivreVersion(e, de, vers) {
  if (e.psc && e.psc[de]) e.psc[vers] = JSON.parse(JSON.stringify(e.psc[de])); else if (e.psc) delete e.psc[vers];
}
/** Chargement copié d'une étape src : les PSC copiés gardent leur origine. Faux : src n'a rien noté. */
export function copierPsc(src, e) {
  const s = (src.psc || {})[src.version];
  if (!s) return false;
  const m = JSON.parse(JSON.stringify(s)), la = placesDe(e.version);
  if (m.import.some(x => !la.includes(x) && x !== 'arr')) m.fige = true; // PSC du 1er rang copiés dans une autre version
  m.import = m.import.filter(x => la.includes(x)); m.main = m.main.filter(x => la.includes(x));
  (e.psc ??= {})[e.version] = m;
  return true;
}
/** PSC posés par l'import, par place : comptés à l'écran comme passagers (jump seat, 1er rang), pas dans Suivi. */
export const pscEnPax = e => memo(e).import.filter(x => x !== 'av' && x !== 'arr');
/** Cases du chargement remplies par l'import des PSC (case → nombre). */
export function casesPsc(e, v, d) {
  const r = {};
  for (const x of memo(e, v).import) {
    const s = d.stewards.find(y => y.pos === x), k = x === 'js' ? d.co.A : s ? s.cle : d.rangs[0] && d.rangs[0].A;
    if (k) r[k] = (r[k] || 0) + 1;
  }
  return r;
}
