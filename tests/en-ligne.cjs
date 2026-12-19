// Vérifie le site publié (GitHub Pages) dans WebKit : affichage, calcul, cache hors ligne.
// Lancer : outils/nodew.sh tests/en-ligne.cjs
const path = require('node:path');
const { webkit, IPAD, RACINE, protegerNas } = require('./commun.cjs');
const URL_SITE = 'https://grisonb.github.io/Centrage-Dash8/';
(async () => {
  const b = await webkit.launch();
  const ctx = await b.newContext(IPAD);
  await protegerNas(ctx); // v1.9 : jamais d'appel au NAS
  const p = await ctx.newPage();
  const err = [];
  p.on('pageerror', e => err.push(e.message));
  await p.goto(URL_SITE);
  await p.waitForFunction(() => window.__app, null, { timeout: 30000 });
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 30000 });
  await ctx.setOffline(true);
  await p.reload(); await p.waitForFunction(() => window.__app, null, { timeout: 30000 });
  const ok = await p.evaluate(() => window.__app.calcul().ok);
  await p.screenshot({ path: path.join(RACINE, 'tests', 'sorties', 'en-ligne.png') });
  console.log(`site : ${ok ? 'OK' : 'KO'} ; hors ligne : OK ; erreurs : ${JSON.stringify(err)}`);
  await b.close();
  process.exit(ok && !err.length ? 0 : 1);
})().catch(e => { console.error(e.message); process.exit(2); });
