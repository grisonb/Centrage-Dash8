// Rendu des pages d'impression (liste d'éléments de js/impression.js) :
// - en SVG pour l'aperçu à l'écran,
// - en PDF avec pdf-lib (polices standard Helvetica, mêmes mesures que l'Arial du tableur).

const echap = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = v => Math.round(v * 100) / 100;

function cheminSVG(d) {
  return d.map(([c, ...p]) => c + p.map(n).join(' ')).join(' ');
}

/** Une page en SVG (unités : points). */
export function pageSVG(page, attrs = '', vue = null) {
  const vb = vue ? vue.map(n).join(' ') : `0 0 ${n(page.largeur)} ${n(page.hauteur)}`;
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" ${attrs}>`,
    `<rect width="100%" height="100%" fill="#fff"/>`];
  for (const e of page.elements) {
    const tr = e.trait ? ` stroke="${e.trait}" stroke-width="${n(e.ep || 0.5)}"` : '';
    const ti = e.tirets ? ` stroke-dasharray="${e.tirets.map(n).join(' ')}"` : '';
    if (e.t === 'rect') o.push(`<rect x="${n(e.x)}" y="${n(e.y)}" width="${n(e.l)}" height="${n(e.h)}" fill="${e.fond || 'none'}"${tr}${ti}/>`);
    else if (e.t === 'ligne') o.push(`<line x1="${n(e.x1)}" y1="${n(e.y1)}" x2="${n(e.x2)}" y2="${n(e.y2)}" stroke="${e.trait || '#000'}" stroke-width="${n(e.ep || 0.5)}"${ti}/>`);
    else if (e.t === 'chemin') o.push(`<path d="${cheminSVG(e.d)}" fill="${e.fond || 'none'}"${tr}${ti} stroke-linejoin="round"/>`);
    else if (e.t === 'image') o.push(`<image href="${echap(e.src)}" x="${n(e.x)}" y="${n(e.y)}" width="${n(e.l)}" height="${n(e.h)}" preserveAspectRatio="none"/>`);
    else if (e.t === 'ellipse') o.push(`<ellipse cx="${n(e.cx)}" cy="${n(e.cy)}" rx="${n(e.rx)}" ry="${n(e.ry)}" fill="${e.fond || 'none'}"${tr}/>`);
    else if (e.t === 'texte') {
      const rot = e.rot ? ` transform="rotate(${e.rot} ${n(e.x)} ${n(e.y)})"` : '';
      const anc = e.ancre === 'm' ? ' text-anchor="middle"' : '';
      o.push(`<text x="${n(e.x)}" y="${n(e.y)}"${anc} font-family="Helvetica, Arial, sans-serif" font-size="${n(e.taille)}"${e.gras ? ' font-weight="bold"' : ''}${e.ital ? ' font-style="italic"' : ''}${e.soul ? ' text-decoration="underline"' : ''} fill="${e.coul || '#000'}"${rot} xml:space="preserve">${echap(e.s)}</text>`);
    }
  }
  o.push('</svg>');
  return o.join('');
}

// ------------------------------------------------------------ PDF
function rgbHex(PDFLib, h) {
  const v = parseInt(h.slice(1), 16);
  return PDFLib.rgb(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
}
// Caractères hors de l'encodage des polices standard du PDF
const remplace = s => s.replace(/[−]/g, '-').replace(/[→]/g, '->').replace(/[^\u0000-ÿ–—‘’“”•€Œœ]/g, '?');

/** Polices et mesure des textes (identiques à l'aperçu et au PDF). */
export async function polices(PDFLib, doc) {
  const d = doc || await PDFLib.PDFDocument.create();
  const f = {
    n: await d.embedFont(PDFLib.StandardFonts.Helvetica),
    g: await d.embedFont(PDFLib.StandardFonts.HelveticaBold),
    i: await d.embedFont(PDFLib.StandardFonts.HelveticaOblique),
    gi: await d.embedFont(PDFLib.StandardFonts.HelveticaBoldOblique),
  };
  const mesure = (s, taille, gras) => (gras ? f.g : f.n).widthOfTextAtSize(remplace(String(s)), taille);
  return { f, mesure, doc: d };
}

/** Document PDF de plusieurs pages (tableaux d'éléments). */
// Lecture d'une image (dans le navigateur : fetch ; sous Node, l'appelant fournit sa fonction).
const lireImage = async src => new Uint8Array(await (await fetch(src)).arrayBuffer());

export async function documentPDF(PDFLib, pages, titre, chargerImage = lireImage) {
  const doc = await PDFLib.PDFDocument.create();
  const images = new Map(); // une seule copie de chaque image dans le PDF
  const { f } = await polices(PDFLib, doc);
  if (titre) doc.setTitle(titre);
  doc.setCreator('Centrage Dash 8');
  for (const p of pages) {
    const pg = doc.addPage([p.largeur, p.hauteur]);
    const H = p.hauteur;
    for (const e of p.elements) {
      const trait = e.trait ? { borderColor: rgbHex(PDFLib, e.trait), borderWidth: e.ep || 0.5 } : {};
      const tirets = e.tirets ? { borderDashArray: e.tirets } : {};
      if (e.t === 'image') {
        if (!images.has(e.src)) {
          const octets = await chargerImage(e.src);
          images.set(e.src, /\.png$/i.test(e.src) ? await doc.embedPng(octets) : await doc.embedJpg(octets));
        }
        pg.drawImage(images.get(e.src), { x: e.x, y: H - e.y - e.h, width: e.l, height: e.h });
      } else if (e.t === 'rect') {
        pg.drawRectangle({ x: e.x, y: H - e.y - e.h, width: e.l, height: e.h, ...(e.fond ? { color: rgbHex(PDFLib, e.fond) } : {}), ...trait, ...tirets });
      } else if (e.t === 'ligne') {
        pg.drawLine({ start: { x: e.x1, y: H - e.y1 }, end: { x: e.x2, y: H - e.y2 }, thickness: e.ep || 0.5, color: rgbHex(PDFLib, e.trait || '#000000'), ...(e.tirets ? { dashArray: e.tirets } : {}) });
      } else if (e.t === 'chemin') {
        pg.drawSvgPath(cheminSVG(e.d), { x: 0, y: H, ...(e.fond ? { color: rgbHex(PDFLib, e.fond) } : {}), ...trait, ...tirets });
      } else if (e.t === 'ellipse') {
        pg.drawEllipse({ x: e.cx, y: H - e.cy, xScale: e.rx, yScale: e.ry, ...(e.fond ? { color: rgbHex(PDFLib, e.fond) } : {}), ...trait });
      } else if (e.t === 'texte') {
        const police = e.gras ? (e.ital ? f.gi : f.g) : (e.ital ? f.i : f.n);
        const s = remplace(String(e.s));
        let x = e.x, y = H - e.y;
        if (e.ancre === 'm') {
          // texte centré : recule de la demi-largeur dans le sens d'écriture
          const w = police.widthOfTextAtSize(s, e.taille) / 2, a = -(e.rot || 0) * Math.PI / 180;
          x -= w * Math.cos(a); y -= w * Math.sin(a);
        }
        pg.drawText(s, { x, y, size: e.taille, font: police, color: rgbHex(PDFLib, e.coul || '#000000'), ...(e.rot ? { rotate: PDFLib.degrees(-e.rot) } : {}) });
        if (e.soul) {
          const w = police.widthOfTextAtSize(s, e.taille);
          pg.drawLine({ start: { x: e.x, y: H - e.y - e.taille * 0.12 }, end: { x: e.x + w, y: H - e.y - e.taille * 0.12 }, thickness: e.taille * 0.06, color: rgbHex(PDFLib, e.coul || '#000000') });
        }
      }
    }
  }
  return doc.save();
}
