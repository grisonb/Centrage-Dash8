// Synchronisation des centrages entre iPads par n° de FDM (v1.8), par le NAS (centrage-sync.php, à côté de carnet.php).
// - AUCUNE mise à jour automatique : seulement sur « MAJ » (envoie mes modifications, puis récupère celles des autres).
// - Une mission (n° de FDM) regroupe ses étapes ; chaque étape garde son identifiant (le même sur tous les iPads).
// - La dernière version envoyée gagne ; le NAS garde l'historique de chaque étape (« Revenir » crée une nouvelle version).
// - Une modification locale pas encore envoyée n'est JAMAIS écrasée en silence : MAJ l'envoie d'abord (elle devient la
//   dernière version), la version de l'autre reste dans l'historique et un message le dit.
// - Réglages gardés sur l'iPad seulement (trigramme, n° de FDM, mot de passe de l'équipe).
// - v1.9 (C43) : adresse du NAS écrite dans l'appli (une adresse tapée en 1.8 est ignorée).
// - v1.9 (C41) : mot de passe commun à l'équipe, gardé sur l'iPad, envoyé dans un en-tête HTTPS (jamais dans l'adresse).
//   MAJ demande d'abord au NAS sa version (« etat », sans données) : NAS en version 1 (sans mot de passe) → envoi sans
//   mot de passe (l'appli 1.9 marche avant la mise à jour du NAS) ; version 2 → mot de passe obligatoire.
// - v1.13 (C69) : plusieurs missions sur l'iPad ; la synchro suit la mission OUVERTE et son n° de FDM (une mission sans
//   FDM n'appelle jamais le NAS) ; elle ne touche jamais une autre mission. Trigramme et mot de passe : communs à l'iPad.
// - v1.15 (C88) : plus de MAJ ni de fusion automatique entre iPads. « Exporter » envoie TOUTE la mission ouverte (elle
//   devient LA version du NAS pour cette FDM, étapes supprimées comprises) ; « Importer » remplace toute la mission de
//   l'iPad par la dernière version exportée. Le NAS ne change que sur Exporter, un iPad ne change que sur Importer.
//   Avec centrage-sync.php v2 tel qu'il est installé (aucun changement côté NAS) : un export = une demande « maj » qui
//   envoie chaque étape (nouvelle version, même heure et même trigramme pour toutes) et « supprime » pour chaque étape
//   du NAS qui n'est plus dans la mission ; un import = une demande « maj » sans envoi (le NAS n'écrit rien) qui renvoie
//   la dernière version de chaque étape. Le nom de la mission voyage dans chaque étape (« nomMission »).
import * as Stock from './stockage.js';
import { missionDe } from './missions.js';
import * as Missions from './missions.js';
import { fdmValide, normaliserNom, nomPartageValide, cle } from './missions.js';

export const ADRESSE_NAS = 'https://grisonb.synology.me/carnet-api';
export const MDP_MIN = 10;
export const EN_TETE_MDP = 'X-Centrage-Mdp';
const CLE = 'centrage-dash8.synchro';
// v1.16 (C94) : copies COMPLÈTES des versions d'étapes vues par cet iPad (exportées, importées, ou vues par le bandeau),
// gardées 7 jours comme le NAS : { fdm: { id: { n: { q: quand (s, heure du NAS), t: trigramme, d: texte JSON } } } }.
// Le NAS v2 ne renvoie les données que de la DERNIÈRE version ; pour « Reprendre » une version plus ancienne sans rien
// écrire sur le NAS, l'iPad se sert de ces copies.
const CLE_COPIES = 'centrage-dash8.copies';
const SEPT_JOURS = 7 * 86400;
export const DELAI_MS = 15000;
export const MESSAGE_NAS = 'Le NAS ne répond pas, réessaie plus tard.';

export class ErreurSynchro extends Error { constructor(m, code = null) { super(m); this.code = code; } }

const lireJson = (k, def) => { try { return JSON.parse(localStorage.getItem(k) || '') || def; } catch (_) { return def; } };
const ecrireJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* plein */ } };

// ---------- réglages et état (sur l'iPad) ----------
// { tri, fdm, mdp, derniere: {fdm: ms}, echec: {fdm: message}, histo: {fdm: {id: [versions]}}, suppr: [{fdm, id, n}],
//   v1.15 : exp: {idMission: { fdm, connus: {id: n}, dernier: {quand, tri}, signe }}, vu: {fdm: quand} }
// (« adresse », tapée en 1.8, peut rester dans les réglages : elle n'est plus lue)
export const reglages = () => ({ tri: '', fdm: '', mdp: '', derniere: {}, echec: {}, histo: {}, suppr: [], exp: {}, vu: {}, ...lireJson(CLE, {}) });
function modifierReglages(f) { const r = reglages(); f(r); ecrireJson(CLE, r); return r; }
export const changerReglage = (k, v) => modifierReglages(r => { r[k] = v; });
export const trigrammeValide = t => /^[A-Z]{3}$/.test(t || '');
export { fdmValide, NOM_MAX, normaliserNom, nomPartageValide, cle } from './missions.js';
// ---------- v1.28 (C145) : partage par n° de FDM OU par nom de mission ----------
// Le NAS (centrage-sync.php, inchangé) n'accepte qu'une clé « 023/2026 » (son dossier est fait de ces chiffres). Un nom
// de mission est donc ramené à une clé de même forme, d'« année » 5000 à 9999 (jamais celle d'une vraie FDM) : nom mis
// en forme (majuscules, accents, espaces en trop ignorés), puis haché. Ce nom mis en forme est aussi écrit dans chaque
// étape envoyée (« partage ») : si deux noms différents tombaient sur la même clé, l'appli refuse au lieu de mélanger.
// Un n° de FDM est envoyé tel quel, comme avant.
// v1.54 (C194) : la clé d'une mission est donnée par cle() (missions.js) : n° de FDM s'il est rempli, sinon Nom Mission.
/** N° de FDM ou nom de mission valable pour exporter / importer. */
export const partageValide = f => fdmValide(f) || nomPartageValide(f);
const parNom = f => !fdmValide(f) && nomPartageValide(f);
/** Même mission partagée ? (même n° de FDM, ou même nom aux majuscules, accents et espaces près) */
export const memePartage = (a, b) => (fdmValide(a) ? a === b : parNom(a) && parNom(b) && normaliserNom(a) === normaliserNom(b));
/** Clé envoyée au NAS : le n° de FDM tel quel, ou le nom ramené à « 000/5000 » … « 999/9999 ». */
export function cleNas(f) {
  if (fdmValide(f)) return f;
  let h = 0x811c9dc5;
  for (const ch of normaliserNom(f)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  const n = h % 5000000;
  return `${String(n % 1000).padStart(3, '0')}/${5000 + Math.floor(n / 1000)}`;
}
export const MESSAGE_NOM_PRIS = 'Ce nom de mission est déjà utilisé sur le NAS par une autre mission : choisis un autre nom (ou un n° de FDM).';
/** Réponse du NAS pour un nom : chaque étape reçue doit porter ce même nom (sinon autre nom tombé sur la même clé). */
const autreNom = (f, rep) => parNom(f) && Object.values((rep && rep.etapes) || {}).some(et => {
  if (!et || typeof et.donnees !== 'string') return false;
  let d = null;
  try { d = JSON.parse(et.donnees); } catch (_) { return false; }
  return !!d && typeof d === 'object' && d.partage !== normaliserNom(f);
});
/** « Oublier sur cet iPad » : efface le mot de passe gardé. */
export const oublierMdp = () => modifierReglages(r => { delete r.mdp; delete r.refusMdp; });

// ---------- contenu d'une étape et modifications locales ----------
const HORS = new Set(['modifie', 'sync', 'mission']); // métadonnées : pas du contenu (la mission est propre à cet iPad)
const stable = v => (Array.isArray(v) ? `[${v.map(stable).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`
    : JSON.stringify(v === undefined ? null : v));
const contenu = e => { const c = {}; for (const k of Object.keys(e)) if (!HORS.has(k)) c[k] = e[k]; return c; };
// v1.27 (C134) : la signature (locale, jamais envoyée) ignore aussi modifVersion : date de la dernière version vue, notée
// par l'écran en s'affichant (par exemple juste après un import) ; ce n'est pas une modification à exporter. Les données
// envoyées ne changent pas (modifVersion reste dedans). Signatures notées avant la 1.27 : encore reconnues (ancienne).
const hacher = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = (Math.imul(h, 33) ^ t.charCodeAt(i)) >>> 0; return `${h.toString(36)}.${t.length}`; };
export function signature(e) {
  const c = contenu(e);
  delete c.modifVersion;
  return hacher(stable(c));
}
const signatureAncienne = e => hacher(stable(contenu(e)));
/** Vrai si l'étape a des modifications pas encore envoyées (ou n'a jamais été envoyée). */
export const modifiee = e => !e.sync || (e.sync.signe !== signature(e) && e.sync.signe !== signatureAncienne(e));
/** Étapes de la mission (sur cet iPad) rattachées à son n° de FDM. */
export const etapesMission = m => (cle(m) ? Stock.tous().filter(e => e.fdm === cle(m) && missionDe(e) === m.id) : []);
export const MESSAGE_SANS_FDM = 'Saisis un n° de FDM ou un nom de mission pour exporter ou importer';
/** Étape vide (écran ouvert au démarrage, rien de tapé) : jamais envoyée tant qu'elle reste vide. */
export const estVide = e => !e.trajet && !e.vol && !e.equipage && !(e.carbu && (e.carbu.dl || e.carbu.etape))
  && !Object.values(e.charges || {}).some(c => Object.values(c || {}).some(v => Number(v)));

// ---------- v1.15 (C88) : état d'export de la mission ----------
const HACHE = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = (Math.imul(h, 33) ^ t.charCodeAt(i)) >>> 0; return `${h.toString(36)}.${t.length}`; };
/** Étapes de la mission sur cet iPad (toutes, rattachées ou non au n° de FDM). */
export const etapesDeLaMission = m => (m ? Stock.tous().filter(e => missionDe(e) === m.id) : []);
/** Signature de toute la mission (nom + contenu de chaque étape) : sert à savoir si elle a changé depuis l'export / import. */
export const signatureMission = m => HACHE(`${(m && m.nom) || ''}#${etapesDeLaMission(m).map(e => `${e.id}:${signature(e)}`).sort().join('|')}`);
const signatureMissionAncienne = m => HACHE(`${(m && m.nom) || ''}#${etapesDeLaMission(m).map(e => `${e.id}:${signatureAncienne(e)}`).sort().join('|')}`);
/** La mission est-elle telle qu'à son dernier export / import (signature notée x.signe, en 1.27 ou avant) ? */
const inchangee = (x, m) => x.signe === signatureMission(m) || x.signe === signatureMissionAncienne(m)
  || (m.nomAvant !== undefined && x.signe === signatureMission({ ...m, nom: m.nomAvant })); // v1.54 : nom rangé autrement, rien d'autre n'a changé
/** Dernier export / import de cette mission sur cet iPad (null : jamais, ou pas pour son n° de FDM actuel). */
export function etatExport(m, r = reglages()) {
  const x = m && (r.exp || {})[m.id];
  return x && x.fdm === cle(m) ? x : null;
}
/** v1.54 (C194) : clé du dernier échange si la mission se partage maintenant autrement, l'une des deux étant un nom ; sinon null. */
export function cleQuittee(m) {
  const x = (reglages().exp || {})[m.id], k = cle(m);
  return x && x.fdm && k && !memePartage(x.fdm, k) && (parNom(x.fdm) || parNom(k)) ? x.fdm : null;
}
/** v1.54 : même nom de partage écrit autrement (majuscules, accents) : l'état de synchro suit. */
export function suivreNom(avant, apres) {
  if (avant === apres || !parNom(avant) || !memePartage(avant, apres)) return;
  const bouger = o => { if (o && o[avant] !== undefined) { o[apres] = o[avant]; delete o[avant]; } };
  modifierReglages(r => {
    for (const o of [r.derniere, r.echec, r.histo, r.vu, r.refus]) bouger(o);
    for (const x of Object.values(r.exp || {})) if (x.fdm === avant) x.fdm = apres;
  });
  const c = lireJson(CLE_COPIES, {}); bouger(c); ecrireJson(CLE_COPIES, c);
}
/** Vrai si la mission a des modifications pas encore exportées (anciennes données : toujours « non exportée »). */
export function nonExportee(m) {
  const x = etatExport(m);
  return !x || !inchangee(x, m);
}

/** Importer ferait-il perdre quelque chose ? (changé depuis le dernier export / import ; jamais exporté ni importé : une
 * étape remplie — la page vierge du démarrage n'a rien à perdre) */
export function aPerdre(m) {
  const x = etatExport(m);
  return x ? !inchangee(x, m) : etapesDeLaMission(m).some(e => !estVide(e));
}

/** Pastille du bouton ☰ (mission ouverte m) : null (pas de FDM), 'rouge' (NAS injoignable / dernier échange en échec), 'orange' (non exporté), 'vert'. */
export function etatSynchro(m) {
  const r = reglages(), f = cle(m);
  if (!partageValide(f)) return null;
  if (r.echec[f]) return 'rouge';
  return nonExportee(m) ? 'orange' : 'vert';
}
/** Mission supprimée de l'iPad : on oublie son état de synchro (rien n'est envoyé au NAS). */
export function oublierMission(fdm, idMission = null) {
  modifierReglages(r => {
    if (fdm) { delete r.derniere[fdm]; delete r.echec[fdm]; delete r.histo[fdm]; if (r.refus) delete r.refus[fdm]; if (r.vu) delete r.vu[fdm]; r.suppr = r.suppr.filter(x => x.fdm !== fdm); }
    for (const [k, x] of Object.entries(r.exp || {})) if (k === idMission || (fdm && x.fdm === fdm)) delete r.exp[k];
  });
  if (fdm) { const c = lireJson(CLE_COPIES, {}); delete c[fdm]; ecrireJson(CLE_COPIES, c); }
}

// ---------- appel au NAS ----------
export const MESSAGE_MDP = 'Mot de passe incorrect.';
function messageCode(rep) {
  const c = rep && rep.code;
  if (c === 401) return MESSAGE_MDP;
  if (c === 423) return `Trop d'essais, réessaie dans ${Math.max(1, Math.ceil((Number(rep.attente) || 900) / 60))} min.`;
  if (c === 429) return 'Trop de MAJ en une minute : réessaie dans un instant.';
  if (c === 413) return `Le NAS refuse : ${rep.erreur || 'envoi trop gros'}.`;
  if (c === 400) return `Le NAS refuse la demande : ${rep.erreur || 'demande invalide'}.`;
  return rep && rep.erreur ? `Le NAS a répondu : ${rep.erreur}.` : MESSAGE_NAS;
}
async function appeler(action, corps, mdp = null, delai = DELAI_MS) {
  const rep = await appelerBrut(action, corps, mdp, delai);
  if (!rep || rep.code !== 200) {
    // v1.14 : mot de passe refusé (faux ou adresse bloquée) → noté : plus aucune vérification automatique tant qu'il
    // n'est pas revalidé, et la section « MOT DE PASSE » du menu s'ouvre d'office
    if (rep && (rep.code === 401 || rep.code === 423)) modifierReglages(r => { r.refusMdp = true; });
    throw new ErreurSynchro(messageCode(rep), rep ? rep.code : null);
  }
  return rep;
}
// réponse du NAS telle quelle (code dans le JSON) ; seule une absence de réponse lève une erreur
async function appelerBrut(action, corps, mdp = null, delai = DELAI_MS) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const t = setTimeout(() => ctl && ctl.abort(), delai);
  let rep;
  try {
    // text/plain : le corps est du JSON ; sans mot de passe, requête « simple » (pas de pré-vol CORS)
    const headers = { 'Content-Type': 'text/plain;charset=UTF-8' };
    if (mdp !== null) headers[EN_TETE_MDP] = mdp;
    const r = await fetch(`${ADRESSE_NAS}/centrage-sync.php?action=${action}`, {
      method: 'POST', body: JSON.stringify(corps), headers,
      signal: ctl ? ctl.signal : undefined, cache: 'no-store', credentials: 'omit',
    });
    rep = await r.json();
  } catch (_) {
    throw new ErreurSynchro(MESSAGE_NAS); // hors réseau, NAS éteint ou script pas installé (page HTML)
  } finally { clearTimeout(t); }
  return rep;
}

// v1.12 (C61) : « Valider » vérifie SEULEMENT le mot de passe, en UN appel : une demande « maj » sans n° de FDM.
// centrage-sync.php v2 contrôle le mot de passe en premier (401 faux, 423 adresse bloquée, compteur d'essais), puis
// refuse la demande (400 « n° de FDM invalide ») AVANT toute lecture ou écriture de mission : rien n'est envoyé ni reçu.
// Bon mot de passe → enregistré sur l'iPad. Une erreur de forme est signalée sans appeler le NAS (pas d'essai compté).
export const MESSAGE_MDP_FAUX = `Mot de passe incorrect (au moins ${MDP_MIN} caractères).`;
export const MESSAGE_INJOIGNABLE = 'NAS injoignable : réessaie plus tard.';
export async function verifierMdp(brut) {
  const mdp = String(brut || '').trim();
  if (/[^\x20-\x7E]/.test(mdp)) throw new ErreurSynchro('Mot de passe : lettres sans accents, chiffres et signes du clavier seulement.');
  if (mdp.length < MDP_MIN) throw new ErreurSynchro(MESSAGE_MDP_FAUX);
  let rep;
  try { rep = await appelerBrut('maj', {}, mdp); } catch (_) { throw new ErreurSynchro(MESSAGE_INJOIGNABLE); }
  if (rep && rep.code === 400 && /FDM/.test(String(rep.erreur || ''))) { modifierReglages(r => { r.mdp = mdp; delete r.refusMdp; }); return true; }
  if (rep && rep.code === 401) throw new ErreurSynchro(MESSAGE_MDP_FAUX);
  if (rep && (rep.code === 423 || rep.code === 429)) throw new ErreurSynchro(messageCode(rep));
  throw new ErreurSynchro(rep && rep.erreur ? `Le NAS a répondu : ${rep.erreur}.` : MESSAGE_INJOIGNABLE);
}

// ---------- v1.15 (C88) : Exporter / Importer / vérifier ----------
const ID_OK = /^[A-Za-z0-9_-]{1,64}$/;
/** Contrôles avant un échange ; renvoie le mot de passe à envoyer (null : NAS en version 1, sans mot de passe). */
async function preparer(mission, quoi) {
  const r = reglages();
  if (!cle(mission)) throw new ErreurSynchro(`Saisis un n° de FDM ou un nom de mission avant d'${quoi === 'Importer' ? 'importer' : 'exporter'} : rien n'est envoyé ni reçu.`);
  if (!trigrammeValide(r.tri)) throw new ErreurSynchro(`Tape ton trigramme (3 lettres) avant ${quoi}.`);
  const fdm = cle(mission);
  try {
    const et = await appeler('etat', {});
    if ((Number(et.version) || 1) < 2) return null;
    const mdp = String(r.mdp || '').trim(); // un en-tête HTTP perd les espaces du début et de la fin
    if (mdp && /[^\x20-\x7E]/.test(mdp)) throw new ErreurSynchro('Mot de passe : lettres sans accents, chiffres et signes du clavier seulement.');
    if (!mdp) throw new ErreurSynchro(`Tape le mot de passe de l'équipe (au moins ${MDP_MIN} caractères) et touche Valider avant ${quoi}.`);
    if (mdp.length < MDP_MIN) throw new ErreurSynchro(`Mot de passe trop court : au moins ${MDP_MIN} caractères (celui choisi pour l'équipe).`);
    return mdp;
  } catch (err) {
    modifierReglages(x => { x.echec[fdm] = err.message; });
    throw err;
  }
}
const lire = (fdm, tri, connus, mdp, delai = DELAI_MS) => appeler('maj', { fdm: cleNas(fdm), tri, envois: [], connus, revenir: null }, mdp, delai);
/** Dernier export d'une réponse du NAS : la version la plus récente (étapes supprimées comprises). */
function dernierExport(rep) {
  let d = null;
  for (const [id, et] of Object.entries((rep && rep.etapes) || {})) {
    if (!ID_OK.test(id) || !et || !et.dernier) continue;
    if (!d || Number(et.dernier.quand) > Number(d.quand)) d = { quand: Number(et.dernier.quand), tri: String(et.dernier.tri || '') };
  }
  return d;
}
/** Le NAS a-t-il changé depuis mon dernier export / import ? Renvoie {tri, quand} du plus récent changement, ou null. */
function changementDepuis(rep, x) {
  const connus = (x && x.connus) || {};
  let c = null;
  for (const [id, et] of Object.entries((rep && rep.etapes) || {})) {
    if (!ID_OK.test(id) || !et || !et.dernier) continue;
    const d = et.dernier, k = connus[id];
    const change = k === undefined ? !d.supprime : Number(d.n) !== Number(k);
    if (change && (!c || Number(d.quand) > c.quand)) c = { quand: Number(d.quand), tri: String(d.tri || '') };
  }
  return c;
}
/** État retenu après un export / import : n° connus de chaque étape, dernier export, signature de la mission. */
function retenir(mission, rep, signe, quoi) {
  const fdm = cle(mission), connus = {}, histo = {};
  for (const [id, et] of Object.entries((rep && rep.etapes) || {})) {
    if (!ID_OK.test(id) || !et || !et.dernier) continue;
    connus[id] = Number(et.dernier.n);
    histo[id] = Array.isArray(et.historique) ? et.historique : [];
  }
  modifierReglages(r => {
    (r.exp ??= {})[mission.id] = { fdm, connus, dernier: dernierExport(rep), signe, quoi };
    r.derniere[fdm] = Date.now();
    delete r.echec[fdm];
    r.histo[fdm] = histo;
    r.suppr = r.suppr.filter(x => x.fdm !== fdm);
    if (r.refus) delete r.refus[fdm];
  });
}

// ---------- v1.16 (C94) : copies et historique de la mission ----------
/** Garde les copies reçues ou envoyées : liste [{id, n, quand, tri, dj (texte JSON)}] ; purge au-delà de 7 jours. */
function garderCopies(fdm, liste, maintenant) {
  const c = lireJson(CLE_COPIES, {}), m = (c[fdm] ??= {});
  for (const x of liste) {
    if (!ID_OK.test(x.id) || typeof x.dj !== 'string' || !Number.isFinite(Number(x.n))) continue;
    (m[x.id] ??= {})[Number(x.n)] = { q: Number(x.quand) || 0, t: String(x.tri || ''), d: x.dj };
  }
  const limite = (Number(maintenant) || Date.now() / 1000) - SEPT_JOURS;
  for (const [f, mf] of Object.entries(c)) {
    for (const [id, vs] of Object.entries(mf || {})) {
      for (const [n, v] of Object.entries(vs || {})) if (!(Number(v.q) >= limite)) delete vs[n];
      if (!Object.keys(vs || {}).length) delete mf[id];
    }
    if (!Object.keys(mf || {}).length) delete c[f];
  }
  ecrireJson(CLE_COPIES, c);
}
/** Copies d'une réponse du NAS (étapes dont les données sont arrivées). */
const copiesDe = rep => Object.entries((rep && rep.etapes) || {}).filter(([, et]) => et && et.dernier && typeof et.donnees === 'string')
  .map(([id, et]) => ({ id, n: et.dernier.n, quand: et.dernier.quand, tri: et.dernier.tri, dj: et.donnees }));
const copie = (fdm, id, n) => ((lireJson(CLE_COPIES, {})[fdm] || {})[id] || {})[Number(n)] || null;
/** N° de l'étape (n° de vol) dans une copie, pour l'aperçu ; null si la copie n'est pas sur l'iPad. */
export function volCopie(fdm, id, n) {
  const c = copie(fdm, id, n);
  try { const d = c && JSON.parse(c.d); return d && d.vol ? String(d.vol) : null; } catch (_) { return null; }
}
/**
 * Historique de la MISSION (plus récent d'abord), reconstitué depuis l'historique de chaque étape gardé au dernier
 * échange : chaque export écrit toutes les étapes à la même heure ; la mission à l'heure T = pour chaque étape, sa
 * dernière version jusqu'à T, si elle n'est pas supprimée. dispo : cet iPad a la copie complète de chaque étape.
 */
export function historiqueMission(m) {
  const r = reglages(), h = (m && r.histo[cle(m)]) || {};
  const heures = new Map();
  for (const vs of Object.values(h)) for (const v of vs || []) if (!heures.has(Number(v.quand))) heures.set(Number(v.quand), String(v.tri || ''));
  const x = etatExport(m, r), actuelleOk = x && !nonExportee(m);
  return [...heures.entries()].sort((a, b) => b[0] - a[0]).map(([quand, tri]) => {
    const etapes = [];
    for (const [id, vs] of Object.entries(h)) {
      if (!ID_OK.test(id)) continue;
      const v = (vs || []).filter(y => Number(y.quand) <= quand).sort((a, b) => Number(b.n) - Number(a.n))[0];
      if (v && !v.supprime) etapes.push({ id, n: Number(v.n), pax: v.pax ?? null, dl: v.dl ?? null });
    }
    const dispo = etapes.length > 0 && etapes.every(e => !!copie(cle(m), e.id, e.n));
    const actuelle = !!actuelleOk && etapes.length > 0 && etapes.every(e => Number((x.connus || {})[e.id]) === e.n)
      && Object.entries(x.connus || {}).every(([id, n]) => etapes.some(e => e.id === id) || ((h[id] || []).find(y => Number(y.n) === Number(n)) || {}).supprime);
    return { quand, tri, etapes, dispo, actuelle };
  });
}
/**
 * « Reprendre cette version » : remplace la mission de l'iPad par la version choisie de l'historique (copies gardées
 * sur l'iPad), comme Importer, SANS aucun appel au NAS. confirmerPerte() si des modifications seraient perdues. La
 * mission est ensuite « non exportée » ; rien ne change sur le NAS avant Exporter.
 */
export async function reprendre({ mission, version, confirmerPerte = async () => false } = {}) {
  const fdm = cle(mission);
  const recues = [];
  let nom = null;
  for (const e of (version && version.etapes) || []) {
    const c = copie(fdm, e.id, e.n);
    let d = null;
    try { d = c && JSON.parse(c.d); } catch (_) { d = null; }
    if (!d || typeof d !== 'object' || Array.isArray(d)) throw new ErreurSynchro('Cette version n\'est pas sur cet iPad : seules les versions exportées, importées ou vues ici peuvent être reprises.');
    if (typeof d.nomMission === 'string' && nom === null) nom = d.nomMission;
    delete d.nomMission;
    recues.push({ id: e.id, d, c, n: e.n });
  }
  if (!recues.length) throw new ErreurSynchro('Version vide : rien à reprendre.');
  if (aPerdre(mission) && !(await confirmerPerte())) return { annule: true, etapes: [] };
  for (const e of etapesDeLaMission(mission)) Stock.supprimer(e.id);
  const maintenant = Date.now();
  for (const { id, d, c, n } of recues) {
    const e = { ...d, id, fdm, mission: mission.id };
    e.sync = { n, tri: c.t, quand: c.q, signe: signature(e) };
    e.modifie = maintenant;
    Stock.remplacer(e);
  }
  if (nom !== null && !parNom(fdm)) Missions.modifier(mission.id, m => { m.nom = nom; }); // v1.54 : par nom : le nom est la clé, il reste
  // « non exporté » jusqu'au prochain Exporter ; les n° connus du dernier échange restent (question de remplacement juste)
  modifierReglages(r => { const x = (r.exp || {})[mission.id]; if (x && x.fdm === fdm) x.signe = `reprise ${version.quand}`; });
  return { etapes: recues.map(x => x.id), nom };
}

/**
 * Exporter : envoie TOUTE la mission (elle devient la version du NAS pour cette FDM). Le NAS est lu d'abord : si
 * quelqu'un a exporté depuis mon dernier import / export, confirmer({tri, quand}) doit renvoyer true (sinon rien n'est
 * envoyé). resume(e) → {pax, dl} (historique). Renvoie { envoyees, supprimees, annule?, rien? }.
 */
export async function exporter({ mission, resume = () => ({}), confirmer = async () => false } = {}) {
  const mdp = await preparer(mission, 'Exporter');
  const r = reglages(), fdm = cle(mission), x = etatExport(mission, r);
  try {
    const lu = await lire(fdm, r.tri, {}, mdp);
    if (autreNom(fdm, lu)) throw new ErreurSynchro(MESSAGE_NOM_PRIS);
    const autre = changementDepuis(lu, x);
    if (autre && !(await confirmer(autre))) return { annule: true, envoyees: 0, supprimees: 0 };
    // chaque étape porte le n° de FDM de la mission (avant les signatures : sinon la mission paraîtrait changée)
    for (const e of etapesDeLaMission(mission)) if (e.fdm !== fdm) { e.fdm = fdm; Stock.remplacer(e); }
    const locales = etapesDeLaMission(mission), ids = new Set(locales.map(e => e.id));
    const signe = signatureMission(mission), signes = {};
    const envois = locales.map(e => {
      signes[e.id] = signature(e);
      let res = {};
      try { res = resume(e) || {}; } catch (_) { /* rien */ }
      const et = (lu.etapes || {})[e.id];
      return { id: e.id, base: et && et.dernier ? Number(et.dernier.n) : 0, donnees: { ...contenu(e), fdm, nomMission: mission.nom || '', ...(parNom(fdm) ? { partage: normaliserNom(fdm) } : {}) }, pax: res.pax ?? null, dl: res.dl ?? null };
    });
    let supprimees = 0;
    for (const [id, et] of Object.entries(lu.etapes || {})) {
      if (!ID_OK.test(id) || ids.has(id) || !et || !et.dernier || et.dernier.supprime) continue;
      envois.push({ id, base: Number(et.dernier.n), supprime: true }); supprimees++;
    }
    const connus = {};
    for (const [id, et] of Object.entries(lu.etapes || {})) if (et && et.dernier && !ids.has(id)) connus[id] = Number(et.dernier.n);
    const rep = await appeler('maj', { fdm: cleNas(fdm), tri: r.tri, envois, connus, revenir: null }, mdp);
    // n° de version reçus : chaque étape envoyée est « à jour » (signature au moment de l'envoi)
    for (const e of locales) {
      const et = (rep.etapes || {})[e.id];
      const loc = Stock.lire(e.id);
      if (!et || !et.dernier || !loc) continue;
      loc.sync = { n: Number(et.dernier.n), tri: et.dernier.tri, quand: et.dernier.quand, signe: signes[e.id] };
      Stock.remplacer(loc);
    }
    garderCopies(fdm, envois.filter(e => !e.supprime && rep.etapes && rep.etapes[e.id] && rep.etapes[e.id].dernier)
      .map(e => ({ id: e.id, n: rep.etapes[e.id].dernier.n, quand: rep.etapes[e.id].dernier.quand, tri: rep.etapes[e.id].dernier.tri, dj: JSON.stringify(e.donnees) })), rep.maintenant);
    retenir(mission, rep, signe, 'export');
    return { envoyees: locales.length, supprimees };
  } catch (err) {
    modifierReglages(y => { y.echec[fdm] = err.message; });
    throw err;
  }
}

/**
 * Importer : remplace toute la mission de l'iPad par la dernière version exportée de cette FDM (étapes, nom). Si la
 * mission a des modifications pas encore exportées, confirmerPerte() doit renvoyer true. Rien d'exporté : rien ne
 * change. Renvoie { etapes: [ids], nom, rien?, annule? }. lu : réponse du NAS déjà reçue (versionNas), pas d'autre appel.
 */
export async function importer({ mission, confirmerPerte = async () => false, lu = null } = {}) {
  const mdp = lu ? null : await preparer(mission, 'Importer');
  const r = reglages(), fdm = cle(mission);
  try {
    const rep = lu || await lire(fdm, r.tri, {}, mdp);
    if (autreNom(fdm, rep)) throw new ErreurSynchro(MESSAGE_NOM_PRIS);
    garderCopies(fdm, copiesDe(rep), rep.maintenant);
    const recues = [];
    let nom = null;
    for (const [id, et] of Object.entries(rep.etapes || {})) {
      if (!ID_OK.test(id) || !et || !et.dernier || et.dernier.supprime) continue;
      let d = null;
      try { d = JSON.parse(et.donnees); } catch (_) { d = null; }
      if (!d || typeof d !== 'object' || Array.isArray(d)) continue;
      if (typeof d.nomMission === 'string' && nom === null) nom = d.nomMission;
      delete d.nomMission; delete d.partage;
      recues.push({ id, d, v: et.dernier });
    }
    if (!recues.length) return { rien: true, etapes: [] };
    if (aPerdre(mission) && !(await confirmerPerte())) return { annule: true, etapes: [] };
    // la mission de l'iPad est remplacée entièrement
    for (const e of etapesDeLaMission(mission)) Stock.supprimer(e.id);
    const maintenant = Date.now();
    for (const { id, d, v } of recues) {
      const e = { ...d, id, fdm, mission: mission.id };
      e.sync = { n: Number(v.n), tri: v.tri, quand: v.quand, signe: signature(e) };
      e.modifie = maintenant;
      Stock.remplacer(e);
    }
    if (nom !== null && !parNom(fdm)) Missions.modifier(mission.id, m => { m.nom = nom; }); // v1.54 : par nom : le nom est la clé, il reste
    const m2 = Missions.lireMission(mission.id) || mission;
    retenir(m2, rep, signatureMission(m2), 'import');
    return { etapes: recues.map(x => x.id), nom };
  } catch (err) {
    modifierReglages(y => { y.echec[fdm] = err.message; });
    throw err;
  }
}

/** Vérification possible sans rien demander au pilote ? (FDM, trigramme, mot de passe enregistré et pas refusé, et un
 * premier export ou import de la mission déjà fait : sinon rien à surveiller, et aucune demande ne crée de dossier vide) */
export function verificationPossible(mission) {
  const r = reglages();
  return !!(cle(mission) && trigrammeValide(r.tri) && r.mdp && String(r.mdp).trim().length >= MDP_MIN && !r.refusMdp && etatExport(mission, r));
}
/**
 * C79 / C88 : vérification légère (lecture seule : demande « maj » sans envoi, le NAS n'écrit rien). Renvoie {tri, quand}
 * si quelqu'un a exporté depuis mon dernier export / import (et que le pilote ne l'a pas déjà écarté), sinon null.
 * Rien ne change sur l'iPad.
 */
export async function verifier(mission) {
  if (!verificationPossible(mission)) return null;
  const r = reglages(), x = etatExport(mission, r), fdm = cle(mission);
  const rep = await lire(fdm, r.tri, x.connus || {}, String(r.mdp).trim());
  if (autreNom(fdm, rep)) return null; // v1.28 : autre nom sur la même clé : rien à signaler
  // v1.16 (C94) : dans la MÊME réponse, le NAS envoie les données des étapes changées depuis mes n° connus : l'iPad en
  // garde une copie en silence (rien n'est appliqué, rien n'est écrit sur le NAS) et met l'historique à jour
  garderCopies(fdm, copiesDe(rep), rep.maintenant);
  { const histo = {}; for (const [id, et] of Object.entries(rep.etapes || {})) if (ID_OK.test(id) && et && Array.isArray(et.historique)) histo[id] = et.historique;
    modifierReglages(y => { y.histo[fdm] = histo; }); }
  const c = changementDepuis(rep, x);
  if (!c || Number((r.vu || {})[fdm] || 0) >= c.quand) return null;
  return c;
}
/** Croix du bandeau : cette version n'est plus signalée (une plus récente le sera). */
export const ecarter = (fdm, quand) => modifierReglages(r => { (r.vu ??= {})[fdm] = Math.max(Number((r.vu || {})[fdm] || 0), Number(quand) || 0); });
/**
 * v1.50 (C184) : ouvert depuis la Fiche : le NAS a-t-il une version de cette FDM ? Un seul appel, en LECTURE (« maj » sans
 * envoi, comme Importer), 4 s au plus ; rien ne change sur l'appareil. mission : celle de l'appareil (null : aucune).
 * Renvoie { raison } (pas lu), { vide: true } (rien d'exporté) ou { rep, version: {tri, quand}, plusRecente }.
 */
export const DELAI_COURT_MS = 4000;
export async function versionNas(fdm, mission = null) {
  const r = reglages(), mdp = String(r.mdp || '').trim();
  if (mdp.length < MDP_MIN || /[^\x20-\x7E]/.test(mdp)) return { raison: 'mot de passe de l\'équipe à taper une fois (menu ☰)' };
  if (r.refusMdp) return { raison: 'mot de passe de l\'équipe refusé (menu ☰)' };
  if (!trigrammeValide(r.tri)) return { raison: 'trigramme à taper une fois (menu ☰)' };
  if (navigator.onLine === false) return { raison: 'pas de réseau' };
  let rep;
  try { rep = await lire(fdm, r.tri, {}, mdp, DELAI_COURT_MS); } catch (err) {
    return { raison: err.code === 401 || err.code === 423 ? 'mot de passe de l\'équipe refusé (menu ☰)' : 'il ne répond pas' };
  }
  if (!Object.entries(rep.etapes || {}).some(([id, et]) => ID_OK.test(id) && et && et.dernier && !et.dernier.supprime)) return { vide: true };
  const c = mission && changementDepuis(rep, etatExport(mission, r));
  return { rep, version: dernierExport(rep), plusRecente: !!c && Number((r.vu || {})[fdm] || 0) < c.quand };
}
