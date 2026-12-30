// v1.36 (C168), test rapide : changer la date (ou les terrains, le n° de vol) d'une étape ne bloque jamais le passage
// d'une étape à l'autre, et ne supprime, ne réordonne ni ne sépare aucune étape ; la mission rechargée garde toutes ses
// étapes, dans le même ordre. Vrai toucher / clic : iPad (WebKit, toucher), PC (Chromium, souris), téléphone (WebKit
// 390 × 844, toucher). Mission de 3 étapes (n° 1, 2, 3, même date), créée avec le bouton « Étape suivante ».
// Données inventées ; jamais le vrai NAS (serveur local, appels au NAS bloqués).
// Lancer : outils/nodew.sh tests/v136.test.cjs [dossier de l'appli]   (sans dossier : cette copie)
const fs = require('node:fs');
const path = require('node:path');
const RAC = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : path.join(__dirname, '..');
const { webkit, demarrerServeur, protegerNas, IPAD } = require(path.join(RAC, 'tests', 'commun.cjs'));
const PW = process.env.PW_CHEMIN || path.join(process.env.LOCALAPPDATA || '', 'Temp', 'npf-webkit', 'node_modules', 'playwright');
const { chromium } = require(fs.existsSync(PW) ? PW : 'playwright');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const APPAREILS = [
  ['iPad (toucher)', webkit, IPAD],
  ['PC (souris)', chromium, { viewport: { width: 1366, height: 768 }, locale: 'fr-FR' }],
  ['téléphone 390 × 844 (toucher)', webkit, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' }],
];
// [nom, n° de l'étape (1 à 3), case, texte tapé (chiffres, comme au clavier)]
const CAS = [
  ['date de l\'étape 1 → plus tard (22/12/26)', 1, 'date', '221226'],
  ['date de l\'étape 1 → plus tôt (20/12/26)', 1, 'date', '201226'],
  ['date de l\'étape 1 incomplète (22/12)', 1, 'date', '2212'],
  ['date de l\'étape 1 effacée', 1, 'date', ''],
  ['date de l\'étape du milieu → plus tard (23/12/26)', 2, 'date', '231226'],
  ['date de l\'étape du milieu → plus tôt (20/12/26)', 2, 'date', '201226'],
  ['date de la dernière étape → plus tôt (20/12/26)', 3, 'date', '201226'],
  ['date de la dernière étape → plus tard (22/12/26)', 3, 'date', '221226'],
  ['terrains de l\'étape 1', 1, 'trajet', 'LFMLLFKB'],
  ['terrains de l\'étape du milieu', 2, 'trajet', 'LFBDLFOE'],
  ['n° de vol de l\'étape 1 (1 → 5 : les suivantes suivent)', 1, 'vol', '5'],
  ['mission SANS n° de vol : date de l\'étape 1 → plus tard (22/12/26)', 1, 'date', '221226', true],
  ['mission SANS n° de vol : date de l\'étape du milieu → plus tôt (20/12/26)', 2, 'date', '201226', true],
];

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const erreurs = [];
  for (const [nomA, moteur, opt] of APPAREILS.filter(([x]) => !process.env.SEUL || x.startsWith(process.env.SEUL))) {
    console.log(`\n— ${nomA}`);
    const b = await moteur.launch();
    for (const [nomC, k, champ, texte, sansNumero] of CAS) {
      const ctx = await b.newContext(opt); await protegerNas(ctx);
      const p = await ctx.newPage(); p.on('pageerror', e => erreurs.push(`${nomA} : ${e.message}`));
      // un vrai toucher (ou clic) même sur une flèche grisée : elle ne fait alors rien, comme pour le pilote
      const touche = async sel => { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); const o = { force: true, timeout: 15000 }; if (opt.hasTouch) await l.tap(o); else await l.click(o); await p.waitForTimeout(120); };
      const taper = async (sel, txt) => { await touche(sel); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.press('Backspace'); if (txt) await p.keyboard.type(txt, { delay: 15 }); };
      const id = () => p.evaluate(() => window.__app.etat().id);
      const haut = () => p.evaluate(() => document.querySelector('#btn-liste').textContent.replace(/\s+/g, ' ').trim());
      await p.goto(s.url); await p.waitForFunction(() => window.__app); await p.waitForTimeout(250);
      await taper('#date', '211226'); await taper('#trajet', 'LFTHLFPB'); if (!sansNumero) await taper('#vol', '1');
      const ids = [await id()];
      for (const arr of ['LFOE', 'LFKB']) { await touche('#btn-liste'); await touche('#l-n'); await touche('#et-non'); await p.waitForTimeout(150); await taper('#trajet', arr); ids.push(await id()); }
      // parcours avec les flèches : ‹ jusqu'au début, puis › jusqu'à la fin ; chaque toucher doit changer d'étape
      const parcours = async () => {
        const vus = [], bloque = [];
        for (let i = 0; i < 6 && !(await p.locator('#et-prec').isDisabled()); i++) { const a = await id(); await touche('#et-prec'); if (await id() === a) { bloque.push('‹ sans effet'); break; } }
        vus.push(await id());
        for (let i = 0; i < 6 && !(await p.locator('#et-suiv').isDisabled()); i++) { const a = await id(); await touche('#et-suiv'); if (await id() === a) { bloque.push('› sans effet'); break; } vus.push(await id()); }
        return { ordre: vus.map(x => ids.indexOf(x) + 1), bloque };
      };
      // aller à l'étape k (‹ depuis la 3), changer la case, puis tout de suite › (curseur encore dans la case)
      for (let i = 3; i > k; i--) await touche('#et-prec');
      verif(`${nomC} : sur l'étape ${k}`, [await id() === ids[k - 1], await haut()], [true, `Étape ${k} / 3`]);
      await taper('#' + champ, texte);
      const ap = k < 3 ? '#et-suiv' : '#et-prec';
      const avant = await id(); await touche(ap); const bouge = await id() !== avant;
      const attendu = k < 3 ? ids[k] : ids[k - 2];
      verif(`${nomC} : ${ap === '#et-suiv' ? '›' : '‹'} touché juste après la saisie mène à l'étape ${k < 3 ? k + 1 : k - 1}`, [bouge, await id() === attendu], [true, true]);
      const r1 = await parcours();
      const rech = await p.evaluate(() => { const e = window.__app.etat(); return e.id; });
      await p.reload(); await p.waitForFunction(() => window.__app); await p.waitForTimeout(300);
      const r2 = await parcours();
      const label = await haut();
      verif(`${nomC} : flèches ‹ › (avant et après rechargement) : les 3 étapes, dans l'ordre 1, 2, 3, aucune flèche bloquée`, [r1, r2, /^Étape \d+ \/ \d+$/.test(label)], [{ ordre: [1, 2, 3], bloque: [] }, { ordre: [1, 2, 3], bloque: [] }, true]);
      if (rech !== ids[0] && rech !== ids[1] && rech !== ids[2]) verif('étape ouverte connue', false, true);
      await ctx.close();
    }
    await b.close();
  }
  s.srv.close();
  verif('aucune erreur de page', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies.  (${Math.round((Date.now() - debut) / 1000)} s)`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
