// v1.27 : sauvegarde des missions sur l'iPad (C138 « Effacer toutes les Étapes » = page blanche, la mission sauvegardée
// reste ; C139 boutons en couleur ; C140 mission importée = sauvegardée ; C134 pastille verte après « Importer » du
// bandeau), ECA absent sur les MILAN 73 / 74 (C137), clignotement de la case max Sans Carburant du jour (C135).
// Deux iPads simulés sur le faux NAS (jamais le vrai). Exemples INVENTÉS (trigrammes ABC / XYZ, mot de passe inventé).
// Lancer : outils/nodew.sh tests/v127.test.cjs   (--captures : captures 1080 × 810 dans donnees-privees/captures-v127)
const path = require('node:path');
const fs = require('node:fs');
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
const { MDP_TEST } = require('./faux-nas.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (detail ? ` [${detail}]` : ''), !!cond, true);
const CAPT = process.env.CAPTURES || process.argv.includes('--captures') ? path.join(__dirname, '..', 'donnees-privees', 'captures-v127') : null;
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const FDM = '031/2030';
const etape = (id, version, indicatif, ch, maxJour = {}, o = {}) => ({
  id, cree: 1, modifie: 2, version, indicatif, trajet: 'LFAA-LFBB', vol: '1', date: '21/12/26', equipage: '', carbu: { dl: 5000, etape: 1000 },
  maxJour: { [version]: maxJour }, charges: { [version]: ch }, bagages: {}, sieges: {}, cdm: [], conditions: [], si: [], notes: [], prepare: '', approuve: '', clignote: false,
  fdm: '', mission: o.mission || 'm-t', ordreSieges: 2,
});

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const ipad = async (ip, tri, horloge = false) => {
    const ctx = await nouvelIpad(b, s, ip);
    const p = await ctx.newPage();
    p.on('pageerror', e => /action=revision due to access control/.test(e.message) || erreurs.push(`${ip} : ${e.message}`)); // v1.52 : WebKit le dit quand un rechargement coupe la demande de rév.
    await p.setViewportSize({ width: 1080, height: 810 });
    if (horloge) await p.clock.install();
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    await p.evaluate(([t, m]) => localStorage.setItem('centrage-dash8.synchro', JSON.stringify({ tri: t, mdp: m })), [tri, MDP_TEST]);
    await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); });
    return p;
  };
  const P = await ipad('ipad-v127', 'ABC');
  const menu = async p => { if (await p.locator('#menu').isHidden()) { await p.click('#btn-menu'); await p.waitForTimeout(200); } };
  const fermerMenu = async p => { if (await p.locator('#menu').isVisible()) await p.click('#m-fermer'); };
  const etat = p => p.evaluate(() => window.__app.etat());
  const sauvegardes = p => p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.sauvegardes') || '{}'));
  const missions = p => p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.missions') || '[]'));
  const nonSauve = async p => { await menu(p); const v = await p.isVisible('#m-nonsauve'); await fermerMenu(p); return v; };
  const nomMenu = async p => { await menu(p); const t = await p.$eval('#m-mission', x => x.value || x.placeholder); await fermerMenu(p); return t; }; // v1.28 : zone de saisie
  const siege = async (p, k) => { await fermerMenu(p); await p.click(`[data-k="${k}"]`); await p.waitForTimeout(60); };
  const nouvelle = async (p, { nom = '', fdm = '' }) => {
    await menu(p); await p.click('#m-nouvelle');
    if (await p.locator('#sv-oui').count()) await p.click('#sv-oui');
    if (fdm) await p.locator('#nm-fdm').pressSequentially(fdm);
    if (nom) await p.fill('#nm-nom', nom);
    await p.click('#nm-ok'); await p.waitForTimeout(150);
  };
  const effacer = async p => { await fermerMenu(p); await p.click('#btn-corbeille'); await p.click('#cb-tout'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */; await p.waitForTimeout(150); };
  const ouvrirListe = async p => { await menu(p); await p.click('#m-charger'); await p.waitForTimeout(150); };
  const liste = p => p.$$eval('#mi-liste [data-mission]', t => t.map(x => [x.dataset.mission, x.querySelector('.mi-nom').textContent]));
  const contenu = e => JSON.stringify([e.charges, e.sieges || {}]);

  console.log('— C139 : boutons de la mission');
  await menu(P);
  const bt = await P.$$eval('#sec-mission .m-doc button', t => t.map(x => { const c = getComputedStyle(x), r = x.getBoundingClientRect(); return [x.textContent, c.backgroundColor, c.color, Number(c.fontWeight) >= 700, c.fontSize, Math.round(r.height)]; }));
  verif('3 boutons : libellés, couleur pleine, texte blanc gras, taille 13,5 px (inchangée)', bt.map(x => x.slice(0, 5)), [
    ['Nouvelle Mission', 'rgb(21, 128, 61)', 'rgb(255, 255, 255)', true, '13.5px'],
    ['Sauvegarde Mission', 'rgb(30, 111, 217)', 'rgb(255, 255, 255)', true, '13.5px'], // v1.28 (C143) : bleu vif
    ['Charger Mission', 'rgb(180, 83, 9)', 'rgb(255, 255, 255)', true, '13.5px']]);
  vrai('même hauteur pour les 3 boutons', new Set(bt.map(x => x[5])).size === 1, JSON.stringify(bt.map(x => x[5])));
  vrai('menu sans défilement', await P.$eval('#menu', m => m.scrollHeight <= m.clientHeight));
  await fermerMenu(P);

  console.log('— C138 : 3 missions sauvegardées, effacées, rechargées une par une');
  const noms = ['Mission Alpha', 'Mission Bravo', 'Mission Charlie'];
  const sieges = [['siege:1:0'], ['siege:2:0', 'siege:2:1'], ['siege:3:0', 'siege:3:1', 'siege:4:0']];
  const gardees = {};
  for (let i = 0; i < 3; i++) {
    await nouvelle(P, { nom: noms[i] });
    for (const k of sieges[i]) await siege(P, k);
    await P.fill('#trajet', `LFA${i}-LFB${i}`); await P.press('#trajet', 'Tab');
    await menu(P); await P.click('#m-sauver'); await P.waitForTimeout(120);
    const e = await etat(P);
    gardees[e.mission] = { nom: noms[i], contenu: contenu(e), trajet: e.trajet, n: (await sauvegardes(P))[e.mission].etapes.length };
    await effacer(P);
    vrai(`${noms[i]} : « Effacer toutes les Étapes » sans modification → page blanche après la seule confirmation (v1.28), pas de question Sauvegarder`, !(await P.locator('#sv-oui').count()) && (await etat(P)).mission !== e.mission);
  }
  const ids = Object.keys(gardees);
  const e0 = await etat(P);
  verif('page blanche : étape 1 / 1, sans trajet ni chargement, sans nom', [await P.textContent('#btn-liste'), e0.trajet, Object.values(e0.charges).flatMap(Object.keys).length, await nomMenu(P)], ['Étape 1 / 1', '', 0, 'Mission sans nom']);
  const sv = await sauvegardes(P);
  verif('les 3 sauvegardes sont intactes (nom, trajet)', ids.map(id => [sv[id].mission.nom, sv[id].etapes[0].trajet]), ids.map(id => [gardees[id].nom, gardees[id].trajet]));
  await ouvrirListe(P);
  const l = await liste(P);
  vrai('Charger Mission : les 3 missions avec leur nom', ids.every(id => l.some(([x, nm]) => x === id && nm === gardees[id].nom)), JSON.stringify(l));
  if (CAPT) await P.screenshot({ path: path.join(CAPT, '2-charger-mission-3-missions.png') });
  await P.click('#mi-f');
  for (const id of ids) {
    // (la page blanche vide quittée n'est pas gardée : elle n'a ni nom ni contenu)
    const autresSv = async () => JSON.stringify(Object.fromEntries(Object.entries(await sauvegardes(P)).filter(([k, v]) => k !== id && v.mission.nom)));
    const autres = await autresSv();
    await ouvrirListe(P); await P.click(`[data-mi-ouvrir="${id}"]`); await P.waitForTimeout(200);
    const e = await etat(P);
    verif(`${gardees[id].nom} rechargée : complète, avec son nom, rien de « non sauvegardé »`, [e.mission, contenu(e), e.trajet, await nomMenu(P), await nonSauve(P)], [id, gardees[id].contenu, gardees[id].trajet, gardees[id].nom, false]);
    verif(`${gardees[id].nom} rechargée : les autres sauvegardes n'ont pas bougé`, await autresSv(), autres);
  }
  const [A1, B1, C1] = ids;

  console.log('— C138 : question avant « Effacer toutes les Étapes » quand il y a des modifications');
  await ouvrirListe(P); await P.click(`[data-mi-ouvrir="${A1}"]`); await P.waitForTimeout(150);
  const svA = JSON.stringify((await sauvegardes(P))[A1]);
  await siege(P, 'siege:6:0');
  const modifie = contenu(await etat(P));
  await effacer(P);
  verif('fenêtre « Sauvegarder la mission en cours sur l\'iPad ? » : 3 boutons', [await P.textContent('#fenetre h2'), await P.$$eval('#fenetre .actions button', t => t.map(x => x.textContent))], ['Sauvegarder la mission en cours sur l\'iPad ?', ['Sauvegarder', 'Ne pas sauvegarder', 'Annuler']]);
  await P.click('#sv-annuler'); await P.waitForTimeout(100);
  verif('Annuler : rien ne change (même mission, modification gardée)', [(await etat(P)).mission, contenu(await etat(P)), await nonSauve(P)], [A1, modifie, true]);
  await effacer(P); await P.click('#sv-non'); await P.waitForTimeout(150);
  verif('Ne pas sauvegarder : page blanche ; la mission garde sa dernière sauvegarde', [(await etat(P)).mission !== A1, JSON.stringify((await sauvegardes(P))[A1]), (await missions(P)).find(m => m.id === A1).nom], [true, svA, gardees[A1].nom]);
  await ouvrirListe(P); await P.click(`[data-mi-ouvrir="${A1}"]`); await P.waitForTimeout(150);
  verif('rouverte : telle qu\'à sa sauvegarde (la modification n\'y est pas)', [contenu(await etat(P)), await nonSauve(P)], [gardees[A1].contenu, false]);
  await ouvrirListe(P); await P.click(`[data-mi-ouvrir="${B1}"]`); await P.waitForTimeout(150);
  await siege(P, 'siege:7:0');
  const modB = contenu(await etat(P));
  await effacer(P); await P.click('#sv-oui'); await P.waitForTimeout(150);
  verif('Sauvegarder : page blanche ; la sauvegarde contient la modification', [(await etat(P)).mission !== B1, JSON.stringify([(await sauvegardes(P))[B1].etapes[0].charges, (await sauvegardes(P))[B1].etapes[0].sieges || {}])], [true, modB]);
  gardees[B1].contenu = modB;

  console.log('— Supprimer une mission : seulement depuis Charger Mission, avec confirmation');
  await fermerMenu(P); await P.click('#btn-corbeille');
  vrai('Poubelle : plus de « Supprimer la mission » (Effacer = page blanche)', !(await P.textContent('#fenetre')).includes('Supprimer la mission') && (await P.textContent('#cb-tout b')) === 'Effacer toutes les Étapes', await P.textContent('#cb-tout'));
  await P.click('#cb-annuler');
  await ouvrirListe(P); await P.click(`[data-mi-suppr="${C1}"]`);
  verif('Supprimer : confirmation', await P.textContent('#fenetre h2'), 'Supprimer la mission ?');
  await P.click('#ms-non'); await P.waitForTimeout(100);
  vrai('Annuler : la mission reste', (await liste(P)).some(([x]) => x === C1) && !!(await sauvegardes(P))[C1]);
  await P.click(`[data-mi-suppr="${C1}"]`); await P.click('#ms-oui'); await P.waitForTimeout(150);
  const sv2 = await sauvegardes(P);
  verif('Supprimer confirmé : mission et sauvegarde effacées, les 2 autres intactes', [(await liste(P)).some(([x]) => x === C1), !!sv2[C1], [A1, B1].map(id => sv2[id].mission.nom)], [false, false, [gardees[A1].nom, gardees[B1].nom]]);
  await P.click('#mi-f');

  console.log('— C140 / C134 : import depuis un 2e iPad (faux NAS)');
  const X = await ipad('ipad-x', 'XYZ'), Y = await ipad('ipad-y', 'KLM', true);
  // iPad X : mission avec n° de FDM, exportée
  await nouvelle(X, { fdm: '0312030' });
  await siege(X, 'siege:1:0'); await siege(X, 'siege:1:1');
  await menu(X); await X.click('#m-exporter'); await X.waitForFunction(() => /exportée/.test(document.querySelector('#toast').textContent), null, { timeout: 8000 });
  // iPad Y : une mission locale sauvegardée, puis une nouvelle mission avec le même n° de FDM, puis Importer
  await nouvelle(Y, { nom: 'Locale Y' }); await siege(Y, 'siege:5:0'); await menu(Y); await Y.click('#m-sauver'); await Y.waitForTimeout(100);
  const locale = (await etat(Y)).mission, svLocale = JSON.stringify((await sauvegardes(Y))[locale]);
  await nouvelle(Y, { fdm: '0312030' });
  const mY = (await etat(Y)).mission;
  await menu(Y); await Y.click('#m-importer'); await Y.waitForFunction(() => /importée/.test(document.querySelector('#toast').textContent), null, { timeout: 8000 });
  const eY = await etat(Y), svY = (await sauvegardes(Y))[mY];
  verif('importée : la version de X devient la sauvegarde de la mission (pas de « non sauvegardé »)', [eY.mission, JSON.stringify(svY.etapes.map(e => e.charges)), await nonSauve(Y)], [mY, JSON.stringify([eY.charges]), false]);
  await ouvrirListe(Y);
  vrai('visible dans Charger Mission', (await liste(Y)).some(([x, nm]) => x === mY && nm === `FDM ${FDM}`), JSON.stringify(await liste(Y)));
  await Y.click('#mi-f');
  verif('l\'autre mission de l\'iPad (« Locale Y ») ne bouge pas', JSON.stringify((await sauvegardes(Y))[locale]), svLocale);
  // Y modifie et sauvegarde ; X exporte une nouvelle version ; Importer : confirmation habituelle, puis la sauvegarde est remplacée
  await siege(Y, 'siege:9:0'); await menu(Y); await Y.click('#m-sauver'); await Y.waitForTimeout(100);
  await siege(X, 'siege:2:0'); await menu(X); await X.click('#m-exporter'); await X.waitForFunction(() => /exportée/.test(document.querySelector('#toast').textContent) && !document.querySelector('#m-exporter').disabled, null, { timeout: 8000 });
  await fermerMenu(X); const eX = await etat(X);
  await menu(Y); await Y.click('#m-importer'); await Y.waitForSelector('#cf-texte', { timeout: 8000 });
  verif('sauvegarde déjà là avec des modifications : la confirmation habituelle', await Y.textContent('#cf-texte'), 'Tes modifications depuis ton dernier export seront perdues. Importer quand même ?');
  await Y.click('#cf-oui'); await Y.waitForFunction(() => /importée/.test(document.querySelector('#toast').textContent), null, { timeout: 8000 });
  verif('après confirmation : la sauvegarde est remplacée par la version de X', [JSON.stringify((await sauvegardes(Y))[mY].etapes.map(e => e.charges)), JSON.stringify((await etat(Y)).charges), await nonSauve(Y)], [JSON.stringify([eX.charges]), JSON.stringify(eX.charges), false]);
  verif('« Locale Y » toujours intacte', JSON.stringify((await sauvegardes(Y))[locale]), svLocale);
  // bandeau « Nouvelle version exportée par XYZ » puis « Importer » du bandeau : pastille verte (C134)
  await siege(X, 'siege:3:0'); await menu(X); await X.click('#m-exporter'); await X.waitForFunction(() => /exportée/.test(document.querySelector('#toast').textContent) && !document.querySelector('#m-exporter').disabled, null, { timeout: 8000 });
  await fermerMenu(X); const eX2 = await etat(X);
  await fermerMenu(Y); await Y.clock.fastForward(30000); await Y.waitForTimeout(500);
  const ban = await Y.evaluate(() => { const z = document.querySelector('#bandeau-autre'); return z.hidden ? null : document.querySelector('#ba-texte').textContent; });
  vrai('bandeau « Nouvelle version exportée par XYZ à hh:mm »', /^Nouvelle version exportée par XYZ à \d\d:\d\d$/.test(ban || ''), ban);
  await Y.click('#ba-importer');
  await Y.waitForFunction(() => /importée/.test(document.querySelector('#toast').textContent), null, { timeout: 8000 }); await Y.waitForTimeout(300);
  const pastille = await Y.evaluate(() => { const x = document.querySelector('#pastille-sync'); return x.hidden ? 'aucune' : x.className.replace('pastille-sync ', ''); });
  verif('C134 Importer du bandeau : pastille ☰ verte, version de X sauvegardée, pas de « non sauvegardé »', [pastille, JSON.stringify((await sauvegardes(Y))[mY].etapes.map(e => e.charges)), await nonSauve(Y)], ['vert', JSON.stringify([eX2.charges]), false]);
  await Y.waitForTimeout(400);
  verif('la pastille reste verte (l\'écran redessiné ne change rien à exporter)', await Y.evaluate(() => document.querySelector('#pastille-sync').className.replace('pastille-sync ', '')), 'vert');

  console.log('— C137 : ECA absent sur les MILAN 73 / 74');
  const charger = async (p, e) => {
    await p.evaluate(t => { localStorage.setItem('centrage-dash8.missions', JSON.stringify([{ id: 'm-t', nom: 'Essai', fdm: '', cree: 1 }])); localStorage.setItem('centrage-dash8.centrages', JSON.stringify([t])); localStorage.setItem('centrage-dash8.courant', t.id); localStorage.removeItem('centrage-dash8.sauvegardes'); }, e);
    await p.reload(); await p.waitForFunction(() => window.__app); await p.waitForTimeout(150);
  };
  await charger(P, etape('e-eca', 'ECA', 'MILAN 75', {}));
  const opts = await P.$$eval('#indicatif option', t => t.map(o => [o.value, o.disabled, o.textContent]));
  verif('en ECA : MILAN 73 et 74 plus proposés (grisés), 75 à 80 proposés', opts.map(o => [o[0], o[1]]), [['MILAN 73', true], ['MILAN 74', true], ...[75, 76, 77, 78, 79, 80].map(k => [`MILAN ${k}`, false])]);
  vrai('libellé « pas en ECA » sur 73 / 74', opts[0][2].endsWith('· pas en ECA') && opts[1][2].endsWith('· pas en ECA') && !opts[2][2].includes('pas en'), JSON.stringify(opts.slice(0, 3)));
  if (CAPT) { await P.$eval('#indicatif', x => { x.size = 8; x.style.cssText += ';position:fixed;left:24px;top:110px;width:auto;height:auto;opacity:1;z-index:99;font-size:18px;background:#fff;border:1px solid #888'; }); await P.screenshot({ path: path.join(CAPT, '3-choix-avion-en-ECA.png') }); await P.reload(); await P.waitForFunction(() => window.__app); }
  await charger(P, etape('e-pax', 'Pax', 'MILAN 73', { O82: 2 }));
  verif('MILAN 73 en Pax : onglet ECA indisponible (comme Pax+Tank)', await P.$$eval('#versions .chip', t => t.map(x => [x.dataset.version, x.classList.contains('off')])), [['Pax', false], ['Pax +Tank', true], ['Fret', true], ['Combi', true], ['Combi + Tank', true], ['ECA', true], ['ABE', false]]); // Fret, Combi : pas sur MR dans le tableur
  await P.click('[data-version="ECA"]'); await P.waitForTimeout(100);
  verif('toucher ECA sur le MILAN 73 : rien ne change, message', [(await etat(P)).version, await P.textContent('#toast')], ['Pax', 'La version ECA n\'existe pas sur le MILAN 73.']);
  for (const av of ['MILAN 75', 'MILAN 80']) {
    await charger(P, etape('e-' + av, 'Pax', av, { O82: 2 }));
    vrai(`${av} : ECA proposé`, !(await P.$eval('[data-version="ECA"]', x => x.classList.contains('off'))));
  }
  const nErr = erreurs.length;
  await charger(P, etape('e-old', 'ECA', 'MILAN 73', { O84: 2 }));
  verif('ancienne étape ECA sur MILAN 73 : ouverte sans planter, message clair, rien de calculé à l\'écran', [erreurs.length - nErr, await P.isVisible('#indispo'), await P.textContent('#indispo'), await P.isVisible('#principal'), (await etat(P)).version], [0, true, 'La version ECA n\'existe pas sur le MILAN 73 : choisis un autre avion ou une autre version.', false, 'ECA']);
  await P.click('[data-version="Pax"]'); await P.waitForTimeout(150);
  verif('puis Pax : l\'écran revient', [await P.isVisible('#indispo'), await P.isVisible('#principal'), (await etat(P)).version], [false, true, 'Pax']);

  console.log('— C135 : alerte « max Sans Carburant du jour » qui clignote');
  const PAX = Object.fromEntries([...Array(15)].map((_, i) => ['O' + (82 + i), 4])); PAX.O101 = 762;
  const anim = sel => P.$eval(sel, x => [x.className, getComputedStyle(x).animationName, getComputedStyle(x).animationDuration, getComputedStyle(x).animationIterationCount]);
  await charger(P, etape('e-zfw1', 'Pax', 'MILAN 80', PAX, { zfw: 27500 }));
  const r1 = await P.evaluate(() => [...window.__app.calcul().rouges]);
  verif('max Sans Carburant du jour 27 500 > max structurale 26 308 : case rouge du tableur (W8)', r1.includes('W8'), true);
  verif('la case « Max conditions du jour » Sans Carburant clignote (1 s, sans fin)', await anim('#v-zfw'), ['v rouge alerte', 'alerte-case', '1s', 'infinite']);
  await charger(P, etape('e-zfw2', 'Pax', 'MILAN 80', PAX, { zfw: 20000 }));
  const r2 = await P.evaluate(() => [...window.__app.calcul().rouges]);
  vrai('masse Sans Carburant au-dessus de la max du jour 20 000 : case rouge du tableur (H35)', r2.includes('H35'), JSON.stringify(r2));
  verif('barre et pastille Sans Carburant clignotent', [await P.$eval('[data-jauge="Sans Carburant"]', g => g.classList.contains('alerte')), (await anim('[data-jauge="Sans Carburant"] .pastille')).slice(1), (await anim('[data-jauge="Sans Carburant"] .fill')).slice(1)], [true, ['alerte-pastille', '1s', 'infinite'], ['alerte-pouls', '1s', 'infinite']]);
  vrai('les autres barres ne clignotent pas', !(await P.$eval('[data-jauge="Décollage"]', g => g.classList.contains('alerte'))));
  vrai('page principale sans défilement', await P.evaluate(() => document.documentElement.scrollHeight <= innerHeight));

  if (CAPT) {
    await nouvelle(P, { nom: 'Mission Alpha' });
    await menu(P); await P.screenshot({ path: path.join(CAPT, '1-menu-3-boutons.png') }); await fermerMenu(P);
  }
  verif('aucune erreur dans la page', erreurs, []);
  await b.close(); s.srv.close();
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S)` : ''}.  (${Math.round((Date.now() - debut) / 1000)} s)`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
