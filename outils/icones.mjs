// Fabrique les icônes de l'appli à partir de l'icône 1024 px (dossier de référence).
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { writeFileSync } from 'node:fs';
const src = process.argv[2];
const img = await loadImage(src);
for (const t of [32, 180, 192, 512]) {
  const c = createCanvas(t, t);
  c.getContext('2d').drawImage(img, 0, 0, t, t);
  writeFileSync(`icones/app-${t}.png`, c.toBuffer('image/png'));
}
console.log('icônes écrites');
