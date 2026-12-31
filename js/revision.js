// v1.52 (C190) : données avions actives (rév. du tableur). Données intégrées à l'appli (js/donnees.js) = secours ; une rév.
// reçue du NAS est contrôlée, gardée sur l'appareil, puis mise à leur place. Le calcul et l'impression ne changent pas :
// ils lisent les mêmes cases, dont seules les valeurs (et le texte « Rév … » du bas de page) sont remplacées.
import { VALEURS } from './donnees.js';
import { FEUILLES } from './modele-impression.js';
import { AVIONS, VERSIONS, FEUILLE_VALEURS } from './moteur.js';
import { REVISION_TABLEUR, DATE_REVISION_TABLEUR, MAJ_MASSES } from './version.js';
import { ADRESSE_NAS, EN_TETE_MDP } from './synchro.js';

const CLE = 'centrage-dash8.revision', CLE_ANNONCE = 'centrage-dash8.revision-annonce', FORMAT = 1;
export class ErreurRevision extends Error {}

// ---------- nature et valeurs plausibles de chaque case ----------
const GENRES = {
  immat: { nom: 'Immatriculation', motif: /^[A-Z]{5}$/ },
  mr: { nom: 'MR / MRE', motif: /^MRE?$/ },
  nomSoute: { nom: 'Nom de soute', motif: /^(CPT ?[12]|GALLEY( [12])?)$/ },
  mrw: { nom: 'Masse max parking', u: 'kg', min: 25000, max: 33000 },
  vide: { nom: 'Masse à vide', u: 'kg', min: 14000, max: 22000 },
  lest: { nom: 'Lest', u: 'kg', min: 0, max: 500 },
  mlw: { nom: 'MLW (atterrissage)', u: 'kg', min: 24000, max: 31000 },
  mzfw: { nom: 'MZFW (sans carburant)', u: 'kg', min: 22000, max: 30000 },
  mtow: { nom: 'MTOW (décollage)', u: 'kg', min: 25000, max: 33000 },
  brasVide: { nom: 'Bras de la masse à vide', u: 'in', min: 370, max: 410 },
  bras1: { nom: 'Bras du rang 1', u: 'in', min: 0, max: 200 },
  brasP1: { nom: 'Bras de la palette 1', u: 'in', min: 0, max: 200 },
  brasC1: { nom: 'Bras CPT 1 / Galley', u: 'in', min: 0, max: 200 },
  brasC2: { nom: 'Bras CPT 2', u: 'in', min: 0, max: 200 },
  brasR: { nom: 'Bras de la soute à retardant', u: 'in', min: 370, max: 420 },
  max3: { nom: 'Max CPT 3', u: 'kg', min: 100, max: 2500 },
  max4: { nom: 'Max CPT 4', u: 'kg', min: 100, max: 2500 },
  max34: { nom: 'Max CPT 3 + 4', u: 'kg', min: 100, max: 2500 },
  envM: { nom: 'Enveloppe, masse', u: 'kg', min: 10000, max: 33000 },
  envP: { nom: 'Enveloppe, centrage', u: '%', min: 5, max: 45 },
};
const liste = (genre, cases) => Object.fromEntries(cases.split(' ').map(a => [a, genre]));
const COMMUNES = { K3: 'mrw', Q3: 'vide', E17: 'lest', E31: 'mlw', K17: 'mzfw', Q17: 'mtow' };
const NATURE = {
  'Valeurs Pax': { ...COMMUNES, E3: 'immat', Q59: 'brasVide', Q73: 'mr', K31: 'bras1', E73: 'brasC1', K73: 'brasC2', Q31: 'nomSoute', Q45: 'max3', E59: 'max4', K59: 'max34', ...liste('envM', 'S15 S16'), ...liste('envP', 'T15 T16 V3 Z3 AD3') },
  'Valeurs Pax +Tank': { ...COMMUNES, E3: 'immat', Q45: 'max3', E59: 'max4', K59: 'max34', ...liste('envM', 'S16 S17'), ...liste('envP', 'T16 T17 V3 Z3 AD3') },
  'Valeurs Fret': { ...COMMUNES, E3: 'immat', Q59: 'brasVide', K31: 'brasP1', ...liste('envM', 'S16 S17'), ...liste('envP', 'T16 T17 V3 X3 AD3') },
  'Valeurs Combi': { ...COMMUNES, E3: 'immat', Q59: 'brasVide', Q73: 'mr', K31: 'bras1', ...liste('envM', 'X44 X45'), ...liste('envP', 'Y44 Y45 AA31 AE31 AI31') },
  'Valeurs Combi +Tank': { ...COMMUNES, Q59: 'brasVide', Q73: 'mr', K31: 'bras1', Q31: 'nomSoute', V31: 'nomSoute', ...liste('envM', 'S58 S59'), ...liste('envP', 'T58 T59 V45 Z45 AD45') },
  'Valeurs ECA': { ...COMMUNES, E3: 'immat', Q59: 'brasVide', Q73: 'mr', K31: 'bras1', ...liste('envM', 'S58 S59'), ...liste('envP', 'T58 T59 V45 Z45 AD45') },
  'Valeurs ABE': { ...COMMUNES, E3: 'immat', Q59: 'brasVide', E73: 'brasR', ...liste('envM', 'S16 V16 W16 X16 Y16 Z16 AA16 AB16'), ...liste('envP', 'T16 T17 V17 W17 X17 Y17 Z17 AA17 AB17') },
};
const NOM_FEUILLE = Object.fromEntries(VERSIONS.map(v => [FEUILLE_VALEURS[v], v.replace(' +Tank', ' + Tank')]));
export const estAbsente = v => typeof v === 'string' && /^x+$/i.test(v); // « X » du tableur : pas cette version pour cet avion

/** Refuse (ErreurRevision) des valeurs incomplètes, en trop ou pas plausibles. valeurs : { feuille: { case: [8 avions] } } */
export function controler(valeurs) {
  const refus = (f, a, i, quoi) => { throw new ErreurRevision(`${NOM_FEUILLE[f] || f}, ${AVIONS[i]}, ${GENRES[NATURE[f][a]].nom} : ${quoi}.`); };
  const cles = o => (o && typeof o === 'object' && !Array.isArray(o) ? Object.keys(o).sort().join() : '');
  if (cles(valeurs) !== cles(NATURE)) throw new ErreurRevision('Données incomplètes.');
  for (const [f, cases] of Object.entries(NATURE)) {
    if (cles(valeurs[f]) !== cles(cases)) throw new ErreurRevision(`Données incomplètes (${NOM_FEUILLE[f]}).`);
    for (const [a, genre] of Object.entries(cases)) {
      const t = valeurs[f][a], g = GENRES[genre];
      if (!Array.isArray(t) || t.length !== AVIONS.length) throw new ErreurRevision(`Données incomplètes (${NOM_FEUILLE[f]}).`);
      t.forEach((v, i) => {
        if (v === null || v === undefined || v === '') refus(f, a, i, 'valeur manquante');
        // un « X » n'est accepté que si l'avion n'a pas du tout cette version (pas de masse à vide)
        if (estAbsente(v) && !g.motif && estAbsente(valeurs[f].Q3[i])) return;
        if (g.motif) { if (typeof v !== 'string' || !g.motif.test(v)) refus(f, a, i, `« ${v} » n'est pas possible`); return; }
        if (typeof v !== 'number' || !Number.isFinite(v)) refus(f, a, i, `« ${v} » n'est pas un nombre`);
        if (v < g.min || v > g.max) refus(f, a, i, `${String(v).replace('.', ',')} n'est pas possible (entre ${g.min} et ${g.max})`);
      });
    }
    AVIONS.forEach((_, i) => {
      const n = a => valeurs[f][a][i];
      if (!estAbsente(n('Q3')) && !(n('Q3') < n('K17') && n('K17') < n('E31') && n('E31') < n('Q17') && n('Q17') <= n('K3'))) refus(f, 'Q3', i, 'les masses max ne sont pas dans l\'ordre (à vide, MZFW, MLW, MTOW, parking)');
    });
  }
  return valeurs;
}

// ---------- texte échangé avec le NAS (toujours écrit de la même façon : même données = même empreinte) ----------
export const revValide = n => Number.isInteger(n) && n >= 1 && n <= 9999;
const dateValide = d => typeof d === 'string' && /^((\d{1,2}|1ER) [A-ZÀ-Ü]{3,9} \d{4}|\d{1,2}\/\d{1,2}\/\d{2,4})?$/.test(d);
/** Date de la rév. écrite dans le tableur ; '' si ce n'est pas clairement une date (rien d'autre n'est jamais repris). */
export const dateSure = d => { const t = String(d || '').toUpperCase().replace(/\s+/g, ' ').trim(); return dateValide(t) ? t : ''; };
export function ecrire({ rev, date, valeurs }) {
  const v = {};
  for (const [f, cases] of Object.entries(NATURE)) { v[f] = {}; for (const a of Object.keys(cases)) v[f][a] = valeurs[f][a]; }
  return JSON.stringify({ format: FORMAT, rev, date, valeurs: v });
}
export function analyser(texte) {
  let o = null;
  try { o = JSON.parse(texte); } catch (_) { /* refusé dessous */ }
  if (!o || typeof o !== 'object') throw new ErreurRevision('Données illisibles.');
  if (o.format !== FORMAT) throw new ErreurRevision('Mets d\'abord l\'appli à jour.');
  if (!revValide(o.rev) || !dateValide(o.date)) throw new ErreurRevision('N° de rév. illisible.');
  controler(o.valeurs);
  if (ecrire(o) !== texte) throw new ErreurRevision('Données illisibles.');
  return o;
}
export async function empreinte(texte) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texte));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// ---------- rév. active ----------
const valeursEnListe = () => Object.fromEntries(Object.entries(NATURE).map(([f, cases]) => [f, Object.fromEntries(Object.keys(cases).map(a => [a, AVIONS.map(av => VALEURS[f][a][av])]))]));
const INTEGREE = { rev: Number(REVISION_TABLEUR), date: DATE_REVISION_TABLEUR.toUpperCase(), valeurs: valeursEnListe() };
const TEXTES_REV = Object.values(FEUILLES).flatMap(f => f.cases.filter(k => k.a === 'B61' && k.texte).flatMap(k => k.texte.flat()))
  .filter(t => /Rév \d+/.test(t.t)).map(t => ({ t, avant: t.t.replace(/Rév \d+.*$/, '') }));
let active = INTEGREE;
export const rev = () => active.rev;
export const texteActif = () => ecrire(active);
export const valeursActives = () => active.valeurs;

function mettreEnPlace(r) {
  for (const [f, cases] of Object.entries(r.valeurs)) for (const [a, t] of Object.entries(cases)) AVIONS.forEach((av, i) => { VALEURS[f][a][av] = t[i]; });
  for (const { t, avant } of TEXTES_REV) t.t = `${avant}Rév ${r.rev}${r.date ? ` – ${r.date}` : ''}`;
  active = r;
}
/** Garde la rév. sur l'appareil puis la met en place (erreur : rien ne change). Renvoie le sens : 'maj' ou 'retour'. */
export function installer(texte) {
  const r = analyser(texte), sens = r.rev < active.rev ? 'retour' : 'maj';
  try {
    localStorage.setItem(CLE_ANNONCE, JSON.stringify({ rev: r.rev, sens }));
    localStorage.setItem(CLE, texte);
  } catch (_) { try { localStorage.removeItem(CLE_ANNONCE); } catch (__) { /* rien */ } throw new ErreurRevision('Mémoire de l\'appareil pleine.'); }
  mettreEnPlace(r);
  return sens;
}
/** Message d'installation pas encore vu (OK pas touché) : { rev, sens } ou null. */
export function annonce() {
  try { const a = JSON.parse(localStorage.getItem(CLE_ANNONCE)); return a && a.rev === active.rev ? a : null; } catch (_) { return null; }
}
export const annonceVue = () => { try { localStorage.removeItem(CLE_ANNONCE); } catch (_) { /* rien */ } };

// v1.53 (C191) : mise à jour coupée : une rév. gardée sur l'appareil est effacée, les données intégrées servent seules
if (MAJ_MASSES) {
  try { const t = localStorage.getItem(CLE); if (t) mettreEnPlace(analyser(t)); } catch (_) { /* abîmée : données intégrées */ }
} else for (const c of [CLE, CLE_ANNONCE]) try { localStorage.removeItem(c); } catch (_) { /* rien */ }

// ---------- différences « ancien → nouveau » ----------
/** [{ avion, versions: [{ version, lignes: [{ nom, u, de, a }] }] }] : seulement ce qui change. */
export function differences(nouvelles, anciennes = active.valeurs) {
  return AVIONS.map((avion, i) => ({
    avion,
    versions: Object.entries(NATURE).map(([f, cases]) => ({
      version: NOM_FEUILLE[f],
      lignes: Object.entries(cases).filter(([a]) => !(estAbsente(anciennes[f][a][i]) && estAbsente(nouvelles[f][a][i])) && anciennes[f][a][i] !== nouvelles[f][a][i])
        .map(([a, g]) => ({ nom: GENRES[g].nom + (g === 'envM' || g === 'envP' ? ` (${a})` : ''), u: GENRES[g].u || '', de: anciennes[f][a][i], a: nouvelles[f][a][i] })),
    })).filter(v => v.lignes.length),
  })).filter(x => x.versions.length);
}

// ---------- NAS ----------
export const MESSAGE_MUET = 'Le NAS ne répond pas';
async function demander(action, { corps, mdp } = {}) {
  if (!MAJ_MASSES) throw new ErreurRevision(MESSAGE_MUET); // v1.53 : jamais de demande quand la mise à jour est coupée
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
  try {
    // lecture : simple demande, sans mot de passe ; publication : mot de passe dans l'en-tête HTTPS, jamais dans l'adresse
    const r = await fetch(`${ADRESSE_NAS}/centrage-sync.php?action=${action}`, {
      ...(corps ? { method: 'POST', body: JSON.stringify(corps), headers: { 'Content-Type': 'text/plain;charset=UTF-8', [EN_TETE_MDP]: mdp } } : {}),
      signal: ctl.signal, cache: 'no-store', credentials: 'omit',
    });
    return await r.json();
  } catch (_) { throw new ErreurRevision(MESSAGE_MUET); } finally { clearTimeout(t); }
}
const SHA = /^[0-9a-f]{64}$/;
/** N° de la rév. active du NAS (et son empreinte) : { rev, sha, precedente } ; rev null : rien de publié ; null : NAS sans cette fonction. */
export async function lireRev() {
  const r = await demander('revision');
  if (!r || r.code !== 200 || r.rev === undefined) return null;
  if (r.rev === null) return { rev: null, sha: null, precedente: null };
  return revValide(r.rev) && SHA.test(r.sha) ? { rev: r.rev, sha: r.sha, precedente: revValide(r.precedente) ? r.precedente : null } : null;
}
/** Télécharge la rév. active et la contrôle (empreinte, puis plages) ; renvoie son texte. */
export async function telecharger() {
  const r = await demander('revision-donnees');
  if (!r || r.code !== 200 || typeof r.donnees !== 'string') throw new ErreurRevision(MESSAGE_MUET);
  if (await empreinte(r.donnees) !== r.sha) throw new ErreurRevision('Données abîmées pendant l\'envoi.');
  if (analyser(r.donnees).rev !== r.rev) throw new ErreurRevision('N° de rév. différent.');
  return { texte: r.donnees, sha: r.sha, rev: r.rev };
}
function refusNas(r) {
  const c = r && r.code;
  if (c === 401) return 'Mot de passe de mise à jour incorrect.';
  if (c === 423) return `Trop d'essais, réessaie dans ${Math.max(1, Math.ceil((Number(r.attente) || 900) / 60))} min.`;
  if (c === 409) return 'La rév. a changé sur le NAS entre-temps : attends une minute, puis recommence.';
  return r && r.erreur ? `Le NAS refuse : ${r.erreur}.` : `${MESSAGE_MUET}.`;
}
/** Rév. du NAS avant d'écrire ; refuse si cet appareil n'a pas la même. */
async function avantEcriture(shaIci) {
  const n = await lireRev();
  if (!n) throw new ErreurRevision('Le NAS ne sait pas encore recevoir les mises à jour des masses.');
  if (n.rev !== null && n.sha !== shaIci) throw new ErreurRevision('Une autre rév. est active sur le NAS : attends qu\'elle s\'installe ici, puis recommence.');
  return n;
}
const muet = async f => {
  try { return await f; } catch (e) { throw e.message === MESSAGE_MUET ? new ErreurRevision(`${MESSAGE_MUET}.`) : e; }
};
/** Envoie la rév. au NAS ; ne change rien sur cet appareil. */
export const publier = ({ tri, mdp, texte }) => muet((async () => {
  const ici = texteActif(), shaIci = await empreinte(ici), nas = await avantEcriture(shaIci), sha = await empreinte(texte);
  const corps = { tri, rev: analyser(texte).rev, sha, donnees: texte, active: { rev: rev(), sha: shaIci } };
  if (nas.rev === null) corps.depart = { rev: rev(), sha: shaIci, donnees: ici }; // 1re publication : le NAS garde aussi la rév. d'avant
  const r = await demander('revision-publier', { corps, mdp });
  if (!r || r.code !== 200 || r.sha !== sha) throw new ErreurRevision(refusNas(r));
})());
/** Remet la rév. précédente sur le NAS ; renvoie ses données contrôlées, à installer. */
export const revenir = ({ tri, mdp }) => muet((async () => {
  const shaIci = await empreinte(texteActif());
  await avantEcriture(shaIci);
  const r = await demander('revision-retour', { corps: { tri, active: { rev: rev(), sha: shaIci } }, mdp });
  if (!r || r.code !== 200) throw new ErreurRevision(refusNas(r));
  return telecharger();
})());
