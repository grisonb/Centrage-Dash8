// v1.52 (C190) : mise à jour des masses : lecture du fichier, vérification, envoi, réception par toutes les applis, retour.
// Faux NAS seulement ; trigrammes et mots de passe inventés. Les fichiers du tableur ne sont PAS dans le dépôt : sans eux
// (donnees-privees/essais-c190), les essais de lecture sont sautés et c'est dit.
// Lancer : outils/nodew.sh tests/v152.test.cjs [--captures]
const fs = require('node:fs'), path = require('node:path');
const { webkit, IPAD, RACINE, demarrerServeur, nouvelIpad } = require('./commun.cjs');
const { MAJ_TEST, MDP_TEST, fauxNas } = require('./faux-nas.cjs');
const PRIVE = path.join(RACINE, 'donnees-privees', 'essais-c190'), REEL = process.env.TABLEUR || path.join(RACINE, 'donnees-privees', 'rev34.ods');
const CAPT = process.argv.includes('--captures') ? path.join(RACINE, 'donnees-privees', 'captures-c190') : null; if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const VERSION = fs.readFileSync(path.join(RACINE, 'js/version.js'), 'utf8').match(/VERSION = '([^']+)'/)[1];
const LA = fs.existsSync(path.join(PRIVE, 'rev35.ods'));
let n = 0, ko = 0;
const outils = (dire, erreurs) => { const verif = (nom, o, a) => { n++; const ok = JSON.stringify(o) === JSON.stringify(a); if (!ok) ko++; dire(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(o)}${ok ? '' : `  (attendu ${JSON.stringify(a)})`}`); };
  const vrai = (nom, o, info) => verif(nom + (o ? '' : ` ${JSON.stringify(info)}`), !!o, true);
  return { verif, vrai }; };
const verifDe = (A, choisir) => async f => { await choisir(A, f); await A.waitForSelector('#mv-oui'); return A.evaluate(() => ({ total: document.querySelector('#mv-total').textContent, lignes: [...document.querySelectorAll('.mv-avion')].flatMap(a => [...a.querySelectorAll('table')].flatMap(t => [...t.querySelectorAll('tr')].map(l => [a.querySelector('h3').textContent, t.caption.textContent, ...[...l.children].map(c => c.textContent)].join(' | ')))), alerte: document.querySelector('#mv-alerte')?.textContent || '' })); };

/** Une partie = son serveur, son faux NAS, son navigateur : les parties se lancent ensemble. */
async function partie(titre, essais) {
  const lignes = [], dire = t => lignes.push(t), erreurs = [], { verif, vrai } = outils(dire, erreurs), debut = Date.now();
  const s = await demarrerServeur(), b = await webkit.launch();
  s.etat.majMasses = true; // v1.53 : fonction coupée dans l'appli publiée ; son code reste vérifié ici
  if (!process.env.VRAI_SYNC) s.etat.nas = fauxNas({ version: 3 });
  const page = async (ip, options = {}) => {
    const c = await nouvelIpad(b, s, ip, options), p = await c.newPage();
    p.setDefaultTimeout(20000); p.on('pageerror', e => erreurs.push(`${ip} : ${e.message}`));
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    return Object.assign(p, { photo: nom => CAPT && p.screenshot({ path: path.join(CAPT, nom + '.png') }) });
  };
  const verifier = p => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // même chemin que le retour au premier plan
  const badge = p => p.textContent('#rev-titre'), texteFenetre = p => p.textContent('#mv-installee');
  const masse = p => p.evaluate(async () => (await import(new URL('js/donnees.js', location.href).href)).VALEURS['Valeurs Pax'].Q3['MILAN 78']);
  const choisir = (p, f) => p.setInputFiles('#mm-choix', path.isAbsolute(f) ? f : path.join(PRIVE, f));
  const remplir = async (p, { tri = 'ABC', rev = '35', mdp = MAJ_TEST } = {}) => {
    if (await p.isHidden('#menu')) await p.click('#btn-menu');
    if (await p.isHidden('#mm-corps')) await p.click('#mm-tete');
    await p.fill('#mm-tri', tri); await p.fill('#mm-rev', rev); await p.fill('#mm-mdp', mdp);
  };
  const demandes = ip => (s.etat.journalRev || []).filter(x => x.ip === ip);

  try { await essais({ s, b, dire, verif, vrai, erreurs, page, verifier, badge, texteFenetre, masse, choisir, remplir, demandes }); } catch (e) { ko++; dire(`ERREUR ${e.stack.slice(0, 700)}`); }
  verif('aucune erreur de page', erreurs, []);
  await b.close(); s.srv.close(); console.log(`\n===== ${titre} (${Math.round((Date.now() - debut) / 1000)} s)\n${lignes.join('\n')}`);
}
async function lecture({ s, b, dire, verif, vrai, erreurs, page, verifier, badge, texteFenetre, masse, choisir, remplir, demandes }) {
  dire('— Partie du menu');
  const A = await page('A');
  verif('badge', await badge(A), `v${VERSION} · Rév. 34`);
  await A.click('#btn-menu'); await A.waitForTimeout(300); await A.photo('menu-ferme');
  verif('juste au-dessus de MOT DE PASSE, fermée au départ', await A.evaluate(() => [document.querySelector('#sec-masses').nextElementSibling.id, document.querySelector('#mm-corps').hidden, document.querySelector('#mm-tete .titre').textContent, getComputedStyle(document.querySelector('#mm-tete .titre')).textTransform]), ['sec-mdp', true, 'Mise à jour des masses', 'uppercase']);
  await A.click('#mm-tete'); await A.waitForTimeout(300);
  verif('ouvrir l\'une ferme l\'autre', [await A.isVisible('#mm-corps'), await A.isVisible('#m-mdp-corps')], [true, false]);
  const etat = () => A.evaluate(() => [document.querySelector('#mm-fichier').disabled, document.querySelector('#mm-aide').textContent]);
  verif('sans trigramme : gris', await etat(), [true, 'Tape ton trigramme (3 lettres).']);
  await A.fill('#mm-tri', 'a1b'); verif('un chiffre est refusé', await A.inputValue('#mm-tri'), 'AB'); await A.fill('#mm-tri', 'abc'); verif('trigramme : lettres, en majuscules', await A.inputValue('#mm-tri'), 'ABC');
  verif('sans rév. : gris', await etat(), [true, 'Tape le n° de la nouvelle rév. (plus grand que 34).']);
  await A.fill('#mm-rev', '34'); verif('rév. égale à celle installée : gris', (await etat())[0], true);
  await A.fill('#mm-rev', '33'); verif('rév. plus petite : gris', (await etat())[0], true);
  await A.fill('#mm-rev', '35'); verif('sans mot de passe : gris', await etat(), [true, 'Tape le mot de passe de mise à jour.']);
  verif('mot de passe masqué', await A.getAttribute('#mm-mdp', 'type'), 'password');
  await A.fill('#mm-mdp', MAJ_TEST); verif('tout est rempli : bouton actif', await etat(), [false, '']);
  await A.waitForTimeout(200); await A.photo('menu-ouvert');
  verif('partie ouverte entièrement visible ; la page derrière ne défile pas', await A.evaluate(() => { const m = document.querySelector('#menu').getBoundingClientRect(), r = document.querySelector('#sec-masses').getBoundingClientRect(); return [r.top >= m.top && r.bottom <= m.bottom, document.documentElement.scrollHeight <= innerHeight]; }), [true, true]);

  if (!LA) return;
  dire('— Fichiers refusés (rien ne change, rien n\'est envoyé)');
  for (const f of ['feuille-deplacee.ods', 'ligne-ajoutee.ods', 'valeur-manquante.ods', 'masse-folle.ods', 'bras-fixe.ods', 'chiffre.ods', 'chiffre.xlsx', 'pas-un-tableur.ods']) {
    await choisir(A, f); await A.waitForFunction(() => document.querySelector('#mm-msg').classList.contains('ko'));
    vrai(`${f} : refusé (« ${await A.textContent('#mm-msg')} »)`, await A.isHidden('#fenetre') && await badge(A) === `v${VERSION} · Rév. 34` && await masse(A) === 17781);
  }
  verif('aucun envoi', demandes('A').filter(x => x.methode === 'POST').length, 0);

}
async function verification({ s, dire, verif, page, badge, masse, choisir, remplir, demandes }) {
  const A = await page('A'), ouvrirVerif = verifDe(A, choisir); await remplir(A);
  dire('— Vérification avant l\'envoi');
  for (const f of [REEL, path.join(PRIVE, 'rev34.xlsx'), path.join(PRIVE, 'partagees.xlsx')].filter(x => fs.existsSync(x))) {
    const v = await ouvrirVerif(f); verif(`${path.basename(f)} (rév. 34 réelle) : 0 différence avec l'appli, n° différent signalé`, [v.total, v.lignes, /« Rév\. 34 »/.test(v.alerte)], ['Aucune valeur ne change : seul le n° de rév. change.', [], true]);
    await A.click('#mv-non');
  }
  const UNE = ['MILAN 78 | Pax | Masse à vide | 17 781 kg | → | 17 800 kg'];
  let v = await ouvrirVerif('une-masse.ods'); verif('une seule masse changée : elle seule est montrée', [v.total, v.lignes, v.alerte !== ''], ['1 valeur change (ancien → nouveau)', UNE, true]);
  await A.click('#mv-non'); verif('Annuler : rien ne change', [await badge(A), await masse(A), demandes('A').filter(x => x.methode === 'POST').length], [`v${VERSION} · Rév. 34`, 17781, 0]);
  if (fs.existsSync(path.join(PRIVE, 'rev35.xlsx'))) { v = await ouvrirVerif('rev35.xlsx'); verif('même fichier en .xlsx : même tableau', [v.lignes, v.alerte], [UNE, '']); await A.click('#mv-non'); }

  dire('— Mauvais mot de passe, NAS muet');
  await A.fill('#mm-mdp', 'faux-mot-de-passe'); await ouvrirVerif('rev35.ods'); await A.click('#mv-oui'); await A.waitForFunction(() => document.querySelector('#mm-msg').classList.contains('ko'));
  verif('mauvais mot de passe : rien ne change, case vidée', [await A.textContent('#mm-msg'), await badge(A), await A.inputValue('#mm-mdp')], ['Mot de passe de mise à jour incorrect. Rien n\'a changé ici.', `v${VERSION} · Rév. 34`, '']);
  await A.fill('#mm-mdp', MAJ_TEST); await ouvrirVerif('rev35.ods'); await A.photo('verification');
  s.etat.nasEteint = true; await A.click('#mv-oui'); await A.waitForFunction(() => document.querySelector('#mv-msg').classList.contains('ko'));
  verif('NAS muet : rien ne change, fenêtre gardée pour réessayer', [await A.textContent('#mv-msg'), await badge(A), await A.isEnabled('#mv-oui')], ['Le NAS ne répond pas. Rien n\'a changé ici.', `v${VERSION} · Rév. 34`, true]);
  s.etat.nasEteint = false;

}
async function envoi({ s, b, dire, verif, vrai, erreurs, page, verifier, badge, texteFenetre, masse, choisir, remplir, demandes }) {
  const A = await page('A'), ouvrirVerif = verifDe(A, choisir);
  dire('— A publie, B et C (sans aucun mot de passe) reçoivent');
  await remplir(A); await ouvrirVerif('rev35.xlsx');
  const B = await page('B', { viewport: { width: 1080, height: 810 } }), C = await page('C', { viewport: { width: 390, height: 844 } });
  await B.click('#btn-menu'); // B a une fenêtre ouverte
  for (const p of [A, B]) await p.evaluate(() => { const e = window.__app.etat(); e.indicatif = 'MILAN 78'; e.version = 'Pax'; });
  const calcul = p => p.evaluate(async () => { const m = await import(new URL('js/moteur.js', location.href).href); const x = { ...window.__app.saisies() }; const r = m.calculer('Pax', x); return Object.fromEntries(Object.entries(r.c || {}).filter(([, z]) => typeof z === 'number')); });
  const avant = await calcul(A);
  await A.click('#mv-oui'); await A.waitForSelector('#mv-installee');
  verif('A : installée après l\'accord du NAS, message, badge, menu fermé', [await texteFenetre(A), await badge(A), await masse(A), await A.isHidden('#menu')], ['La mise à jour rév. 35 a été installée', `v${VERSION} · Rév. 35`, 17800, true]);
  await A.waitForTimeout(150); await A.photo('installee'); await A.click('#mv-ok');
  const apres = await calcul(A), ecarts = Object.keys(avant).filter(k => avant[k] !== apres[k]);
  vrai(`le calcul suit : ${ecarts.length} résultats changent, dont des masses de + 19 kg`, ecarts.some(k => Math.abs(apres[k] - avant[k] - 19) < 1e-6), ecarts);
  await verifier(B); await B.waitForTimeout(1500);
  verif('B : menu ouvert : rien ne bouge encore', [await badge(B), await B.isHidden('#fenetre')], [`v${VERSION} · Rév. 34`, true]);
  await B.click('#m-fermer'); await B.waitForSelector('#mv-installee');
  verif('B : menu fermé : installée, message', [await texteFenetre(B), await badge(B), await masse(B)], ['La mise à jour rév. 35 a été installée', `v${VERSION} · Rév. 35`, 17800]);
  verif('message au centre', await B.evaluate(() => { const r = document.querySelector('#fenetre').getBoundingClientRect(); return [Math.abs(r.left + r.width / 2 - innerWidth / 2) < 2, Math.abs(r.top + r.height / 2 - innerHeight / 2) < 2]; }), [true, true]);
  await B.photo('recue-ipad'); await B.reload(); await B.waitForSelector('#mv-installee'); verif('rechargée sans toucher OK : le message revient', await texteFenetre(B), 'La mise à jour rév. 35 a été installée');
  await B.click('#mv-ok'); await B.waitForTimeout(1200); verif('OK : le message ne revient plus', await B.isHidden('#fenetre'), true);
  const avantC = demandes('C').length;
  if (await C.isVisible('#h-mission')) await C.focus('#h-mission'); else await C.focus('input:visible');
  await verifier(C); await C.waitForTimeout(1500); verif('téléphone, saisie en cours : rien ne bouge', await C.isHidden('#fenetre'), true);
  await C.evaluate(() => document.activeElement.blur()); await C.waitForSelector('#mv-installee'); await C.photo('recue-telephone');
  verif('téléphone, saisie finie : message', await texteFenetre(C), 'La mise à jour rév. 35 a été installée'); verif('téléphone : au centre', await C.evaluate(() => { const r = document.querySelector('#fenetre').getBoundingClientRect(); return [Math.abs(r.left + r.width / 2 - innerWidth / 2) < 2, Math.abs(r.top + r.height / 2 - innerHeight / 2) < 2]; }), [true, true]); await C.click('#mv-ok');
  vrai('le téléphone n\'a jamais envoyé de mot de passe', demandes('C').length > avantC && demandes('C').every(x => !x.mdp && x.methode === 'GET'));
  const n1 = demandes('B').length; await verifier(B); await B.waitForTimeout(700);
  verif('rien de nouveau : une petite demande, pas les données', demandes('B').slice(n1).map(x => x.action), ['revision']);

  dire('— Partout « Rév. 35 »');
  await A.click('#btn-menu'); await A.click('#btn-feuille'); await A.waitForSelector('#f-pages svg');
  const feuille = await A.evaluate(() => document.querySelector('#f-pages').textContent.replace(/\s+/g, ' '));
  vrai('feuille de centrage : « Rév 35 – 04 JANVIER 2027 », plus de « Rév 34 »', /Rév ?35 – ?04 ?JANVIER ?2027/.test(feuille) && !/Rév ?34/.test(feuille), feuille.match(/Rév.{0,30}/g));
  vrai('nom du PDF : « rév. 35 »', /^W&B .* rév\. 35\.pdf$/.test(await A.textContent('#f-nom')), await A.textContent('#f-nom'));
  await A.click('#f-fermer'); if (await A.isVisible('#menu')) await A.click('#m-fermer');

  dire('— Sans réseau, premier lancement');
  s.etat.nasEteint = true; await B.reload(); await B.waitForFunction(() => window.__app); verif('sans réseau : dernière rév. gardée', [await badge(B), await masse(B)], [`v${VERSION} · Rév. 35`, 17800]);
  const N = await page('N'); await N.waitForTimeout(600); verif('premier lancement sans réseau : rév. 34 intégrée, pas de message', [await badge(N), await masse(N), await N.isHidden('#fenetre'), await N.isHidden('#toast')], [`v${VERSION} · Rév. 34`, 17781, true, true]);
  s.etat.nasEteint = false; await verifier(N); await N.waitForSelector('#mv-installee'); verif('le réseau revient : rév. 35 reçue', await badge(N), `v${VERSION} · Rév. 35`); await N.click('#mv-ok');

  dire('— Dans la Fiche (panneau)');
  const cF = await nouvelIpad(b, s, 'F'), F = await cF.newPage(); F.on('pageerror', e => erreurs.push(`F : ${e.message}`));
  await F.route('**/essai-fiche.html', r => r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><style>body{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe id=wb src="./index.html?integre=fiche"></iframe>' }));
  await F.goto(s.url + 'essai-fiche.html'); const w = await (await F.waitForSelector('#wb')).contentFrame();
  await w.waitForSelector('#mv-installee'); verif('panneau intégré : reçoit aussi, avec le message', [await w.evaluate(() => document.documentElement.classList.contains('integre')), await w.textContent('#mv-installee'), await w.evaluate(() => JSON.parse(localStorage['centrage-dash8.revision']).rev)], [true, 'La mise à jour rév. 35 a été installée', 35]);
  await w.click('#mv-ok'); await cF.close();

  dire('— Retour à la rév. précédente');
  await remplir(A, { tri: 'XYZ', rev: '', mdp: '' }); await A.waitForFunction(() => /34/.test(document.querySelector('#mm-retour').textContent));
  verif('sans mot de passe : bouton gris', await A.isDisabled('#mm-retour'), true);
  await A.fill('#mm-mdp', MAJ_TEST); verif('bouton « Revenir à la rév. 34 »', [await A.textContent('#mm-retour'), await A.isEnabled('#mm-retour')], ['Revenir à la rév. 34', true]);
  await A.click('#mm-retour'); await A.waitForTimeout(150); await A.photo('retour-confirmation'); await A.click('#cf-non'); verif('Annuler : rien ne change', await badge(A), `v${VERSION} · Rév. 35`);
  await A.fill('#mm-mdp', MAJ_TEST); await A.click('#mm-retour'); await A.click('#cf-oui'); await A.waitForSelector('#mv-installee');
  verif('A : retour', [await texteFenetre(A), await badge(A), await masse(A)], ['Retour à la rév. 34 installé', `v${VERSION} · Rév. 34`, 17781]); await A.photo('retour'); await A.click('#mv-ok');
  await verifier(B); await B.waitForSelector('#mv-installee'); verif('B reçoit le retour', [await texteFenetre(B), await badge(B), await masse(B)], ['Retour à la rév. 34 installé', `v${VERSION} · Rév. 34`, 17781]); await B.click('#mv-ok');
  verif('après le retour : calcul exactement comme avant', JSON.stringify(await calcul(A)), JSON.stringify(avant));
  await A.click('#btn-menu'); await A.click('#btn-feuille'); await A.waitForSelector('#f-pages svg');
  vrai('feuille de nouveau « Rév 34 – 02 JUIN 2026 »', /Rév ?34 – ?02 ?JUIN ?2026/i.test(await A.evaluate(() => document.querySelector('#f-pages').textContent.replace(/\s+/g, ' '))));
  await A.click('#f-fermer'); if (await A.isVisible('#menu')) await A.click('#m-fermer');

}
async function gardes({ s, b, dire, verif, vrai, erreurs, page, verifier, badge, texteFenetre, masse, choisir, remplir, demandes }) {
  const A = await page('A'), ouvrirVerif = verifDe(A, choisir);
  await remplir(A); await ouvrirVerif('rev35.xlsx'); await A.click('#mv-oui'); await A.click('#mv-ok');
  await remplir(A); await A.waitForFunction(() => /34/.test(document.querySelector('#mm-retour').textContent)); await A.click('#mm-retour'); await A.click('#cf-oui'); await A.click('#mv-ok');
  const B = await page('B');
  if (!process.env.VRAI_SYNC) {
    dire('— Données abîmées en route, NAS resté en version 2');
    const nas = s.etat.nas, bonne = nas.repondre;
    const servir = f => { nas.repondre = (a, ...r) => (a === 'revision' || a === 'revision-donnees' ? f(a) : bonne(a, ...r)); };
    const texte35 = nas.revisions.liste[1].donnees, sha = t => require('crypto').createHash('sha256').update(t).digest('hex');
    servir(a => (a === 'revision' ? { code: 200, rev: 35, sha: sha(texte35) } : { code: 200, rev: 35, sha: sha(texte35), donnees: texte35.replace('17800', '17900') }));
    await verifier(B); await B.waitForSelector('#toast:visible'); vrai('empreinte fausse : pas installée, message simple', /Rév\. 35 reçue mais pas installée.*La rév\. 34 reste/.test(await B.textContent('#toast')) && await badge(B) === `v${VERSION} · Rév. 34`, await B.textContent('#toast'));
    const fou = texte35.replace('17800', '47800');
    servir(a => ({ code: 200, rev: 35, sha: sha(fou), ...(a === 'revision' ? {} : { donnees: fou }) }));
    await verifier(B); await B.waitForFunction(() => /47800/.test(document.querySelector('#toast').textContent)); verif('masse impossible : pas installée', [await badge(B), await masse(B)], [`v${VERSION} · Rév. 34`, 17781]);
    nas.repondre = bonne; nas.reglage.version = 2;
    const D = await page('D'); await D.waitForTimeout(700); verif('NAS en version 2 : appli comme avant, aucun message', [await badge(D), await D.isHidden('#fenetre'), await D.isHidden('#toast')], [`v${VERSION} · Rév. 34`, true, true]);
    nas.reglage.version = 3;
  }

  dire('— Blocage après trop d\'essais, secrets');
  await remplir(A); for (let k = 0; k < 6; k++) {
    await A.fill('#mm-rev', '36'); await A.fill('#mm-mdp', `faux-numero-${k}`); await ouvrirVerif('rev35.xlsx'); await A.click('#mv-oui'); await A.waitForFunction(() => document.querySelector('#fenetre').hidden && document.querySelector('#mm-msg').classList.contains('ko'));
  }
  vrai('6e essai : bloqué, dit combien de temps', /Trop d'essais, réessaie dans 1[45] min\. Rien n'a changé/.test(await A.textContent('#mm-msg')), await A.textContent('#mm-msg'));
  await A.fill('#mm-mdp', MAJ_TEST); await A.click('#m-fermer'); await A.click('#btn-menu'); await A.click('#mm-tete'); verif('fermer le menu efface le mot de passe', await A.inputValue('#mm-mdp'), '');
  const memoire = await A.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  verif('mot de passe de mise à jour jamais gardé, jamais dans une adresse ni dans le corps', [memoire.includes(MAJ_TEST), s.etat.journalRev.some(x => x.url.includes(MAJ_TEST) || x.corps.includes(MAJ_TEST) || x.url.includes('ABC'))], [false, false]);
  const env = JSON.parse(s.etat.journalRev.find(x => x.action === 'revision-publier' && x.mdp).corps);
  verif('envoi : seulement les données extraites, la rév., le trigramme et l\'empreinte', [Object.keys(env).sort(), Object.keys(JSON.parse(env.donnees)), env.donnees.length < 9000], [['active', 'depart', 'donnees', 'rev', 'sha', 'tri'], ['format', 'rev', 'date', 'valeurs'], true]);
}
(async () => {
  const PARTIES = { lecture, ...(LA ? { verification, envoi, gardes } : {}) }, voulue = process.argv.find(x => PARTIES[x]);
  if (!LA) console.log('SAUTÉ : fichiers privés absents, lecture et envoi non vérifiés');
  await Promise.all(Object.entries(PARTIES).filter(([k]) => !voulue || k === voulue).map(([k, f]) => partie(k, f)));
  console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})();
