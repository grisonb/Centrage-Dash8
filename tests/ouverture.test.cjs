// v1.17 (C95) : chaque étape s'ouvre sur SA version et SON avion : démarrage, Changer de mission, Importer, Reprendre
// (C94), < >, glissement ; étape neuve = version et avion de l'étape précédente. Si la version enregistrée est vide alors
// qu'une autre version a des données (onglet touché ensuite sans rien taper) : la version qui a des données, la dernière
// modifiée. Deux iPads sur le faux NAS (jamais le vrai). Trigrammes et mot de passe INVENTÉS.
// Lancer : outils/nodew.sh tests/ouverture.test.cjs
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
const { MDP_TEST } = require('./faux-nas.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const ipad = async (ip, tri) => {
    const p = await (await nouvelIpad(b, s, ip)).newPage();
    p.on('pageerror', e => erreurs.push(e.message)); p.on('dialog', d => d.accept());
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    await p.evaluate(([t, m]) => localStorage.setItem('centrage-dash8.synchro', JSON.stringify({ tri: t, mdp: m })), [tri, MDP_TEST]);
    await p.reload(); await p.waitForFunction(() => window.__app);
    return p;
  };
  const A = await ipad('ipad-OA', 'ABC'), B = await ipad('ipad-OB', 'XYZ');
  // ce que montre l'écran : onglet allumé, avion choisi, chargement de la version affichée
  const vu = p => p.evaluate(() => { const e = window.__app.etat(); return [document.querySelector('#versions .chip.on').dataset.version, document.querySelector('#indicatif').value, e.vol]; });
  const menu = async p => { if (await p.locator('#menu').isHidden()) { await p.click('#btn-menu'); await p.waitForTimeout(250); } };
  const fermerMenu = async p => { if (await p.locator('#menu').isVisible()) await p.click('#m-fermer'); };
  const fdm = async p => { await menu(p); await p.fill('#m-fdm', ''); await p.locator('#m-fdm').pressSequentially('0612031'); await p.$eval('#m-fdm', el => el.blur()); await fermerMenu(p); };
  const echanger = async (p, bouton) => {
    await menu(p); await p.click(bouton);
    await p.waitForFunction(() => !document.querySelector('#m-exporter').disabled || !!document.querySelector('#cf-oui'));
    if (await p.locator('#cf-oui').count()) { await p.click('#cf-oui'); await p.waitForFunction(() => !document.querySelector('#m-exporter').disabled); }
    await p.waitForTimeout(100); await fermerMenu(p);
  };
  const recharger = async p => { await p.reload(); await p.waitForFunction(() => window.__app); };
  const glisser = async (p, versGauche) => {
    const bb = await p.locator('#cabine').boundingBox();
    const y = bb.y + bb.height - 20, x0 = bb.x + bb.width * (versGauche ? 0.7 : 0.2), x1 = bb.x + bb.width * (versGauche ? 0.2 : 0.7);
    await p.evaluate(([x0, x1, y]) => new Promise(ok => {
      const el = document.elementFromPoint(x0, y), base = { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true };
      el.dispatchEvent(new PointerEvent('pointerdown', { ...base, clientX: x0, clientY: y }));
      let k = 0; const t = setInterval(() => { k++; const x = x0 + (x1 - x0) * k / 8; document.dispatchEvent(new PointerEvent('pointermove', { ...base, clientX: x, clientY: y }));
        if (k === 8) { clearInterval(t); document.dispatchEvent(new PointerEvent('pointerup', { ...base, clientX: x1, clientY: y })); ok(); } }, 16);
    }), [x0, x1, y]);
    await p.waitForTimeout(600);
  };
  const palette = async (p, kgs) => { await p.click('[data-k^="palette:"]'); await p.locator('#pv').waitFor(); for (const t of String(kgs)) await p.click(`#fenetre .kp [data-t="${t}"]`); await p.click('#pv-ok'); };

  console.log('— A : mission Fret (avion qui a la version Fret), 3 étapes');
  await fdm(A);
  const avF = await A.evaluate(() => { const sel = document.querySelector('#indicatif'); for (const o of [...sel.options].reverse()) { sel.value = o.value; sel.dispatchEvent(new Event('change')); if (!document.querySelector('[data-version="Fret"]').classList.contains('off') && !document.querySelector('[data-version="Combi"]').classList.contains('off')) return o.value; } return null; });
  await A.click('[data-version="Fret"]'); await A.fill('#vol', '1'); await A.$eval('#vol', el => el.blur());
  await palette(A, 800);
  await A.click('#btn-liste'); await A.click('#l-n'); await A.locator('#et-non').waitFor(); await A.click('#et-non'); await A.waitForTimeout(200);
  verif('étape neuve (cabine vide) : version et avion de l\'étape précédente', (await vu(A)).slice(0, 2), ['Fret', avF]);
  await palette(A, 600);
  await A.click('#btn-liste'); await A.click('#l-n'); await A.locator('#et-oui').waitFor(); await A.click('#et-oui'); await A.waitForTimeout(200);
  verif('étape neuve (chargement copié) : même version et avion', (await vu(A)).slice(0, 2), ['Fret', avF]);
  // étape 3 : Combi rempli APRÈS le Fret, puis onglet Pax touché sans rien taper
  await A.click('[data-version="Combi"]'); await palette(A, 450);
  await A.click('[data-version="Pax"]');
  verif('étape 3 : l\'écran montre Pax (vide) juste après avoir touché l\'onglet', (await vu(A))[0], 'Pax');
  // étape 1 : onglet Pax touché sans rien taper
  await A.click('#et-prec'); await A.click('#et-prec'); await A.waitForTimeout(200);
  await A.click('[data-version="Pax"]');
  verif('étape 1 : Pax touché (vide), le Fret est gardé', [(await vu(A))[0], await A.evaluate(() => window.__app.etat().charges.Fret.S84)], ['Pax', 800]);

  console.log('— Démarrage, < >, glissement, Changer de mission (iPad A)');
  await recharger(A);
  verif('démarrage : étape 1 ouverte sur Fret et son avion', await vu(A), ['Fret', avF, '1']);
  await A.click('#et-suiv'); await A.waitForTimeout(150);
  verif('> : étape 2 sur Fret', await vu(A), ['Fret', avF, '2']);
  await glisser(A, true);
  verif('glisser : étape 3 (Fret puis Combi remplis, Pax touché) → Combi, la dernière version modifiée', await vu(A), ['Combi', avF, '3']);
  await A.click('[data-version="Pax"]'); await glisser(A, false);
  verif('glisser vers la droite : étape 2 sur Fret', await vu(A), ['Fret', avF, '2']);
  await menu(A); await A.click('#m-charger'); if (await A.locator('#sv-oui').count()) await A.click('#sv-oui'); /* v1.25 (C131) : Charger Mission ; modifications sauvegardées */ await A.click('#mi-n'); await A.fill('#nm-nom', 'Autre'); await A.click('#nm-ok'); await A.waitForTimeout(200); await fermerMenu(A);
  await A.click('[data-version="Pax"]');
  await menu(A); await A.click('#m-charger'); if (await A.locator('#sv-oui').count()) await A.click('#sv-oui'); /* v1.25 (C131) : Charger Mission ; modifications sauvegardées */ await A.click('[data-mi-ouvrir]'); await A.waitForTimeout(300); await fermerMenu(A);
  verif('Changer de mission : la mission Fret se rouvre sur Fret et son avion', (await vu(A)).slice(0, 2), ['Fret', avF]);
  await A.setViewportSize({ width: 1080, height: 810 }); await A.waitForTimeout(300);
  await A.screenshot({ path: 'tests/sorties/v117-mission-fret-rouverte.png' });

  console.log('— Exporter (A) puis Importer sur un 2e iPad (B)');
  await echanger(A, '#m-exporter');
  const surNas = await A.evaluate(() => JSON.stringify(Object.values(JSON.parse(localStorage.getItem('centrage-dash8.centrages'))).filter(e => e.fdm === '061/2031').map(e => [e.vol, e.version, e.indicatif]).sort()));
  console.log('    étapes exportées (n° vol, version, avion) : ' + surNas);
  await fdm(B); await echanger(B, '#m-importer');
  verif('B importe : étape 1 ouverte sur Fret et l\'avion de A', await vu(B), ['Fret', avF, '1']);
  await B.click('#et-suiv'); await B.click('#et-suiv'); await B.waitForTimeout(150);
  verif('B > > : étape 3 sur Combi (version et avion ont voyagé)', await vu(B), ['Combi', avF, '3']);
  await recharger(B);
  verif('B redémarre : même étape, même version', await vu(B), ['Combi', avF, '3']);

  console.log('— Reprendre (C94) sur B');
  await B.click('[data-version="Pax"]'); await B.click('#et-prec'); await B.click('#et-prec'); await B.waitForTimeout(150);
  await menu(B); await B.click('#m-hist button[data-h]'); await B.locator('#ap-oui').waitFor(); await B.click('#ap-oui');
  await B.waitForTimeout(300); if (await B.locator('#cf-oui').count()) await B.click('#cf-oui');
  await B.waitForTimeout(300); await fermerMenu(B);
  verif('Reprendre : étape ouverte sur sa version et son avion', await vu(B), ['Fret', avF, '1']);

  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}  (${Math.round((Date.now() - debut) / 1000)} s)`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
