// v1.25 (C131) : la mission se sauvegarde sur l'iPad « comme un document ».
// - Les étapes restent enregistrées EN CONTINU comme avant (stockage.js) : c'est le BROUILLON ; rien n'est perdu si
//   l'appli se ferme.
// - « Sauvegarde Mission » (1.25 : « Sauvegarde Locale Mission ») garde une copie de la mission (nom, n° de FDM, étapes) : la DERNIÈRE SAUVEGARDE.
// - « non sauvegardé » : le brouillon diffère de la dernière sauvegarde (contenu des étapes, nom, n° de FDM ; les dates
//   d'enregistrement et l'état de synchro ne comptent pas).
// - « Ne pas sauvegarder » : le brouillon revient à la dernière sauvegarde.
// - Passage en 1.25 : chaque mission déjà sur l'iPad est gardée telle quelle et devient sa propre sauvegarde.
// - v1.27 (C138, C140) : seuls « Sauvegarde Mission » (et Exporter, qui sauvegarde d'abord), l'import et la création
//   d'une mission écrivent une sauvegarde ; « Renommer » (Charger Mission) n'en change que le nom ; seule la suppression
//   depuis Charger Mission l'efface. Chaque mission a sa propre sauvegarde.
import * as Stock from './stockage.js';
import * as Missions from './missions.js';

const CLE = 'centrage-dash8.sauvegardes'; // { [id de mission]: { quand, mission: { nom, fdm }, etapes: [ … ] } }

const lireTout = () => {
  try { const t = JSON.parse(localStorage.getItem(CLE)); if (!t || typeof t !== 'object' || Array.isArray(t)) return {}; for (const s of Object.values(t)) if (s && s.mission) s.mission = Missions.ranger(s.mission); return t; } catch (_) { return {}; }
};
const ecrireTout = t => localStorage.setItem(CLE, JSON.stringify(t)); // mémoire pleine : lève une erreur (rien d'effacé)
const copie = x => JSON.parse(JSON.stringify(x));
// Contenu d'une étape pour la comparaison : sans dates, synchro ni mission ; clés dans l'ordre ; cases vides ({}) ignorées
// (l'écran en ajoute en s'affichant, par exemple « bagages : {} », sans rien changer au contenu)
const HORS = new Set(['modifie', 'modifVersion', 'sync', 'mission']);
const vide = x => x && typeof x === 'object' && !Array.isArray(x) && !Object.keys(x).length;
function net(v, racine = false) {
  if (Array.isArray(v)) return v.map(x => net(x));
  if (!v || typeof v !== 'object') return v;
  const o = {};
  for (const k of Object.keys(v).sort()) {
    if (racine && HORS.has(k)) continue;
    const x = net(v[k]);
    if (x !== undefined && !vide(x)) o[k] = x;
  }
  return o;
}
const empreinte = (m, etapes) => JSON.stringify([(m && m.nom) || '', (m && m.fdm) || '', etapes.map(e => net(e, true)).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))]);
const photo = m => ({ quand: Date.now(), mission: { nom: m.nom || '', fdm: m.fdm || '' }, etapes: copie(Missions.etapesDe(m.id)) });

/** Dernière sauvegarde d'une mission (null : aucune). */
export const derniere = id => lireTout()[id] || null;

/** Sauvegarde Mission : l'état actuel de la mission devient sa dernière sauvegarde. */
export function sauvegarder(id) {
  const m = Missions.lireMission(id);
  if (!m) return false;
  const t = lireTout();
  t[id] = photo(m);
  ecrireTout(t);
  return true;
}

/** Vrai si la mission a des modifications depuis sa dernière sauvegarde. Sans sauvegarde : faux (mission d'avant la 1.25). */
export function nonSauvegardee(id) {
  const s = derniere(id), m = Missions.lireMission(id);
  if (!s || !m) return false;
  return empreinte(m, Missions.etapesDe(id)) !== empreinte(s.mission, s.etapes);
}

/** « Ne pas sauvegarder » : la mission revient à sa dernière sauvegarde (étapes ajoutées depuis : effacées). */
export function revenir(id) {
  const s = derniere(id);
  if (!s || !Missions.lireMission(id)) return false;
  const gardees = new Set(s.etapes.map(e => e.id));
  for (const e of Missions.etapesDe(id)) if (!gardees.has(e.id)) Stock.supprimer(e.id);
  for (const e of s.etapes) Stock.remplacer(copie(e));
  const fdmLibre = !s.mission.fdm || !Missions.avecFdm(s.mission.fdm, id); // jamais deux missions avec le même n° de FDM
  Missions.modifier(id, m => { m.nom = s.mission.nom; if (fdmLibre) m.fdm = s.mission.fdm; });
  return true;
}

/** v1.27 : « Renommer » depuis Charger Mission : la mission sauvegardée prend aussi ce nom (rien d'autre ne change). */
export function renommer(id, nom) {
  const t = lireTout();
  if (!t[id]) return;
  t[id].mission.nom = nom;
  ecrireTout(t);
}

/** Mission supprimée de l'iPad (Charger Mission, avec confirmation) : sa sauvegarde aussi. */
export function oublier(id) {
  const t = lireTout();
  if (!t[id]) return;
  delete t[id];
  try { ecrireTout(t); } catch (_) { /* rien : une sauvegarde de trop ne gêne pas */ }
}

/** Passage en 1.25 (et toute mission encore sans sauvegarde) : son état actuel devient sa sauvegarde. Les étapes ne sont
 *  pas touchées. Renvoie le nombre de missions concernées. */
export function migrer() {
  const t = lireTout();
  let n = 0;
  for (const m of Missions.toutes()) if (!t[m.id]) { t[m.id] = photo(m); n++; }
  if (n) ecrireTout(t);
  return n;
}
