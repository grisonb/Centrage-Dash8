// Dessins vectoriels qui remplacent les images du tableur à l'impression (plans cabine, photo de l'avion).
// Chaque plan est décrit une seule fois « à plat » (nez à gauche), en coordonnées normalisées :
// u = 0 à 1000 le long du fuselage, v = 0 à 100 en travers. Le même dessin sert couché (page 2)
// et debout, nez en haut (page 4). Le logo du tableur n'est pas reproduit.

const GRIS = '#8c8c8c', NOIR = '#1a1a1a';

function repere(b, debout) {
  return {
    P: (u, v) => debout ? [b.x + (1 - v / 100) * b.l, b.y + (u / 1000) * b.h] : [b.x + (u / 1000) * b.l, b.y + (v / 100) * b.h],
    T: s => (debout ? b.l : b.h) * s / 100, // taille de police (en unités v) → points
    ep: e => Math.max(0.25, Math.min(b.l, b.h) * 0.0035 * (e || 1)),
    debout,
  };
}

function trace(R, pts, opt = {}) {
  const d = pts.map(([c, ...p]) => {
    if (c === 'Z') return ['Z'];
    const out = [c];
    for (let k = 0; k < p.length; k += 2) out.push(...R.P(p[k], p[k + 1]));
    return out;
  });
  return { t: 'chemin', d, trait: opt.trait === undefined ? NOIR : opt.trait, ep: R.ep(opt.ep), fond: opt.fond, tirets: opt.tirets };
}
const boite = (R, u1, v1, u2, v2, opt) => trace(R, [['M', u1, v1], ['L', u2, v1], ['L', u2, v2], ['L', u1, v2], ['Z']], opt);
const trait = (R, u1, v1, u2, v2, opt = {}) => trace(R, [['M', u1, v1], ['L', u2, v2]], opt);
function texte(R, s, u, v, taille, opt = {}) {
  const [x, y] = R.P(u, v);
  const t = R.T(taille);
  // centré sur (u, v)
  return R.debout
    ? { t: 'texte', x: x - t * 0.35, y, s, taille: t, gras: opt.gras, coul: opt.coul || NOIR, rot: 90, ancre: 'm' }
    : { t: 'texte', x, y: y + t * 0.35, s, taille: t, gras: opt.gras, coul: opt.coul || NOIR, ancre: 'm' };
}
function ell(R, u, v, ru, rv) {
  const [cx, cy] = R.P(u, v), [x2, y2] = R.P(u + ru, v + rv);
  return { t: 'ellipse', cx, cy, rx: Math.abs(x2 - cx), ry: Math.abs(y2 - cy), trait: NOIR, ep: R.ep(0.5) };
}

// ---------------------------------------------------------------- fuselage commun
function fuselage(R, o = {}) {
  const h = o.haut ?? 3, b = o.bas ?? 97, m = (h + b) / 2, e = b - h;
  const out = [];
  out.push(trace(R, [['M', 0, m], ['C', 40, h + e * 0.18, 95, h + e * 0.02, 150, h], ['L', 880, h], ['C', 950, h + 1, 992, h + e * 0.12, 998, h + e * 0.3],
    ['L', 998, b - e * 0.3], ['C', 992, b - e * 0.12, 950, b - 1, 880, b], ['L', 150, b], ['C', 95, b - e * 0.02, 40, b - e * 0.18, 0, m], ['Z']], { fond: '#ffffff' }));
  out.push(trace(R, [['M', 140, h + e * 0.07], ['L', 98, h + e * 0.16], ['L', 70, m], ['L', 98, b - e * 0.16], ['L', 140, b - e * 0.07]], { ep: 0.8 }));
  out.push(trace(R, [['M', 147, h + e * 0.14], ['L', 112, h + e * 0.22], ['L', 90, m], ['L', 112, b - e * 0.22], ['L', 147, b - e * 0.14]], { ep: 0.6 }));
  out.push(trait(R, 150, h, 150, b, { ep: 1.2 }), trait(R, 156, h, 156, b, { ep: 0.6 }));
  out.push(trait(R, 862, h, 862, b, { ep: 1.2 }), trait(R, 868, h, 868, b, { ep: 0.6 }));
  out.push(trace(R, [['M', 872, h + e * 0.08], ['L', 935, h + e * 0.08], ['L', 935, b - e * 0.08], ['L', 872, b - e * 0.08]], { ep: 0.6 }));
  out.push(trace(R, [['M', 935, h + e * 0.15], ['L', 985, h + e * 0.27], ['L', 985, b - e * 0.27], ['L', 935, b - e * 0.15]], { ep: 0.6 }));
  return out;
}

// siège vu de dessus, dossier vers l'arrière (droite)
function siege(R, u, v, l = 14, h = 15, fond = '#ffffff') {
  return [
    boite(R, u - l / 2, v - h / 2, u + l / 2, v + h / 2, { fond, ep: 0.6 }),
    boite(R, u + l / 2 - l * 0.22, v - h / 2 - 0.5, u + l / 2, v + h / 2 + 0.5, { fond, ep: 0.6 }),
    trait(R, u - l / 2 + 1, v - h / 2 + h * 0.18, u + l / 2 - l * 0.22, v - h / 2 + h * 0.18, { ep: 0.4 }),
    trait(R, u - l / 2 + 1, v + h / 2 - h * 0.18, u + l / 2 - l * 0.22, v + h / 2 - h * 0.18, { ep: 0.4 }),
  ];
}

// ---------------------------------------------------------------- plans par version
function planPax(R) {
  const o = fuselage(R);
  o.push(boite(R, 182, 7, 245, 40, { ep: 0.7 }), texte(R, 'BAGGAGE', 213, 18, 5), texte(R, 'RACK', 213, 28, 5));
  o.push(boite(R, 160, 62, 185, 95, { ep: 0.7 }), boite(R, 185, 70, 192, 86, { ep: 0.5 }));
  o.push(texte(R, 'ROW', 266, 50, 4.6, { gras: 1 }));
  for (let i = 0; i < 16; i++) {
    const u = 293 + i * 31.5;
    for (const v of [14, 31, 69, 86]) o.push(...siege(R, u, v));
    o.push(texte(R, String(i + 1), u, 50, 4.2, { gras: 1 }));
  }
  o.push(boite(R, 788, 68, 800, 94, { ep: 0.5 }));
  o.push(texte(R, 'AFT BAGGAGE', 925, 45, 4.4, { gras: 1 }), texte(R, 'COMPARTMENT', 925, 55, 4.4, { gras: 1 }));
  return o;
}
function planFret(R) {
  const o = fuselage(R);
  o.push(boite(R, 158, 4, 182, 32, { trait: GRIS, ep: 0.6 }), texte(R, 'LAV', 170, 18, 6, { coul: GRIS }));
  o.push(boite(R, 158, 62, 180, 96, { trait: GRIS, ep: 0.6 }), trait(R, 180, 68, 180, 96, { trait: GRIS, tirets: [2, 2] }));
  o.push(trait(R, 210, 3, 210, 97, { trait: GRIS, ep: 0.8 }));
  for (let i = 0; i < 14; i++) {
    const u1 = 228 + i * 45.4;
    o.push(boite(R, u1, 18, u1 + 45.4, 82, { trait: GRIS, ep: 0.5, tirets: [2, 1.5], fond: '#fafafa' }));
    o.push(texte(R, String(i + 1), u1 + 22.7, 50, 15, { gras: 1, coul: '#555555' }));
  }
  return o;
}
function planCombi(R) {
  const o = fuselage(R, { haut: 2, bas: 80 });
  o.push(boite(R, 156, 3, 172, 36, { ep: 0.6 }), texte(R, 'LAV', 164, 20, 5));
  o.push(boite(R, 172, 3, 236, 36, { ep: 0.6 }), texte(R, 'BAGGAGE', 204, 12, 4.4), texte(R, 'COMPARTMENT', 204, 20, 4.4), texte(R, '(OPTIONAL)', 204, 28, 4.4));
  o.push(boite(R, 160, 52, 180, 79, { ep: 0.6 }), boite(R, 180, 60, 186, 72, { ep: 0.5 }));
  const cols = [228, 261, 294, 327, 360, 393];
  const noms = ['101', '102', '01', '02', '03', '04'];
  cols.forEach((u, i) => {
    if (i >= 2) for (const v of [12, 27]) o.push(...siege(R, u, v, 18, 14));
    o.push(...siege(R, u, 57, 18, 14, i === 0 ? NOIR : '#ffffff'), ...siege(R, u, 72, 18, 14));
    o.push(texte(R, noms[i], u, 93, 7));
  });
  o.push(texte(R, 'RANGS', 175, 93, 7));
  o.push(trait(R, 428, 2, 428, 80, { ep: 0.8 }));
  for (let i = 0; i < 9; i++) {
    const u1 = 462 + i * 45;
    o.push(boite(R, u1, 18, u1 + 45, 64, { ep: 0.7 }), texte(R, String(i + 1), u1 + 22.5, 41, 13, { gras: 1 }));
  }
  return o;
}
function planECA(R) {
  const o = [];
  o.push(trace(R, [['M', 0, 3], ['L', 870, 3], ['C', 940, 4, 985, 12, 1000, 26], ['L', 1000, 74], ['C', 985, 88, 940, 96, 870, 97], ['L', 0, 97], ['Z']], { fond: '#ffffff', ep: 0.8 }));
  o.push(boite(R, 25, 8, 70, 40, { ep: 0.6 }), ell(R, 48, 22, 10, 9));
  o.push(boite(R, 25, 55, 75, 92, { ep: 0.6 }));
  for (const v of [8, 92]) o.push(trait(R, 120, v, 820, v, { ep: 0.5 }));
  for (const v of [40, 60]) o.push(trait(R, 80, v, 700, v, { ep: 0.6 }));
  for (const v of [43, 57]) o.push(trait(R, 80, v, 700, v, { ep: 0.4 }));
  for (let i = 0; i < 4; i++) {
    const u = 225 + i * 37;
    for (const v of [15, 31, 69, 85]) o.push(...siege(R, u, v, 26, 15));
  }
  for (let i = 0; i < 3; i++) {
    const u1 = 700 + i * 50;
    o.push(boite(R, u1, 27, u1 + 50, 73, { ep: 0.7 }), texte(R, String(i + 1), u1 + 25, 50, 11));
  }
  for (let u = 855; u <= 905; u += 7) o.push(trait(R, u, 28, u, 72, { ep: 0.4 }));
  for (let v = 28; v <= 72; v += 6) o.push(trait(R, 855, v, 905, v, { ep: 0.4 }));
  o.push(trace(R, [['M', 920, 22], ['L', 975, 32], ['L', 975, 68], ['L', 920, 78]], { ep: 0.6 }));
  return o;
}
function planABE(R) {
  const o = fuselage(R);
  o.push(texte(R, 'CO', 112, 50, 8, { gras: 1 }));
  o.push(boite(R, 158, 4, 182, 30, { trait: GRIS, ep: 0.6 }), texte(R, 'LAV', 170, 17, 6, { coul: GRIS }));
  o.push(boite(R, 158, 66, 185, 96, { trait: GRIS, ep: 0.6 }), texte(R, 'P', 166, 82, 8, { gras: 1 }));
  o.push(boite(R, 360, 16, 700, 84, { ep: 2.2 }), texte(R, 'SOUTE A RETARDANT OU EAU', 530, 50, 7.5, { gras: 1 }));
  o.push(texte(R, 'CPT 3', 903, 50, 7, { gras: 1 }), texte(R, 'CPT 4', 960, 50, 7, { gras: 1 }));
  return o;
}

// bande « 01 02 03 04 » (ECA)
function bandeRangs(b) {
  const t = b.h * 0.95;
  return ['01', '02', '03', '04'].map((s, i) => ({ t: 'texte', x: b.x + b.l * (0.12 + i * 0.255), y: b.y + b.h * 0.85, s, taille: t, coul: '#1a2a6c', ancre: 'm' }));
}

// avion stylisé (remplace la photo de la page 1)
function silhouette(b) {
  const P = (x, y) => [b.x + x * b.l, b.y + y * b.h];
  const ch = pts => ({ t: 'chemin', d: pts.map(([c, x, y]) => c === 'Z' ? ['Z'] : [c, ...P(x, y)]), fond: '#6b7078', trait: '#3a3d42', ep: 0.4 });
  const o = [];
  o.push(ch([['M', 0.08, 0.84], ['L', 0.48, 0.52], ['L', 0.92, 0.08], ['L', 0.95, 0.1], ['L', 0.52, 0.6], ['L', 0.1, 0.86], ['Z']]));
  o.push(ch([['M', 0.36, 0.62], ['L', 0.48, 0.46], ['L', 0.58, 0.5], ['L', 0.55, 0.78], ['L', 0.44, 0.82], ['Z']]));
  o.push(ch([['M', 0.47, 0.47], ['L', 0.52, 0.12], ['L', 0.55, 0.14], ['L', 0.54, 0.48], ['Z']]));
  o.push(ch([['M', 0.44, 0.17], ['L', 0.62, 0.1], ['L', 0.62, 0.13], ['L', 0.45, 0.2], ['Z']]));
  for (const [x, y] of [[0.3, 0.66], [0.66, 0.36]]) {
    o.push(ch([['M', x - 0.03, y - 0.04], ['L', x + 0.03, y - 0.06], ['L', x + 0.035, y + 0.08], ['L', x - 0.02, y + 0.1], ['Z']]));
    const [cx, cy] = P(x, y);
    o.push({ t: 'ellipse', cx, cy, rx: b.l * 0.06, ry: b.h * 0.15, trait: '#9aa0a8', ep: 0.4 });
  }
  return o;
}

const IMAGES = {
  '100000000000084A000001110A788A36.png': [planPax, false], '10000001000000BA0000056416FEB146.png': [planPax, true],
  '1000000000000523000000B9714B9A73.jpg': [planFret, false], '10000000000000B900000523980FF778.jpg': [planFret, true],
  '100000000000051B000000C51AAC12F7.png': [planCombi, false], '1000000000000516000000B52D05D96F.png': [planCombi, false],
  '10000000000000B500000516FA3C9DB9.png': [planCombi, true],
  '100000000000043D00000092FCF5C78C.png': [planECA, false], '100000000000011D000004AC590B1B92.png': [planECA, true],
  '100000000000055E000000C329459E7C.png': [planABE, false], '10000001000000C30000055E74B1B97E.png': [planABE, true],
};

/** Éléments à dessiner à la place d'une image du tableur (b : boîte de l'image en points). */
export function dessinImage(nom, b) {
  if (nom === '100000010000086C0000066C6CBD1A85.png') return silhouette(b);
  if (nom === '100000000000009D0000001A03607A3B.png') return bandeRangs(b);
  const d = IMAGES[nom];
  if (!d) return []; // logo : non reproduit
  return d[0](repere(b, d[1]));
}
