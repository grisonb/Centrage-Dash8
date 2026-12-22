// v1.31 (C148) : dessin de la cabine pour la présentation TÉLÉPHONE : l'avion de l'iPad tourné d'un quart de tour, nez en
// haut (ce qui est à l'avant sur l'iPad est en haut ; le haut du dessin iPad passe à droite, le bas à gauche).
// Mêmes éléments touchables que sur l'iPad (data-k : "co", "rang:i", "siege:i:j", "steward:<case>", "soute:<id>",
// "palette:<case>", "retardant") : chaque toucher ouvre la même fenêtre. Mêmes couleurs, mêmes états, mêmes cadres
// rouges (clignotants : classe alerte-dessin). Les textes restent à l'endroit (lisibles sans tourner le téléphone).
// Le dessin de l'iPad (cabine.js) ne change pas.
// v1.34 (C150, C153) : avant de l'avion comme le dessin du tableur / de l'iPad tourné (nez pointu, pare-brise, chevrons du
// cockpit, double cloison), JS au milieu dans l'axe ; avion plus étroit : mêmes sièges, allée réduite (n° de rang) ;
// ⊕ au bout de chaque rang, à gauche hors du fuselage (même effet qu'au toucher du ⊕ de l'iPad : fenêtre du rang).
import { DEF } from './etat.js';

const L = '#2b3440';
const COUL = { v: '#fff', A: '#1d5fd1', E: '#e07b00', B: '#8a5a2b', S: '#0f8a7a', N: '#2b3440' };
const kg = n => Math.round(n).toLocaleString('fr-FR').replace(/ | /g, ' ');
const KG = '<tspan font-size="0.72em" font-weight="600" fill="#7a8696"> kg</tspan>';
const LARGEUR = 380;                       // unités ; affiché sur la largeur de l'écran (≈ 1 unité = 0,9 à 1 point)
const SL = 50, SH = 40, PAS = 46;          // siège (dossier compris) ; pas entre deux rangs
// colonnes des sièges (bord gauche) : paire de gauche (= bas de l'iPad), allée, paire de droite (= haut de l'iPad)
// v1.34 : allée de 38 (n° de rang), écart de 6 entre les deux sièges d'une paire ; ⊕ à gauche (0 à 48), masses à droite
const ALLEE = 38, ECART = 6;
const XG2 = 62, XG1 = XG2 + SL + ECART, AXE = XG1 + SL + ALLEE / 2, XD1 = AXE + ALLEE / 2, XD2 = XD1 + SL + ECART;
const X0 = XG2 - 10, X1 = XD2 + SL + 10;    // parois du fuselage
const PLUS_L = 48;                          // zone du ⊕ (de 0 à 48), centre à 24
const T = v => AXE + v * (X1 - AXE) / 148;  // mise à l'échelle des formes du dessin de référence (demi-largeur 148)
// ordre des sièges d'un rang comme sur l'iPad (haut extérieur, haut intérieur, bas intérieur, bas extérieur)
const COLS = { 4: [XD2, XD1, XG1, XG2], 2: [XG1, XG2], 1: [XG2] };

/** Siège vu de dessus, dossier vers l'arrière (en bas) ; dosAvant : dossier en haut (PSC Avt., tourné vers l'arrière). */
function siege(x, y, etat, dosAvant = false) {
  const f = COUL[etat], by = dosAvant ? y : y + SH - 10;
  let s = `<g stroke="${L}" stroke-width="2" stroke-linejoin="round"><rect x="${x + 1}" y="${y + (dosAvant ? 2 : 0)}" width="${SL - 2}" height="${SH - 2}" rx="6" fill="${f}"/>` +
    `<rect x="${x}" y="${by}" width="${SL}" height="10" rx="4" fill="${f}"/>`;
  const l1 = dosAvant ? y + 12 : y + 3, l2 = dosAvant ? y + SH - 3 : y + SH - 12;
  s += `<line x1="${x + 7}" y1="${l1}" x2="${x + 7}" y2="${l2}" stroke-width="1.4"/><line x1="${x + SL - 7}" y1="${l1}" x2="${x + SL - 7}" y2="${l2}" stroke-width="1.4"/></g>`;
  const cy = dosAvant ? y + 26 : y + 15;
  if (etat === 'B') s += `<g fill="none" stroke="#fff" stroke-width="2"><rect x="${x + 15}" y="${cy - 6}" width="20" height="13" rx="2"/><path d="M${x + 21},${cy - 6} v-3 h8 v3"/></g>`;
  else if (etat !== 'v' && etat !== 'N') s += `<text x="${x + SL / 2}" y="${cy + 6}" font-size="17" text-anchor="middle" fill="#fff" font-weight="800">${etat}</text>`;
  return s;
}
const cadreRouge = (rouge, x, y, l, h) => (rouge ? `<rect${rouge === 'cl' ? ' class="alerte-dessin"' : ''} x="${x - 3}" y="${y - 3}" width="${l + 6}" height="${h + 6}" rx="6" fill="none" stroke="#c4161c" stroke-width="4"/>` : '');
function boite(k, x, y, l, h, titre, valeur, sous, rouge, t1 = 15) {
  const c = x + l / 2, m = y + h / 2 - (sous ? 6 : 0);
  return `<g data-k="${k}" class="touche"><rect x="${x}" y="${y}" width="${l}" height="${h}" rx="4" fill="#fff7b3" stroke="#d8c96a" stroke-width="1.5"/>` +
    `<text x="${c}" y="${m - 3}" font-size="${t1}" text-anchor="middle" fill="#1d3fa8" font-weight="800">${titre}</text>` +
    `<text x="${c}" y="${m + 14}" font-size="14" text-anchor="middle" font-weight="800" fill="${L}">${valeur}</text>` +
    (sous ? `<text x="${c}" y="${m + 29}" font-size="11" text-anchor="middle" fill="#56657a" font-weight="700">${sous}</text>` : '') +
    cadreRouge(rouge, x, y, l, h) + '</g>';
}
const LIGNE_CPT34 = { 'Pax': 103, 'Pax +Tank': 103, 'Fret': 101 };
const nomPSC = s => (s.pos === 'arr' ? 'PSC Arr.' : 'PSC Avt.');

/** SVG vertical de la cabine (mêmes paramètres que svgCabine de l'iPad). */
export function svgCabineTelephone(v, ch, c, rouges, sieges) {
  const d = DEF[v];
  const val = k => Number(ch[k]) || 0;
  const rouge = r => r && ['O', 'P', 'Q', 'S'].some(col => rouges.has(col + r));
  const r34 = LIGNE_CPT34[v] !== undefined && rouge(LIGNE_CPT34[v]);
  const rougeSoute = s => (r34 && (s.id === 'cpt3' || s.id === 'cpt4') ? 'cl' : rouge(s.r));
  const so = id => d.soutes.find(s => s.id === id);
  const masseSoute = s => (c ? c['S' + s.r] : (s.base || 0) + val(s.cle));
  const g = [];

  // Cockpit et JS (CO) : près de l'axe, tourné vers l'avant
  // v1.34 (C150) : JS au milieu, dans l'axe, entre le cockpit (chevrons) et la double cloison
  const CK = 268;                                    // double cloison cockpit / cabine (traits à CK - 6 et CK)
  const co = val(d.co.A) ? 'A' : val(d.co.E) ? 'E' : 'v';
  const yJS = 192;
  g.push(`<g data-k="co" class="touche" data-etat="${co}"><rect x="${AXE - 60}" y="${yJS - 8}" width="120" height="${CK - 6 - yJS + 6}" fill="transparent"/>${siege(AXE - SL / 2, yJS, co, false)}` +
    `<text x="${AXE}" y="${yJS + SH + 14}" font-size="12" text-anchor="middle" font-weight="800" fill="#1d3fa8">JS</text>${cadreRouge(rouge(d.co.A.slice(1)), AXE - SL / 2, yJS, SL, SH)}</g>`);

  // Avant de la cabine : à gauche la penderie P (largeur de 2 sièges) puis le PSC Avt. (côté allée, tourné vers l'arrière) ;
  // à droite les soutes avant (Galley / CPT1, CPT 2), l'une sous l'autre, chacune de la largeur de 2 sièges
  let yG = CK + 10, yD = CK + 10;
  const pend = so('pend');
  g.push(boite('soute:pend', XG2, yG, XG1 + SL - XG2, 54, 'P', kg(masseSoute(pend)) + KG, null, rougeSoute(pend), 17));
  yG += 54 + 10;
  for (const s of d.stewards.filter(x => x.pos === 'av')) {
    const occ = val(s.cle) > 0;
    g.push(`<g data-k="steward:${s.cle}" class="touche"><rect x="${XG2}" y="${yG - 4}" width="${XG1 + SL - XG2 + 10}" height="${SH + 8}" fill="transparent"/>${siege(XG1, yG, occ ? 'S' : 'v', true)}` +
      `<text x="${XG2 + SL / 2}" y="${yG + 17}" font-size="11" text-anchor="middle" font-weight="700" fill="#0f8a7a">PSC</text><text x="${XG2 + SL / 2}" y="${yG + 30}" font-size="11" text-anchor="middle" font-weight="700" fill="#0f8a7a">Avt.</text></g>`);
    yG += SH + 10;
  }
  const av = d.soutes.filter(s => ['galley', 'cpt1', 'cpt2'].includes(s.id));
  av.forEach(s => {
    const nom = (c && s.nomCase && typeof c[s.nomCase] === 'string' ? c[s.nomCase] : s.nom).replace(/^GALLEY$/i, 'Galley');
    g.push(boite(`soute:${s.id}`, XD1, yD, XD2 + SL - XD1, 72, nom, kg(masseSoute(s)) + KG, null, rougeSoute(s), nom.length > 9 ? 12 : 15));
    yD += 72 + 6;
  });
  let y = Math.max(yG, yD) + 12;

  // Rangs : 2 + 2 sièges, n° au milieu dans l'allée (« RANG » au-dessus), masse à droite hors du fuselage
  const nR = d.rangs.length;
  if (nR) { g.push(`<text x="${AXE}" y="${y + 9}" font-size="11" text-anchor="middle" font-weight="700" fill="#56657a">RANG</text>`); y += 16; }
  const yR = y;
  d.rangs.forEach((rg, i) => {
    const y0 = yR + i * PAS, cols = COLS[rg.sieges] || COLS[4];
    const a = val(rg.A), e = val(rg.E), b = val(rg.B);
    const nom = c && c['I' + rg.r] !== undefined ? c['I' + rg.r] : i + 1;
    const st = sieges ? sieges(rg) : { arr: cols.map((_, j) => (b > 0 && !a && !e ? 'C' : j < a ? 'A' : j < a + e ? 'E' : '')), cargo: b > 0 && !a && !e };
    const cargo = st.cargo;
    let s = '';
    cols.forEach((x, j) => {
      const z = st.arr[j], etat = cargo ? (z === 'C' ? 'B' : 'v') : typeof z === 'number' ? 'B' : z || 'v';
      // zone de toucher : toute la case du siège (jusqu'à la paroi côté hublot, jusqu'à l'allée côté couloir)
      const zx = x === XG2 ? X0 : x === XD1 ? XD1 - 4 : x - 2, zl = x === XG2 ? XG1 - X0 - 2 : x === XD2 ? X1 - x + 2 : x === XG1 ? XG1 + SL + 4 - zx : XD2 - 2 - zx;
      s += `<g data-k="siege:${i}:${j}" class="touche" data-etat="${etat}"><rect x="${zx}" y="${y0}" width="${zl}" height="${PAS}" fill="transparent"/>${siege(x, y0 + 3, etat)}</g>`;
    });
    s += `<g data-k="rang:${i}" class="touche"><rect x="${XG1 + SL + 4}" y="${y0}" width="${XD1 - 4 - XG1 - SL - 4}" height="${PAS}" fill="transparent"/>` +
      `<text x="${AXE}" y="${y0 + 29}" font-size="18" text-anchor="middle" font-weight="800" fill="${L}">${nom}</text></g>`;
    // v1.34 (C153) : ⊕ au bout du rang, à gauche hors du fuselage (iPad : ⊕ sous le rang) : même toucher (fenêtre du rang)
    const yc = y0 + PAS / 2;
    s += `<g data-k="rang:${i}" class="touche plus"><rect x="0" y="${y0}" width="${PLUS_L}" height="${PAS}" fill="transparent"/>` +
      `<circle cx="${PLUS_L / 2}" cy="${yc}" r="13" fill="#fff" stroke="#1d5fd1" stroke-width="2.4"/>` +
      `<path d="M${PLUS_L / 2 - 7},${yc} h14 M${PLUS_L / 2},${yc - 7} v14" stroke="#1d5fd1" stroke-width="2.6" stroke-linecap="round"/></g>`;
    const helice = d.helice === i;
    if (b > 0) {
      const t = `${kg(b)} kg`;
      s += `<g data-k="rang:${i}" class="touche masse"><rect x="${X1 + 2}" y="${y0}" width="${LARGEUR - X1 - 2}" height="${PAS}" fill="transparent"/>` +
        `<text ${cargo ? '' : `data-bagages="${b}" `}pointer-events="none" x="${X1 + 5}" y="${y0 + (helice ? 41 : 27)}" font-size="12" fill="#8a5a2b" font-weight="800">${t}</text></g>`;
    }
    if (rouge(rg.r)) s += `<rect x="${XG2 - 5}" y="${y0 + 0.5}" width="${XD2 + SL - XG2 + 10}" height="${PAS - 1}" rx="7" fill="none" stroke="#c4161c" stroke-width="4" pointer-events="none"/>`;
    g.push(s);
  });
  // Zone hélice : 2 cadres rouges pointillés et « zone hélice » à droite, hors du fuselage
  if (d.helice !== undefined && nR) {
    const y0 = yR + d.helice * PAS;
    for (const x of [XG2, XD1]) g.push(`<rect x="${x - 4}" y="${y0 + 0.5}" width="${XG1 - XG2 + SL + 8}" height="${PAS - 1}" rx="6" fill="none" stroke="#d11" stroke-width="2.2" stroke-dasharray="6 4" pointer-events="none"/>`);
    g.push(`<text class="helice" x="${X1 + 5}" y="${y0 + 14}" font-size="11" fill="#d11" font-weight="800" pointer-events="none">zone</text><text class="helice" x="${X1 + 5}" y="${y0 + 27}" font-size="11" fill="#d11" font-weight="800" pointer-events="none">hélice</text>`);
  }
  y = yR + nR * PAS + (nR ? 6 : 0);

  // Palettes : l'une sous l'autre, sur la largeur de la cabine ; n° à gauche, masse au milieu
  if (d.palettes.length) {
    const hP = 50;
    d.palettes.forEach((p, i) => {
      const y0 = y + i * hP, m = val(p.cle);
      g.push(`<g data-k="palette:${p.cle}" class="touche"><rect x="${XG2}" y="${y0 + 3}" width="${XD2 + SL - XG2}" height="${hP - 6}" rx="6" fill="${m ? '#efe2d2' : '#fff'}" stroke="${m ? '#8a5a2b' : '#9aa5b2'}" stroke-width="2"/>` +
        `<text class="pal-n" x="${XG2 + 24}" y="${y0 + 32}" font-size="20" text-anchor="middle" font-weight="800" fill="${L}">${p.n}</text>` +
        (m ? `<text class="pal-m" data-masse="${Math.round(m)}" x="${AXE + 12}" y="${y0 + 32}" font-size="20" text-anchor="middle" font-weight="800" fill="${L}">${kg(m)}<tspan font-size="13" font-weight="700"> kg</tspan></text>` : '') +
        (rouge(p.r) ? `<rect x="${XG2 - 4}" y="${y0 - 1}" width="${XD2 + SL - XG2 + 8}" height="${hP + 2}" rx="8" fill="none" stroke="#c4161c" stroke-width="4"/>` : '') + '</g>');
    });
    y += d.palettes.length * hP + 6;
  }

  // Soute à retardant (ABE)
  if (d.retardant) {
    const m = val(d.retardant.cle), h = 190;
    g.push(`<g data-k="retardant" class="touche"><rect x="${XG2 + 6}" y="${y + 6}" width="${XD2 + SL - XG2 - 12}" height="${h}" rx="6" fill="${m ? '#e6f0fb' : '#fff'}" stroke="${L}" stroke-width="4"/>` +
      `<text x="${AXE}" y="${y + h / 2 - 8}" font-size="17" text-anchor="middle" font-weight="800" fill="${L}">SOUTE À RETARDANT</text>` +
      `<text x="${AXE}" y="${y + h / 2 + 12}" font-size="17" text-anchor="middle" font-weight="800" fill="${L}">OU EAU</text>` +
      `<text x="${AXE}" y="${y + h / 2 + 42}" font-size="24" text-anchor="middle" font-weight="800" fill="#1d5fd1">${kg(m)} kg</text>` +
      (rouge(d.retardant.r) ? `<rect x="${XG2 + 1}" y="${y + 1}" width="${XD2 + SL - XG2 - 2}" height="${h + 10}" rx="8" fill="none" stroke="#c4161c" stroke-width="4"/>` : '') + '</g>');
    y += h + 16;
  }

  // PSC Arr. : dans l'allée, dos à la cloison de CPT 3
  for (const s of d.stewards.filter(x => x.pos === 'arr')) {
    const occ = val(s.cle) > 0;
    g.push(`<g data-k="steward:${s.cle}" class="touche"><rect x="${XG1}" y="${y}" width="${XD1 + SL - XG1}" height="${SH + 6}" fill="transparent"/>${siege(AXE - SL / 2, y + 2, occ ? 'S' : 'v')}` +
      `<text x="${AXE + SL / 2 + 8}" y="${y + 26}" font-size="11" font-weight="700" fill="#0f8a7a">${nomPSC(s)}</text></g>`);
    y += SH + 8;
  }

  // Soutes arrière : CPT 3 (rectangle) puis CPT 4 (se rétrécit vers la queue)
  const yC = y + 4;
  const c3 = so('cpt3'), c4 = so('cpt4'), lest = c ? c.H9 : 0;
  g.push(`<line x1="${X0}" y1="${yC}" x2="${X1}" y2="${yC}" stroke="${L}" stroke-width="2.5"/><line x1="${X0}" y1="${yC + 5}" x2="${X1}" y2="${yC + 5}" stroke="${L}" stroke-width="1.2"/>`);
  const h3 = c3.sous ? 74 : 62;
  g.push(boite('soute:cpt3', XG2 + 8, yC + 12, XD2 + SL - XG2 - 16, h3, 'CPT 3', kg(masseSoute(c3)) + KG, c3.sous, rougeSoute(c3), 17));
  const y4 = yC + 12 + h3 + 8, h4 = c4.sous ? 112 : 100;
  const t4 = `M${XG2 + 14},${y4} L${XD2 + SL - 14},${y4} L${XD2 - 14},${y4 + h4} L${XG1 + 14},${y4 + h4} Z`;
  g.push(`<g data-k="soute:cpt4" class="touche"><path d="${t4}" fill="#fff7b3" stroke="#d8c96a" stroke-width="1.5"/>` +
    `<text x="${AXE}" y="${y4 + 30}" font-size="17" text-anchor="middle" fill="#1d3fa8" font-weight="800">CPT 4</text>` +
    `<text x="${AXE}" y="${y4 + 50}" font-size="14" text-anchor="middle" font-weight="800">${kg(masseSoute(c4))}${KG}</text>` +
    `<text x="${AXE}" y="${y4 + 67}" font-size="11" text-anchor="middle" fill="#56657a" font-weight="700">dont lest ${kg(lest)}</text>` +
    (c4.sous ? `<text x="${AXE}" y="${y4 + 82}" font-size="11" text-anchor="middle" fill="#56657a">${c4.sous}</text>` : '') +
    (rougeSoute(c4) ? `<path${rougeSoute(c4) === 'cl' ? ' class="alerte-dessin"' : ''} d="M${XG2 + 9},${y4 - 4} L${XD2 + SL - 9},${y4 - 4} L${XD2 - 11},${y4 + h4 + 4} L${XG1 + 11},${y4 + h4 + 4} Z" fill="none" stroke="#c4161c" stroke-width="4"/>` : '') + '</g>');
  const fin = y4 + h4 + 14, HAUT = fin + 10;

  // Fuselage (dessiné en premier) : nez arrondi, côtés droits, queue qui se rétrécit après CPT 3
  const q = yC + 12 + h3 + 4;
  // v1.34 (C150) : nez pointu (dessin du tableur / de l'iPad tourné) : pare-brise (trait fin), chevron épais puis chevron fin
  // du cockpit, double cloison cockpit / cabine
  const fus = `<g fill="none" stroke="${L}" stroke-width="2.5" stroke-linejoin="round">` +
    `<path d="M${X0},${CK} C${X0},150 ${T(-75)},50 ${AXE},6 C${T(75)},50 ${X1},150 ${X1},${CK} L${X1},${q} L${XD2 + 6},${fin} L${XG1 - 6},${fin} L${X0},${q} Z" fill="#fff"/>` +
    `<path d="M${T(-104)},146 Q${T(-70)},80 ${AXE},50 Q${T(70)},80 ${T(104)},146" stroke="#555" stroke-width="1.3"/>` +
    `<polyline points="${T(-124)},238 ${T(-104)},178 ${AXE},134 ${T(104)},178 ${T(124)},238"/>` +
    `<polyline points="${T(-96)},242 ${T(-88)},194 ${AXE},158 ${T(88)},194 ${T(96)},242" stroke="#555" stroke-width="1.3"/>` +
    `<line x1="${X0 + 1}" y1="${CK - 6}" x2="${X1 - 1}" y2="${CK - 6}" stroke-width="2"/><line x1="${X0 + 1}" y1="${CK}" x2="${X1 - 1}" y2="${CK}" stroke-width="1.3"/></g>`;
  return `<svg viewBox="0 0 ${LARGEUR} ${HAUT}" class="cabine cabine-tel" xmlns="http://www.w3.org/2000/svg" font-family="-apple-system,Helvetica,Arial">${fus}${g.join('')}</svg>`;
}
