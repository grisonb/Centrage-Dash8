// Mise en page d'impression : redessine les 4 pages A4 du tableur pour la version choisie,
// à partir du modèle extrait du tableur (js/modele-impression.js) et des valeurs du centrage.
// Produit une « liste d'éléments » par page (rectangles, traits, chemins, textes) en points (1/72 pouce),
// origine en haut à gauche. js/rendu.js la transforme en SVG (aperçu) ou en PDF.

import { FEUILLES, STYLES, GRAPHIQUES } from './modele-impression.js';
import { colNom } from './feuille.js';

export const PT_CM = 72 / 2.54;
const ASC = 0.905, DESC = 0.212; // métriques Arial (hauteur de ligne = 1,117 em)
const ROSE = { fond: '#ff99cc', coul: '#800080' }; // style des cases rouges du tableur

// ------------------------------------------------------------ formats de nombre
const virgule = s => s.replace('.', ',');
export function dateCourte(serie) {
  // n° de série du tableur (jours depuis le 30/12/1899) → jj/mm/aa
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(serie) * 86400000);
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${p(d.getUTCFullYear() % 100)}`;
}
function sansZeros(s) {
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
}
/** Format « Standard » du tableur : autant de décimales que la largeur de la case permet (15 chiffres au plus). */
function formatStandard(v, place, mesure) {
  if (!Number.isFinite(v)) return '#NOMBRE!';
  const ent = Math.abs(Math.trunc(v));
  const chiffres = ent === 0 ? 1 : Math.floor(Math.log10(ent)) + 1;
  if (chiffres > 15) return virgule(v.toExponential(5).replace('e+', 'E+'));
  for (let dec = Math.max(0, 15 - chiffres); dec >= 0; dec--) {
    const s = virgule(sansZeros(v.toFixed(dec)));
    if (place == null || mesure(s) <= place) return s === '-0' ? '0' : s;
  }
  return '###';
}
export function formatValeur(v, style, place, mesure) {
  if (v === null || v === undefined || v === '') return '';
  if (v && v.erreur) return v.erreur;
  if (typeof v === 'boolean') return v ? 'VRAI' : 'FAUX';
  if (typeof v === 'string') return v;
  const nf = style && style.nf;
  if (nf && nf.type === 'date-style') return dateCourte(v);
  if (nf && nf.type === 'number-style') {
    let s = v.toFixed(nf.dec || 0);
    if (/^-0(\.0+)?$/.test(s)) s = s.slice(1);
    if (nf.groupe) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    s = virgule(s);
    return place != null && mesure(s) > place ? '###' : s;
  }
  return formatStandard(v, place, mesure);
}

// ------------------------------------------------------------ géométrie de la feuille
function geometrie(f) {
  const nc = 40; // A à AN
  const cx = [0];
  for (let i = 0; i < nc; i++) cx.push(cx[i] + (f.cols[i].cache ? 0 : f.cols[i].l));
  const ry = [0];
  for (let i = 0; i < f.lignes.length; i++) ry.push(ry[i] + (f.lignes[i].cache ? 0 : (f.lignes[i].h ?? 0.452)));
  const debuts = [0];
  f.lignes.forEach((l, i) => { if (l.saut && i > 0) debuts.push(i); });
  return { cx, ry, debuts, largeur: cx[nc] };
}

/** Échelle et position de la feuille sur la page A4 (règles de LibreOffice). */
function miseEnPage(f, g) {
  const p = f.page;
  const [mh, md, mb, mg] = p.marges;
  const utileL = p.largeur - mg - md;
  let s = 1;
  if (p.echelle) s = parseFloat(p.echelle) / 100;
  else if (p.ajusterX) s = Math.min(1, Math.floor((utileL / g.largeur) * 100 + 1e-9) / 100); // pourcentage entier
  let x0 = mg;
  if (p.centrage === 'horizontal' || p.centrage === 'both') x0 = mg + (utileL - g.largeur * s) / 2;
  return { s, x0, y0: mh, mb };
}

// ------------------------------------------------------------ texte
function lignesTexte(paras, largeur, mesure, retour) {
  // paras : [[{t, taille, gras, coul, ital, soul}]] → lignes de « morceaux »
  const lignes = [];
  for (const p of paras) {
    if (!retour || largeur == null) { lignes.push(p); continue; }
    let cur = [], lcur = 0;
    for (const run of p) {
      const mots = run.t.split(/(\s+)/);
      for (const m of mots) {
        if (!m) continue;
        const w = mesure(m, run.taille, run.gras);
        if (lcur + w > largeur && cur.length && /\S/.test(m)) {
          lignes.push(cur); cur = []; lcur = 0;
        }
        if (!cur.length && !/\S/.test(m)) continue;
        cur.push({ ...run, t: m }); lcur += w;
      }
    }
    lignes.push(cur);
  }
  // fusionne les morceaux de même style
  return lignes.map(l => l.reduce((acc, r) => {
    const d = acc[acc.length - 1];
    if (d && d.taille === r.taille && !!d.gras === !!r.gras && d.coul === r.coul && !!d.ital === !!r.ital && !!d.soul === !!r.soul) d.t += r.t;
    else acc.push({ ...r });
    return acc;
  }, []));
}

/** Place un bloc de texte dans une boîte. Renvoie des éléments « texte ». */
function blocTexte(sortie, paras, boite, opt, mesure) {
  const { al = 'g', va = 'b', pad = [0, 0, 0, 0], retour = false, echelle = 1, rot = 0 } = opt;
  const [pt, pr, pb, pl] = pad;
  if (rot === 90) {
    // texte vertical (de bas en haut), centré
    const lignes = lignesTexte(paras, null, mesure, false);
    const hauteurs = lignes.map(l => Math.max(...l.map(r => r.taille), 1) * 1.117 * echelle);
    const tot = hauteurs.reduce((a, b) => a + b, 0);
    let x = boite.x + (boite.l - tot) / 2;
    lignes.forEach((l, i) => {
      const t = Math.max(...l.map(r => r.taille), 1) * echelle;
      x += t * ASC;
      const larg = l.reduce((a, r) => a + mesure(r.t, r.taille * echelle, r.gras), 0);
      let y = boite.y + (boite.h + larg) / 2;
      for (const r of l) {
        sortie.push({ t: 'texte', x, y, s: r.t, taille: r.taille * echelle, gras: r.gras, ital: r.ital, coul: r.coul || '#000000', rot: -90 });
        y -= mesure(r.t, r.taille * echelle, r.gras);
      }
      x += hauteurs[i] - t * ASC;
    });
    return;
  }
  const largeurUtile = boite.l - pl - pr;
  const lignes = lignesTexte(paras.map(p => p.map(r => ({ ...r, taille: r.taille * echelle }))), largeurUtile, mesure, retour);
  const hl = lignes.map(l => Math.max(...l.map(r => r.taille), paras[0]?.[0]?.taille * echelle || 10 * echelle) * 1.117);
  const tot = hl.reduce((a, b) => a + b, 0);
  let y;
  if (va === 'h') y = boite.y + pt;
  else if (va === 'm') y = boite.y + pt + (boite.h - pt - pb - tot) / 2;
  else y = boite.y + boite.h - pb - tot;
  lignes.forEach((l, i) => {
    const tmax = hl[i] / 1.117;
    const base = y + tmax * ASC;
    const larg = l.reduce((a, r) => a + mesure(r.t, r.taille, r.gras), 0);
    let x = al === 'c' ? boite.x + pl + (largeurUtile - larg) / 2 : al === 'd' ? boite.x + boite.l - pr - larg : boite.x + pl;
    const [xmin, xmax] = opt.limite || [-Infinity, Infinity];
    for (const r of l) {
      // texte coupé par une case voisine remplie (comme le tableur) : on garde les caractères qui tiennent
      let t = r.t, x0 = x;
      const w = mesure(t, r.taille, r.gras);
      x += w;
      if (x0 + w > xmax) { while (t && x0 + mesure(t, r.taille, r.gras) > xmax) t = t.slice(0, -1); }
      while (t && x0 < xmin) { x0 += mesure(t[0], r.taille, r.gras); t = t.slice(1); }
      if (t.trim()) sortie.push({ t: 'texte', x: x0, y: base, s: t, taille: r.taille, gras: r.gras, ital: r.ital, soul: r.soul, coul: r.coul || '#000000' });
    }
    y += hl[i];
  });
}

// ------------------------------------------------------------ pages
/**
 * Pages imprimées de la version.
 * lire(adr) : valeur d'une case de la feuille ; lire.ref(feuille, adr) : case d'une autre feuille.
 * rouges : adresses à colorer en rose. mesure(texte, taille, gras) : largeur en points.
 * dessinImage(nomImage, boite, version) : éléments qui remplacent une image du tableur.
 */
export function pagesImpression(version, lire, rouges, mesure, dessinImage) {
  const f = FEUILLES[version];
  const g = geometrie(f);
  const mp = miseEnPage(f, g);
  const k = mp.s * PT_CM; // cm de feuille → points de page
  const W = f.page.largeur * PT_CM, H = f.page.hauteur * PT_CM;
  const pages = g.debuts.map((d, i) => ({ debut: d, fin: (g.debuts[i + 1] ?? f.lignes.length), largeur: W, hauteur: H, fonds: [], bords: [], textes: [], dessins: [] }));
  const pageDe = r => { for (let i = pages.length - 1; i >= 0; i--) if (r >= pages[i].debut) return pages[i]; return pages[0]; };
  const X = c => mp.x0 * PT_CM + g.cx[c] * k;
  const Y = (p, r) => mp.y0 * PT_CM + (g.ry[r] - g.ry[p.debut]) * k;
  const mes = (s, t, gr) => mesure(s, t, gr);

  // cases qui arrêtent un texte qui déborde : cases remplies et cases fusionnées
  const occupe = new Set();
  for (const kc of f.cases) {
    const fusion = (kc.cs || 1) > 1 || (kc.rs || 1) > 1;
    let plein = fusion;
    if (!plein) {
      if (kc.texte && !(kc.saisie && !kc.fixe) && !kc.f) plein = true;
      else { const v = lire(kc.a); plein = !(v === null || v === undefined || v === ''); }
    }
    if (!plein) continue;
    for (let r = kc.r; r < kc.r + (kc.rs || 1); r++) for (let c = kc.c; c < kc.c + (kc.cs || 1); c++) occupe.add(r * 64 + c);
  }
  const limiteTexte = (kc, al) => {
    let g = kc.c, d = kc.c + (kc.cs || 1);
    if (al !== 'd') while (d < 40 && !occupe.has(kc.r * 64 + d)) d++;
    if (al !== 'g') while (g > 0 && !occupe.has(kc.r * 64 + g - 1)) g--;
    return [X(g), X(d)];
  };
  for (const kc of f.cases) {
    if (kc.c > 39 || kc.r >= f.lignes.length) continue;
    const p = pageDe(kc.r);
    const st = STYLES[kc.s] || {};
    const rouge = rouges && rouges.has(kc.a);
    const c2 = Math.min(kc.c + (kc.cs || 1), 40), r2 = Math.min(kc.r + (kc.rs || 1), p.fin);
    const b = { x: X(kc.c), y: Y(p, kc.r), l: X(c2) - X(kc.c), h: Y(p, r2) - Y(p, kc.r) };
    if (b.l <= 0 || b.h <= 0) continue;
    const fond = rouge ? ROSE.fond : st.fond;
    if (fond) p.fonds.push({ t: 'rect', x: b.x, y: b.y, l: b.l, h: b.h, fond });
    if (st.bord) {
      const bd = st.bord, ep = v => Math.max(v[0] * mp.s, 0.25);
      if (bd.h) p.bords.push({ t: 'ligne', x1: b.x, y1: b.y, x2: b.x + b.l, y2: b.y, trait: bd.h[2], ep: ep(bd.h) });
      if (bd.b) p.bords.push({ t: 'ligne', x1: b.x, y1: b.y + b.h, x2: b.x + b.l, y2: b.y + b.h, trait: bd.b[2], ep: ep(bd.b) });
      if (bd.g) p.bords.push({ t: 'ligne', x1: b.x, y1: b.y, x2: b.x, y2: b.y + b.h, trait: bd.g[2], ep: ep(bd.g) });
      if (bd.d) p.bords.push({ t: 'ligne', x1: b.x + b.l, y1: b.y, x2: b.x + b.l, y2: b.y + b.h, trait: bd.d[2], ep: ep(bd.d) });
    }
    // contenu
    const taille = st.taille || 10;
    const pad = (st.pad ?? 0.035) * k;
    const coul = rouge ? ROSE.coul : (st.coul || '#000000');
    let paras = null, al = st.al;
    if (kc.texte && !kc.f && !(kc.saisie && !kc.fixe)) {
      paras = kc.texte.map(pp => pp.map(r => ({ t: r.t, taille: r.taille ?? taille, gras: r.gras ?? st.gras, ital: st.ital, soul: st.soul, coul: rouge ? coul : (r.coul || coul) })));
    } else {
      const v = lire(kc.a);
      if (v === null || v === undefined || v === '') continue;
      const num = typeof v === 'number';
      const place = st.retour ? null : b.l - 2 * pad;
      const s = formatValeur(v, st, num ? place : null, t => mes(t, taille * mp.s, st.gras));
      if (!s) continue;
      if (!al) al = num ? 'd' : (v && v.erreur ? 'c' : 'g');
      paras = String(s).split('\n').map(t => [{ t, taille, gras: st.gras, ital: st.ital, soul: st.soul, coul }]);
    }
    const limite = st.retour || st.rot ? null : limiteTexte(kc, al || 'g');
    blocTexte(p.textes, paras, b, { al: al || 'g', va: st.va || 'b', pad: [pad, pad, pad, pad], retour: st.retour, echelle: mp.s, rot: st.rot || 0, limite }, mes);
  }

  // dessins (zones de texte, traits, flèches, images, graphiques), dans l'ordre d'empilement
  const dessins = [...f.dessins].sort((a, b) => a.z - b.z);
  // Deux graphiques empilés au même endroit : seul celui du dessus se voit (celui du dessous lit parfois une autre feuille).
  const dessus = new Map();
  for (const d of dessins) if (d.type === 'graphique') dessus.set(`${d.r},${d.c}`, d);
  for (const d of dessins) {
    if (d.r >= f.lignes.length) continue;
    if (d.type === 'graphique' && dessus.get(`${d.r},${d.c}`) !== d) continue;
    const p = pageDe(d.r);
    const ax = X(d.c), ay = Y(p, d.r);
    const out = p.dessins;
    if (d.type === 'ligne') {
      out.push({ t: 'ligne', x1: ax + d.x1 * k, y1: ay + d.y1 * k, x2: ax + d.x2 * k, y2: ay + d.y2 * k, trait: d.style.trait || '#000000', ep: Math.max((d.style.ep || 0.026) * k, 0.25) });
      continue;
    }
    const b = { x: ax + d.x * k, y: ay + d.y * k, l: d.l * k, h: d.h * k };
    if (d.type === 'image') { if (dessinImage) out.push(...dessinImage(d.image, b, version, mp.s)); continue; }
    if (d.type === 'graphique') { out.push(...graphique(GRAPHIQUES[d.objet], b, lire, version, mesure)); continue; }
    if (d.type === 'forme') {
      const s = d.style || {};
      const ep = s.trait ? Math.max((s.ep || 0.026) * k, 0.25) : 0;
      if (d.forme === 'right-arrow') {
        const { x, y, l, h } = b, t = x + l * 0.75;
        out.push({ t: 'chemin', d: [['M', x, y + h * 0.25], ['L', t, y + h * 0.25], ['L', t, y], ['L', x + l, y + h / 2], ['L', t, y + h], ['L', t, y + h * 0.75], ['L', x, y + h * 0.75], ['Z']], fond: s.fond, trait: s.trait, ep });
      } else {
        if (s.fond || s.trait) out.push({ t: 'rect', x: b.x, y: b.y, l: b.l, h: b.h, fond: s.fond, trait: s.trait, ep });
      }
      if (d.texte && d.texte.some(pp => pp.some(r => r.t.trim()))) {
        const paras = d.texte.map(pp => pp.map(r => ({ t: r.t, taille: r.taille || 10, gras: r.gras, coul: r.coul || '#000000' })));
        const pd = (s.pad || [0.125, 0.25, 0.125, 0.25]).map(v => v * k);
        blocTexte(out, paras, b, { al: s.al || 'g', va: s.va || 'h', pad: pd, retour: true, echelle: mp.s }, mes);
      }
    }
  }
  return pages.map(p => ({ largeur: p.largeur, hauteur: p.hauteur, elements: [...p.fonds, ...p.bords, ...p.textes, ...p.dessins] }));
}

// ------------------------------------------------------------ graphique (nuage de points de l'enveloppe)
function lireRef(ref, lire, version) {
  const i = ref.indexOf('!');
  const feuille = ref.slice(0, i), adr = ref.slice(i + 1);
  return feuille === version ? lire(adr) : lire.ref(feuille, adr);
}
function pasAuto(min, max) {
  // pas « rond » proche de 10 graduations (choix automatique du tableur)
  const brut = (max - min) / 10;
  const p = Math.pow(10, Math.floor(Math.log10(brut)));
  for (const m of [1, 2, 2.5, 5, 10]) if (brut <= m * p) return m * p;
  return 10 * p;
}
function symbole(out, nom, x, y, t, fond, trait) {
  const r = t / 2;
  if (nom === 'square') out.push({ t: 'rect', x: x - r, y: y - r, l: t, h: t, fond, trait: fond, ep: 0.2 });
  else if (nom === 'circle') out.push({ t: 'ellipse', cx: x, cy: y, rx: r, ry: r, fond });
  else if (nom === 'arrow-up') out.push({ t: 'chemin', d: [['M', x, y - r], ['L', x + r, y + r], ['L', x - r, y + r], ['Z']], fond });
  else if (nom === 'x') {
    out.push({ t: 'ligne', x1: x - r, y1: y - r, x2: x + r, y2: y + r, trait: fond, ep: 0.3 });
    out.push({ t: 'ligne', x1: x - r, y1: y + r, x2: x + r, y2: y - r, trait: fond, ep: 0.3 });
  } else if (nom === 'asterisk') {
    out.push({ t: 'ligne', x1: x - r, y1: y, x2: x + r, y2: y, trait: fond, ep: 0.3 });
    out.push({ t: 'ligne', x1: x, y1: y - r, x2: x, y2: y + r, trait: fond, ep: 0.3 });
  }
}
function graphique(gr, b, lire, version, mesure) {
  const out = [];
  const k = b.l / gr.l; // cm de graphique → points
  const pt = t => t * k / PT_CM; // tailles de police du graphique (pt) → points de page
  out.push({ t: 'rect', x: b.x, y: b.y, l: b.l, h: b.h, fond: '#ffffff', trait: gr.cadre ? '#000000' : null, ep: 0.5 });
  const [zx, zy, zl, zh] = gr.zone.map(v => v * k);
  const Z = { x: b.x + zx, y: b.y + zy, l: zl, h: zh };
  const ax = gr.axes.x, ay = gr.axes.y;
  const PX = v => Z.x + (v - ax.min) / (ax.max - ax.min) * Z.l;
  const PY = v => Z.y + Z.h - (v - ay.min) / (ay.max - ay.min) * Z.h;
  const mur = gr.mur || {};
  out.push({ t: 'rect', x: Z.x, y: Z.y, l: Z.l, h: Z.h, fond: mur.fond || '#ffffff', trait: mur.trait, ep: (mur.ep || 0.02) * k });
  const pasX = ax.pas || pasAuto(ax.min, ax.max), pasY = ay.pas || pasAuto(ay.min, ay.max);
  const tick = 0.15 * k;
  // grilles et graduations
  for (let v = ay.min; v <= ay.max + 1e-9; v += pasY) {
    const y = PY(v);
    if (ay.grille) out.push({ t: 'ligne', x1: Z.x, y1: y, x2: Z.x + Z.l, y2: y, trait: '#000000', ep: 0.02 * k });
    out.push({ t: 'ligne', x1: Z.x - tick, y1: y, x2: Z.x, y2: y, trait: '#000000', ep: 0.02 * k });
    const s = String(Math.round(v)), tl = pt(ay.taille || 10);
    out.push({ t: 'texte', x: Z.x - tick - 0.1 * k - mesure(s, tl), y: y + tl * 0.35, s, taille: tl, coul: ay.coul || '#000000' });
  }
  for (let v = ax.min; v <= ax.max + 1e-9; v += pasX) {
    const x = PX(v);
    if (ax.grille) out.push({ t: 'ligne', x1: x, y1: Z.y, x2: x, y2: Z.y + Z.h, trait: '#000000', ep: 0.02 * k });
    out.push({ t: 'ligne', x1: x, y1: Z.y + Z.h, x2: x, y2: Z.y + Z.h + tick, trait: '#000000', ep: 0.02 * k });
    const s = String(Math.round(v * 100) / 100).replace('.', ','), tl = pt(ax.taille || 10);
    out.push({ t: 'texte', x: x - mesure(s, tl) / 2, y: Z.y + Z.h + tick + 0.1 * k + tl * ASC, s, taille: tl, coul: ax.coul || '#000000' });
  }
  out.push({ t: 'ligne', x1: Z.x, y1: Z.y, x2: Z.x, y2: Z.y + Z.h, trait: '#000000', ep: 0.02 * k });
  out.push({ t: 'ligne', x1: Z.x, y1: Z.y + Z.h, x2: Z.x + Z.l, y2: Z.y + Z.h, trait: '#000000', ep: 0.02 * k });
  for (const t of gr.titres) {
    const tl = pt(t.taille || 10), l = mesure(t.texte, tl, t.gras);
    if (t.rot === 90) out.push({ t: 'texte', x: b.x + t.x * k + tl * ASC, y: b.y + t.y * k, s: t.texte, taille: tl, gras: t.gras, coul: t.coul, rot: -90 });
    else out.push({ t: 'texte', x: b.x + t.x * k, y: b.y + t.y * k + tl * ASC, s: t.texte, taille: tl, gras: t.gras, coul: t.coul });
  }
  // séries
  for (const se of gr.series) {
    const pts = [];
    se.y.forEach((ry, i) => {
      if (!se.x[i]) return;
      const vy = lireRef(ry, lire, version), vx = lireRef(se.x[i], lire, version);
      if (typeof vy === 'number' && typeof vx === 'number') pts.push({ i, x: PX(vx), y: PY(vy), v: vy, dedans: vx >= ax.min && vx <= ax.max && vy >= ay.min && vy <= ay.max });
    });
    if (!pts.length) continue;
    if (se.trait !== 'none' && pts.length > 1) {
      const d = pts.map((p, j) => [j ? 'L' : 'M', p.x, p.y]);
      const tir = se.tirets ? [se.tirets.l1 * k, se.tirets.esp * k, se.tirets.l2 * k, se.tirets.esp * k] : null;
      out.push({ t: 'chemin', d, trait: se.coulTrait || '#000000', ep: Math.max((se.epTrait || 0.02) * k, 0.3), tirets: tir });
    }
    const surch = Object.fromEntries(se.points || []);
    for (const p of pts) {
      if (!p.dedans) continue; // le tableur n'affiche pas un point hors des axes
      const o = surch[p.i] || {};
      if (se.symbole) symbole(out, o.symbole || se.symbole, p.x, p.y, (se.tailleSymb || 0.25) * k, se.remplissage || se.coulTrait || '#000000');
      const e = se.etiq;
      if (!e || (!e.nombre && !e.texte)) continue;
      const lignes = [];
      if (e.texte) lignes.push(String(p.i + 1));
      if (e.nombre) lignes.push(String(Math.round(p.v)));
      const tl = pt(e.taille || 10), coul = o.coulEtiq || e.coul || '#000000';
      const hl = tl * 1.117, tot = hl * lignes.length;
      const larg = Math.max(...lignes.map(s => mesure(s, tl, e.gras)));
      const demi = ((se.tailleSymb || 0.1) * k) / 2;
      let x0, y0;
      if (e.pos === 'top') { x0 = p.x - larg / 2; y0 = p.y - demi - 0.1 * k - tot; }
      else if (e.pos === 'bottom') { x0 = p.x - larg / 2; y0 = p.y + demi + 0.1 * k; }
      else { x0 = p.x + demi + 0.15 * k; y0 = p.y - tot / 2; }
      lignes.forEach((s, j) => {
        const w = mesure(s, tl, e.gras);
        out.push({ t: 'texte', x: x0 + (larg - w) / 2, y: y0 + j * hl + tl * ASC, s, taille: tl, gras: e.gras, coul });
      });
    }
  }
  return out;
}

/** Nom de colonne utile aux tests. */
export const nomColonne = colNom;
