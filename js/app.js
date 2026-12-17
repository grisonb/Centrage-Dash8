// Centrage Dash 8 — écran principal, fenêtres et impression.
import { VERSION, REVISION_TABLEUR, DATE_REVISION_TABLEUR } from './version.js';
import { VERSIONS, calculer } from './moteur.js';
import { lecteurFeuille, casesRouges } from './feuille.js';
import { pagesImpression } from './impression.js';
import { pageSVG, documentPDF, polices } from './rendu.js';
import { dessinImage } from './dessins-avion.js';
import { svgCabine } from './cabine.js';
import { enveloppe, controleEnveloppe, svgEnveloppe } from './enveloppe.js';
import { alertesTableur } from './alertes.js';
import {
  DEF, AVIONS, nouvelEtat, charges, maxJour, saisiesMoteur, saisiesFeuille, etapeSuivante,
  immat, mrMre, versionDisponible,
} from './etat.js';
import * as Stock from './stockage.js';
import { formater } from './saisie.js';
import { maxSoute } from './soutes-max.js';
import { aujourdhui, serieDate } from './etat.js';

const $ = s => document.querySelector(s);
const kg = n => (n === null || n === undefined || n === '' || Number.isNaN(Number(n)) ? '' : Math.round(Number(n)).toLocaleString('fr-FR').replace(/ | /g, ' '));
const pct = n => (typeof n === 'number' && Number.isFinite(n) ? n.toFixed(2).replace('.', ',') : '—');
// nombre suivi de « kg » (plus petit, gris) dans les cases de saisie de masse
const avecKg = v => (kg(v) === '' ? '' : `${kg(v)}<span class="u">kg</span>`);
const echap = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const NOM_VERSION = { 'Pax': 'Pax', 'Pax +Tank': 'Pax + Tank', 'Fret': 'Fret', 'Combi': 'Combi', 'Combi + Tank': 'Combi + Tank', 'ECA': 'ECA', 'ABE': 'ABE' };

let E = Stock.courant() || nouvelEtat();
let R = null; // dernier calcul : { ok, c, lire, rouges, env }
let mesure = null; // mesure des textes (polices du PDF), chargée au démarrage

function sauver() { Stock.enregistrer(E); }
function toast(t, ms = 3500) {
  const el = $('#toast'); el.textContent = t; el.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => { el.hidden = true; }, ms);
}

// ------------------------------------------------------------ calcul
function calculerTout() {
  const v = E.version;
  const res = calculer(v, saisiesMoteur(E));
  if (!res.ok) return { ok: false, message: res.message };
  const lire = lecteurFeuille(v, saisiesFeuille(E), res.c, E.indicatif);
  const rouges = casesRouges(v, lire);
  return { ok: true, c: res.c, lire, rouges, env: enveloppe(v, lire) };
}

// ------------------------------------------------------------ affichage
function rendreVersions() {
  $('#versions').innerHTML = VERSIONS.map(v => {
    const dispo = versionDisponible(v, E.indicatif);
    return `<button class="chip${v === E.version ? ' on' : ''}${dispo ? '' : ' off'}" data-version="${v}">${NOM_VERSION[v]}</button>`;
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
// Un rang est CARGO s'il a des kg en B sans aucun passager ; sinon ses kg en B sont des bagages de passagers.
const rangCargo = (ch, r) => (Number(ch[r.B]) || 0) > 0 && !(Number(ch[r.A]) || 0) && !(Number(ch[r.E]) || 0);

/** Résumé en haut à droite, sur 2 lignes. */
function resume() {
  const d = DEF[E.version], ch = charges(E);
  const n = k => Number(ch[k]) || 0;
  const { a, e } = comptePax(d, ch);
  let bag = 0, fret = 0;
  for (const r of d.rangs) { if (rangCargo(ch, r)) fret += n(r.B); else bag += n(r.B); }
  fret += d.palettes.reduce((t, p) => t + n(p.cle), 0);
  for (const s of d.soutes) if (s.id === 'cpt3' || s.id === 'cpt4') fret += n(s.cle); // CPT 4 sans le lest
  const l1 = `${pluriel(a, 'adulte')} ${kg(a * 85)} kg + ${pluriel(e, 'enfant')} ${kg(e * 35)} kg`;
  let l2 = `Bagages ${kg(bag)} kg + Fret ${kg(fret)} kg = ${kg(bag + fret)} kg`;
  if (d.retardant) l2 += ` · ${d.retardant.nom} ${kg(n(d.retardant.cle))} kg`;
  return `<span class="r1">${l1}</span><span class="r2">${l2}</span>`;
}

function jauge(nom, masse, max, rouge) {
  const marge = max - masse;
  const coul = rouge || marge < 0 ? '#c4161c' : marge < 0.02 * max ? '#e08600' : '#16a34a';
  const coulT = rouge || marge < 0 ? '#c4161c' : marge < 0.02 * max ? '#b86a00' : '#137a2f';
  const l = Math.max(0, Math.min(100, (masse / max) * 100));
  // maquette « masses max » v3 : masse en noir gras, « / max » en rouge, trait rouge au bout de la barre (= max)
  const etat = rouge || marge < 0 ? 'rouge' : marge < 0.02 * max ? 'orange' : 'ok';
  return `<div class="gauge" data-jauge="${nom}"><div class="gl"><span class="nom">${nom}</span><span class="m"><b class="pastille ${etat}">${kg(masse)} kg</b><span class="mx">/ ${kg(max)} kg max</span></span></div>
<div class="gb"><div class="fill" style="width:${l}%;background:${coul}"></div><span class="trait-max"></span></div>
<div class="gs">${marge < 0 ? 'dépassement' : 'marge'} <b style="color:${coulT}">${kg(Math.abs(marge))} kg</b></div></div>`;
}

function rendre() {
  rendreVersions();
  const sel = $('#indicatif');
  if (!sel.options.length) sel.innerHTML = AVIONS.map(a => `<option>${a}</option>`).join('');
  sel.value = E.indicatif;
  $('#immat').textContent = `${immat(E.indicatif)} · ${mrMre(E.indicatif)}`;
  for (const id of CHAMPS_VOL) { if (document.activeElement !== $('#' + id)) $('#' + id).value = E[id] || ''; ajusterLargeur($('#' + id)); }
  marquerDate();

  R = calculerTout();
  $('#indispo').hidden = R.ok;
  $('#principal').hidden = !R.ok;
  if (!R.ok) {
    $('#indispo').textContent = `${R.message} Choisis une autre version ou un autre avion.`;
    $('#cabine').innerHTML = ''; $('#alertes-tableur').hidden = true; $('#resume').textContent = '';
    return;
  }
  const { c, rouges, lire, env } = R;
  $('#cabine').innerHTML = svgCabine(E.version, charges(E), c, rouges);
  $('#resume').innerHTML = resume();

  // carburant et max du jour
  const m = maxJour(E);
  const champ = (id, val, rouge) => { const b = $('#v-' + id); b.innerHTML = avecKg(val); b.classList.toggle('rouge', !!rouge); };
  champ('dl', E.carbu.dl); champ('etape', E.carbu.etape);
  $('#v-dl').classList.toggle('clignote', E.clignote && (E.carbu.dl === null || E.carbu.dl === ''));
  $('#v-etape').classList.toggle('clignote', E.clignote && (E.carbu.etape === null || E.carbu.etape === ''));
  champ('zfw', m.zfw, rouges.has('W8')); champ('tow', m.tow, rouges.has('AC8')); champ('ldw', m.ldw, rouges.has('AI8'));
  $('#s-zfw').textContent = `Max ${kg(m.struct.zfw)} kg`; $('#s-tow').textContent = `Max ${kg(m.struct.tow)} kg`; $('#s-ldw').textContent = `Max ${kg(m.struct.ldw)} kg`;

  // masses
  const pnt = E.version.startsWith('Pax') ? c.S76 : c.S79; // H11 = vide + PNT + penderie 30 + lest (formule du tableur)
  $('#jauges').innerHTML = `<div class="masse-base" id="masse-base"><div class="l1"><b>Masse de base</b><b class="v">${kg(c.H11)} kg</b></div>
<div class="l2">Vide ${kg(c.H6)} kg + PNT ${kg(pnt)} kg + Penderie 30 kg + Lest ${kg(c.H9)} kg</div></div>` + jauge('Sans carburant', c.H35, c.D36, rouges.has('H35')) + jauge('Décollage', c.H39, c.D40, rouges.has('H39')) + jauge('Atterrissage', c.H43, c.D44, rouges.has('H43'));
  const dispo = $('#dispo');
  dispo.classList.toggle('neg', c.T33 < 0);
  dispo.innerHTML = `<span><b style="font-size:15px">Charge disponible</b><br><span class="note">charge offerte ${kg(c.T29)} − charge marchande ${kg(c.T31)}</span></span><b class="gros">${kg(c.T33)} kg</b>`;

  // centrage
  const hors = controleEnveloppe(env);
  $('#mac-dl span').textContent = pct(c.AK45); $('#mac-att span').textContent = pct(c.AK46);
  $('#mac-dl').classList.toggle('hors', hors.some(t => t.startsWith('Décollage')));
  $('#mac-att').classList.toggle('hors', hors.some(t => t.startsWith('Atterrissage')));
  $('#graphe').innerHTML = svgEnveloppe(env);
  $('#verdict').innerHTML = hors.length ? `<div class="ko">⚠ Hors enveloppe${hors.map(t => `<div>${echap(t)}</div>`).join('')}</div>` : `<div class="ok">✓ Dans l'enveloppe</div>`;

  // alertes du tableur
  const al = alertesTableur(rouges, lire);
  const zone = $('#alertes-tableur');
  zone.hidden = !al.length;
  zone.innerHTML = al.length ? `Cases rouges du tableur :<ul style="margin:2px 0 0;padding:0">${al.map(t => `<li>${echap(t)}</li>`).join('')}</ul>` : '';
}

function changer(fn) { fn(); sauver(); rendre(); }

// ------------------------------------------------------------ fenêtres
function ouvrir(html, large = false) {
  const f = $('#fenetre');
  f.innerHTML = html; f.classList.toggle('large', large);
  f.hidden = false; $('#voile').hidden = false;
  f.scrollTop = 0;
  return f;
}
function fermer() { $('#fenetre').hidden = true; $('#voile').hidden = true; $('#fenetre').innerHTML = ''; }
$('#voile').addEventListener('click', fermer);

const CLAVIER = ['1', '2', '3', '4', '5', '⌫', '6', '7', '8', '9', '0', 'C'];
const touches = () => `<div class="kp">${CLAVIER.map(t => `<button data-t="${t}"${t === 'C' ? ' class="c"' : ''}>${t}</button>`).join('')}</div>`;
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
<div class="affiche${opt.avion ? '' : ' bleu'}" id="pv">${avecKg(s)}</div>${touches()}
<div id="pv-barres">${opt.barres ? opt.barres(s) : ''}</div>
${opt.note ? `<div class="note" style="margin-top:6px">${echap(opt.note)}</div>` : ''}
<div class="actions">${opt.remettre ? `<button class="act neutre" id="pv-r">${echap(opt.remettre)}</button>` : ''}<button class="act neutre" id="pv-a">Annuler</button><button class="act ok" id="pv-ok">OK</button></div>`);
  const aff = f.querySelector('#pv');
  brancherClavier(f, () => s, x => { s = x; aff.innerHTML = avecKg(s); if (opt.barres) f.querySelector('#pv-barres').innerHTML = opt.barres(s); });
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
  const coul = marge < 0 ? '#c4161c' : marge < 0.02 * max ? '#e08600' : '#16a34a';
  const coulT = marge < 0 ? '#c4161c' : marge < 0.02 * max ? '#b86a00' : '#137a2f';
  const l = Math.max(0, Math.min(100, (masse / max) * 100));
  return `<div class="bsoute" data-max="${max}"><div class="gl"><span class="nom">${echap(nom)}</span><span class="m"><b>${kg(masse)} kg</b><span class="mx">/ ${kg(max)} kg max</span></span></div>
<div class="gb"><div class="fill" style="width:${l}%;background:${coul}"></div><span class="trait-max"></span></div>
<div class="gs">${marge < 0 ? 'dépassement' : 'reste'} <b style="color:${coulT}">${kg(Math.abs(marge))} kg</b></div></div>`;
}

/** Barres de la fenêtre d'une soute, recalculées pendant la frappe (txt = valeur tapée). */
function barresSoute(type, cle, txt) {
  const v = E.version, d = DEF[v], c = R.c, x = Number(txt) || 0;
  const mx = id => maxSoute(v, E.indicatif, id);
  const note = `<div class="note">Max du tableur (${echap(E.indicatif)}, ${NOM_VERSION[v]}).</div>`;
  if (type === 'palette') return barreSoute('Palette', x, mx('palette')) + note;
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
  const cargo = rangCargo(ch, rg), meta = bg[rg.B];
  const st = { mode: cargo ? 'cargo' : 'pax', a: n(rg.A), e: n(rg.E), b: cargo ? String(n(rg.B)) : '',
    n: !cargo && n(rg.B) ? (meta ? meta.n : 1) : 0, p: !cargo && n(rg.B) ? String(meta ? meta.p : n(rg.B)) : '',
    clavier: false, repro: new Set() };
  const f = ouvrir('<div id="rg"></div>');
  const zone = f.querySelector('#rg');
  const poidsManquant = () => st.mode === 'pax' && st.n > 0 && !(Number(st.p) > 0);
  // ce que fera « OK » : le rang et les rangs cochés reçoivent le chargement (sauf manque de sièges)
  const appliquer = (cible, cibleBag = null) => {
    const refus = [];
    for (const j of [i, ...st.repro]) {
      const r = d.rangs[j];
      if (st.mode === 'pax' && st.a + st.e > r.sieges) { refus.push(nom(j)); continue; }
      delete cible[r.A]; delete cible[r.E]; delete cible[r.B];
      if (cibleBag) delete cibleBag[r.B];
      if (st.mode === 'pax') {
        if (st.a) cible[r.A] = st.a; if (st.e) cible[r.E] = st.e;
        if (st.n && Number(st.p)) { cible[r.B] = st.n * Number(st.p); if (cibleBag) cibleBag[r.B] = { n: st.n, p: Number(st.p) }; }
      } else if (Number(st.b)) cible[r.B] = Number(st.b);
    }
    return refus;
  };
  // pendant la frappe du poids : mise à jour sur place (le pavé reste branché)
  function majPoids() {
    const bagT = st.n * (Number(st.p) || 0);
    const bp = zone.querySelector('#rg-p');
    bp.innerHTML = avecKg(st.p); bp.classList.toggle('manque', poidsManquant());
    zone.querySelector('#rg-bt').textContent = `= ${kg(bagT)} kg pour le rang`;
    zone.querySelector('#rg-tot').innerHTML = `Total du rang : ${st.a} × 85 + ${st.e} × 35 + <b class="brun">${st.n} × ${kg(Number(st.p) || 0)} bagages</b> = <b>${kg(st.a * 85 + st.e * 35 + bagT)} kg</b>`;
  }
  function dessin() {
    const sieges = rg.sieges;
    st.n = Math.min(st.n, st.a + st.e);
    const btn = (type, k) => {
      const dis = type === 'a' ? k + st.e > sieges : type === 'e' ? st.a + k > sieges : k > st.a + st.e;
      const on = st[type === 'g' ? 'n' : type] === k;
      return `<button class="nbt${on ? ' ' + type : ''}" data-${type}="${k}"${dis ? ' disabled' : ''}>${k}</button>`;
    };
    const chips = d.rangs.map((_, j) => j === i ? `<span class="ch cur">${nom(j)}</span>` : `<button class="ch${st.repro.has(j) ? ' sel' : ''}" data-j="${j}">${st.repro.has(j) ? '✓ ' : ''}${nom(j)}</button>`).join('');
    const choisis = [...st.repro].sort((x, y) => x - y).map(nom);
    const bagT = st.n * (Number(st.p) || 0);
    const quoi = st.mode === 'pax' ? `${pluriel(st.a, 'adulte')} et ${pluriel(st.e, 'enfant')}${st.n ? ` (${st.n} × ${kg(Number(st.p) || 0)} kg de bagages)` : ''}` : `${st.b || 0} kg`;
    const apres = { ...ch }; appliquer(apres);
    const t = comptePax(d, apres);
    zone.innerHTML = `<div class="entete-f"><h2>Rang ${nom(i)}</h2><div class="total-avion" id="rg-total"><b>Total avion : ${t.a + t.e} pax</b><span>${pluriel(t.a, 'adulte')} · ${pluriel(t.e, 'enfant')}</span></div></div>
<div class="bascule"><button data-mode="pax" class="${st.mode === 'pax' ? 'pax' : ''}">PAX</button><button data-mode="cargo" class="${st.mode === 'cargo' ? 'cargo' : ''}">CARGO</button></div>
${st.mode === 'pax' ? `<div class="lab">Adultes <span class="note">(85 kg)</span></div><div>${[0, 1, 2, 3, 4].map(k => btn('a', k)).join('')}</div>
<div class="lab">Enfants <span class="note">(35 kg)</span></div><div>${[0, 1, 2, 3, 4].map(k => btn('e', k)).join('')}</div>
<div class="lab">Bagages <span class="note">(nombre de passagers avec bagage)</span></div><div>${[0, 1, 2, 3, 4].map(k => btn('g', k)).join('')}</div>
${st.n ? `<div class="poids-ligne"><span>Poids par bagage</span><button class="poids-bag${poidsManquant() ? ' manque' : ''}${st.clavier ? ' actif' : ''}" id="rg-p">${avecKg(st.p)}</button><span class="brun" id="rg-bt">= ${kg(bagT)} kg pour le rang</span></div>
${st.clavier ? `<div class="pave-petit">${touches()}</div>` : ''}` : ''}
<div class="note" id="rg-tot" style="margin-top:6px">Total du rang : ${st.a} × 85 + ${st.e} × 35${st.n ? ` + <b class="brun">${st.n} × ${kg(Number(st.p) || 0)} bagages</b>` : ''} = <b>${kg(st.a * 85 + st.e * 35 + bagT)} kg</b></div>`
    : `<div class="lab">Cargo sur les sièges du rang (kg)</div><div class="affiche" id="rg-b">${avecKg(st.b)}</div>${touches()}
<div class="note" style="margin-top:6px">Les sièges s'affichent en marron avec une valise.</div>`}
<div class="lab">Reproduire ce chargement aux rangs <span class="note" style="font-weight:400">· touche les rangs voulus</span></div><div>${chips}</div>
${choisis.length ? `<div class="note" style="margin-top:4px">Les rangs ${choisis.join(', ')} reçoivent aussi ${quoi}. Retoucher un rang le désélectionne.</div>` : ''}
<div class="actions"><button class="act vider" id="rg-v">Vider le rang</button><button class="act annuler" id="rg-a">Annuler</button><button class="act ok" id="rg-ok">OK</button></div>`;
    zone.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { st.mode = b.dataset.mode; st.clavier = false; dessin(); });
    zone.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { st.a = Number(b.dataset.a); dessin(); });
    zone.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { st.e = Number(b.dataset.e); dessin(); });
    zone.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { st.n = Number(b.dataset.g); if (st.n && !(Number(st.p) > 0)) st.clavier = true; dessin(); });
    zone.querySelectorAll('[data-j]').forEach(b => b.onclick = () => { const j = Number(b.dataset.j); st.repro.has(j) ? st.repro.delete(j) : st.repro.add(j); dessin(); });
    const bp = zone.querySelector('#rg-p');
    if (bp) bp.onclick = () => { st.clavier = !st.clavier; dessin(); };
    if (st.mode === 'cargo') brancherClavier(zone, () => st.b, x => { st.b = x; zone.querySelector('#rg-b').innerHTML = avecKg(x); });
    else if (st.clavier) brancherClavier(zone, () => st.p, x => { st.p = x; majPoids(); });
    zone.querySelector('#rg-v').onclick = () => { fermer(); changer(() => { const r = d.rangs[i]; delete ch[r.A]; delete ch[r.E]; delete ch[r.B]; delete bg[r.B]; }); };
    zone.querySelector('#rg-a').onclick = fermer; // rien ne change, rangs cochés compris
    zone.querySelector('#rg-ok').onclick = () => {
      if (poidsManquant()) { st.clavier = true; dessin(); toast('Tape le poids par bagage (ou mets Bagages à 0).'); return; }
      let refus = [];
      fermer();
      changer(() => { refus = appliquer(ch, bg); });
      if (refus.length) toast(`Pas assez de sièges au rang ${refus.join(', ')} : rang laissé tel quel.`);
    };
  }
  dessin();
}

function touchCabine(k) {
  const d = DEF[E.version], ch = charges(E);
  const [type, arg] = k.split(':');
  if (type === 'rang') return fenetreRang(Number(arg));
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
function pagesEnCours() {
  const v = E.version;
  return pagesImpression(v, R.lire, R.rouges, mesure, dessinImage);
}
function fenetreDetail() {
  if (!R.ok) return;
  const pages = pagesEnCours();
  const vue = (p, y1, y2) => pageSVG(p, 'class="graphe"', [0, y1 * p.hauteur, p.largeur, (y2 - y1) * p.hauteur]);
  const f = ouvrir(`<div class="entete-f"><h2>Détail du calcul — ${NOM_VERSION[E.version]}</h2><div><button class="chip on" data-o="1">Feuille de chargement</button> <button class="chip" data-o="2">Feuille de centrage</button> <button class="act neutre" id="d-f">Fermer</button></div></div>
<div class="note">Les feuilles du tableur, remplies avec ce centrage (cases roses = cases rouges du tableur).</div><div id="d-p"></div>`, true);
  const montrer = o => {
    f.querySelectorAll('[data-o]').forEach(b => b.classList.toggle('on', b.dataset.o === String(o)));
    f.querySelector('#d-p').innerHTML = o === 1 ? vue(pages[0], 0.02, 0.8) : vue(pages[1], 0.02, 0.92);
  };
  f.querySelectorAll('[data-o]').forEach(b => b.onclick = () => montrer(Number(b.dataset.o)));
  f.querySelector('#d-f').onclick = fermer;
  montrer(1);
}

// ------------------------------------------------------------ CDM et remarques
function fenetreCDM() {
  const ligneCDM = (l, i) => `<tr><td><input class="saisie-t" data-cdm="${i}.dest" value="${echap(l.dest)}"></td><td><input class="saisie-t" data-cdm="${i}.spec" value="${echap(l.spec)}"></td>
<td><input class="saisie-t" data-cdm="${i}.cpt" value="${echap(l.cpt)}" style="width:60px"></td><td><input class="saisie-t" data-cdm="${i}.masse" value="${echap(l.masse)}" inputmode="numeric" style="width:80px;text-align:right"></td></tr>`;
  const total = () => E.cdm.reduce((s, l) => s + (Number(l.masse) || 0), 0);
  const f = ouvrir(`<div class="entete-f"><h2>CDM et remarques</h2><button class="act ok" id="c-f" style="flex:0 0 auto">Fermer</button></div>
<div class="grille2" style="grid-template-columns:1fr 1fr">
<div><div class="lab">Changement de dernière minute <span class="note">(noté seulement : ne change pas le calcul, comme le tableur)</span></div>
<table class="t cdm"><tr><th>Dest</th><th>Spécification</th><th>Cl / Cpt</th><th>Masse +/−</th></tr>${E.cdm.map(ligneCDM).join('')}
<tr><td colspan="3" class="n">TOTAL DES C D M</td><td class="n" id="c-t">${kg(total())}</td></tr></table></div>
<div><div class="lab">Conditions de centrage et d'occupation des sièges</div>
<table class="t cdm"><tr><th style="width:80px">Rang</th><th>Restriction</th></tr>${E.conditions.map((l, i) => `<tr><td><input class="saisie-t" data-cond="${i}.rang" value="${echap(l.rang)}"></td><td><input class="saisie-t" data-cond="${i}.restriction" value="${echap(l.restriction)}"></td></tr>`).join('')}</table>
<div class="lab">SI</div><table class="t cdm">${E.si.map((l, i) => `<tr><td><input class="saisie-t" data-si="${i}" value="${echap(l)}"></td></tr>`).join('')}</table></div></div>
<div class="grille2" style="grid-template-columns:1fr 1fr"><div><div class="lab">Notes</div><table class="t cdm">${E.notes.map((l, i) => `<tr><td><input class="saisie-t" data-note="${i}" value="${echap(l)}"></td></tr>`).join('')}</table></div>
<div><div class="lab">Préparé par</div><table class="t cdm"><tr><td><input class="saisie-t" id="c-prep" value="${echap(E.prepare)}"></td></tr></table>
<div class="lab">Approuvé par</div><table class="t cdm"><tr><td><input class="saisie-t" id="c-app" value="${echap(E.approuve)}"></td></tr></table></div></div>`, true);
  f.addEventListener('input', ev => {
    const t = ev.target;
    if (t.dataset.cdm) { const [i, k] = t.dataset.cdm.split('.'); E.cdm[i][k] = k === 'masse' ? t.value.replace(/[^0-9\-]/g, '') : t.value; if (k === 'masse') { t.value = E.cdm[i][k]; f.querySelector('#c-t').textContent = kg(total()); } }
    else if (t.dataset.cond) { const [i, k] = t.dataset.cond.split('.'); E.conditions[i][k] = t.value; }
    else if (t.dataset.si) E.si[t.dataset.si] = t.value;
    else if (t.dataset.note) E.notes[t.dataset.note] = t.value;
    else if (t.id === 'c-prep') E.prepare = t.value;
    else if (t.id === 'c-app') E.approuve = t.value;
    sauver();
  });
  f.querySelector('#c-f').onclick = () => { fermer(); rendre(); };
}

// ------------------------------------------------------------ impression
function nomFichier() {
  const s = `Centrage ${E.indicatif} ${NOM_VERSION[E.version]} ${E.trajet || ''} ${(E.date || '').replace(/\//g, '-')}`.replace(/[^\w\- ]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s + '.pdf';
}
function fenetreApercu() {
  if (!R.ok) return;
  const pages = pagesEnCours();
  const f = ouvrir(`<div class="entete-f"><h2>Aperçu impression — 4 pages A4</h2><div><button class="btn" id="a-i">Imprimer (4 pages)</button> <button class="act neutre" id="a-f">Fermer</button></div></div>
<div class="note">Touche une page pour l'agrandir.</div><div class="apercu-pages" id="a-p">${pages.map(p => pageSVG(p)).join('')}</div>`, true);
  f.querySelector('#a-f').onclick = fermer;
  f.querySelector('#a-i').onclick = imprimer;
  const zone = f.querySelector('#a-p');
  zone.querySelectorAll('svg').forEach((s, i) => s.addEventListener('click', () => {
    if (zone.classList.toggle('zoom')) zone.innerHTML = pageSVG(pages[i]);
    else zone.innerHTML = pages.map(p => pageSVG(p)).join('');
    zone.querySelectorAll('svg').forEach((s2, j) => s2.addEventListener('click', () => { zone.classList.remove('zoom'); fenetreApercu(); }));
  }));
}
async function imprimer() {
  if (!R || !R.ok) { toast('Rien à imprimer : version indisponible pour cet avion.'); return; }
  try {
    const octets = await documentPDF(window.PDFLib, pagesEnCours(), `Centrage ${E.indicatif} ${E.trajet || ''}`);
    const fichier = new File([octets], nomFichier(), { type: 'application/pdf' });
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
function fenetreListe() {
  const t = Stock.tous();
  const date = ms => new Date(ms).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  const f = ouvrir(`<div class="entete-f"><h2>Centrages enregistrés</h2><button class="btn" id="l-n">Nouveau centrage</button></div>
<ul class="liste-c">${t.map(x => `<li><span class="q"><b>${echap(x.indicatif)} · ${NOM_VERSION[x.version]}</b> · ${echap(x.trajet || 'sans trajet')} · vol ${echap(x.vol || '—')} · ${echap(x.date || '')}<br><span class="note">modifié le ${date(x.modifie)}${x.id === E.id ? ' · ouvert' : ''}</span></span>
<button class="btn2" data-ouvrir="${x.id}">Ouvrir</button><button class="act vider" data-suppr="${x.id}" style="padding:7px 10px">Supprimer</button></li>`).join('') || '<li>Aucun centrage enregistré.</li>'}</ul>
<div class="actions"><button class="act neutre" id="l-f" style="flex:1">Fermer</button></div>`);
  f.querySelector('#l-f').onclick = fermer;
  f.querySelector('#l-n').onclick = () => { fermer(); E = nouvelEtat(E.indicatif); sauver(); rendre(); toast('Nouveau centrage.'); };
  f.querySelectorAll('[data-ouvrir]').forEach(b => b.onclick = () => { const x = Stock.lire(b.dataset.ouvrir); if (x) { E = x; sauver(); } fermer(); rendre(); });
  f.querySelectorAll('[data-suppr]').forEach(b => b.onclick = () => {
    if (!confirm('Supprimer ce centrage ?')) return;
    Stock.supprimer(b.dataset.suppr);
    if (b.dataset.suppr === E.id) { E = Stock.tous()[0] || nouvelEtat(E.indicatif); sauver(); rendre(); }
    fenetreListe();
  });
}

// ------------------------------------------------------------ corbeille
// Les centrages enregistrés ne sont jamais modifiés : l'effacement crée un nouveau centrage (nouvel id),
// l'ancien reste tel quel dans la liste « Centrages ».
function fenetreCorbeille() {
  const f = ouvrir(`<div class="entete-f"><h2>Effacer</h2><span class="note">${echap(E.indicatif)} · ${NOM_VERSION[E.version]}</span></div>
<p class="note" style="margin:4px 0 10px">Le centrage enregistré reste dans la liste « Centrages ». L'avion et la version restent choisis.</p>
<div class="choix-corbeille">
<button class="act vider" id="cb-tout"><b>Tout effacer</b><span>trajet, vol, équipage, carburants, chargement, CDM et remarques · date du jour · max du jour = max structure</span></button>
<button class="act vider" id="cb-charge"><b>Effacer le chargement</b><span>rangs, CO, stewards, soutes · penderie à 30 kg · le reste ne bouge pas</span></button>
<button class="act neutre" id="cb-annuler">Annuler</button></div>`);
  f.querySelector('#cb-annuler').onclick = fermer;
  f.querySelector('#cb-charge').onclick = () => { fermer(); effacer(false); toast('Chargement effacé.'); };
  f.querySelector('#cb-tout').onclick = () => { fermer(); effacer(true); toast('Centrage effacé.'); };
}
function effacer(tout) {
  const neuf = nouvelEtat(E.indicatif);
  const garde = JSON.parse(JSON.stringify(E));
  garde.id = neuf.id; garde.cree = garde.modifie = Date.now();
  garde.charges = {}; garde.bagages = {}; // tout le chargement (penderie : 30 kg de base, comme le tableur)
  if (tout) {
    Object.assign(garde, { trajet: '', vol: '', equipage: '', date: aujourdhui(), carbu: { dl: null, etape: null }, maxJour: {},
      cdm: neuf.cdm, conditions: neuf.conditions, si: neuf.si, notes: neuf.notes, prepare: '', approuve: '', clignote: false });
  }
  E = garde; sauver(); rendre();
}

// ------------------------------------------------------------ étape suivante
// L'étape précédente reste enregistrée (nouveau centrage, nouvel id). Avion, version, date, équipage, max du jour,
// CDM et remarques sont gardés ; carburants vidés (ils clignotent) ; trajet = arrivée précédente en départ ; vol + 1.
function fenetreEtape() {
  const f = ouvrir(`<div class="entete-f"><h2>Étape suivante</h2><span class="note">${echap(E.trajet || '')}</span></div>
<p style="margin:6px 0 12px;font-size:17px;font-weight:700">Copier le chargement de l'étape précédente ?</p>
<div class="choix-corbeille">
<button class="act ok" id="et-oui"><b>Oui, copier</b><span>rangs (avec bagages), CO, stewards, soutes, penderie</span></button>
<button class="act neutre" id="et-non"><b>Non, cabine vide</b><span>chargement vidé, penderie à 30 kg</span></button>
<button class="act annuler" id="et-annuler">Annuler</button></div>`);
  f.querySelector('#et-annuler').onclick = fermer;
  f.querySelector('#et-oui').onclick = () => { fermer(); etape(true); };
  f.querySelector('#et-non').onclick = () => { fermer(); etape(false); };
}
function etape(copier) {
  const x = etapeSuivante(E);
  if (!copier) { x.charges = {}; x.bagages = {}; }
  const arr = (E.trajet || '').split('-')[1] || '';
  x.trajet = arr.length === 4 ? arr + '-' : '';
  x.vol = /^\d+$/.test(E.vol || '') ? String(Number(E.vol) + 1) : E.vol || '';
  E = x; sauver(); rendre();
  toast(copier ? 'Étape suivante : chargement copié. Tape l\'arrivée et les carburants (en jaune).' : 'Étape suivante : cabine vide. Tape l\'arrivée et les carburants (en jaune).');
}

// ------------------------------------------------------------ événements
$('#versions').addEventListener('click', ev => {
  const b = ev.target.closest('[data-version]');
  if (!b) return;
  const v = b.dataset.version;
  if (!versionDisponible(v, E.indicatif)) { toast(`La version ${NOM_VERSION[v]} n'existe pas pour ${E.indicatif} dans le tableur.`); return; }
  changer(() => { E.version = v; });
});
$('#indicatif').addEventListener('change', ev => changer(() => { E.indicatif = ev.target.value; }));
const CHAMPS_VOL = ['trajet', 'vol', 'date', 'equipage'];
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
    if (id === 'date') marquerDate(false);
    ajusterLargeur(el);
    sauver(); // rien d'autre à redessiner
  });
  el.addEventListener('blur', () => { if (id === 'date') marquerDate(true); });
}
$('#cabine').addEventListener('click', ev => { const g = ev.target.closest('[data-k]'); if (g) touchCabine(g.dataset.k); });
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
  const titres = { zfw: 'Max sans carburant du jour', tow: 'Max décollage du jour', ldw: 'Max atterrissage du jour' };
  pave(titres[ch], m[ch], v => changer(() => { (E.maxJour[E.version] ??= {})[ch] = v ?? undefined; }), {
    note: `Maximum structural de ${E.indicatif} : ${kg(m.struct[ch])} kg.`,
    remettre: 'Max structural', surRemettre: () => changer(() => { if (E.maxJour[E.version]) delete E.maxJour[E.version][ch]; }),
  });
}));
$('#btn-etape').addEventListener('click', fenetreEtape);
$('#btn-imprimer').addEventListener('click', imprimer);
$('#btn-detail').addEventListener('click', fenetreDetail);
$('#btn-cdm').addEventListener('click', fenetreCDM);
$('#btn-apercu').addEventListener('click', fenetreApercu);
$('#btn-liste').addEventListener('click', fenetreListe);
$('#btn-corbeille').addEventListener('click', fenetreCorbeille);
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') fermer(); });
// Jamais de zoom : Safari ignore parfois « user-scalable=no », on bloque donc aussi ses gestes de pincement.
for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, ev => ev.preventDefault(), { passive: false });
document.addEventListener('touchmove', ev => { if (ev.touches.length > 1) ev.preventDefault(); }, { passive: false });
document.addEventListener('dblclick', ev => ev.preventDefault(), { passive: false });

// « À propos » : écran seulement (l'impression ne reprend que les pages du tableur)
const REV = `Rév. ${REVISION_TABLEUR}`;
const AVERTISSEMENT = `Outil personnel de vérification, basé sur le tableur ${REV}. Ne remplace pas le document officiel sans accord de la compagnie.`;
$('#rev-titre').textContent = `v${VERSION} · ${REV}`;
$('#apropos').textContent = `Centrage Dash 8 — version ${VERSION} · ${AVERTISSEMENT}`;
function fenetreAPropos() {
  const f = ouvrir(`<div class="apropos-f"><div class="entete-f"><h2>À propos</h2><span class="note">version ${VERSION}</span></div>
<p><b>Centrage Dash 8</b> — centrage des DASH 8 Q400 MR / MRE de la Sécurité civile.</p>
<p>Tableur reproduit : « LFKB-LFOE », <b>${REV}</b> (${DATE_REVISION_TABLEUR}).</p>
<p id="ap-texte">${AVERTISSEMENT}</p>
<p class="note">Fonctionne sans réseau une fois ouvert. Les centrages restent sur cet appareil.</p>
<div class="actions"><button class="act ok" id="ap-f">Fermer</button></div></div>`);
  f.querySelector('#ap-f').onclick = fermer;
}
$('#btn-apropos').addEventListener('click', fenetreAPropos);

// ------------------------------------------------------------ démarrage
(async () => {
  try { mesure = (await polices(window.PDFLib)).mesure; } catch (e) { mesure = (s, t) => String(s).length * t * 0.5; }
  sauver();
  rendre();
  window.__app = { etat: () => E, calcul: () => R }; // pour les tests
})();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
