// v1.52 (C190) : lecture du fichier du tableur (.ods ou .xlsx) dans l'appli, sans rien envoyer et sans bibliothèque.
// Le fichier est décompressé et lu au fil de l'eau (il est très gros une fois ouvert). Les cases de saisie (équipage,
// trajet, chargement) ne sont jamais gardées. La disposition est comparée case par case à celle que l'appli reproduit :
// une seule différence de titre, de libellé, de formule ou de nombre fixe et tout le fichier est refusé.
import { FEUILLES } from './modele-impression.js';
import { REPERES } from './reperes-tableur.js';
import { FEUILLE_VALEURS, VERSIONS, AVIONS } from './moteur.js';
import { controler, dateSure, estAbsente, ErreurRevision } from './revision.js';

const refus = m => { throw new ErreurRevision(m); };
const ILLISIBLE = 'Ce fichier n\'est pas un tableur .ods ou .xlsx lisible.';
const CHIFFRE = 'Ce fichier est protégé par un mot de passe d\'ouverture : enregistre-le sans ce mot de passe, puis recommence.';
const UTILES = new Set([...VERSIONS, ...Object.values(FEUILLE_VALEURS)]);
const SAISIES = Object.fromEntries(VERSIONS.map(v => [v, new Set(FEUILLES[v].cases.filter(k => k.saisie).map(k => k.a))]));
const COL_MAX = 60, LIGNE_MAX = 400;

// ---------- fichier zip ----------
async function ouvrirZip(fichier) {
  const lire = async (a, b) => new DataView(await fichier.slice(a, b).arrayBuffer());
  const tete = await lire(0, 8);
  if (tete.byteLength < 8) refus(ILLISIBLE);
  if (tete.getUint32(0) === 0xD0CF11E0) refus(CHIFFRE); // .xlsx chiffré (ou très ancien .xls)
  if (tete.getUint32(0) !== 0x504B0304) refus(ILLISIBLE);
  const debutFin = Math.max(0, fichier.size - 65600), fin = await lire(debutFin, fichier.size);
  let p = fin.byteLength - 22;
  while (p >= 0 && fin.getUint32(p, true) !== 0x06054B50) p--;
  if (p < 0) refus(ILLISIBLE);
  const n = fin.getUint16(p + 10, true), taille = fin.getUint32(p + 12, true), debut = fin.getUint32(p + 16, true);
  const t = await lire(debut, debut + taille), entrees = new Map();
  for (let i = 0, q = 0; i < n; i++) {
    if (q + 46 > t.byteLength || t.getUint32(q, true) !== 0x02014B50) refus(ILLISIBLE);
    const ln = t.getUint16(q + 28, true), le = t.getUint16(q + 30, true), lc = t.getUint16(q + 32, true);
    const nom = new TextDecoder().decode(new Uint8Array(t.buffer, t.byteOffset + q + 46, ln));
    entrees.set(nom, { chiffre: (t.getUint16(q + 8, true) & 1) === 1, methode: t.getUint16(q + 10, true), comprime: t.getUint32(q + 20, true), place: t.getUint32(q + 42, true) });
    q += 46 + ln + le + lc;
  }
  /** Lit une entrée par morceaux de texte : recevoir(texte, part lue de 0 à 1). */
  const parcourir = async (nom, recevoir) => {
    const e = entrees.get(nom);
    if (!e) refus(ILLISIBLE);
    if (e.chiffre) refus(CHIFFRE);
    if (e.methode !== 0 && e.methode !== 8) refus(ILLISIBLE);
    const l = await lire(e.place, e.place + 30), a = e.place + 30 + l.getUint16(26, true) + l.getUint16(28, true);
    const dec = new TextDecoder();
    let lu = 0, dernierePause = Date.now();
    const compteur = new TransformStream({ transform(x, c) { lu += x.byteLength; c.enqueue(x); } });
    let flux = fichier.slice(a, a + e.comprime).stream().pipeThrough(compteur);
    if (e.methode === 8) flux = flux.pipeThrough(new DecompressionStream('deflate-raw'));
    const r = flux.getReader();
    for (;;) {
      const { done, value } = await r.read();
      recevoir(done ? dec.decode() : dec.decode(value, { stream: true }), e.comprime ? lu / e.comprime : 1);
      if (done) return;
      if (Date.now() - dernierePause > 60) { await new Promise(ok => setTimeout(ok)); dernierePause = Date.now(); } // l'écran reste disponible
    }
  };
  const texte = async nom => { let s = ''; await parcourir(nom, x => { s += x; }); return s; };
  return { entrees, parcourir, texte };
}

// ---------- XML au fil de l'eau ----------
const ENTITES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const decoder = s => (s.includes('&') ? s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITES[e] ?? m)) : s);
const attribut = (balise, nom) => { const i = balise.indexOf(` ${nom}="`); if (i < 0) return null; const a = i + nom.length + 3; return decoder(balise.slice(a, balise.indexOf('"', a))); };
/** Découpe le XML : ouvre(nom, balise, fermée tout de suite), ferme(nom), texte(t). Renvoie la fonction qui reçoit les morceaux. */
function lecteurXml({ ouvre, ferme, texte }) {
  let reste = '';
  return morceau => {
    const s = reste + morceau;
    let p = 0;
    for (;;) {
      const i = s.indexOf('<', p);
      if (i < 0) break;
      let j;
      if (s.startsWith('<!--', i)) { j = s.indexOf('-->', i); if (j < 0) break; p = j + 3; continue; }
      j = s.indexOf('>', i);
      // « > » écrit dans un attribut : la balise va jusqu'au guillemet fermé
      while (j > 0 && (s.slice(i, j).split('"').length & 1) === 0) j = s.indexOf('>', j + 1);
      if (j < 0) break;
      if (i > p) texte(s.slice(p, i));
      const c = s.charCodeAt(i + 1);
      if (c === 47) ferme(s.slice(i + 2, j).trim());
      else if (c !== 63 && c !== 33) {
        const seule = s.charCodeAt(j - 1) === 47, b = s.slice(i + 1, seule ? j - 1 : j), m = b.search(/\s/);
        ouvre(m < 0 ? b : b.slice(0, m), m < 0 ? b : b.replace(/[\t\r\n]/g, ' '), seule);
      }
      p = j + 1;
    }
    reste = s.slice(p);
    if (reste.length > 5e6) refus(ILLISIBLE);
  };
}

// ---------- cases ----------
export const nomCol = i => { let s = ''; for (i += 1; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
const indiceCol = l => [...l].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const NOMS_COL = Array.from({ length: COL_MAX }, (_, i) => nomCol(i));

/** Formule écrite de la même façon pour les deux sortes de fichiers : sans $, sans espace, « Feuille!A1 », virgules. */
export function normaliser(f, feuille) {
  let s = f.replace(/^(of:)?=/, '');
  if (s.includes('[')) { // .ods : [.A1], [$'Valeurs Pax'.E3], [.A1:.B2]
    s = s.split(/("(?:[^"]|"")*")/).map((x, i) => (i % 2 ? x : x.replace(/;/g, ',').replace(/\[([^\]]*)\]/g, (_, r) => r.replace(/(\$?'[^']+'|\$?[^.:']*)\.(\$?[A-Z]+\$?\d+)/g, (m, n, a) => (n ? `${n.replace(/^\$/, '')}!` : '') + a)))).join('');
  }
  return s.split(/("(?:[^"]|"")*"|'[^']+'!)/).map((x, i) => {
    if (!(i % 2)) return x.replace(/[$\s]/g, '').replace(/([A-Za-z0-9_]+)!/g, (m, n) => (n === feuille ? '' : m));
    if (x[0] === '"') return x;
    return x.slice(1, -2) === feuille ? '' : `${x.slice(1, -2)}!`;
  }).join('');
}
/** Formule partagée d'un .xlsx : décale les références sans $ de dc colonnes et dl lignes. */
const decaler = (f, dc, dl) => f.split(/("(?:[^"]|"")*"|'[^']+'!|[A-Za-z0-9_]+!)/).map((x, i) => (i % 2 ? x : x.replace(/(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\d(])/g,
  (_, a, c, b, l) => a + (a ? c : nomCol(indiceCol(c) + dc)) + b + (b ? l : Number(l) + dl)))).join('');

function garder(feuilles, nom, c, l, valeur) {
  if (c >= COL_MAX || l >= LIGNE_MAX) return;
  const a = NOMS_COL[c] + (l + 1);
  if (SAISIES[nom] && SAISIES[nom].has(a)) return; // case de saisie : jamais gardée
  feuilles[nom].set(a, valeur);
}

// .ods : tout est dans content.xml
async function lireOds(zip, avance) {
  const manifeste = zip.entrees.has('META-INF/manifest.xml') ? await zip.texte('META-INF/manifest.xml') : '';
  if (/encryption-data/.test(manifeste) || zip.entrees.has('encrypted-package')) refus(CHIFFRE);
  const feuilles = {};
  let nom = null, prof = 0, ignore = 0, ligne = 0, col = 0, repL = 1, cel = null, dansP = 0, ligneCases = [];
  const finCel = () => {
    const { b, repC, profondeur: _, paras } = cel;
    const f = attribut(b, 'table:formula'), type = attribut(b, 'office:value-type'), t = paras.join('\n');
    if (f || type || t) {
      const v = type === 'float' || type === 'percentage' || type === 'currency' ? Number(attribut(b, 'office:value')) : attribut(b, 'office:string-value') ?? t;
      for (let k = 0; k < Math.min(repC, COL_MAX); k++) ligneCases.push([col + k, { f: f ? normaliser(f, nom) : null, v }]);
    }
    col += repC; cel = null;
  };
  await zip.parcourir('content.xml', (() => {
    const lire = lecteurXml({
      ouvre(n, b, seule) {
        if (!seule) prof++;
        if (ignore) return;
        if (!nom) { if (n === 'table:table' && !seule) { nom = attribut(b, 'table:name'); ligne = 0; if (UTILES.has(nom)) feuilles[nom] = new Map(); } return; }
        if (!feuilles[nom]) return;
        if (cel) {
          if (seule) { if (dansP) { if (n === 'text:s') cel.paras[cel.paras.length - 1] += ' '; } return; }
          if (n === 'text:p' && prof === cel.profondeur + 1) { dansP = prof; cel.paras.push(''); } else if (!dansP) ignore = prof; // dessin ou note posés sur la case
          else if (n === 'office:annotation' || n.startsWith('draw:')) ignore = prof;
          return;
        }
        if (n === 'table:table-cell' || n === 'table:covered-table-cell') {
          cel = { b, repC: Number(attribut(b, 'table:number-columns-repeated') || 1), profondeur: prof, paras: [] };
          if (seule) finCel();
        } else if (n === 'table:table-row') { repL = Number(attribut(b, 'table:number-rows-repeated') || 1); col = 0; ligneCases = []; if (seule) ligne += repL; } else if (n === 'table:shapes' && !seule) ignore = prof;
      },
      ferme(n) {
        prof--;
        if (ignore) { if (prof < ignore) ignore = 0; return; }
        if (n === 'table:table') { nom = null; return; }
        if (!nom || !feuilles[nom]) return;
        if (dansP && prof < dansP) { dansP = 0; return; }
        if (cel && prof < cel.profondeur) { finCel(); return; }
        if (n === 'table:table-row') {
          if (ligneCases.length) for (let k = 0; k < repL && ligne + k < LIGNE_MAX; k++) for (const [c, x] of ligneCases) garder(feuilles, nom, c, ligne + k, x);
          ligne += repL;
        }
      },
      texte(t) { if (dansP && !ignore && cel) cel.paras[cel.paras.length - 1] += decoder(t); },
    });
    return (x, part) => { lire(x); avance(part); };
  })());
  return feuilles;
}

// .xlsx : une page par feuille, textes dans une liste commune
const sansPrefixe = n => n.slice(n.indexOf(':') + 1);
async function lireXlsx(zip, avance) {
  const liens = {}, aLire = [], textes = [];
  lecteurXml({ ouvre(n, b) { if (sansPrefixe(n) === 'Relationship') liens[attribut(b, 'Id')] = attribut(b, 'Target'); }, ferme() {}, texte() {} })(await zip.texte('xl/_rels/workbook.xml.rels'));
  lecteurXml({
    ouvre(n, b) {
      if (sansPrefixe(n) !== 'sheet' || !UTILES.has(attribut(b, 'name'))) return;
      const m = / \w+:id="([^"]+)"/.exec(b), cible = m && liens[m[1]];
      if (cible) aLire.push([attribut(b, 'name'), cible.startsWith('/') ? cible.slice(1) : `xl/${cible}`]);
    }, ferme() {}, texte() {},
  })(await zip.texte('xl/workbook.xml'));
  if (zip.entrees.has('xl/sharedStrings.xml')) {
    let t = false, phon = false;
    await zip.parcourir('xl/sharedStrings.xml', lecteurXml({
      ouvre(n, _, seule) { n = sansPrefixe(n); if (n === 'si') textes.push(''); else if (seule) return; else if (n === 't') t = true; else if (n === 'rPh') phon = true; },
      ferme(n) { n = sansPrefixe(n); if (n === 't') t = false; else if (n === 'rPh') phon = false; },
      texte(x) { if (t && !phon) textes[textes.length - 1] += decoder(x); },
    }));
  }
  const feuilles = {};
  for (const [k, [nom, chemin]] of aLire.entries()) {
    feuilles[nom] = new Map();
    const partagees = {};
    let cel = null, dans = null;
    const finCel = () => {
      const m = /^([A-Z]+)(\d+)$/.exec(cel.r || '');
      if (!m) refus(ILLISIBLE);
      const c = indiceCol(m[1]), l = Number(m[2]) - 1;
      let f = cel.f;
      if (cel.si !== null) {
        if (f) partagees[cel.si] = { f, c, l };
        else { const p = partagees[cel.si]; if (!p) refus(ILLISIBLE); f = decaler(p.f, c - p.c, l - p.l); }
      }
      if (f || cel.v !== '' || cel.is !== '') {
        const v = cel.t === 's' ? textes[Number(cel.v)] ?? '' : cel.t === 'inlineStr' ? cel.is : cel.t === 'str' || cel.t === 'e' || cel.t === 'd' ? cel.v : cel.v === '' ? null : Number(cel.v);
        garder(feuilles, nom, c, l, { f: f ? normaliser(f, nom) : null, v });
      }
      cel = null;
    };
    const lire = lecteurXml({
      ouvre(n, b, seule) {
        n = sansPrefixe(n);
        if (n === 'c') { cel = { r: attribut(b, 'r'), t: attribut(b, 't') || 'n', f: '', v: '', is: '', si: null }; if (seule) finCel(); } else if (cel && n === 'f') { if (attribut(b, 't') === 'shared') cel.si = attribut(b, 'si'); if (!seule) dans = 'f'; } else if (cel && !seule && n === 'v') dans = 'v'; else if (cel && !seule && n === 't') dans = 'is';
      },
      ferme(n) { n = sansPrefixe(n); if (n === 'c' && cel) finCel(); else if (n === 'f' || n === 'v' || n === 't') dans = null; },
      texte(x) { if (cel && dans) cel[dans] += decoder(x); },
    });
    await zip.parcourir(chemin, (x, part) => { lire(x); avance((k + part) / aLire.length); });
  }
  return feuilles;
}

/** Toutes les cases utiles : { feuille: Map(adresse → { f: formule normalisée ou null, v: nombre ou texte }) }. */
export async function lireCases(fichier, avance = () => {}) {
  if (typeof DecompressionStream !== 'function') refus('Cet appareil est trop ancien pour lire le fichier : mets-le à jour, ou utilise un autre appareil.');
  try {
    const zip = await ouvrirZip(fichier);
    if (zip.entrees.has('encrypted-package')) refus(CHIFFRE);
    if (zip.entrees.has('content.xml')) return await lireOds(zip, avance);
    if (zip.entrees.has('xl/workbook.xml')) return await lireXlsx(zip, avance);
  } catch (e) { if (e instanceof ErreurRevision) throw e; }
  return refus(ILLISIBLE);
}

// ---------- contrôle de la disposition ----------
const serre = t => String(t ?? '').replace(/[\s\u00a0\u202f]+/g, '');
const REV = /Rév\.?\s*(\d+)(?:\s*[–-]\s*(.*\S))?\s*$/i;
export const CHAINE = /^IF\((?:.+!)?U4(=|<>)([A-Z]+\d+),([A-Z]+\d+),([A-Z]+\d+)\)$/, RENVOI = /^\+?([A-Z]+\d+)$/;
function differente(feuille, a) { refus(`Ce fichier n'a pas la même disposition que la rév. connue de l'appli (feuille « ${feuille} », case ${a}). Rien n'a été pris.`); }

function controlerDisposition(feuilles) {
  const ordre = Object.keys(feuilles), attendu = [...UTILES];
  for (const f of UTILES) if (!feuilles[f]) refus(`Feuille « ${f} » absente : ce n'est pas le bon fichier. Rien n'a été pris.`);
  if (ordre.join('|') !== attendu.join('|')) refus('Les feuilles du fichier ne sont pas dans l\'ordre connu de l\'appli. Rien n\'a été pris.');
  const revs = [];
  for (const v of VERSIONS) {
    const lues = feuilles[v], connues = new Set();
    for (const k of FEUILLES[v].cases) {
      if (k.saisie) continue;
      connues.add(k.a);
      const x = lues.get(k.a);
      if (k.a === 'B61') { const m = x && REV.exec(String(x.v)); if (!m) differente(v, k.a); revs.push({ rev: Number(m[1]), date: dateSure(m[2]) }); continue; }
      const formule = (x && x.f) || '';
      if (formule !== (k.f ? normaliser(k.f, v) : '')) differente(v, k.a);
      if (k.f) continue;
      if (k.nombre !== undefined ? !x || x.v !== k.nombre : k.texte ? !x || serre(x.v) !== serre(k.texte.map(p => p.map(r => r.t).join('')).join('')) : x && serre(x.v) !== '') differente(v, k.a);
    }
    // nombre ou formule ajoutés dans une case que l'appli ne connaît pas
    for (const [a, x] of lues) if (!connues.has(a) && (x.f ? x.f !== 'B61' : typeof x.v === 'number')) differente(v, a);
  }
  for (const [f, r] of Object.entries(REPERES)) {
    for (const [a, t] of Object.entries(r.textes)) { const x = feuilles[f].get(a); if (!x || x.f || serre(x.v) !== serre(t)) differente(f, a); }
    for (const [a, t] of Object.entries(r.formules)) { const x = feuilles[f].get(a); if (!x || x.f !== t) differente(f, a); }
  }
  return revs;
}
/** Valeur d'une case « Valeurs … » pour un avion : la recherche du tableur est rejouée ligne par ligne. undefined : vide. */
function rejouer(cases, feuille, a, avion) {
  const debut = a;
  for (let n = 0; n < 60; n++) {
    const x = cases.get(a);
    if (!x) return undefined;
    if (!x.f) return x.v === '' ? undefined : x.v;
    const m = CHAINE.exec(x.f), r = RENVOI.exec(x.f);
    if (m) { const cle = cases.get(m[2]), egal = !!cle && String(cle.v).trim().toUpperCase() === avion; a = egal === (m[1] === '=') ? m[3] : m[4]; } else if (r) a = r[1]; else break;
  }
  return differente(feuille, debut);
}
/**
 * Lit le fichier et rend { valeurs, revs: [{ rev, date }] (une par feuille) } ; ErreurRevision au moindre doute.
 * actuelles : valeurs en place ; une case vide n'est acceptée que si l'avion n'a déjà pas de valeur à cet endroit.
 */
export async function lireTableur(fichier, actuelles, avance) {
  const feuilles = await lireCases(fichier, avance);
  const revs = controlerDisposition(feuilles), valeurs = {};
  for (const [f, cases] of Object.entries(actuelles)) {
    valeurs[f] = {};
    for (const [a, t] of Object.entries(cases)) valeurs[f][a] = AVIONS.map((av, i) => rejouer(feuilles[f], f, a, av) ?? (estAbsente(t[i]) ? t[i] : null));
  }
  return { valeurs: controler(valeurs), revs };
}
