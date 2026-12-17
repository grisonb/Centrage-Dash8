// Fabrique les icônes de l'appli à partir de l'icône 1024 px (dossier de référence).
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { writeFileSync } from 'node:fs';
const src = process.argv[2];
const img = await loadImage(src);
// favicon (16, 32), écran d'accueil iPad (152, 167, 180), manifeste (192, 512)
for (const t of [16, 32, 152, 167, 180, 192, 512]) {
  const c = createCanvas(t, t);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, t, t);
  writeFileSync(`icones/app-${t}.png`, c.toBuffer('image/png'));
}
console.log('icônes écrites');
