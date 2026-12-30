// v1.8 (C37) : synchro entre DEUX iPads simulés (deux navigateurs WebKit séparés) sur un faux NAS local.
// v1.9 (C41, C43) : adresse du NAS écrite dans l'appli (appels interceptés dans le navigateur : jamais le vrai NAS),
// mot de passe de l'équipe (INVENTÉ, propre aux tests), blocage après 5 essais faux, NAS encore en version 1.
// v1.15 (C88) : plus de MAJ : « Exporter » (toute la mission devient la version du NAS) et « Importer » (toute la mission
// de l'iPad remplacée), confirmations, aucune fusion automatique ; les anciens tests MAJ / C80 sont remplacés ici.
// Trigrammes INVENTÉS (ABC, XYZ, KLM). Lancer : outils/nodew.sh tests/synchro.test.cjs
// Avec le vrai script PHP en local : sh donnees-privees/nas-centrage-sync/tests/avec-vrai-php.sh
const path = require('node:path');
const { webkit, demarrerServeur, nouvelIpad, RACINE } = require('./commun.cjs');
const { MDP_TEST } = require('./faux-nas.cjs');
const VRAI = !!process.env.VRAI_SYNC;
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
  const ipad = async (nom) => {
    const ctx = await nouvelIpad(b, s, nom);
    const p = await ctx.newPage();
    p.on('pageerror', e => erreurs.push(e.message));
    p.on('dialog', d => d.accept());
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    return p;
  };
  const A = await ipad('ipad-A'), B = await ipad('ipad-B');
  const annee = new Date().getFullYear();
  const menu = async p => { if (await p.locator('#menu').isHidden()) { await p.click('#btn-menu'); await p.waitForTimeout(250); } }; // fin du glissement
  const fermerMenu = async p => { if (await p.locator('#menu').isVisible()) await p.click('#m-fermer'); };
  // v1.10 (C45, C46) : la liste des centrages est une fenêtre à part, ouverte par « Étape n / N »
  const liste = async p => { await fermerMenu(p); await p.click('#btn-liste'); await p.locator('#l-liste').waitFor(); };
  const fermerListe = async p => { if (await p.locator('#fenetre').isVisible()) await p.click('#l-f'); };
  const saisir = async (p, sel, t) => { if (sel.startsWith('#m-')) await menu(p); await p.fill(sel, ''); await p.locator(sel).pressSequentially(t); await p.$eval(sel, el => el.blur()); };
  const pastille = p => p.evaluate(() => { const x = document.querySelector('#pastille-sync'); return x.hidden ? 'aucune' : x.className.replace('pastille-sync ', ''); });
  const toast = p => p.textContent('#toast');
  // v1.15 (C88) : Exporter / Importer ; une confirmation éventuelle reçoit « reponse » (#cf-oui ou #cf-non) ; renvoie son texte
  const finEchange = p => p.waitForFunction(() => !document.querySelector('#m-exporter').disabled);
  const echanger = async (p, bouton, reponse = '#cf-non') => {
    await menu(p); await p.click(bouton);
    await p.waitForFunction(() => !document.querySelector('#m-exporter').disabled || !!document.querySelector('#cf-oui'));
    let question = null;
    if (await p.locator('#cf-oui').count()) { question = await p.textContent('#cf-texte'); await p.click(reponse); await finEchange(p); }
    await p.waitForTimeout(50);
    return question;
  };
  const exporter = (p, reponse) => echanger(p, '#m-exporter', reponse);
  const importer = (p, reponse) => echanger(p, '#m-importer', reponse);
  const etat = p => p.evaluate(() => window.__app.etat());
  const dessin = p => p.$$eval('[data-k^="siege:"], [data-k="co"]', t => t.map(x => x.dataset.etat).join(''));
  // v1.12 (C61) : le mot de passe s'enregistre seulement par « Valider » (ou Entrée), vérifié par le NAS (faux NAS ici)
  const valider = async (p, mdp, { entree = false } = {}) => {
    await menu(p);
    if (await p.locator('#m-mdp-corps').isHidden()) await p.click('#m-mdp-tete'); // v1.14 (C71) : section déroulante
    if (await p.locator('#m-mdp-saisie').isHidden()) await p.click('#m-changer');
    await saisir(p, '#m-mdp', mdp);
    const a0 = s.etat.appelsNas;
    if (entree) await p.press('#m-mdp', 'Enter'); else await p.click('#m-valider');
    await p.waitForFunction(() => { const t = document.querySelector('#m-mdp-msg').textContent; return t && !t.startsWith('Vérification'); });
    return { msg: await p.textContent('#m-mdp-msg'), appels: s.etat.appelsNas - a0, rouge: (await p.getAttribute('#m-mdp-msg', 'class')).includes('ko') };
  };
  const mdpGarde = p => p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.synchro') || '{}').mdp || null); // vide = rien de gardé
  const garderMdp = (p, m) => p.evaluate(m => { const r = JSON.parse(localStorage.getItem('centrage-dash8.synchro') || '{}'); r.mdp = m; localStorage.setItem('centrage-dash8.synchro', JSON.stringify(r)); }, m);
  // le mot de passe n'apparaît nulle part dans la page : ni dans une case, ni dans le HTML
  const mdpVisible = (p, m) => p.evaluate(m => [...document.querySelectorAll('input, textarea')].some(x => x.value.includes(m)) || document.documentElement.outerHTML.includes(m) || document.body.innerText.includes(m), m);
  const FAUX = 'Mot de passe incorrect (au moins 10 caractères).';
  const histo = p => p.$$eval('#m-hist > *', t => t.map(x => x.textContent.replace(/\d\d:\d\d/, 'hh:mm').replace(/\s+/g, ' ').trim()));

  console.log('— Menu ☰ et réglages');
  verif('aucune pastille sans n° de FDM', await pastille(A), 'aucune');
  await menu(A);
  // v1.14 (C71) : « MOT DE PASSE » en bas, juste au-dessus de Fermer
  verif('C66/C69/C71 menu en sections : feuille, mission, connexion mission, historique, mot de passe, Fermer', await A.$$eval('#menu > *', t => t.map(x => x.id || x.tagName.toLowerCase())),
    ['sec-feuille', 'sec-mission', 'sec-connexion', 'sec-hist', 'sec-masses', 'sec-mdp', 'm-fermer']);
  // v1.25 (C130) : nouveaux titres, en bandeau bleu marine plein, texte blanc
  verif('C66/C130 titres des sections (bandeau bleu marine, blanc, majuscules)', await A.$$eval('#menu .m-sec > h4', t => t.map(x => [x.firstChild.textContent.trim(), getComputedStyle(x).textTransform, getComputedStyle(x).color, getComputedStyle(x).backgroundColor])),
    [['Feuille de centrage', 'uppercase', 'rgb(255, 255, 255)', 'rgb(19, 41, 75)'], ['Masse et Centrage Missions', 'uppercase', 'rgb(255, 255, 255)', 'rgb(19, 41, 75)'], ['Partage Masse et Centrage Mission', 'uppercase', 'rgb(255, 255, 255)', 'rgb(19, 41, 75)'], ['Historique de la mission', 'uppercase', 'rgb(255, 255, 255)', 'rgb(19, 41, 75)']]);
  const tete = await A.evaluate(() => { const t = document.querySelector('#m-mdp-tete'); return [t.querySelector('.titre').textContent, getComputedStyle(t.querySelector('.titre')).textTransform, getComputedStyle(t.querySelector('.titre')).color]; });
  verif('C71/C130 titre de la section déroulante : MOT DE PASSE, blanc (bandeau), majuscules', tete, ['Mot de passe', 'uppercase', 'rgb(255, 255, 255)']);
  const sec = await A.$$eval('#menu .m-sec:not(.deroulant)', t => t.map((x, i) => [i ? x.getBoundingClientRect().top - t[i - 1].getBoundingClientRect().bottom : 0, getComputedStyle(x.querySelector('h4')).borderTopStyle]));
  // v1.25 (C130) : le bandeau remplace le trait ; 12 pt entre les sections (menu un peu plus haut)
  vrai('C66/C130 12 pt entre les sections, titres en bandeau', sec.slice(1).every(([e]) => e >= 11.5 && e <= 12.5), JSON.stringify(sec));
  verif('C66/C88 dans « Connexion mission » : Trigramme, FDM, Exporter, Importer', await A.$$eval('#sec-connexion input, #sec-connexion button', t => t.filter(x => x.offsetParent).map(x => x.id)), ['m-tri', 'm-fdm', 'm-exporter', 'm-importer']);
  const lm = await A.evaluate(() => { const R = s => document.querySelector(s).getBoundingClientRect(); return { etat: R('#m-etat'), maj: R('#m-exporter'), imp: R('#m-importer'), tri: R('#m-tri'), fdm: R('#m-fdm'), sec: R('#sec-connexion') }; });
  // v1.14 (C70), v1.15 (C88) : texte à gauche, aligné à droite contre les boutons ; Exporter et Importer côte à côte
  vrai('C70/C88 ligne Exporter / Importer : texte collé aux boutons (10 à 12 pt), boutons côte à côte, Importer sur le bord droit des cases', lm.maj.left - lm.etat.right >= 10 && lm.maj.left - lm.etat.right <= 12 && lm.imp.left > lm.maj.right && Math.abs(lm.imp.top - lm.maj.top) < 1 && Math.abs(lm.imp.right - lm.fdm.right) < 1, JSON.stringify(lm));
  verif('C88 Exporter vert, Importer bleu, plus de bouton MAJ', [await A.$eval('#m-exporter', b => getComputedStyle(b).backgroundColor), await A.$eval('#m-importer', b => getComputedStyle(b).backgroundColor), await A.locator('#m-maj').count()], ['rgb(26, 158, 74)', 'rgb(29, 95, 209)', 0]);
  const lib = await A.evaluate(() => [['#m-tri', '#m-tri'], ['#m-fdm', '#m-fdm'], ['label[for="m-mdp"]', '#m-mdp']].map(([l, c]) => {
    const champ = document.querySelector(c), lab = l.startsWith('#') ? champ.closest('label').querySelector('span') : document.querySelector(l);
    const rl = lab.getBoundingClientRect(), rc = champ.getBoundingClientRect();
    return { t: lab.textContent, f: parseFloat(getComputedStyle(lab).fontSize), fc: parseFloat(getComputedStyle(champ).fontSize), ecart: rc.left - rl.right };
  }));
  vrai('C68 libellés plus gros (≈ +22 %, ≈ taille du texte des cases), juste devant leur case (10 à 12 pt)', lib.map(x => x.t).join('|') === 'Mon Trigramme|N° de FDM ou Nom Mission|Mot de Passe' /* v1.28 (C145) */ && lib.every(x => x.f >= 19 && x.f <= 20.5 && x.f >= x.fc && x.ecart >= 10 && x.ecart <= 12), JSON.stringify(lib));
  vrai('menu par-dessus l\'écran, depuis la droite, page pas plus haute', await A.evaluate(() => { const m = document.querySelector('#menu').getBoundingClientRect(); return getComputedStyle(document.querySelector('#menu')).position === 'fixed' && Math.abs(m.right - innerWidth) < 1 && document.documentElement.scrollHeight <= innerHeight; }));
  await saisir(A, '#m-tri', 'abc');
  verif('trigramme en majuscules, 3 lettres', await A.inputValue('#m-tri'), 'ABC');
  await saisir(A, '#m-fdm', '23');
  verif('FDM « 23 » → 023/année', await A.inputValue('#m-fdm'), `023/${annee}`);
  await saisir(A, '#m-fdm', '023');
  verif('FDM « 023 » → 023/année', await A.inputValue('#m-fdm'), `023/${annee}`);
  await saisir(A, '#m-fdm', '0232030');
  verif('FDM « 0232030 » tapé en entier → 023/2030 (année modifiable)', await A.inputValue('#m-fdm'), '023/2030');
  verif('FDM ou nom (v1.28, C145) : clavier normal (lettres et chiffres), 30 caractères', [await A.getAttribute('#m-fdm', 'inputmode'), await A.getAttribute('#m-fdm', 'maxlength')], [null, '30']);
  verif('pastille orange : mission pas encore exportée', await pastille(A), 'orange');
  verif('C88 « Rien d\'exporté pour cette FDM » et « non exporté »', [await A.textContent('#m-dernier'), await A.isVisible('#m-nonexp')], ['Rien d\'exporté pour cette FDM', true]);
  verif('C43 plus de case « Adresse du NAS » dans le menu', [await A.locator('#m-nas').count(), (await A.textContent('#menu')).includes('Adresse du NAS')], [0, false]);
  verif('C41 case « Mot de passe » masquée, sans texte dedans ni petit texte gris (C44, C51)', [await A.getAttribute('#m-mdp', 'type'), await A.getAttribute('#m-mdp', 'placeholder'), await A.locator('#m-mdp-note').count()], ['password', null, 0]);
  await A.evaluate(() => { const r = JSON.parse(localStorage.getItem('centrage-dash8.synchro') || '{}'); r.adresse = 'https://ancienne.exemple.test'; localStorage.setItem('centrage-dash8.synchro', JSON.stringify(r)); });
  await exporter(A);
  vrai('C41 Exporter sans mot de passe : message clair (au moins 10 caractères)', (await toast(A)).includes('mot de passe de l\'équipe (au moins 10 caractères)'), await toast(A));
  vrai('C43 adresse tapée en 1.8 ignorée : appel à l\'adresse écrite dans l\'appli', s.etat.appelsNas >= 1);
  verif('C61 « Valider » bleu, à droite de la case, grisé tant que la case est vide', await A.evaluate(() => { const v = document.querySelector('#m-valider'), c = document.querySelector('#m-mdp').getBoundingClientRect(); return [v.disabled, v.textContent, v.getBoundingClientRect().left > c.right, getComputedStyle(v).backgroundColor !== getComputedStyle(document.querySelector('#m-exporter')).backgroundColor]; }), [true, 'Valider', true, true]);
  await saisir(A, '#m-mdp', 'court');
  verif('C61 Valider actif dès qu\'un mot de passe est tapé', await A.$eval('#m-valider', v => v.disabled), false);
  const vc = await valider(A, 'court');
  verif('C61 trop court : message rouge, aucun appel au NAS, rien de gardé', [vc.msg, vc.rouge, vc.appels, await mdpGarde(A)], [FAUX, true, 0, null]);
  await garderMdp(A, 'court'); // comme un mot de passe gardé par une ancienne version
  await exporter(A);
  vrai('C41 Exporter avec un mot de passe trop court : refusé sur l\'iPad', (await toast(A)).startsWith('Mot de passe trop court : au moins 10 caractères'), await toast(A));
  await A.click('#m-oublier');
  await saisir(B, '#m-fdm', '0232030'); await importer(B);
  vrai('Importer sans trigramme : message clair', (await toast(B)).includes('trigramme'));
  await fermerMenu(B);

  console.log('— NAS pas installé');
  const nMaj0 = s.etat.requetes.length, va = await valider(A, MDP_TEST);
  verif('C61 bon mot de passe : « Mot de passe accepté » en vert, un seul appel, gardé sur l\'iPad', [va.msg, va.rouge, va.appels, (await mdpGarde(A)).length], ['Mot de passe accepté', false, 1, MDP_TEST.length]);
  verif('C61 Valider n\'envoie ni ne reçoit aucun chargement', [Object.keys(s.etat.nas.missions || {}).length, (await etat(A)).sync ?? null], [0, null]);
  verif('C65 ensuite : « Mot de passe enregistré ✓ », ni case, ni points, ni œil', [await A.isVisible('#m-mdp-ok'), (await A.textContent('#m-mdp-ok')).includes('Mot de passe enregistré ✓'), await A.isVisible('#m-mdp'), await A.isVisible('#m-oeil'), await A.isVisible('#m-valider')], [true, true, false, false, false]);
  verif('C65 le mot de passe n\'est dans aucune case ni nulle part dans la page', await mdpVisible(A, MDP_TEST), false);
  s.etat.nasAbsent = true;
  await A.click('#m-fermer');
  await A.click('[data-k="siege:0:0"]'); await A.click('[data-k="siege:1:2"]'); await A.click('[data-k="siege:1:2"]');
  await A.fill('#trajet', 'LFAA-LFBB'); await A.fill('#vol', '12');
  const avantA = await etat(A);
  await exporter(A);
  verif('NAS absent : « Le NAS ne répond pas, réessaie plus tard »', await toast(A), 'Le NAS ne répond pas, réessaie plus tard.');
  verif('NAS absent : pastille rouge', await pastille(A), 'rouge');
  verif('NAS absent : rien n\'est perdu', (await etat(A)).charges, avantA.charges);
  vrai('NAS absent : message dans le menu', (await A.textContent('#m-etat')).includes('Le NAS ne répond pas'));

  console.log('— Exporter puis Importer sur l\'autre iPad (C88)');
  s.etat.nasAbsent = false;
  await exporter(A);
  verif('Exporter : « Mission exportée : 1 étape. »', await toast(A), 'Mission exportée : 1 étape.');
  verif('pastille verte : exporté', await pastille(A), 'vert');
  vrai('« Dernier export hh:mm par ABC » (heure de Paris), plus de « non exporté »', /^Dernier export \d\d:\d\d par ABC$/.test(await A.textContent('#m-dernier')) && !(await A.isVisible('#m-nonexp')), await A.textContent('#m-etat'));
  verif('historique de la mission (v1.16 C94) : une version, actuelle, ligne touchable, pas de « Revenir »', [(await histo(A)).length, (await histo(A))[0].endsWith('actuelle'), await A.locator('#m-hist [data-revenir]').count(), await A.locator('#m-hist button[data-h]').count()], [1, true, 0, 1]);
  const idEtape = (await etat(A)).id;
  await fermerMenu(A);
  await saisir(B, '#m-tri', 'XYZ');
  const vb = await valider(B, MDP_TEST, { entree: true });
  verif('C61 touche Entrée = Valider (un seul appel)', [vb.msg, vb.appels], ['Mot de passe accepté', 1]);
  const qB = await importer(B);
  verif('Importer sur B (rien à perdre : page vierge) : sans question, « Mission importée : 1 étape. »', [qB, await toast(B)], [null, 'Mission importée : 1 étape.']);
  const eB = await etat(B);
  verif('B : même identifiant, mêmes cases, même ligne vol', [eB.id, eB.charges, eB.trajet, eB.vol, eB.fdm], [idEtape, avantA.charges, 'LFAA-LFBB', '12', '023/2030']);
  verif('B : même dessin siège par siège', await dessin(B), await dessin(A));
  verif('B : une seule étape (la page vierge est remplacée)', await B.textContent('#btn-liste'), 'Étape 12 / 12');
  await menu(B);
  vrai('B : « Dernier export hh:mm par ABC », pas « non exporté »', /^Dernier export \d\d:\d\d par ABC$/.test(await B.textContent('#m-dernier')) && !(await B.isVisible('#m-nonexp')));
  verif('B : pastille verte', await pastille(B), 'vert');
  await fermerMenu(B);

  console.log('— Aucune fusion automatique : confirmations (C88)');
  await A.click('[data-k="siege:5:3"]'); // A : un adulte de plus au rang 8
  verif('A modifie : pastille orange, « non exporté »', [await pastille(A), (await menu(A), await A.isVisible('#m-nonexp'))], ['orange', true]);
  await exporter(A); await fermerMenu(A);
  const versionA = (await etat(A)).charges;
  await B.click('[data-k="siege:9:0"]'); await B.click('[data-k="siege:9:1"]'); // B : deux adultes au rang 12, sans avoir importé
  const localB = (await etat(B)).charges;
  const avantRefus = JSON.stringify(s.etat.journal.filter(x => x.envois).length);
  const q1 = await exporter(B, '#cf-non');
  vrai('Exporter sur B : « ABC a exporté à hh:mm après ton dernier import. Remplacer sa version par la tienne ? »', /^ABC a exporté à \d\d:\d\d après ton dernier import\. Remplacer sa version par la tienne \?$/.test(q1 || ''), q1);
  verif('Annuler : rien n\'est envoyé, B garde son écran', [await toast(B), JSON.stringify(s.etat.journal.filter(x => x.envois).length), (await etat(B)).charges], ['Export annulé : rien n\'a été envoyé.', avantRefus, localB]);
  const q2 = await exporter(B, '#cf-oui');
  vrai('Remplacer : la mission de B devient la version du NAS', !!q2 && (await toast(B)).startsWith('Mission exportée'), await toast(B));
  verif('B : rien de son travail écrasé', (await etat(B)).charges, localB);
  verif('A n\'a rien reçu tout seul (aucune fusion)', (await etat(A)).charges, versionA);
  await fermerMenu(B);
  const qA = await importer(A);
  verif('A importe (pas de modification non exportée) : sans question, il a la version de B', [qA, (await etat(A)).charges], [null, localB]);
  verif('A : même dessin que B', await dessin(A), await dessin(B));
  await fermerMenu(A);
  await A.click('[data-k="siege:2:0"]'); // A modifie sans exporter
  const avantImport = (await etat(A)).charges;
  const q3 = await importer(A, '#cf-non');
  verif('Importer avec des modifications non exportées : « Tes modifications depuis ton dernier export seront perdues. Importer quand même ? »', q3, 'Tes modifications depuis ton dernier export seront perdues. Importer quand même ?');
  verif('Annuler : rien ne change', [await toast(A), (await etat(A)).charges], ['Import annulé : rien n\'a changé.', avantImport]);
  await importer(A, '#cf-oui');
  verif('Importer quand même : la version du NAS remplace celle de l\'iPad', (await etat(A)).charges, localB);
  await fermerMenu(A);

  console.log('— NAS éteint, puis rallumé');
  await A.click('[data-k="siege:2:0"]');
  s.etat.nasEteint = true;
  await exporter(A);
  verif('NAS éteint : message, pastille rouge', [await toast(A), await pastille(A)], ['Le NAS ne répond pas, réessaie plus tard.', 'rouge']);
  s.etat.nasEteint = false;
  await exporter(A);
  verif('NAS rallumé : export fait, pastille verte', [(await toast(A)).startsWith('Mission exportée'), await pastille(A)], [true, 'vert']);
  await fermerMenu(A);

  console.log('— Deuxième étape et suppression');
  await A.click('#btn-liste'); await A.click('#l-n'); await A.click('#et-oui');
  const id2 = (await etat(A)).id;
  verif('Étape suivante : même mission, pastille orange', [(await etat(A)).fdm, (await etat(A)).sync, await pastille(A)], ['023/2030', undefined, 'orange']);
  await exporter(A);
  verif('A : « Mission exportée : 2 étapes. »', await toast(A), 'Mission exportée : 2 étapes.');
  await fermerMenu(A);
  await importer(B, '#cf-oui');
  await liste(B);
  vrai('B importe la 2e étape', (await B.locator(`#l-liste [data-id="${id2}"]`).count()) === 1);
  await B.click(`#l-liste [data-suppr="${id2}"]`); await fermerListe(B);
  verif('B supprime : pastille orange (non exporté)', await pastille(B), 'orange');
  await exporter(B, '#cf-oui');
  verif('B exporte : « 1 étape, 1 supprimée sur le NAS »', await toast(B), 'Mission exportée : 1 étape, 1 supprimée sur le NAS.');
  await fermerMenu(B);
  if (!process.env.VRAI_SYNC) verif('NAS : l\'étape supprimée a disparu de la mission (version « supprimée »)', [s.etat.nas.missions['023/2030'].etapes[id2].versions.at(-1).supprime, s.etat.nas.missions['023/2030'].etapes[idEtape].versions.at(-1).supprime ?? false], [true, false]);
  await importer(A);
  await liste(A);
  verif('A importe : étape supprimée par B enlevée', await A.locator(`#l-liste [data-id="${id2}"]`).count(), 0);
  await fermerListe(A);

  console.log('— Feuille de centrage et liste depuis le menu');
  await menu(A); await A.click('#btn-feuille');
  vrai('« Feuille de centrage » du menu : plein écran, menu fermé', await A.locator('#feuille').isVisible() && await A.locator('#menu').isHidden());
  await A.click('#f-fermer');
  await A.click('#btn-liste');
  vrai('C46 « Étape n/N » ouvre la liste seule (pas le menu)', await A.locator('#fenetre').isVisible() && await A.locator('#l-liste').isVisible() && await A.locator('#menu').isHidden());
  await A.click('#l-f'); await menu(A);
  await A.waitForTimeout(400); await A.locator('#menu').evaluate(m => { m.scrollTop = 0; });
  await A.screenshot({ path: path.join(RACINE, 'tests', 'sorties', 'menu-v112.png') });
  await A.click('#m-fermer');
  vrai('Fermer (rouge)', await A.locator('#menu').isHidden() && (await A.getAttribute('#m-fermer', 'class')).includes('annuler'));

  console.log('— Mot de passe (C41, C61, C65)');
  await B.reload(); await B.waitForFunction(() => window.__app);
  await menu(B);
  // v1.14 (C71) : mot de passe enregistré → section fermée, l'état se lit sur sa ligne de titre
  verif('C71 section MOT DE PASSE fermée, titre « enregistré ✓ » vert, flèche ▸', [await B.isVisible('#m-mdp-corps'), await B.textContent('#m-mdp-etat'), await B.$eval('#m-mdp-etat', x => getComputedStyle(x).color), await B.textContent('#m-mdp-tete .fleche')], [false, 'enregistré ✓', 'rgb(139, 227, 168)', '▸']); // v1.25 (C130) : vert clair sur le bandeau bleu marine
  await B.click('#m-mdp-tete');
  verif('C71 toucher la ligne : ouverte, flèche ▾', [await B.isVisible('#m-mdp-corps'), await B.textContent('#m-mdp-tete .fleche')], [true, '▾']);
  verif('C65 après rechargement : « enregistré ✓ », jamais remis dans une case', [await B.isVisible('#m-mdp-ok'), await B.isVisible('#m-mdp'), await B.inputValue('#m-mdp'), await mdpVisible(B, MDP_TEST), await mdpGarde(B)], [true, false, '', false, MDP_TEST]);
  await B.click('#m-changer');
  verif('C65 « Changer » : case vide + œil + Valider (grisé)', [await B.isVisible('#m-mdp'), await B.inputValue('#m-mdp'), await B.isVisible('#m-oeil'), await B.$eval('#m-valider', v => v.disabled), await B.isVisible('#m-mdp-ok')], [true, '', true, true, false]);
  await saisir(B, '#m-mdp', 'essai-oeil-1234');
  await B.click('#m-oeil');
  verif('bouton œil (pendant la saisie) : mot de passe visible pour vérifier', await B.getAttribute('#m-mdp', 'type'), 'text');
  await B.click('#m-oeil');
  verif('bouton œil : de nouveau masqué', await B.getAttribute('#m-mdp', 'type'), 'password');
  const mv1 = await valider(B, 'mauvais-mot-de-passe');
  verif('C61 mauvais mot de passe : message rouge, un seul appel, l\'ancien reste gardé', [mv1.msg, mv1.rouge, mv1.appels, await mdpGarde(B)], [FAUX, true, 1, MDP_TEST]);
  await importer(B, '#cf-oui');
  vrai('le mot de passe gardé marche toujours : import fait, pastille verte', (await toast(B)).startsWith('Mission importée') && await pastille(B) === 'vert', await toast(B));
  const mv2 = await valider(B, 'mot-de-passé-123');
  verif('C61 mot de passe avec accent : message clair, aucun appel', [mv2.msg, mv2.appels], ['Mot de passe : lettres sans accents, chiffres et signes du clavier seulement.', 0]);
  s.etat.nasEteint = true;
  const mv3 = await valider(B, 'un-autre-essai-99');
  s.etat.nasEteint = false;
  verif('C61 NAS éteint : « NAS injoignable », rien de changé', [mv3.msg, mv3.rouge, mv3.appels, await mdpGarde(B)], ['NAS injoignable : réessaie plus tard.', true, 1, MDP_TEST]);
  await saisir(B, '#m-mdp', 'double-appui-123');
  const a2 = s.etat.appelsNas, j2 = (s.etat.journal || []).length;
  await B.evaluate(() => { const v = document.querySelector('#m-valider'); v.click(); v.click(); v.click(); });
  await B.waitForFunction(() => { const t = document.querySelector('#m-mdp-msg').textContent; return t && !t.startsWith('Vérification'); });
  // seulement les appels de B : l'iPad A, qui a exporté, peut faire sa vérification du bandeau (toutes les 30 s) en même temps
  const deB = (s.etat.journal || []).slice(j2).filter(x => x.ip === 'ipad-B');
  verif('C61 appuis répétés : un seul appel au NAS (iPad B)', deB.length, 1);
  if (deB.length !== 1 || s.etat.appelsNas - a2 !== 1) console.log('    appels pendant le test :', JSON.stringify((s.etat.journal || []).slice(j2)));
  const mv4 = await valider(B, `  ${MDP_TEST} `);
  verif('C61 espaces au début ou à la fin ignorés', [mv4.msg, await mdpGarde(B)], ['Mot de passe accepté', MDP_TEST]);
  await garderMdp(B, 'mauvais-mot-de-passe'); // mot de passe de l'équipe changé sur le NAS
  await exporter(B, '#cf-oui');
  verif('Exporter avec un mot de passe gardé devenu faux : « Mot de passe incorrect », pastille rouge', [await toast(B), await pastille(B)], ['Mot de passe incorrect.', 'rouge']);
  await valider(B, MDP_TEST);
  await B.click('#m-oublier');
  verif('« Oublier sur cet iPad » : case vide, rien de gardé', [await B.isVisible('#m-mdp'), await B.inputValue('#m-mdp'), await mdpGarde(B), await toast(B)], [true, '', null, 'Mot de passe oublié sur cet iPad.']);
  await exporter(B);
  vrai('après « Oublier » : Exporter demande le mot de passe', (await toast(B)).includes('Tape le mot de passe'), await toast(B));
  await fermerMenu(B);
  await garderMdp(B, MDP_TEST); // mot de passe gardé par la 1.11
  await menu(B);
  verif('C65/C71 mot de passe gardé en 1.11 : directement « enregistré ✓ » (section fermée)', [await B.textContent('#m-mdp-etat'), await B.isVisible('#m-mdp-corps')], ['enregistré ✓', false]);
  await B.click('#m-mdp-tete');
  verif('C65 ouverte : « enregistré ✓ », pas de case', [await B.isVisible('#m-mdp-ok'), await B.isVisible('#m-mdp')], [true, false]);
  await fermerMenu(B);
  if (!VRAI) {
    console.log('— NAS encore en version 1 (sans mot de passe)');
    s.etat.nas.reglage.version = 1;
    await A.click('[data-k="siege:3:0"]');
    await exporter(A, '#cf-oui');
    vrai('NAS v1 : envoi sans mot de passe, export fait', (await toast(A)).startsWith('Mission exportée'), await toast(A));
    await fermerMenu(A);
    s.etat.nas.reglage.version = 2;
  }

  console.log('— Blocage après 5 essais faux (C41, C61)');
  const C = await ipad('ipad-C');
  await saisir(C, '#m-tri', 'klm'); await saisir(C, '#m-fdm', '0232030');
  const msgs = [], appels = [];
  // appels de CET iPad seulement (les autres, encore ouverts, vérifient de temps en temps s'il y a une nouvelle version)
  const deC = () => (s.etat.journal || []).filter(x => x.ip === 'ipad-C').length;
  for (let k = 0; k < 6; k++) { const a0 = deC(), v = await valider(C, 'faux-mot-de-passe'); msgs.push(v.msg); appels.push(deC() - a0); }
  verif('5 essais faux : « Mot de passe incorrect », le 6e : « Trop d\'essais, réessaie dans 15 min »', msgs, [...Array(5).fill(FAUX), 'Trop d\'essais, réessaie dans 15 min.']);
  verif('un appel par appui', appels, [1, 1, 1, 1, 1, 1]);
  const vC = await valider(C, MDP_TEST);
  verif('bloqué même avec le bon mot de passe pendant 15 min, rien de gardé', [vC.msg, await mdpGarde(C)], ['Trop d\'essais, réessaie dans 15 min.', null]);
  await garderMdp(C, MDP_TEST); await exporter(C);
  verif('Exporter pendant le blocage : message et pastille rouge', [await toast(C), await pastille(C)], ['Trop d\'essais, réessaie dans 15 min.', 'rouge']);
  if (!VRAI) { // avec le vrai PHP en local, tous les iPads ont la même adresse (127.0.0.1)
    await importer(A, '#cf-oui');
    vrai('le blocage ne vise que l\'adresse fautive : l\'iPad A marche', (await toast(A)).startsWith('Mission importée'), await toast(A));
  }
  await C.screenshot({ path: path.join(RACINE, 'tests', 'sorties', 'menu-v112-blocage.png') });
  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S)` : ''}.`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
