// Dessin vectoriel de la cabine sur l'écran principal (maquette v20), pour chaque version.
// Chaque élément touchable porte data-k : "rang:i", "siege:i:j" (v1.7), "co", "steward:<case>", "soute:<id>", "palette:<case>", "retardant".
import { DEF } from './etat.js';

const L = '#2b3440';
const COUL = { v: '#fff', A: '#1d5fd1', E: '#e07b00', B: '#8a5a2b', S: '#0f8a7a', N: '#2b3440' };
const kg = n => Math.round(n).toLocaleString('fr-FR').replace(/ | /g, ' ');
// « kg » plus petit et gris après le nombre (cases de saisie de masse)
const KG = '<tspan font-size="0.72em" font-weight="600" fill="#7a8696"> kg</tspan>';

function siege(cx, cy, etat, dosAvant = false) {
  const x = cx - 22, y = cy - 16, f = COUL[etat];
  let s = `<g stroke="${L}" stroke-width="2.5" stroke-linejoin="round"><rect x="${x}" y="${y}" width="44" height="32" rx="6" fill="${f}"/>` +
    `<rect x="${dosAvant ? x : x + 34}" y="${y - 1}" width="10" height="34" rx="4" fill="${f}"/>` +
    `<line x1="${x + 3}" y1="${y + 6}" x2="${x + 33}" y2="${y + 6}" stroke-width="1.5"/><line x1="${x + 3}" y1="${y + 26}" x2="${x + 33}" y2="${y + 26}" stroke-width="1.5"/></g>`;
  if (etat === 'B') s += `<g fill="none" stroke="#fff" stroke-width="2.5"><rect x="${cx - 17}" y="${cy - 7}" width="26" height="17" rx="3"/><path d="M${cx - 9},${cy - 7} v-4 h10 v4"/></g>`;
  else if (etat !== 'v' && etat !== 'N') s += `<text x="${dosAvant ? cx + 4 : cx - 4}" y="${cy + 9}" font-size="24" text-anchor="middle" fill="#fff" font-weight="800">${etat}</text>`;
  return s;
}

/** Petit siège seul (fenêtre du siège, v1.7). */
export const siegeMini = etat => `<svg viewBox="5 5 50 38" width="44" height="33" aria-hidden="true">${siege(30, 24, etat)}</svg>`;

// v1.9 (C42) : cabine plus haute (largeur réelle) : le dessin de la v1.8 est étiré en hauteur autour de l'axe (y = 140)
// de K = 248 / 220 (+12,7 %), traits et sièges gardant leur taille ; un espace sépare les 2 sièges collés de chaque côté.
const K = 248 / 220;
const r1 = v => Math.round(v * 10) / 10;
const Y = y => r1(140 + (y - 140) * K);            // position étirée
const H = h => r1(h * K);                           // hauteur étirée
const P = d => d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, x, y) => `${x},${Y(Number(y))}`); // tracé étiré
const FH = Y(30), FB = Y(250);                      // haut et bas du fuselage (16 et 264)

function fuselage() {
  const ligne = (x, l) => `<line x1="${x}" y1="${FH}" x2="${x}" y2="${FB}"${l ? ` stroke-width="${l}"` : ''}/>`;
  return `<g fill="none" stroke="${L}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
<path d="${P('M290,30 L1930,30 C2010,34 2070,50 2095,80 C2112,110 2112,170 2095,200 C2070,230 2010,246 1930,250 L290,250 C190,250 70,215 12,140 C70,65 190,30 290,30 Z')}" fill="#fff"/>
${ligne(290)}${ligne(300, 1.5)}
<path d="${P('M270,48 L205,62 L150,140 L205,218 L270,232')}"/><path d="${P('M285,60 L225,72 L180,140 L225,208 L285,220')}" stroke-width="1.5"/>
<path d="${P('M60,140 C90,100 130,75 170,64')}" stroke-width="1.5"/><path d="${P('M60,140 C90,180 130,205 170,216')}" stroke-width="1.5"/>
${ligne(1795)}${ligne(1805, 1.5)}
<path d="${P('M1810,48 L1930,48 L1930,232 L1810,232')}" stroke-width="1.5"/><path d="${P('M1930,62 L2050,88 L2050,192 L1930,218')}" stroke-width="1.5"/></g>`;
}

const rougeCadre = (rouge, x, y, l, h, rx = 6) => (rouge ? `<rect x="${x - 4}" y="${y - 4}" width="${l + 8}" height="${h + 8}" rx="${rx}" fill="none" stroke="#c4161c" stroke-width="5"/>` : '');

function boiteSoute(s, x, y, l, h, titre, valeur, sous, rouge, t1 = 22, t2 = 22) {
  return `<g data-k="soute:${s.id}" class="touche"><rect x="${x}" y="${y}" width="${l}" height="${h}" rx="4" fill="#fff7b3" stroke="#d8c96a" stroke-width="2"/>` +
    `<text x="${x + l / 2}" y="${y + h / 2 - (sous ? 10 : 2)}" font-size="${t1}" text-anchor="middle" fill="#1d3fa8" font-weight="800">${titre}</text>` +
    `<text x="${x + l / 2}" y="${y + h / 2 + t2 - (sous ? 8 : 0)}" font-size="${t2}" text-anchor="middle" font-weight="800" fill="${L}">${valeur}</text>` +
    (sous ? `<text x="${x + l / 2}" y="${y + h / 2 + t2 + 16}" font-size="16" text-anchor="middle" fill="#56657a" font-weight="700">${sous}</text>` : '') +
    rougeCadre(rouge, x, y, l, h) + '</g>';
}

// Hauteur du dessin (v1.7) : « zone hélice » au-dessus du fuselage, cercles « + » sous les rangs.
// v1.8 : cadré sur le fuselage (bord à bord) ; v1.9 : plus haut (cabine étirée, « zone hélice » et « + » suivent)
export const VUE = '9 -4 2102 334';
const R_PLUS = 28, Y_PLUS = FB + 6 + R_PLUS;        // cercles « + » : 6 unités sous le fuselage (298)
// sièges des rangs (centres) : 2 paires, un espace visible de 7,5 unités (≈ 3,8 points, traits compris) entre les 2 sièges de chaque paire
const YS4 = [50, 94, 186, 230], YS2 = [186, 230], YS1 = [230];
const ALLEE = (YS4[1] + 17 + YS4[2] - 17) / 2;     // milieu de l'allée (140)
// v1.10 (C48) : à l'écran, « PSC Avt. » / « PSC Arr. » (les noms du tableur restent pour l'impression)
const nomPSC = s => (s.pos === 'arr' ? 'PSC Arr.' : 'PSC Avt.');

/**
 * SVG de la cabine. v : version, ch : charges (cases), c : résultat du moteur, rouges : cases rouges.
 * sieges(rang) : état de chaque siège du rang ('', 'A', 'E' ou kg d'un bagage posé sur le siège) et cargo (v1.7).
 */
export function svgCabine(v, ch, c, rouges, sieges) {
  const d = DEF[v];
  const g = [`<svg viewBox="${VUE}" class="cabine" xmlns="http://www.w3.org/2000/svg" font-family="-apple-system,Helvetica,Arial">`, fuselage()];
  const val = k => Number(ch[k]) || 0;
  const rouge = r => r && ['O', 'P', 'Q', 'S'].some(col => rouges.has(col + r));
  const so = id => d.soutes.find(s => s.id === id);
  const masseSoute = s => (c ? c['S' + s.r] : (s.base || 0) + val(s.cle));

  // CO (v1.7) : siège dessiné au centre du cockpit, tourné vers l'avant, libellé « CO » dessous ; toucher : vide → adulte → enfant
  const co = val(d.co.A) ? 'A' : val(d.co.E) ? 'E' : 'v';
  g.push(`<g data-k="co" class="touche" data-etat="${co}"><rect x="186" y="${Y(66)}" width="102" height="${H(148)}" fill="transparent"/>${siege(245, 136, co)}` +
    `<text x="245" y="${Y(180)}" font-size="19" text-anchor="middle" font-weight="800" fill="#1d3fa8">CO</text>${rougeCadre(rouge(d.co.A.slice(1)), 221, 117, 48, 38)}</g>`);

  // Penderie (P) : 30 kg + saisie
  const pend = so('pend');
  // v1.10 (C47) : penderie plus grande, en bas entre la cloison du cockpit et le siège PSC Avt. ; toute la case se touche
  const PX = 312, PY = 160, PL = 78, PH = 98, pc = PX + PL / 2;
  g.push(`<g data-k="soute:pend" class="touche"><rect x="${PX}" y="${PY}" width="${PL}" height="${PH}" rx="4" fill="#fff7b3" stroke="#d8c96a" stroke-width="2"/>` +
    `<text x="${pc}" y="${PY + 36}" font-size="30" text-anchor="middle" fill="#1d3fa8" font-weight="800">P</text>` +
    `<text x="${pc}" y="${PY + 65}" font-size="22" text-anchor="middle" font-weight="800">${kg(masseSoute(pend))}<tspan x="${pc}" dy="19" font-size="15" font-weight="600" fill="#7a8696">kg</tspan></text>${rougeCadre(rouge(pend.r), PX, PY, PL, PH)}</g>`);

  // Stewards
  for (const s of d.stewards) {
    const occ = val(s.cle) > 0;
    if (s.pos === 'av') {
      g.push(`<g data-k="steward:${s.cle}" class="touche"><rect x="394" y="${Y(160)}" width="84" height="${H(92)}" fill="transparent"/>${siege(430, Y(200), occ ? 'S' : 'v', true)}` +
        `<text x="430" y="${Y(244)}" font-size="15" text-anchor="middle" font-weight="700" fill="#0f8a7a">${nomPSC(s)}</text></g>`);
    } else {
      g.push(`<g data-k="steward:${s.cle}" class="touche"><rect x="1680" y="${Y(31)}" width="114" height="${H(218)}" fill="transparent"/>${siege(1770, 140, occ ? 'S' : 'v')}` +
        `<text x="1745" y="${Y(112)}" font-size="15" text-anchor="middle" font-weight="700" fill="#0f8a7a">${nomPSC(s)}</text></g>`);
    }
  }

  // Soutes avant (CPT1/Galley, CPT2)
  // v1.10 (C47) : plus hautes et plus larges, dans la place libre entre la cloison du cockpit et le rang 3 (toutes versions)
  const av = d.soutes.filter(s => ['galley', 'cpt1', 'cpt2'].includes(s.id));
  // bord droit : 14 avant le 1er siège du haut (rang à 4 sièges) ; versions sans rangs : avant les palettes (x 520)
  const xR0 = v === 'Pax' || v === 'Pax +Tank' ? 640 : 560, i4 = d.rangs.findIndex(r => r.sieges === 4);
  const AX1 = i4 >= 0 ? xR0 + i4 * 67 - 22 - 14 : 506;
  const AX0 = 312, AY = 24, AH = 92, AE = 6, AL = (AX1 - AX0 - AE * (av.length - 1)) / Math.max(1, av.length);
  av.forEach((s, i) => {
    const nom = (c && s.nomCase && typeof c[s.nomCase] === 'string' ? c[s.nomCase] : s.nom).replace(/^GALLEY$/i, 'Galley');
    g.push(boiteSoute(s, AX0 + i * (AL + AE), AY, AL, AH, nom, kg(masseSoute(s)) + KG, null, rouge(s.r), Math.min(24, (AL - 10) / (nom.length * 0.64)), 26));
  });

  // Soutes arrière
  const c3 = so('cpt3'), c4 = so('cpt4');
  g.push(boiteSoute(c3, 1812, Y(50), 116, H(180), 'CPT 3', kg(masseSoute(c3)) + KG, c3.sous, rouge(c3.r), 30, 24));
  const lest = c ? c.H9 : 0;
  g.push(`<g data-k="soute:cpt4" class="touche"><path d="${P('M1932,64 L2048,90 L2048,190 L1932,216 Z')}" fill="#fff7b3" stroke="#d8c96a" stroke-width="2"/>` +
    `<text x="1990" y="${Y(124)}" font-size="28" text-anchor="middle" fill="#1d3fa8" font-weight="800">CPT 4</text>` +
    `<text x="1990" y="${Y(154)}" font-size="22" text-anchor="middle" font-weight="700">${kg(masseSoute(c4))}${KG}</text>` +
    `<text x="1990" y="${Y(178)}" font-size="15" text-anchor="middle" fill="#56657a" font-weight="700">dont lest ${kg(lest)}</text>` +
    (c4.sous ? `<text x="1990" y="${Y(198)}" font-size="14" text-anchor="middle" fill="#56657a">${c4.sous}</text>` : '') +
    (rouge(c4.r) ? `<path d="${P('M1928,58 L2052,86 L2052,194 L1928,222 Z')}" fill="none" stroke="#c4161c" stroke-width="5"/>` : '') + '</g>');

  // Rangs de sièges
  const nR = d.rangs.length;
  const x0 = v === 'Pax' || v === 'Pax +Tank' ? 640 : 560, pas = 67;
  // v1.10 (C49) : « RANG » et n° centrés dans l'allée (milieu y = 140, entre le bas des sièges du haut et le haut de ceux
  // du bas) ; avec des kg sous le n°, l'ensemble n° + kg est centré. Hauteur des chiffres ≈ 0,71 × taille.
  if (nR) g.push(`<text x="${x0 - 65}" y="${ALLEE + 0.71 * 20 / 2}" font-size="20" text-anchor="middle" font-weight="700" fill="#56657a">RANG</text>`);
  d.rangs.forEach((rg, i) => {
    const cx = x0 + i * pas;
    const a = val(rg.A), e = val(rg.E), b = val(rg.B);
    const ys = rg.sieges === 4 ? YS4 : rg.sieges === 2 ? YS2 : YS1;
    const nom = c && c['I' + rg.r] !== undefined ? c['I' + rg.r] : i + 1;
    // place de chaque siège (v1.7) ; sans détail : adultes, puis enfants
    const st = sieges ? sieges(rg) : { arr: ys.map((_, j) => (j < a ? 'A' : j < a + e ? 'E' : '')), cargo: b > 0 && !a && !e };
    const cargo = st.cargo; // kg sans passager : rang CARGO ; avec passagers : leurs bagages
    // chaque siège se touche seul ; le n° du rang et le « + » ouvrent la fenêtre du rang
    let s = '';
    // v1.8 : zone de toucher = toute la case du siège (largeur entre deux rangs, hauteur jusqu'au siège voisin,
    // jusqu'au bord du dessin côté hublot) ; le n° du rang garde une bande au milieu (le « + » ouvre aussi le rang)
    const HAUT = -4, BAS = FB + 2, N1 = 125, N2 = 150; // bords du dessin, bande du n° de rang
    ys.forEach((cy, j) => {
      const x = st.arr[j], etat = cargo || typeof x === 'number' ? 'B' : x || 'v';
      const av = ys[j - 1], ap = ys[j + 1], dessus = cy < 140;
      const y1 = av === undefined ? (dessus ? HAUT : N2) : (av < 140) !== dessus ? N2 : (av + cy) / 2;
      const y2 = ap === undefined ? (dessus ? N1 : BAS) : (ap < 140) !== dessus ? N1 : (ap + cy) / 2;
      s += `<g data-k="siege:${i}:${j}" class="touche" data-etat="${etat}"><rect x="${cx - pas / 2}" y="${y1}" width="${pas}" height="${y2 - y1}" fill="transparent"/>${siege(cx, cy, etat)}</g>`;
    });
    s += `<g data-k="rang:${i}" class="touche"><rect x="${cx - pas / 2}" y="${N1}" width="${pas}" height="${N2 - N1}" fill="transparent"/>`;
    const avecKg = b > 0, yN = avecKg ? ALLEE - 16 + 17 : ALLEE + 0.71 * 24 / 2, yK = yN + 4 + 11.5; // n° seul, ou n° + kg
    s += `<text x="${cx}" y="${r1(yN)}" font-size="24" text-anchor="middle" font-weight="800" fill="${L}">${nom}</text>`;
    if (cargo) s += `<text pointer-events="none" x="${cx}" y="${r1(yK)}" font-size="${kg(b).length > 3 ? 14 : 17}" text-anchor="middle" fill="#8a5a2b" font-weight="800">${kg(b)} kg</text>`;
    else if (b > 0) {
      // bagages des passagers : petite valise marron + poids
      const t = `${kg(b)} kg`, fs = t.length > 5 ? 12 : 14, l = 14 + 3 + t.length * fs * 0.58, x = cx - l / 2, yv = r1(yK - 11);
      s += `<g data-bagages="${b}" pointer-events="none"><rect x="${x}" y="${yv}" width="14" height="11" rx="2" fill="#8a5a2b"/><path d="M${x + 4},${yv} v-3 h6 v3" fill="none" stroke="#8a5a2b" stroke-width="1.8"/>` +
        `<text x="${x + 17}" y="${r1(yK)}" font-size="${fs}" fill="#8a5a2b" font-weight="800">${t}</text></g>`;
    }
    s += '</g>';
    // « + » sous le fuselage, aligné sur le rang
    s += `<g data-k="rang:${i}" class="touche plus"><rect x="${cx - pas / 2}" y="${BAS}" width="${pas}" height="${330 - BAS}" fill="transparent"/>` +
      `<circle cx="${cx}" cy="${Y_PLUS}" r="${R_PLUS}" fill="#fff" stroke="#1d5fd1" stroke-width="3"/>` +
      `<path d="M${cx - 13},${Y_PLUS} h26 M${cx},${Y_PLUS - 13} v26" stroke="#1d5fd1" stroke-width="4" stroke-linecap="round"/></g>`;
    if (rouge(rg.r)) s += `<rect x="${cx - 31}" y="${YS4[0] - 26}" width="62" height="${YS4[3] - YS4[0] + 52}" rx="8" fill="none" stroke="#c4161c" stroke-width="5" pointer-events="none"/>`;
    g.push(s);
  });
  // Zone hélice (affichage seulement)
  if (d.helice !== undefined) {
    const cx = x0 + d.helice * pas;
    for (const y0 of [YS4[0] - 22, YS4[2] - 22]) g.push(`<rect x="${cx - 33}" y="${y0}" width="66" height="${YS4[1] - YS4[0] + 43}" rx="8" fill="none" stroke="#d11" stroke-width="3" stroke-dasharray="9 6" pointer-events="none"/>`);
    g.push(`<text x="${cx}" y="${FH - 5}" font-size="17" text-anchor="middle" fill="#d11" font-weight="800" pointer-events="none">zone hélice</text>`);
  }

  // Palettes
  if (d.palettes.length) {
    const debut = nR ? x0 + nR * pas + 10 : 520, fin = 1785;
    const l = (fin - debut) / d.palettes.length;
    d.palettes.forEach((p, i) => {
      const x = debut + i * l, m = val(p.cle);
      g.push(`<g data-k="palette:${p.cle}" class="touche"><rect x="${x + 3}" y="${Y(58)}" width="${l - 6}" height="${H(164)}" rx="6" fill="${m ? '#efe2d2' : '#fff'}" stroke="${m ? '#8a5a2b' : '#9aa5b2'}" stroke-width="2.5"/>` +
        `<text x="${x + l / 2}" y="${Y(l < 110 ? 120 : 125)}" font-size="${l < 110 ? 32 : 40}" text-anchor="middle" font-weight="800" fill="${L}">${p.n}</text>` +
        `<text x="${x + l / 2}" y="${Y(175)}" font-size="${l < 110 ? 18 : 22}" text-anchor="middle" font-weight="800" fill="#8a5a2b">${m ? kg(m) : ''}</text>` +
        `<text x="${x + l / 2}" y="${Y(198)}" font-size="15" text-anchor="middle" fill="#7a8696">${m ? 'kg' : ''}</text>` +
        (rouge(p.r) ? `<rect x="${x}" y="${Y(54)}" width="${l}" height="${H(172)}" rx="8" fill="none" stroke="#c4161c" stroke-width="5"/>` : '') + '</g>');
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
