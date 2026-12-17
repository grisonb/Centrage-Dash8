// Extrait la photo de l'avion de la page 1 du tableur (dossier privé donnees-privees/ods) avec le même
// recadrage que le tableur (fo:clip du style gr3), et l'enregistre en JPEG sans métadonnées : images/avion-page1.jpg.
// Le logo n'est jamais extrait. Usage : node outils/extraire-photo.mjs donnees-privees/ods
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const dossier = process.argv[2] || 'donnees-privees/ods';
const nom = '100000010000086C0000066C6CBD1A85.png'; // photo de l'avion (pas le logo)
const contenu = readFileSync(path.join(dossier, 'content.xml'), 'utf8');
const style = /draw:style-name="([^"]+)"[^>]*>\s*<draw:image xlink:href="Pictures\/100000010000086C/.exec(contenu)[1];
const clip = new RegExp(`style:name="${style}"[\\s\\S]*?fo:clip="rect\\(([^)]+)\\)"`).exec(contenu)[1].split(',').map(t => parseFloat(t));
const png = readFileSync(path.join(dossier, 'Pictures', nom));
const i = png.indexOf('pHYs');
const pxParCm = png.readUInt32BE(i + 4) / 100; // pixels par mètre → par cm
const img = await loadImage(png);
const [haut, droite, bas, gauche] = clip.map(v => v * pxParCm);
const sx = gauche, sy = haut, sl = img.width - gauche - droite, sh = img.height - haut - bas;
const L = 1600, H = Math.round(L * sh / sl);
const c = createCanvas(L, H);
const g = c.getContext('2d');
g.fillStyle = '#ffffff'; g.fillRect(0, 0, L, H);
g.drawImage(img, sx, sy, sl, sh, 0, 0, L, H);
writeFileSync('images/avion-page1.jpg', c.toBuffer('image/jpeg', 82));
console.log(`style ${style}, recadrage (cm) ${clip.join(' / ')}, zone ${Math.round(sl)}×${Math.round(sh)} px → ${L}×${H} px`);
