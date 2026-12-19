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

export class ErreurSynchro extends Error { constructor(m, code = null) { super(m); this.code = code; } }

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
export const oublierMdp = () => modifierReglages(r => { delete r.mdp; delete r.refusMdp; });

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
  if (etapesMission(m).some(aEnvoyer) || r.suppr.some(x => x.fdm === f) || Object.keys(refusDe(r, f)).length) return 'orange';
  return r.derniere[f] ? 'vert' : 'orange';
}
/** Mission supprimée de l'iPad : on oublie son état de synchro (rien n'est envoyé au NAS). */
export function oublierMission(fdm) {
  if (fdm) modifierReglages(r => { delete r.derniere[fdm]; delete r.echec[fdm]; delete r.histo[fdm]; if (r.refus) delete r.refus[fdm]; r.suppr = r.suppr.filter(x => x.fdm !== fdm); });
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
  if (!rep || rep.code !== 200) {
    // v1.14 : mot de passe refusé (faux ou adresse bloquée) → noté : plus aucune vérification automatique tant qu'il
    // n'est pas revalidé, et la section « MOT DE PASSE » du menu s'ouvre d'office
    if (rep && (rep.code === 401 || rep.code === 423)) modifierReglages(r => { r.refusMdp = true; });
    throw new ErreurSynchro(messageCode(rep), rep ? rep.code : null);
  }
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
  if (rep && rep.code === 400 && /FDM/.test(String(rep.erreur || ''))) { modifierReglages(r => { r.mdp = mdp; delete r.refusMdp; }); return true; }
  if (rep && rep.code === 401) throw new ErreurSynchro(MESSAGE_MDP_FAUX);
  if (rep && (rep.code === 423 || rep.code === 429)) throw new ErreurSynchro(messageCode(rep));
  throw new ErreurSynchro(rep && rep.erreur ? `Le NAS a répondu : ${rep.erreur}.` : MESSAGE_INJOIGNABLE);
}

/**
 * MAJ : envoie les étapes modifiées de la mission (et les suppressions), puis applique ce que le NAS renvoie.
 * resume(e) → { pax, dl } (pour l'historique). revenir : { id, n } (« Revenir » à une version de l'historique).
 * Renvoie { envoyees, recues, supprimees, ecrasees: [{id, tri, quand}] } ; lève ErreurSynchro (message pour le pilote).
 */
// v1.14 (C79, C80) : « refus » = versions d'un autre iPad que le pilote a refusées (bouton « Refuser » du bandeau) :
// r.refus[fdm][id] = n de la version refusée. L'étape refusée partira à la prochaine MAJ (même sans modification), et
// sa version deviendra la dernière ; seule une version ENCORE plus récente est de nouveau signalée.
const refusDe = (r, fdm) => (r.refus && r.refus[fdm]) || {};
/** Versions du NAS plus récentes que la mienne, faites par un autre trigramme et pas déjà refusées. */
function nouveautes(rep, mission, r) {
  const t = [], ref = refusDe(r, mission.fdm);
  for (const [id, et] of Object.entries((rep && rep.etapes) || {})) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || !et || !et.dernier) continue;
    const d = et.dernier, loc = Stock.lire(id);
    if (loc && missionDe(loc) !== mission.id) continue;
    const connu = (loc && loc.sync && loc.sync.n) || 0;
    if (!(Number(d.n) > connu) || d.tri === r.tri || (ref[id] && ref[id] >= d.n)) continue;
    if (!loc && d.supprime) continue; // étape que je n'ai pas et qui est supprimée : rien à signaler
    let vol = null;
    if (typeof et.donnees === 'string') { try { vol = JSON.parse(et.donnees).vol ?? null; } catch (_) { /* rien */ } }
    t.push({ id, n: d.n, tri: d.tri, quand: d.quand, pax: d.pax ?? null, dl: d.dl ?? null, supprime: !!d.supprime, vol, locale: !!loc });
  }
  return t.sort((a, b) => String(b.quand).localeCompare(String(a.quand)));
}
/** Peut-on vérifier le NAS sans rien demander au pilote ? (FDM, trigramme, mot de passe enregistré et pas refusé) */
export function verificationPossible(mission) {
  const r = reglages();
  // … et une première MAJ déjà faite pour cette mission (sinon la mission n'est pas encore sur le NAS : rien à
  // surveiller, et aucune demande ne crée de dossier vide sur le NAS)
  return !!(mission && fdmValide(mission.fdm) && trigrammeValide(r.tri) && r.mdp && String(r.mdp).trim().length >= MDP_MIN && !r.refusMdp && r.derniere[mission.fdm]);
}
/**
 * v1.14 (C79) : vérification légère (lecture seule) : une demande « maj » SANS envoi et sans « revenir » : le NAS
 * n'écrit rien (centrage-sync.php v2 n'écrit le fichier de la mission que s'il y a des envois ou un « revenir »).
 * Seulement avec le mot de passe enregistré, jamais après un refus. Rien n'est changé sur l'iPad.
 * Renvoie la liste des versions plus récentes faites par un autre iPad (vide si rien de nouveau).
 */
export async function verifier(mission) {
  if (!verificationPossible(mission)) return [];
  const r = reglages(), connus = {};
  for (const e of etapesMission(mission)) connus[e.id] = (e.sync && e.sync.n) || 0;
  const rep = await appeler('maj', { fdm: mission.fdm, tri: r.tri, envois: [], connus, revenir: null }, String(r.mdp).trim());
  return nouveautes(rep, mission, reglages());
}
/** « Refuser » : ces versions de l'autre iPad ne sont plus signalées ; mes étapes partiront à la prochaine MAJ. */
export function refuser(fdm, liste) {
  modifierReglages(r => { r.refus ??= {}; const x = (r.refus[fdm] ??= {}); for (const v of liste) x[v.id] = Math.max(x[v.id] || 0, v.n); });
}
export const refusees = fdm => refusDe(reglages(), fdm);

// v1.14 (C80) : versions GARDÉES sur cet iPad (jamais envoyées) : ma version d'une étape quand je choisis « Récupérer la
// sienne ». Elle n'est pas envoyée au NAS (sinon la dernière version du NAS porterait mon trigramme et l'autre iPad
// recevrait « modifié par » moi) ; elle reste récupérable dans l'Historique de l'étape (bouton « Reprendre »).
const CLE_GARDEES = 'centrage-dash8.gardees';
const lireGardees = () => { try { return JSON.parse(localStorage.getItem(CLE_GARDEES) || '{}') || {}; } catch (_) { return {}; } };
function garder(e, res) {
  const g = lireGardees();
  g[e.id] = [{ quand: Date.now(), pax: res.pax ?? null, dl: res.dl ?? null, donnees: contenu(e) }, ...(g[e.id] || [])].slice(0, 5);
  localStorage.setItem(CLE_GARDEES, JSON.stringify(g));
}
/** Versions gardées sur cet iPad pour une étape (la plus récente d'abord). */
export const gardees = id => lireGardees()[id] || [];
/** Retire la version gardée n° i (après « Reprendre »). */
export function oublierGardee(id, i) {
  const g = lireGardees(); if (!g[id]) return;
  g[id].splice(i, 1); if (!g[id].length) delete g[id];
  localStorage.setItem(CLE_GARDEES, JSON.stringify(g));
}

/**
 * MAJ. v1.14 (C80) : s'il y a quelque chose à envoyer, le NAS est d'abord lu (sans rien envoyer) ; si une étape que
 * j'envoie a, sur le NAS, une version plus récente que celle que j'ai reçue ou envoyée en dernier, faite par un AUTRE
 * iPad, « decider(conflits) » est appelée : 'mienne' (ma version part et devient la dernière), 'sienne' (sa version,
 * lue sur le NAS, remplace la mienne sur l'iPad ; la mienne n'est PAS envoyée, elle est gardée sur cet iPad : la
 * dernière version du NAS reste la sienne, avec son trigramme) ou 'annuler'.
 */
export async function maj({ mission, resume = () => ({}), revenir = null, decider = null } = {}) {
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
  const ref = refusDe(r, fdm);
  const envoyees = locales.filter(e => aEnvoyer(e) || (ref[e.id] && !estVide(e)));
  const suppr = r.suppr.filter(x => x.fdm === fdm);
  const connus = {};
  for (const e of locales) connus[e.id] = (e.sync && e.sync.n) || 0;
  let rep, recuperees = 0;
  try {
    // C80 : lecture d'abord (seulement s'il y a des étapes à envoyer)
    if (decider && envoyees.length && !revenir) {
      const lu = await appeler('maj', { fdm, tri: r.tri, envois: [], connus, revenir: null }, mdp);
      const ids = new Set(envoyees.map(e => e.id));
      const conflits = nouveautes(lu, mission, r).filter(v => ids.has(v.id));
      if (conflits.length) {
        const choix = await decider(conflits);
        if (choix !== 'mienne' && choix !== 'sienne') return { annulee: true };
        if (choix === 'sienne') {
          for (const v of conflits) {
            const loc = Stock.lire(v.id);
            if (!loc) continue;
            let res = {};
            try { res = resume(loc) || {}; } catch (_) { /* rien */ }
            garder(loc, res); // ma version : gardée sur cet iPad seulement
            const et = lu.etapes[v.id];
            if (v.supprime) Stock.supprimer(v.id);
            else {
              let d = null;
              try { d = JSON.parse(et.donnees); } catch (_) { d = null; }
              if (!d || typeof d !== 'object') continue; // pas de contenu lisible : rien n'est touché
              const e = { ...d, id: v.id, fdm, mission: mission.id };
              e.sync = { n: v.n, tri: v.tri, quand: v.quand, signe: signature(e) };
              Stock.remplacer(e);
            }
            connus[v.id] = v.n;
            recuperees++;
          }
          const ids2 = new Set(conflits.map(v => v.id));
          for (let i = envoyees.length - 1; i >= 0; i--) if (ids2.has(envoyees[i].id)) envoyees.splice(i, 1);
          modifierReglages(x => { if (x.refus && x.refus[fdm]) for (const v of conflits) delete x.refus[fdm][v.id]; });
        }
      }
    }
    const signeEnvoi = {}; // signature au moment de l'envoi : ce qui change PENDANT la MAJ reste « à envoyer »
    const envois = envoyees.map(e => {
      signeEnvoi[e.id] = signature(e);
      let res = {};
      try { res = resume(e) || {}; } catch (_) { /* rien */ }
      return { id: e.id, base: (e.sync && e.sync.n) || 0, donnees: contenu(e), pax: res.pax ?? null, dl: res.dl ?? null };
    });
    for (const s of suppr) envois.push({ id: s.id, base: s.n || 0, supprime: true });
    rep = await appeler('maj', { fdm, tri: r.tri, envois, connus, revenir }, mdp);
    const bilan = { envoyees: envois.length, recues: recuperees, supprimees: 0, ecrasees: [], recuperees };
    const histo = traiter(rep, mission, signeEnvoi, bilan);
    modifierReglages(x => {
      x.derniere[fdm] = Date.now();
      delete x.echec[fdm];
      x.histo[fdm] = histo;
      x.suppr = x.suppr.filter(s => !(s.fdm === fdm && suppr.some(t => t.id === s.id)));
      if (x.refus && x.refus[fdm]) { for (const e of envoyees) delete x.refus[fdm][e.id]; if (!Object.keys(x.refus[fdm]).length) delete x.refus[fdm]; }
    });
    return bilan;
  } catch (err) {
    modifierReglages(x => { x.echec[fdm] = err.message; });
    throw err;
  }
}
/** Applique sur l'iPad la réponse du NAS à une MAJ ; renvoie l'historique de chaque étape. */
function traiter(rep, mission, signeEnvoi, bilan) {
  const histo = {}, fdm = mission.fdm;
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
  return histo;
}
