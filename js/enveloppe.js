// Enveloppe de centrage : lue dans le graphique du tableur de la version (mêmes points que l'impression).
// Contrôle « dans l'enveloppe » (ajout de l'appli, absent du tableur) et petit graphique de l'écran.
import { FEUILLES, GRAPHIQUES } from './modele-impression.js';

function graphiqueVersion(v) {
  const g = FEUILLES[v].dessins.filter(d => d.type === 'graphique').sort((a, b) => a.z - b.z);
  return GRAPHIQUES[g[g.length - 1].objet];
}
function lireRef(ref, lire, v) {
  const i = ref.indexOf('!');
  const f = ref.slice(0, i), a = ref.slice(i + 1);
  return f === v ? lire(a) : lire.ref(f, a);
}
const nombre = x => typeof x === 'number' && Number.isFinite(x);

/** Polygone, lignes de masses max et points (D/L, ATT, sans carburant) de la version. */
export function enveloppe(v, lire) {
  const gr = graphiqueVersion(v);
  const series = gr.series.map(se => se.y.map((ry, i) => (se.x[i] ? { x: lireRef(se.x[i], lire, v), y: lireRef(ry, lire, v) } : null))
    .filter(p => p && nombre(p.x) && nombre(p.y)));
  const iPoly = gr.series.findIndex(se => (se.coulTrait || '').toLowerCase() === '#ff0000');
  const lignes = gr.series.map((se, i) => ({ se, pts: series[i] })).filter(o => o.se.tirets && o.pts.length)
    .map(o => ({ masse: o.pts[0].y, coul: o.se.coulTrait }));
  const pt = i => series[i][0] || null;
  return {
    axes: gr.axes, poly: series[iPoly], lignes,
    dl: pt(0), att: pt(1), zfw: pt(gr.series.length - 1),
  };
}

/** Limites avant / arrière de l'enveloppe à une masse donnée (null si la masse est au-dessus). */
function limites(poly, y) {
  const xs = [];
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i], b = poly[i + 1];
    if ((y - a.y) * (y - b.y) <= 0 && a.y !== b.y) xs.push(a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y));
    else if (a.y === b.y && a.y === y) xs.push(a.x, b.x);
  }
  if (!xs.length) return null;
  return { avant: Math.min(...xs), arriere: Math.max(...xs) };
}
// 2 décimales, ou 3 si l'arrondi à 2 tomberait sur la limite (évite « 13,80 % trop avant, limite 13,8 % »)
const f2 = (x, lim) => x.toFixed(Math.abs(Math.round(x * 100) / 100 - lim) < 1e-9 ? 3 : 2).replace('.', ',');
const f1 = x => (Math.round(x * 100) / 100).toString().replace('.', ',');

/** Liste des sorties d'enveloppe (vide si tout est dedans). */
export function controleEnveloppe(env) {
  const out = [];
  const ymin = Math.min(...env.poly.map(p => p.y)), ymax = Math.max(...env.poly.map(p => p.y));
  for (const [nom, p] of [['Décollage', env.dl], ['Atterrissage', env.att], ['Sans Carburant', env.zfw]]) { // v1.25 (C129) : « Sans Carburant » à l'écran
    if (!p) continue;
    if (p.y > ymax) { out.push(`${nom} : masse ${Math.round(p.y)} kg au-dessus de l'enveloppe (${Math.round(ymax)} kg)`); continue; }
    if (p.y < ymin) { out.push(`${nom} : masse ${Math.round(p.y)} kg sous le bas du graphique`); continue; }
    const l = limites(env.poly, p.y);
    if (!l) continue;
    if (p.x < l.avant - 1e-9) out.push(`${nom} : centrage ${f2(p.x, l.avant)} % trop avant (limite avant ${f1(l.avant)} %)`);
    else if (p.x > l.arriere + 1e-9) out.push(`${nom} : centrage ${f2(p.x, l.arriere)} % trop arrière (limite arrière ${f1(l.arriere)} %)`);
  }
  return out;
}

/** Petit graphique de l'écran (maquette v20). */
export function svgEnveloppe(env) {
  const W = 400, H = 300, X0 = 44, Y0 = 10, PW = 346, PH = 260;
  const ax = env.axes.x, ay = env.axes.y;
  const px = x => X0 + (x - ax.min) / (ax.max - ax.min) * PW;
  const py = y => Y0 + PH - (y - ay.min) / (ay.max - ay.min) * PH;
  const s = [`<svg viewBox="0 0 ${W} ${H}" class="graphe" xmlns="http://www.w3.org/2000/svg" font-family="-apple-system,Helvetica,Arial">`,
    `<defs><clipPath id="zone"><rect x="${X0}" y="${Y0}" width="${PW}" height="${PH}"/></clipPath></defs>`,
    `<rect x="${X0}" y="${Y0}" width="${PW}" height="${PH}" fill="#e6e9ee"/>`];
  for (let y = ay.min; y <= ay.max; y += 2000) {
    s.push(`<line x1="${X0}" y1="${py(y)}" x2="${X0 + PW}" y2="${py(y)}" stroke="#fff"/>`);
    if ((y - ay.min) % 6000 === 0) s.push(`<text x="${X0 - 4}" y="${py(y) + 4}" font-size="10" fill="#56657a" text-anchor="end">${y}</text>`);
  }
  const pasX = ax.max - ax.min > 12 ? 4 : 2;
  for (let x = ax.min; x <= ax.max + 1e-9; x += pasX) s.push(`<text x="${px(x)}" y="${H - 16}" font-size="10" fill="#56657a" text-anchor="middle">${x}</text>`);
  s.push(`<text x="${X0 + PW / 2}" y="${H - 3}" font-size="10" fill="#56657a" text-anchor="middle">% MAC</text>`);
  s.push(`<g clip-path="url(#zone)">`);
  for (const l of env.lignes) s.push(`<line x1="${X0}" y1="${py(l.masse)}" x2="${X0 + PW}" y2="${py(l.masse)}" stroke="${l.coul}" stroke-dasharray="6 3" stroke-width="1.3"/>`);
  if (env.poly) s.push(`<polyline points="${env.poly.map(p => `${px(p.x).toFixed(1)},${py(p.y).toFixed(1)}`).join(' ')}" fill="none" stroke="#d11" stroke-width="2"/>`);
  // symboles, puis étiquettes écartées verticalement pour ne pas se chevaucher
  const marques = [];
  if (env.dl) marques.push({ p: env.dl, t: 'D/L', coul: '#2a8a4a', sym: (x, y) => `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" fill="#000080"/>` });
  if (env.att) marques.push({ p: env.att, t: 'ATT', coul: '#0066cc', sym: (x, y) => `<circle cx="${x}" cy="${y}" r="5" fill="#0066cc"/>` });
  if (env.zfw) marques.push({ p: env.zfw, t: 'ZFW', coul: '#5a5ad0', sym: (x, y) => `<polygon points="${x},${y - 6} ${x + 6},${y + 5} ${x - 6},${y + 5}" fill="#8b8bf0"/>` });
  // v1.20 (C108) : un point hors des axes n'est plus caché : il est posé au bord du cadre, du côté où il sort, avec
  // une flèche et sa valeur en rouge (% MAC s'il sort à gauche / à droite, kg s'il sort en haut / en bas).
  const dedans = m => m.p.x >= ax.min && m.p.x <= ax.max && m.p.y >= ay.min && m.p.y <= ay.max;
  const pts = [];
  // v1.21 (C120) : étiquettes toujours entières : à droite du point, ou à GAUCHE s'il n'y a pas la place à droite ;
  // gardées dans le cadre en haut et en bas ; écartées de 13 unités pour ne jamais se recouvrir (hors du clip : jamais coupées)
  const etiq = marques.filter(dedans).map(m => {
    const x = px(m.p.x), texte = `${m.t} ${Math.round(m.p.y)}`, l = texte.length * 6.7;
    const droite = x + 10 + l <= X0 + PW - 2;
    return { ...m, x, y: py(m.p.y), texte, l, droite, ly: py(m.p.y) + 4 };
  }).sort((a, b) => a.ly - b.ly);
  const H1 = 13, haut = Y0 + 11, bas = Y0 + PH - 3;
  for (let i = 0; i < etiq.length; i++) etiq[i].ly = Math.max(etiq[i].ly, haut, i ? etiq[i - 1].ly + H1 : -Infinity);
  for (let i = etiq.length - 1; i >= 0; i--) etiq[i].ly = Math.min(etiq[i].ly, i < etiq.length - 1 ? etiq[i + 1].ly - H1 : bas);
  for (const m of etiq) pts.push(m.sym(m.x, m.y));
  s.push(...pts, '</g>');
  for (const m of etiq) s.push(`<text class="etiq-pt" data-point="${m.t}" x="${m.droite ? m.x + 10 : Math.max(X0 + 2 + m.l, m.x - 10)}" y="${m.ly}" font-size="11" fill="${m.coul}" font-weight="700"${m.droite ? '' : ' text-anchor="end"'}>${m.texte}</text>`);
  s.push(...horsAxes(marques.filter(m => !dedans(m)), { ax, ay, px, py, X0, Y0, PW, PH }));
  s.push('</svg>');
  return s.join('');
}

const pctTxt = x => (Math.round(x * 10) / 10).toFixed(1).replace('.', ',') + ' %';
const kgTxt = y => Math.round(y).toLocaleString('fr-FR').replace(/\s/g, '\u202f') + ' kg';
/** Étiquettes rouges des points hors axes, posées au bord du cadre (sans se chevaucher). */
function horsAxes(liste, { ax, ay, px, py, X0, Y0, PW, PH }) {
  const R = '#c4161c', out = [], H = 17, places = [];
  for (const m of liste) {
    const g = m.p.x < ax.min, d = m.p.x > ax.max, h = m.p.y > ay.max, b = m.p.y < ay.min;
    const x = Math.min(X0 + PW - 2, Math.max(X0 + 2, px(m.p.x))), y = Math.min(Y0 + PH - 2, Math.max(Y0 + 2, py(m.p.y)));
    const fl = d ? '▶' : g ? '◀' : h ? '▲' : '▼';
    const val = [g || d ? pctTxt(m.p.x) : null, h || b ? kgTxt(m.p.y) : null].filter(Boolean).join(' · ');
    const texte = d ? `${m.t} ${val} ${fl}` : `${fl} ${m.t} ${val}`;
    const larg = Math.round(texte.length * 6.6 + 12);
    // boîte collée au bord : à droite si le point sort à droite, à gauche s'il sort à gauche, sinon centrée sur le point
    let bx = d ? X0 + PW - larg - 2 : g ? X0 + 2 : Math.min(X0 + PW - larg - 2, Math.max(X0 + 2, x - larg / 2));
    let by = h ? Y0 + 3 : b ? Y0 + PH - H - 3 : Math.min(Y0 + PH - H - 3, Math.max(Y0 + 3, y - H / 2));
    // pas de chevauchement entre étiquettes hors axes
    for (let k = 0; k < 6 && places.some(p => Math.abs(p.y - by) < H + 2 && bx < p.x + p.l && p.x < bx + larg); k++) by = by + (by > Y0 + PH / 2 ? -(H + 3) : H + 3);
    places.push({ x: bx, y: by, l: larg });
    out.push(`<g class="hors-axes" data-point="${m.t}"><rect x="${bx}" y="${by}" width="${larg}" height="${H}" rx="3" fill="#fff" stroke="${R}" stroke-width="1.3"/>`
      + `<text x="${bx + larg / 2}" y="${by + 12.5}" font-size="11" font-weight="700" fill="${R}" text-anchor="middle">${texte}</text></g>`);
  }
  return out;
}
