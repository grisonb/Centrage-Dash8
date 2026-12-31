// v1.13 (C69) : plusieurs MISSIONS sur l'iPad. Conversion des données 1.12 (avec et sans FDM, panne simulée), création
// (FDM / nom / aucun), FDM en double, ouvrir / revenir sans perte, renommer, supprimer, « Étape n / N » et glissé limités
// à la mission ouverte, rechargement, synchro par mission sur le FAUX NAS (jamais le vrai NAS). Exemples inventés.
// Lancer : outils/nodew.sh tests/missions.test.cjs
const path = require('node:path');
const { webkit, demarrerServeur, nouvelIpad, RACINE } = require('./commun.cjs');
const { MDP_TEST } = require('./faux-nas.cjs');

let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (detail ? ` [${detail}]` : ''), !!cond, true);

(async () => {
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const ctx = await nouvelIpad(b, s, 'ipad-M');
  // panne simulée de la conversion : l'écriture de la liste des missions échoue (drapeau dans sessionStorage)
  await ctx.addInitScript(() => {
    if (sessionStorage.getItem('panne-missions')) {
      const o = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) { if (k === 'centrage-dash8.missions') throw new Error('panne simulée'); return o.call(this, k, v); };
    }
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => erreurs.push(e.message));
  await p.goto(s.url); await p.waitForFunction(() => window.__app);
  const annee = new Date().getFullYear();
  const etat = () => p.evaluate(() => window.__app.etat());
  const toast = () => p.textContent('#toast');
  const pave = async t => { for (const c of String(t)) await p.click(`#fenetre .kp button[data-t="${c}"]`); };
  const menu = async () => { if (await p.locator('#menu').isHidden()) { await p.click('#btn-menu'); await p.waitForTimeout(250); } };
  const fermerMenu = async () => { if (await p.locator('#menu').isVisible()) await p.click('#m-fermer'); };
  const missions = () => p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.missions') || 'null'));
  const etapes = () => p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.centrages') || '[]'));
  const sansModif = t => t.map(e => { const c = { ...e }; delete c.modifie; return c; }).sort((x, y) => (x.id < y.id ? -1 : 1));
  const position = async () => p.textContent('#btn-liste');
  const nomMission = async () => { await menu(); const t = [await p.$eval('#m-mission', x => x.value || x.placeholder), await p.textContent('#m-mission-nom')]; return t; }; // v1.28 (C142) : zone de saisie
  const recharger = async () => { await p.reload(); await p.waitForFunction(() => window.__app); };
  // anciennes données (format 1.12) : étapes sans champ « mission »
  const base = await etat();
  const mk = (id, date, vol, cree, extra = {}) => ({ ...JSON.parse(JSON.stringify(base)), id, date, vol, trajet: 'AAAA-BBBB', cree, modifie: cree, ...extra });
  const donnees112 = (fdm) => [
    mk('v-1', '05/12/26', '1', 1000, { trajet: 'AAAA-BBBB', fdm, charges: { Pax: { O82: 2 } } }),
    mk('v-2', '05/12/26', '2', 2000, { trajet: 'BBBB-CCCC', fdm, charges: { Pax: { O83: 3, Q83: 40 } } }),
    mk('v-3', '06/12/26', '1', 3000, { trajet: 'CCCC-AAAA' }),
  ];
  const poser112 = (t, reglages) => p.evaluate(([t, r]) => {
    localStorage.clear();
    localStorage.setItem('centrage-dash8.centrages', JSON.stringify(t));
    localStorage.setItem('centrage-dash8.courant', 'v-2');
    localStorage.setItem('centrage-dash8.synchro', JSON.stringify(r));
  }, [t, reglages]);

  console.log('— Passage en 1.13 : conversion des données 1.12');
  const avecFdm = donnees112('023/2030');
  await poser112(avecFdm, { tri: 'ABC', fdm: '023/2030', mdp: MDP_TEST });
  await recharger();
  const m1 = await missions();
  verif('avec FDM : une seule mission, celle du FDM enregistré', m1 && m1.map(m => [m.id, m.fdm, m.nom]), [['anciennes', '023/2030', '']]);
  verif('avec FDM : rien n\'est perdu (mêmes étapes, même contenu)', sansModif(await etapes()), sansModif(avecFdm));
  verif('copie des anciennes données effacée après vérification', await p.evaluate(() => localStorage.getItem('centrage-dash8.copie-avant-1.13')), null);
  verif('nom affiché « FDM 023/2030 », N° de FDM du menu = celui de la mission', [...await nomMission(), await p.inputValue('#m-fdm')], ['FDM 023/2030', '', '023/2030']);
  await fermerMenu();
  verif('même étape ouverte, « Étape n / N » sur les 3 étapes', [(await etat()).id, await position()], ['v-2', 'Étape 2 / 3']);
  const sansFdm = donnees112(undefined);
  await poser112(sansFdm, { tri: 'ABC' });
  await recharger();
  verif('sans FDM : une mission « Mission du JJ/MM » (date de la 1re étape)', (await missions()).map(m => [m.fdm, m.nom]), [['', 'Mission du 05/12']]);
  verif('sans FDM : rien n\'est perdu', sansModif(await etapes()), sansModif(sansFdm));
  verif('sans FDM : nom affiché', (await nomMission())[0], 'Mission du 05/12');
  await fermerMenu();
  // panne simulée
  await poser112(avecFdm, { tri: 'ABC', fdm: '023/2030', mdp: MDP_TEST });
  await p.evaluate(() => sessionStorage.setItem('panne-missions', '1'));
  await recharger();
  verif('panne de conversion : l\'appli marche avec les anciennes données', [await position(), (await etat()).id, sansModif(await etapes()), await missions()], ['Étape 2 / 3', 'v-2', sansModif(avecFdm), null]);
  vrai('panne de conversion : copie des anciennes données gardée', (await p.evaluate(() => localStorage.getItem('centrage-dash8.copie-avant-1.13'))) !== null);
  verif('panne de conversion : mission affichée quand même', (await nomMission())[0], 'FDM 023/2030');
  await fermerMenu();
  await p.evaluate(() => sessionStorage.removeItem('panne-missions'));
  await recharger();
  verif('au démarrage suivant : conversion faite, rien de perdu', [(await missions()).map(m => m.id), sansModif(await etapes()), await p.evaluate(() => localStorage.getItem('centrage-dash8.copie-avant-1.13'))], [['anciennes'], sansModif(avecFdm), null]);

  console.log('— Menu ☰ : section Mission');
  await menu();
  verif('ordre des sections : Feuille, Mission, Connexion mission, Historique, Mot de passe, Fermer', await p.$$eval('#menu > *', t => t.map(x => x.id)), ['sec-feuille', 'sec-mission', 'sec-connexion', 'sec-hist', 'sec-masses', 'sec-mdp', 'm-fermer']);
  // v1.25 (C130) : titre « Masse et Centrage Missions » en bandeau bleu marine, texte blanc ; (C131) bouton « Charger Mission »
  verif('section Mission : titre en bandeau (majuscules, blanc), nom en gros, bouton « Charger Mission »', await p.evaluate(() => {
    const h = document.querySelector('#sec-mission h4'), cs = getComputedStyle(h);
    return [h.textContent, cs.textTransform, cs.color, cs.backgroundColor, parseFloat(getComputedStyle(document.querySelector('#m-mission')).fontSize) >= 20, document.querySelector('#m-charger').textContent];
  }), ['Masse et Centrage Missions', 'uppercase', 'rgb(255, 255, 255)', 'rgb(19, 41, 75)', true, 'Charger Mission']);
  await p.screenshot({ path: path.join(RACINE, 'tests', 'sorties', 'missions-menu.png') });

  console.log('— Nouvelle mission');
  const nouvelle = async ({ fdm = '', nom = '' }) => {
    await menu(); await p.click('#m-charger'); if (await p.locator('#sv-oui').count()) await p.click('#sv-oui'); /* v1.25 (C131) : Charger Mission ; modifications sauvegardées */ await p.click('#mi-n');
    if (fdm) { await p.locator('#nm-fdm').pressSequentially(fdm); }
    if (nom) await p.fill('#nm-nom', nom);
    await p.click('#nm-ok');
  };
  const avant = await etat();
  await nouvelle({});
  verif('ni FDM ni nom : refusé, message clair', [await p.textContent('#nm-msg'), (await missions()).length], ['Tape un n° de FDM ou un nom (au moins l\'un des deux).', 1]);
  verif('fenêtre « Nouvelle mission » : FDM au clavier chiffres, Annuler rouge', [await p.getAttribute('#nm-fdm', 'inputmode'), (await p.getAttribute('#nm-non', 'class')).includes('annuler')], ['numeric', true]);
  await p.click('#nm-non');
  await p.click('#mi-f');
  await p.selectOption('#indicatif', 'MILAN 79'); await p.click('#versions [data-version="ECA"]');
  await nouvelle({ fdm: '024' });
  const mA = (await missions()).find(m => m.fdm === `024/${annee}`);
  verif('FDM « 024 » → mission « FDM 024/année » ouverte, étape 1 / 1', [!!mA, (await nomMission())[0], await p.inputValue('#m-fdm')], [true, `FDM 024/${annee}`, `024/${annee}`]);
  await fermerMenu();
  const e0 = await etat();
  verif('nouvelle mission vide : avion et version de la précédente, le reste vide', [await position(), e0.indicatif, e0.version, e0.mission, e0.trajet, Object.keys(e0.charges.ECA || {}).length, e0.carbu.dl], ['Étape 1 / 1', 'MILAN 79', 'ECA', mA.id, '', 0, null]);
  verif('l\'ancienne mission est intacte', sansModif((await etapes()).filter(e => !e.mission)).map(e => e.id), ['v-1', 'v-2', 'v-3']);
  // mission A : 2 étapes chargées
  await p.click('#versions [data-version="Pax"]');
  await p.click('[data-k="siege:0:0"]'); await p.click('[data-k="siege:0:1"]'); await p.fill('#trajet', 'LFAA-LFBB'); await p.click('#v-dl'); await pave('3000'); await p.click('#pv-ok');
  await p.click('#btn-liste'); await p.click('#l-n'); await p.click('#et-oui');
  await p.click('[data-k="siege:3:2"]'); await p.fill('#trajet', 'LFBB-LFCC'); await p.click('#v-dl'); await pave('2500'); await p.click('#pv-ok');
  verif('mission A : 2 étapes', await position(), 'Étape 2 / 2');
  await nouvelle({ fdm: '024' });
  vrai('FDM en double refusé dans « Nouvelle mission », proposition d\'ouvrir l\'autre', (await p.textContent('#nm-msg')).includes('déjà celui de la mission « FDM 024/') && await p.locator('#nm-autre').count() === 1, await p.textContent('#nm-msg'));
  await p.fill('#nm-fdm', '');
  await p.fill('#nm-nom', 'Préparation Corse'); await p.click('#nm-ok');
  const mB = (await missions()).find(m => m.nom === 'Préparation Corse');
  verif('mission par nom : créée et ouverte, sans FDM', [!!mB, mB && mB.fdm, (await nomMission())[0], await p.inputValue('#m-fdm')], [true, '', 'Préparation Corse', '']);
  await fermerMenu();
  // mission B : chargement différent, 3 étapes
  await p.click('[data-k="siege:5:0"]'); await p.click('[data-k="siege:5:1"]'); await p.click('[data-k="siege:5:2"]'); await p.fill('#trajet', 'LFXX-LFYY');
  await p.click('#btn-liste'); await p.click('#l-n'); await p.click('#et-non'); await p.click('[data-k="co"]');
  await p.click('#btn-liste'); await p.click('#l-n'); await p.click('#et-oui');
  verif('mission B : 3 étapes, « Étape n / N » limité à la mission', await position(), 'Étape 3 / 3');
  // FDM déjà pris, tapé dans le menu
  await menu(); await p.locator('#m-fdm').pressSequentially('024'); await p.$eval('#m-fdm', el => el.blur());
  verif('FDM en double tapé dans le menu : refusé, fenêtre claire avec « Ouvrir cette mission »', [await p.locator('#fenetre').isVisible(), (await p.textContent('#fenetre')).includes('déjà celui d\'une autre mission'), await p.locator('#fp-ouvrir').count(), (await missions()).find(m => m.id === mB.id).fdm], [true, true, 1, '']);
  await p.click('#fp-f');
  await menu();
  verif('champ FDM remis à la valeur de la mission', await p.inputValue('#m-fdm'), '');
  await p.locator('#m-fdm').pressSequentially('025'); await p.$eval('#m-fdm', el => el.blur());
  verif('FDM saisi plus tard : le nom reste dans la zone de saisie (v1.28)', await nomMission(), ['Préparation Corse', '']);
  await fermerMenu();

  console.log('— Changer de mission sans rien perdre');
  const photo = async () => ({ etapes: sansModif(await etapes()), calc: await p.evaluate(() => { const r = window.__app.calcul(); return r.ok ? [r.c.H35, r.c.H39, r.c.H43] : null; }), id: (await etat()).id });
  const pB = await photo();
  await menu(); await p.click('#m-charger'); if (await p.locator('#sv-oui').count()) await p.click('#sv-oui'); /* v1.25 (C131) : Charger Mission ; modifications sauvegardées */
  const lignes = await p.$$eval('#mi-liste > div', t => t.map(x => [x.querySelector('.mi-nom').textContent, !!x.querySelector('.marque.ouvert'), x.querySelector('.mi-info').textContent.replace(/modifiée le .*/, 'modifiée')]));
  verif('liste : la plus récente en haut, ouverte marquée ; trajet 1re → dernière, date, nombre d\'étapes', lignes.map((l, k) => (k ? l : l.slice(0, 2))), [
    [`FDM 025/${annee}`, true],
    [`FDM 024/${annee}`, false, `LFAA-LFBB → LFBB-LFCC · ${e0.date} · 2 étapes · modifiée`],
    ['FDM 023/2030', false, 'AAAA-BBBB → CCCC-AAAA · 05/12/26 · 3 étapes · modifiée'],
  ]);
  vrai('mission B : trajet de la 1re étape → dernière (« … » si vide), 3 étapes', /^LFXX-LFYY → .* · 3 étapes · modifiée$/.test((lignes[0] || [])[2] || ''), (lignes[0] || [])[2]);
  verif('Fermer rouge ; pas de « Supprimer » sur la mission ouverte', [(await p.getAttribute('#mi-f', 'class')).includes('annuler'), await p.locator(`[data-mi-suppr="${mB.id}"]`).count(), await p.locator('[data-mi-suppr]').count()], [true, 0, 2]);
  await p.screenshot({ path: path.join(RACINE, 'tests', 'sorties', 'missions-fenetre.png') });
  await p.click(`[data-mi-ouvrir="${mA.id}"]`);
  const pA = await photo();
  verif('mission A ouverte : sa dernière étape, 2 / 2', [await position(), (await etat()).trajet], ['Étape 2 / 2', 'LFBB-LFCC']);
  verif('ouvrir A ne touche aucune étape (même contenu partout)', pA.etapes, pB.etapes);
  await p.click('#btn-liste');
  verif('« Étape n / N » : liste des seules étapes de A', await p.locator('#l-liste [data-id]').count(), 2);
  await p.click('#l-f');
  // glissé limité à la mission
  const glisser = async (dx) => {
    const r = await p.$eval('#masses', x => { const q = x.getBoundingClientRect(); return [(q.left + q.right) / 2, (q.top + q.bottom) / 2]; });
    await p.mouse.move(r[0], r[1]); await p.mouse.down();
    for (let k = 1; k <= 10; k++) await p.mouse.move(r[0] + dx * k / 10, r[1]);
    await p.mouse.up(); await p.waitForTimeout(500);
  };
  await glisser(-220);
  verif('glissé à la dernière étape de A : rebond, on reste dans A', [await position(), (await etat()).mission], ['Étape 2 / 2', mA.id]);
  await glisser(220);
  verif('glissé vers la droite : étape 1 de A', [await position(), (await etat()).trajet], ['Étape 1 / 2', 'LFAA-LFBB']);
  await glisser(220);
  verif('glissé à la 1re étape : rebond, jamais dans une autre mission', [await position(), (await etat()).mission], ['Étape 1 / 2', mA.id]);
  await p.click('#et-suiv');
  await menu(); await p.click('#m-charger'); if (await p.locator('#sv-oui').count()) await p.click('#sv-oui'); /* v1.25 (C131) : Charger Mission ; modifications sauvegardées */ await p.click(`[data-mi-ouvrir="${mB.id}"]`);
  const pB2 = await photo();
  verif('retour à B : même étape, mêmes calculs, aucune perte', [pB2.id, pB2.calc, pB2.etapes], [pB.id, pB.calc, pB.etapes]);
  await menu(); await p.click('#m-charger'); if (await p.locator('#sv-oui').count()) await p.click('#sv-oui'); /* v1.25 (C131) : Charger Mission ; modifications sauvegardées */ await p.click(`[data-mi-ouvrir="${mA.id}"]`);
  verif('retour à A : mêmes calculs', (await photo()).calc, pA.calc);

  console.log('— Rechargement de l\'appli');
  await recharger();
  verif('rechargement : même mission, même étape', [(await etat()).mission, (await etat()).id, await position()], [mA.id, pA.id, 'Étape 2 / 2']);

  console.log('— Synchro par mission (faux NAS)');
  const appels0 = s.etat.appelsNas, avantMaj = sansModif(await etapes()).filter(e => e.mission !== mA.id);
  await menu(); await p.click('#m-exporter'); await p.waitForFunction(() => !document.querySelector('#m-exporter').disabled);
  verif('Exporter la mission A : 2 étapes', await toast(), 'Mission exportée : 2 étapes.');
  const nas = s.etat.nas.missions;
  verif('sur le NAS : seulement la mission A, avec ses 2 étapes', [Object.keys(nas), Object.keys((nas[`024/${annee}`] || {}).etapes || {}).length], [[`024/${annee}`], 2]);
  verif('l\'export de A ne touche aucune autre mission de l\'iPad', sansModif(await etapes()).filter(e => e.mission !== mA.id), avantMaj);
  vrai('le champ « mission » (propre à l\'iPad) n\'est pas envoyé', !JSON.stringify(nas).includes(mA.id));
  vrai('Exporter : des appels au faux NAS (jamais le vrai)', s.etat.appelsNas > appels0);
  // mission sans FDM : aucun appel
  await nouvelle({ nom: 'Mission du 30/11' }); // v1.54 (C194) : nom qui n'est pas une clé de partage
  await menu();
  verif('mission sans FDM : le menu dit « Saisis un n° de FDM ou un nom de mission pour exporter ou importer » (v1.28)', (await p.textContent('#m-etat')).includes('Saisis un n° de FDM ou un nom de mission pour exporter ou importer'), true);
  const appels1 = s.etat.appelsNas;
  await p.click('#m-exporter');
  verif('mission sans FDM : Exporter sans aucun appel au NAS, message clair', [await toast(), s.etat.appelsNas - appels1], ['Saisis un n° de FDM ou un nom de mission avant d\'exporter : rien n\'est envoyé.', 0]);
  await p.click('#m-importer');
  verif('mission sans FDM : Importer sans aucun appel au NAS, message clair', [await toast(), s.etat.appelsNas - appels1], ['Saisis un n° de FDM ou un nom de mission avant d\'importer : rien ne change.', 0]);
  verif('pas de pastille pour une mission sans FDM', await p.$eval('#pastille-sync', x => x.hidden), true);
  await fermerMenu();

  console.log('— Renommer et supprimer');
  await menu(); await p.click('#m-charger'); if (await p.locator('#sv-oui').count()) await p.click('#sv-oui'); /* v1.25 (C131) : Charger Mission ; modifications sauvegardées */
  await p.click('[data-mi-renommer="anciennes"]');
  await p.fill('#mr-nom', 'Vols de décembre'); await p.click('#mr-ok');
  verif('renommer une mission FDM : nom affiché FDM, nouveau nom en petit', await p.$eval('[data-mission="anciennes"]', x => [x.querySelector('.mi-nom').textContent, x.querySelector('.q .note').textContent]), ['FDM 023/2030', 'Vols de décembre']);
  const mC = (await missions()).find(m => m.nom === 'Mission du 30/11');
  await p.click(`[data-mi-renommer="${mC.id}"]`); await p.fill('#mr-nom', ''); await p.click('#mr-ok');
  verif('renommer sans nom (mission sans FDM) : refusé', await p.textContent('#mr-msg'), 'Tape un nom.');
  await p.fill('#mr-nom', 'Préparation'); await p.click('#mr-ok');
  verif('renommer une mission sans FDM', await p.$eval(`[data-mission="${mC.id}"] .mi-nom`, x => x.textContent), 'Préparation');
  const nbB = (await etapes()).filter(e => e.mission === mB.id).length;
  await p.click(`[data-mi-suppr="${mB.id}"]`);
  verif('Supprimer : confirmation rouge (étapes comptées, rien sur le NAS)', [(await p.getAttribute('#ms-oui', 'class')).includes('annuler'), (await p.textContent('#fenetre')).includes(`ses ${nbB} étapes seront effacées de cet iPad`), (await p.textContent('#fenetre')).includes('Rien n\'est effacé sur le NAS')], [true, true, true]);
  await p.click('#ms-non');
  verif('Annuler : rien de supprimé', [(await missions()).length, (await etapes()).filter(e => e.mission === mB.id).length], [4, nbB]);
  const autres = sansModif(await etapes()).filter(e => e.mission !== mB.id);
  await p.click(`[data-mi-suppr="${mB.id}"]`); await p.click('#ms-oui');
  verif('Supprimer : mission et étapes effacées, les autres intactes', [(await missions()).map(m => m.id).includes(mB.id), (await etapes()).filter(e => e.mission === mB.id).length, sansModif(await etapes()).filter(e => e.mission !== mB.id)], [false, 0, autres]);
  await p.click('#mi-f');
  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S)` : ''}.`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})().catch(err => { console.error(err); process.exit(2); });
