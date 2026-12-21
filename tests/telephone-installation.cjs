// v1.31 (C148) : installation sur l'écran d'accueil d'un téléphone et fonctionnement hors ligne.
// iPhone (WebKit, comme Safari) et Android (Chromium, comme Chrome), sur le serveur local (jamais le vrai NAS).
// Contrôles : manifeste (nom, icônes 192 / 512, plein écran, toutes orientations), icône et nom pour l'iPhone
// (apple-touch-icon 180, apple-mobile-web-app-title), installabilité vue par Chrome lui-même (Android), cache hors ligne
// complet (tous les fichiers du service worker), puis rechargement SANS réseau : présentation téléphone, avion vertical,
// calcul, fenêtre du rang.
// Lancer : outils/nodew.sh tests/telephone-installation.cjs
const fs = require('node:fs');
const path = require('node:path');
const { webkit, demarrerServeur, protegerNas } = require('./commun.cjs');
const PW = process.env.PW_CHEMIN || path.join(process.env.LOCALAPPDATA || '', 'Temp', 'npf-webkit', 'node_modules', 'playwright');
const { chromium } = require(fs.existsSync(PW) ? PW : 'playwright');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const APPAREILS = [
  { nom: 'iPhone (WebKit / Safari)', moteur: webkit, ctx: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-FR',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1' } },
  { nom: 'Android (Chromium / Chrome)', moteur: chromium, ctx: { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, locale: 'fr-FR',
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' } },
];

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  for (const ap of APPAREILS) {
    console.log(`— ${ap.nom}`);
    const b = await ap.moteur.launch();
    const ctx = await b.newContext(ap.ctx); await protegerNas(ctx);
    const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    const inst = await p.evaluate(async () => {
      const m = await (await fetch(document.querySelector('link[rel="manifest"]').href)).json();
      const icone = async src => { const i = new Image(); i.src = src; await i.decode(); return `${i.naturalWidth}×${i.naturalHeight}`; };
      const apple = document.querySelector('link[rel="apple-touch-icon"][sizes="180x180"]');
      return { nom: m.name, court: m.short_name, affichage: m.display, orientation: m.orientation, depart: m.start_url,
        icones: await Promise.all(m.icons.map(i => icone(new URL(i.src, location.href).href))), tailles: m.icons.map(i => i.sizes),
        apple: apple ? await icone(apple.href) : null, titreApple: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content,
        appli: document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.content };
    });
    verif('manifeste : nom, nom court, plein écran, toutes orientations, départ', [inst.nom, inst.court, inst.affichage, inst.orientation, inst.depart], ['Weight & Balance', 'Weight & Balance', 'standalone', 'any', './index.html']);
    verif('icônes du manifeste présentes et à la bonne taille', inst.icones, inst.tailles.map(t => t.replace('x', '×')));
    verif('iPhone : icône 180 × 180, nom « Weight & Balance », mode appli', [inst.apple, inst.titreApple, inst.appli], ['180×180', 'Weight & Balance', 'yes']);
    verif('titres à l\'intérieur de l\'appli inchangés (onglet du navigateur)', await p.title(), 'Centrage Dash 8');
    if (ap.moteur === chromium) {
      const cdp = await ctx.newCDPSession(p);
      const r = await cdp.send('Page.getInstallabilityErrors');
      verif('Android : Chrome juge l\'appli installable (aucune erreur d\'installation)', r.installabilityErrors.map(e => e.errorId), []);
    }
    // service worker : cache complet, puis hors ligne
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 30000 });
    const manquants = await p.evaluate(async () => {
      const t = await (await fetch('sw.js')).text();
      const liste = eval(t.match(/const FICHIERS = (\[[\s\S]*?\]);/)[1]); // liste du service worker
      const c = await caches.open((await caches.keys()).find(k => k.startsWith('centrage-dash8-')));
      const m = []; for (const f of liste) if (!(await c.match(f, { ignoreSearch: true }))) m.push(f);
      return { m, nb: liste.length, tel: liste.includes('js/cabine-telephone.js'), cache: (await caches.keys()).join(',') };
    });
    verif('cache hors ligne : tous les fichiers (dont le dessin du téléphone), cache de la 1.32', [manquants.m, manquants.tel, manquants.cache], [[], true, 'centrage-dash8-1.32']);
    await ctx.setOffline(true);
    await p.reload(); await p.waitForFunction(() => window.__app, null, { timeout: 30000 });
    await p.selectOption('#indicatif', 'MILAN 79');
    const hors = await p.evaluate(() => ({ tel: document.documentElement.classList.contains('tel'), avion: !!document.querySelector('#cabine svg.cabine-tel'), calcul: window.__app.calcul().ok, bandeau: document.querySelectorAll('#bandeau-tel .bt-m').length }));
    await p.click('[data-k="rang:5"]'); await p.waitForTimeout(200);
    verif('SANS réseau : appli rechargée, présentation téléphone, avion vertical, calcul, bandeau, fenêtre du rang', [hors.tel, hors.avion, hors.calcul, hors.bandeau, await p.isVisible('#rg')], [true, true, true, 3, true]);
    verif('aucune erreur de page', err, []);
    await b.close();
  }
  s.srv.close();
  console.log(`\n${n - ko}/${n} vérifications réussies.  (${Math.round((Date.now() - debut) / 1000)} s)`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
