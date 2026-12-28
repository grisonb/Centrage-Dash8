// v1.39 (C172) : « Importer depuis Suivi » : étapes de l'appli Fiche Suivi Vol, lues sur le NAS (sens unique).
// - LECTURE SEULE : la demande envoyée ne contient jamais ni fiche, ni suppression, ni « Nouvelle journée ».
// - Seulement sur appui du bouton : aucune demande automatique, aucun nouvel essai tout seul.
// - Clé = n° de FDM. Chaque étape créée ou remplie garde l'identifiant de sa fiche (champ « suivi »), pas seulement son n°.
// - Une valeur tapée à la main n'est jamais remplacée. « suivi.v » = valeurs posées par le dernier import : une case qui
//   contient encore exactement cette valeur n'a pas été modifiée ici, elle peut suivre un changement fait dans Suivi.
// - Mot de passe du Carnet de vol (autre que celui de l'équipe) : gardé sur l'appareil, envoyé en en-tête HTTPS, oublié dès
//   que le NAS le refuse.
import { ADRESSE_NAS, DELAI_MS, MESSAGE_NAS } from './synchro.js';

const CLE = 'centrage-dash8.suivi'; // { cle }
const PAGES_MAX = 40;
export class ErreurSuivi extends Error { constructor(m, mdp = false) { super(m); this.mdp = mdp; } }

export const motDePasse = () => { try { return String((JSON.parse(localStorage.getItem(CLE) || '{}') || {}).cle || ''); } catch (_) { return ''; } };
export function garderMotDePasse(cle) { try { localStorage.setItem(CLE, JSON.stringify({ cle })); } catch (_) { /* plein : redemandé */ } }
export function oublierMotDePasse() { try { localStorage.removeItem(CLE); } catch (_) { /* rien */ } }

// ---------- lecture ----------
async function demander(depuis, cle) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), DELAI_MS);
  let d = null;
  try {
    const r = await fetch(`${ADRESSE_NAS}/fiche-sync.php?action=synchro&v=2`, {
      method: 'POST', body: JSON.stringify({ depuis, modifs: [] }), headers: { 'Content-Type': 'application/json', 'X-Carnet-Cle': cle },
      cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal,
    });
    d = await r.json();
  } catch (_) { throw new ErreurSuivi(MESSAGE_NAS); } finally { clearTimeout(t); }
  if (d && d.erreur) {
    if (d.code === 401) { oublierMotDePasse(); throw new ErreurSuivi('Mot de passe refusé : retape celui du Carnet de vol.', true); }
    if (d.code === 429) throw new ErreurSuivi(`Trop d'essais de mot de passe : réessaie dans ${Math.max(1, Math.ceil((Number(d.attente) || 900) / 60))} min.`);
    throw new ErreurSuivi('Le NAS n\'a pas pu lire Suivi : réessaie plus tard.');
  }
  if (!d || d.ok !== true || !Array.isArray(d.elements)) throw new ErreurSuivi(MESSAGE_NAS);
  return d;
}

/** Toutes les fiches de Suivi présentes sur le NAS. Liste incomplète : erreur (jamais un import à moitié). */
export async function lireFiches(cle) {
  const vues = new Map();
  let depuis = 0;
  for (let i = 0; i < PAGES_MAX; i++) {
    const d = await demander(depuis, cle);
    for (const x of d.elements) { if (x && x.supprime) vues.delete(x.id); else if (x && x.donnees) vues.set(x.id, { ...x.donnees, id: x.id }); }
    if (!d.suite) return [...vues.values()];
    if (!(d.curseur > depuis)) break;
    depuis = d.curseur;
  }
  throw new ErreurSuivi('Liste de Suivi incomplète : rien n\'a changé, réessaie plus tard.');
}

// ---------- fiche de Suivi → valeurs d'une étape ----------
const DOCS = new Set(['fdm', 'flyops', 'fuel', 'gendec', 'crew', 'wb', 'divers']);
const entier = v => (/^\d{1,6}$/.test(String(v ?? '')) ? Number(v) : null);
const memeFdm = (a, b) => { const n = f => { const m = /^0*(\d+)\/(\d{4})$/.exec(String(f || '').trim()); return m ? `${m[1]}/${m[2]}` : null; }; return n(a) !== null && n(a) === n(b); };
const jour = d => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(d || ''); return m ? `${m[3]}${m[2]}${m[1]}` : '99999999'; };
/** Trigrammes des PSC (« ABC / DEF », 2 au plus) ; null : champ absent (fiche pas encore mise à jour). */
const trigrammesPsc = f => (typeof f.psc === 'string' ? [...new Set(f.psc.toUpperCase().split('/').map(t => t.trim()).filter(t => /^[A-Z]{3}$/.test(t)))].slice(0, 2) : null);
// v1.43 (C176) : avion (« M75 » → MILAN 75) et configuration de la fiche ; null : absent ou pas reconnu, rien n'en est déduit
const CONFIGS = { 'Pax': 'Pax', 'Pax + Tank': 'Pax +Tank', 'Fret': 'Fret', 'Combi': 'Combi', 'Combi + Tank': 'Combi + Tank', 'ECA': 'ECA', 'ABE': 'ABE' };
const avionDe = f => { const m = /^M(7[3-9]|80)$/.exec(f.avion || ''); return m ? `MILAN ${m[1]}` : null; };
const versionDe = f => (Object.hasOwn(CONFIGS, f.config) ? CONFIGS[f.config] : null);
export const ECART_CARBU = 100; // kg
/** Contrôle seul : étape sans refuelling qui part avec plus de carburant que l'étape d'avant n'en avait à l'atterrissage. */
function controleCarburant(f, avant) {
  if (!avant || f.refuelling !== false) return null;
  const dl = entier(f.fuelTOAffiche), att = entier(avant.fuelLdgAffiche);
  return dl !== null && att !== null && dl - att > ECART_CARBU ? { dl, att } : null;
}
function equipageDe(f) {
  const tri = t => /^[A-Z]{3}$/.test(t);
  const l = String(f.equipage || '').toUpperCase().split('/').map(t => t.trim()).filter(tri);
  // v1.43 (C176) : CDB et PIL de la FDM, puis les PSC de la fiche (à la place des PNC de la FDM) ; champ absent : comme avant
  if (l.length) { const p = trigrammesPsc(f); return (p ? [...l.slice(0, 2).filter(t => !p.includes(t)), ...p] : l.slice(0, 4)).join('/'); }
  const c = String((f.carnet && f.carnet.copi) || '').toUpperCase().trim();
  return tri(c) ? c : '';
}
// v1.42 (C175) : carburants tels qu'affichés sur la fiche (kg ; null : rien d'affiché, donc rien à importer). Fiche ancienne,
// sans ces champs : lecture d'avant, signalée dans le résumé (« carburant non confirmé »).
const affiche = (f, c, ancien) => entier(f[c] === undefined ? f[ancien] : f[c]);
const carburantAncien = f => f.fuelTOAffiche === undefined || f.etapeFuelAffiche === undefined;
function valeursDe(f) {
  const d = /^(\d{2})\/(\d{2})\/\d{2}(\d{2})$/.exec(f.date || ''), oaci = c => /^[A-Z]{4}$/.test(c || '');
  const n = entier(f.etape);
  return {
    date: d ? `${d[1]}/${d[2]}/${d[3]}` : '', trajet: oaci(f.dep) && oaci(f.arr) ? `${f.dep}-${f.arr}` : '',
    vol: n !== null && n > 0 && n < 1000 ? String(n) : '', equipage: equipageDe(f), dl: affiche(f, 'fuelTOAffiche', 'fuelTO'), etape: affiche(f, 'etapeFuelAffiche', 'conso'),
  };
}
// v1.40 : pax et fret tapés dans Suivi, pour information (jamais placés sur l'avion). null : aucun des deux renseigné.
function infoDe(f) {
  const s = String(f.fret ?? '').replace(/\s/g, ''), fret = /^\d{1,6}(\+\d{1,6})*$/.test(s) ? s.split('+').reduce((t, x) => t + Number(x), 0) : null;
  const pax = entier(f.pax);
  return pax === null && fret === null ? null : { pax, fret };
}
// v1.41 (C173) : « 2 + 14 » : 2 PSC (0, 1 ou 2 ; « 2 » imprimé sur la fiche tant qu'il n'est pas modifié) + 14 passagers
const pscDe = f => { const b = /^[012]$/.test(String(f.paxBase ?? '')); return { n: b ? Number(f.paxBase) : 2, base: !b, pax: entier(f.pax) || 0 }; };
const cleInfo = i => (i ? `${i.pax ?? ''}|${i.fret ?? ''}` : '');
/** Information à montrer sur l'étape (null : rien de renseigné, ou masquée pour ces valeurs-là). */
export const infoVisible = e => { const s = e.suivi; return s && s.info && s.masque !== cleInfo(s.info) ? s.info : null; };
/** « × » : masquée sur cette étape, jusqu'à ce que les valeurs de Suivi changent. */
export const masquerInfo = e => { if (e.suivi && e.suivi.info) e.suivi.masque = cleInfo(e.suivi.info); };

/** Étapes d'une FDM, dans l'ordre de Suivi (jour ; n° d'étape si tous différents ; sinon heure de départ du log). */
export function etapesDeFdm(fiches, fdm) {
  const t = fiches.filter(f => !DOCS.has(f.type) && memeFdm(f.fdm, fdm));
  const parJour = new Map();
  for (const f of t) { const j = jour(f.date); if (!parJour.has(j)) parJour.set(j, []); parJour.get(j).push(f); }
  const etd = f => String((f.valeursLog && f.valeursLog.etd) || f.etd || '9999');
  return [...parJour.keys()].sort().flatMap(j => {
    const l = parJour.get(j), nums = l.map(f => entier(f.etape)), parNumero = nums.every(n => n !== null) && new Set(nums).size === nums.length;
    return l.sort((a, b) => (parNumero ? entier(a.etape) - entier(b.etape) : 0) || etd(a).localeCompare(etd(b)) || (a.cree || 0) - (b.cree || 0));
  }).map((f, i, t2) => ({
    id: f.id, v: valeursDe(f), info: infoDe(f), psc: pscDe(f), ancien: carburantAncien(f),
    avion: avionDe(f), version: versionDe(f), triPsc: trigrammesPsc(f), refuelling: f.refuelling === true, ecartCarbu: controleCarburant(f, t2[i - 1]),
  }));
}

// ---------- ce que l'import ferait ----------
export const NOMS = { date: 'date', trajet: 'terrains', vol: 'n° de vol', equipage: 'équipage', dl: 'carburant décollage', etape: 'carburant étape' };
const CHAMPS = Object.keys(NOMS);
const vide = v => v === null || v === undefined || v === '';
const lire = (e, c) => (c === 'dl' || c === 'etape' ? (e.carbu || {})[c] : e[c]);
const poser = (e, c, v) => { if (c === 'dl' || c === 'etape') (e.carbu ??= { dl: null, etape: null })[c] = v; else e[c] = v; };
const egal = (a, b) => !vide(a) && !vide(b) && String(a) === String(b);
const dateDe = ms => { const d = new Date(ms || 0), p = n => String(n).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${p(d.getFullYear() % 100)}`; };
/** Date mise par l'appli (jour de création, ou recopiée de l'étape d'avant), jamais tapée. */
const dateAuto = e => !e.dateTapee && (e.dateTapee === false || e.date === dateDe(e.cree));
/** Départ seul, posé par « Étape suivante » (ou début de saisie) : les terrains restent à compléter. */
const debutDe = (t, complet) => !!t && t.length < 9 && !!complet && complet.startsWith(t.replace(/-$/, ''));

/** Case libre : vide, automatique, ou encore égale à ce que le dernier import y avait mis. */
function libre(e, c, nouveau) {
  const a = lire(e, c);
  if (vide(a)) return true;
  if (c === 'date' && dateAuto(e)) return true;
  if (c === 'trajet' && debutDe(a, nouveau)) return true;
  return !!(e.suivi && e.suivi.v && egal(a, e.suivi.v[c]));
}

/**
 * Compare les étapes de Suivi (etapesDeFdm) à celles de la mission. Rien n'est modifié.
 * Renvoie { lignes: [{ id, v, info, e (null = à créer), changes: [{ champ, avant, apres }], conflit, infoChange, recolle, double }],
 *   disparues: [étapes], ambigues: Map(étape → raison) }.
 * v1.50 (C184) : mission supprimée puis recréée dans la Fiche (nouveaux id) : l'étape dont la fiche n'existe plus est
 * recollée (recolle) à LA fiche libre de même date, mêmes terrains et même n° d'étape. Mission déjà doublée : des deux
 * étapes du même vol, celle où rien n'a été fait ici (vierge) est à retirer (double). Plusieurs possibilités : rien.
 */
export function preparer(suivi, etapes, estVide, vierge = () => false) {
  const prises = new Map(), restantes = new Set(etapes);
  const prendre = (s, e) => { prises.set(s.id, e); restantes.delete(e); };
  const chercher = test => { for (const s of suivi) { if (prises.has(s.id)) continue; const e = etapes.find(x => restantes.has(x) && test(s.v, x)); if (e) prendre(s, e); } };
  for (const s of suivi) { const e = etapes.find(x => restantes.has(x) && x.suivi && x.suivi.id === s.id); if (e) prendre(s, e); }
  const disparues = etapes.filter(x => restantes.has(x) && x.suivi && x.suivi.id);
  for (const x of disparues) restantes.delete(x);
  const cle = x => (x.date && x.trajet && x.vol ? `${x.date}|${x.trajet}|${x.vol}` : null), ambigues = new Map(), recolles = new Set(), doubles = new Map();
  for (const k of new Set(disparues.map(cle))) {
    if (!k) continue;
    const vieilles = disparues.filter(x => cle(x) === k), fiches = suivi.filter(s => cle(s.v) === k), libres = fiches.filter(s => !prises.has(s.id));
    const liees = fiches.filter(s => prises.has(s.id) && cle(prises.get(s.id)) === k), autres = [...restantes].filter(x => cle(x) === k);
    if (!libres.length && !liees.length) continue; // plus de fiche pour ce vol : gardée ici, comme avant
    const x = vieilles[0];
    if (vieilles.length === 1 && libres.length === 1 && !autres.length) { prises.set(libres[0].id, x); recolles.add(libres[0].id); }
    else if (vieilles.length === 1 && !libres.length && liees.length === 1 && !autres.length) {
      const s = liees[0], y = prises.get(s.id);
      if (vierge(x)) doubles.set(s.id, x);
      else if (vierge(y)) { prises.set(s.id, x); recolles.add(s.id); doubles.set(s.id, y); }
      else { ambigues.set(x, 'En double, et les deux étapes ont été remplies : rien n\'est retiré'); continue; }
    } else { for (const y of vieilles) ambigues.set(y, 'Plusieurs étapes correspondent : rien n\'est recollé'); continue; }
    disparues.splice(disparues.indexOf(x), 1);
  }
  const memeDate = (v, x) => vide(x.date) || dateAuto(x) || x.date === v.date;
  const memeTrajet = (v, x) => !!v.trajet && x.trajet === v.trajet;
  const trajetLibre = (v, x) => !x.trajet || debutDe(x.trajet, v.trajet);
  chercher((v, x) => memeTrajet(v, x) && x.vol === v.vol && memeDate(v, x));
  chercher((v, x) => memeTrajet(v, x) && !x.vol && memeDate(v, x));
  chercher((v, x) => !!v.vol && x.vol === v.vol && trajetLibre(v, x) && memeDate(v, x));
  chercher((v, x) => !!v.vol && x.vol === v.vol && memeDate(v, x)); // même n°, autres terrains : signalé, rien de rempli
  chercher((v, x) => memeTrajet(v, x) && memeDate(v, x) && !suivi.some(s => s.v.vol && s.v.vol === x.vol)); // autre n° de vol tapé ici
  chercher((v, x) => estVide(x) && memeDate(v, x));
  // une seule étape sans terrains ni n° (cabine déjà remplie) et une seule étape à placer : c'est elle
  const seules = suivi.filter(s => !prises.has(s.id)), nues = [...restantes].filter(x => !x.trajet && !x.vol && memeDate(seules[0] ? seules[0].v : {}, x));
  if (seules.length === 1 && suivi.length === 1 && nues.length === 1) prendre(seules[0], nues[0]);
  const lignes = suivi.map(s => {
    const e = prises.get(s.id) || null;
    if (!e) return { ...s, e, changes: CHAMPS.filter(c => !vide(s.v[c])).map(c => ({ champ: c, avant: null, apres: s.v[c] })), conflit: false };
    // terrains différents tapés ici : ce n'est peut-être plus le même vol, aucun carburant ni rien d'autre n'est posé
    if (s.v.trajet && e.trajet !== s.v.trajet && !libre(e, 'trajet', s.v.trajet)) return { ...s, e, changes: [], conflit: true };
    return { ...s, e, conflit: false, changes: CHAMPS.filter(c => !vide(s.v[c]) && !egal(lire(e, c), s.v[c]) && libre(e, c, s.v[c])).map(c => ({ champ: c, avant: vide(lire(e, c)) ? null : lire(e, c), apres: s.v[c] })) };
  });
  for (const l of lignes) { l.recolle = recolles.has(l.id); l.double = doubles.get(l.id) || null; }
  for (const l of lignes) l.infoChange = !l.conflit && cleInfo(l.info) !== cleInfo(l.e && l.e.suivi && l.e.suivi.info);
  // v1.41 (C174) : PSC et pax de Suivi gardés dans l'étape (changement de version sans réimporter)
  const clePsc = p => (p ? `${p.n}|${p.pax}` : '');
  for (const l of lignes) l.pscVu = !l.conflit && clePsc(l.psc) !== clePsc(l.e && l.e.suivi && l.e.suivi.psc);
  return { lignes, disparues, ambigues };
}

/** Pose sur l'étape e les valeurs prévues ; note la fiche d'origine et les valeurs venues de Suivi. */
export function appliquer(e, ligne) {
  if (ligne.conflit) return false;
  const suite = !!e.suivi && (e.suivi.id === ligne.id || ligne.recolle); // recollée : les valeurs venues de Suivi restent connues comme telles
  const avant = JSON.stringify(e.suivi || null), v = { ...((suite && e.suivi.v) || {}) };
  for (const { champ, apres } of ligne.changes) { poser(e, champ, apres); v[champ] = apres; if (champ === 'date') e.dateTapee = false; }
  const masque = suite ? e.suivi.masque : undefined;
  e.suivi = { id: ligne.id, v, ...(ligne.info ? { info: ligne.info } : {}), ...(ligne.psc ? { psc: { ...ligne.psc } } : {}), ...(masque !== undefined ? { masque } : {}) };
  if (!vide(lire(e, 'dl')) && !vide(lire(e, 'etape'))) e.clignote = false;
  return ligne.changes.length > 0 || JSON.stringify(e.suivi) !== avant;
}
/** v1.50 (C184) : aucune valeur de Suivi changée ici (équipage, carburants : vides ou telles qu'importées). */
export const sansSaisie = e => ['equipage', 'dl', 'etape'].every(c => vide(lire(e, c)) || !!(e.suivi && e.suivi.v && egal(lire(e, c), e.suivi.v[c])));
