// Dessin vectoriel de la cabine sur l'écran principal (maquette v20), pour chaque version.
// Chaque élément touchable porte data-k : "rang:i", "siege:i:j" (v1.7), "co", "steward:<case>", "soute:<id>", "palette:<case>", "retardant".
import { DEF } from './etat.js';

const L = '#2b3440';
const COUL = { v: '#fff', A: '#1d5fd1', E: '#e07b00', B: '#8a5a2b', S: '#0f8a7a', N: '#2b3440' };
const kg = n => Math.round(n).toLocaleString('fr-FR').replace(/ | /g, ' ');
// « kg » plus petit et gris après le nombre (cases de saisie de masse)
const KG = '<tspan font-size="0.72em" font-weight="600" fill="#7a8696"> kg</tspan>';

// l × h : taille du siège (v1.11 : sièges des rangs 55 × 40 ; v1.12 : 61 × 40, et JS / PSC prennent la même taille)
function siege(cx, cy, etat, dosAvant = false, l = 44, h = 32) {
  const x = cx - l / 2, y = cy - h / 2, f = COUL[etat], dos = Math.round(l * 0.23), d = dos / 2 + 1;
  let s = `<g stroke="${L}" stroke-width="2.5" stroke-linejoin="round"><rect x="${x}" y="${y}" width="${l}" height="${h}" rx="6" fill="${f}"/>` +
    `<rect x="${dosAvant ? x : x + l - dos}" y="${y - 1}" width="${dos}" height="${h + 2}" rx="4" fill="${f}"/>` +
    `<line x1="${dosAvant ? x + dos + 1 : x + 3}" y1="${y + 6}" x2="${dosAvant ? x + l - 3 : x + l - dos - 1}" y2="${y + 6}" stroke-width="1.5"/><line x1="${dosAvant ? x + dos + 1 : x + 3}" y1="${y + h - 6}" x2="${dosAvant ? x + l - 3 : x + l - dos - 1}" y2="${y + h - 6}" stroke-width="1.5"/></g>`;
  if (etat === 'B') s += `<g fill="none" stroke="#fff" stroke-width="2.5"><rect x="${cx - 13 - d}" y="${cy - 7}" width="26" height="17" rx="3"/><path d="M${cx - 5 - d},${cy - 7} v-4 h10 v4"/></g>`;
  else if (etat !== 'v' && etat !== 'N') s += `<text x="${dosAvant ? cx + d : cx - d}" y="${cy + 9}" font-size="24" text-anchor="middle" fill="#fff" font-weight="800">${etat}</text>`;
  return s;
}

/** Petit siège seul (fenêtre du siège, v1.7). */
export const siegeMini = etat => `<svg viewBox="5 5 50 38" width="44" height="33" aria-hidden="true">${siege(30, 24, etat)}</svg>`;

// v1.9 (C42) : cabine plus haute (largeur réelle) : le dessin de la v1.8 est étiré en hauteur autour de son axe (y = 140).
// v1.11 (C59, C60) : la hauteur gagnée sur les cases du bas va à l'avion : fuselage de 306 unités (v1.8 : 220, v1.9 : 248),
// axe en y = C ; traits et textes gardent leur taille.
// v1.14 (C72) : sièges plus hauts à l'écran (40 → 52 unités ≈ 20 → 26,4 points) ; allée (82 ≈ 42 points), écart entre
// les 2 sièges d'une paire (18) et contre la paroi (14) gardés : fuselage plus haut de 48 unités (354). Les cases avant,
// les soutes, JS / PSC et les palettes suivent la hauteur.
// Quand la place manque (pire cas : alertes rouges affichées, il ne reste que ≈ 1 point), les SIÈGES gardent leur
// taille : « serre » = unités à reprendre, d'abord sur les écarts d'une paire (18 → 10), puis contre la paroi (14 → 10),
// puis sur l'allée (82 → 56 ≈ 28 points). Voir regler().
// v1.15 (C89) : sièges ≈ +10 % dans les deux sens (61 × 52 → 67 × 57 unités ≈ 34 × 29 points), tous pareils (passagers,
// JS, PSC) ; pas entre deux rangs 69 → 73 (Pax) ; fuselage 374 unités. Quand la place manque, « serre » reprend, dans
// l'ordre : écarts d'une paire (18 → 10), paroi (14 → 10), rangée des « + » sous le fuselage (82 → 62 : cercles un peu
// plus petits, moins d'écart), puis l'allée, jamais sous 59 unités (≈ 30 points, son minimum de la 1.14).
export const SERRE_MAX = 67;
let C = 215, K = 374 / 220;
const r1 = v => Math.round(v * 10) / 10;
const Y = y => r1(C + (y - 140) * K);              // position étirée
const H = h => r1(h * K);                           // hauteur étirée
const P = d => d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, x, y) => `${x},${Y(Number(y))}`); // tracé étiré
let FH = Y(30), FB = Y(250);                        // haut et bas du fuselage (28 et 402)

// v1.35 (C158 à C163) : nez d'après le tableur : ogive pointue, trait en travers près de la pointe (radôme), pare-brise
// en V (chevron extérieur + chevron intérieur, trait au milieu et à chaque bout = 2 vitres), vitres latérales (2 traits
// droits vers un petit rectangle contre la cloison), double cloison. Deux nez dans le dessin : court (iPad, maquette v5,
// pointe à la même place qu'avant) et long (PC, maquette « nez long » v2) ; le long n'est montré que s'il tient dans la
// place libre à gauche, sans réduire l'avion (voir app.js, allongerNez) : la cabine et le JS ne bougent pas.
// Formes en coordonnées réduites : u = distance à la cloison, v = écart à l'axe, en demi-hauteurs de fuselage.
const NEZ = {
  court: { // maquette iPad v5
    bord: [[0.778, -1], [1.481, -0.622], [1.676, 0]], radome: 1.384,
    ext: [[0.649, -0.670], [1.168, 0]], int: [[0.432, -0.476], [0.8, 0]],
    lat: [[0.195, -0.935], [0.195, -0.816]], rect: [0.195, -0.935, 0.076, 0.119] },
  long: { // maquette PC « nez long » v2
    bord: [[1.2, -1], [2.25, -0.62], [2.516, 0]], radome: 2.083,
    ext: [[0.982, -0.668], [1.758, 0]], int: [[0.661, -0.477], [1.209, 0]],
    lat: [[0.307, -0.935], [0.191, -0.820]], rect: [0.191, -0.935, 0.116, 0.115] },
};
export const NEZ_LONG_EN_PLUS = 192;               // unités ajoutées au plus à gauche (et à droite, vide) pour le nez long
export const NEZ_LONG_MIN = 64;                    // en dessous : nez court
// nez long allongé de « plus » unités (de NEZ_LONG_MIN à NEZ_LONG_EN_PLUS) selon la place libre : contenu du groupe
export const nezLong = plus => dessinNez('long', plus).replace(/^<g[^>]*>|<\/g>$/g, '');
function dessinNez(type, plus = NEZ_LONG_EN_PLUS) {
  const f = NEZ[type], hh = (FB - FH) / 2, x0 = 290;
  // nez court : pointe à x 12 comme avant (forme v5 tassée en longueur s'il le faut) ; nez long : pointe à x 12 - 192
  const k = type === 'court' ? Math.min(1, (x0 - 12) / (f.bord[2][0] * hh)) : (x0 - 12 + plus) / (f.bord[2][0] * hh);
  const X = u => r1(x0 - u * hh * k), Yv = v => r1(C + v * hh);
  const pt = ([u, v], s = 1) => `${X(u)},${Yv(v * s)}`;
  const [c1, c2, tip] = f.bord;
  const contour = `M${x0},${FH} C${pt(c1)} ${pt(c2)} ${pt(tip)} C${pt(c2, -1)} ${pt(c1, -1)} ${x0},${FB} Z`;
  // radôme : point du contour à u = radome (Bézier : recherche simple)
  const bz = t => { const q = [[0, -1], c1, c2, tip], m = 1 - t; return [0, 1].map(i => m * m * m * q[0][i] + 3 * m * m * t * q[1][i] + 3 * m * t * t * q[2][i] + t * t * t * q[3][i]); };
  let vr = -0.5, best = 9;
  for (let i = 0; i <= 400; i++) { const [u, v] = bz(i / 400); if (Math.abs(u - f.radome) < best) { best = Math.abs(u - f.radome); vr = v; } }
  let t = `<path d="${contour}" fill="#fff"/><line x1="${X(f.radome)}" y1="${Yv(vr)}" x2="${X(f.radome)}" y2="${Yv(-vr)}" stroke-width="1.5"/>`;
  for (const [bout, pointe] of [f.ext, f.int]) t += `<polyline points="${pt(bout)} ${pt(pointe)} ${pt(bout, -1)}" stroke-width="2"/>`;
  t += `<line x1="${X(f.ext[1][0])}" y1="${C}" x2="${X(f.int[1][0])}" y2="${C}" stroke-width="1.5"/>`;
  for (const s of [1, -1]) {
    t += `<line x1="${X(f.ext[0][0])}" y1="${Yv(f.ext[0][1] * s)}" x2="${X(f.int[0][0])}" y2="${Yv(f.int[0][1] * s)}" stroke-width="1.5"/>`;
    t += `<line x1="${X(f.ext[0][0])}" y1="${Yv(f.ext[0][1] * s)}" x2="${X(f.lat[0][0])}" y2="${Yv(f.lat[0][1] * s)}" stroke-width="1.5"/>`;
    t += `<line x1="${X(f.int[0][0])}" y1="${Yv(f.int[0][1] * s)}" x2="${X(f.lat[1][0])}" y2="${Yv(f.lat[1][1] * s)}" stroke-width="1.5"/>`;
    const [ru, rv, rl, rh] = f.rect, ya = Yv(rv * s), yb = Yv((rv + rh) * s);
    t += `<rect x="${X(ru)}" y="${Math.min(ya, yb)}" width="${r1(rl * hh * k)}" height="${r1(Math.abs(yb - ya))}" fill="#fff" stroke-width="1.4"/>`;
  }
  return `<g class="nez nez-${type}"${type === 'long' ? ' display="none"' : ''}>${t}</g>`;
}

function fuselage() {
  const ligne = (x, l) => `<line x1="${x}" y1="${FH}" x2="${x}" y2="${FB}"${l ? ` stroke-width="${l}"` : ''}/>`;
  return `<g fill="none" stroke="${L}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
<path d="${P('M290,30 L1930,30 C2010,34 2070,50 2095,80 C2112,110 2112,170 2095,200 C2070,230 2010,246 1930,250 L290,250')}" fill="#fff"/>
${dessinNez('court')}${dessinNez('long')}
${ligne(290)}${ligne(300, 1.5)}
${ligne(1795)}${ligne(1805, 1.5)}
<path d="${P('M1810,48 L1930,48 L1930,232 L1810,232')}" stroke-width="1.5"/><path d="${P('M1930,62 L2050,88 L2050,192 L1930,218')}" stroke-width="1.5"/></g>`;
}

const rougeCadre = (rouge, x, y, l, h, rx = 6) => (rouge ? `<rect${rouge === 'cl' ? ' class="alerte-dessin"' : ''} x="${x - 4}" y="${y - 4}" width="${l + 8}" height="${h + 8}" rx="${rx}" fill="none" stroke="#c4161c" stroke-width="5"/>` : '');
// v1.25 (C127) : ligne « CPT 3 + CPT 4 » du tableur (pas de case à elle sur le dessin) : cadres rouges sur CPT 3 et CPT 4
const LIGNE_CPT34 = { 'Pax': 103, 'Pax +Tank': 103, 'Fret': 101 };

function boiteSoute(s, x, y, l, h, titre, valeur, sous, rouge, t1 = 22, t2 = 22) {
  return `<g data-k="soute:${s.id}" class="touche"><rect x="${x}" y="${y}" width="${l}" height="${h}" rx="4" fill="#fff7b3" stroke="#d8c96a" stroke-width="2"/>` +
    `<text x="${x + l / 2}" y="${y + h / 2 - (sous ? 10 : 2)}" font-size="${t1}" text-anchor="middle" fill="#1d3fa8" font-weight="800">${titre}</text>` +
    `<text x="${x + l / 2}" y="${y + h / 2 + t2 - (sous ? 8 : 0)}" font-size="${t2}" text-anchor="middle" font-weight="800" fill="${L}">${valeur}</text>` +
    (sous ? `<text x="${x + l / 2}" y="${y + h / 2 + t2 + 16}" font-size="16" text-anchor="middle" fill="#56657a" font-weight="700">${sous}</text>` : '') +
    rougeCadre(rouge, x, y, l, h) + '</g>';
}

// Hauteur du dessin (v1.7) : « zone hélice » au-dessus du fuselage, cercles « + » sous les rangs.
// v1.8 : cadré sur le fuselage (bord à bord) ; v1.9 : plus haut (cabine étirée, « zone hélice » et « + » suivent)
// v1.11 : 414 unités de haut (≈ 210 points), « + » à 20 unités du fuselage
// v1.12 (C62) : 11 unités de plus en haut : ligne des masses, et « zone hélice » sur une ligne au-dessus si besoin
// v1.14 (C72) : 48 unités de plus (sièges plus hauts), moins ce qui est repris quand la place manque
// v1.15 (C89) : 493 unités (sièges plus grands), moins ce qui est repris quand la place manque
export let VUE = '9 -9 2102 493';
let BAS_VUE = -9 + 493;                             // bas du dessin
let R_PLUS = 28;
let Y_PLUS = FB + 20 + R_PLUS;                      // cercles « + » (450)
// v1.11 (C57, C60) : sièges des rangs 55 × 40 (dans le sens de l'avion × en travers ; v1.10 : 44 × 32), pas de 67 entre
// deux rangs (12 unités ≈ 6 points entre deux sièges) ; centres : 2 paires, 18 unités entre les 2 sièges d'une paire
// (v1.10 : 12), allée de 82 unités au milieu (v1.10 : 60)
// v1.12 (C63) : sièges encore élargis dans la place libre : 61 × 40 (≈ 31,5 × 20 points), pas de 69 (8 unités ≈ 4 points entre deux rangs)
// v1.14 (C72) : 61 × 52 (≈ 31 × 26,4 points)
// v1.15 (C89) : 67 × 57 (≈ 34 × 29 points), pas de 73
const SL = 67, SH = 57, PAS = 73;
let YS4, YS2, YS1, ALLEE;
/** Géométrie du dessin (moitié du fuselage = allée / 2 + 2 sièges + écart d'une paire + paroi), « serre » unités reprises. */
function mesures(serre) {
  let s = Math.max(0, Math.min(SERRE_MAX, Math.round(serre)));
  const g = Math.min(s, 16); s -= g; const c = Math.min(s, 8); s -= c; const pl = Math.min(s, 20); s -= pl; const a = Math.min(s, 23);
  const ecart = 18 - g / 2, paroi = 14 - c / 2, demi = (82 - a) / 2;
  const moitie = demi + 2 * SH + ecart + paroi;     // 187 sans rien reprendre
  // rangée des « + » : écart au fuselage 20 → 10, rayon 28 → 24, marge du bas 6 → 4 (82 → 62 unités)
  const f = pl / 20, ecartPlus = 20 - 10 * f, margePlus = 6 - 2 * f, rPlus = 28 - 4 * f;
  return { ecart, demi, moitie, ecartPlus, rPlus, haut: r1(37 + 2 * moitie + ecartPlus + 2 * rPlus + margePlus) };
}
/** v1.16 (C91) : hauteur du dessin (unités) pour ce resserrement, SANS rien dessiner (choix de la taille de l'avion). */
export const hauteurVue = serre => mesures(serre).haut;
function regler(serre) {
  const { ecart, demi, moitie, ecartPlus, rPlus, haut } = mesures(serre);
  K = (2 * moitie) / 220; C = 28 + moitie;
  R_PLUS = rPlus;
  FH = Y(30); FB = Y(250); Y_PLUS = FB + ecartPlus + R_PLUS;
  VUE = `9 -9 2102 ${haut}`; BAS_VUE = -9 + haut;
  const i = demi + SH / 2, o = i + SH + ecart;
  YS4 = [C - o, C - i, C + i, C + o]; YS2 = [YS4[2], YS4[3]]; YS1 = [YS4[3]];
  ALLEE = C;                                        // milieu de l'allée
}
regler(0);
// v1.11 (C58) : rangs décalés vers l'arrière ; v1.12 : le dernier rang s'arrête à x 1720, ≈ 5 points avant le siège PSC Arr.
// (désormais de la taille des sièges passagers, x 1729,5 à 1790,5), et le premier reste à ≈ 10 points de CPT 2
const X_PSC_ARR = 1758; // v1.15 : siège plus large, toujours dans la cabine
// v1.15 (C89) : le dernier rang s'arrête à x 1715 (sièges plus larges : ≈ 4 points avant le siège PSC Arr.)
const FIN_RANGS = 1715;
const xRangs = (v, nR) => (v === 'Pax' || v === 'Pax +Tank' ? FIN_RANGS - SL / 2 - (nR - 1) * PAS : 621);
// v1.10 (C48) : à l'écran, « PSC Avt. » / « PSC Arr. » (les noms du tableur restent pour l'impression)
const nomPSC = s => (s.pos === 'arr' ? 'PSC Arr.' : 'PSC Avt.');

/**
 * SVG de la cabine. v : version, ch : charges (cases), c : résultat du moteur, rouges : cases rouges.
 * sieges(rang) : état de chaque siège du rang ('', 'A', 'E' ou kg d'un bagage posé sur le siège) et cargo (v1.7).
 */
export function svgCabine(v, ch, c, rouges, sieges, serre = 0) {
  regler(Math.max(0, Math.min(SERRE_MAX, Math.round(serre))));
  const d = DEF[v];
  const g = [`<svg viewBox="${VUE}" class="cabine" xmlns="http://www.w3.org/2000/svg" font-family="-apple-system,Helvetica,Arial">`, fuselage()];
  const val = k => Number(ch[k]) || 0;
  const rouge = r => r && ['O', 'P', 'Q', 'S'].some(col => rouges.has(col + r));
  // v1.25 (C127) : alerte sans autre affichage (total CPT 3 + CPT 4) : cadres rouges CLIGNOTANTS (classe alerte-dessin)
  // sur CPT 3 et CPT 4 ; ils remplacent alors leurs cadres fixes
  const r34 = LIGNE_CPT34[v] !== undefined && rouge(LIGNE_CPT34[v]);
  const rougeSoute = s => (r34 && (s.id === 'cpt3' || s.id === 'cpt4') ? 'cl' : rouge(s.r));
  const so = id => d.soutes.find(s => s.id === id);
  const masseSoute = s => (c ? c['S' + s.r] : (s.base || 0) + val(s.cle));

  // CO (v1.7) : siège dessiné au centre du cockpit, tourné vers l'avant ; toucher : vide → adulte → enfant
  // v1.12 (C63, C64) : même taille que les sièges passagers ; à l'écran il s'appelle « JS » (Jump Seat), l'impression garde « CO »
  const co = val(d.co.A) ? 'A' : val(d.co.E) ? 'E' : 'v';
  const yCO = C - 8;
  g.push(`<g data-k="co" class="touche" data-etat="${co}"><rect x="186" y="${Y(66)}" width="102" height="${H(148)}" fill="transparent"/>${siege(245, yCO, co, false, SL, SH)}` +
    `<text x="245" y="${yCO + SH / 2 + 34}" font-size="21" text-anchor="middle" font-weight="800" fill="#1d3fa8">JS</text>${rougeCadre(rouge(d.co.A.slice(1)), 245 - SL / 2, yCO - SH / 2, SL, SH)}</g>`);

  // Penderie (P) : 30 kg + saisie
  const pend = so('pend');
  // v1.10 (C47) : penderie plus grande, en bas entre la cloison du cockpit et le siège PSC Avt. ; toute la case se touche
  // v1.11 (C60) : suit la hauteur du fuselage (du milieu de l'allée + 22 jusqu'à 6 du bas), textes plus gros
  const PX = 312, PY = C + 22, PL = 78, PH = FB - 6 - PY, pc = PX + PL / 2, pm = PY + PH / 2;
  g.push(`<g data-k="soute:pend" class="touche"><rect x="${PX}" y="${PY}" width="${PL}" height="${PH}" rx="4" fill="#fff7b3" stroke="#d8c96a" stroke-width="2"/>` +
    `<text x="${pc}" y="${pm - 16}" font-size="34" text-anchor="middle" fill="#1d3fa8" font-weight="800">P</text>` +
    `<text x="${pc}" y="${pm + 18}" font-size="25" text-anchor="middle" font-weight="800">${kg(masseSoute(pend))}<tspan x="${pc}" dy="21" font-size="16" font-weight="600" fill="#7a8696">kg</tspan></text>${rougeCadre(rougeSoute(pend), PX, PY, PL, PH)}</g>`);

  // Stewards
  for (const s of d.stewards) {
    const occ = val(s.cle) > 0;
    if (s.pos === 'av') {
      // v1.11 : PSC Avt. à côté de la penderie, libellé moins collé au siège
      const yS = C + 76;
      g.push(`<g data-k="steward:${s.cle}" class="touche"><rect x="394" y="${C + 22}" width="84" height="${FB - C - 22}" fill="transparent"/>${siege(430, yS, occ ? 'S' : 'v', true, SL, SH)}` +
        `<text x="430" y="${yS + SH / 2 + 28}" font-size="15" text-anchor="middle" font-weight="700" fill="#0f8a7a">${nomPSC(s)}</text></g>`);
    } else {
      // v1.11 : la zone de toucher commence après celle du dernier rang ; v1.12 : siège de la taille des sièges passagers, dos à CPT 3
      const xz = FIN_RANGS + (PAS - SL) / 2;
      g.push(`<g data-k="steward:${s.cle}" class="touche"><rect x="${xz}" y="${FH + 1}" width="${1794 - xz}" height="${FB - FH - 2}" fill="transparent"/>${siege(X_PSC_ARR, C, occ ? 'S' : 'v', false, SL, SH)}` +
        `<text x="${X_PSC_ARR}" y="${C - SH / 2 - 32}" font-size="15" text-anchor="middle" font-weight="700" fill="#0f8a7a">${nomPSC(s).replace(' ', ` <tspan x="${X_PSC_ARR}" dy="17">`)}</tspan></text></g>`);
    }
  }

  // Soutes avant (CPT1/Galley, CPT2)
  // v1.10 (C47) : plus hautes et plus larges, dans la place libre entre la cloison du cockpit et le rang 3 (toutes versions)
  const av = d.soutes.filter(s => ['galley', 'cpt1', 'cpt2'].includes(s.id));
  // bord droit : celui de la v1.10 (14 avant le 1er siège du haut, à l'ancienne place des rangs) ; versions sans rangs :
  // avant les palettes (x 506). v1.11 (C58, C60) : les rangs reculent (espace net) ; hauteur : du haut du fuselage + 8 à 26 au-dessus de l'allée
  const xR0 = v === 'Pax' || v === 'Pax +Tank' ? 640 : 560, i4 = d.rangs.findIndex(r => r.sieges === 4);
  // v1.15 (C89) : Pax : 14 avant le 1er siège du haut, à sa nouvelle place (rangs plus larges)
  const AX1 = i4 >= 0 ? (v === 'Pax' || v === 'Pax +Tank' ? xRangs(v, d.rangs.length) + i4 * PAS - SL / 2 - 14 : xR0 + i4 * 67 - 22 - 14) : 506;
  const AX0 = 312, AY = FH + 8, AH = C - 26 - AY, AE = 6, AL = (AX1 - AX0 - AE * (av.length - 1)) / Math.max(1, av.length);
  av.forEach((s, i) => {
    const nom = (c && s.nomCase && typeof c[s.nomCase] === 'string' ? c[s.nomCase] : s.nom).replace(/^GALLEY$/i, 'Galley');
    // v1.25 (C128) : taille de la masse fixe (calée sur « 9 999 kg »), quelle que soit la valeur
    g.push(boiteSoute(s, AX0 + i * (AL + AE), AY, AL, AH, nom, kg(masseSoute(s)) + KG, null, rougeSoute(s), Math.min(26, (AL - 10) / (nom.length * 0.64)), Math.min(28, (AL - 10) / (('9 999'.length + 2.2) * 0.6))));
  });

  // Soutes arrière
  const c3 = so('cpt3'), c4 = so('cpt4');
  g.push(boiteSoute(c3, 1812, Y(50), 116, H(180), 'CPT 3', kg(masseSoute(c3)) + KG, c3.sous, rougeSoute(c3), 32, 27));
  const lest = c ? c.H9 : 0;
  g.push(`<g data-k="soute:cpt4" class="touche"><path d="${P('M1932,64 L2048,90 L2048,190 L1932,216 Z')}" fill="#fff7b3" stroke="#d8c96a" stroke-width="2"/>` +
    `<text x="1990" y="${C - 18}" font-size="30" text-anchor="middle" fill="#1d3fa8" font-weight="800">CPT 4</text>` +
    `<text x="1990" y="${C + 16}" font-size="25" text-anchor="middle" font-weight="700">${kg(masseSoute(c4))}${KG}</text>` +
    `<text x="1990" y="${C + 44}" font-size="16" text-anchor="middle" fill="#56657a" font-weight="700">dont lest ${kg(lest)}</text>` +
    (c4.sous ? `<text x="1990" y="${C + 68}" font-size="15" text-anchor="middle" fill="#56657a">${c4.sous}</text>` : '') +
    (rougeSoute(c4) ? `<path${rougeSoute(c4) === 'cl' ? ' class="alerte-dessin"' : ''} d="${P('M1928,58 L2052,86 L2052,194 L1928,222 Z')}" fill="none" stroke="#c4161c" stroke-width="5"/>` : '') + '</g>');

  // Rangs de sièges
  const nR = d.rangs.length;
  const x0 = xRangs(v, nR), pas = PAS;
  // v1.10 (C49) : « RANG » et n° centrés dans l'allée (milieu y = C, entre le bas des sièges du haut et le haut de ceux
  // du bas) ; avec des kg sous le n°, l'ensemble n° + kg est centré. Hauteur des chiffres ≈ 0,71 × taille.
  if (nR) g.push(`<text x="${x0 - 67}" y="${ALLEE + 0.71 * 20 / 2}" font-size="20" text-anchor="middle" font-weight="700" fill="#56657a">RANG</text>`);
  // v1.12 (C62) : masses cargo / bagages d'un rang AU-DESSUS du fuselage (côté opposé aux « + »), centrées sur la colonne,
  // sur la ligne de « zone hélice ». Taille 18, réduite pour tenir dans la colonne (« 1 234 kg ») : jamais de chevauchement.
  // « zone hélice » est plus large qu'une colonne : si le rang hélice ou un voisin a une masse, il monte d'une ligne.
  const Y_MASSE = FH - 7, LARG = 0.58; // largeur moyenne d'un caractère gras ≈ 0,58 × taille
  // v1.25 (C128) : même taille pour tous les rangs, quelle que soit la valeur : la plus grande où « 9 999 kg » tient
  const tailleMasse = () => Math.min(18, Math.floor((pas - 6) / ('9 999 kg'.length * LARG)));
  const aMasse = i => !!d.rangs[i] && val(d.rangs[i].B) > 0;
  const heliceHaut = d.helice !== undefined && [d.helice - 1, d.helice, d.helice + 1].some(aMasse);
  d.rangs.forEach((rg, i) => {
    const cx = x0 + i * pas;
    const a = val(rg.A), e = val(rg.E), b = val(rg.B);
    const ys = rg.sieges === 4 ? YS4 : rg.sieges === 2 ? YS2 : YS1;
    const nom = c && c['I' + rg.r] !== undefined ? c['I' + rg.r] : i + 1;
    // place de chaque siège (v1.7) ; sans détail : adultes, puis enfants
    const st = sieges ? sieges(rg) : { arr: ys.map((_, j) => (b > 0 && !a && !e ? 'C' : j < a ? 'A' : j < a + e ? 'E' : '')), cargo: b > 0 && !a && !e };
    const cargo = st.cargo; // kg sans passager : rang CARGO ; avec passagers : leurs bagages
    // chaque siège se touche seul ; le n° du rang et le « + » ouvrent la fenêtre du rang
    let s = '';
    // v1.8 : zone de toucher = toute la case du siège (largeur entre deux rangs, hauteur jusqu'au siège voisin,
    // jusqu'au bord du dessin côté hublot) ; le n° du rang garde une bande au milieu (le « + » ouvre aussi le rang)
    const HAUT = 2, BAS = FB + 2, N1 = C - 16, N2 = C + 16; // bords du dessin, bande du n° de rang (milieu de l'allée)
    ys.forEach((cy, j) => {
      // v1.15 (C81) : rang CARGO : seuls les sièges du cargo ('C') sont marron avec valise, les autres restent vides
      const x = st.arr[j], etat = cargo ? (x === 'C' ? 'B' : 'v') : typeof x === 'number' ? 'B' : x || 'v';
      const av = ys[j - 1], ap = ys[j + 1], dessus = cy < C;
      const y1 = av === undefined ? (dessus ? HAUT : N2) : (av < C) !== dessus ? N2 : (av + cy) / 2;
      const y2 = ap === undefined ? (dessus ? N1 : BAS) : (ap < C) !== dessus ? N1 : (ap + cy) / 2;
      s += `<g data-k="siege:${i}:${j}" class="touche" data-etat="${etat}"><rect x="${cx - pas / 2}" y="${y1}" width="${pas}" height="${y2 - y1}" fill="transparent"/>${siege(cx, cy, etat, false, SL, SH)}</g>`;
    });
    s += `<g data-k="rang:${i}" class="touche"><rect x="${cx - pas / 2}" y="${N1}" width="${pas}" height="${N2 - N1}" fill="transparent"/>`;
    s += `<text x="${cx}" y="${r1(ALLEE + 0.71 * 24 / 2)}" font-size="24" text-anchor="middle" font-weight="800" fill="${L}">${nom}</text>`;
    s += '</g>';
    if (b > 0) {
      // cargo (sans passager) ou bagages des passagers : la masse, en marron, au-dessus du fuselage ; la toucher ouvre le rang
      const t = `${kg(b)} kg`;
      s += `<g data-k="rang:${i}" class="touche masse"><rect x="${cx - pas / 2}" y="-9" width="${pas}" height="${FH + 7}" fill="transparent"/>` +
        `<text ${cargo ? '' : `data-bagages="${b}" `}pointer-events="none" x="${cx}" y="${Y_MASSE}" font-size="${tailleMasse(t)}" text-anchor="middle" fill="#8a5a2b" font-weight="800">${t}</text></g>`;
    }
    // « + » sous le fuselage, aligné sur le rang
    s += `<g data-k="rang:${i}" class="touche plus"><rect x="${cx - pas / 2}" y="${BAS}" width="${pas}" height="${BAS_VUE - BAS}" fill="transparent"/>` +
      `<circle cx="${cx}" cy="${Y_PLUS}" r="${R_PLUS}" fill="#fff" stroke="#1d5fd1" stroke-width="3"/>` +
      `<path d="M${r1(cx - 13 * R_PLUS / 28)},${Y_PLUS} h${r1(26 * R_PLUS / 28)} M${cx},${r1(Y_PLUS - 13 * R_PLUS / 28)} v${r1(26 * R_PLUS / 28)}" stroke="#1d5fd1" stroke-width="4" stroke-linecap="round"/></g>`;
    if (rouge(rg.r)) s += `<rect x="${cx - pas / 2 + 1}" y="${YS4[0] - SH / 2 - 8}" width="${pas - 2}" height="${YS4[3] - YS4[0] + SH + 16}" rx="8" fill="none" stroke="#c4161c" stroke-width="5" pointer-events="none"/>`;
    g.push(s);
  });
  // Zone hélice (affichage seulement)
  if (d.helice !== undefined) {
    const cx = x0 + d.helice * pas;
    // v1.11 : 7 unités autour des sièges (moins collé), suit la largeur des sièges
    for (const y0 of [YS4[0] - SH / 2 - 7, YS4[2] - SH / 2 - 7]) g.push(`<rect x="${cx - SL / 2 - 4.5}" y="${y0}" width="${SL + 9}" height="${YS4[1] - YS4[0] + SH + 14}" rx="8" fill="none" stroke="#d11" stroke-width="3" stroke-dasharray="9 6" pointer-events="none"/>`);
    g.push(heliceHaut ? `<text class="helice" x="${cx}" y="2" font-size="13" text-anchor="middle" fill="#d11" font-weight="800" pointer-events="none">zone hélice</text>`
      : `<text class="helice" x="${cx}" y="${FH - 7}" font-size="17" text-anchor="middle" fill="#d11" font-weight="800" pointer-events="none">zone hélice</text>`);
  }

  // Palettes
  // v1.15 (C84) : n° de palette tout en haut de la case ; masse en GROS et à la verticale, un chiffre par ligne puis
  // « kg » plus petit dessous (500 → 5 / 0 / 0 / kg) ; chiffres gras, centrés, même taille pour toutes les
  // palettes (calée sur la masse la plus longue et la largeur de la case) ; vide : n° seul ; chargée : fond marron clair
  if (d.palettes.length) {
    const debut = nR ? x0 + nR * pas + 10 : 520, fin = 1785;
    const l = (fin - debut) / d.palettes.length;
    const yH = Y(58), hC = H(164), tN = l < 110 ? 30 : 36;
    const chiffres = m => String(Math.round(m)).split('');
    const plusLong = 4; // v1.25 (C128) : taille fixe, calée sur 4 chiffres (9 999), quelle que soit la masse
    const haut0 = yH + 8 + tN + 8, dispo = yH + hC - 10 - haut0;      // place sous le n° (unités)
    const LIGNE = 1.0, KGL = 0.72;                                      // hauteur d'une ligne de chiffre, de « kg » (× taille)
    const tM = r1(Math.min(46, dispo / (plusLong * LIGNE + KGL), (l - 6 - 14) / 0.64));
    d.palettes.forEach((p, i) => {
      const x = debut + i * l, m = val(p.cle), cx = r1(x + l / 2);
      let t = `<g data-k="palette:${p.cle}" class="touche"><rect x="${x + 3}" y="${yH}" width="${l - 6}" height="${hC}" rx="6" fill="${m ? '#efe2d2' : '#fff'}" stroke="${m ? '#8a5a2b' : '#9aa5b2'}" stroke-width="2.5"/>` +
        `<text class="pal-n" x="${cx}" y="${r1(yH + 8 + 0.74 * tN)}" font-size="${tN}" text-anchor="middle" font-weight="800" fill="${L}">${p.n}</text>`;
      if (m) {
        const c = chiffres(m), hTot = (c.length * LIGNE + KGL) * tM, y0 = haut0 + (dispo - hTot) / 2;
        t += `<text class="pal-m" data-masse="${Math.round(m)}" font-size="${tM}" text-anchor="middle" font-weight="800" fill="${L}">` + // v1.16 (C90) : même bleu marine que le n° de palette, « kg » compris
          c.map((ch, k) => `<tspan x="${cx}" y="${r1(y0 + (k * LIGNE + 0.78) * tM)}">${ch}</tspan>`).join('') +
          `<tspan x="${cx}" y="${r1(y0 + (c.length * LIGNE + 0.62) * tM)}" font-size="${r1(tM * 0.52)}" font-weight="700">kg</tspan></text>`;
      }
      t += (rouge(p.r) ? `<rect x="${x}" y="${Y(54)}" width="${l}" height="${H(172)}" rx="8" fill="none" stroke="#c4161c" stroke-width="5"/>` : '') + '</g>';
      g.push(t);
    });
  }

  // Soute à retardant (ABE)
  if (d.retardant) {
    const m = val(d.retardant.cle);
    g.push(`<g data-k="retardant" class="touche"><rect x="760" y="${Y(60)}" width="760" height="${H(160)}" rx="6" fill="${m ? '#e6f0fb' : '#fff'}" stroke="${L}" stroke-width="5"/>` +
      `<text x="1140" y="${Y(125)}" font-size="30" text-anchor="middle" font-weight="800" fill="${L}">SOUTE À RETARDANT OU EAU</text>` +
      `<text x="1140" y="${Y(180)}" font-size="36" text-anchor="middle" font-weight="800" fill="#1d5fd1">${kg(m)} kg</text>` +
      (rouge(d.retardant.r) ? `<rect x="754" y="${Y(54)}" width="772" height="${H(172)}" rx="8" fill="none" stroke="#c4161c" stroke-width="5"/>` : '') + '</g>');
  }
  g.push('</svg>');
  return g.join('');
}
