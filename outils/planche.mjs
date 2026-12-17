// Assemble des images PNG côte à côte. Usage : node outils/planche.mjs sortie.png largeurCase img1.png img2.png ...
import fs from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
const [sortie, lTxt, ...imgs] = process.argv.slice(2);
const L = Number(lTxt);
const charg = await Promise.all(imgs.map(f => loadImage(fs.readFileSync(f))));
const H = Math.max(...charg.map(i => i.height * L / i.width));
const c = createCanvas(L * charg.length + 10 * (charg.length - 1), Math.ceil(H));
const x = c.getContext('2d'); x.fillStyle = '#888'; x.fillRect(0, 0, c.width, c.height);
charg.forEach((im, k) => x.drawImage(im, k * (L + 10), 0, L, im.height * L / im.width));
fs.writeFileSync(sortie, c.toBuffer('image/png'));
