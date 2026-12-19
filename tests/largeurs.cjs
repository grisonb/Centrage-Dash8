// Capture de l'écran à plusieurs tailles d'iPad en paysage : bandeau sur une ligne, et (v1.6) écran entier
// visible sans défilement, hauteur réduite de la barre d'état iOS (24 points).
const path = require('node:path');
const { webkit, demarrerServeur, IPAD, RACINE, protegerNas } = require('./commun.cjs');
(async () => {
  const s = await demarrerServeur(); const b = await webkit.launch();
  for (const [l, h] of [[1366, 1024], [1210, 834], [1180, 820], [1133, 744], [1080, 810], [1024, 768]]) {
    const p = await b.newPage({ ...IPAD, viewport: { width: l, height: h - 24 } });
    await protegerNas(p);
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    const haut = await p.$eval('.bar', e => e.getBoundingClientRect().height);
    const [bas, doc, vue] = await p.evaluate(() => [document.querySelector('#principal').getBoundingClientRect().bottom, document.documentElement.scrollHeight, innerHeight]);
    console.log(`${l} × ${h} : bandeau ${Math.round(haut)} px ${haut < 70 ? '(une ligne)' : '(DEUX lignes)'} · bas des cases ${Math.round(bas)} / ${vue} · page ${doc} ${doc <= vue ? '(sans défilement)' : '(DÉFILEMENT)'}`);
    await p.screenshot({ path: path.join(RACINE, 'tests', 'sorties', `largeur-${l}.png`), clip: { x: 0, y: 0, width: l, height: 120 } });
    if (l === 1180 || l === 1024 || l === 1080) await p.screenshot({ path: path.join(RACINE, 'tests', 'sorties', `ecran-${l}.png`) });
    await p.close();
  }
  await b.close(); s.srv.close();
})();
