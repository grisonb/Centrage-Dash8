// v1.49 (C183) : « Importer depuis Suivi » absent du menu ☰, seul et dans la Fiche ; le menu tient dans l'écran.
// Rien ne part sur Internet. Lancer : outils/nodew.sh tests/v149.test.cjs [--captures]
const fs = require('node:fs'), path = require('node:path');
const { webkit, IPAD, RACINE } = require('./commun.cjs');
const CAPT = process.argv.includes('--captures') ? path.join(RACINE, 'donnees-privees', 'captures-c183') : null; if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const SITE = 'https://grisonb.github.io', W = SITE + '/Centrage-Dash8/', FAUSSE = SITE + '/essai/fiche.html';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
let n = 0, ko = 0; const erreurs = [];
const verif = (nom, o, a) => { n++; const ok = JSON.stringify(o) === JSON.stringify(a); if (!ok) ko++; console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(o)}${ok ? '' : `  (attendu ${JSON.stringify(a)})`}`); };
(async () => {
  const b = await webkit.launch();
  await Promise.all([['ipad', 1080, 786], ['pc', 1366, 768], ['tel', 390, 760]].flatMap(([ec, width, height]) => [false, true].map(async integre => {
    const c = await b.newContext({ ...IPAD, viewport: { width, height }, isMobile: ec === 'tel', serviceWorkers: 'block' }), nom = `${ec} ${integre ? 'dans la Fiche' : 'seul'}`;
    await c.route('**/*', r => {
      const u = new URL(r.request().url()); if (u.href === FAUSSE) return r.fulfill({ contentType: TYPES['.html'], body: `<!DOCTYPE html><meta name=viewport content="width=device-width"><style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style><iframe id=wb src="${W}?integre=fiche"></iframe>` });
      const f = path.join(RACINE, u.pathname.replace(/^\/Centrage-Dash8\//, '') || 'index.html');
      return u.href.startsWith(W) && fs.existsSync(f) ? r.fulfill({ contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.abort();
    });
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => erreurs.push(e.message));
    await p.goto(integre ? FAUSSE : W); const w = integre ? await (await p.waitForSelector('#wb')).contentFrame() : p.mainFrame(); await w.waitForFunction(() => window.__app);
    await w.click('#btn-menu'); await w.waitForTimeout(400); if (CAPT) await p.screenshot({ path: path.join(CAPT, nom.replace(/ /g, '-') + '.png') });
    const e = await w.evaluate(() => { const m = document.querySelector('#menu'), r = q => document.querySelector(q).getBoundingClientRect(); return { texte: /depuis Suivi/i.test(m.innerText), exp: r('#m-exporter').height > 30 && r('#m-importer').height > 30, large: m.scrollWidth <= m.clientWidth, tient: m.scrollHeight <= m.clientHeight && r('#m-fermer').bottom <= innerHeight, vide: Math.round(r('#sec-connexion').bottom - Math.max(r('#m-exporter').bottom, r('#m-etat').bottom)) }; });
    verif(`${nom} : bouton absent, Exporter / Importer là, pas de débordement en largeur`, [e.texte, e.exp, e.large], [false, true, true]);
    if (ec === 'ipad') verif(`${nom} (786 de haut) : menu entier sans défiler, carte resserrée`, [e.tient, e.vide <= 14], [true, true]); else console.log(`(${nom} : ${JSON.stringify(e)})`);
    await c.close();
  })));
  verif('aucune erreur', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
