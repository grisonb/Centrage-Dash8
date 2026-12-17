// Capture du haut de l'écran à plusieurs largeurs d'iPad en paysage (vérifie que le bandeau tient sur une ligne).
const path = require('node:path');
const { webkit, demarrerServeur, IPAD, RACINE } = require('./commun.cjs');
(async () => {
  const s = await demarrerServeur(); const b = await webkit.launch();
  for (const [l, h] of [[1366, 1024], [1210, 834], [1180, 820], [1133, 744], [1080, 810], [1024, 768]]) {
    const p = await b.newPage({ ...IPAD, viewport: { width: l, height: h } });
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    const haut = await p.$eval('.bar', e => e.getBoundingClientRect().height);
    console.log(`${l} px : bandeau ${Math.round(haut)} px ${haut < 70 ? '(une ligne)' : '(DEUX lignes)'}`);
    await p.screenshot({ path: path.join(RACINE, 'tests', 'sorties', `largeur-${l}.png`), clip: { x: 0, y: 0, width: l, height: 120 } });
    if (l === 1180 || l === 1024) await p.screenshot({ path: path.join(RACINE, 'tests', 'sorties', `ecran-${l}.png`) });
    await p.close();
  }
  await b.close(); s.srv.close();
})();
