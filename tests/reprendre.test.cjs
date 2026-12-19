// v1.16 (C94) : Historique de la MISSION dans le menu (un export = une ligne), lignes touchables, aperçu (heure,
// trigramme, pax, masse au décollage, nombre d'étapes), « Reprendre cette version » depuis les copies gardées sur l'iPad
// (exportées, importées, ou vues en silence par le bandeau), confirmation de perte, mission « non exportée » ensuite,
// NAS inchangé (aucun appel pendant une reprise), version absente de l'iPad non reprenable.
// Deux iPads simulés sur le faux NAS (jamais le vrai), ou sur le vrai centrage-sync.php v2 local (VRAI_SYNC, voir
// donnees-privees/…/avec-vrai-php.sh). Trigrammes et mot de passe INVENTÉS.
// Lancer : outils/nodew.sh tests/reprendre.test.cjs
const http = require('node:http');
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
const { MDP_TEST } = require('./faux-nas.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (detail ? ` [${detail}]` : ''), !!cond, true);
const FDM = '061/2030';

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const ipad = async (ip, tri) => {
    const ctx = await nouvelIpad(b, s, ip);
    const p = await ctx.newPage();
    p.on('pageerror', e => erreurs.push(e.message));
    p.on('dialog', d => d.accept());
    await p.clock.install();
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    await p.evaluate(([t, m]) => { localStorage.setItem('centrage-dash8.synchro', JSON.stringify({ tri: t, mdp: m })); }, [tri, MDP_TEST]);
    await p.reload(); await p.waitForFunction(() => window.__app);
    await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); });
    p.ip = ip;
    return p;
  };
  const A = await ipad('ipad-RA', 'ABC'), B = await ipad('ipad-RB', 'XYZ');
  const appels = p => (s.etat.journal || []).filter(x => x.ip === p.ip).length;
  const menu = async p => { if (await p.locator('#menu').isHidden()) { await p.click('#btn-menu'); await p.waitForTimeout(250); } };
  const fermerMenu = async p => { if (await p.locator('#menu').isVisible()) await p.click('#m-fermer'); };
  const echanger = async (p, bouton, reponse = '#cf-oui') => {
    await menu(p); await p.click(bouton);
    await p.waitForFunction(() => !document.querySelector('#m-exporter').disabled || !!document.querySelector('#cf-oui'));
    if (await p.locator('#cf-oui').count()) { await p.click(reponse); await p.waitForFunction(() => !document.querySelector('#m-exporter').disabled); }
    await p.waitForTimeout(100); await fermerMenu(p);
  };
  const siege = async (p, k) => { await fermerMenu(p); await p.click(`[data-k="${k}"]`); };
  const dessin = p => p.$$eval('[data-k^="siege:"]', t => t.map(x => x.dataset.etat).join(''));
  const lignes = async p => { await menu(p); return p.$$eval('#m-hist > *', t => t.map(x => [x.className, x.textContent.trim()])); };
  // NAS lu directement (faux NAS, ou vrai PHP local) : nombre de versions par étape + trigramme de la dernière
  const lireNas = async () => {
    const corps = JSON.stringify({ fdm: FDM, tri: 'KLM', envois: [], connus: {}, revenir: null });
    let r;
    if (!process.env.VRAI_SYNC) r = s.etat.nas.repondre('maj', 'POST', corps, { 'x-centrage-mdp': MDP_TEST }, 'lecture-test');
    else r = await new Promise((ok, ko2) => {
      const q = http.request(process.env.VRAI_SYNC + '/carnet-api/centrage-sync.php?action=maj', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8', Origin: 'https://grisonb.github.io', 'X-Centrage-Mdp': MDP_TEST, 'Content-Length': Buffer.byteLength(corps) } },
        x => { let t = ''; x.on('data', c => { t += c; }); x.on('end', () => ok(JSON.parse(t))); });
      q.on('error', ko2); q.end(corps);
    });
    return Object.fromEntries(Object.entries(r.etapes || {}).map(([id, et]) => [id, [et.historique.length, et.dernier.tri]]));
  };

  console.log('— A exporte deux versions');
  await menu(A); await A.fill('#m-fdm', ''); await A.locator('#m-fdm').pressSequentially(FDM.replace('/', '')); await A.$eval('#m-fdm', el => el.blur()); await fermerMenu(A);
  await siege(A, 'siege:0:0'); await echanger(A, '#m-exporter');
  const v1 = await dessin(A);
  await A.clock.fastForward(61000);
  await siege(A, 'siege:1:0'); await siege(A, 'siege:2:0'); await echanger(A, '#m-exporter');
  const v2 = await dessin(A);
  await menu(A);
  verif('titre « Historique de la mission (FDM 061/2030) »', (await A.textContent('#sec-hist h4')).replace(/\s+/g, ' ').trim(), 'Historique de la mission (FDM 061/2030)');
  let l = await lignes(A);
  verif('2 lignes (une par export), la plus récente « actuelle »', [l.length, l[0][0].includes('actuelle'), l[1][0].includes('actuelle')], [2, true, false]);
  vrai('ligne : « hh:mm · ABC · 1 étape · N pax »', /^\d\d:\d\d · ABC · 1 étape · 3 pax/.test(l[0][1]) && /^\d\d:\d\d · ABC · 1 étape · 1 pax/.test(l[1][1]), JSON.stringify(l));
  vrai('les lignes sont des boutons touchables', await A.locator('#m-hist button[data-h]').count() === 2);

  console.log('— Aperçu et Reprendre (sans modification : pas de question)');
  const nas0 = await lireNas(), a0 = appels(A);
  await A.click('#m-hist [data-h="1"]');
  await A.locator('#ap-version').waitFor();
  const ap = await A.textContent('#ap-version');
  vrai('aperçu : heure, trigramme, nombre d\'étapes, pax ; étape avec pax et D/L', /Exportée à \d\d:\d\d par ABC · 1 étape · 1 pax/.test(ap) && /Étape \S+1 pax · D\/L [\d\s ]+ kg/.test(ap), ap);
  verif('boutons « Annuler » et « Reprendre cette version » (actif)', [await A.textContent('#ap-non'), await A.textContent('#ap-oui'), await A.$eval('#ap-oui', x => x.disabled)], ['Annuler', 'Reprendre cette version', false]);
  vrai('aperçu par-dessus le menu', await A.evaluate(() => Number(getComputedStyle(document.querySelector('#fenetre')).zIndex) > Number(getComputedStyle(document.querySelector('#menu')).zIndex)));
  vrai('aperçu entier à l\'écran', await A.evaluate(() => { const r = document.querySelector('#fenetre').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
  await A.screenshot({ path: 'tests/sorties/v116-apercu-historique.png' });
  await A.click('#ap-non');
  verif('Annuler : rien ne change', await dessin(A), v2);
  await menu(A); await A.click('#m-hist [data-h="1"]'); await A.locator('#ap-oui').waitFor(); await A.click('#ap-oui');
  await A.waitForTimeout(300);
  verif('Reprendre (rien à perdre) : pas de question, la mission redevient la version 1', [await A.locator('#cf-oui').count(), await dessin(A)], [0, v1]);
  await menu(A);
  verif('mission marquée « non exporté »', await A.isVisible('#m-nonexp'), true);
  verif('aucun appel au NAS pendant la reprise', appels(A) - a0, 0);
  verif('NAS inchangé (versions, dernier trigramme)', await lireNas(), nas0);
  l = await lignes(A);
  verif('historique : ligne « Sur cet iPad · non exporté » en tête, plus aucune « actuelle »', [l[0][1].startsWith('Sur cet iPad · non exporté'), l.some(x => x[0].includes('actuelle'))], [true, false]);
  await fermerMenu(A);

  console.log('— Reprendre avec des modifications : confirmation de perte');
  await siege(A, 'siege:5:0');
  const modif = await dessin(A);
  await menu(A); await A.click('#m-hist button[data-h="0"]'); await A.locator('#ap-oui').waitFor(); await A.click('#ap-oui');
  await A.locator('#cf-oui').waitFor();
  verif('question « Tes modifications depuis ton dernier export seront perdues. Reprendre quand même ? »', await A.textContent('#cf-texte'), 'Tes modifications depuis ton dernier export seront perdues. Reprendre quand même ?');
  await A.click('#cf-non'); await A.waitForTimeout(200);
  verif('Annuler : mes modifications restent', await dessin(A), modif);
  await menu(A); await A.click('#m-hist button[data-h="0"]'); await A.locator('#ap-oui').waitFor(); await A.click('#ap-oui');
  await A.locator('#cf-oui').waitFor(); await A.click('#cf-oui'); await A.waitForTimeout(300);
  verif('« Reprendre quand même » : version 2', await dessin(A), v2);
  verif('NAS toujours inchangé', await lireNas(), nas0);
  await fermerMenu(A);

  console.log('— Version d\'un autre iPad vue en silence par le bandeau');
  await menu(B); await B.fill('#m-fdm', ''); await B.locator('#m-fdm').pressSequentially(FDM.replace('/', '')); await B.$eval('#m-fdm', el => el.blur()); await fermerMenu(B);
  await echanger(B, '#m-importer');
  await siege(B, 'siege:9:0'); await echanger(B, '#m-exporter');
  const v3 = await dessin(B);
  const avantA = await dessin(A), a1 = appels(A), jAvant = (s.etat.journal || []).length;
  await A.clock.fastForward(30000); await A.waitForTimeout(500);
  const j = (s.etat.journal || []).slice(jAvant).filter(x => x.ip === A.ip);
  verif('bandeau : une seule demande en lecture seule (pas d\'appel en plus pour la copie)', [appels(A) - a1, j.map(x => [x.action, x.envois])], [1, [['maj', 0]]]);
  verif('rien n\'est appliqué sur A', await dessin(A), avantA);
  l = await lignes(A);
  vrai('l\'export de XYZ apparaît dans l\'historique de A, reprenable', /^\d\d:\d\d · XYZ · 1 étape/.test((l.find(x => x[1].includes('XYZ')) || [])[1] || '') && !l.find(x => x[1].includes('XYZ'))[0].includes('absente'), JSON.stringify(l));
  const kX = await A.$$eval('#m-hist button[data-h]', t => t.findIndex(x => x.textContent.includes('XYZ')));
  await A.click(`#m-hist button[data-h="${kX}"]`); await A.locator('#ap-oui').waitFor(); await A.click('#ap-oui');
  await A.waitForTimeout(300);
  if (await A.locator('#cf-oui').count()) await A.click('#cf-oui');
  await A.waitForTimeout(300);
  verif('Reprendre la version de XYZ : A a le chargement de B, sans appel au NAS', [await dessin(A), appels(A) - a1], [v3, 1]);
  await fermerMenu(A);

  console.log('— Version jamais vue par un iPad : pas reprenable');
  const C = await ipad('ipad-RC', 'KLM');
  await menu(C); await C.fill('#m-fdm', ''); await C.locator('#m-fdm').pressSequentially(FDM.replace('/', '')); await C.$eval('#m-fdm', el => el.blur()); await fermerMenu(C);
  await echanger(C, '#m-importer');
  const lc = await lignes(C);
  verif('C vient d\'importer : 3 exports listés, seul le dernier est sur C', lc.map(x => x[0].includes('absente')), [false, true, true]);
  await C.click('#m-hist button[data-h="2"]'); await C.locator('#ap-oui').waitFor();
  verif('aperçu d\'une version absente : « pas sur cet iPad », Reprendre grisé', [await C.isVisible('#ap-absente'), await C.$eval('#ap-oui', x => x.disabled)], [true, true]);
  await C.click('#ap-non');

  console.log('— Exporter après une reprise');
  await echanger(A, '#m-exporter');
  const nas1 = await lireNas(), id = Object.keys(nas1)[0];
  verif('A exporte : la version reprise devient la dernière du NAS (ABC)', [nas1[id][0] - nas0[id][0], nas1[id][1]], [2, 'ABC']);

  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}  (${Math.round((Date.now() - debut) / 1000)} s)`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
