// v1.14 (C78) : l'avion ne doit jamais rester petit. Bug vu sur iPad en 1.13 : après une MAJ, l'avion devenait petit
// (≈ 2/3) jusqu'au redémarrage. Cause : la place était mesurée UNE fois, avec la hauteur VISIBLE (innerHeight), qui est
// réduite quand le clavier de l'iPad est ouvert (iOS ne prévient pas la page quand le clavier se ferme). Ce test
// reproduit chaque cas (MAJ réussie, refusée, NAS injoignable, clavier ouvert, mise à jour de version, menu,
// changement de mission, rotation) à 1080 × 810 et sur un iPad plus large. Faux NAS seulement (jamais le vrai).
// Lancer : outils/nodew.sh tests/avion-taille.test.cjs
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
const { MDP_TEST } = require('./faux-nas.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};

(async () => {
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  for (const [L, H] of [[1080, 810], [1366, 1000]]) {
    console.log(`— iPad ${L} × ${H}`);
    const ctx = await nouvelIpad(b, s, `ipad-${L}`, { viewport: { width: L, height: H } });
    // clavier de l'iPad simulé : la hauteur visible (innerHeight) baisse, sans événement « resize » (comme iOS)
    await ctx.addInitScript(() => {
      const vrai = Object.getOwnPropertyDescriptor(Window.prototype, 'innerHeight') || Object.getOwnPropertyDescriptor(window, 'innerHeight');
      Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => window.__clavier || (vrai && vrai.get ? vrai.get.call(window) : document.documentElement.clientHeight) });
      // lancement après une mise à jour de version : hauteur visible réduite pendant le premier dessin
      if (sessionStorage.getItem('lancement-court')) { window.__clavier = 380; setTimeout(() => { window.__clavier = 0; }, 1500); }
    });
    const p = await ctx.newPage();
    p.on('pageerror', e => erreurs.push(e.message));
    p.on('dialog', d => d.accept());
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    const mesure = () => p.evaluate(() => { const v = document.querySelector('#cabine svg'); return { h: Math.round(v.getBoundingClientRect().height), max: v.style.maxHeight, defile: document.documentElement.scrollHeight > document.documentElement.clientHeight }; });
    const menu = async () => { if (await p.locator('#menu').isHidden()) { await p.click('#btn-menu'); await p.waitForTimeout(250); } };
    const fermerMenu = async () => { if (await p.locator('#menu').isVisible()) await p.click('#m-fermer'); };
    const maj = async () => // v1.15 : Exporter remplace MAJ
      {
        await menu(); await p.click('#m-exporter');
        await p.waitForFunction(() => !document.querySelector('#m-exporter').disabled || !!document.querySelector('#cf-oui'));
        if (await p.locator('#cf-oui').count()) { await p.click('#cf-oui'); await p.waitForFunction(() => !document.querySelector('#m-exporter').disabled); }
      };
    const reglage = (k, v) => p.evaluate(([k, v]) => { const r = JSON.parse(localStorage.getItem('centrage-dash8.synchro') || '{}'); if (v === null) delete r[k]; else r[k] = v; delete r.refusMdp; localStorage.setItem('centrage-dash8.synchro', JSON.stringify(r)); }, [k, v]);
    const cas = async (nom, attente = 400) => { await p.waitForTimeout(attente); const m = await mesure(); verif(`${nom} : avion à sa taille, page sans défilement`, [m.h, m.defile], [h0, false]); return m; };

    const m0 = await mesure(), h0 = m0.h;
    verif('départ : avion jamais réduit à cette taille', [m0.max, m0.defile], ['', false]);
    await reglage('tri', 'ABC'); await reglage('mdp', MDP_TEST);
    await menu(); await p.fill('#m-fdm', ''); await p.locator('#m-fdm').pressSequentially('0252030'); await p.$eval('#m-fdm', el => el.blur());
    await fermerMenu(); await p.click('[data-k="siege:0:0"]');
    await maj(); await cas('Export réussi (menu ouvert)');
    await fermerMenu(); await cas('menu fermé');
    await reglage('mdp', 'mauvais-mdp-2030'); await maj(); await cas('Export refusé (mot de passe)'); await fermerMenu();
    await reglage('mdp', MDP_TEST);
    s.etat.nasEteint = true; await maj(); await cas('NAS injoignable'); await fermerMenu(); s.etat.nasEteint = false;
    // LE cas du bug : échange (v1.15 : Exporter) terminé pendant que le clavier est ouvert (après avoir tapé le n° de FDM ou le mot de passe)
    await p.click('[data-k="siege:0:1"]');
    await menu(); await p.evaluate(() => { window.__clavier = 380; });
    await p.click('#m-exporter'); await p.waitForFunction(() => !document.querySelector('#m-exporter').disabled || !!document.querySelector('#cf-oui'));
    if (await p.locator('#cf-oui').count()) { await p.click('#cf-oui'); await p.waitForFunction(() => !document.querySelector('#m-exporter').disabled); }
    await cas('Export terminé clavier ouvert');
    await p.evaluate(() => { window.__clavier = 0; document.activeElement && document.activeElement.blur(); });
    await fermerMenu(); await cas('clavier fermé, menu fermé', 600);
    // mise à jour de version : l'appli se relance, hauteur visible réduite au premier dessin
    await p.evaluate(() => sessionStorage.setItem('lancement-court', '1'));
    await p.reload(); await p.waitForFunction(() => window.__app);
    await p.evaluate(() => sessionStorage.removeItem('lancement-court'));
    await cas('relance après mise à jour de version', 2200);
    // changement de mission
    await menu(); await p.click('#m-charger'); if (await p.locator('#sv-oui').count()) await p.click('#sv-oui'); /* v1.25 (C131) : Charger Mission ; modifications sauvegardées */ await p.click('#mi-n'); await p.locator('#nm-nom').fill('Essai taille'); await p.click('#nm-ok');
    await cas('nouvelle mission ouverte');
    // rotation : portrait puis retour en paysage
    await p.setViewportSize({ width: H, height: L }); await p.waitForTimeout(400);
    await p.setViewportSize({ width: L, height: H });
    await cas('rotation portrait puis paysage', 600);
    // Étape n / N, fenêtre puis fermée
    await p.click('#btn-liste'); await p.click('#l-f'); await cas('fenêtre des étapes ouverte puis fermée');
    await ctx.close();
  }
  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
