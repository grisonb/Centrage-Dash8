// v1.37 (C169), test rapide : couleur de fond des cases carburant (turquoise) et max du jour (Décollage vert,
// Atterrissage bleu, Sans Carburant violet) sur iPad, PC et téléphone ; case en dépassement toujours rouge et
// clignotante ; case de carburant à remplir toujours jaune clignotante. Jamais le vrai NAS.
// Lancer : outils/nodew.sh tests/v137.test.cjs [--captures]
const fs = require('node:fs');
const path = require('node:path');
const { webkit, demarrerServeur, protegerNas, IPAD } = require('./commun.cjs');
const PW = process.env.PW_CHEMIN || path.join(process.env.LOCALAPPDATA || '', 'Temp', 'npf-webkit', 'node_modules', 'playwright');
const { chromium } = require(fs.existsSync(PW) ? PW : 'playwright');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const CAPT = process.argv.includes('--captures') ? path.join(__dirname, '..', 'donnees-privees', 'captures-v137') : null;
const TURQUOISE = 'rgb(205, 241, 241)', VERT = 'rgb(213, 242, 223)', BLEU = 'rgb(211, 232, 253)', VIOLET = 'rgb(230, 224, 251)';
(async () => {
  const s = await demarrerServeur(); const erreurs = [];
  for (const [nom, court, moteur, opt] of [['iPad 1080 × 810', 'ipad', webkit, { ...IPAD, viewport: { width: 1080, height: 810 } }], ['PC 1917 × 889', 'pc', chromium, { viewport: { width: 1917, height: 889 } }],
    ['téléphone 390 × 844', 'tel', webkit, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
    const b = await moteur.launch(); const ctx = await b.newContext(opt); await protegerNas(ctx);
    const p = await ctx.newPage(); p.on('pageerror', e => erreurs.push(`${nom} : ${e.message}`));
    await p.goto(s.url); await p.waitForFunction(() => window.__app); await p.selectOption('#indicatif', 'MILAN 79');
    const mettre = async (carbu, clignote, plus) => {
      await p.evaluate(([carbu, clignote, plus]) => { const e = window.__app.etat(); e.carbu = carbu; e.clignote = clignote; e.maxJour = plus ? { Pax: { tow: 40000, ldw: 40000, zfw: 40000 } } : {}; }, [carbu, clignote, plus]);
      await p.click('#versions [data-version="ABE"]'); await p.click('#versions [data-version="Pax"]'); await p.waitForTimeout(150);
    };
    const lire = () => p.evaluate(() => ['dl', 'etape', 'tow', 'ldw', 'zfw'].map(k => { const c = getComputedStyle(document.querySelector('#v-' + k)); return [c.backgroundColor, c.animationName]; }));
    await mettre({ dl: 4900, etape: 500 }, false, false);
    verif(`${nom} : carburant turquoise, max vert, bleu, violet`, await lire(), [TURQUOISE, TURQUOISE, VERT, BLEU, VIOLET].map(c => [c, 'none']));
    // C170 : les 3 cases max ont la même largeur, le même bord gauche et 10 points de marge à droite du « kg » ; le libellé
    // ne touche pas la case ; la page de l'iPad ne défile pas
    for (const [l, h] of court === 'ipad' ? [[1080, 810], [1080, 786], [1024, 768], [1180, 820]] : court === 'pc' ? [[1366, 768], [1917, 889]] : [[360, 740], [390, 844]]) {
      await p.setViewportSize({ width: l, height: h }); await p.waitForTimeout(250);
      const m = await p.evaluate(() => { const t = ['tow', 'ldw', 'zfw'].map(k => { const v = document.querySelector('#v-' + k), r = v.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(v); const q = document.createRange(); q.selectNode(v.previousElementSibling.firstChild);
          return { x: Math.round(r.left * 10) / 10, l: Math.round(r.width * 10) / 10, m: Math.round(r.right - g.getBoundingClientRect().right), t: getComputedStyle(v).fontSize, e: r.left - q.getBoundingClientRect().right }; });
        return { pareil: t.every(z => z.x === t[0].x && z.l === t[0].l && z.t === t[0].t), marges: t.map(z => z.m), ecart: t.every(z => z.e >= 4), defile: document.documentElement.scrollHeight > innerHeight }; });
      verif(`${nom.split(' ')[0]} ${l} × ${h} : 3 cases max identiques, marge à droite 10, libellé séparé de la case`, [m.pareil, m.marges, m.ecart], [true, [10, 10, 10], true]);
      if (court === 'ipad' && l === 1080) verif(`iPad ${l} × ${h} : la page ne défile pas`, m.defile, false);
    }
    await p.setViewportSize(opt.viewport); await p.waitForTimeout(200);
    if (CAPT) {
      if (court === 'tel') await p.screenshot({ path: path.join(CAPT, 'apres-tel.png'), fullPage: true }); else await p.screenshot({ path: path.join(CAPT, `apres-${court}.png`) }); }
    await mettre({ dl: null, etape: null }, true, true);
    const a = await lire();
    verif(`${nom} : carburant à remplir jaune clignotant, max dépassées rouges clignotantes`, [a.map(x => x[1]), a.some(x => [TURQUOISE, VERT, BLEU, VIOLET].includes(x[0]))], [['clignote', 'clignote', 'alerte-case', 'alerte-case', 'alerte-case'], false]);
    await b.close();
  }
  s.srv.close(); verif('aucune erreur de page', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
