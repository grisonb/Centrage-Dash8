// v1.13 (C69) : plusieurs MISSIONS sur l'iPad. Une mission = ses étapes (centrages) + son n° de FDM (facultatif) + son nom.
// - Les étapes restent rangées comme avant (stockage.js) ; chaque étape porte le champ « mission » (identifiant).
// - Passage en 1.13 : tout ce qui était sur l'iPad devient UNE mission, d'identifiant fixe ANCIENNE. Les étapes ne sont
//   PAS réécrites : une étape sans champ « mission » appartient à cette mission. La conversion écrit seulement la liste
//   des missions, après une copie des anciennes données (effacée une fois la conversion vérifiée). Si quelque chose
//   échoue, rien n'est effacé et l'appli continue avec les anciennes données (mission gardée en mémoire seulement).
// - Rien ne s'efface tout seul : seule la suppression manuelle d'une mission efface ses étapes (sur cet iPad seulement).
import * as Stock from './stockage.js';

const CLE = 'centrage-dash8.missions';
const CLE_COPIE = 'centrage-dash8.copie-avant-1.13';
const CLE_REGLAGES = 'centrage-dash8.synchro';
export const ANCIENNE = 'anciennes';
const p2 = n => String(n).padStart(2, '0');
const jjmm = date => { const m = /^(\d{1,2})\/(\d{1,2})/.exec(date || ''); return m ? `${p2(m[1])}/${p2(m[2])}` : ''; };
export const nomParDefaut = date => `Mission du ${jjmm(date) || jjmm(aujourdhuiCourt())}`;
function aujourdhuiCourt() { const d = new Date(); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`; }
export const nouvelIdMission = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

let liste = null;       // missions : [{ id, nom, fdm, cree }]
let enMemoire = false;  // conversion pas encore écrite (échec) : liste gardée en mémoire seulement
export const etatConversion = { faite: false, echec: null };

// ---------- clé de partage (v1.28, C145 ; v1.54, C194) ----------
export const NOM_MAX = 30;
export const fdmValide = f => /^\d{3}\/\d{4}$/.test(f || '');
export const normaliserNom = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const nomPartageValide = t => { const n = normaliserNom(t); return n.length > 0 && n.length <= NOM_MAX && /^[a-z0-9 -]+$/.test(n) && /[a-z]/.test(n); };
/** v1.54 (C194) : clé de partage d'une mission : son n° de FDM s'il est rempli (le nom n'est alors qu'une étiquette) ;
 *  sinon son Nom Mission, s'il peut servir de clé (« Mission du 21/12 », nom donné par l'appli, ne le peut pas) ; sinon ''. */
export const cle = m => (!m ? '' : fdmValide(m.fdm) ? m.fdm : nomPartageValide(m.nom) ? m.nom.trim() : '');
/** v1.28 à 1.53 : le nom de partage était rangé à la place du n° de FDM : il devient le Nom Mission (même clé, rien n'est
 *  perdu sur le NAS) ; l'ancien nom affiché est gardé dans nomAvant. */
export const ranger = m => (m && m.fdm && !fdmValide(m.fdm) ? { ...m, nom: m.fdm, fdm: '', nomAvant: m.nom || '' } : m);
const lire = () => { try { const t = JSON.parse(localStorage.getItem(CLE)); return Array.isArray(t) ? t.map(ranger) : null; } catch (_) { return null; } };
function ecrire() {
  try { localStorage.setItem(CLE, JSON.stringify(liste)); enMemoire = false; return true; } catch (_) { enMemoire = true; return false; }
}

/** Mission d'une étape (une étape d'avant la 1.13 n'a pas de champ « mission »). */
export const missionDe = e => (e && e.mission) || ANCIENNE;

/** Démarrage : lit la liste des missions ; la crée (conversion 1.12 → 1.13) si elle n'existe pas encore. */
export function demarrer() {
  liste = lire();
  if (liste) return liste;
  const etapes = Stock.tous();
  let fdm = '';
  try { const f = (JSON.parse(localStorage.getItem(CLE_REGLAGES) || '{}') || {}).fdm; if (/^\d{3}\/\d{4}$/.test(f || '')) fdm = f; } catch (_) { /* rien */ }
  const premiere = [...etapes].sort((a, b) => (a.cree || 0) - (b.cree || 0))[0];
  const m = { id: ANCIENNE, nom: fdm ? '' : nomParDefaut(premiere && premiere.date), fdm, cree: (premiere && premiere.cree) || Date.now() };
  liste = [m];
  const brut = localStorage.getItem('centrage-dash8.centrages');
  try {
    // 1. copie des anciennes données ; 2. liste des missions ; 3. vérification ; 4. copie effacée
    if (brut !== null) localStorage.setItem(CLE_COPIE, JSON.stringify({ centrages: brut, courant: localStorage.getItem('centrage-dash8.courant') }));
    localStorage.setItem(CLE, JSON.stringify(liste));
    const relu = lire(), apres = localStorage.getItem('centrage-dash8.centrages');
    if (!relu || relu.length !== 1 || relu[0].id !== ANCIENNE || relu[0].fdm !== fdm || apres !== brut) throw new Error('vérification');
    localStorage.removeItem(CLE_COPIE);
    etatConversion.faite = true;
  } catch (err) {
    // échec : anciennes données remises telles quelles si besoin, liste des missions gardée en mémoire
    try {
      const c = JSON.parse(localStorage.getItem(CLE_COPIE) || 'null');
      if (c && localStorage.getItem('centrage-dash8.centrages') !== c.centrages) localStorage.setItem('centrage-dash8.centrages', c.centrages);
      localStorage.removeItem(CLE); // la conversion sera refaite au prochain démarrage
    } catch (_) { /* rien : les anciennes données n'ont pas été touchées */ }
    enMemoire = true; etatConversion.echec = err.message || String(err);
  }
  return liste;
}

/** v1.45 (C179) : liste relue dans la mémoire de l'appareil (l'appli ouverte à côté a pu la changer). */
export function relire() { const t = lire(); if (t && !enMemoire) liste = t; }
export const toutes = () => (liste || demarrer()).slice();
export const lireMission = id => (liste || demarrer()).find(m => m.id === id) || null;
/** Étapes d'une mission. */
export const etapesDe = id => Stock.tous().filter(e => missionDe(e) === id);
/** Nom affiché : « FDM 023/2026 » si un n° de FDM est saisi, sinon le nom tapé. */
export const nomAffiche = m => (!m ? '' : fdmValide(m.fdm) ? `FDM ${m.fdm}` : m.nom || 'Mission sans nom');
/** Mission qui a déjà cette clé de partage, n° de FDM ou nom (sauf « sauf ») ; majuscules, accents, espaces en trop ignorés. */
const memeCle = f => (fdmValide(f) ? f : normaliserNom(f));
export const avecFdm = (fdm, sauf = null) => (fdm ? (liste || demarrer()).find(m => cle(m) && memeCle(cle(m)) === memeCle(fdm) && m.id !== sauf) || null : null);

/** Dernière modification : la plus récente de ses étapes (ou sa création). */
export function derniereModif(m, etapes = etapesDe(m.id)) {
  return Math.max(m.cree || 0, m.modifie || 0, ...etapes.map(e => e.modifie || 0));
}

export function creer({ nom = '', fdm = '' }) {
  if (liste) relire(); // v1.45 : deux fenêtres ouvertes : ne jamais effacer une mission créée dans l'autre
  const m = { id: nouvelIdMission(), nom: String(nom || '').trim(), fdm: fdm || '', cree: Date.now() };
  (liste || demarrer()).push(m); ecrire();
  return m;
}
export function modifier(id, f) {
  if (liste) relire();
  const m = lireMission(id);
  if (!m) return null;
  f(m); m.modifie = Date.now(); ecrire();
  return m;
}
/** Supprime la mission et ses étapes (sur cet iPad seulement : rien n'est envoyé au NAS). */
export function supprimer(id) {
  if (liste) relire();
  for (const e of etapesDe(id)) Stock.supprimer(e.id);
  liste = (liste || demarrer()).filter(m => m.id !== id); ecrire();
}
export const memoireSeulement = () => enMemoire;
