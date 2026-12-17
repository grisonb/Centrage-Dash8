// Comparaison visuelle de l'impression : PDF du tableur (LibreOffice) et PDF de l'appli, page par page,
// côte à côte (tableur à gauche, appli au milieu, superposition à droite : tableur en rouge, appli en bleu).
// Usage : node outils/comparer-impression.mjs [--sans-lo]   (--sans-lo : réutilise les PDF du tableur déjà faits)
// Sorties (privées) : donnees-privees/impression/
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as PDFLib from 'pdf-lib';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { casImpression } from '../tests/cas-impression.mjs';
import { CALCULS } from '../js/moteur.js';
import { lecteurFeuille, casesRouges } from '../js/feuille.js';
import { pagesImpression } from '../js/impression.js';
import { documentPDF, polices } from '../js/rendu.js';
import { dessinImage } from '../js/dessins-avion.js';

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SORTIE = path.join(RACINE, 'donnees-privees', 'impression');
fs.mkdirSync(SORTIE, { recursive: true });
const cas = casImpression();
const seuls = process.argv.filter(a => a.startsWith('--cas=')).map(a => a.slice(6));
const liste = seuls.length ? cas.filter(k => seuls.includes(k.id)) : cas;

if (!process.argv.includes('--sans-lo')) {
  const fc = path.join(SORTIE, 'cas.json');
  fs.writeFileSync(fc, JSON.stringify(liste));
  execFileSync('node', [path.join(RACINE, 'outils', 'attendus-libreoffice.mjs'), '--pdf-tous'], {
    stdio: 'inherit', env: { ...process.env, CAS_JSON: fc, SORTIE_JSON: path.join(SORTIE, 'resultats.json') },
  });
}

async function pngs(pdf, echelle = 1.5) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(pdf), verbosity: 0, standardFontDataUrl: path.join(RACINE, 'node_modules', 'pdfjs-dist', 'standard_fonts') + '/' }).promise;
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const vue = page.getViewport({ scale: echelle });
    const cv = createCanvas(Math.ceil(vue.width), Math.ceil(vue.height));
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    await page.render({ canvasContext: ctx, viewport: vue }).promise;
    out.push(cv);
  }
  return out;
}
function superposition(a, b) {
  const l = Math.max(a.width, b.width), h = Math.max(a.height, b.height);
  const cv = createCanvas(l, h); const x = cv.getContext('2d');
  const da = a.getContext('2d').getImageData(0, 0, a.width, a.height).data;
  const db = b.getContext('2d').getImageData(0, 0, b.width, b.height).data;
  const img = x.createImageData(l, h); const d = img.data;
  let diff = 0;
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < l; xx++) {
    const i = (yy * l + xx) * 4;
    const ia = yy < a.height && xx < a.width ? (yy * a.width + xx) * 4 : -1;
    const ib = yy < b.height && xx < b.width ? (yy * b.width + xx) * 4 : -1;
    const ga = ia < 0 ? 255 : (da[ia] + da[ia + 1] + da[ia + 2]) / 3;
    const gb = ib < 0 ? 255 : (db[ib] + db[ib + 1] + db[ib + 2]) / 3;
    // tableur en rouge, appli en bleu, commun en noir
    d[i] = Math.min(255, gb); d[i + 1] = Math.min(ga, gb); d[i + 2] = Math.min(255, ga); d[i + 3] = 255;
    if (Math.abs(ga - gb) > 96) diff++;
  }
  x.putImageData(img, 0, 0);
  return { cv, part: diff / (l * h) };
}

const { mesure } = await polices(PDFLib);
const bilan = [];
for (const k of liste) {
  const c = CALCULS[k.version]({ ...k.entrees });
  const lire = lecteurFeuille(k.version, k.entrees, c, k.entrees.U4);
  const rouges = casesRouges(k.version, lire);
  const pages = pagesImpression(k.version, lire, rouges, mesure, dessinImage);
  const pdf = await documentPDF(PDFLib, pages, `Centrage ${k.id}`, src => fs.readFileSync(path.join(RACINE, src)));
  fs.writeFileSync(path.join(SORTIE, `appli-${k.id}.pdf`), pdf);
  const fLo = path.join(RACINE, 'donnees-privees', 'pdf-tableur', `${k.id}.pdf`);
  if (!fs.existsSync(fLo)) { console.log(`${k.id} : pas de PDF du tableur`); continue; }
  const [pa, pb] = [await pngs(fs.readFileSync(fLo)), await pngs(pdf)];
  for (let n = 0; n < Math.max(pa.length, pb.length); n++) {
    const a = pa[n], b = pb[n];
    if (!a || !b) { bilan.push(`${k.id} page ${n + 1} : ${a ? 'absente dans l\'appli' : 'en trop dans l\'appli'}`); continue; }
    const s = superposition(a, b);
    const cv = createCanvas(a.width * 3 + 20, a.height); const x = cv.getContext('2d');
    x.fillStyle = '#888'; x.fillRect(0, 0, cv.width, cv.height);
    x.drawImage(a, 0, 0); x.drawImage(b, a.width + 10, 0); x.drawImage(s.cv, 2 * a.width + 20, 0);
    fs.writeFileSync(path.join(SORTIE, `${k.id}-p${n + 1}.png`), cv.toBuffer('image/png'));
    bilan.push(`${k.id} page ${n + 1} : ${(s.part * 100).toFixed(2)} % de points différents`);
  }
  bilan.push(`${k.id} : ${pa.length} page(s) tableur, ${pb.length} page(s) appli, ${rouges.size} case(s) rouge(s)`);
}
console.log(bilan.join('\n'));
