// v1.8 (C37) : synchro entre DEUX iPads simulés (deux navigateurs WebKit séparés) sur un faux NAS local.
// Trigrammes INVENTÉS (ABC, XYZ). Jamais le vrai NAS. Lancer : outils/nodew.sh tests/synchro.test.cjs
// Avec le vrai script PHP en local : sh donnees-privees/nas-centrage-sync/tests/avec-vrai-php.sh
const path = require('node:path');
const { webkit, demarrerServeur, IPAD, RACINE } = require('./commun.cjs');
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
  const ipad = async () => {
    const ctx = await b.newContext({ ...IPAD, viewport: { width: 1080, height: 786 } });
    const p = await ctx.newPage();
    p.on('pageerror', e => erreurs.push(e.message));
    p.on('dialog', d => d.accept());
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    return p;
  };
  const A = await ipad(), B = await ipad();
  const annee = new Date().getFullYear();
  const menu = async p => { if (await p.locator('#menu').isHidden()) { await p.click('#btn-menu'); await p.waitForTimeout(250); } }; // fin du glissement
  const fermerMenu = async p => { if (await p.locator('#menu').isVisible()) await p.click('#m-fermer'); };
  const saisir = async (p, sel, t) => { if (sel.startsWith('#m-')) await menu(p); await p.fill(sel, ''); await p.locator(sel).pressSequentially(t); await p.$eval(sel, el => el.blur()); };
  const pastille = p => p.evaluate(() => { const x = document.querySelector('#pastille-sync'); return x.hidden ? 'aucune' : x.className.replace('pastille-sync ', ''); });
  const toast = p => p.textContent('#toast');
  const maj = async p => { await menu(p); await p.click('#m-maj'); await p.waitForFunction(() => !document.querySelector('#m-maj').disabled); };
  const etat = p => p.evaluate(() => window.__app.etat());
  const dessin = p => p.$$eval('[data-k^="siege:"], [data-k="co"]', t => t.map(x => x.dataset.etat).join(''));
  const histo = p => p.$$eval('#m-hist > div', t => t.map(x => x.textContent.replace(/\d\d:\d\d/, 'hh:mm').replace(/\s+/g, ' ').trim()));

  console.log('— Menu ☰ et réglages');
  verif('aucune pastille sans n° de FDM', await pastille(A), 'aucune');
  await menu(A);
  verif('menu : feuille, connexion, historique, centrages, Fermer', await A.$$eval('#menu > *', t => t.map(x => x.id || x.tagName.toLowerCase()).filter(x => x !== 'label')),
    ['btn-feuille', 'h4', 'div', 'h4', 'm-hist', 'h4', 'm-liste', 'm-fermer']);
  vrai('menu par-dessus l\'écran, depuis la droite, page pas plus haute', await A.evaluate(() => { const m = document.querySelector('#menu').getBoundingClientRect(); return getComputedStyle(document.querySelector('#menu')).position === 'fixed' && Math.abs(m.right - innerWidth) < 1 && document.documentElement.scrollHeight <= innerHeight; }));
  await saisir(A, '#m-tri', 'abc');
  verif('trigramme en majuscules, 3 lettres', await A.inputValue('#m-tri'), 'ABC');
  await saisir(A, '#m-fdm', '23');
  verif('FDM « 23 » → 023/année', await A.inputValue('#m-fdm'), `023/${annee}`);
  await saisir(A, '#m-fdm', '023');
  verif('FDM « 023 » → 023/année', await A.inputValue('#m-fdm'), `023/${annee}`);
  await saisir(A, '#m-fdm', '0232030');
  verif('FDM « 0232030 » tapé en entier → 023/2030 (année modifiable)', await A.inputValue('#m-fdm'), '023/2030');
  verif('FDM : clavier chiffres', await A.getAttribute('#m-fdm', 'inputmode'), 'numeric');
  verif('pastille orange : étape pas encore envoyée', await pastille(A), 'orange');
  await A.click('#m-maj');
  vrai('MAJ sans adresse du NAS : message clair', (await toast(A)).includes('adresse du NAS'));
  await saisir(B, '#m-fdm', '0232030'); await menu(B); await B.click('#m-maj');
  vrai('MAJ sans trigramme : message clair', (await toast(B)).includes('trigramme'));
  await fermerMenu(B);

  console.log('— NAS pas installé');
  await saisir(A, '#m-nas', s.url + 'nas-absent');
  await A.click('#m-fermer');
  await A.click('[data-k="siege:0:0"]'); await A.click('[data-k="siege:1:2"]'); await A.click('[data-k="siege:1:2"]');
  await A.fill('#trajet', 'LFAA-LFBB'); await A.fill('#vol', '12');
  const avantA = await etat(A);
  await maj(A);
  verif('NAS absent : « Le NAS ne répond pas, réessaie plus tard »', await toast(A), 'Le NAS ne répond pas, réessaie plus tard.');
  verif('NAS absent : pastille rouge', await pastille(A), 'rouge');
  verif('NAS absent : rien n\'est perdu', (await etat(A)).charges, avantA.charges);
  vrai('NAS absent : message dans le menu', (await A.textContent('#m-etat')).includes('Le NAS ne répond pas'));

  console.log('— Envoi et réception');
  await saisir(A, '#m-nas', s.url + 'nas');
  await maj(A);
  vrai('MAJ réussie : 1 envoyée', (await toast(A)).startsWith('MAJ faite : 1 envoyée'), await toast(A));
  verif('pastille verte : à jour', await pastille(A), 'vert');
  vrai('« Dernière MAJ hh:mm » et « modifié par ABC »', /Dernière MAJ \d\d:\d\d/.test(await A.textContent('#m-etat')) && (await A.textContent('#m-etat')).includes('modifié par ABC à'));
  verif('historique : une version, actuelle', await histo(A), ['hh:mm · ABC · 2 pax · D/L ' + (await A.textContent('#m-hist .q')).split('D/L ')[1] + 'actuelle']);
  const idEtape = (await etat(A)).id;
  await fermerMenu(A);
  // iPad B (autre trigramme) : reçoit l'étape
  await saisir(B, '#m-tri', 'XYZ'); await saisir(B, '#m-nas', s.url + 'nas');
  await maj(B);
  vrai('B reçoit l\'étape de A', (await toast(B)).includes('1 reçue') && (await B.locator(`#m-liste [data-id="${idEtape}"]`).count()) === 1, await toast(B));
  await B.click(`#m-liste [data-ouvrir="${idEtape}"]`);
  const eB = await etat(B);
  verif('B : même identifiant, mêmes cases, même ligne vol', [eB.id, eB.charges, eB.trajet, eB.vol, eB.fdm], [idEtape, avantA.charges, 'LFAA-LFBB', '12', '023/2030']);
  verif('B : même dessin siège par siège', await dessin(B), await dessin(A));
  await menu(B);
  vrai('B : « modifié par ABC »', (await B.textContent('#m-etat')).includes('modifié par ABC'));
  await fermerMenu(B);

  console.log('— Conflit : modifications locales jamais écrasées');
  await A.click('[data-k="siege:5:3"]'); // A : un adulte de plus au rang 8
  verif('A modifie sans MAJ : pastille orange', await pastille(A), 'orange');
  await maj(A); await fermerMenu(A);
  await B.click('[data-k="siege:9:0"]'); await B.click('[data-k="siege:9:1"]'); // B : deux adultes au rang 12, sans avoir reçu la version de A
  const localB = (await etat(B)).charges;
  await maj(B);
  vrai('B : ses modifications envoyées d\'abord, message « a remplacé celle de ABC »', (await toast(B)).includes('a remplacé celle de ABC'), await toast(B));
  verif('B : rien de son travail écrasé', (await etat(B)).charges, localB);
  verif('B : historique (XYZ actuelle, puis ABC, ABC)', (await histo(B)).map(x => x.split(' · ').slice(1, 2).join() + (x.endsWith('actuelle') ? ' actuelle' : x.endsWith('Revenir') ? ' Revenir' : '')), ['XYZ actuelle', 'ABC Revenir', 'ABC Revenir']);
  await fermerMenu(B);
  await maj(A);
  verif('A reçoit la dernière version (celle de B)', (await etat(A)).charges, localB);
  verif('A : même dessin que B', await dessin(A), await dessin(B));

  console.log('— Revenir');
  const h = await A.$$eval('#m-hist [data-revenir]', t => t.map(x => Number(x.dataset.revenir)));
  verif('A : « Revenir » sur les versions 2 et 1', h, [2, 1]);
  await A.click('#m-hist [data-revenir="2"]');
  await A.waitForFunction(() => !document.querySelector('#m-maj').disabled);
  vrai('Revenir : version reprise', (await toast(A)).startsWith('Version reprise'), await toast(A));
  verif('Revenir : nouvelle version 4 (rien perdu)', (await histo(A)).length, 4);
  const v2 = (await etat(A)).charges;
  vrai('Revenir : contenu = version de A (adulte rang 8, pas les adultes du rang 12 de B)', v2.Pax.O87 === 1 && !v2.Pax.O91, JSON.stringify(v2.Pax));
  await fermerMenu(A);
  await maj(B); await fermerMenu(B);
  verif('B reçoit la version reprise', (await etat(B)).charges, v2);

  console.log('— NAS éteint, puis rallumé');
  await A.click('[data-k="siege:2:0"]');
  s.etat.nasEteint = true;
  await maj(A);
  verif('NAS éteint : message, pastille rouge', [await toast(A), await pastille(A)], ['Le NAS ne répond pas, réessaie plus tard.', 'rouge']);
  s.etat.nasEteint = false;
  await maj(A);
  verif('NAS rallumé : envoi fait au MAJ suivant, pastille verte', [(await toast(A)).startsWith('MAJ faite : 1 envoyée'), await pastille(A)], [true, 'vert']);
  await fermerMenu(A);

  console.log('— Deuxième étape et suppression');
  await A.click('#btn-etape'); await A.click('#et-oui');
  const id2 = (await etat(A)).id;
  verif('Étape suivante : même mission, pas encore envoyée', [(await etat(A)).fdm, (await etat(A)).sync, await pastille(A)], ['023/2030', undefined, 'orange']);
  await maj(A);
  vrai('A : 1 envoyée (la nouvelle étape)', (await toast(A)).startsWith('MAJ faite : 1 envoyée'), await toast(A));
  await fermerMenu(A);
  await maj(B);
  vrai('B reçoit la 2e étape', (await B.locator(`#m-liste [data-id="${id2}"]`).count()) === 1);
  await B.click(`#m-liste [data-suppr="${id2}"]`);
  verif('B supprime : pastille orange (à envoyer)', await pastille(B), 'orange');
  await maj(B); await fermerMenu(B);
  await maj(A);
  if (!process.env.VRAI_SYNC) verif('écrans vides ouverts au démarrage : jamais envoyés (2 étapes sur le NAS)', Object.keys(s.etat.nas.missions['023/2030'].etapes).sort(), [idEtape, id2].sort());
  verif('A : étape supprimée par B enlevée', await A.locator(`#m-liste [data-id="${id2}"]`).count(), 0);
  vrai('message : « 1 supprimée »', (await toast(A)).includes('1 supprimée'), await toast(A));
  await fermerMenu(A);

  console.log('— Feuille de centrage et liste depuis le menu');
  await menu(A); await A.click('#btn-feuille');
  vrai('« Feuille de centrage » du menu : plein écran, menu fermé', await A.locator('#feuille').isVisible() && await A.locator('#menu').isHidden());
  await A.click('#f-fermer');
  await A.click('#btn-liste');
  vrai('« Étape n/N » ouvre le menu avec la liste', await A.locator('#menu').isVisible() && await A.locator('#m-liste').isVisible());
  await A.waitForTimeout(400); await A.locator('#menu').evaluate(m => { m.scrollTop = 0; });
  await A.screenshot({ path: path.join(RACINE, 'tests', 'sorties', 'menu-v18.png') });
  await A.click('#m-fermer');
  vrai('Fermer (rouge)', await A.locator('#menu').isHidden() && (await A.getAttribute('#m-fermer', 'class')).includes('annuler'));
  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S)` : ''}.`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
