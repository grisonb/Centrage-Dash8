// v1.38 (C171), test rapide : menu ☰ : 5 parties dans 5 cartes blanches séparées (≥ 12 points) sur fond gris, « Fermer »
// seul en bas ; iPad : le menu ne défile pas ; rien ne dépasse en largeur ; « Mot de passe » se replie et se rouvre.
// Lancer : outils/nodew.sh tests/v138.test.cjs [--captures [dossier de l'appli] [préfixe]]   (jamais le vrai NAS)
const fs = require('node:fs');
const path = require('node:path');
const iC = process.argv.indexOf('--captures');
const RAC = (iC > 0 && process.argv[iC + 1]) || path.join(__dirname, '..'), PRE = (iC > 0 && process.argv[iC + 2]) || 'apres';
const { webkit, demarrerServeur, protegerNas, IPAD } = require(path.join(RAC, 'tests', 'commun.cjs'));
const PW = process.env.PW_CHEMIN || path.join(process.env.LOCALAPPDATA || '', 'Temp', 'npf-webkit', 'node_modules', 'playwright');
const { chromium } = require(fs.existsSync(PW) ? PW : 'playwright');
const CAPT = iC > 0 ? path.join(__dirname, '..', 'donnees-privees', 'captures-menu') : null;
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const T = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
(async () => {
  const s = await demarrerServeur(); const erreurs = []; if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
  await Promise.all([['ipad', webkit, 1080, 810, IPAD], ['ipad', webkit, 1080, 786, IPAD], ['pc', chromium, 1366, 768, {}], ['pc', chromium, 1917, 889, {}], ['tel', webkit, 390, 844, T], ['tel', webkit, 360, 740, T]].map(async ([ap, moteur, l, h, o]) => {
    const nom = `${ap} ${l} × ${h}`, b = await moteur.launch(), ctx = await b.newContext({ ...o, viewport: { width: l, height: h } }); await protegerNas(ctx);
    const p = await ctx.newPage(); p.on('pageerror', e => erreurs.push(`${nom} : ${e.message}`));
    await p.goto(s.url); await p.waitForFunction(() => window.__app); await p.click('#btn-menu'); await p.waitForTimeout(400);
    const lire = () => p.evaluate(() => { const m = document.querySelector('#menu'), S = [...m.querySelectorAll('.m-sec:not([hidden])')], R = S.map(x => x.getBoundingClientRect()), f = document.querySelector('#m-fermer').getBoundingClientRect();
      return { nb: S.length, blanches: S.every(x => getComputedStyle(x).backgroundColor === 'rgb(255, 255, 255)'), gris: getComputedStyle(m).backgroundColor !== 'rgb(255, 255, 255)', ecart: Math.min(...R.slice(1).map((r, i) => r.top - R[i].bottom), f.top - R[R.length - 1].bottom) >= 11.5,
        largeur: m.scrollWidth <= m.clientWidth && [...m.querySelectorAll('button, input')].filter(x => x.offsetWidth).every(x => { const c = x.closest('.m-sec'); if (!c) return true; const a = x.getBoundingClientRect(), d = c.getBoundingClientRect(); return a.left >= d.left - 1 && a.right <= d.right + 1 && a.bottom <= d.bottom + 1; }),
        defile: m.scrollHeight - m.clientHeight, corps: document.querySelector('#m-mdp-corps').hidden }; });
    const a = await lire();
    verif(`${nom} : 5 cartes blanches sur fond gris, ≥ 12 points entre elles et avant « Fermer », rien ne dépasse`, [a.nb, a.blanches, a.gris, a.ecart, a.largeur], [5, true, true, true, true]);
    if (ap === 'ipad') verif(`${nom} : le menu ne défile pas (mot de passe ouvert)`, a.defile <= 0, true); else console.log(`    ${nom} : défilement ${a.defile} points, mot de passe ouvert`);
    if (CAPT) await p.screenshot({ path: path.join(CAPT, `${PRE}-${ap}-${l}x${h}-mdp-ouvert.png`) });
    await p.click('#m-mdp-tete'); await p.waitForTimeout(150); const c = await lire();
    verif(`${nom} : mot de passe replié, cartes toujours séparées`, [c.corps, c.ecart, c.largeur], [!a.corps, true, true]);
    if (ap !== 'tel') verif(`${nom} : replié, le menu ne défile pas`, c.defile <= 0, true);
    if (CAPT) await p.screenshot({ path: path.join(CAPT, `${PRE}-${ap}-${l}x${h}.png`), fullPage: false });
    await p.click('#m-mdp-tete'); await p.waitForTimeout(100); verif(`${nom} : mot de passe rouvert`, (await lire()).corps, a.corps);
    await p.click('#m-fermer'); verif(`${nom} : « Fermer » ferme le menu`, await p.locator('#menu').isHidden(), true);
    await b.close();
  }));
  s.srv.close(); verif('aucune erreur de page', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
