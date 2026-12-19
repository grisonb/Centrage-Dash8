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
import * as Stock from './stockage.js';
import { missionDe } from './missions.js';

export const ADRESSE_NAS = 'https://grisonb.synology.me/carnet-api';
export const MDP_MIN = 10;
export const EN_TETE_MDP = 'X-Centrage-Mdp';
const CLE = 'centrage-dash8.synchro';
export const DELAI_MS = 15000;
export const MESSAGE_NAS = 'Le NAS ne répond pas, réessaie plus tard.';

export class ErreurSynchro extends Error {}

const lireJson = (k, def) => { try { return JSON.parse(localStorage.getItem(k) || '') || def; } catch (_) { return def; } };
const ecrireJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* plein */ } };

// ---------- réglages et état (sur l'iPad) ----------
// { tri, fdm, mdp, derniere: {fdm: ms}, echec: {fdm: message}, histo: {fdm: {id: [versions]}}, suppr: [{fdm, id, n}] }
// (« adresse », tapée en 1.8, peut rester dans les réglages : elle n'est plus lue)
export const reglages = () => ({ tri: '', fdm: '', mdp: '', derniere: {}, echec: {}, histo: {}, suppr: [], ...lireJson(CLE, {}) });
function modifierReglages(f) { const r = reglages(); f(r); ecrireJson(CLE, r); return r; }
export const changerReglage = (k, v) => modifierReglages(r => { r[k] = v; });
export const trigrammeValide = t => /^[A-Z]{3}$/.test(t || '');
export const fdmValide = f => /^\d{3}\/\d{4}$/.test(f || '');
/** « Oublier sur cet iPad » : efface le mot de passe gardé. */
export const oublierMdp = () => modifierReglages(r => { delete r.mdp; });

// ---------- contenu d'une étape et modifications locales ----------
const HORS = new Set(['modifie', 'sync', 'mission']); // métadonnées : pas du contenu (la mission est propre à cet iPad)
const stable = v => (Array.isArray(v) ? `[${v.map(stable).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`
    : JSON.stringify(v === undefined ? null : v));
const contenu = e => { const c = {}; for (const k of Object.keys(e)) if (!HORS.has(k)) c[k] = e[k]; return c; };
export function signature(e) {
  const t = stable(contenu(e));
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = (Math.imul(h, 33) ^ t.charCodeAt(i)) >>> 0;
  return `${h.toString(36)}.${t.length}`;
}
/** Vrai si l'étape a des modifications pas encore envoyées (ou n'a jamais été envoyée). */
export const modifiee = e => !e.sync || e.sync.signe !== signature(e);
/** Étapes de la mission (sur cet iPad) rattachées à son n° de FDM. */
export const etapesMission = m => (m && m.fdm ? Stock.tous().filter(e => e.fdm === m.fdm && missionDe(e) === m.id) : []);
export const MESSAGE_SANS_FDM = 'Saisis un n° de FDM pour synchroniser';
/** Étape vide (écran ouvert au démarrage, rien de tapé) : jamais envoyée tant qu'elle reste vide. */
export const estVide = e => !e.trajet && !e.vol && !e.equipage && !(e.carbu && (e.carbu.dl || e.carbu.etape))
  && !Object.values(e.charges || {}).some(c => Object.values(c || {}).some(v => Number(v)));
const aEnvoyer = e => modifiee(e) && !(estVide(e) && !e.sync);

/** Pastille du bouton ☰ (mission ouverte m) : null (pas de FDM), 'rouge' (NAS injoignable / dernière MAJ en échec), 'orange', 'vert'. */
export function etatSynchro(m) {
  const r = reglages(), f = m && m.fdm;
  if (!fdmValide(f)) return null;
  if (r.echec[f]) return 'rouge';
  if (etapesMission(m).some(aEnvoyer) || r.suppr.some(x => x.fdm === f)) return 'orange';
  return r.derniere[f] ? 'vert' : 'orange';
}
/** Mission supprimée de l'iPad : on oublie son état de synchro (rien n'est envoyé au NAS). */
export function oublierMission(fdm) {
  if (fdm) modifierReglages(r => { delete r.derniere[fdm]; delete r.echec[fdm]; delete r.histo[fdm]; r.suppr = r.suppr.filter(x => x.fdm !== fdm); });
}

/** Centrage supprimé de la liste : la suppression partira au prochain MAJ (s'il a déjà été envoyé). */
export function noterSuppression(e) {
  if (e && e.fdm && e.sync && e.sync.n) modifierReglages(r => { r.suppr = r.suppr.filter(x => x.id !== e.id).concat([{ fdm: e.fdm, id: e.id, n: e.sync.n }]); });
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
async function appeler(action, corps, mdp = null) {
  const rep = await appelerBrut(action, corps, mdp);
  if (!rep || rep.code !== 200) throw new ErreurSynchro(messageCode(rep));
  return rep;
}
// réponse du NAS telle quelle (code dans le JSON) ; seule une absence de réponse lève une erreur
async function appelerBrut(action, corps, mdp = null) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const t = setTimeout(() => ctl && ctl.abort(), DELAI_MS);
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
  if (rep && rep.code === 400 && /FDM/.test(String(rep.erreur || ''))) { changerReglage('mdp', mdp); return true; }
  if (rep && rep.code === 401) throw new ErreurSynchro(MESSAGE_MDP_FAUX);
  if (rep && (rep.code === 423 || rep.code === 429)) throw new ErreurSynchro(messageCode(rep));
  throw new ErreurSynchro(rep && rep.erreur ? `Le NAS a répondu : ${rep.erreur}.` : MESSAGE_INJOIGNABLE);
}

/**
 * MAJ : envoie les étapes modifiées de la mission (et les suppressions), puis applique ce que le NAS renvoie.
 * resume(e) → { pax, dl } (pour l'historique). revenir : { id, n } (« Revenir » à une version de l'historique).
 * Renvoie { envoyees, recues, supprimees, ecrasees: [{id, tri, quand}] } ; lève ErreurSynchro (message pour le pilote).
 */
export async function maj({ mission, resume = () => ({}), revenir = null } = {}) {
  const r = reglages();
  if (!mission || !fdmValide(mission.fdm)) throw new ErreurSynchro(MESSAGE_SANS_FDM + '.');
  if (!trigrammeValide(r.tri)) throw new ErreurSynchro('Tape ton trigramme (3 lettres) avant MAJ.');
  const fdm = mission.fdm;
  // version du NAS (sans données) : v1 sans mot de passe, v2 avec
  let mdp = null;
  try {
    const et = await appeler('etat', {});
    if ((Number(et.version) || 1) >= 2) {
      mdp = String(r.mdp || '').trim(); // un en-tête HTTP perd les espaces du début et de la fin
      if (mdp && /[^\x20-\x7E]/.test(mdp)) throw new ErreurSynchro('Mot de passe : lettres sans accents, chiffres et signes du clavier seulement.');
      if (!mdp) throw new ErreurSynchro(`Tape le mot de passe de l'équipe (au moins ${MDP_MIN} caractères) et touche Valider avant MAJ.`);
      if (mdp.length < MDP_MIN) throw new ErreurSynchro(`Mot de passe trop court : au moins ${MDP_MIN} caractères (celui choisi pour l'équipe).`);
    }
  } catch (err) {
    modifierReglages(x => { x.echec[fdm] = err.message; });
    throw err;
  }
  const locales = etapesMission(mission);
  const envoyees = locales.filter(aEnvoyer);
  const signeEnvoi = {}; // signature au moment de l'envoi : ce qui change PENDANT la MAJ reste « à envoyer »
  const envois = envoyees.map(e => {
    signeEnvoi[e.id] = signature(e);
    const d = contenu(e);
    let res = {};
    try { res = resume(e) || {}; } catch (_) { /* rien */ }
    return { id: e.id, base: (e.sync && e.sync.n) || 0, donnees: d, pax: res.pax ?? null, dl: res.dl ?? null };
  });
  const suppr = r.suppr.filter(x => x.fdm === fdm);
  for (const s of suppr) envois.push({ id: s.id, base: s.n || 0, supprime: true });
  const connus = {};
  for (const e of locales) connus[e.id] = (e.sync && e.sync.n) || 0;
  let rep;
  try {
    rep = await appeler('maj', { fdm, tri: r.tri, envois, connus, revenir }, mdp);
  } catch (err) {
    modifierReglages(x => { x.echec[fdm] = err.message; });
    throw err;
  }
  const bilan = { envoyees: envois.length, recues: 0, supprimees: 0, ecrasees: [] };
  const histo = {};
  for (const [id, et] of Object.entries(rep.etapes || {})) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || !et || !et.dernier) continue;
    histo[id] = Array.isArray(et.historique) ? et.historique : [];
    const d = et.dernier, loc = Stock.lire(id);
    if (loc && missionDe(loc) !== mission.id) continue; // étape d'une autre mission de cet iPad : jamais touchée
    const meta = { n: d.n, tri: d.tri, quand: d.quand };
    // modifications locales faites pendant la MAJ (ou jamais envoyées) : jamais écrasées
    const intacte = !loc || signature(loc) === (signeEnvoi[id] ?? (loc.sync && loc.sync.signe));
    if (et.ecrase) bilan.ecrasees.push({ id, tri: et.ecrase.tri, quand: et.ecrase.quand });
    if (d.supprime) {
      if (loc && intacte) { Stock.supprimer(id); bilan.supprimees++; }
      continue;
    }
    let donnees = null; // texte JSON de l'étape (gardé tel quel par le NAS)
    if (typeof et.donnees === 'string') { try { donnees = JSON.parse(et.donnees); } catch (_) { donnees = null; } }
    if (donnees && typeof donnees === 'object' && !Array.isArray(donnees)) {
      if (!intacte) continue;
      const e = { ...donnees, id, fdm, mission: mission.id };
      e.sync = { ...meta, signe: signature(e) };
      Stock.remplacer(e); bilan.recues++;
    } else if (loc) {
      loc.sync = { ...meta, signe: signeEnvoi[id] ?? (loc.sync && loc.sync.signe) ?? signature(loc) };
      Stock.remplacer(loc);
    }
  }
  modifierReglages(x => {
    x.derniere[fdm] = Date.now();
    delete x.echec[fdm];
    x.histo[fdm] = histo;
    x.suppr = x.suppr.filter(s => !(s.fdm === fdm && suppr.some(t => t.id === s.id)));
  });
  return bilan;
}
