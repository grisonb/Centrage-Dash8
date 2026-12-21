// v1.29 (C146) : « Nouvelle Étape » et « Nouvelle Mission » sans « + », avec un contour noir fin.
// Aucun appel au vrai NAS (faux NAS de commun.cjs). Lancer : outils/nodew.sh tests/v129.test.cjs
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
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
  const ctx = await nouvelIpad(b, s, 'ipad-v129');
  const p = await ctx.newPage();
  p.on('pageerror', e => erreurs.push(e.message));
  await p.setViewportSize({ width: 1080, height: 810 });
  await p.goto(s.url); await p.waitForFunction(() => window.__app);

  verif('version 1.29 affichée', (await p.textContent('#rev-titre')).startsWith('v1.29 '), true);
  const contour = sel => p.$eval(sel, x => { const c = getComputedStyle(x), w = parseFloat(c.borderTopWidth); return [x.textContent, w >= 1.5 && w <= 2, c.borderTopStyle, c.borderTopColor]; });

  await p.click('#btn-liste');
  verif('« Nouvelle Étape » sans « + », contour noir fin', await contour('#l-n'), ['Nouvelle Étape', true, 'solid', 'rgb(17, 17, 17)']);
  verif('« Insérer une étape ici » inchangé (rond bleu « + »)', await p.$eval('#l-liste [data-inserer]', x => [!!x.querySelector('.plus-rond'), x.textContent.trim()]), [true, '+ Insérer une étape ici']);
  await p.click('#l-f');

  await p.click('#btn-menu'); await p.waitForTimeout(200);
  await p.click('#m-charger'); if (await p.locator('#sv-oui').count()) await p.click('#sv-oui');
  verif('« Nouvelle Mission » sans « + », contour noir fin', await contour('#mi-n'), ['Nouvelle Mission', true, 'solid', 'rgb(17, 17, 17)']);
  await p.click('#mi-n');
  verif('« Nouvelle Mission » ouvre toujours la fenêtre de création', await p.isVisible('#nm-nom'), true);

  verif('aucune erreur de page', erreurs, []);
  await b.close(); s.srv.close();
  console.log(`\n${n - ko}/${n} vérifications réussies.  (${Math.round((Date.now() - debut) / 1000)} s)`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
