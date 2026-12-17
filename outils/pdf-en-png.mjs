// Transforme chaque page d'un PDF en image PNG (pdf.js + @napi-rs/canvas).
// Usage : node outils/pdf-en-png.mjs <fichier.pdf> <dossier-sortie> [echelle=2] [pages=1-5,8]
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const [src, out, echelleTxt = '2', pagesTxt] = process.argv.slice(2);
const echelle = Number(echelleTxt);
fs.mkdirSync(out, { recursive: true });
const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(src)), verbosity: 0 }).promise;
const voulues = new Set();
if (pagesTxt) for (const p of pagesTxt.split(',')) { const [a, b] = p.split('-').map(Number); for (let i = a; i <= (b || a); i++) voulues.add(i); }
for (let n = 1; n <= doc.numPages; n++) {
  if (voulues.size && !voulues.has(n)) continue;
  const page = await doc.getPage(n);
  const vue = page.getViewport({ scale: echelle });
  const canvas = createCanvas(Math.ceil(vue.width), Math.ceil(vue.height));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vue }).promise;
  fs.writeFileSync(path.join(out, `page-${String(n).padStart(2, '0')}.png`), canvas.toBuffer('image/png'));
}
console.log(`${doc.numPages} pages`);
