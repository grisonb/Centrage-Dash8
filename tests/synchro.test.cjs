// v1.8 (C37) : synchro entre DEUX iPads simulés (deux navigateurs WebKit séparés) sur un faux NAS local.
// v1.9 (C41, C43) : adresse du NAS écrite dans l'appli (appels interceptés dans le navigateur : jamais le vrai NAS),
// mot de passe de l'équipe (INVENTÉ, propre aux tests), blocage après 5 essais faux, NAS encore en version 1.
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
  const maj = async p => { await menu(p); await p.click('#m-maj'); await p.waitForFunction(() => !document.querySelector('#m-maj').disabled); };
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
  const histo = p => p.$$eval('#m-hist > div', t => t.map(x => x.textContent.replace(/\d\d:\d\d/, 'hh:mm').replace(/\s+/g, ' ').trim()));

  console.log('— Menu ☰ et réglages');
  verif('aucune pastille sans n° de FDM', await pastille(A), 'aucune');
  await menu(A);
  // v1.14 (C71) : « MOT DE PASSE » en bas, juste au-dessus de Fermer
  verif('C66/C69/C71 menu en sections : feuille, mission, connexion mission, historique, mot de passe, Fermer', await A.$$eval('#menu > *', t => t.map(x => x.id || x.tagName.toLowerCase())),
    ['sec-feuille', 'sec-mission', 'sec-connexion', 'sec-hist', 'sec-mdp', 'm-fermer']);
  verif('C66 titres des sections (gris, majuscules)', await A.$$eval('#menu .m-sec > h4', t => t.map(x => [x.firstChild.textContent.trim(), getComputedStyle(x).textTransform, getComputedStyle(x).color])),
    [['Feuille de centrage', 'uppercase', 'rgb(86, 101, 122)'], ['Mission', 'uppercase', 'rgb(86, 101, 122)'], ['Connexion mission', 'uppercase', 'rgb(86, 101, 122)'], ['Historique de cette étape', 'uppercase', 'rgb(86, 101, 122)']]);
  const tete = await A.evaluate(() => { const t = document.querySelector('#m-mdp-tete'); return [t.querySelector('.titre').textContent, getComputedStyle(t.querySelector('.titre')).textTransform, getComputedStyle(t.querySelector('.titre')).color]; });
  verif('C71 titre de la section déroulante : MOT DE PASSE, gris, majuscules', tete, ['Mot de passe', 'uppercase', 'rgb(86, 101, 122)']);
  const sec = await A.$$eval('#menu .m-sec:not(.deroulant)', t => t.map((x, i) => [i ? x.getBoundingClientRect().top - t[i - 1].getBoundingClientRect().bottom : 0, getComputedStyle(x.querySelector('h4')).borderTopStyle]));
  vrai('C66 un trait et 16 à 20 pt entre les sections', sec.slice(1).every(([e, t]) => e >= 16 && e <= 20 && t === 'solid'), JSON.stringify(sec));
  verif('C66 dans « Connexion mission » : Trigramme, FDM, ligne MAJ', await A.$$eval('#sec-connexion input, #sec-connexion button', t => t.map(x => x.id)), ['m-tri', 'm-fdm', 'm-maj']);
  const lm = await A.evaluate(() => { const R = s => document.querySelector(s).getBoundingClientRect(); return { etat: R('#m-etat'), maj: R('#m-maj'), tri: R('#m-tri'), fdm: R('#m-fdm'), sec: R('#sec-connexion') }; });
  // v1.14 (C70) : le texte est aligné à DROITE, collé au bouton vert (10 à 12 pt)
  vrai('C70 ligne MAJ : texte aligné à droite, collé au bouton (10 à 12 pt), bouton aligné sur le bord droit des cases', lm.maj.left - lm.etat.right >= 10 && lm.maj.left - lm.etat.right <= 12 && Math.abs(lm.maj.right - lm.tri.right) < 1 && Math.abs(lm.maj.right - lm.fdm.right) < 1 && await A.$eval('#m-etat', x => getComputedStyle(x).textAlign) === 'right', JSON.stringify([lm.maj.left - lm.etat.right, lm.maj.right, lm.tri.right]));
  verif('C67 même bouton MAJ (vert, flèche ronde)', await A.$eval('#m-maj', b => [getComputedStyle(b).backgroundColor, !!b.querySelector('svg'), b.getAttribute('aria-label')]), ['rgb(26, 158, 74)', true, 'MAJ']);
  const lib = await A.evaluate(() => [['#m-tri', '#m-tri'], ['#m-fdm', '#m-fdm'], ['label[for="m-mdp"]', '#m-mdp']].map(([l, c]) => {
    const champ = document.querySelector(c), lab = l.startsWith('#') ? champ.closest('label').querySelector('span') : document.querySelector(l);
    const rl = lab.getBoundingClientRect(), rc = champ.getBoundingClientRect();
    return { t: lab.textContent, f: parseFloat(getComputedStyle(lab).fontSize), fc: parseFloat(getComputedStyle(champ).fontSize), ecart: rc.left - rl.right };
  }));
  vrai('C68 libellés plus gros (≈ +22 %, ≈ taille du texte des cases), juste devant leur case (10 à 12 pt)', lib.map(x => x.t).join('|') === 'Mon Trigramme|N° de FDM|Mot de Passe' && lib.every(x => x.f >= 19 && x.f <= 20.5 && x.f >= x.fc && x.ecart >= 10 && x.ecart <= 12), JSON.stringify(lib));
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
  verif('C43 plus de case « Adresse du NAS » dans le menu', [await A.locator('#m-nas').count(), (await A.textContent('#menu')).includes('Adresse du NAS')], [0, false]);
  verif('C41 case « Mot de passe » masquée, sans texte dedans ni petit texte gris (C44, C51)', [await A.getAttribute('#m-mdp', 'type'), await A.getAttribute('#m-mdp', 'placeholder'), await A.locator('#m-mdp-note').count()], ['password', null, 0]);
  await A.evaluate(() => { const r = JSON.parse(localStorage.getItem('centrage-dash8.synchro') || '{}'); r.adresse = 'https://ancienne.exemple.test'; localStorage.setItem('centrage-dash8.synchro', JSON.stringify(r)); });
  await A.click('#m-maj'); await A.waitForFunction(() => !document.querySelector('#m-maj').disabled);
  vrai('C41 MAJ sans mot de passe : message clair (au moins 10 caractères)', (await toast(A)).includes('mot de passe de l\'équipe (au moins 10 caractères)'), await toast(A));
  vrai('C43 adresse tapée en 1.8 ignorée : appel à l\'adresse écrite dans l\'appli', s.etat.appelsNas >= 1);
  verif('C61 « Valider » bleu, à droite de la case, grisé tant que la case est vide', await A.evaluate(() => { const v = document.querySelector('#m-valider'), c = document.querySelector('#m-mdp').getBoundingClientRect(); return [v.disabled, v.textContent, v.getBoundingClientRect().left > c.right, getComputedStyle(v).backgroundColor !== getComputedStyle(document.querySelector('#m-maj')).backgroundColor]; }), [true, 'Valider', true, true]);
  await saisir(A, '#m-mdp', 'court');
  verif('C61 Valider actif dès qu\'un mot de passe est tapé', await A.$eval('#m-valider', v => v.disabled), false);
  const vc = await valider(A, 'court');
  verif('C61 trop court : message rouge, aucun appel au NAS, rien de gardé', [vc.msg, vc.rouge, vc.appels, await mdpGarde(A)], [FAUX, true, 0, null]);
  await garderMdp(A, 'court'); // comme un mot de passe gardé par une ancienne version
  await A.click('#m-maj'); await A.waitForFunction(() => !document.querySelector('#m-maj').disabled);
  vrai('C41 MAJ avec un mot de passe trop court : refusée sur l\'iPad', (await toast(A)).startsWith('Mot de passe trop court : au moins 10 caractères'), await toast(A));
  await A.click('#m-oublier');
  await saisir(B, '#m-fdm', '0232030'); await menu(B); await B.click('#m-maj');
  vrai('MAJ sans trigramme : message clair', (await toast(B)).includes('trigramme'));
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
  await maj(A);
  verif('NAS absent : « Le NAS ne répond pas, réessaie plus tard »', await toast(A), 'Le NAS ne répond pas, réessaie plus tard.');
  verif('NAS absent : pastille rouge', await pastille(A), 'rouge');
  verif('NAS absent : rien n\'est perdu', (await etat(A)).charges, avantA.charges);
  vrai('NAS absent : message dans le menu', (await A.textContent('#m-etat')).includes('Le NAS ne répond pas'));

  console.log('— Envoi et réception');
  s.etat.nasAbsent = false;
  await maj(A);
  vrai('MAJ réussie : 1 envoyée', (await toast(A)).startsWith('MAJ faite : 1 envoyée'), await toast(A));
  verif('pastille verte : à jour', await pastille(A), 'vert');
  vrai('« Dernière MAJ hh:mm » et « modifié par ABC »', /Dernière MAJ \d\d:\d\d/.test(await A.textContent('#m-etat')) && (await A.textContent('#m-etat')).includes('modifié par ABC à'));
  verif('historique : une version, actuelle', await histo(A), ['hh:mm · ABC · 2 pax · D/L ' + (await A.textContent('#m-hist .q')).split('D/L ')[1] + 'actuelle']);
  const idEtape = (await etat(A)).id;
  await fermerMenu(A);
  // iPad B (autre trigramme) : reçoit l'étape
  await saisir(B, '#m-tri', 'XYZ');
  const vb = await valider(B, MDP_TEST, { entree: true });
  verif('C61 touche Entrée = Valider (un seul appel)', [vb.msg, vb.appels], ['Mot de passe accepté', 1]);
  await maj(B);
  const msgB = await toast(B); await liste(B);
  vrai('B reçoit l\'étape de A', msgB.includes('1 reçue') && (await B.locator(`#l-liste [data-id="${idEtape}"]`).count()) === 1, msgB);
  // v1.14 : la page vierge de B est retirée et l'étape reçue s'ouvre d'elle-même
  if (await B.locator(`#l-liste [data-ouvrir="${idEtape}"]`).count()) await B.click(`#l-liste [data-ouvrir="${idEtape}"]`); else await fermerListe(B);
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
  // v1.14 (C80) : le NAS a une version plus récente faite par ABC : B choisit « Envoyer la mienne »
  await menu(B); await B.click('#m-maj'); await B.locator('#cf-mienne').waitFor();
  vrai('C80 B : question « version plus récente : ABC »', (await B.textContent('#fenetre .conflit-txt')).startsWith('Le NAS a une version plus récente : ABC à'));
  await B.click('#cf-mienne'); await B.waitForFunction(() => !document.querySelector('#m-maj').disabled);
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
  await liste(B);
  vrai('B reçoit la 2e étape', (await B.locator(`#l-liste [data-id="${id2}"]`).count()) === 1);
  await B.click(`#l-liste [data-suppr="${id2}"]`); await fermerListe(B);
  verif('B supprime : pastille orange (à envoyer)', await pastille(B), 'orange');
  await maj(B); await fermerMenu(B);
  await maj(A);
  if (!process.env.VRAI_SYNC) verif('écrans vides ouverts au démarrage : jamais envoyés (2 étapes sur le NAS)', Object.keys(s.etat.nas.missions['023/2030'].etapes).sort(), [idEtape, id2].sort());
  vrai('message : « 1 supprimée »', (await toast(A)).includes('1 supprimée'), await toast(A));
  await liste(A);
  verif('A : étape supprimée par B enlevée', await A.locator(`#l-liste [data-id="${id2}"]`).count(), 0);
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
  verif('C71 section MOT DE PASSE fermée, titre « enregistré ✓ » vert, flèche ▸', [await B.isVisible('#m-mdp-corps'), await B.textContent('#m-mdp-etat'), await B.$eval('#m-mdp-etat', x => getComputedStyle(x).color), await B.textContent('#m-mdp-tete .fleche')], [false, 'enregistré ✓', 'rgb(19, 122, 47)', '▸']);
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
  await maj(B);
  vrai('le mot de passe gardé marche toujours : MAJ faite, pastille verte', (await toast(B)).startsWith('MAJ faite') && await pastille(B) === 'vert', await toast(B));
  const mv2 = await valider(B, 'mot-de-passé-123');
  verif('C61 mot de passe avec accent : message clair, aucun appel', [mv2.msg, mv2.appels], ['Mot de passe : lettres sans accents, chiffres et signes du clavier seulement.', 0]);
  s.etat.nasEteint = true;
  const mv3 = await valider(B, 'un-autre-essai-99');
  s.etat.nasEteint = false;
  verif('C61 NAS éteint : « NAS injoignable », rien de changé', [mv3.msg, mv3.rouge, mv3.appels, await mdpGarde(B)], ['NAS injoignable : réessaie plus tard.', true, 1, MDP_TEST]);
  await saisir(B, '#m-mdp', 'double-appui-123');
  const a2 = s.etat.appelsNas;
  await B.evaluate(() => { const v = document.querySelector('#m-valider'); v.click(); v.click(); v.click(); });
  await B.waitForFunction(() => { const t = document.querySelector('#m-mdp-msg').textContent; return t && !t.startsWith('Vérification'); });
  verif('C61 appuis répétés : un seul appel au NAS', s.etat.appelsNas - a2, 1);
  const mv4 = await valider(B, `  ${MDP_TEST} `);
  verif('C61 espaces au début ou à la fin ignorés', [mv4.msg, await mdpGarde(B)], ['Mot de passe accepté', MDP_TEST]);
  await garderMdp(B, 'mauvais-mot-de-passe'); // mot de passe de l'équipe changé sur le NAS
  await maj(B);
  verif('MAJ avec un mot de passe gardé devenu faux : « Mot de passe incorrect », pastille rouge', [await toast(B), await pastille(B)], ['Mot de passe incorrect.', 'rouge']);
  await valider(B, MDP_TEST);
  await B.click('#m-oublier');
  verif('« Oublier sur cet iPad » : case vide, rien de gardé', [await B.isVisible('#m-mdp'), await B.inputValue('#m-mdp'), await mdpGarde(B), await toast(B)], [true, '', null, 'Mot de passe oublié sur cet iPad.']);
  await maj(B);
  vrai('après « Oublier » : MAJ demande le mot de passe', (await toast(B)).includes('Tape le mot de passe'), await toast(B));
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
    await maj(A);
    vrai('NAS v1 : l\'appli 1.9 envoie sans mot de passe, MAJ faite', (await toast(A)).startsWith('MAJ faite : 1 envoyée'), await toast(A));
    await fermerMenu(A);
    s.etat.nas.reglage.version = 2;
  }

  console.log('— Blocage après 5 essais faux (C41, C61)');
  const C = await ipad('ipad-C');
  await saisir(C, '#m-tri', 'klm'); await saisir(C, '#m-fdm', '0232030');
  const msgs = [], appels = [];
  for (let k = 0; k < 6; k++) { const v = await valider(C, 'faux-mot-de-passe'); msgs.push(v.msg); appels.push(v.appels); }
  verif('5 essais faux : « Mot de passe incorrect », le 6e : « Trop d\'essais, réessaie dans 15 min »', msgs, [...Array(5).fill(FAUX), 'Trop d\'essais, réessaie dans 15 min.']);
  verif('un appel par appui', appels, [1, 1, 1, 1, 1, 1]);
  const vC = await valider(C, MDP_TEST);
  verif('bloqué même avec le bon mot de passe pendant 15 min, rien de gardé', [vC.msg, await mdpGarde(C)], ['Trop d\'essais, réessaie dans 15 min.', null]);
  await garderMdp(C, MDP_TEST); await maj(C);
  verif('MAJ pendant le blocage : message et pastille rouge', [await toast(C), await pastille(C)], ['Trop d\'essais, réessaie dans 15 min.', 'rouge']);
  if (!VRAI) { // avec le vrai PHP en local, tous les iPads ont la même adresse (127.0.0.1)
    await maj(A);
    vrai('le blocage ne vise que l\'adresse fautive : l\'iPad A marche', (await toast(A)).startsWith('MAJ faite'), await toast(A));
  }
  await C.screenshot({ path: path.join(RACINE, 'tests', 'sorties', 'menu-v112-blocage.png') });
  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S)` : ''}.`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
