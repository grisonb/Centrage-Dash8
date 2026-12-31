// Centrage Dash 8 — écran principal, fenêtres et impression.
import { VERSION } from './version.js';
import { rev as revActive } from './revision.js'; // avant tout calcul : met en place la rév. gardée sur l'appareil
import { demarrerMasses } from './maj-masses.js';
import { VERSIONS, calculer } from './moteur.js';
import { lecteurFeuille, casesRouges } from './feuille.js';
import { pagesImpression } from './impression.js';
import { pageSVG, documentPDF, polices } from './rendu.js';
import { dessinImage } from './dessins-avion.js';
import { svgCabine, siegeMini, SERRE_MAX, hauteurVue, NEZ_LONG_EN_PLUS, NEZ_LONG_MIN, nezLong } from './cabine.js';
import { svgCabineTelephone } from './cabine-telephone.js';
import { enveloppe, controleEnveloppe, svgEnveloppe } from './enveloppe.js';
import {
  DEF, AVIONS, nouvelEtat, charges, maxJour, saisiesMoteur, saisiesFeuille, etapeSuivante,
  immat, mrMre, versionDisponible,
} from './etat.js';
import * as Stock from './stockage.js';
import * as Missions from './missions.js';
import * as Doc from './sauvegarde.js';
import { formater, completerFdm } from './saisie.js';
import * as Sync from './synchro.js';
import * as Suivi from './suivi.js';
import * as Psc from './psc.js';
import { INTEGRE, envoyer, ecouter } from './integre.js';
import { maxSoute } from './soutes-max.js';
import { aujourdhui, serieDate } from './etat.js';
import { sontSoeurs, reprendreChargement, copierChargement } from './reprise.js';
import { placer, placerCargo, convertir as siegesConvertis, migrer as migrerSieges } from './sieges.js';

const $ = s => document.querySelector(s);
const kg = n => (n === null || n === undefined || n === '' || Number.isNaN(Number(n)) ? '' : Math.round(Number(n)).toLocaleString('fr-FR').replace(/ | /g, ' '));
const pct = n => (typeof n === 'number' && Number.isFinite(n) ? n.toFixed(2).replace('.', ',') : '—');
// nombre suivi de « kg » (plus petit, gris) dans les cases de saisie de masse
const avecKg = v => (kg(v) === '' ? '' : `${kg(v)}<span class="u">kg</span>`);
// v1.15 (C86, C87) : case de saisie en kg : toujours « kg », même vide (jamais une case toute fine)
const indicatifCourt = i => String(i || '').replace(/^MILAN\s*/i, 'M');
const caseKg = v => `${kg(v)}<span class="u">kg</span>`;
const echap = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// v1.31 (C148) : présentation TÉLÉPHONE, choisie d'après la taille de l'écran (même appli, même adresse, mêmes missions).
// Téléphone : moins de 600 points de large (portrait : tous les téléphones font 320 à 440 ; le plus petit iPad, 744), ou
// tenu en paysage (moins de 500 de haut, au plus 1 000 de large, écran tactile). L'iPad (1080 × 810) et le PC (souris)
// ne sont jamais concernés : rien ne change pour eux (classe « tel » absente, mêmes dessins, mêmes réglages).
const MQ_TEL = matchMedia('(max-width: 599px), (max-height: 499px) and (max-width: 1000px) and (pointer: coarse)');
const tel = () => MQ_TEL.matches;
const NOM_VERSION = { 'Pax': 'Pax', 'Pax +Tank': 'Pax + Tank', 'Fret': 'Fret', 'Combi': 'Combi', 'Combi + Tank': 'Combi + Tank', 'ECA': 'ECA', 'ABE': 'ABE' };

// v1.13 (C69) : liste des missions (conversion des données 1.12 au premier démarrage), puis l'étape ouverte
Missions.demarrer();
let nouvelle = { fdm: null, v: null }; // v1.15 (C88) : nouvelle version exportée par un autre iPad (bandeau) : {tri, quand}
let E = Stock.courant() || nouvelEtat();
if (!Missions.lireMission(Missions.missionDe(E))) { // étape ouverte sans mission connue : la mission la plus récente
  const m = plusRecente();
  if (m) { const t = Missions.etapesDe(m.id); E = t.sort((a, b) => (b.modifie || 0) - (a.modifie || 0))[0] || etapeVide(m, E); }
  else E.mission = Missions.creer({ nom: Missions.nomParDefaut(E.date) }).id;
}
/** v1.17 (C95) : une étape s'ouvre sur SA version (et son avion, enregistrés dans l'étape). Si la version enregistrée
 *  n'a aucune donnée alors qu'une autre en a (onglet touché ensuite sans rien taper), elle s'ouvre sur la version qui a
 *  des données, la dernière modifiée (date notée par version dans modifVersion). */
// v1.41 (C173) : les PSC posés par l'import ne comptent pas : une étape dont la version a été changée ensuite reste dans la nouvelle
const aDesDonnees = (e, v) => { const psc = DEF[v] ? Psc.casesPsc(e, v, DEF[v]) : {}; return Object.entries((e.charges || {})[v] || {}).some(([k, x]) => Number(x) && Number(x) !== psc[k]); };
/** v1.27 (C137) : la version existe-t-elle pour cet avion ? Comme Pax+Tank, ECA n'existe pas sur les Q400 MR (MILAN 73
 *  et 74, MANEX B § B1.2). Écran seulement : les données de calcul ne changent pas. */
function versionExiste(v, a) { return versionDisponible(v, a) && !(v === 'ECA' && mrMre(a) === 'MR'); } // déclarée en fonction : utilisable dès le démarrage
function surSaVersion(x) {
  if (!x || aDesDonnees(x, x.version)) return x;
  const q = x.modifVersion || {};
  const t = VERSIONS.filter(v => v !== x.version && aDesDonnees(x, v) && versionExiste(v, x.indicatif)).sort((a, b) => (q[b] || 0) - (q[a] || 0));
  if (t.length) x.version = t[0];
  return x;
}
E = surSaVersion(E);
/** Mission ouverte = mission de l'étape ouverte. */
function M() { return Missions.lireMission(Missions.missionDe(E)) || { id: Missions.missionDe(E), nom: '', fdm: '' }; }
function plusRecente(sauf = null) { return Missions.toutes().filter(m => m.id !== sauf).sort((a, b) => Missions.derniereModif(b) - Missions.derniereModif(a))[0] || null; }
/** Étape vide d'une mission (étape 1/1) : avion et version de l'étape donnée, le reste vide. */
function etapeVide(m, modele = E) {
  const x = nouvelEtat(modele.indicatif);
  if (versionExiste(modele.version, modele.indicatif)) x.version = modele.version;
  x.mission = m.id; if (m.fdm) x.fdm = m.fdm;
  x.avionTape = false; x.versionTapee = false; // v1.43 (C176) : repris de l'étape ouverte, pas choisis à la main
  x.clignote = true; // v1.54 (C192) : carburants à remplir, comme pour une étape suivante
  return x;
}
let R = null; // dernier calcul : { ok, c, lire, rouges, env }
let mesure = null; // mesure des textes (polices du PDF), chargée au démarrage
let changementMdp = false, verifMdp = false; // v1.12 : « Changer » le mot de passe en cours ; vérification en cours

// v1.17 (C95) : date de la dernière modification de chaque version de l'étape (contenu changé, ou version choisie)
let vu = { id: null, v: null, k: null };
function noterVersion() {
  const k = JSON.stringify((E.charges || {})[E.version] || {});
  if (vu.id === E.id && (vu.v !== E.version || vu.k !== k) && aDesDonnees(E, E.version)) (E.modifVersion ??= {})[E.version] = Date.now();
  vu = { id: E.id, v: E.version, k };
}
function sauver() {
  noterVersion();
  try { Stock.enregistrer(E); } catch (_) { toast('Mémoire de l\'iPad pleine : supprime une ancienne mission (menu ☰, Charger Mission).', 8000); }
}
function toast(t, ms = 3500) {
  const el = $('#toast'); el.textContent = t; el.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => { el.hidden = true; }, ms);
}

// ------------------------------------------------------------ calcul
// v1.5 : « CDM et remarques » supprimé. Les données déjà enregistrées sont ignorées : tableaux vides à l'impression.
function sansCDM(e) {
  const vide = nouvelEtat(e.indicatif);
  return { ...e, cdm: vide.cdm, conditions: vide.conditions, si: vide.si, notes: vide.notes, prepare: '', approuve: '' };
}
function calculerTout(x = E) {
  const v = x.version, e = sansCDM(x);
  // v1.27 (C137) : version qui n'existe pas sur cet avion (ex. ancienne étape en ECA sur un MILAN 73 / 74) : ouverte sans
  // calcul, avec un message clair
  if (!versionExiste(v, x.indicatif)) return { ok: false, complet: true, message: `La version ${NOM_VERSION[v]} n'existe pas sur le ${x.indicatif} : choisis un autre avion ou une autre version.` };
  const res = calculer(v, saisiesMoteur(e));
  if (!res.ok) return { ok: false, message: res.message };
  const lire = lecteurFeuille(v, saisiesFeuille(e), res.c, x.indicatif);
  const rouges = casesRouges(v, lire);
  return { ok: true, c: res.c, lire, rouges, env: enveloppe(v, lire) };
}

// ------------------------------------------------------------ affichage
function rendreVersions() {
  $('#versions').innerHTML = VERSIONS.map(v => {
    const dispo = versionExiste(v, E.indicatif);
    // v1.21 (C114) : data-l = même texte, réservé en gras (invisible) : l'onglet ouvert, écrit en gras, garde la même
    // largeur ; les onglets ont ainsi la même taille et la même place dans les 7 versions.
    const txt = NOM_VERSION[v].replace(' + ', '+');
    // v1.34 (C155) : téléphone : grille 4 × 2, libellés longs sur 2 lignes (« Pax / + Tank ») ; iPad / PC inchangés
    const aff = tel() ? NOM_VERSION[v].replace(' + ', '<br>+ ') : txt;
    return `<button class="chip${v === E.version ? ' on' : ''}${dispo ? '' : ' off'}" data-version="${v}" data-l="${txt}">${aff}</button>`;
  }).join('');
}

// Passagers de l'avion : CO + rangs (adultes, enfants) ; bagages des rangs. Les stewards ne sont pas comptés.
// Même règle pour le résumé de l'écran et le compteur de la fenêtre d'un rang.
function comptePax(d, ch) {
  const n = k => Number(ch[k]) || 0;
  let a = n(d.co.A), e = n(d.co.E), bag = 0;
  for (const r of d.rangs) { a += n(r.A); e += n(r.E); bag += n(r.B); }
  return { a, e, bag };
}
const pluriel = (k, mot) => `${k} ${mot}${k > 1 ? 's' : ''}`;

// Bagages des passagers d'un rang PAX : { n, p } (nombre de bagages, poids par bagage), par version et par case B.
// La case B du rang reçoit n × p (comme dans le tableur) ; ce détail ne sert qu'à l'écran.
const bagages = (v = E.version) => ((E.bagages ??= {})[v] ??= {});
// ------------------------------------------------------------ sièges (v1.7)
// Place de chaque siège d'un rang, par version et par case B : '' (vide), 'A', 'E' ou kg d'un bagage posé sur le siège.
// Ne sert qu'à l'écran : le calcul reste par rang (cases adultes, enfants, bagages), comme le tableur.
const sieges = (v = E.version) => ((E.sieges ??= {})[v] ??= {});
const estSac = x => typeof x === 'number' && x > 0;
const somme = t => t.reduce((x, y) => x + y, 0);
/**
 * Sièges d'un rang : place mémorisée si elle correspond aux cases, sinon placés par l'appli (v1.15, C82 : hublot haut,
 * hublot bas, couloir haut, couloir bas ; adultes puis enfants). v1.15 (C81) : rang CARGO sur N sièges ('C' dans la
 * place mémorisée ; sans place mémorisée : tous les sièges, comme avant). nCargo : nombre de sièges du cargo.
 */
function lireSieges(rg, ch = charges(E), v = E.version) {
  const n = k => Number(ch[k]) || 0;
  const a = n(rg.A), e = n(rg.E), b = n(rg.B);
  const t = (siegesConvertis(E)[v] || {})[rg.B];
  const nC = Array.isArray(t) ? t.filter(x => x === 'C').length : 0;
  let arr = null;
  if (Array.isArray(t) && t.length === rg.sieges && t.filter(x => x === 'A').length === a && t.filter(x => x === 'E').length === e &&
    somme(t.filter(estSac)) <= b + 1e-9 && (!nC || (!a && !e && !t.some(estSac)))) arr = t.slice();
  if (!arr) arr = placer(rg.sieges, [...Array(a).fill('A'), ...Array(e).fill('E')]);
  const sacs = arr.filter(estSac);
  // CARGO : kg en B sans aucun passager ni bagage posé sur un siège ; sinon les kg en B sont des bagages
  const cargo = b > 0 && !a && !e && !sacs.length;
  // v1.16 (C92) : rang cargo toujours dessiné dans l'ordre du cargo (anciens rangs « 2 = les deux hublots » redessinés côte à côte)
  if (cargo) arr = placerCargo(rg.sieges, arr.includes('C') ? arr.filter(x => x === 'C').length : rg.sieges);
  if (!cargo) arr = arr.map(x => (x === 'C' ? '' : x));
  return { arr, sacs, cargo, nCargo: cargo ? arr.filter(x => x === 'C').length : 0 };
}
/** Écrit les cases du rang d'après ses sièges ; les bagages des passagers (fenêtre du rang) sont gardés. */
function ecrireRang(rg, arr, ch = charges(E), bg = bagages()) {
  const n = k => Number(ch[k]) || 0;
  const avant = lireSieges(rg, ch);
  const bagPax = avant.cargo ? 0 : n(rg.B) - somme(avant.sacs);
  const a = arr.filter(x => x === 'A').length, e = arr.filter(x => x === 'E').length, sacs = somme(arr.filter(estSac));
  let meta = bg[rg.B] || (bagPax > 0 ? { n: 1, p: bagPax } : null);
  if (meta && meta.n > a + e) meta = a + e ? { n: a + e, p: meta.p } : null; // pas plus de bagages que de passagers
  delete ch[rg.A]; delete ch[rg.E]; delete ch[rg.B]; delete bg[rg.B];
  if (a) ch[rg.A] = a; if (e) ch[rg.E] = e;
  const b = (meta ? meta.n * meta.p : 0) + sacs;
  if (b) ch[rg.B] = b;
  if (meta) bg[rg.B] = meta;
  if (arr.some(x => x !== '')) sieges()[rg.B] = arr.slice(); else delete sieges()[rg.B];
}
// Un rang est CARGO s'il a des kg en B sans aucun passager (ni bagage posé sur un siège).
const rangCargo = (ch, r) => lireSieges(r, ch).cargo;
// Dernier poids de bagage tapé (proposé dans la fenêtre du siège)
const CLE_POIDS = 'centrage-dash8.poidsBagage';
const dernierPoids = () => { try { return localStorage.getItem(CLE_POIDS) || ''; } catch (e) { return ''; } };
const noterPoids = p => { try { if (Number(p) > 0) localStorage.setItem(CLE_POIDS, String(Number(p))); } catch (e) { /* rien */ } };

// v1.17 (C96, C98) : totaux AFFICHÉS (pastilles de l'écran, en-tête de la fenêtre du rang). Simple affichage : aucun
// calcul du tableur ne change. Cargo = cargo des rangs de la cabine + palettes + soutes (penderie au-delà des 30 kg de
// base, CPT 4 sans le lest). Le LEST n'est pas du cargo (rappelé seulement). Charge totale = passagers + bagages + cargo
// (+ retardant / eau en ABE). Elle diffère de la « charge marchande » du tableur, qui compte aussi penderie 30 et lest.
const nomRangDe = r => (R && R.ok && R.c['I' + r.r] !== undefined ? R.c['I' + r.r] : DEF[E.version].rangs.indexOf(r) + 1);
function totaux(d, ch, nomR = nomRangDe) {
  const n = k => Number(ch[k]) || 0;
  const { a, e } = comptePax(d, ch);
  let bag = 0, cabine = 0;
  const rangs = [];
  for (const r of d.rangs) {
    if (!rangCargo(ch, r)) bag += n(r.B);
    else if (n(r.B)) { cabine += n(r.B); rangs.push(nomR(r)); }
  }
  const so = {};
  for (const x of d.soutes) so[x.id] = n(x.cle);
  const palettes = d.palettes.reduce((t, p) => t + n(p.cle), 0);
  const eau = d.retardant ? n(d.retardant.cle) : 0;
  const cargo = cabine + palettes + Object.values(so).reduce((t, x) => t + x, 0);
  const paxKg = a * 85 + e * 35;
  return { a, e, paxKg, bag, cabine, rangs, so, palettes, eau, cargo, total: paxKg + bag + cargo + eau, lest: R && R.ok ? Number(R.c.H9) || 0 : 0 };
}
// détail du cargo : [nom, kg] ; cabine (s'il y a des rangs), CPT 3 et CPT 4 toujours ; le reste seulement s'il n'est pas à 0
function detailCargo(d, t) {
  const l = [];
  if (d.rangs.length) l.push(['Cabine', t.cabine]);
  const autres = [['galley', 'Galley'], ['cpt1', 'CPT 1'], ['cpt2', 'CPT 2'], ['pend', 'Penderie']];
  for (const [id, nom] of autres) if (t.so[id]) l.push([nom, t.so[id]]);
  if (t.palettes) l.push(['Palettes', t.palettes]);
  l.push(['CPT 3', t.so.cpt3 || 0], ['CPT 4', t.so.cpt4 || 0]);
  return l;
}
// « 16-19 » pour des rangs qui se suivent, sinon « 3, 7, 9 »
function plagesRangs(noms) {
  const t = [];
  for (const x of noms) {
    const v = Number(x), der = t[t.length - 1];
    if (der && Number.isFinite(v) && v === der.fin + 1) der.fin = v; else t.push({ deb: v, fin: v, txt: String(x) });
  }
  return t.map(p => (p.fin > p.deb ? `${p.deb}-${p.fin}` : p.txt)).join(', ');
}
/** Résumé texte (fenêtre « copier le chargement ») : v1.17, le total est la charge totale (passagers compris). */
function resume() {
  const d = DEF[E.version], t = totaux(d, charges(E));
  const kg = n => Math.round(n).toLocaleString('fr-FR').replace(/\s/g, '\u202f'); // espace fine : résumé plus court
  let x = `${pluriel(t.a, 'adulte')} ${kg(t.a * 85)} kg + ${pluriel(t.e, 'enfant')} ${kg(t.e * 35)} kg + Bagages ${kg(t.bag)} kg + Cargo ${kg(t.cargo)} kg`;
  if (d.retardant) x += ` + Retardant/eau ${kg(t.eau)} kg`;
  return `${x} = ${kg(t.total)} kg`;
}
/** v1.17 (C98) : pastilles sur la ligne de l'avion. v1.21 (C117, C118, C119) : plus de pastille du total ; détail en
 *  petites colonnes (nom en petit au-dessus, masse en gras dessous) ; abréviations avec majuscule et sans point. */
const COURT = { Cabine: 'Cab', Galley: 'Galley', Palettes: 'Pal', Penderie: 'Pend' };
const nomCourt = nom => COURT[nom] || nom.replace('CPT ', 'CPT');
const colonnes = l => l.map(([n, v]) => `<span class="col-d"><i>${n}</i><b>${kg(v)}\u202fkg</b></span>`).join('');
const detailPax = t => [[`${t.a} Ad`, t.a * 85], [`${t.e} Enf`, t.e * 35], ['Bag', t.bag]];
function pastilles() {
  const d = DEF[E.version], t = totaux(d, charges(E));
  if (tel()) { // v1.34 (C154) : téléphone : pastilles compactes, détail sur une ligne (« 21 Ad · 0 Enf · Bag 200 kg »)
    const dc = detailCargo(d, t), txt = l => l.map(([n, v]) => `${nomCourt(n)} ${kg(v)}`).join(' · ');
    const cg = txt(dc), court = dc.some(([, v]) => v) ? txt(dc.filter(([, v]) => v)) : cg; // court : sans les soutes vides
    return `<span class="pst pax" id="pst-pax"><b>${t.a + t.e} pax ${kg(t.paxKg)} kg</b><span class="det det-tel">${t.a} Ad · ${t.e} Enf · Bag ${kg(t.bag)} kg</span></span>`
      + `<span class="pst cargo" id="pst-cargo"><b>Cargo ${kg(t.cargo)} kg</b><span class="det det-tel" data-court="${court}">${cg}</span></span>`;
  }
  return `<span class="pst pax" id="pst-pax"><b>${t.a + t.e} pax ${kg(t.paxKg)} kg</b><span class="det">${colonnes(detailPax(t))}</span></span>`
    + `<span class="pst cargo" id="pst-cargo"><b>Cargo ${kg(t.cargo)} kg</b><span class="det">${colonnes(detailCargo(d, t).map(([n, v]) => [nomCourt(n), v]))}</span></span>`;
}

/** v1.40 (C172) : « Suivi : 12 pax · fret 300 kg » sous les pastilles : information seule, rien n'est placé sur l'avion.
 *  Écart avec le centrage (dès qu'il y a quelque chose à bord) : « ≠ » et couleur ocre, jamais de rouge. */
function rendreSuivi() {
  const z = $('#suivi-info'), i = Suivi.infoVisible(E);
  z.hidden = !i;
  if (!i) { z.innerHTML = ''; return; }
  // v1.41 (C173) : PSC posés par l'import au jump seat ou au 1er rang : pas des passagers de Suivi
  const t = totaux(DEF[E.version], charges(E)), pax = t.a + t.e - Psc.pscEnPax(E).filter(etatPsc).length, abord = pax > 0 || t.cargo > 0;
  const part = (txt, ecart) => `<b${ecart ? ' class="ecart"' : ''}>${ecart ? '≠ ' : ''}${txt}</b>`;
  const l = [];
  if (i.pax !== null) l.push(part(`${i.pax} pax`, abord && i.pax !== pax));
  if (i.fret !== null) l.push(part(`fret ${kg(i.fret)} kg`, abord && i.fret !== Math.round(t.cargo)));
  z.innerHTML = `<span class="si-txt">Suivi : ${l.join(' · ')}</span><button id="si-x" type="button" aria-label="Masquer l'information de Suivi sur cette étape">×</button>`;
}
$('#suivi-info').addEventListener('click', ev => { if (ev.target.closest('#si-x')) { Suivi.masquerInfo(E); sauver(); rendreSuivi(); } });

/** v1.22 (C124) : plus petite des marges Décollage, Atterrissage, Sans carburant (max du jour − masse). */
function chargeOfferteRestante(c) { return Math.min(c.D40 - c.H39, c.D44 - c.H43, c.D36 - c.H35); }

function jauge(nom, masse, max, rouge, echelle, struct = max, maxRouge = false) {
  const marge = max - masse;
  // v1.30 (C147) : deux états seulement : vert si masse ≤ max (même à 1 kg près), rouge au-delà (plus d'orange)
  const coul = rouge || marge < 0 ? '#c4161c' : '#16a34a';
  const coulT = rouge || marge < 0 ? '#c4161c' : '#137a2f';
  // v1.23 (C125) : une seule échelle pour les 3 barres, de 0 kg (à gauche) à la plus grande des 3 max structurales ;
  // chaque barre s'arrête à SA max structurale. Dans la barre : remplissage = masse, trait rouge = max du jour, partie
  // hachurée claire au-delà ; au-delà de la max structurale, barre pleine rouge (le remplissage s'arrête au bout).
  const long = echelle > 0 ? Math.min(1, struct / echelle) : 1;
  const pc = m => (struct > 0 ? Math.max(0, Math.min(100, (m / struct) * 100)) : 100);
  const l = pc(masse), lt = pc(max);
  // maquette « masses max » v3 : masse en noir gras, « / max » en rouge
  const etat = rouge || marge < 0 ? 'rouge' : 'ok';
  // v1.24 : la ligne des masses finit au bout de SA barre (le « x » de « max » au niveau du bout de la barre)
  // v1.25 (C133) : la ligne « marge … · max structurale … » aussi
  // v1.25 (C126) : masse au-dessus de la max du jour (barre rouge) : barre et pastille clignotent lentement (classe alerte) ;
  // (C127) max du jour en rouge dans le tableur : « / … kg max » encadré et clignotant
  const finBarre = `padding-right:calc((100% - 6px) * ${(1 - long).toFixed(5)} + 6px)`;
  return `<div class="gauge${etat === 'rouge' ? ' alerte' : ''}" data-jauge="${nom}"><div class="gl" style="${finBarre}"><span class="nom">${nom}</span><span class="m"><b class="pastille ${etat}">${kg(masse)} kg</b><span class="mx${maxRouge ? ' alerte' : ''}">/ ${kg(max)} kg max</span></span></div>
<div class="gb" style="width:calc((100% - 6px) * ${long.toFixed(5)})">${lt < 100 ? `<span class="hors-jour" style="left:${lt}%"></span>` : ''}<div class="fill" style="width:${l}%;background:${coul}"></div><span class="trait-max" style="left:calc(${lt}% - 2px)"></span></div>
<div class="gs" style="${finBarre}">${marge < 0 ? 'dépassement' : 'marge'} <b style="color:${coulT}">${kg(Math.abs(marge))} kg</b> · max structurale ${kg(struct)} kg</div></div>`;
}

// v1.20 (C108) : ligne courte du bandeau « Hors enveloppe » (mêmes noms que le graphique), la limite reste lisible.
// Le texte complet est dans la fenêtre qui s'ouvre au toucher.
function horsCourt(t) {
  const nom = { 'Décollage': 'D/L', 'Atterrissage': 'ATT', 'Sans Carburant': 'ZFW' };
  let m = t.match(/^(.+?) : centrage (.+?) % trop (avant|arrière) \(limite (?:avant|arrière) (.+?) %\)$/);
  if (m) return `${nom[m[1]] || m[1]} ${m[2]} % trop ${m[3]} (limite ${m[4]} %)`;
  m = t.match(/^(.+?) : masse (\d+) kg au-dessus de l'enveloppe \((\d+) kg\)$/);
  if (m) return `${nom[m[1]] || m[1]} ${kg(+m[2])} kg au-dessus (max ${kg(+m[3])} kg)`;
  m = t.match(/^(.+?) : masse (\d+) kg sous le bas du graphique$/);
  if (m) return `${nom[m[1]] || m[1]} ${kg(+m[2])} kg sous le graphique`;
  return t;
}

// « FZBMM » → « F-ZBMM »
const immatTiret = a => String(immat(a) || '').replace(/^F-?/, 'F-');

function rendre() {
  rendreVersions();
  rendreEtapes();
  annoncerEtape();
  const sel = $('#indicatif');
  // v1.8 (C39) : « M78 » à l'écran ; la valeur reste « MILAN 78 » (tableur, impression).
  // v1.20 (C112) : bouton « M80 » ; la liste de choix montre aussi l'immatriculation et MR / MRE ; sous le bouton,
  // l'immatriculation seule (« F-ZBMM »).
  if (!sel.options.length) sel.innerHTML = AVIONS.map(a => `<option value="${a}">${a.replace(/^MILAN\s*/, 'M')} · ${immatTiret(a)} · ${mrMre(a)}</option>`).join('');
  // v1.27 (C137) : avions où la version ouverte n'existe pas (Pax+Tank ou ECA sur MR) : grisés dans la liste, plus proposés
  for (const o of sel.options) {
    const non = !versionExiste(E.version, o.value);
    o.disabled = non && o.value !== E.indicatif;
    o.textContent = `${o.value.replace(/^MILAN\s*/, 'M')} · ${immatTiret(o.value)} · ${mrMre(o.value)}${non ? ` · pas en ${NOM_VERSION[E.version]}` : ''}`;
  }
  sel.value = E.indicatif;
  $('#sel-txt').textContent = E.indicatif.replace(/^MILAN\s*/, 'M');
  $('#immat').textContent = immatTiret(E.indicatif);
  for (const id of CHAMPS_VOL) { if (document.activeElement !== $('#' + id)) $('#' + id).value = E[id] || ''; ajusterLargeur($('#' + id)); }
  marquerDate();

  majPastille();
  R = calculerTout();
  $('#indispo').hidden = R.ok;
  $('#principal').hidden = !R.ok;
  if (!R.ok) {
    $('#indispo').textContent = R.complet ? R.message : `${R.message} Choisis une autre version ou un autre avion.`;
    $('#cabine').innerHTML = ''; $('#resume').innerHTML = ''; $('#suivi-info').hidden = true;
    if ($('#bandeau-tel')) $('#bandeau-tel').innerHTML = ''; // v1.31 (C148) : téléphone : pas de chiffres d'une autre version
    return;
  }
  const { c, rouges, env } = R;
  dessinerCabine(serreAvion); // v1.16 : même resserrement qu'avant ; ajusterAvion le corrige seulement s'il le faut
  $('#resume').innerHTML = pastilles();
  // v1.25 (C127) : charge cargo totale trop élevée (cases rouges du tableur H31 / T26) : pastille Cargo rouge, clignotante
  $('#pst-cargo').classList.toggle('alerte', rouges.has('H31') || rouges.has('T26'));
  ajusterResume();
  rendreSuivi();

  // carburant et max du jour
  const m = maxJour(E);
  // v1.27 (C135) : case max du jour rouge (au-dessus de la max structurale) : elle clignote aussi, comme les autres alertes
  const champ = (id, val, rouge) => { const b = $('#v-' + id); b.innerHTML = avecKg(val); b.classList.toggle('rouge', !!rouge); b.classList.toggle('alerte', !!rouge); };
  champ('dl', E.carbu.dl); champ('etape', E.carbu.etape);
  $('#v-dl').classList.toggle('clignote', E.clignote && (E.carbu.dl === null || E.carbu.dl === ''));
  $('#v-etape').classList.toggle('clignote', E.clignote && (E.carbu.etape === null || E.carbu.etape === ''));
  champ('zfw', m.zfw, rouges.has('W8')); champ('tow', m.tow, rouges.has('AC8')); champ('ldw', m.ldw, rouges.has('AI8'));
  $('#s-zfw').textContent = `Max ${kg(m.struct.zfw)} kg`; $('#s-tow').textContent = `Max ${kg(m.struct.tow)} kg`; $('#s-ldw').textContent = `Max ${kg(m.struct.ldw)} kg`;

  // masses
  const pnt = E.version.startsWith('Pax') ? c.S76 : c.S79;
  const echelle = Math.max(m.struct.tow, m.struct.ldw, m.struct.zfw); // v1.23 (C125) : échelle commune des 3 barres // H11 = vide + PNT + penderie 30 + lest (formule du tableur)
  $('#jauges').innerHTML = `<div class="masse-base" id="masse-base"><div class="l1"><b>Masse de Base</b><b class="v">${kg(c.H11)} kg</b></div>
<div class="l2">Vide ${kg(c.H6)} kg + PNT ${kg(pnt)} kg + Penderie 30 kg + Lest ${kg(c.H9)} kg</div></div>` // v1.19 (C106) : Décollage, Atterrissage, puis Sans carburant en dernier (même ordre que « Max conditions du jour »)
  + jauge('Décollage', c.H39, c.D40, rouges.has('H39'), echelle, m.struct.tow, rouges.has('D40')) + jauge('Atterrissage', c.H43, c.D44, rouges.has('H43'), echelle, m.struct.ldw, rouges.has('D44'))
  + jauge('Sans Carburant', c.H35, c.D36, rouges.has('H35'), echelle, m.struct.zfw, rouges.has('D36')); // v1.25 (C129) : « Sans Carburant »
  const dispo = $('#dispo');
  // v1.22 (C124) : à l'écran, Charge Offerte restante = la plus petite des 3 marges affichées sous les barres
  // (Décollage, Atterrissage, Sans carburant, chacune par rapport à sa max du jour). La feuille imprimée ne change pas.
  const reste = chargeOfferteRestante(c);
  dispo.classList.toggle('neg', reste < 0);
  dispo.classList.toggle('alerte', reste < 0); // v1.25 (C126) : négative : la case clignote lentement
  dispo.innerHTML = `<b class="titre-dispo">Charge Offerte restante</b><b class="gros">${kg(reste)} kg</b>`;

  // centrage
  const hors = controleEnveloppe(env);
  $('#mac-dl span').textContent = pct(c.AK45); $('#mac-att span').textContent = pct(c.AK46);
  // v1.25 (C126) : case % MAC hors enveloppe : rouge, clignote lentement
  for (const [id, nom] of [['#mac-dl', 'Décollage'], ['#mac-att', 'Atterrissage']]) { const h = hors.some(t => t.startsWith(nom)); $(id).classList.toggle('hors', h); $(id).classList.toggle('alerte', h); }
  $('#graphe').innerHTML = svgEnveloppe(env);
  $('#verdict').innerHTML = hors.length ? `<div class="ko">⚠ Hors enveloppe${hors.map(t => `<div>${echap(horsCourt(t))}</div>`).join('')}</div>` : `<div class="ok">✓ Dans l'enveloppe</div>`;
  // une ligne par limite franchie (l'écran doit tenir sur l'iPad) ; toucher montre le texte complet
  $('#verdict').onclick = hors.length ? () => ouvrir(`<div class="entete-f"><h2>Hors enveloppe</h2></div><ul class="liste-al">${hors.map(t => `<li>${echap(t)}</li>`).join('')}</ul>
<div class="actions"><button class="act annuler" id="hv-f" style="flex:1">Fermer</button></div>`).querySelector('#hv-f').onclick = fermer : null;

  // v1.25 (C127) : plus de bandeau « Cases rouges du tableur » : chaque alerte se voit sur sa case (barre et pastille,
  // % MAC, max du jour, pastille Cargo, case du compartiment ou du rang sur le dessin)
  if (tel()) rendreBandeauTel(c, rouges, hors);
  ajusterAvion();
}
/** v1.31 (C148) : téléphone : bandeau résultat fixe en haut (3 masses, % MAC, enveloppe), mêmes états que l'iPad
 *  (vert si masse ≤ max du jour, rouge clignotant au-delà ou case rouge du tableur ; % MAC hors enveloppe en rouge). */
function rendreBandeauTel(c, rouges, hors) {
  const b = $('#bandeau-tel'); if (!b) return;
  const m = (nom, masse, max, rouge) => { const r = rouge || max - masse < 0; return `<div class="bt-m${r ? ' rouge alerte' : ''}"><i>${nom}</i><b>${kg(masse)}</b><s>max ${kg(max)}</s></div>`; };
  const mac = (id, nom, v, h) => `<div class="bt-mac${h ? ' hors alerte' : ''}" id="${id}"><i>${nom}</i><b>${pct(v)}</b></div>`;
  const hD = hors.some(t => t.startsWith('Décollage')), hA = hors.some(t => t.startsWith('Atterrissage'));
  b.innerHTML = `<div class="bt-l">${m('Décollage', c.H39, c.D40, rouges.has('H39'))}${m('Atterrissage', c.H43, c.D44, rouges.has('H43'))}${m('Sans Carb.', c.H35, c.D36, rouges.has('H35'))}</div>`
    + `<div class="bt-l">${mac('bt-mac-dl', '% MAC D/L', c.AK45, hD)}${mac('bt-mac-att', '% MAC ATT', c.AK46, hA)}`
    + `<button type="button" id="bt-env" class="bt-env${hors.length ? ' hors alerte' : ''}">${hors.length ? '⚠ Hors enveloppe' : '✓ Dans l\'enveloppe'}</button></div>`;
  $('#bt-env').onclick = () => { if (hors.length) $('#verdict').click(); else $('#centrage').scrollIntoView({ behavior: 'smooth', block: 'start' }); };
}
// v1.31 (C148) : passage iPad ⇄ téléphone. v1.34 (C156) : la ligne du vol (date, terrains, n° de vol, équipage) et
// « Étape suivante » sont SUR LA PAGE, dans un bloc à elles en haut (plus dans le menu ☰) ; le bandeau résultat est un
// bloc de la page, collé sous la barre du haut en défilant (C151, C152, C154 : ordre et blocs collés : app.css).
// Rien n'est créé ni déplacé sur iPad / PC. v1.51 (C186) : « Étape suivante » est dans la fenêtre « Étape n/N ».
const PLACE_IPAD = { vol: [$('#vol-haut').parentNode, $('#vol-haut').nextSibling] };
let suiviHauteurs = null;
function appliquerTel() {
  const t = tel();
  document.documentElement.classList.toggle('tel', t);
  if (t && !$('#tel-vol')) {
    const sec = document.createElement('section');
    sec.id = 'tel-vol'; sec.className = 'card tel-vol';
    // v1.35 (C164) : petites étiquettes au-dessus des cases (téléphone seulement)
    sec.innerHTML = '<span class="tv-l tv-date">Date</span><span class="tv-l tv-trajet">Terrains</span><span class="tv-l tv-vol">N° vol</span><span class="tv-l tv-equipage">Équipage</span>';
    sec.append($('#vol-haut'));
    $('.card.vol').before(sec);
    $('#equipage').dataset.ph = $('#equipage').placeholder; $('#equipage').placeholder = 'Trigrammes'; // v1.35 (C164)
    const bd = document.createElement('div'); bd.id = 'bandeau-tel'; bd.className = 'bandeau-tel';
    $('.card.vol').before(bd);
    // hauteurs de la barre et du bandeau : les blocs collés se placent juste dessous
    const hauteurs = () => {
      const h = document.documentElement.style;
      h.setProperty('--h-barre', $('header.bar').offsetHeight + 'px');
      h.setProperty('--h-bandeau', ($('#bandeau-tel')?.offsetHeight || 0) + 'px');
    };
    if (window.ResizeObserver) { suiviHauteurs = new ResizeObserver(hauteurs); suiviHauteurs.observe($('header.bar')); suiviHauteurs.observe(bd); }
    hauteurs();
  } else if (!t && $('#tel-vol')) {
    PLACE_IPAD.vol[0].insertBefore($('#vol-haut'), PLACE_IPAD.vol[1]);
    $('#tel-vol').remove(); $('#bandeau-tel').remove();
    if ($('#equipage').dataset.ph) { $('#equipage').placeholder = $('#equipage').dataset.ph; delete $('#equipage').dataset.ph; }
    if (suiviHauteurs) { suiviHauteurs.disconnect(); suiviHauteurs = null; }
    document.documentElement.style.removeProperty('--h-barre'); document.documentElement.style.removeProperty('--h-bandeau');
    $('#resume').style.fontSize = '';
  }
}
appliquerTel();
MQ_TEL.addEventListener('change', () => { appliquerTel(); for (const id of CHAMPS_VOL) ajusterLargeur($('#' + id)); if (window.__app) rendre(); });
// v1.11 (C59) : l'avion garde sa hauteur ; seulement si la page dépassait l'écran (iPad plus larges, où les textes des
// cases du bas sont plus grands), le dessin rapetisse juste ce qu'il faut (proportions gardées) au lieu de faire défiler.
// À 1080 × 810 la page ne dépasse jamais : rien ne change.
// v1.14 (C78) : avant, la mesure se faisait une seule fois, avec la hauteur VISIBLE (innerHeight) : si elle était réduite
// à ce moment (clavier de l'iPad ouvert dans le menu pendant une MAJ, page un instant plus haute…), l'avion restait petit
// (minimum 140 points ≈ 2/3) jusqu'au prochain dessin. Maintenant : hauteur de l'écran sans le clavier (clientHeight),
// et nouvelle mesure dès que la place change (taille de la page, clavier, rotation, polices, retour au premier plan).
// v1.14 (C72) : si la place manque encore (pire cas : alertes rouges), l'allée se resserre d'abord (sièges gardés) ;
// seulement ensuite, tout le dessin est un peu réduit.
let serreAvion = 0;
function dessinerCabine(serre) {
  serreAvion = serre;
  $('#cabine').innerHTML = tel() ? svgCabineTelephone(E.version, charges(E), R.c, R.rouges, rg => lireSieges(rg)) // v1.31 (C148)
    : svgCabine(E.version, charges(E), R.c, R.rouges, rg => lireSieges(rg), serre);
}
const excesPage = () => document.documentElement.scrollHeight - document.documentElement.clientHeight;
// v1.16 (C91) : avant, chaque mesure redessinait l'avion en grand « pour voir » puis le resserrait. Sur PC (vraies barres
// de défilement de Chrome Windows), quand l'avion en grand faisait juste dépasser la page, la barre apparaissait, la
// largeur changeait, l'observateur de taille relançait la mesure… : l'avion était redessiné jusqu'à 120 fois par
// seconde, les sièges remplacés entre l'appui et le relâchement de la souris, et Chrome n'envoyait plus le clic.
// Maintenant : pour mesurer, le dessin EXISTANT prend un instant la hauteur qu'il aurait sans resserrement (aucun siège
// remplacé), on lit le vrai dépassement de la page, on remet sa taille ; le resserrement est alors calculé (hauteur du
// dessin connue sans dessiner) et l'avion n'est redessiné que s'il change. La place de la barre de défilement est
// toujours réservée (app.css : scrollbar-gutter).
function ajusterAvion() {
  let svg = $('#cabine svg');
  if (!svg) return;
  if (tel()) { svg.style.maxHeight = ''; return; } // v1.31 (C148) : téléphone : la page défile, l'avion garde sa taille
  allongerNez(svg, false); // v1.35 : mesures faites avec le nez court
  svg.style.maxHeight = '';
  const echelle = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width; // points par unité du dessin
  if (!(echelle > 0)) return;
  svg.style.height = (hauteurVue(0) * echelle) + 'px';
  const exces0 = excesPage();                                                     // dépassement sans resserrer
  svg.style.height = '';
  let serre = 0;
  if (exces0 > 0) while (serre < SERRE_MAX && exces0 - (hauteurVue(0) - hauteurVue(serre)) * echelle > -0.5) serre++;
  if (serre !== serreAvion) { dessinerCabine(serre); svg = $('#cabine svg'); }
  const exces = excesPage();
  if (exces > 0) svg.style.maxHeight = Math.max(140, Math.floor(svg.getBoundingClientRect().height - exces)) + 'px';
  allongerNez(svg, true);
}
// v1.35 (C161 à C163, C167) : nez long (PC) dans la place libre à gauche du dessin, à la MÊME échelle : le cadre du dessin
// est élargi d'autant des deux côtés (le dessin reste centré : la cabine et le JS ne bougent pas, la hauteur ne change pas).
// Le nez s'allonge selon la place (jusqu'à NEZ_LONG_EN_PLUS) ; nez court sur écran tactile (iPad) et quand il n'y a pas
// assez de place (PC dont la page est assez haute pour que l'avion remplisse toute la largeur).
function allongerNez(svg, essayer) {
  const vb = svg.viewBox.baseVal, N = Number(svg.dataset.nezPlus) || 0;
  if (N) svg.setAttribute('viewBox', `${vb.x + N} ${vb.y} ${vb.width - 2 * N} ${vb.height}`);
  delete svg.dataset.nezPlus; svg.dataset.nez = 'court';
  const court = svg.querySelector('.nez-court'), long = svg.querySelector('.nez-long');
  if (court) court.removeAttribute('display'); if (long) long.setAttribute('display', 'none');
  if (!essayer || !court || !long) return;
  if (matchMedia('(pointer: coarse)').matches) return; // écran tactile (iPad) : toujours le nez court
  const r = svg.getBoundingClientRect(), b = svg.viewBox.baseVal;
  const echelle = Math.min(r.width / b.width, r.height / b.height);
  if (!(echelle > 0)) return;
  const plus = Math.min(NEZ_LONG_EN_PLUS, Math.floor((r.width / echelle - b.width) / 2 - 1)); // place libre de chaque côté
  if (plus < NEZ_LONG_MIN) return;
  svg.setAttribute('viewBox', `${b.x - plus} ${b.y} ${b.width + 2 * plus} ${b.height}`);
  if (long.dataset.plus !== String(plus)) { long.innerHTML = nezLong(plus); long.dataset.plus = plus; }
  svg.dataset.nezPlus = plus; svg.dataset.nez = 'long'; court.setAttribute('display', 'none'); long.removeAttribute('display');
}
let ajustement = 0;
function reajusterAvion() { cancelAnimationFrame(ajustement); ajustement = requestAnimationFrame(() => { if (R && R.ok) ajusterAvion(); }); }
if (typeof ResizeObserver === 'function') new ResizeObserver(reajusterAvion).observe(document.body);
if (window.visualViewport) visualViewport.addEventListener('resize', reajusterAvion);
window.addEventListener('orientationchange', reajusterAvion);
window.addEventListener('pageshow', reajusterAvion);
document.addEventListener('visibilitychange', reajusterAvion);
document.addEventListener('focusout', () => setTimeout(reajusterAvion, 300)); // clavier refermé
// v1.51 (C185) : iPad : après le clavier ou une fenêtre, la page peut rester décalée de quelques points : remise en haut.
// Jamais pendant une saisie, ni quand la page défile vraiment (téléphone, petite fenêtre de PC).
function remettreEnHaut() {
  const a = document.activeElement;
  if (tel() || (a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) || excesPage() > 0) return;
  window.scrollTo(0, 0);
}
document.addEventListener('focusout', () => setTimeout(remettreEnHaut, 320));
if (window.visualViewport) visualViewport.addEventListener('resize', () => setTimeout(remettreEnHaut, 60));
if (document.fonts && document.fonts.ready) document.fonts.ready.then(reajusterAvion);

// Une modification du pilote : l'étape rejoint la mission en cours (n° de FDM du menu) si elle n'en a pas.
// v1.15 (C82) : une étape d'avant la 1.15 est convertie au nouvel ordre des sièges avant sa première modification
// v1.41 (C173) : une place de PSC changée ici est réglée à la main : l'import ne la change plus (fn renvoie SANS_PSC : déjà noté)
const SANS_PSC = Symbol('psc');
function changer(fn) {
  migrerSieges(E);
  const v = E.version, avant = photoPsc();
  if (fn() !== SANS_PSC && E.version === v) Psc.noterMain(E, avant, photoPsc());
  rattacher(E); sauver(); rendre();
}
/** Occupant d'une place de PSC de l'étape E ('' : libre) ; 1er rang : bagages du rang compris dans la photo. */
function etatPsc(x) {
  const d = DEF[E.version], ch = charges(E), s = d.stewards.find(y => y.pos === x);
  if (x === 'js') return Number(ch[d.co.A]) ? 'A' : Number(ch[d.co.E]) ? 'E' : '';
  if (x === 'av' || x === 'arr') return s && Number(ch[s.cle]) ? 'S' : '';
  if (!d.rangs.length) return '';
  const r = lireSieges(d.rangs[0]);
  return r.cargo ? 'C' : String(r.arr[x === 'r1h' ? 1 : 2] ?? ''); // rang cargo : pris en entier (le cargo n'est jamais touché)
}
function photoPsc() {
  const d = DEF[E.version], b = d.rangs.length ? Number(charges(E)[d.rangs[0].B]) || 0 : 0;
  return Object.fromEntries(Psc.placesDe(E.version).map(x => [x, etatPsc(x) + (x[0] === 'r' ? `|${b}` : '')]));
}
function mettrePsc(x, oui) {
  const d = DEF[E.version], ch = charges(E);
  if (x === 'r1h' || x === 'r1b') { const s = lireSieges(d.rangs[0]); s.arr[x === 'r1h' ? 1 : 2] = oui ? 'A' : ''; ecrireRang(d.rangs[0], s.arr); return; }
  const k = x === 'js' ? d.co.A : d.stewards.find(y => y.pos === x).cle;
  if (oui) ch[k] = 1; else delete ch[k];
}
/** v1.41 (C174) : version changée : PSC replacés selon sa règle, avec les valeurs du dernier import (sans réseau), sauf si le
 *  pilote en a touché. Renvoie ce qu'il faut signaler ('' : rien). */
function replacerPsc(de) {
  const psc = E.suivi && E.suivi.psc;
  if (!psc || de === E.version || Psc.toucheMain(E)) return '';
  const plan = planPsc(E, psc);
  poserPsc(E, plan);
  return plan.notes.join(' · ');
}
/** Fait fn comme si l'étape x était ouverte. */
function surEtape(x, fn) { const garde = E; E = x; try { return fn(); } finally { E = garde; } }
const planPsc = (x, psc) => surEtape(x, () => Psc.preparerPsc(x, psc, etatPsc));
function poserPsc(x, plan) {
  surEtape(x, () => {
    if (plan.poser.length || plan.retirer.length) migrerSieges(x);
    plan.retirer.forEach(p => mettrePsc(p, false));
    Psc.noterImport(x, plan, etatPsc);
    plan.poser.forEach(p => mettrePsc(p, true));
  });
}
function rattacher(e) { const f = Sync.cle(M()); if (!e.fdm && f) e.fdm = f; } // v1.13 : clé de partage de la mission ouverte

// ------------------------------------------------------------ fenêtres
function ouvrir(html, large = false) {
  const f = $('#fenetre');
  f.innerHTML = html; f.classList.toggle('large', large === true); f.classList.toggle('centree', large === 'centree');
  f.hidden = false; $('#voile').hidden = false;
  f.scrollTop = 0;
  return f;
}
function fermer() {
  $('#fenetre').hidden = true; $('#voile').hidden = true; $('#fenetre').innerHTML = '';
  $('#fenetre').classList.remove('devant'); $('#voile').classList.remove('devant');
  remettreEnHaut();
  if (fermer.apres) { const f = fermer.apres; fermer.apres = null; f(); }
}
$('#voile').addEventListener('click', fermer);

const CLAVIER = ['1', '2', '3', '4', '5', '⌫', '6', '7', '8', '9', '0', 'C'];
// v1.15 (C87) : touches carrées blanches à bord jaune, ⌫ et C sur jaune plus soutenu ; la case kg et le clavier sont
// regroupés dans un cadre jaune pâle (cadreClavier), dans TOUTES les fenêtres qui ont un clavier
const touches = () => `<div class="kp">${CLAVIER.map(t => `<button data-t="${t}"${t === 'C' || t === '⌫' ? ' class="c"' : ''}>${t}</button>`).join('')}</div>`;
const cadreClavier = (haut, clavier = true) => `<div class="cadre-kp">${haut}${clavier ? touches() : ''}</div>`;
function brancherClavier(f, lireV, ecrireV) {
  let neuf = true; // la première touche chiffre remplace la valeur affichée (comme une calculatrice)
  f.querySelectorAll('.kp button').forEach(b => b.addEventListener('click', () => {
    let s = lireV();
    const t = b.dataset.t;
    if (/\d/.test(t) && neuf) s = '';
    neuf = false;
    if (t === 'C') s = ''; else if (t === '⌫') s = s.slice(0, -1); else if (s.length < 6) s = (s === '0' ? '' : s) + t;
    ecrireV(s);
  }));
}

/** Pavé numérique en kg. */
function pave(titre, valeur, ok, opt = {}) {
  let s = valeur === null || valeur === undefined || valeur === '' ? '' : String(Math.round(Number(valeur)));
  const f = ouvrir(`<div class="entete-f"><h2>${echap(titre)}</h2><span class="note">${echap(opt.info || 'kg')}</span></div>
${cadreClavier(`<div class="affiche" id="pv">${caseKg(s)}</div>`)}
<div id="pv-barres">${opt.barres ? opt.barres(s) : ''}</div>
${opt.note ? `<div class="note" style="margin-top:6px">${echap(opt.note)}</div>` : ''}
<div class="actions">${opt.remettre ? `<button class="act neutre" id="pv-r">${echap(opt.remettre)}</button>` : ''}<button class="act annuler" id="pv-a">Annuler</button><button class="act ok" id="pv-ok">OK</button></div>`);
  const aff = f.querySelector('#pv');
  brancherClavier(f, () => s, x => { s = x; aff.innerHTML = caseKg(s); if (opt.barres) f.querySelector('#pv-barres').innerHTML = opt.barres(s); });
  f.querySelector('#pv-a').onclick = fermer;
  if (opt.remettre) f.querySelector('#pv-r').onclick = () => { fermer(); opt.surRemettre(); };
  f.querySelector('#pv-ok').onclick = () => { fermer(); ok(s === '' ? null : Number(s)); };
}

/** Petite barre « masse / max » d'une soute (même style que la case Masses). max null : « pas de max ». */
function barreSoute(nom, masse, max) {
  if (max === null || max === undefined) {
    return `<div class="bsoute" data-max="aucun"><div class="gl"><span class="nom">${echap(nom)}</span><span class="m"><b>${kg(masse)} kg</b><span class="sansmax">pas de max</span></span></div></div>`;
  }
  const marge = max - masse;
  // v1.30 (C147) : vert si masse ≤ max, rouge au-delà (plus d'orange)
  const coul = marge < 0 ? '#c4161c' : '#16a34a';
  const coulT = marge < 0 ? '#c4161c' : '#137a2f';
  const l = Math.max(0, Math.min(100, (masse / max) * 100));
  return `<div class="bsoute" data-max="${max}"><div class="gl"><span class="nom">${echap(nom)}</span><span class="m"><b>${kg(masse)} kg</b><span class="mx">/ ${kg(max)} kg max</span></span></div>
<div class="gb"><div class="fill" style="width:${l}%;background:${coul}"></div><span class="trait-max"></span></div>
<div class="gs">${marge < 0 ? 'dépassement' : 'reste'} <b style="color:${coulT}">${kg(Math.abs(marge))} kg</b></div></div>`;
}

/** Barres de la fenêtre d'une soute, recalculées pendant la frappe (txt = valeur tapée). */
function barresSoute(type, cle, txt) {
  const v = E.version, d = DEF[v], c = R.c, x = Number(txt) || 0;
  const mx = id => maxSoute(v, E.indicatif, id);
  // v1.15 (C85) : « M80 » au lieu de « MILAN 80 »
  const note = `<div class="note">Max du tableur (${echap(indicatifCourt(E.indicatif))}, ${NOM_VERSION[v]}).</div>`;
  // v1.15 (C85) : rappel des masses du matériel de palette (texte seul, aucun calcul)
  if (type === 'palette') return barreSoute('Palette', x, mx('palette')) + '<div class="info-palette">Palette 32 kg / Couverture 17 kg / Filet 9 kg / 2 Chaussettes 78 kg</div>' + note;
  if (type === 'retardant') return barreSoute(d.retardant.nom, x, mx('retardant')) + note;
  const so = d.soutes.find(t => t.id === cle);
  const lest = c.H9;
  const s3 = d.soutes.find(t => t.id === 'cpt3'), s4 = d.soutes.find(t => t.id === 'cpt4');
  if (so.id === 'pend') return barreSoute(`Penderie (${so.base} de base + ${kg(x)})`, so.base + x, mx('pend')) + note;
  if (so.id === 'cpt3' || so.id === 'cpt4') {
    const v3 = so.id === 'cpt3' ? x : c['S' + s3.r], v4 = so.id === 'cpt4' ? x + lest : c['S' + s4.r];
    let h = so.id === 'cpt3' ? barreSoute('CPT 3', v3, mx('cpt3')) : barreSoute(`CPT 4 (dont lest ${kg(lest)})`, v4, mx('cpt4'));
    if (mx('cpt34') !== null) h += barreSoute(`CPT 3 + CPT 4 (dont lest ${kg(lest)})`, v3 + v4, mx('cpt34'));
    return h + note;
  }
  const nom = c && so.nomCase && typeof c[so.nomCase] === 'string' ? c[so.nomCase] : so.nom;
  return barreSoute(nom, x, mx(so.id)) + note;
}

/** Fenêtre d'un rang (maquette v23 : passagers, bagages des passagers, ou cargo). */
function fenetreRang(i) {
  const d = DEF[E.version], rg = d.rangs[i], ch = charges(E), bg = bagages();
  const n = k => Number(ch[k]) || 0;
  const nom = j => (R.c && R.c['I' + d.rangs[j].r] !== undefined ? R.c['I' + d.rangs[j].r] : j + 1);
  const s0 = lireSieges(rg, ch), cargo = s0.cargo, meta = bg[rg.B];
  // bagages posés sur des sièges (fenêtre du siège) : gardés, placés après les passagers
  const sacs = s0.sacs, kgSacs = somme(sacs), bagPax = cargo ? 0 : n(rg.B) - kgSacs;
  const st = { mode: cargo ? 'cargo' : 'pax', a: n(rg.A), e: n(rg.E), b: cargo ? String(n(rg.B)) : '',
    n: bagPax > 0 ? (meta ? meta.n : 1) : 0, p: bagPax > 0 ? String(meta ? meta.p : bagPax) : '',
    nc: cargo ? s0.nCargo : rg.sieges, clavier: false, repro: new Set() };
  const f = ouvrir('<div id="rg"></div>');
  const zone = f.querySelector('#rg');
  const poidsManquant = () => st.mode === 'pax' && st.n > 0 && !(Number(st.p) > 0);
  // ce que fera « OK » : le rang et les rangs cochés reçoivent le chargement (sauf manque de sièges)
  const appliquer = (cible, cibleBag = null, cibleSieges = null) => {
    const refus = [];
    for (const j of [i, ...st.repro]) {
      const r = d.rangs[j];
      if (st.mode === 'pax' && st.a + st.e + sacs.length > r.sieges) { refus.push(nom(j)); continue; }
      delete cible[r.A]; delete cible[r.E]; delete cible[r.B];
      if (cibleBag) delete cibleBag[r.B];
      if (cibleSieges) delete cibleSieges[r.B];
      if (st.mode === 'pax') {
        if (st.a) cible[r.A] = st.a; if (st.e) cible[r.E] = st.e;
        const bp = st.n && Number(st.p) ? st.n * Number(st.p) : 0;
        if (bp + kgSacs) cible[r.B] = bp + kgSacs;
        if (bp && cibleBag) cibleBag[r.B] = { n: st.n, p: Number(st.p) };
        // v1.15 (C82) : sièges placés dans l'ordre de remplissage : adultes, puis enfants, puis bagages posés sur les sièges
        const arr = placer(r.sieges, [...Array(st.a).fill('A'), ...Array(st.e).fill('E'), ...sacs]);
        if (cibleSieges && arr.some(x => x !== '')) cibleSieges[r.B] = arr;
      } else if (Number(st.b)) {
        cible[r.B] = Number(st.b);
        // v1.15 (C81) : cargo sur N sièges (placés dans l'ordre C82) ; tous les sièges : rien de mémorisé (comme avant)
        const k = Math.min(st.nc, r.sieges);
        if (cibleSieges && k < r.sieges) cibleSieges[r.B] = placerCargo(r.sieges, k);
      }
    }
    return refus;
  };
  // v1.17 (C96) : en-tête : case passagers (bleu) + case cargo (marron) de TOUT l'avion, comme si on validait maintenant
  // (rang en cours + « Reproduire aux rangs ») ; mise à jour pendant la frappe
  function entete() {
    const apres = { ...ch }; appliquer(apres);
    const t = totaux(d, apres, r => nom(d.rangs.indexOf(r)));
    // v1.21 (C121) : même présentation en colonnes que les pastilles ; la case cargo passe sur toute la largeur sous
    // « Rang N », sur 2 lignes de colonnes au-delà de 6 éléments (6 tiennent sur une ligne : fenêtre moins haute) ; rangs et lest en petite ligne entière
    const dc = detailCargo(d, t).map(([n, v]) => [nomCourt(n), v]), parLigne = dc.length > 6 ? Math.ceil(dc.length / 2) : dc.length;
    const lignes = []; for (let k = 0; k < dc.length; k += parLigne) lignes.push(`<span class="det">${colonnes(dc.slice(k, k + parLigne))}</span>`);
    const l2 = [t.rangs.length ? `${t.rangs.length > 1 ? 'rangs' : 'rang'} ${plagesRangs(t.rangs)}` : '', t.lest ? `lest ${kg(t.lest)} kg non compté` : ''].filter(Boolean).join(' · ');
    return `<div class="total-avion" id="rg-total"><b>${t.a + t.e} pax ${kg(t.paxKg)} kg</b><span class="det">${colonnes(detailPax(t))}</span></div>`
      + `<div class="total-cargo${dc.length <= 4 ? ' en-ligne' : ''}" id="rg-cargo"><b>Cargo ${kg(t.cargo)} kg</b><span id="rg-cargo-det">${lignes.join('')}</span>${l2 ? `<span id="rg-cargo-l2" class="l2">${l2}</span>` : ''}</div>`;
  }
  const majEntete = () => { zone.querySelector('.totaux-f').innerHTML = entete(); };
  // pendant la frappe du poids : mise à jour sur place (le pavé reste branché)
  function majPoids() {
    majEntete();
    const bagT = st.n * (Number(st.p) || 0);
    const bp = zone.querySelector('#rg-p');
    bp.innerHTML = caseKg(st.p);
    zone.querySelector('#rg-bt').textContent = `= ${kg(bagT)} kg pour le rang`;
    zone.querySelector('#rg-tot').innerHTML = `Total du rang : ${st.a} × 85 + ${st.e} × 35 + <b class="brun">${st.n} × ${kg(Number(st.p) || 0)} bagages</b>${kgSacs ? ` + <b class="brun">${kg(kgSacs)} sur sièges</b>` : ''} = <b>${kg(st.a * 85 + st.e * 35 + bagT + kgSacs)} kg</b>`;
  }
  function dessin() {
    const places = rg.sieges - sacs.length;
    st.n = Math.min(st.n, st.a + st.e);
    const btn = (type, k) => {
      const dis = type === 'a' ? k + st.e > places : type === 'e' ? st.a + k > places : k > st.a + st.e;
      const on = st[type === 'g' ? 'n' : type] === k;
      return `<button class="nbt${on ? ' ' + type : ''}" data-${type}="${k}"${dis ? ' disabled' : ''}>${k}</button>`;
    };
    // v1.28 (C144) : le rang zone hélice (encadré en rouge sur le dessin) a sa pastille entourée de pointillés rouges
    const hel = j => (j === d.helice ? ' helice' : '');
    const chips = d.rangs.map((_, j) => j === i ? `<span class="ch cur${hel(j)}">${nom(j)}</span>` : `<button class="ch${st.repro.has(j) ? ' sel' : ''}${hel(j)}" data-j="${j}">${st.repro.has(j) ? '✓ ' : ''}${nom(j)}</button>`).join('');
    const choisis = [...st.repro].sort((x, y) => x - y).map(nom);
    const bagT = st.n * (Number(st.p) || 0);
    const quoi = st.mode === 'pax' ? `${pluriel(st.a, 'adulte')} et ${pluriel(st.e, 'enfant')}${st.n ? ` (${st.n} × ${kg(Number(st.p) || 0)} kg de bagages)` : ''}` : `${st.b || 0} kg sur ${pluriel(st.nc, 'siège')}`;
    // C81 : boutons 1 à N (petits sièges dessinés de haut en bas du rang, marron = occupés par le cargo, dans l'ordre
    // du cargo comme sur le dessin, v1.16 C92 : 2 = hublot + couloir côté haut, 3 = + hublot côté bas)
    const btnCargo = k => `<button class="nc-bt${st.nc === k ? ' on' : ''}" data-nc="${k}"><b>${k}</b><span class="nc-mini">${placerCargo(rg.sieges, k).map(x => `<i${x === 'C' ? ' class="p"' : ''}></i>`).join('')}</span></button>`;
    zone.innerHTML = `<div class="entete-f"><h2>Rang ${nom(i)}</h2><div class="totaux-f">${entete()}</div></div>
<div class="bascule"><button data-mode="pax" class="${st.mode === 'pax' ? 'pax' : ''}">PAX</button><button data-mode="cargo" class="${st.mode === 'cargo' ? 'cargo' : ''}">CARGO</button></div>
${st.mode === 'pax' ? `<div class="lab">Adultes <span class="note">(85 kg)</span></div><div>${[0, 1, 2, 3, 4].map(k => btn('a', k)).join('')}</div>
<div class="lab">Enfants <span class="note">(35 kg)</span></div><div>${[0, 1, 2, 3, 4].map(k => btn('e', k)).join('')}</div>
<div class="lab">Bagages <span class="note">(nombre de passagers avec bagage)</span></div><div>${[0, 1, 2, 3, 4].map(k => btn('g', k)).join('')}</div>
${st.n ? cadreClavier(`<div class="poids-ligne"><span>Poids par bagage</span><button class="poids-bag${st.clavier ? ' actif' : ''}" id="rg-p">${caseKg(st.p)}</button><span class="brun" id="rg-bt">= ${kg(bagT)} kg pour le rang</span></div>`, st.clavier) : ''}
${sacs.length ? `<div class="note brun" id="rg-sacs" style="margin-top:4px">Bagages posés sur les sièges : ${sacs.length} (${kg(kgSacs)} kg) · appui long sur le siège pour les changer</div>` : ''}
<div class="note" id="rg-tot" style="margin-top:6px">Total du rang : ${st.a} × 85 + ${st.e} × 35${st.n ? ` + <b class="brun">${st.n} × ${kg(Number(st.p) || 0)} bagages</b>` : ''}${kgSacs ? ` + <b class="brun">${kg(kgSacs)} sur sièges</b>` : ''} = <b>${kg(st.a * 85 + st.e * 35 + bagT + kgSacs)} kg</b></div>`
    : `${rg.sieges > 1 ? `<div class="lab">Sièges occupés par le cargo <span class="note">(sur les ${rg.sieges} du rang)</span></div><div class="nc-ligne">${Array.from({ length: rg.sieges }, (_, k) => btnCargo(k + 1)).join('')}</div>` : ''}
<div class="lab">Cargo sur ${rg.sieges > 1 ? 'ces sièges' : 'le siège'} (kg)</div>${cadreClavier(`<div class="affiche" id="rg-b">${caseKg(st.b)}</div>`)}`}
<div class="lab">Reproduire ce chargement aux rangs <span class="note" style="font-weight:400">· touche les rangs voulus</span></div><div>${chips}</div>
${choisis.length ? `<div class="note" style="margin-top:4px">Les rangs ${choisis.join(', ')} reçoivent aussi ${quoi}. Retoucher un rang le désélectionne.</div>` : ''}
<div class="actions"><button class="act vider" id="rg-v">Vider le rang</button><button class="act annuler" id="rg-a">Annuler</button><button class="act ok" id="rg-ok">OK</button></div>`;
    zone.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { st.mode = b.dataset.mode; st.clavier = false; dessin(); });
    zone.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { st.a = Number(b.dataset.a); dessin(); });
    zone.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { st.e = Number(b.dataset.e); dessin(); });
    zone.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { st.n = Number(b.dataset.g); if (st.n && !(Number(st.p) > 0)) st.clavier = true; dessin(); });
    zone.querySelectorAll('[data-nc]').forEach(b => b.onclick = () => { st.nc = Number(b.dataset.nc); dessin(); });
    zone.querySelectorAll('[data-j]').forEach(b => b.onclick = () => { const j = Number(b.dataset.j); st.repro.has(j) ? st.repro.delete(j) : st.repro.add(j); dessin(); });
    const bp = zone.querySelector('#rg-p');
    if (bp) bp.onclick = () => { st.clavier = !st.clavier; dessin(); };
    if (st.mode === 'cargo') brancherClavier(zone, () => st.b, x => { st.b = x; zone.querySelector('#rg-b').innerHTML = caseKg(x); majEntete(); });
    else if (st.clavier) brancherClavier(zone, () => st.p, x => { st.p = x; majPoids(); });
    zone.querySelector('#rg-v').onclick = () => { fermer(); changer(() => { const r = d.rangs[i]; delete ch[r.A]; delete ch[r.E]; delete ch[r.B]; delete bg[r.B]; delete sieges()[r.B]; }); };
    zone.querySelector('#rg-a').onclick = fermer; // rien ne change, rangs cochés compris
    zone.querySelector('#rg-ok').onclick = () => {
      if (poidsManquant()) { st.clavier = true; dessin(); toast('Tape le poids par bagage (ou mets Bagages à 0).'); return; }
      let refus = [];
      fermer();
      if (st.mode === 'pax' && st.n) noterPoids(st.p);
      changer(() => { refus = appliquer(ch, bg, sieges()); });
      if (refus.length) toast(`Pas assez de sièges au rang ${refus.join(', ')} : rang laissé tel quel.`);
    };
  }
  dessin();
}

// Toucher un siège : vide → adulte → enfant → vide. Rang CARGO : fenêtre du rang (le cargo n'est pas perdu).
// Siège portant un bagage : fenêtre du siège (le bagage n'est pas perdu).
function tournerSiege(i, j) {
  const rg = DEF[E.version].rangs[i], s = lireSieges(rg);
  if (s.cargo) return fenetreRang(i);
  const x = s.arr[j];
  if (estSac(x)) return fenetreSiege(i, j);
  s.arr[j] = x === '' ? 'A' : x === 'A' ? 'E' : '';
  changer(() => ecrireRang(rg, s.arr));
}
/** Fenêtre d'un siège (appui long) : Vide, Adulte, Enfant ou Bagage (poids au clavier). */
function fenetreSiege(i, j) {
  const d = DEF[E.version], rg = d.rangs[i], s = lireSieges(rg);
  if (s.cargo) return fenetreRang(i);
  const nom = R.c && R.c['I' + rg.r] !== undefined ? R.c['I' + rg.r] : i + 1;
  const place = (rg.sieges === 4 ? ['hublot', 'couloir', 'couloir', 'hublot'] : rg.sieges === 2 ? ['couloir', 'hublot'] : ['hublot'])[j];
  const x = s.arr[j];
  const st = { c: estSac(x) ? 'B' : x || 'v', p: estSac(x) ? String(x) : dernierPoids() };
  const f = ouvrir('<div id="sg"></div>');
  const zone = f.querySelector('#sg');
  const CHOIX = [['v', 'Vide'], ['A', 'Adulte 85 kg'], ['E', 'Enfant 35 kg'], ['B', 'Bagage']];
  function dessin() {
    zone.innerHTML = `<div class="entete-f"><h2>Rang ${nom} · siège ${j + 1} <span class="note">(${place})</span></h2></div>
<div class="choix-siege">${CHOIX.map(([k, t]) => `<button data-c="${k}" class="${st.c === k ? 'on' : ''}">${siegeMini(k)}<span>${t}</span></button>`).join('')}</div>
${st.c === 'B' ? cadreClavier(`<div class="poids-ligne"><span>Poids du bagage</span><span class="poids-bag actif" id="sg-p">${caseKg(st.p)}</span></div>`) : ''}
<div class="actions"><button class="act annuler" id="sg-a">Annuler</button><button class="act ok" id="sg-ok">OK</button></div>`;
    zone.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { st.c = b.dataset.c; dessin(); });
    if (st.c === 'B') brancherClavier(zone, () => st.p, v => { st.p = v; zone.querySelector('#sg-p').innerHTML = caseKg(v); });
    zone.querySelector('#sg-a').onclick = fermer;
    zone.querySelector('#sg-ok').onclick = () => {
      if (st.c === 'B' && !(Number(st.p) > 0)) { toast('Tape le poids du bagage.'); return; }
      if (st.c === 'B') noterPoids(st.p);
      s.arr[j] = st.c === 'v' ? '' : st.c === 'B' ? Number(st.p) : st.c;
      fermer();
      changer(() => ecrireRang(rg, s.arr));
    };
  }
  dessin();
}

function touchCabine(k) {
  const d = DEF[E.version], ch = charges(E);
  const [type, arg, arg2] = k.split(':');
  if (type === 'rang') return fenetreRang(Number(arg));
  if (type === 'siege') return tournerSiege(Number(arg), Number(arg2));
  if (type === 'co') {
    return changer(() => {
      const a = Number(ch[d.co.A]) || 0, e = Number(ch[d.co.E]) || 0;
      delete ch[d.co.A]; delete ch[d.co.E];
      if (!a && !e) ch[d.co.A] = 1; else if (a) ch[d.co.E] = 1;
    });
  }
  if (type === 'steward') return changer(() => { if (Number(ch[arg])) delete ch[arg]; else ch[arg] = 1; });
  if (type === 'soute') {
    const s = d.soutes.find(x => x.id === arg);
    const nom = R.c && s.nomCase && typeof R.c[s.nomCase] === 'string' ? R.c[s.nomCase] : s.nom;
    const info = s.base ? `kg en plus des ${s.base} kg de base` : s.lest ? `kg, sans le lest (${kg(R.c.H9)} kg ajoutés)` : 'kg';
    return pave(nom + (s.sous ? ` (${s.sous})` : ''), ch[s.cle], v => changer(() => { if (v) ch[s.cle] = v; else delete ch[s.cle]; }), { info, avion: true, barres: t => barresSoute('soute', s.id, t) });
  }
  if (type === 'palette') {
    const p = d.palettes.find(x => x.cle === arg);
    return pave(`Palette ${p.n}`, ch[p.cle], v => changer(() => { if (v) ch[p.cle] = v; else delete ch[p.cle]; }), { avion: true, barres: t => barresSoute('palette', p.cle, t) });
  }
  if (type === 'retardant') return pave(d.retardant.nom, ch[d.retardant.cle], v => changer(() => { if (v) ch[d.retardant.cle] = v; else delete ch[d.retardant.cle]; }), { avion: true, barres: t => barresSoute('retardant', null, t) });
}

// ------------------------------------------------------------ détail du calcul (feuilles du tableur)
const pagesDe = (x, r) => pagesImpression(x.version, r.lire, r.rouges, mesure, dessinImage);
const pagesEnCours = () => pagesDe(E, R);
// ------------------------------------------------------------ impression
// Nom du PDF (v1.48, C183 : « W&B » devant) : trajet de l'étape + révision du tableur (même source que « Rév. 34 » du bandeau).
function nomFichier() {
  const t = (E.trajet || '').replace(/[-/]+$/, '').replace(/[\\/:*?"<>|]/g, ' ').trim();
  return `W&B ${t || 'Centrage'} rév. ${revActive()}.pdf`;
}
/** v1.47 (C181) : toutes les étapes : n° de FDM (« / » interdit dans un nom de fichier : « - ») ou nom de la mission. */
function nomFichierTout() {
  const t = Missions.nomAffiche(M()).replace(/[\\/]/g, '-').replace(/[:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();
  return `W&B ${t || 'Mission'} toutes étapes rév. ${revActive()}.pdf`;
}
// Écran plein écran « Feuille de centrage » : les 4 pages A4 l'une sous l'autre.
// Le PDF est préparé dès l'ouverture : « Partager » appelle la feuille de partage tout de suite
// (iPad : elle doit s'ouvrir dans le geste du doigt).
let pdfPret = null;
// v1.47 (C181) : PDF de toutes les étapes, préparé aussi dès l'ouverture, après celui de l'étape : { n, fichier, blocage }.
// Son bouton ne s'allume qu'une fois le PDF prêt : le toucher ouvre donc le partage tout de suite.
let pdfTout = null;
const creerPDF = (pages, nom) => documentPDF(window.PDFLib, pages, nom.replace(/\.pdf$/, '')).then(o => new File([o], nom, { type: 'application/pdf' }));
function preparerTout() {
  const t = etapesDuJour(), o = { n: t.length, fichier: null, blocage: '' };
  if (o.n < 2) return o;
  const nom = nomFichierTout(), actuel = () => pdfTout === o;
  (async () => {
    await pdfPret.catch(() => {});
    const pages = [];
    for (const [i, y] of t.entries()) {
      await new Promise(ok => setTimeout(ok)); // l'écran reste disponible entre deux étapes
      if (!actuel()) return;
      const x = y.id === E.id ? E : surSaVersion(y), r = calculerTout(x);
      // jamais un PDF « toutes étapes » où il en manque une
      if (!r.ok) { o.blocage = `Étape ${nEtape(x, t, i)} : ${r.message}`; return; }
      pages.push(...pagesDe(x, r));
    }
    const f = await creerPDF(pages, nom);
    if (actuel()) o.fichier = f;
  })().catch(e => { o.blocage = `Le PDF n'a pas pu être créé : ${e.message}`; }).then(() => { if (actuel()) majChoixPartage(); });
  return o;
}
function majChoixPartage() {
  const b = $('#pa-tout');
  if (!b || !pdfTout) return;
  b.disabled = !pdfTout.fichier;
  b.textContent = `Toutes les étapes (${pdfTout.n})${pdfTout.fichier || pdfTout.blocage ? '' : ' : préparation…'}`;
  $('#pa-note').textContent = pdfTout.blocage; $('#pa-note').hidden = !pdfTout.blocage;
}
/** « Partager / Imprimer » : cette étape ou toutes (une seule étape dans la mission : aucune question). */
function choisirPartage() {
  if (!pdfTout || pdfTout.n < 2) { partager(pdfPret); return; }
  const f = devant(ouvrir(`<div class="entete-f"><h2>Partager / Imprimer</h2></div>
<div class="choix-partage"><button class="btn" id="pa-une" type="button">Cette étape</button><button class="btn" id="pa-tout" type="button"></button>
<p class="note-mission" id="pa-note" hidden></p><button class="act annuler" id="pa-non" type="button">Annuler</button></div>`));
  majChoixPartage();
  f.querySelector('#pa-non').onclick = fermer;
  f.querySelector('#pa-une').onclick = () => { const p = pdfPret; fermer(); partager(p); };
  f.querySelector('#pa-tout').onclick = () => { const p = pdfTout && pdfTout.fichier; if (p) { fermer(); partager(p); } };
}
function ouvrirFeuille() {
  fermerMenu();
  if (!R || !R.ok) { toast('Rien à montrer : version indisponible pour cet avion.'); return; }
  const pages = pagesEnCours();
  $('#f-pages').innerHTML = pages.map(p => `<div class="page-a4">${pageSVG(p)}</div>`).join('');
  $('#f-nom').textContent = nomFichier();
  $('#feuille').hidden = false; $('#f-pages').scrollTop = 0;
  document.body.classList.add('sans-defil');
  const nom = nomFichier();
  pdfPret = creerPDF(pages, nom);
  pdfPret.catch(() => {});
  pdfTout = preparerTout();
}
function fermerFeuille() { $('#feuille').hidden = true; $('#f-pages').innerHTML = ''; document.body.classList.remove('sans-defil'); pdfPret = null; pdfTout = null; remettreEnHaut(); }
async function partager(pret) {
  try {
    const fichier = await pret;
    if (navigator.canShare && navigator.canShare({ files: [fichier] })) {
      try { await navigator.share({ files: [fichier], title: fichier.name }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(fichier);
    const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.download = fichier.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) {
    toast('Le PDF n\'a pas pu être créé : ' + e.message, 6000);
  }
}

// ------------------------------------------------------------ liste des centrages
// Ordre fixe : date du vol (la plus récente en haut), puis n° de vol croissant ; à égalité, ordre de création.
const numVol = x => (/^\d+$/.test(x.vol || '') ? Number(x.vol) : Infinity);
const parVol = (x, y) => numVol(x) - numVol(y) || (x.cree || 0) - (y.cree || 0);
function trier(t) {
  const d = x => serieDate(x.date) ?? -Infinity;
  return [...t].sort((x, y) => d(y) - d(x) || parVol(x, y));
}
/** v1.13 (C69) : étapes de la MISSION ouverte (avant : centrages du même jour).
 * v1.36 (C168) : ordre de la mission, jamais la date (changer la date d'une étape ne la déplace plus) : n° d'étape (case
 * « vol ») si toutes les étapes ont un n° différent, sinon ordre de création (une étape insérée prend sa place, voir
 * insererEtape). */
function trierEtapes(t) {
  const nums = t.map(numero), parNumero = nums.every(v => v !== null) && new Set(nums).size === nums.length;
  return t.sort((x, y) => (parNumero ? numero(x) - numero(y) : 0) || (x.cree || 0) - (y.cree || 0));
}
function etapesDuJour() {
  const t = Missions.etapesDe(M().id);
  if (!t.some(x => x.id === E.id)) t.push(E);
  return trierEtapes(t);
}
// v1.14 (C74) : le n° d'étape = le n° de vol (case « vol ») ; la 1re étape porte n'importe quel n°, les suivantes = n°
// précédent + 1. Si la numérotation de la mission suit bien (n° entiers croissants), le haut affiche « Étape n° / n° de la
// dernière » ; sinon (anciennes données) la position dans la mission.
const numero = x => (/^\d+$/.test(String(x.vol ?? '')) ? Number(x.vol) : null);
function numerotee(t) { return t.length && t.every((x, i) => numero(x) !== null && (i === 0 || numero(x) === numero(t[i - 1]) + 1)); }
function nEtape(x, t, i) { return numerotee(t) ? numero(x) : i + 1; }
function rendreEtapes() {
  const t = etapesDuJour(), i = t.findIndex(x => x.id === E.id);
  // v1.51 : le texte est changé sans remplacer son nœud : sinon le toucher en cours (qui valide le n° de vol) est perdu
  const bl = $('#btn-liste'), txt = `Étape ${nEtape(E, t, i)} / ${nEtape(t[t.length - 1], t, t.length - 1)}`;
  if (bl.firstChild) bl.firstChild.data = txt; else bl.textContent = txt;
  $('#et-prec').disabled = i <= 0; $('#et-suiv').disabled = i >= t.length - 1;
}
function allerEtape(sens) {
  sauver(); // l'étape en cours est enregistrée d'abord
  const t = etapesDuJour(), i = t.findIndex(x => x.id === E.id), x = t[i + sens];
  if (!x) return;
  E = surSaVersion(Stock.lire(x.id) || x); sauver(); rendre();
}
/** Renumérote la liste t (dans cet ordre) : base, base + 1… ; les n° changés sont enregistrés (et partiront à la MAJ). */
function renumeroter(t, base) {
  t.forEach((x, i) => {
    const v = String(base + i);
    if (String(x.vol ?? '') === v) return;
    x.vol = v; rattacher(x);
    if (x.id === E.id) { E.vol = v; sauver(); } else { x.modifie = Date.now(); Stock.remplacer(x); }
  });
}
/** Nouvelle étape insérée à la position k de la mission (charge vide ou copiée de l'étape modèle). */
function insererEtape(k, { modele = null, copier = false, depuis = null } = {}) {
  sauver();
  const t = etapesDuJour().map(x => (x.id === E.id ? E : Stock.lire(x.id) || x));
  const avant = t[k - 1], apres = t[k], m = modele || avant || apres || E;
  // l'étape insérée prend le n° de la place (précédente + 1, ou celui de la suivante si elle est 1re) ; les étapes
  // d'avant ne bougent pas, celles d'après font +1
  // (anciennes étapes sans n° de vol : l'étape insérée n'a pas de n° non plus et rien n'est renuméroté, comme en 1.13)
  const n = avant ? (numero(avant) === null ? null : numero(avant) + 1) : numero(apres) ?? 1;
  const x = etapeSuivante(m);
  delete x.suivi; x.dateTapee = false; // v1.39 (C172) : pas la même fiche de Suivi ; date recopiée, pas tapée
  delete x.sync; // nouvelle étape : jamais envoyée (même mission)
  if (!copier) { x.charges = {}; x.bagages = {}; x.sieges = {}; delete x.psc; }
  const prec = depuis || avant, arr = ((prec && prec.trajet) || '').split('-')[1] || '';
  x.trajet = prec && arr.length === 4 ? arr + '-' : '';
  const dAv = avant ? serieDate(avant.date) : null, dX = serieDate(x.date);
  if (avant && dAv !== null && (dX === null || dX < dAv)) x.date = avant.date; // jamais avant l'étape précédente
  if (!avant && apres) x.date = apres.date; // insérée en tête : date de la suivante (l'ordre par date reste juste)
  x.mission = M().id;
  // v1.36 (C168) : étapes sans n° : l'heure de création place l'étape insérée entre ses voisines (ordre de création)
  if (n === null && apres) x.cree = avant ? ((avant.cree || 0) + (apres.cree || 0)) / 2 : (apres.cree || 0) - 1;
  t.splice(k, 0, x);
  x.vol = n === null ? '' : String(n); E = x; sauver();
  if (n !== null) renumeroter(t.slice(k), n);
  rendre();
  return x;
}
/** Supprime une étape de la mission ouverte (jamais l'étape ouverte) ; les suivantes font −1. */
function supprimerEtape(id) {
  const t = etapesDuJour().map(x => (x.id === E.id ? E : Stock.lire(x.id) || x)), i = t.findIndex(y => y.id === id), x = t[i];
  if (!x || id === E.id) return;
  Stock.supprimer(id);
  // les étapes d'après font −1 (seulement si la suivante suivait bien : n° de la supprimée + 1)
  const reste = t.slice(i + 1);
  if (numero(x) !== null && reste.length && numero(reste[0]) === numero(x) + 1) renumeroter(reste, numero(x));
  majPastille(); rendre();
}

// v1.10 (C45, C46) : la liste des centrages est une fenêtre à part, ouverte par le bouton « Étape n / N ».
// v1.14 (C73, C74, maquette « étapes copie v2 ») : « Étapes de la mission » : copie du chargement d'une autre étape,
// « ⊕ Insérer une étape ici » avant la 1re, entre deux étapes et à la fin, Ouvrir / Supprimer, Étape suivante, Fermer.
let copieDe = null;
function fenetreListe() {
  copieDe = null;
  const f = ouvrir(`<div class="entete-f"><h2>Étapes de la mission</h2></div><p class="sous-titre" id="l-sous"></p>
<div id="l-copie"></div><div id="l-liste" class="m-liste etapes-l defile"></div>
<div class="actions"><button class="act neutre" id="l-n" style="flex:1">Étape suivante</button><button class="act annuler" id="l-f" style="flex:1">Fermer</button></div>`, 'centree');
  f.querySelector('#l-f').onclick = fermer;
  f.querySelector('#l-n').onclick = fenetreEtape; // v1.51 (C186) : seul bouton « Étape suivante » (copier, cabine vide, annuler)
  rendreListe();
}
function rendreListe() {
  const z = $('#l-liste');
  if (!z) return;
  const t = etapesDuJour().map(x => (x.id === E.id ? E : Stock.lire(x.id) || x)), i0 = t.findIndex(x => x.id === E.id);
  const nE = (x, i) => nEtape(x, t, i);
  $('#l-sous').textContent = `${Missions.nomAffiche(M())} · étape ouverte : ${nE(E, i0)}${numerotee(t) ? ` · 1re étape = n° ${numero(t[0])} (vol ${numero(t[0])})` : ''}`;
  // copie du chargement (dès 2 étapes)
  const zc = $('#l-copie');
  if (t.length >= 2) {
    zc.innerHTML = `<div class="copie-l"><b class="copie-titre">Copier dans l'étape ${nE(E, i0)} le chargement de l'étape :</b>
<div class="copie-choix">${t.map((x, i) => (x.id === E.id
      ? `<button class="copie-bt ici" disabled><b>${nE(x, i)}</b><span>ici</span></button>`
      : `<button class="copie-bt${copieDe === x.id ? ' choisi' : ''}" data-copie="${x.id}"><b>${nE(x, i)}</b><span>${echap(x.trajet || 'sans trajet')}</span></button>`)).join('')}
<button class="act copier" id="l-copier"${copieDe ? '' : ' disabled'}>Copier</button></div>
<p class="note-copie">Copie la charge seulement : passagers, bagages, cargo, soutes, Galley, CPT, P, JS, PSC. Carburant, max du jour, trajet, vol, date et avion ne bougent pas.</p></div>`;
    zc.querySelectorAll('[data-copie]').forEach(b => b.onclick = () => { copieDe = b.dataset.copie; rendreListe(); });
    zc.querySelector('#l-copier').onclick = () => { const x = t.find(y => y.id === copieDe); if (x) confirmerCopie(x, nE(x, t.indexOf(x)), nE(E, i0)); };
  } else zc.innerHTML = '';
  const ins = k => `<button class="inserer" data-inserer="${k}"><span class="plus-rond">+</span> Insérer une étape ici</button>`;
  z.innerHTML = ins(0) + t.map((x, i) => {
    const r = resumeEtape(x), vide = Sync.estVide(x), ici = x.id === E.id;
    const detail = vide ? 'vide' : `${r.pax} pax${r.dl !== null ? ` · D/L ${kg(r.dl)} kg` : ''}`;
    return `<div data-id="${x.id}" class="etape-l${ici ? ' actuelle' : ''}"><b class="n-l">${nE(x, i)}</b><span class="q"><span class="t-l">${echap(x.trajet || 'sans trajet')} · vol ${echap(x.vol || '—')}</span> <span class="d-l">· ${detail}${ici ? ' · <b class="marque ouvert">ouverte</b>' : ''}</span><br><span class="note">${echap(x.date || 'sans date')} · ${echap(x.indicatif)} · ${NOM_VERSION[x.version]}</span></span>`
      // v1.25 (C132) : plus de « Insérer une étape ici » après la dernière étape (doublon de « Étape suivante »)
      + `${ici ? '' : `<button class="bt-mi" data-ouvrir="${x.id}">Ouvrir</button>`}<button class="bt-mi rouge" data-suppr="${x.id}"${ici ? ' disabled' : ''}>Supprimer</button></div>` + (i < t.length - 1 ? ins(i + 1) : '');
  }).join('');
  z.querySelectorAll('[data-ouvrir]').forEach(b => b.onclick = () => { const x = Stock.lire(b.dataset.ouvrir); if (x) { sauver(); E = surSaVersion(x); sauver(); } fermer(); rendre(); });
  z.querySelectorAll('[data-inserer]').forEach(b => b.onclick = () => {
    const k = Number(b.dataset.inserer); fermer();
    const x = insererEtape(k);
    toast(`Étape ${x.vol} insérée${k < t.length ? ' : les suivantes sont renumérotées' : ''}.`);
  });
  z.querySelectorAll('[data-suppr]').forEach(b => b.onclick = () => {
    if (!confirm('Supprimer cette étape ? Les étapes suivantes seront renumérotées.')) return;
    supprimerEtape(b.dataset.suppr); rendreListe();
  });
}
/** Résumé de la charge d'une étape (même texte que le haut de l'écran). */
function resumeCharge(x) { const garde = E; try { E = x; return resume(); } finally { E = garde; } }
function confirmerCopie(src, nSrc, nDst) {
  const f = ouvrir(`<div class="entete-f"><h2>Copier le chargement</h2></div>
<p class="msg-mission">Remplacer le chargement de l'étape ${nDst} par celui de l'étape ${nSrc} ?</p>
<p class="resume-copie">${echap(resumeCharge(src))}</p>
<p class="note-copie">Carburant, max du jour, trajet, vol, date, avion et version de l'étape ${nDst} ne changent pas.${src.version !== E.version || src.indicatif !== E.indicatif ? ` Étape ${nSrc} : ${echap(src.indicatif)} · ${NOM_VERSION[src.version]} ; étape ${nDst} : ${echap(E.indicatif)} · ${NOM_VERSION[E.version]}.` : ''}</p>
<div class="actions"><button class="act ok" id="cp-oui">Oui, copier</button><button class="act annuler" id="cp-non">Annuler</button></div>`, 'centree');
  f.querySelector('#cp-non').onclick = fenetreListe;
  f.querySelector('#cp-oui').onclick = () => {
    let non = [];
    // n° affiché de chaque rang (calcul de chaque étape) : « Rang 5 » désigne le même rang dans les deux versions
    let cS = null;
    try { const r = calculer(src.version, saisiesMoteur(sansCDM(src))); if (r.ok) cS = r.c; } catch (_) { /* version indisponible */ }
    const avecNoms = (v, c) => ({ ...DEF[v], rangs: DEF[v].rangs.map(r => ({ ...r, nom: c && c['I' + r.r] !== undefined ? c['I' + r.r] : undefined })) });
    changer(() => { non = copierChargement(src, E, avecNoms(src.version, cS), avecNoms(E.version, R && R.ok ? R.c : null)); if (Psc.copierPsc(src, E)) return SANS_PSC; });
    fermer();
    toast(non.length ? `Chargement de l'étape ${nSrc} copié, sauf (n'existe pas en ${NOM_VERSION[E.version]}) : ${non.join(', ')}.` : `Chargement de l'étape ${nSrc} copié.`, non.length ? 8000 : 3000);
  };
}

// ------------------------------------------------------------ menu ☰ et synchro (v1.8)
// v1.15 (C88) : heures de la synchro à l'heure de Paris
const heure = s => { try { return new Date(Number(s) * 1000).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }); } catch (_) { const d = new Date(Number(s) * 1000); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; } };
const heureMs = ms => heure(ms / 1000);
// v1.51 (C187) : Nom Mission et N° FDM de la barre du haut : les mêmes données que dans le menu ☰
function rendreMissionHaut() {
  const mo = M(), n = $('#h-mission'), f = $('#h-fdm'), actif = document.activeElement;
  if (actif !== n) { n.value = mo.nom || ''; n.dataset.mission = mo.id; }
  // un n° refusé reste affiché en rouge tant que la mission est la même
  if (actif !== f && !(f.classList.contains('faux') && f.dataset.mission === mo.id)) { f.value = mo.fdm || ''; f.dataset.mission = mo.id; f.classList.remove('faux'); }
  for (const el of [n, f]) {
    const base = tel() ? 16 : 15; el.style.fontSize = '';
    for (let t = base - 0.5; t >= 12 && el.scrollWidth > el.clientWidth; t -= 0.5) el.style.fontSize = t + 'px';
    el.title = el.value;
  }
}
function majPastille() {
  const p = $('#pastille-sync'), et = Sync.etatSynchro(M()), autre = !!nouvelleIci();
  p.hidden = !et; p.className = 'pastille-sync' + (et ? ' ' + (autre ? 'orange autre' : et) : '');
  rendreMissionHaut();
  p.title = autre ? 'Nouvelle version exportée par un autre iPad' : { vert: 'Exporté', orange: 'Modifications non exportées', rouge: 'NAS injoignable ou dernier échange en échec' }[et] || '';
}

// ------------------------------------------------------------ v1.14 (C79), v1.15 (C88) : nouvelle version exportée
// Vérification légère toutes les 30 s, seulement quand l'appli est au premier plan, que la mission a déjà été exportée ou
// importée sur cet iPad et que le mot de passe est enregistré (jamais après un refus), en pause quand le menu ou une
// fenêtre est ouvert. Lecture seule : le bandeau PRÉVIENT seulement, rien ne change tout seul. NAS injoignable : silence.
const VERIF_MS = 30000;
let veille = null, verifEnCours = false, echange = false; // echange : Exporter / Importer en cours
const nouvelleIci = () => (nouvelle.fdm && nouvelle.fdm === Sync.cle(M()) ? nouvelle.v : null);
function montrerNouvelle() {
  const v = nouvelleIci(), z = $('#bandeau-autre');
  z.hidden = !v;
  if (v) $('#ba-texte').textContent = `Nouvelle version exportée par ${v.tri} à ${heure(v.quand)}`;
  majPastille();
}
const oublierNouvelle = () => { nouvelle = { fdm: null, v: null }; montrerNouvelle(); };
async function verifierAutres() {
  if (verifEnCours || echange || document.visibilityState === 'hidden' || !$('#menu').hidden || !$('#fenetre').hidden) return;
  const m = M();
  if (!Sync.verificationPossible(m)) return; // jamais exporté / importé, pas de mot de passe, ou refusé : aucune demande
  verifEnCours = true;
  try {
    const v = await Sync.verifier(m);
    if (M().id === m.id && !echange) { nouvelle = { fdm: Sync.cle(m), v }; montrerNouvelle(); }
  } catch (err) {
    if (Sync.reglages().refusMdp) oublierNouvelle(); // refusé : plus rien jusqu'à revalidation
    // NAS injoignable : silence
  } finally { verifEnCours = false; }
}
function demarrerVeille() { if (!veille) veille = setInterval(verifierAutres, VERIF_MS); }
function arreterVeille() { clearInterval(veille); veille = null; }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') arreterVeille();
  else { demarrerVeille(); verifierAutres(); } // retour au premier plan : une vérification tout de suite
});
if (document.visibilityState !== 'hidden') demarrerVeille();
$('#ba-importer').addEventListener('click', () => lancerImport()); // passe par la confirmation si des modifications sont perdues
$('#ba-fermer').addEventListener('click', () => { const v = nouvelleIci(); if (v) Sync.ecarter(Sync.cle(M()), v.quand); oublierNouvelle(); });
/** Confirmation (Annuler par défaut : toucher le voile = Annuler) ; renvoie true seulement sur le bouton rouge. */
function fenetreConfirmer({ titre, texte, oui, note = '' }) {
  return new Promise(res => {
    const f = ouvrir(`<div class="entete-f"><h2>${echap(titre)}</h2></div>
${texte ? `<p class="conflit-txt" id="cf-texte">${echap(texte)}</p>` : ''}${note ? `<p class="note-copie">${echap(note)}</p>` : ''}
<div class="actions"><button class="act neutre" id="cf-non">Annuler</button><button class="act annuler" id="cf-oui">${echap(oui)}</button></div>`, 'centree');
    f.classList.add('devant'); $('#voile').classList.add('devant');
    let choix = false;
    fermer.apres = () => res(choix);
    f.querySelector('#cf-non').onclick = () => { choix = false; fermer(); };
    f.querySelector('#cf-oui').onclick = () => { choix = true; fermer(); };
  });
}
// Passagers et masse au décollage d'une étape (lignes de l'historique)
function resumeEtape(e) {
  const ch = (e.charges || {})[e.version] || {}, d = DEF[e.version];
  const { a, e: en } = d ? comptePax(d, ch) : { a: 0, e: 0 };
  let dl = null;
  try { const r = calculer(e.version, saisiesMoteur(sansCDM(e))); if (r.ok) dl = Math.round(r.c.H39); } catch (_) { /* version indisponible */ }
  return { pax: a + en, dl };
}
function rendreMenu() {
  const r = Sync.reglages();
  if (document.activeElement !== $('#m-tri')) $('#m-tri').value = r.tri;
  const mo = M();
  if (document.activeElement !== $('#m-fdm')) $('#m-fdm').value = mo.fdm || ''; // v1.13 : FDM de la mission ouverte
  // v1.54 (C194) : sans n° de FDM, le nom qui sert au partage est rappelé en gris ; un n° se tape sans rien effacer
  $('#m-fdm').placeholder = !mo.fdm && Sync.cle(mo) ? `nom : ${Sync.cle(mo)}` : '000/2026 ou nom';
  noteMdp(); // v1.12 (C65) : le mot de passe enregistré n'est jamais remis dans la case
  // v1.28 (C142) : le nom de la mission est une zone de saisie (vide : « Mission sans nom » en gris)
  if (document.activeElement !== $('#m-mission')) { $('#m-mission').value = mo.nom || ''; $('#m-mission').placeholder = mo.nom || !mo.fdm ? 'Mission sans nom' : Missions.nomAffiche(mo); }
  $('#m-nonsauve').hidden = !Doc.nonSauvegardee(mo.id); // v1.25 (C131) : « ● non sauvegardé »
  $('#m-mission-nom').textContent = ''; // v1.28 : le nom est dans la zone de saisie
  const rm = resumeMission(mo); // v1.14 (maquette) : « 4 étapes · LFTW → LFTW · 17/12/26 »
  $('#m-mission-info').textContent = `${rm.et.length} étape${rm.et.length > 1 ? 's' : ''} · ${rm.trajet} · ${rm.date}`;
  // v1.15 (C88) : « Dernier export 17:21 par ABC » ou « Rien d'exporté pour cette FDM » ; « ● non exporté »
  const z = $('#m-etat'), f = Sync.cle(mo), x = Sync.etatExport(mo, r);
  let h = '';
  if (!Sync.partageValide(f)) h += `<div class="att">${Sync.MESSAGE_SANS_FDM}</div>`;
  else {
    if (r.echec[f]) h += `<div class="ko">● ${echap(r.echec[f])}</div>`;
    h += x && x.dernier ? `<div class="ok" id="m-dernier">Dernier export ${heure(x.dernier.quand)} par ${echap(x.dernier.tri)}</div>` : `<div class="att" id="m-dernier">Rien d'exporté pour ${Sync.fdmValide(f) ? 'cette FDM' : 'ce nom'}</div>`;
    if (Sync.nonExportee(mo)) h += '<div class="non-exp" id="m-nonexp"><i></i>non exporté</div>';
  }
  z.innerHTML = h;
  // v1.16 (C94) : historique de la MISSION (un export = une ligne, NAS 7 jours) ; toucher une ligne : aperçu + Reprendre
  $('#m-h-fdm').textContent = Sync.fdmValide(mo.fdm) ? `(FDM ${mo.fdm})` : ''; // v1.28 : un nom est déjà dans sa case juste au-dessus
  histoAffiche = Sync.partageValide(f) ? Sync.historiqueMission(mo) : [];
  let lh = '';
  if (histoAffiche.length && Sync.nonExportee(mo)) {
    const t = Missions.etapesDe(mo.id), pax = t.reduce((a, e) => a + resumeEtape(e).pax, 0);
    lh += `<div class="locale"><span class="q">Sur cet iPad · non exporté · ${pluriel(t.length, 'étape')} · ${pax} pax</span></div>`;
  }
  lh += histoAffiche.map((v, k) => `<button class="ligne-h${v.actuelle ? ' actuelle' : ''}${v.dispo ? '' : ' absente'}" data-h="${k}"><span class="q">${ligneMission(v)}</span>${v.actuelle ? '<b class="marque">actuelle</b>' : '<span class="fl">›</span>'}</button>`).join('');
  $('#m-hist').innerHTML = lh || `<div class="vide">${f ? 'Aucune version exportée : touche Exporter.' : 'Pas encore de n° de FDM ni de nom : tape-le dans « N° de FDM ou Nom Mission ».'}</div>`;
}
let histoAffiche = [];
const paxVersion = v => v.etapes.reduce((a, e) => a + (Number(e.pax) || 0), 0);
const ligneMission = v => `${heure(v.quand)} · ${echap(v.tri)} · ${pluriel(v.etapes.length, 'étape')} · ${paxVersion(v)} pax`;
// v1.16 (C94) : aperçu d'une version de l'historique (heure, trigramme, pax et masse au décollage par étape)
function fenetreVersion(v) {
  const mo = M();
  const lignes = v.etapes.map(e => ({ e, vol: Sync.volCopie(Sync.cle(mo), e.id, e.n) }))
    .sort((a, b) => (Number(a.vol) || 999) - (Number(b.vol) || 999))
    .map(({ e, vol }, k) => `<div class="ap-l"><b>Étape ${echap(vol || String(k + 1))}</b><span>${e.pax ?? '?'} pax · D/L ${e.dl === null || e.dl === undefined ? '—' : kg(e.dl) + ' kg'}</span></div>`).join('');
  const f = ouvrir(`<div class="entete-f"><h2>Version de ${heure(v.quand)}</h2></div>
<div id="ap-version"><p class="ap-tete" id="ap-tete">Exportée à ${heure(v.quand)} par <b>${echap(v.tri)}</b> · ${pluriel(v.etapes.length, 'étape')} · ${paxVersion(v)} pax</p>
<div class="ap-liste">${lignes}</div>
${v.dispo ? '<p class="note">Reprendre remplace la mission sur cet iPad ; rien ne change sur le NAS avant Exporter.</p>' : '<p class="note ko" id="ap-absente">Cette version n\'est pas sur cet iPad (jamais exportée, importée ni vue ici) : elle ne peut pas être reprise.</p>'}</div>
<div class="actions"><button class="act annuler" id="ap-non">Annuler</button><button class="act ok" id="ap-oui"${v.dispo ? '' : ' disabled'}>Reprendre cette version</button></div>`, 'centree');
  f.classList.add('devant'); $('#voile').classList.add('devant');
  f.querySelector('#ap-non').onclick = () => fermer();
  f.querySelector('#ap-oui').onclick = () => { fermer(); lancerReprise(v); };
}
async function lancerReprise(v) {
  if (echange) return;
  const mission = M();
  try {
    sauver();
    const nAvant = numero(E);
    const res = await Sync.reprendre({ mission, version: v, confirmerPerte: () => fenetreConfirmer({
      titre: 'Reprendre cette version ?', texte: 'Tes modifications depuis ton dernier export seront perdues. Reprendre quand même ?', oui: 'Reprendre quand même' }) });
    if (res.annule) { toast('Rien n\'a changé.'); return; }
    const t = trierEtapes(Missions.etapesDe(mission.id));
    E = surSaVersion((nAvant !== null && t.find(x => numero(x) === nAvant)) || t[0] || etapeVide(mission));
    sauver(); rendre();
    toast(`Version de ${heure(v.quand)} reprise sur cet iPad : non exportée (rien n'a changé sur le NAS).`, 5000);
  } catch (err) {
    toast(err instanceof Sync.ErreurSynchro ? err.message : 'Reprise impossible.', 6000);
  }
  if (!$('#menu').hidden) rendreMenu();
}
function ouvrirMenu() {
  if (document.activeElement && document.activeElement.closest('#mission-haut')) document.activeElement.blur(); // v1.51 : saisie validée avant
  messageMdp('');
  const r = Sync.reglages();
  masses.ouvrirMenu();
  deroulerMdp(!r.mdp || !!r.refusMdp);
  rendreMenu();
  $('#menu').hidden = false; $('#voile-menu').hidden = false;
  $('#menu').scrollTop = 0;
}
function fermerMenu() {
  $('#menu').hidden = true; $('#voile-menu').hidden = true;
  masses.fermerMenu();
  viderSaisieMdp(); changementMdp = false; // un mot de passe tapé sans Valider ne reste pas dans la page
  remettreEnHaut();
}
// ------------------------------------------------------------ v1.15 (C88) : Exporter / Importer
function debutEchange(texte) {
  echange = true;
  for (const id of ['#m-exporter', '#m-importer']) { $(id).disabled = true; $(id).classList.add('tourne'); }
  $('#m-etat').innerHTML = `<div class="att">${texte}</div>`;
}
function finEchange() {
  echange = false;
  for (const id of ['#m-exporter', '#m-importer']) { $(id).disabled = false; $(id).classList.remove('tourne'); }
  majPastille(); rendreMenu();
  if (Sync.reglages().refusMdp) deroulerMdp(true); // le NAS vient de refuser le mot de passe
}
/** v1.54 (C194) : nom tapé par le pilote mais inutilisable pour le partage (signes, longueur) : le dire ; sinon ''. */
const nomInutilisable = m => (m.nom && !/^(Mission du|FDM) \d/.test(m.nom)
  ? `Le Nom Mission « ${m.nom} » ne peut pas servir au partage : lettres, chiffres, espaces et tiret, ${Sync.NOM_MAX} caractères au plus. Change-le, ou tape un n° de FDM.` : '');
async function lancerExport() {
  if (echange) return;
  const mission = M();
  if (!sauvegarderMission(false)) return; // v1.25 (C131) : Exporter sauvegarde d'abord la mission sur l'iPad
  if (!Sync.cle(mission)) { toast(nomInutilisable(mission) || 'Saisis un n° de FDM ou un nom de mission avant d\'exporter : rien n\'est envoyé.', 5000); rendreMenu(); return; }
  // v1.54 (C194) : déjà partagée sous un autre nom (ou n°) : le dire avant ; rien n'est effacé sur le NAS
  const avant = Sync.cleQuittee(mission), dire = k => (Sync.fdmValide(k) ? `le n° de FDM ${k}` : `le nom « ${k} »`);
  if (avant) {
    const k = Sync.cle(mission);
    const oui = await fenetreConfirmer({ titre: 'Le partage change', texte: `Cette mission était partagée par ${dire(avant)}. Elle va maintenant être partagée par ${dire(k)}.`,
      note: `Préviens l'équipage : pour l'importer, il faut taper ${dire(k)}. L'ancienne version reste sur le NAS, mais elle ne sera plus mise à jour.`, oui: 'Exporter' });
    if (!oui) { toast('Export annulé : rien n\'a été envoyé.'); return; }
    if (echange || M().id !== mission.id || Sync.cle(M()) !== k) return;
  }
  debutEchange('Export en cours…');
  try {
    sauver();
    const quoi = (Sync.etatExport(mission) || {}).quoi;
    const res = await Sync.exporter({ mission, resume: resumeEtape, confirmer: v => fenetreConfirmer({
      titre: 'Remplacer sa version ?',
      texte: `${v.tri} a exporté à ${heure(v.quand)} après ton dernier ${quoi === 'export' ? 'export' : 'import'}. Remplacer sa version par la tienne ?`,
      note: 'Annuler : rien n\'est envoyé (tu peux d\'abord importer sa version).', oui: 'Remplacer' }) });
    if (res.annule) { toast('Export annulé : rien n\'a été envoyé.'); return; }
    oublierNouvelle();
    try { Doc.sauvegarder(mission.id); } catch (_) { /* rien : sauvegardée juste avant l'envoi */ }
    E = Stock.lire(E.id) || E; rendre();
    toast(`Mission exportée : ${pluriel(res.envoyees, 'étape')}${res.supprimees ? `, ${res.supprimees} supprimée${res.supprimees > 1 ? 's' : ''} sur le NAS` : ''}.`);
  } catch (err) {
    toast(err instanceof Sync.ErreurSynchro ? err.message : Sync.MESSAGE_NAS, 6000);
  } finally { finEchange(); }
}
/** Mission qui vient d'être importée : on reste sur l'étape de même n° si elle existe, sinon la 1re. */
function ouvrirImportee(mission, nAvant) {
  const t = trierEtapes(Missions.etapesDe(mission.id));
  E = surSaVersion((nAvant !== null && t.find(x => numero(x) === nAvant)) || t[0] || etapeVide(mission));
  sauver(); rendre();
  return t;
}
async function lancerImport() {
  if (echange) return;
  const mission = M();
  if (!Sync.cle(mission)) { toast(nomInutilisable(mission) || 'Saisis un n° de FDM ou un nom de mission avant d\'importer : rien ne change.', 5000); rendreMenu(); return; }
  if (!$('#fenetre').hidden) fermer();
  debutEchange('Import en cours…');
  try {
    sauver();
    const nAvant = numero(E);
    // v1.25 (C131) : des modifications non sauvegardées sont toujours aussi « non exportées » (Exporter sauvegarde d'abord) :
    // la confirmation ci-dessous les couvre (rien à perdre : pas de question)
    const res = await Sync.importer({ mission, confirmerPerte: () => fenetreConfirmer({
      titre: 'Importer ?', texte: 'Tes modifications depuis ton dernier export seront perdues. Importer quand même ?', oui: 'Importer quand même' }) });
    if (res.rien) { toast(`Rien n'a encore été exporté pour ${Sync.fdmValide(mission.fdm) ? `la FDM ${mission.fdm}` : `« ${Sync.cle(mission)} »`} : rien ne change.`, 5000); return; }
    if (res.annule) { toast('Import annulé : rien n\'a changé.'); return; }
    oublierNouvelle();
    try { Doc.sauvegarder(mission.id); } catch (_) { /* rien */ } // v1.25 (C131) : mission importée = sauvegardée
    const t = ouvrirImportee(mission, nAvant);
    toast(`Mission importée : ${pluriel(t.length, 'étape')}.`);
  } catch (err) {
    toast(err instanceof Sync.ErreurSynchro ? err.message : Sync.MESSAGE_NAS, 6000);
  } finally { finEchange(); }
}
// ------------------------------------------------------------ v1.39 (C172) : Importer depuis Suivi (lecture seule)
// Mot de passe demandé si besoin → lecture → résumé de ce qui changerait → Importer ou Annuler. Rien n'est envoyé à Suivi.
const devant = f => { f.classList.add('devant'); $('#voile').classList.add('devant'); return f; };
function fenetreMdpSuivi(message = '') {
  return new Promise(res => {
    let choix = null;
    const f = devant(ouvrir(`<div class="entete-f"><h2>Importer depuis Suivi</h2></div>
<label class="champ-plein"><span>Mot de passe du Carnet de vol (le même que dans Suivi)</span><input id="sv-mdp" type="password" maxlength="200" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done"></label>
<p class="note-mission">Demandé une seule fois, gardé sur cet appareil. Ce n'est pas le mot de passe de l'équipe.</p>
<div id="sv-msg" class="m-mdp-msg ko">${echap(message)}</div>
<div class="actions"><button class="act annuler" id="sv-non">Annuler</button><button class="act ok" id="sv-ok">Continuer</button></div>`, 'centree'));
    const el = f.querySelector('#sv-mdp');
    fermer.apres = () => res(choix);
    const ok = () => { if (!el.value) { f.querySelector('#sv-msg').textContent = 'Tape le mot de passe.'; return; } choix = el.value; el.value = ''; fermer(); };
    f.querySelector('#sv-non').onclick = fermer;
    f.querySelector('#sv-ok').onclick = ok;
    el.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); ok(); } });
    el.focus();
  });
}
const valeurSuivi = (champ, v) => (champ === 'dl' || champ === 'etape' ? `${kg(v)} kg`.replace(/\s/g, '\u00a0') : String(v)); // jamais coupé en fin de ligne
const texteInfo = i => [i.pax !== null ? `${i.pax} pax` : '', i.fret !== null ? `fret ${kg(i.fret)} kg`.replace(/\s/g, '\u00a0') : ''].filter(Boolean).join(' · ');
/**
 * v1.43 (C176) : avion et version que l'import donnerait à l'étape x (rien n'est modifié). Jamais à la place d'un choix du
 * pilote ; étapes d'avant la 1.43 (sans repère) : MILAN 78 et Pax, valeurs de départ de l'appli, comptent comme non choisis.
 */
function planAvion(x, l) {
  const sv = (x.suivi && x.suivi.v) || {}, court = indicatifCourt, notes = [];
  const aLibre = x.avionTape === false || (x.avionTape === undefined && x.indicatif === 'MILAN 78') || x.indicatif === sv.avion;
  const vLibre = x.versionTapee === false || (x.versionTapee === undefined && x.version === 'Pax') || x.version === sv.version;
  // cabine déjà chargée ici : la version reste (sauf version sœur, qui reprend le chargement)
  const chargee = aDesDonnees(x, x.version) && !sontSoeurs(x.version, l.version);
  const versionSur = a => (l.version && vLibre && !chargee && versionExiste(l.version, a) ? l.version : x.version);
  let a = l.avion && aLibre ? l.avion : x.indicatif, v = versionSur(a);
  if (a !== x.indicatif && !versionExiste(v, a)) {
    notes.push(`Avion laissé ${court(x.indicatif)} : la version ${NOM_VERSION[v]} n'existe pas sur le ${court(a)}`);
    a = x.indicatif; v = versionSur(a);
  }
  if (l.avion && l.avion !== a && !aLibre) notes.push(`Avion ${court(a)} choisi ici : gardé (Suivi : ${court(l.avion)})`);
  if (l.version && l.version !== v) {
    const s = NOM_VERSION[l.version], ici = NOM_VERSION[v];
    notes.push(!versionExiste(l.version, a) ? `Suivi : version ${s}, impossible sur le ${court(a)} : version laissée ${ici}`
      : !vLibre ? `Version ${ici} choisie ici : gardée (Suivi : ${s})` : `Version ${ici} gardée : cabine déjà chargée (Suivi : ${s})`);
  }
  return { avion: a, version: v, avantA: x.indicatif, avantV: x.version, notes };
}
const avionChange = l => !!l.av && (l.av.avion !== l.av.avantA || l.av.version !== l.av.avantV);
function poserAvion(x, av) {
  surEtape(x, () => { if (av.version !== E.version) { migrerSieges(E); passerVersion(av.version); E.versionTapee = false; } });
  if (av.avion !== x.indicatif) { x.indicatif = av.avion; x.avionTape = false; }
}
/** PSC que l'import placerait une fois la version changée ; PSC réglés à la main (C174) : rien. */
function planPscApres(x, l) {
  if (l.av.version === l.av.avantV) return planPsc(x, l.psc);
  const y = JSON.parse(JSON.stringify(x));
  poserAvion(y, l.av);
  return Psc.toucheMain(y) ? { poser: [], retirer: [], texte: '', notes: ['PSC réglés à la main ici : laissés tels quels'] } : planPsc(y, l.psc);
}
/** Première ligne du résumé : l'avion de Suivi, à vérifier (une fois par avion différent). */
function ligneAvion(lignes) {
  const g = new Map(), l2 = lignes.filter(l => l.av);
  for (const l of l2) {
    const t = !l.avion ? 'inconnu (fiche pas encore mise à jour dans Suivi)' : indicatifCourt(l.avion) + (l.av.avion !== l.avion ? ` dans Suivi, ${indicatifCourt(l.av.avion)} gardé ici` : '');
    g.set(t, [...(g.get(t) || []), l.v.vol || String(lignes.indexOf(l) + 1)]);
  }
  if (!g.size) return '';
  return `Avion : ${[...g].map(([t, n]) => t + (g.size > 1 ? ` (étape${n.length > 1 ? 's' : ''} ${n.join(', ')})` : '')).join(' · ')}`;
}
const pscSuivi = p => (p && (p.texte || p.notes.length) ? `<span class="sv-psc">${echap([p.texte, ...p.notes].filter(Boolean).join(' · '))}</span>` : '');
/** v1.50 (C184) : rien n'a été fait ici sur cette étape (aucun chargement, aucune valeur ni aucun choix du pilote) ? */
function vierge(x) {
  const versions = Object.entries(x.charges || {});
  return Suivi.sansSaisie(x) && !Psc.toucheMain(x) && !x.avionTape && !x.versionTapee
    && !versions.some(([v, c]) => aDesDonnees(x, v) || (DEF[v] ? DEF[v].soutes : []).some(s => s.base && c[s.cle] !== undefined && Number(c[s.cle]) !== s.base))
    && !Object.values(x.maxJour || {}).some(m => Object.values(m || {}).some(v => v !== null && v !== undefined && v !== ''));
}
const texteEcart = (l, i) => (l.ecartCarbu ? `Étape ${l.v.vol || i + 1} : décollage ${valeurSuivi('dl', l.ecartCarbu.dl)} > atterrissage étape ${l.avant} : ${valeurSuivi('dl', l.ecartCarbu.att)}, sans refuelling` : '');
function ligneSuivi(l, i) {
  const titre = `<b>Étape ${echap(l.v.vol || String(i + 1))} · ${echap(l.v.trajet || 'sans terrains')}</b>`;
  const manque = Object.keys(Suivi.NOMS).filter(c => l.v[c] === null || l.v[c] === '').map(c => Suivi.NOMS[c]);
  const absent = manque.length ? `<span class="sv-manque">Pas dans Suivi : ${manque.join(', ')}</span>` : '';
  if (l.conflit) return `<div class="sv-l conflit">${titre}<span>Terrains différents ici (${echap(l.e.trajet)}) : laissée telle quelle</span></div>`;
  const { av } = l, plusieurs = n => `${n} trigramme${n > 1 ? 's' : ''}`;
  const auto = [l.avion && (!l.e || av.avion !== av.avantA) ? `avion ${l.e ? `${indicatifCourt(av.avantA)} → ` : ''}${indicatifCourt(av.avion)}` : '',
    l.version && (!l.e || av.version !== av.avantV) ? `version ${l.e ? `${NOM_VERSION[av.avantV]} → ` : ''}${NOM_VERSION[av.version]}` : ''].filter(Boolean);
  const alertes = [...(l.recolle ? ['Fiche recréée dans Suivi : étape recollée, chargement gardé'] : []), ...(l.double ? ['En double : l\'étape où rien n\'a été fait ici sera retirée'] : []), ...av.notes];
  if (l.triPsc && l.triPsc.length !== l.psc.n) alertes.push(`Suivi : ${l.psc.n} PSC mais ${plusieurs(l.triPsc.length)}`);
  if (l.ecartCarbu) alertes.push(texteEcart(l, i));
  if (l.ancien) alertes.push('Carburant non confirmé : ouvre la fiche dans Suivi puis réimporte');
  const detail = [...auto.map(echap), ...l.changes.map(c => `${Suivi.NOMS[c.champ]} ${c.avant !== null ? `${echap(valeurSuivi(c.champ, c.avant))} → ` : ''}${echap(valeurSuivi(c.champ, c.apres))}`)].join(' · ');
  return `<div class="sv-l${l.e ? '' : ' creer'}">${titre}<span>${l.e ? (detail ? `À remplir : ${detail}` : 'Rien à remplir') : `À créer : ${detail}`}</span>${l.info ? `<span>Pour information : ${texteInfo(l.info)}</span>` : ''}${pscSuivi(l.plan)}${l.refuelling ? '<span>refuelling</span>' : ''}${alertes.map(t => `<span class="sv-carbu">${echap(t)}</span>`).join('')}${absent}</div>`;
}
const pscChange = l => !!l.plan && l.plan.poser.length + l.plan.retirer.length > 0;
/** Ce que l'import changerait, compté. */
function bilanSuivi(plan) {
  const creees = plan.lignes.filter(l => !l.e).length, cases = plan.lignes.filter(l => l.e).reduce((a, l) => a + l.changes.length, 0);
  const infos = plan.lignes.filter(l => l.e && l.infoChange).length;
  const psc = plan.lignes.filter(l => l.e && pscChange(l)).length;
  const vus = plan.lignes.some(l => l.e && l.pscVu && !l.infoChange && !pscChange(l));
  const avions = plan.lignes.filter(l => l.e && avionChange(l)).length;
  const recolles = plan.lignes.filter(l => l.recolle && !l.double).length, doubles = plan.lignes.filter(l => l.double).length; // v1.50 (C184)
  const utile = creees + cases + infos + psc + avions + recolles + doubles > 0 || vus;
  return { creees, cases, infos, psc, vus, avions, recolles, doubles, utile };
}
/** Résumé avant d'importer ; renvoie true seulement sur « Importer ». */
function fenetreSuivi(fdm, plan, note = '') {
  return new Promise(res => {
    const { creees, cases, infos, psc, vus, avions, recolles, doubles, utile } = bilanSuivi(plan);
    const tete = !plan.lignes.length ? `Aucune étape avec ce n° de FDM dans Suivi. Vérifie dans Suivi que le n° de FDM est rempli et que la synchro est faite.`
      : utile ? [recolles ? `${pluriel(recolles, 'étape')} à recoller` : '', doubles ? `${doubles} doublon${doubles > 1 ? 's' : ''} à retirer` : '', creees ? `${pluriel(creees, 'étape')} à créer` : '', avions ? `avion ou version à changer (${pluriel(avions, 'étape')})` : '', cases ? `${cases} case${cases > 1 ? 's' : ''} à remplir` : '', infos ? 'information pax / fret à mettre à jour' : '', psc ? `PSC à placer ou déplacer (${pluriel(psc, 'étape')})` : '', vus ? 'nombre de PSC à noter' : ''].filter(Boolean).join(', ') : 'Rien à remplir : tout est déjà là.';
    const f = devant(ouvrir(`<div class="entete-f"><h2>Suivi · FDM ${echap(fdm)}</h2></div>
${plan.lignes.some(l => l.av) ? `<p class="sv-avion" id="sv-avion">${echap(ligneAvion(plan.lignes))}</p>` : ''}
<p class="msg-mission" id="sv-tete">${tete}</p>${plan.ambigues.size ? `
<p class="note-mission" id="sv-ambigu"><b>${plan.ambigues.size > 1 ? `${plan.ambigues.size} étapes en double ou qui se ressemblent : laissées telles quelles` : '1 étape en double ou qui ressemble à une autre : laissée telle quelle'} (détail en bas de la liste).</b></p>` : ''}${note ? `
<p class="note-mission" id="sv-nas">${echap(note)}</p>` : ''}
<div class="sv-liste defile">${plan.lignes.map(ligneSuivi).join('')}${plan.disparues.map(x => `<div class="sv-l conflit"><b>Étape ${echap(x.vol || '—')} · ${echap(x.trajet || 'sans terrains')}</b><span>${plan.ambigues.has(x) ? `${echap(plan.ambigues.get(x))} · ` : ''}Plus dans Suivi : gardée ici</span></div>`).join('')}</div>
<p class="note-mission">Une valeur tapée ici n'est jamais remplacée. Rien ne change dans Suivi. <button class="lien" id="sv-oubli" type="button">Oublier le mot de passe</button></p>
<div class="actions"><button class="act annuler" id="sv-non">${utile ? 'Annuler' : 'Fermer'}</button>${utile ? '<button class="act ok" id="sv-oui">Importer</button>' : ''}</div>`, 'centree'));
    let choix = false;
    fermer.apres = () => res(choix);
    f.querySelector('#sv-non').onclick = fermer;
    f.querySelector('#sv-oubli').onclick = () => { Suivi.oublierMotDePasse(); fermer(); toast('Mot de passe du Carnet oublié sur cet appareil.'); };
    if (utile) f.querySelector('#sv-oui').onclick = () => { choix = true; fermer(); };
  });
}
/** Fiches de Suivi → étapes de la mission ouverte (n° de FDM fdm) : résumé, puis changements si le pilote touche Importer.
 *  discret (C179) : résumé seulement s'il y a quelque chose à changer ; sinon petit message s'il y a quelque chose à signaler. */
async function appliquerSuivi(fiches, fdm, memeMission, discret = false, note = '') {
  const etapes = etapesDuJour().map(x => (x.id === E.id ? E : Stock.lire(x.id) || x));
  const plan = Suivi.preparer(Suivi.etapesDeFdm(fiches, fdm), etapes, Sync.estVide, vierge);
  for (const l of plan.lignes) if (!l.conflit) { l.neuve = l.e ? null : etapeVide(M()); const x = l.e || l.neuve; l.av = planAvion(x, l); l.plan = planPscApres(x, l); }
  plan.lignes.forEach((l, i) => { const p = plan.lignes[i - 1]; l.avant = p ? p.v.vol || String(i) : ''; });
  if (discret && !bilanSuivi(plan).utile) {
    const aDire = [...plan.disparues.map(x => `Étape ${x.vol || '—'} (${x.trajet || 'sans terrains'}) : plus dans Suivi, gardée ici${plan.ambigues.has(x) ? ` (${plan.ambigues.get(x).toLowerCase()})` : ''}`),
      ...plan.lignes.filter(l => l.conflit).map(l => `Étape ${l.v.vol || '—'} : terrains différents ici, laissée telle quelle`),
      ...plan.lignes.map(texteEcart), note].filter(Boolean);
    if (aDire.length) toast(`${aDire.join(' · ')}.`, 8000);
    return plan;
  }
  if (!await fenetreSuivi(fdm, plan, note) || !memeMission()) return plan;
  let creees = 0, cases = 0, infos = 0, psc = 0, avions = 0;
  const maintenant = Date.now(), { recolles, doubles } = bilanSuivi(plan);
  for (const l of plan.lignes) if (l.double) { if (l.double === E) E = l.e; Stock.supprimer(l.double.id); } // v1.50 (C184)
  plan.lignes.forEach((l, k) => {
    if (l.conflit) return;
    const x = l.e || l.neuve;
    if (!l.e) { x.cree = maintenant + k; x.clignote = true; x.carbu = { dl: null, etape: null }; }
    const bouge = pscChange(l) || avionChange(l);
    poserAvion(x, l.av);
    poserPsc(x, l.plan);
    if (l.e) { if (pscChange(l)) psc++; if (avionChange(l)) avions++; }
    const ecrit = Suivi.appliquer(x, l);
    if (l.av.avion !== l.av.avantA || (!l.e && l.avion === l.av.avion)) x.suivi.v.avion = l.av.avion;
    if (l.av.version !== l.av.avantV || (!l.e && l.version === l.av.version)) x.suivi.v.version = l.av.version;
    if (!ecrit && !bouge) return;
    rattacher(x);
    if (x === E) sauver(); else { x.modifie = maintenant; Stock.remplacer(x); }
    if (l.e) { cases += l.changes.length; if (l.infoChange) infos++; } else creees++;
  });
  if (doubles) sauver(); // l'étape ouverte a pu changer
  rendre(); fermerMenu();
  toast(`Suivi importé : ${[recolles ? `${pluriel(recolles, 'étape')} recollée${recolles > 1 ? 's' : ''}` : '', doubles ? `${doubles} doublon${doubles > 1 ? 's' : ''} retiré${doubles > 1 ? 's' : ''}` : '', creees ? `${pluriel(creees, 'étape')} créée${creees > 1 ? 's' : ''}` : '', avions ? 'avion / version à jour' : '', cases ? `${cases} case${cases > 1 ? 's' : ''} remplie${cases > 1 ? 's' : ''}` : '', infos && !creees && !cases ? 'information pax / fret à jour' : '', psc || (!creees && !cases && !infos && !avions && !recolles && !doubles) ? 'PSC à jour' : ''].filter(Boolean).join(', ')}.`, 5000);
  return plan;
}
async function lancerSuivi() {
  if (echange) return;
  const mission = M(), fdm = mission.fdm, b = $('#m-suivi');
  if (!Sync.fdmValide(fdm)) { toast('Tape d\'abord le n° de FDM (un nom de mission ne suffit pas) : rien ne change.', 5000); return; }
  echange = true; b.disabled = true;
  const memeMission = () => M().id === mission.id && M().fdm === fdm;
  try {
    let fiches = null, message = '';
    while (!fiches) {
      const garde = Suivi.motDePasse(), cle = garde || await fenetreMdpSuivi(message);
      if (!cle) return;
      b.textContent = 'Lecture de Suivi…';
      try { fiches = await Suivi.lireFiches(cle); if (!garde) Suivi.garderMotDePasse(cle); } catch (err) {
        if (!err.mdp) throw err; // mot de passe refusé : un nouvel essai seulement si le pilote en tape un autre
        message = err.message;
      } finally { b.textContent = 'Importer depuis Suivi'; }
    }
    if (!memeMission()) { toast('La mission ouverte a changé : rien n\'est importé.', 5000); return; }
    sauver();
    await appliquerSuivi(fiches, fdm, memeMission);
  } catch (err) {
    toast(err instanceof Suivi.ErreurSuivi ? err.message : 'Import depuis Suivi impossible (mémoire pleine ?).', 6000);
  } finally {
    echange = false; b.disabled = false; b.textContent = 'Importer depuis Suivi';
    majPastille(); if (!$('#menu').hidden) rendreMenu();
  }
}
$('#m-suivi').addEventListener('click', () => lancerSuivi());
$('#btn-menu').addEventListener('click', () => ouvrirMenu());
$('#voile-menu').addEventListener('click', fermerMenu);
$('#m-fermer').addEventListener('click', fermerMenu);
$('#m-exporter').addEventListener('click', () => lancerExport());
$('#m-importer').addEventListener('click', () => lancerImport());
$('#m-hist').addEventListener('click', ev => { const b = ev.target.closest('[data-h]'); if (b && histoAffiche[Number(b.dataset.h)]) fenetreVersion(histoAffiche[Number(b.dataset.h)]); });
$('#m-tri').addEventListener('input', ev => {
  const el = ev.target, r = formater('tri', el.value);
  if (el.value !== r.texte) el.value = r.texte;
  Sync.changerReglage('tri', r.texte); majPastille();
});
// v1.28 (C145) : que des chiffres → n° de FDM mis en forme comme avant ; sinon nom libre (lettres, chiffres, espaces, tiret)
const tapeFdm = t => /^[\d/\s]*$/.test(t);
for (const champ of ['#m-fdm', '#h-fdm']) $(champ).addEventListener('input', ev => {
  const el = ev.target;
  if (tapeFdm(el.value)) {
    const r = formater('fdm', el.value, el.selectionStart ?? el.value.length, (ev.inputType || '').startsWith('delete'));
    if (el.value !== r.texte) { el.value = r.texte; try { el.setSelectionRange(r.curseur, r.curseur); } catch (_) { /* rien */ } }
  } else {
    const t = el.value.replace(/[^\p{L}\p{N} -]/gu, '').slice(0, Sync.NOM_MAX);
    if (t !== el.value) el.value = t;
  }
  el.classList.remove('faux');
});
for (const champ of ['#m-fdm', '#h-fdm']) $(champ).addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); } });
// fin de la saisie du n° de FDM : complété (023/2026) ; l'étape ouverte et celles du même jour rejoignent la mission
// (aussi celles rattachées au n° précédent mais jamais envoyées : correction d'une faute de frappe)
// v1.13 (C69) : c'est le n° de FDM de la MISSION ouverte ; deux missions de l'iPad n'ont jamais le même n°
// v1.51 (C187) : même règle depuis la barre du haut (el = #h-fdm), où une valeur sans « / » est refusée, case en rouge
function validerFdm(ev) {
  const el = ev.target, mo = M(), avant = mo.fdm || '', cleAvant = Sync.cle(mo), haut = el.id === 'h-fdm';
  if (el.readOnly) return;
  if (haut) {
    if (el.dataset.mission !== mo.id) { setTimeout(rendreMissionHaut); return; } // la mission a changé pendant la saisie
    const v = el.value.trim();
    if (v && v !== avant && !(tapeFdm(v) && completerFdm(v).includes('/'))) {
      if (!el.classList.contains('faux')) toast('N° de FDM refusé : il doit contenir « / » (exemple : 023/2026).', 5000);
      el.classList.add('faux');
      return;
    }
    el.classList.remove('faux');
  }
  const f = tapeFdm(el.value) ? completerFdm(el.value) : el.value.replace(/\s+/g, ' ').trim();
  if (f === avant || (f && Sync.memePartage(cleAvant, f))) { el.value = avant; return; } // même nom aux majuscules près : rien ne change
  if (f && !Sync.partageValide(f)) {
    el.value = avant;
    toast(`Nom de mission : lettres, chiffres, espaces et tiret, ${Sync.NOM_MAX} caractères au plus, avec au moins une lettre.`, 5000);
    return;
  }
  const parNom = !!f && !Sync.fdmValide(f), suivante = Sync.cle({ nom: parNom ? f : mo.nom, fdm: parNom ? '' : f });
  const autre = Missions.avecFdm(suivante, mo.id);
  if (autre) {
    el.value = avant;
    fenetreFdmPris(suivante, autre);
    return;
  }
  // v1.54 (C194) : un nom tapé dans la case du menu est le Nom Mission (le n° de FDM éventuel est retiré)
  if (parNom) renommerMission(mo.id, f);
  Missions.modifier(mo.id, m => {
    if (!f && !m.nom) m.nom = avant ? `FDM ${avant}` : Missions.nomParDefaut(E.date); // jamais sans nom
    m.fdm = parNom ? '' : f;
  });
  el.value = parNom ? '' : f;
  if (suivante) {
    for (const x of Missions.etapesDe(mo.id).concat(Stock.lire(E.id) ? [] : [E])) {
      const y = x.id === E.id ? E : Stock.lire(x.id);
      if (y && (!y.fdm || (y.fdm === cleAvant && !y.sync))) { y.fdm = suivante; if (y === E) sauver(); else Stock.remplacer(y); }
    }
  }
  majPastille(); rendreMenu();
}
function fenetreFdmPris(f, autre) {
  fermerMenu();
  const fe = ouvrir(`<div class="entete-f"><h2>N° de FDM déjà utilisé</h2></div>
<p class="msg-mission">${Sync.fdmValide(f) ? `Le n° de FDM ${echap(f)}` : `Le nom de partage « ${echap(f)} »`} est déjà celui d'une autre mission de cet iPad : « ${echap(Missions.nomAffiche(autre))} ». Deux missions ne peuvent pas avoir le même n° de FDM ou nom de partage.</p>
<div class="actions"><button class="act ok" id="fp-ouvrir">Ouvrir cette mission</button><button class="act annuler" id="fp-f">Fermer</button></div>`);
  fe.querySelector('#fp-f').onclick = fermer;
  fe.querySelector('#fp-ouvrir').onclick = () => { fermer(); avantDeQuitter(() => ouvrirMission(autre.id)); };
}

// ------------------------------------------------------------ missions (v1.13, C69)
const dateHeure = ms => { const d = new Date(ms), p = n => String(n).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)} à ${p(d.getHours())}:${p(d.getMinutes())}`; };
/** Ouvre une mission : sa dernière étape modifiée (ou une étape vide). L'étape quittée est enregistrée telle quelle. */
function ouvrirMission(id) {
  const m = Missions.lireMission(id);
  if (!m) return;
  sauver();
  const t = Missions.etapesDe(id).sort((a, b) => (b.modifie || 0) - (a.modifie || 0));
  const quittee = M().id;
  E = surSaVersion(t[0] || etapeVide(m));
  sauver(); oublierSiVide(quittee); rendre(); montrerNouvelle(); // le bandeau ne concerne que la mission ouverte
  setTimeout(verifierAutres, 0);
  toast(`Mission ouverte : ${Missions.nomAffiche(m)}.`);
}
/** Crée une mission et l'ouvre sur une étape vide. */
function creerMission({ nom = '', fdm = '' }) {
  sauver(); // l'étape quittée reste telle quelle dans sa mission
  const quittee = M().id;
  const m = Missions.creer({ nom, fdm });
  E = etapeVide(m); // étape 1/1 : avion et version de la mission précédente, le reste vide
  sauver(); try { Doc.sauvegarder(m.id); } catch (_) { /* rien */ } // v1.25 (C131) : nouvelle mission = sauvegardée (vide)
  oublierSiVide(quittee);
  return m;
}
function fenetreMissions() {
  fermerMenu();
  const f = ouvrir(`<div class="entete-f"><h2>Charger Mission</h2></div><div id="mi-liste" class="m-liste missions defile"></div>
<div class="actions"><button class="act neutre" id="mi-n" style="flex:1">Nouvelle Mission</button><button class="act annuler" id="mi-f" style="flex:1">Fermer</button></div>`, 'centree');
  f.querySelector('#mi-f').onclick = fermer;
  f.querySelector('#mi-n').onclick = fenetreNouvelleMission;
  rendreMissions();
}
/** Étapes d'une mission (dans l'ordre), trajet 1re → dernière, date de la 1re. */
function resumeMission(m) {
  const et = Missions.etapesDe(m.id);
  if (m.id === M().id && !et.some(x => x.id === E.id)) et.push(E);
  trierEtapes(et);
  const t1 = (et[0] && et[0].trajet) || '', tn = (et[et.length - 1] && et[et.length - 1].trajet) || '';
  const trajet = !t1 && !tn ? 'sans trajet' : t1 === tn || et.length < 2 ? t1 || tn : `${t1 || '…'} → ${tn || '…'}`;
  return { et, trajet, date: (et[0] && et[0].date) || 'sans date' };
}
function rendreMissions() {
  const z = $('#mi-liste');
  if (!z) return;
  const ouverte = M().id;
  const t = Missions.toutes().map(m => { const r = resumeMission(m); return { m, ...r, modif: Missions.derniereModif(m, r.et) }; }).sort((a, b) => b.modif - a.modif);
  z.innerHTML = t.map(({ m, et, trajet, modif }) => {
    const ici = m.id === ouverte;
    return `<div data-mission="${m.id}"${ici ? ' class="actuelle"' : ''}><span class="q"><b class="mi-nom">${echap(Missions.nomAffiche(m))}</b>${m.fdm && m.nom ? ` <span class="note">${echap(m.nom)}</span>` : ''}<br>`
      + `<span class="mi-info">${echap(trajet)} · ${echap((et[0] && et[0].date) || 'sans date')} · ${et.length} étape${et.length > 1 ? 's' : ''} · modifiée le ${dateHeure(modif)}</span></span>`
      + `<div class="mi-boutons">${ici ? '<b class="pastille-ouverte marque ouvert">ouverte</b>' : `<button class="bt-mi" data-mi-ouvrir="${m.id}">Ouvrir</button>`}`
      + `<button class="bt-mi" data-mi-renommer="${m.id}">Renommer</button>`
      + `${ici ? '' : `<button class="bt-mi rouge" data-mi-suppr="${m.id}">Supprimer</button>`}</div></div>`;
  }).join('');
  z.querySelectorAll('[data-mi-ouvrir]').forEach(b => b.onclick = () => { fermer(); ouvrirMission(b.dataset.miOuvrir); });
  z.querySelectorAll('[data-mi-renommer]').forEach(b => b.onclick = () => fenetreRenommer(b.dataset.miRenommer));
  z.querySelectorAll('[data-mi-suppr]').forEach(b => b.onclick = () => fenetreSupprimerMission(b.dataset.miSuppr));
}
function fenetreSupprimerMission(id) {
  const m = Missions.lireMission(id);
  if (!m || id === M().id) return; // la mission ouverte ne se supprime pas
  const n = Missions.etapesDe(id).length;
  const f = ouvrir(`<div class="entete-f"><h2>Supprimer la mission ?</h2></div>
<p class="msg-mission"><b>${echap(Missions.nomAffiche(m))}</b> et ${n > 1 ? `ses ${n} étapes seront effacées` : n ? 'son étape sera effacée' : 'elle sera effacée'} de cet iPad. Rien n'est effacé sur le NAS.</p>
<div class="actions"><button class="act annuler" id="ms-oui">Supprimer</button><button class="act neutre" id="ms-non">Annuler</button></div>`, 'centree');
  f.querySelector('#ms-non').onclick = fenetreMissions;
  f.querySelector('#ms-oui').onclick = () => { Sync.oublierMission(Sync.cle(m)); Missions.supprimer(id); Doc.oublier(id); toast('Mission supprimée de cet iPad.'); fenetreMissions(); };
}
// v1.27 : renommer change aussi le nom de la mission sauvegardée (v1.28 : aussi depuis la zone de saisie du menu)
function renommerMission(id, nom) {
  const avant = Sync.cle(Missions.lireMission(id));
  Missions.modifier(id, x => { x.nom = nom; delete x.nomAvant; });
  Sync.suivreNom(avant, Sync.cle(Missions.lireMission(id)));
  try { Doc.renommer(id, nom); } catch (_) { /* rien */ }
}
/** v1.54 (C194) : autre mission de l'appareil déjà partagée par ce nom (sans n° de FDM : le nom est la clé). */
const nomPris = (nom, fdm = '', sauf = null) => (fdm ? null : Missions.avecFdm(Sync.cle({ nom }), sauf));
function fenetreRenommer(id) {
  const m = Missions.lireMission(id);
  if (!m) return;
  const f = ouvrir(`<div class="entete-f"><h2>Renommer la mission</h2></div>
<label class="champ-plein"><span>Nom de la mission</span><input id="mr-nom" maxlength="40" autocomplete="off" value="${echap(m.nom || (m.fdm ? '' : Missions.nomAffiche(m)))}"></label>
${m.fdm ? `<p class="note-mission">Elle reste affichée « FDM ${echap(m.fdm)} » ; ce nom apparaît en petit dessous.</p>` : ''}
<div id="mr-msg" class="m-mdp-msg ko"></div>
<div class="actions"><button class="act ok" id="mr-ok">Enregistrer</button><button class="act annuler" id="mr-non">Annuler</button></div>`, 'centree');
  f.querySelector('#mr-non').onclick = fenetreMissions;
  const ok = () => {
    const nom = f.querySelector('#mr-nom').value.trim();
    if (!nom && !m.fdm) { f.querySelector('#mr-msg').textContent = 'Tape un nom.'; return; }
    if (nomPris(nom, m.fdm, id)) { f.querySelector('#mr-msg').textContent = 'Une autre mission de cet iPad a déjà ce nom.'; return; }
    renommerMission(id, nom);
    fenetreMissions();
  };
  f.querySelector('#mr-ok').onclick = ok;
  f.querySelector('#mr-nom').addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); ok(); } });
}
function fenetreNouvelleMission() {
  const f = ouvrir(`<div class="entete-f"><h2>Nouvelle mission</h2></div>
<label class="champ-plein"><span>N° de FDM</span><input id="nm-fdm" maxlength="8" placeholder="000/2026" inputmode="numeric" pattern="[0-9]*" autocomplete="off"></label>
<p class="ou-mission">ou</p>
<label class="champ-plein"><span>Nom</span><input id="nm-nom" maxlength="40" autocomplete="off"></label>
<div id="nm-msg" class="m-mdp-msg ko"></div>
<div class="actions"><button class="act ok" id="nm-ok">Créer</button><button class="act annuler" id="nm-non">Annuler</button></div>`, 'centree');
  const fdm = f.querySelector('#nm-fdm'), msg = f.querySelector('#nm-msg');
  fdm.addEventListener('input', ev => {
    const el = ev.target, r = formater('fdm', el.value, el.selectionStart ?? el.value.length, (ev.inputType || '').startsWith('delete'));
    if (el.value !== r.texte) { el.value = r.texte; try { el.setSelectionRange(r.curseur, r.curseur); } catch (_) { /* rien */ } }
    msg.textContent = '';
  });
  fdm.addEventListener('blur', () => { fdm.value = completerFdm(fdm.value); });
  f.querySelector('#nm-non').onclick = fenetreMissions;
  f.querySelector('#nm-ok').onclick = () => {
    const fd = completerFdm(fdm.value), nom = f.querySelector('#nm-nom').value.trim();
    fdm.value = fd;
    if (!fd && !nom) { msg.textContent = 'Tape un n° de FDM ou un nom (au moins l\'un des deux).'; return; }
    if (fd && !Sync.fdmValide(fd)) { msg.textContent = 'N° de FDM au format 023/2026.'; return; }
    const autre = Missions.avecFdm(fd);
    if (autre) {
      msg.innerHTML = `Le n° de FDM ${echap(fd)} est déjà celui de la mission « ${echap(Missions.nomAffiche(autre))} ». <button class="lien" id="nm-autre">Ouvrir cette mission</button>`;
      msg.querySelector('#nm-autre').onclick = () => { fermer(); ouvrirMission(autre.id); };
      return;
    }
    if (nomPris(nom, fd)) { msg.textContent = 'Une autre mission de cet iPad a déjà ce nom : choisis un autre nom, ou ajoute un n° de FDM.'; return; }
    const m = creerMission({ nom, fdm: fd });
    fermer(); rendre(); majPastille();
    toast(`Nouvelle mission : ${Missions.nomAffiche(m)}.`);
  };
}
// ------------------------------------------------------------ v1.25 (C131) : mission « comme un document »
/** Sauvegarde Mission (l'étape ouverte est enregistrée d'abord). Faux si la mémoire de l'iPad est pleine. */
function sauvegarderMission(avecMessage = true) {
  sauver();
  try { Doc.sauvegarder(M().id); } catch (_) { toast('Mémoire de l\'iPad pleine : mission non sauvegardée. Supprime une ancienne mission (Charger Mission).', 8000); return false; }
  if (avecMessage) toast(`Mission sauvegardée sur l'iPad : ${Missions.nomAffiche(M())}.`);
  if (!$('#menu').hidden) rendreMenu();
  return true;
}
/** « Ne pas sauvegarder » : la mission ouverte revient à sa dernière sauvegarde. */
function revenirMission() {
  const m = M();
  if (!Doc.revenir(m.id)) return;
  const t = Missions.etapesDe(m.id).sort((a, b) => (b.modifie || 0) - (a.modifie || 0));
  E = surSaVersion(Stock.lire(E.id) || t[0] || etapeVide(m, E));
  sauver(); majPastille(); rendre();
}
/** Avant de quitter la mission ouverte (Nouvelle Mission, Charger Mission) : s'il y a des modifications non sauvegardées,
 *  « Sauvegarder la mission en cours sur l'iPad ? » Sauvegarder / Ne pas sauvegarder / Annuler. Sinon : suite() tout de suite. */
function avantDeQuitter(suite) {
  fermerMenu();
  sauver();
  if (!Doc.nonSauvegardee(M().id)) { suite(); return; }
  const f = ouvrir(`<div class="entete-f"><h2>Sauvegarder la mission en cours sur l'iPad ?</h2></div>
<p class="msg-mission" id="sv-texte"><b>${echap(Missions.nomAffiche(M()))}</b> a des modifications non sauvegardées.</p>
<p class="note-copie">Ne pas sauvegarder : la mission revient à sa dernière sauvegarde.</p>
<div class="actions"><button class="act ok" id="sv-oui">Sauvegarder</button><button class="act vider" id="sv-non">Ne pas sauvegarder</button><button class="act annuler" id="sv-annuler">Annuler</button></div>`, 'centree');
  f.querySelector('#sv-annuler').onclick = fermer;
  f.querySelector('#sv-oui').onclick = () => { fermer(); if (sauvegarderMission(false)) suite(); };
  f.querySelector('#sv-non').onclick = () => { fermer(); revenirMission(); suite(); };
}
$('#m-nouvelle').addEventListener('click', () => avantDeQuitter(fenetreNouvelleMission));
$('#m-sauver').addEventListener('click', () => sauvegarderMission());
$('#m-charger').addEventListener('click', () => avantDeQuitter(fenetreMissions));
for (const champ of ['#m-fdm', '#h-fdm']) $(champ).addEventListener('change', validerFdm);
// v1.28 (C142) : nom de la mission tapé directement ; validé en quittant la case ou par Entrée ; même effet que « Renommer »
function validerNomMission(ev) {
  const el = ev.target, mo = M(), nom = el.value.replace(/\s+/g, ' ').trim();
  if (el.id === 'h-mission' && el.dataset.mission !== mo.id) { setTimeout(rendreMissionHaut); return; } // v1.51
  if (nom === (mo.nom || '')) { el.value = nom; return; }
  const autre = nomPris(nom, mo.fdm, mo.id);
  if (autre) { el.value = mo.nom || ''; fenetreFdmPris(nom, autre); return; }
  renommerMission(mo.id, nom);
  rendreMenu(); majPastille();
}
for (const champ of ['#m-mission', '#h-mission']) $(champ).addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); } });
for (const champ of ['#m-mission', '#h-mission']) for (const t of ['change', 'blur']) $(champ).addEventListener(t, validerNomMission);
for (const champ of ['#m-fdm', '#h-fdm']) $(champ).addEventListener('blur', validerFdm);
window.addEventListener('resize', () => rendreMissionHaut());
// v1.9 (C41) : mot de passe de l'équipe, tapé une fois et gardé sur l'iPad (jamais affiché ailleurs, jamais envoyé
// dans une adresse) ; œil pour vérifier ce qui est tapé ; « Oublier sur cet iPad » l'efface.
// v1.10 (C44, C51) : plus de petits textes gris ; le rappel « au moins 10 caractères » est seulement dans le message d'erreur
// v1.12 (C61, C65) : le mot de passe n'est enregistré qu'après « Valider » (vérifié par le NAS, un seul appel) ; ensuite
// la section affiche seulement « Mot de passe enregistré ✓ » (ni case remplie, ni points, ni œil) ; « Changer » rouvre
// une case vide. Le mot de passe reste enregistré sur l'iPad pour la synchro.
// (changementMdp, verifMdp : déclarés en haut du fichier)
// v1.14 (C71) : section déroulante ; fermée par défaut, ouverte d'office sans mot de passe ou après un refus du NAS
let mdpOuvert = false;
function deroulerMdp(ouvert) {
  mdpOuvert = ouvert;
  $('#m-mdp-corps').hidden = !ouvert; $('#sec-mdp').classList.toggle('ouvert', ouvert);
  $('#m-mdp-tete').setAttribute('aria-expanded', String(ouvert));
  $('#m-mdp-tete .fleche').textContent = ouvert ? '▾' : '▸';
}
$('#m-mdp-tete').addEventListener('click', () => { if (!mdpOuvert) masses.replier(); deroulerMdp(!mdpOuvert); }); // une seule partie ouverte à la fois
function noteMdp() {
  const r = Sync.reglages(), enregistre = !!r.mdp && !r.refusMdp, saisie = !r.mdp || !!r.refusMdp || changementMdp;
  const et = $('#m-mdp-etat');
  et.textContent = enregistre ? 'enregistré ✓' : r.mdp ? 'refusé : à revalider' : 'à saisir'; et.className = 'etat ' + (enregistre ? 'e-ok' : 'e-att');
  $('#m-mdp-saisie').hidden = !saisie; $('#m-mdp-ok').hidden = saisie;
  $('#m-oublier').disabled = !enregistre;
  $('#m-valider').disabled = verifMdp || !$('#m-mdp').value.trim();
}
function messageMdp(t, genre = '') { const m = $('#m-mdp-msg'); m.textContent = t; m.className = 'm-mdp-msg' + (genre ? ' ' + genre : ''); }
function viderSaisieMdp() { $('#m-mdp').value = ''; $('#m-mdp').type = 'password'; $('#m-oeil').classList.remove('vu'); $('#m-oeil').setAttribute('aria-label', 'Afficher le mot de passe'); }
async function validerMdp() {
  const v = $('#m-mdp').value;
  if (verifMdp || !v.trim()) return; // un seul appel par appui
  verifMdp = true; noteMdp(); messageMdp('Vérification…', 'att');
  try {
    await Sync.verifierMdp(v);
    viderSaisieMdp(); changementMdp = false;
    messageMdp('Mot de passe accepté', 'ok');
  } catch (err) {
    messageMdp(err.message, 'ko');
  } finally { verifMdp = false; noteMdp(); }
}
$('#m-mdp').addEventListener('input', () => { messageMdp(''); noteMdp(); });
$('#m-mdp').addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); validerMdp(); } });
$('#m-valider').addEventListener('click', validerMdp);
$('#m-changer').addEventListener('click', () => { changementMdp = true; viderSaisieMdp(); messageMdp(''); noteMdp(); $('#m-mdp').focus(); });
$('#m-oeil').addEventListener('click', () => {
  const el = $('#m-mdp'), vu = el.type === 'password';
  el.type = vu ? 'text' : 'password';
  $('#m-oeil').classList.toggle('vu', vu);
  $('#m-oeil').setAttribute('aria-label', vu ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
});
$('#m-oublier').addEventListener('click', () => {
  Sync.oublierMdp();
  viderSaisieMdp(); changementMdp = false; messageMdp('');
  noteMdp(); toast('Mot de passe oublié sur cet iPad.');
});

// ------------------------------------------------------------ corbeille
// Les centrages enregistrés ne sont jamais modifiés : l'effacement crée un nouveau centrage (nouvel id),
// l'ancien reste tel quel dans la liste « Centrages ».
// v1.15 (C83) : poubelle : « Réinitialiser Chargement », « Supprimer cette Étape », « Effacer toutes les Étapes » (v1.27), Annuler
function fenetreCorbeille() {
  const t = etapesDuJour(), i = t.findIndex(x => x.id === E.id), n = nEtape(E, t, i), m = M();
  const f = ouvrir(`<div class="entete-f"><h2>Poubelle</h2><span class="note" id="cb-entete">${echap(indicatifCourt(E.indicatif))} · ${NOM_VERSION[E.version]} · étape ${n}</span></div>
<div class="choix-corbeille">
<button class="act vider" id="cb-charge"><b>Réinitialiser Chargement</b><span>rangs, sièges, JS, PSC, soutes, palettes · penderie à 30 kg · carburant, max du jour, trajet, vol, date, équipage, avion et version ne bougent pas</span></button>
<button class="act vider" id="cb-etape"><b>Supprimer cette Étape</b><span>${t.length > 1 ? 'les étapes suivantes sont renumérotées ; tu arrives sur l\'étape précédente' : 'c\'est la seule étape : elle est remise à vide'}</span></button>
<button class="act vider" id="cb-tout"><b>Effacer toutes les Étapes</b><span>page blanche, comme Nouvelle Mission · la mission ${echap(Missions.nomAffiche(m))} sauvegardée reste dans Charger Mission</span></button>
<button class="act annuler" id="cb-annuler">Annuler</button></div>`);
  f.querySelector('#cb-annuler').onclick = fermer;
  // v1.28 (C141) : chaque action de la Poubelle demande TOUJOURS confirmation (bouton rouge pour agir, Annuler : rien ne change)
  const confirmer = async (titre, oui, action) => { fermer(); if (await fenetreConfirmer({ titre, texte: '', oui })) action(); };
  f.querySelector('#cb-charge').onclick = () => confirmer(`Réinitialiser le chargement de l'étape ${n} ?`, 'Réinitialiser',
    () => { reinitialiserChargement(); toast('Chargement réinitialisé.'); });
  f.querySelector('#cb-etape').onclick = () => confirmer(`Supprimer l'étape ${n} ?`, 'Supprimer', supprimerCetteEtape);
  // modifications non sauvegardées : la fenêtre Sauvegarder / Ne pas sauvegarder / Annuler sert de confirmation (jamais deux fenêtres)
  f.querySelector('#cb-tout').onclick = () => {
    sauver();
    if (Doc.nonSauvegardee(M().id)) { fermer(); avantDeQuitter(pageBlanche); return; }
    confirmer('Effacer toutes les étapes ?', 'Effacer', () => avantDeQuitter(pageBlanche));
  };
}
/** Chargement de l'étape ouverte remis à zéro (même étape) : le carburant, le vol, l'avion… ne changent pas. */
function reinitialiserChargement() {
  // v1.54 (C192) : seules les cases Carburant vides clignotent
  changer(() => { if (E.carbu.dl === null || E.carbu.etape === null) E.clignote = true; E.charges = {}; E.bagages = {}; E.sieges = {}; delete E.psc; if (E.suivi) delete E.suivi.psc; return SANS_PSC; }); // penderie : 30 kg de base, comme le tableur
}
/** Supprime l'étape ouverte (suivantes renumérotées −1) ; ouvre la précédente, ou la suivante si c'était la 1re. */
function supprimerCetteEtape() {
  sauver();
  const t = etapesDuJour().map(x => (x.id === E.id ? E : Stock.lire(x.id) || x)), i = t.findIndex(y => y.id === E.id), x = t[i];
  if (t.length <= 1) {
    const vide = etapeVide(M(), E);
    Stock.supprimer(E.id);
    E = vide; sauver(); majPastille(); rendre();
    toast('Seule étape : remise à vide.');
    return;
  }
  const cible = t[i - 1] || t[i + 1];
  Stock.supprimer(E.id);
  const reste = t.slice(i + 1);
  if (numero(x) !== null && reste.length && numero(reste[0]) === numero(x) + 1) renumeroter(reste, numero(x));
  E = surSaVersion(Stock.lire(cible.id) || cible);
  if (Sync.estVide(E)) E.clignote = true; // v1.54 (C192) : étape vide à l'écran
  sauver(); majPastille(); rendre();
  toast('Étape supprimée.');
}
/** v1.27 (C138) : « Effacer toutes les Étapes » : page blanche, comme Nouvelle Mission (nouvelle mission vide, sans nom).
 *  La mission quittée reste telle qu'à sa dernière sauvegarde dans Charger Mission (avec son nom) : avantDeQuitter() a
 *  d'abord proposé Sauvegarder / Ne pas sauvegarder / Annuler s'il y avait des modifications. Rien n'est effacé sur le NAS. */
function pageBlanche() {
  sauver();
  const quittee = M(), garde = E;
  const nv = Missions.creer({ nom: '' });
  E = etapeVide(nv, garde);
  sauver(); try { Doc.sauvegarder(nv.id); } catch (_) { /* rien */ }
  oublierSiVide(quittee.id);
  rendre(); majPastille(); montrerNouvelle();
  toast(Missions.lireMission(quittee.id) ? `Page blanche. « ${Missions.nomAffiche(quittee)} » reste dans Charger Mission.` : 'Page blanche.', 4000);
}
/** Une page blanche quittée sans rien y taper (pas de nom, pas de n° de FDM, étapes vides) ne reste pas dans la liste. */
function oublierSiVide(id) {
  const m = Missions.lireMission(id);
  if (!m || id === M().id || m.nom || m.fdm || Missions.etapesDe(id).some(e => !Sync.estVide(e))) return;
  Missions.supprimer(id); Doc.oublier(id);
}

// ------------------------------------------------------------ étape suivante
// L'étape précédente reste enregistrée (nouveau centrage, nouvel id). Avion, version, date, équipage, max du jour,
// CDM et remarques sont gardés ; carburants vidés (ils clignotent) ; trajet = arrivée précédente en départ ; vol + 1.
function fenetreEtape() {
  const f = ouvrir(`<div class="entete-f"><h2>Étape suivante</h2><span class="note">${echap(E.trajet || '')}</span></div>
<p style="margin:6px 0 12px;font-size:17px;font-weight:700">Copier le chargement de l'étape précédente ?</p>
<div class="choix-corbeille">
<button class="act ok" id="et-oui"><b>Oui, copier</b><span>rangs (avec bagages), JS, PSC, soutes, penderie</span></button>
<button class="act neutre" id="et-non"><b>Non, cabine vide</b><span>chargement vidé, penderie à 30 kg</span></button>
<button class="act annuler" id="et-annuler">Annuler</button></div>`);
  f.querySelector('#et-annuler').onclick = fermer;
  f.querySelector('#et-oui').onclick = () => { fermer(); etape(true); };
  f.querySelector('#et-non').onclick = () => { fermer(); etape(false); };
}
// v1.14 (C74) : « Étape suivante » ajoute l'étape à la FIN de la mission, avec le n° qui suit la dernière (les insertions
// au milieu se font dans la fenêtre « Étapes de la mission ») ; trajet : arrivée de l'étape ouverte, comme avant
function etape(copier) {
  insererEtape(etapesDuJour().length, { modele: E, copier, depuis: E });
  toast(copier ? 'Étape suivante : chargement copié. Tape l\'arrivée et les carburants (en jaune).' : 'Étape suivante : cabine vide. Tape l\'arrivée et les carburants (en jaune).');
}

// ------------------------------------------------------------ événements
/** Passe l'étape E dans la version v ; versions sœurs : chargement repris. Renvoie ce qui n'a pas pu l'être. */
function passerVersion(v, nomR = () => undefined) {
  const de = E.version;
  let non = [];
  if (sontSoeurs(de, v)) {
    const dDe = { ...DEF[de], rangs: DEF[de].rangs.map(r => ({ ...r, nom: nomR(r) })) };
    non = reprendreChargement(E, de, v, dDe, DEF[v]);
    Psc.suivreVersion(E, de, v);
  }
  E.version = v;
  return non;
}
$('#versions').addEventListener('click', ev => {
  const b = ev.target.closest('[data-version]'); // v1.20 (C113) : zone de toucher = l'onglet visible, rien autour
  if (!b) return;
  const v = b.dataset.version;
  if (!versionExiste(v, E.indicatif)) { toast(`La version ${NOM_VERSION[v]} n'existe pas sur le ${E.indicatif}.`); return; }
  // v1.7 : Pax ↔ Pax + Tank et Combi ↔ Combi + Tank reprennent le chargement (le reste ne change pas)
  let nonRepris = [], notePsc = '';
  const de = E.version;
  changer(() => {
    nonRepris = passerVersion(v, r => (R && R.ok && R.c['I' + r.r] !== undefined ? R.c['I' + r.r] : undefined));
    E.versionTapee = true; // v1.43 (C176) : choisie à la main : l'import ne la change plus
    notePsc = replacerPsc(de);
  });
  if (notePsc) toast(`${sontSoeurs(de, v) ? `Chargement repris de ${NOM_VERSION[de]}${nonRepris.length ? `, sauf : ${nonRepris.join(', ')}` : ''}. ` : ''}${notePsc}.`, 6000);
  else if (sontSoeurs(de, v)) toast(nonRepris.length ? `Chargement repris de ${NOM_VERSION[de]}, sauf (n'existe pas en ${NOM_VERSION[v]}) : ${nonRepris.join(', ')}.` : `Chargement repris de ${NOM_VERSION[de]}.`, nonRepris.length ? 8000 : 2500);
});
$('#indicatif').addEventListener('change', ev => changer(() => { E.indicatif = ev.target.value; E.avionTape = true; }));
const CHAMPS_VOL = ['trajet', 'vol', 'date', 'equipage'];
let ordreAvantVol = null; // v1.14 (C74) : ordre des étapes quand on commence à taper le n° de vol
// Pastilles toujours sur une ligne. v1.21 (C114) : les onglets ne bougent jamais ; ce sont les pastilles qui
// s'adaptent : le détail rapetisse d'abord (12 px → 8 px), puis le gros chiffre (20 px → 13 px). Jamais de « … ».
function ajusterResume() {
  const r = $('#resume'), gap = 5;
  if (tel()) { // v1.31 (C148) : tailles fixes (app.css) ; v1.34 (C154) : détail sur UNE ligne, rapetissé s'il le faut
    r.style.fontSize = ''; r.style.removeProperty('--det');
    for (const d of r.querySelectorAll('.det-tel')) {
      d.style.fontSize = ''; d.style.whiteSpace = '';
      const essayer = min => { for (let t = 11.5; t > min && d.scrollWidth > d.clientWidth + 0.5; t -= 0.5) d.style.fontSize = t - 0.5 + 'px'; };
      essayer(9.5);
      if (d.scrollWidth > d.clientWidth + 0.5 && d.dataset.court) { d.textContent = d.dataset.court; d.style.fontSize = ''; essayer(8.5); } // soutes vides retirées
      if (d.scrollWidth > d.clientWidth + 0.5) d.style.whiteSpace = 'normal'; // jamais coupé : sur 2 lignes en dernier recours
    }
    return;
  }
  // somme des largeurs (le débordement à gauche ne compte pas dans scrollWidth, la bande étant alignée à droite)
  const tient = () => [...r.children].reduce((t, x) => t + x.getBoundingClientRect().width + gap, -gap) <= r.clientWidth + 0.5;
  const det = d => r.style.setProperty('--det', d + 'px');
  for (let t = 20; t >= 13; t -= 0.5) {
    r.style.fontSize = t + 'px'; det(8);
    if (!tient() && t > 13) continue; // même avec le plus petit détail, ce gros chiffre ne tient pas
    // plus grand détail qui tient (au quart de px), par moitiés : une vingtaine de mesures au plus en tout
    let lo = 8, hi = Math.min(12, t * 0.6);
    det(hi); if (tient()) return;
    while (hi - lo > 0.25) { const m = Math.round((lo + hi) * 2) / 4; det(m); if (tient()) lo = m; else hi = m; }
    det(lo); return;
  }
}
window.addEventListener('resize', () => { if (R && R.ok) { ajusterResume(); ajusterAvion(); } });
// Largeur de chaque case = son contenu complet (exemple type), avec la même petite marge ; s'élargit si besoin.
const MODELES_VOL = { trajet: 'LFTH-LFKB', vol: '88', date: '17/12/26', equipage: 'AAA/BBB/CCC/DDD' };
const mesureur = document.createElement('canvas').getContext('2d');
function ajusterLargeur(el) {
  const cs = getComputedStyle(el);
  mesureur.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const t = Math.max(mesureur.measureText(MODELES_VOL[el.id]).width, mesureur.measureText(el.value).width, mesureur.measureText(el.placeholder).width);
  el.style.width = Math.ceil(t + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth) + 2) + 'px';
}
// date impossible (ex. 32/13/26) ou incomplète : case rouge
function marquerDate(fini = document.activeElement !== $('#date')) {
  const t = $('#date').value;
  const faux = t !== '' && (t.length === 8 ? serieDate(t) === null : fini);
  $('#date').classList.toggle('faux', faux);
}
for (const id of CHAMPS_VOL) {
  const el = $('#' + id);
  el.addEventListener('input', ev => {
    const r = formater(id, el.value, el.selectionStart ?? el.value.length, (ev.inputType || '').startsWith('delete'));
    if (el.value !== r.texte) { el.value = r.texte; try { el.setSelectionRange(r.curseur, r.curseur); } catch (e) { /* rien */ } }
    E[id] = r.texte.replace(/[-/]$/, ''); // séparateur de fin non gardé (ni à l'impression)
    if (id === 'date') { E.dateTapee = true; marquerDate(false); } // v1.39 : date tapée : jamais remplacée par Suivi
    ajusterLargeur(el); ajusterResume();
    sauver(); // rien d'autre à redessiner
  });
  el.addEventListener('blur', () => {
    if (id === 'date') marquerDate(true);
    if (id === 'vol' && numero(E) !== null && ordreAvantVol) { // v1.14 (C74) : les étapes suivantes suivent (n° + 1)
      // ordre d'AVANT la saisie (le nouveau n° changerait le tri) ; seulement si l'étape suivante avait un n°
      const t = ordreAvantVol.map(k => (k === E.id ? E : Stock.lire(k))).filter(Boolean), i = t.findIndex(x => x.id === E.id);
      ordreAvantVol = null;
      if (i >= 0 && (i === t.length - 1 || numero(t[i + 1]) !== null)) renumeroter(t.slice(i), numero(E));
      rendreEtapes();
    }
  });
  if (id === 'vol') el.addEventListener('focus', () => { ordreAvantVol = etapesDuJour().map(x => x.id); });
}
$('#cabine').addEventListener('click', ev => { const g = ev.target.closest('[data-k]'); if (g) touchCabine(g.dataset.k); });
// Appui long (0,5 s) sur un siège : fenêtre du siège. Seul le toucher qui le termine est ignoré : pas de rotation,
// et la fenêtre qui vient de s'ouvrir reste ouverte. Pas de loupe ni de sélection d'iOS (voir app.css).
let appui = null, ignorerClic = 0; // Infinity pendant l'appui long, puis heure limite pour ignorer le clic qui le termine
$('#cabine').addEventListener('pointerdown', ev => {
  const g = ev.target.closest('[data-k^="siege:"]');
  if (!g) return;
  const [, i, j] = g.dataset.k.split(':').map(Number);
  if (appui) clearTimeout(appui.t);
  appui = { x: ev.clientX, y: ev.clientY, t: setTimeout(() => { appui = null; ignorerClic = Infinity; fenetreSiege(i, j); }, 500) };
});
$('#cabine').addEventListener('pointermove', ev => { if (appui && Math.hypot(ev.clientX - appui.x, ev.clientY - appui.y) > 12) { clearTimeout(appui.t); appui = null; } });
const finAppui = () => { if (appui) { clearTimeout(appui.t); appui = null; } if (ignorerClic === Infinity) ignorerClic = Date.now() + 400; };
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, finAppui, true);
window.addEventListener('click', ev => { if (Date.now() < ignorerClic) { ignorerClic = 0; ev.stopPropagation(); ev.preventDefault(); } }, true);
for (const t of ['contextmenu', 'selectstart']) $('#cabine').addEventListener(t, ev => ev.preventDefault());

// v1.11 (C56) : glisser le doigt vers la GAUCHE = étape suivante, vers la DROITE = étape précédente (comme une page).
// Geste net : au moins 80 points, au moins deux fois plus horizontal que vertical. Partout sur l'écran principal, même
// en partant d'un siège ou d'un « + » : un glissé ne touche jamais un siège, n'ouvre rien et annule l'appui long.
// Rien si une fenêtre, le menu ☰ ou la feuille est ouvert, ni pendant une saisie au clavier. Pas d'étape créée.
const GLISSE_MIN = 80, GLISSE_SUIVI = 12;
let glisse = null;
const pagesGlisse = () => (tel() // v1.34 : téléphone : conteneurs aplatis : on fait glisser les blocs qui défilent
  ? ['#tel-vol', '.ligne-vol .sel', '#versions', '#cabine', '#indispo', '#principal .col > .k', '#masses', '#centrage']
  : ['.card.vol', '#indispo', '#principal']).flatMap(s => [...document.querySelectorAll(s)]);
function decaler(x, duree = 0, opacite = 1, courbe = 'ease-out') {
  for (const el of pagesGlisse()) {
    el.style.transition = duree ? `transform ${duree}ms ${courbe}, opacity ${duree}ms ${courbe}` : 'none';
    el.style.transform = x ? `translateX(${x}px)` : '';
    el.style.opacity = opacite === 1 ? '' : String(opacite);
  }
}
const ecranLibre = () => $('#fenetre').hidden && $('#menu').hidden && $('#feuille').hidden
  && !(document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName));
document.addEventListener('pointerdown', ev => {
  if (!ev.isPrimary) { glisse = null; decaler(0, 150); return; } // deuxième doigt : pas de glissé
  if ((ev.pointerType === 'mouse' && ev.button !== 0) || !ecranLibre() || ev.target.closest('input, select, textarea')) { glisse = null; return; }
  glisse = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, suivi: false, haut: window.scrollY };
});
document.addEventListener('pointermove', ev => {
  if (!glisse || ev.pointerId !== glisse.id) return;
  const dx = ev.clientX - glisse.x, dy = ev.clientY - glisse.y;
  if (!glisse.suivi && Math.abs(dx) > GLISSE_SUIVI && Math.abs(dx) > Math.abs(dy)) {
    glisse.suivi = true;
    if (appui) { clearTimeout(appui.t); appui = null; } // jamais d'appui long pendant un glissé
  }
  if (glisse.suivi) decaler(dx * 0.45);
});
document.addEventListener('pointerup', ev => {
  if (!glisse || ev.pointerId !== glisse.id) return;
  const g = glisse, dx = ev.clientX - g.x, dy = ev.clientY - g.y;
  glisse = null;
  if (!g.suivi) return; // simple toucher : rien à faire ici
  ignorerClic = Date.now() + 400; // le clic qui suit un glissé n'est jamais un toucher
  // v1.45 (C177) : téléphone : la page a défilé pendant le geste : jamais un changement d'étape
  const defile = tel() && Math.abs(window.scrollY - g.haut) > 4;
  if (defile || !ecranLibre() || Math.abs(dx) < GLISSE_MIN || Math.abs(dx) < 2 * Math.abs(dy)) { decaler(0, 160); return; }
  const sens = dx < 0 ? 1 : -1; // gauche : suivante ; droite : précédente
  const t = etapesDuJour(), i = t.findIndex(x => x.id === E.id);
  if (!t[i + sens]) { decaler(-sens * 28, 90); setTimeout(() => decaler(0, 260, 1, 'cubic-bezier(.3,1.6,.5,1)'), 90); return; } // rebond
  decaler(-sens * 140, 120, 0);
  setTimeout(() => {
    allerEtape(sens); // même enregistrement que les flèches ‹ ›
    decaler(sens * 140, 0, 0);
    requestAnimationFrame(() => requestAnimationFrame(() => decaler(0, 170)));
  }, 120);
});
document.addEventListener('pointercancel', ev => { if (glisse && ev.pointerId === glisse.id) { glisse = null; decaler(0, 160); } });
document.querySelectorAll('button.v').forEach(b => b.addEventListener('click', () => {
  const ch = b.dataset.champ;
  if (ch === 'dl' || ch === 'etape') {
    const titre = ch === 'dl' ? 'Carburant au décollage' : 'Carburant d\'étape';
    return pave(titre, E.carbu[ch], v => changer(() => {
      E.carbu[ch] = v;
      if (E.carbu.dl !== null && E.carbu.etape !== null) E.clignote = false;
    }));
  }
  const m = maxJour(E);
  const titres = { zfw: 'Max Sans Carburant du jour', tow: 'Max décollage du jour', ldw: 'Max atterrissage du jour' };
  pave(titres[ch], m[ch], v => changer(() => { (E.maxJour[E.version] ??= {})[ch] = v ?? undefined; }), {
    note: `Maximum structural de ${E.indicatif} : ${kg(m.struct[ch])} kg.`,
    remettre: 'Max structural', surRemettre: () => changer(() => { if (E.maxJour[E.version]) delete E.maxJour[E.version][ch]; }),
  });
}));
$('#btn-feuille').addEventListener('click', ouvrirFeuille);
$('#f-fermer').addEventListener('click', fermerFeuille);
$('#f-partager').addEventListener('click', choisirPartage);
$('#btn-liste').addEventListener('click', fenetreListe);
$('#et-prec').addEventListener('click', () => allerEtape(-1));
$('#et-suiv').addEventListener('click', () => allerEtape(1));
$('#btn-corbeille').addEventListener('click', fenetreCorbeille);
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') { if (!$('#fenetre').hidden) fermer(); else if (!$('#feuille').hidden) fermerFeuille(); else if (!$('#menu').hidden) fermerMenu(); } });
// Jamais de zoom : Safari ignore parfois « user-scalable=no », on bloque donc aussi ses gestes de pincement.
for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, ev => ev.preventDefault(), { passive: false });
document.addEventListener('touchmove', ev => { if (ev.touches.length > 1) ev.preventDefault(); }, { passive: false });
document.addEventListener('dblclick', ev => ev.preventDefault(), { passive: false });

// Avertissement : écran seulement (l'impression ne reprend que les pages du tableur)
const montrerRev = () => { $('#rev-titre').textContent = `v${VERSION} · Rév. ${revActive()}`; };
montrerRev();
// v1.52 (C190) : données avions mises à jour depuis le fichier du tableur et reçues du NAS (maj-masses.js)
const masses = demarrerMasses({
  ouvrir, fermer, toast, fermerMenu, confirmer: fenetreConfirmer,
  libre: () => ecranLibre() && !echange && !reception,
  changee: () => { montrerRev(); rendre(); },
  autreSection: () => deroulerMdp(false),
});


// ------------------------------------------------------------ v1.45 (C179) : dans le panneau de Fiche Suivi Vol
// Les étapes arrivent de la Fiche par message (integre.js) : sans NAS ni mot de passe, mêmes règles que l'import.
/** Reprend ce que l'appli ouverte seule a pu enregistrer entre-temps (même mémoire sur PC). */
function relireMemoire() {
  Missions.relire();
  const x = Stock.lire(E.id);
  if (x && x.modifie === E.modifie) return;
  if (!$('#fenetre').hidden) fermer();
  E = surSaVersion(x || Stock.courant() || Stock.tous()[0] || E);
  if (!Missions.lireMission(Missions.missionDe(E))) E.mission = Missions.creer({ nom: Missions.nomParDefaut(E.date) }).id;
  sauver(); rendre(); majPastille();
}
let etapesRecues = null, reception = false, rendu = false; // rendu : la main est revenue à la Fiche pendant la réception
// v1.48 (C183) : la Fiche sait quelle étape est ouverte ici : message « etape » à chaque changement, et id dans « fermer ».
// id : fiche du dernier envoi de la Fiche (même FDM) ; étape sans fiche dans cet envoi : pas d'id.
let fichesRecues = new Set(), liens = new Map(), annoncee = null; // liens : étape d'ici -> fiche, pour un import refusé
function ficheOuverte() {
  const s = E.suivi && E.suivi.id, id = s && fichesRecues.has(s) ? s : liens.get(E.id);
  return id ? { id } : {};
}
function annoncerEtape() {
  // pendant la réception des étapes, l'étape demandée n'est pas encore ouverte : annoncée une seule fois, à la fin
  if (!INTEGRE || annoncee === null || reception) return;
  const f = ficheOuverte(), cle = `${E.id}|${f.id || ''}`;
  if (cle === annoncee) return;
  annoncee = cle; envoyer('etape', f);
}
async function recevoirEtapes(msg) {
  etapesRecues = msg; // le dernier envoi compte : un résumé encore ouvert est fermé sans rien changer
  if (reception) { if (!$('#fenetre').hidden) fermer(); return; }
  reception = true; rendu = false;
  try {
    while (etapesRecues) { const m = etapesRecues; etapesRecues = null; await traiterEtapes(m); }
  } catch (_) {
    toast('Étapes de la Fiche non reprises (mémoire pleine ?).', 6000); envoyer('erreur', { message: 'Étapes non reprises par Weight & Balance.' });
  } finally { reception = false; annoncerEtape(); }
}
// v1.50 (C184) : version de cette FDM sur le NAS (lecture seule, jamais d'envoi). Aucune mission ici : reprise toute seule,
// comme Importer. Mission déjà ici et NAS plus récent : question. Pas de mot de passe, pas de réseau, NAS muet : on continue.
const deQui = v => { const d = new Date(v.quand * 1000), j = d.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit' }), auj = new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit' }); return `par ${v.tri}, ${j === auj ? '' : `le ${j} `}à ${heure(v.quand)}`; };
/** Renvoie 'nas', 'garder' ou null (fenêtre fermée sans choisir : rien ne change). */
function fenetreNas(fdm, v, perte, dejaEchangee) {
  return new Promise(res => {
    let choix = null;
    const f = devant(ouvrir(`<div class="entete-f"><h2>FDM ${echap(fdm)}</h2></div>
<p class="msg-mission" id="nas-texte">Le NAS a ${dejaEchangee ? 'une version plus récente' : 'aussi une version'} de cette mission.</p>
<div class="choix-partage"><button class="btn" id="nas-oui" type="button">Récupérer celle du NAS (${echap(deQui(v))})</button><button class="btn" id="nas-non" type="button">Garder la mienne</button>
${perte ? '<p class="note-mission">Récupérer remplace la mission de cet appareil : tes modifications non exportées seront perdues.</p>' : ''}</div>`, 'centree'));
    fermer.apres = () => res(choix);
    f.querySelector('#nas-oui').onclick = () => { choix = 'nas'; fermer(); };
    f.querySelector('#nas-non').onclick = () => { choix = 'garder'; fermer(); };
  });
}
/** Renvoie une ligne à dire au pilote ('' : rien). */
async function reprendreNas(fdm, m) {
  let minuterie = 0, fenetre = false;
  const arret = new Promise(res => {
    minuterie = setTimeout(() => { // réponse pas immédiate : dit ce qu'on attend ; toucher à côté = continuer sans le NAS
      fenetre = true; if (!$('#menu').hidden) fermerMenu(); if (!$('#fenetre').hidden) fermer();
      devant(ouvrir('<p class="msg-mission" id="nas-attente">Lecture du NAS…</p>', 'centree'));
      fermer.apres = () => { fenetre = false; res({ raison: 'lecture arrêtée' }); };
    }, 400);
  });
  const n = await Promise.race([Sync.versionNas(fdm, m), arret]);
  clearTimeout(minuterie);
  if (fenetre) fermer();
  if (etapesRecues || rendu) return '';
  if (n.raison) return `Version du NAS pas lue : ${n.raison}`;
  if (n.vide || (m && !n.plusRecente)) return '';
  if (m) {
    const choix = await fenetreNas(fdm, n.version, Sync.aPerdre(m), !!Sync.etatExport(m));
    if (choix === 'garder') { Sync.ecarter(fdm, n.version.quand); oublierNouvelle(); return 'Ta version est gardée (celle du NAS : menu ☰, Importer)'; }
    if (choix !== 'nas') return '';
    sauver();
  } else creerMission({ fdm });
  const mission = Missions.avecFdm(fdm), nAvant = m && M().id === m.id ? numero(E) : null;
  await Sync.importer({ mission, lu: n.rep, confirmerPerte: async () => true });
  oublierNouvelle();
  try { Doc.sauvegarder(mission.id); } catch (_) { /* rien */ }
  ouvrirImportee(mission, nAvant);
  return `Version du NAS reprise (${deQui(n.version)})`;
}
async function traiterEtapes(msg) {
  const n = /^(\d{1,3})\/(\d{4})$/.exec(typeof msg.fdm === 'string' ? msg.fdm.trim() : ''), fdm = n ? `${n[1].padStart(3, '0')}/${n[2]}` : '';
  const refus = message => { toast(message, 6000); envoyer('erreur', { message }); };
  if (!fdm || !Sync.fdmValide(fdm)) { refus('N° de FDM absent ou incorrect dans la Fiche : rien ne change.'); return; }
  const fiches = (Array.isArray(msg.fiches) ? msg.fiches : []).filter(f => f && typeof f === 'object' && typeof f.id === 'string' && f.id);
  const idsFiches = Suivi.etapesDeFdm(fiches, fdm).map(s => s.id), nb = idsFiches.length;
  if (!nb) { refus(`Aucune étape reçue de la Fiche pour la FDM ${fdm} : rien ne change.`); return; }
  envoyer('recu', { fdm: msg.fdm, nb });
  while (echange) await new Promise(ok => setTimeout(ok, 200)); // échange avec le NAS en cours : on attend sa fin
  if (!$('#fenetre').hidden) fermer();
  if (!$('#menu').hidden) fermerMenu();
  if (!$('#feuille').hidden) fermerFeuille();
  relireMemoire();
  let m = Missions.avecFdm(fdm), note = '';
  if (m && m.id !== M().id) ouvrirMission(m.id);
  echange = true; // ni Exporter, ni Importer, ni autre lecture du NAS pendant ce temps
  try { note = await reprendreNas(fdm, m); } finally { echange = false; majPastille(); }
  if (etapesRecues || rendu) return; // la Fiche redonne toujours les étapes à la prochaine ouverture
  if (!$('#fenetre').hidden) fermer();
  if (!$('#menu').hidden) fermerMenu();
  m = Missions.avecFdm(fdm);
  if (!m) { creerMission({ fdm }); rendre(); majPastille(); } else if (m.id !== M().id) ouvrirMission(m.id);
  const id = M().id;
  let plan;
  echange = true;
  try { plan = await appliquerSuivi(fiches, fdm, () => M().id === id && M().fdm === fdm, true, note); } finally { echange = false; majPastille(); }
  fichesRecues = new Set(idsFiches); liens = new Map(plan.lignes.filter(l => l.e).map(l => [l.e.id, l.id]));
  if (etapesRecues || M().id !== id) return;
  const t = etapesDuJour(), l = plan.lignes.find(x => x.id === msg.ouvrirId);
  const cible = (msg.ouvrirId && (t.find(x => x.suivi && x.suivi.id === msg.ouvrirId) || (l && l.e && t.find(x => x.id === l.e.id)))) || t[0];
  if (cible && cible.id !== E.id) { sauver(); E = surSaVersion(Stock.lire(cible.id) || cible); sauver(); rendre(); }
}
/** Sauvegarde Mission avant de rendre la main à la Fiche. Faux : mémoire pleine (message affiché). */
function enregistrerPourFiche() {
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); // saisie en cours validée
  rendu = true;
  if (reception && !$('#fenetre').hidden) fermer(); // résumé ou question sans réponse : rien ne change
  return sauvegarderMission(false);
}
async function retourFiche() {
  if (!enregistrerPourFiche()) {
    envoyer('erreur', { message: 'Mémoire pleine : mission non sauvegardée.' });
    if (!await fenetreConfirmer({ titre: 'Mission non sauvegardée', texte: 'La mémoire de l\'appareil est pleine. Retourner à la Fiche quand même ?', oui: 'Retourner à la Fiche' })) return;
  }
  envoyer('fermer', reception ? {} : ficheOuverte()); // résumé d'import encore ouvert : rien n'a été choisi ici
}
function demarrerIntegre() {
  if (!INTEGRE) return;
  annoncee = `${E.id}|`;
  const pret = () => envoyer('pret', { version: VERSION });
  ecouter({
    ouvrir: () => { if (!reception && !echange) relireMemoire(); pret(); },
    etapes: recevoirEtapes,
    'demande-fermeture': () => { if (enregistrerPourFiche()) envoyer('ferme-ok'); else envoyer('erreur', { message: 'Mémoire pleine : mission non sauvegardée.' }); },
  }, () => { toast('Mettez à jour Weight & Balance', 10000); envoyer('erreur', { message: 'Mettez à jour Weight & Balance' }); });
  pret();
}
if (INTEGRE) {
  document.documentElement.classList.add('integre');
  // v1.46 (C180) : entre la poubelle et ☰, comme le bouton « W&B » de la Fiche
  $('#btn-corbeille').insertAdjacentHTML('afterend', '<button id="btn-fiche" class="btn2 btn-fiche" type="button" aria-label="Sauvegarder et revenir à la Fiche">Fiche</button>');
  $('#btn-fiche').addEventListener('click', retourFiche);
  // v1.51 (C187) : le n° de FDM vient de la Fiche : affiché, pas modifiable (barre et menu)
  for (const champ of ['#h-fdm', '#m-fdm']) { $(champ).readOnly = true; $(champ).tabIndex = -1; }
}

// ------------------------------------------------------------ démarrage
(async () => {
  try { mesure = (await polices(window.PDFLib)).mesure; } catch (e) { mesure = (s, t) => String(s).length * t * 0.5; }
  sauver();
  // v1.25 (C131) : missions d'avant la 1.25 (ou sans sauvegarde) gardées telles quelles = sauvegardées ; brouillon repris
  try { Doc.migrer(); } catch (_) { /* mémoire pleine : elles restent sans sauvegarde (jamais « non sauvegardé ») */ }
  if (Doc.nonSauvegardee(M().id)) toast('Modifications non sauvegardées reprises.', 5000);
  rendre();
  window.__app = { etat: () => E, calcul: () => R, saisies: () => saisiesMoteur(sansCDM(E)) }; // pour les tests
  demarrerIntegre();
  masses.demarrer();
})();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
// v1.32 : nouvelle version publiée. Le service worker la télécharge puis prend la main (« controllerchange »).
// - À l'ouverture, AVANT le premier toucher (et dans les 30 s), écran libre : la page se recharge et montre la nouvelle version.
// - Après le premier toucher : JAMAIS de rechargement tout seul ; petit bouton « Nouvelle version prête », touché quand on veut.
// La saisie et le brouillon de la mission sont enregistrés à chaque modification (et encore juste avant) : rien n'est perdu.
// Sans réseau ou réseau mauvais : rien n'est téléchargé, rien ne se passe ; un seul rechargement au plus par minute.
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const avaitVersion = !!navigator.serviceWorker.controller; // premier chargement de l'appli : rien à remplacer
  let ouverture = Date.now(), touche = false, majPrete = false;
  const marquerTouche = () => { touche = true; };
  document.addEventListener('pointerdown', marquerTouche, true);
  document.addEventListener('keydown', marquerTouche, true);
  const passer = (voulu = false) => { // voulu : bouton touché (jamais de boucle : un toucher = un rechargement)
    try { if (!voulu && Date.now() - Number(sessionStorage.getItem('maj-rechargee') || 0) < 60000) return false; sessionStorage.setItem('maj-rechargee', String(Date.now())); } catch (_) { return false; }
    sauver(); location.reload(); return true;
  };
  const montrerBouton = () => {
    if ($('#maj-prete')) return;
    const bt = document.createElement('button');
    bt.type = 'button'; bt.id = 'maj-prete'; bt.className = 'maj-prete'; bt.textContent = 'Nouvelle version prête';
    bt.onclick = () => { if (echange) { toast('Échange en cours : réessaie dans un instant.'); return; } passer(true); };
    document.body.append(bt);
  };
  const decider = () => {
    if (!majPrete) return;
    // v1.45 (C179) : dans le panneau de la Fiche : jamais de rechargement tout seul, seulement le bouton
    if (!INTEGRE && !touche && Date.now() - ouverture <= 30000 && ecranLibre() && !echange && document.visibilityState === 'visible' && passer()) return;
    montrerBouton();
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (avaitVersion) { majPrete = true; decider(); } });
  // iPad / téléphone : l'appli rouverte depuis l'écran d'accueil reprend souvent la page déjà ouverte = nouvelle ouverture.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    ouverture = Date.now(); touche = false;
    if (majPrete) decider();
    else navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {});
  });
}

