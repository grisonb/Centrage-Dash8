// v1.32 (valable pour les versions suivantes : version actuelle → suivante simulée) : passage à une nouvelle version publiée (service worker), sur iPad (WebKit 1080 × 810) et téléphone (WebKit 390 × 844).
// Serveur local qui « publie » successivement des copies de l'appli (jamais le vrai NAS, jamais le site en ligne).
//   - optionnel : chaîne 1.30 → 1.31 → 1.32 (dossiers des anciennes versions donnés en arguments) ;
//   - 1.32 → 1.33 (copie de l'appli avec le numéro changé) :
//       à l'ouverture, avant tout toucher : passage tout seul, brouillon conservé ;
//       après un toucher : AUCUN rechargement, bouton « Nouvelle version prête », touché → nouvelle version, brouillon conservé ;
//       hors ligne : rien ne bouge, pas de boucle ; réseau mauvais (fichier introuvable) : rien ne bouge, pas de boucle.
// Lancer : outils/nodew.sh tests/v132-maj.test.cjs [dossier-1.30 dossier-1.31]
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const http = require('node:http');
const { webkit, IPAD, RACINE, protegerNas } = require('./commun.cjs');
let ko = 0, n = 0;
const ACTU = fs.readFileSync(path.join(RACINE, 'js', 'version.js'), 'utf8').match(/'(1\.\d+)'/)[1]; // version actuelle
const SUIV = '1.' + (Number(ACTU.split('.')[1]) + 1); // version suivante simulée
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const ELEMENTS = ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'vendor', 'icones', 'images'];
function copie(nom, version, casser) { // copie de l'appli actuelle, numéro de version changé
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'centrage-' + nom + '-'));
  for (const e of ELEMENTS) fs.cpSync(path.join(RACINE, e), path.join(d, e), { recursive: true });
  for (const f of ['sw.js', 'js/version.js']) { const p = path.join(d, f); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(`'${ACTU}'`, `'${version}'`)); }
  if (casser) fs.rmSync(path.join(d, 'js', 'rendu.js')); // fichier introuvable : téléchargement de la nouvelle version impossible
  return d;
}
const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg' };
let racine = RACINE;
const srv = http.createServer((q, r) => {
  let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html';
  const p = path.join(racine, f); if (!p.startsWith(racine) || !fs.existsSync(p)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); fs.createReadStream(p).pipe(r);
});
const APPAREILS = [['iPad', IPAD], ['téléphone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-FR' }]];

(async () => {
  const debut = Date.now();
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const U = `http://127.0.0.1:${srv.address().port}/`;
  const V133 = copie('suiv', SUIV), CASSEE = copie('suivc', SUIV, true);
  const [V130, V131] = process.argv.slice(2);
  const b = await webkit.launch();
  for (const [nomAp, opt] of APPAREILS) {
    console.log(`— ${nomAp}`);
    const nouveau = async () => {
      const ctx = await b.newContext(opt); await protegerNas(ctx);
      const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
      let navs = 0; p.on('framenavigated', f => { if (f === p.mainFrame()) navs++; });
      return { ctx, p, err, navs: () => navs };
    };
    const pret = p => p.waitForFunction(() => window.__app && document.querySelector('#rev-titre'), null, { timeout: 20000 });
    const badge = p => p.textContent('#rev-titre');
    const brouillon = p => p.evaluate(() => { const e = window.__app.etat(); return JSON.stringify([e.indicatif, e.version, e.charges]); });
    const ouvrir = async (s, attendre = 0) => { await s.p.reload(); await pret(s.p); if (attendre) await s.p.waitForTimeout(attendre); await pret(s.p); };
    const installer = async (s, dossier) => { racine = dossier; await s.p.goto(U); await pret(s.p); await s.p.evaluate(() => navigator.serviceWorker.ready); await ouvrir(s); };
    const charger = async p => { await p.selectOption('#indicatif', 'MILAN 79'); await p.$eval('#versions [data-version="ABE"]', x => x.click()); }; // brouillon : non sauvegardé

    if (V130 && V131) { // chaîne réelle 1.30 → 1.31 → 1.32
      const s = await nouveau();
      await installer(s, V130); await charger(s.p); const br = await brouillon(s.p);
      const vu = [await badge(s.p)];
      racine = V131; await ouvrir(s, 4000); vu.push(await badge(s.p)); await ouvrir(s); vu.push(await badge(s.p));
      racine = RACINE; await ouvrir(s, 4000); vu.push(await badge(s.p)); await ouvrir(s); vu.push(await badge(s.p));
      verif('chaîne 1.30 → 1.31 → 1.32 (anciennes versions : 2 ouvertures chacune)', vu, ['v1.30 · Rév. 34', 'v1.30 · Rév. 34', 'v1.31 · Rév. 34', 'v1.31 · Rév. 34', `v${ACTU} · Rév. 34`]);
      verif('brouillon conservé de la 1.30 à la 1.32', await brouillon(s.p), br);
      await s.ctx.close();
    }
    { // 1.32 → 1.33 à l'ouverture, avant tout toucher
      const s = await nouveau(); await installer(s, RACINE); await charger(s.p); const br = await brouillon(s.p);
      racine = V133; const n0 = s.navs();
      await s.p.reload(); await s.p.waitForFunction(v => document.querySelector('#rev-titre')?.textContent.startsWith(v), 'v' + SUIV, { timeout: 20000 }).catch(() => {});
      await pret(s.p);
      verif('ouverture sans toucher : la 1.33 s\'affiche tout de suite (un seul rechargement automatique)', [await badge(s.p), s.navs() - n0], [`v${SUIV} · Rév. 34`, 2]);
      verif('brouillon conservé', await brouillon(s.p), br);
      await s.p.waitForTimeout(3000);
      verif('pas de boucle : plus aucun rechargement ensuite, pas de bouton', [s.navs() - n0, await s.p.locator('#maj-prete').count()], [2, 0]);
      verif('aucune erreur', s.err, []);
      await s.ctx.close();
    }
    { // 1.32 → 1.33 arrivée APRÈS un toucher
      const s = await nouveau(); await installer(s, RACINE);
      await s.p.click('#indicatif'); await s.p.keyboard.press('Escape'); // premier toucher
      await charger(s.p); const br = await brouillon(s.p);
      await s.p.evaluate(() => { window.marque = 'même page'; });
      racine = V133; const n0 = s.navs();
      await s.p.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
      await s.p.waitForSelector('#maj-prete', { timeout: 20000 }).catch(() => {});
      await s.p.waitForTimeout(1500);
      verif('nouvelle version arrivée pendant le travail : AUCUN rechargement, même page, saisie intacte', [s.navs() - n0, await s.p.evaluate(() => window.marque), await badge(s.p), await brouillon(s.p) === br], [0, 'même page', `v${ACTU} · Rév. 34`, true]);
      const q = await s.p.evaluate(() => { const r = document.querySelector('#maj-prete')?.getBoundingClientRect(); return r && [r.width >= 40, r.height >= 40, r.right <= innerWidth, r.bottom <= innerHeight]; });
      verif('bouton « Nouvelle version prête » visible, ≥ 40 points, dans l\'écran', [await s.p.textContent('#maj-prete').catch(() => null), q], ['Nouvelle version prête', [true, true, true, true]]);
      await s.p.click('#maj-prete'); await s.p.waitForFunction(v => document.querySelector('#rev-titre')?.textContent.startsWith(v), 'v' + SUIV, { timeout: 20000 }).catch(() => {});
      await pret(s.p);
      verif('bouton touché : 1.33 affichée, brouillon conservé', [await badge(s.p), await brouillon(s.p) === br, await s.p.locator('#maj-prete').count()], [`v${SUIV} · Rév. 34`, true, 0]);
      verif('aucune erreur', s.err, []);
      await s.ctx.close();
    }
    { // hors ligne, puis réseau mauvais
      const s = await nouveau(); await installer(s, RACINE); await charger(s.p); const br = await brouillon(s.p);
      racine = V133; await s.ctx.setOffline(true); const n0 = s.navs();
      for (let i = 0; i < 3; i++) await ouvrir(s, 1500);
      verif('hors ligne (nouvelle version publiée) : l\'appli s\'ouvre en 1.32, aucun rechargement en plus, pas de bouton, brouillon là', [await badge(s.p), s.navs() - n0, await s.p.locator('#maj-prete').count(), await brouillon(s.p) === br], [`v${ACTU} · Rév. 34`, 3, 0, true]);
      await s.ctx.setOffline(false); racine = CASSEE; const n1 = s.navs();
      for (let i = 0; i < 3; i++) await ouvrir(s, 2000);
      verif('réseau mauvais (nouvelle version incomplète) : reste en 1.32, aucun rechargement en plus, pas de bouton', [await badge(s.p), s.navs() - n1, await s.p.locator('#maj-prete').count(), await s.p.evaluate(() => window.__app.calcul().ok)], [`v${ACTU} · Rév. 34`, 3, 0, true]);
      verif('aucune erreur', s.err, []);
      await s.ctx.close();
    }
  }
  await b.close(); srv.close();
  for (const d of [V133, CASSEE]) fs.rmSync(d, { recursive: true, force: true });
  console.log(`\n${n - ko}/${n} vérifications réussies.  (${Math.round((Date.now() - debut) / 1000)} s)`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
