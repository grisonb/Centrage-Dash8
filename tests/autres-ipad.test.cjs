// v1.14 (C79, C80) : un autre iPad modifie la mission ouverte. Deux iPads simulés sur le faux NAS (jamais le vrai) :
// vérification toutes les 30 s seulement au premier plan, bandeau « Modifié par » + pastille orange, Récupérer, Refuser
// puis MAJ, version encore plus récente après Refuser, MAJ avec conflit (3 boutons) et sans conflit, NAS injoignable
// silencieux, aucune demande sans mot de passe enregistré ni après un refus. Trigrammes et mot de passe INVENTÉS.
// Lancer : outils/nodew.sh tests/autres-ipad.test.cjs   (vrai script PHP local : VRAI_SYNC, voir avec-vrai-php.sh)
const http = require('node:http');
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
const { MDP_TEST } = require('./faux-nas.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (detail ? ` [${detail}]` : ''), !!cond, true);
const FDM = '024/2030';

(async () => {
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const ipad = async (ip, tri) => {
    const ctx = await nouvelIpad(b, s, ip);
    const p = await ctx.newPage();
    p.on('pageerror', e => erreurs.push(e.message));
    p.on('dialog', d => d.accept());
    await p.clock.install(); // horloge maîtrisée : 30 s sans attendre
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    await p.evaluate(([t]) => { const r = JSON.parse(localStorage.getItem('centrage-dash8.synchro') || '{}'); r.tri = t; localStorage.setItem('centrage-dash8.synchro', JSON.stringify(r)); }, [tri]);
    // premier plan / arrière-plan simulés
    await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__vis || 'visible' }); });
    p.ip = ip;
    return p;
  };
  const A = await ipad('ipad-A', 'ABC'), B = await ipad('ipad-B', 'XYZ');
  const appels = p => (s.etat.journal || []).filter(x => x.ip === p.ip);
  const menu = async p => { if (await p.locator('#menu').isHidden()) { await p.click('#btn-menu'); await p.waitForTimeout(250); } };
  const fermerMenu = async p => { if (await p.locator('#menu').isVisible()) await p.click('#m-fermer'); };
  const saisir = async (p, sel, t) => { await menu(p); await p.fill(sel, ''); await p.locator(sel).pressSequentially(t); await p.$eval(sel, el => el.blur()); };
  const garderMdp = (p, m) => p.evaluate(m => { const r = JSON.parse(localStorage.getItem('centrage-dash8.synchro') || '{}'); r.mdp = m; delete r.refusMdp; localStorage.setItem('centrage-dash8.synchro', JSON.stringify(r)); }, m);
  const majFin = p => p.waitForFunction(() => !document.querySelector('#m-maj').disabled && !document.querySelector('#m-maj').classList.contains('tourne'));
  const maj = async p => { await menu(p); await p.click('#m-maj'); await majFin(p); await p.waitForTimeout(100); };
  const etat = p => p.evaluate(() => window.__app.etat());
  const toast = p => p.textContent('#toast');
  const bandeau = p => p.evaluate(() => { const z = document.querySelector('#bandeau-autre'); return z.hidden ? null : document.querySelector('#ba-texte').textContent; });
  const pastille = p => p.evaluate(() => { const x = document.querySelector('#pastille-sync'); return x.hidden ? 'aucune' : x.className.replace('pastille-sync ', ''); });
  const attendre30 = async p => { await p.clock.fastForward(30000); await p.waitForTimeout(400); };
  const siege = async (p, k) => { await fermerMenu(p); await p.click(`[data-k="${k}"]`); };
  // versions d'une étape sur le NAS (de la plus ancienne à la plus récente), lues par une demande « maj » sans envoi
  // (faux NAS, ou vrai centrage-sync.php local avec VRAI_SYNC) ; trigramme de lecture inventé
  const lireNas = async () => {
    const corps = JSON.stringify({ fdm: FDM, tri: 'KLM', envois: [], connus: {}, revenir: null });
    if (!process.env.VRAI_SYNC) return s.etat.nas.repondre('maj', 'POST', corps, { 'x-centrage-mdp': MDP_TEST }, 'lecture-test');
    return new Promise((ok, ko) => {
      const r2 = http.request(process.env.VRAI_SYNC + '/carnet-api/centrage-sync.php?action=maj', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8', Origin: 'https://grisonb.github.io', 'X-Centrage-Mdp': MDP_TEST, 'Content-Length': Buffer.byteLength(corps) } },
        r => { let x = ''; r.on('data', c => { x += c; }); r.on('end', () => ok(JSON.parse(x))); });
      r2.on('error', ko); r2.end(corps);
    });
  };
  let lu = null;
  const versions = id => (lu && lu.etapes && lu.etapes[id] ? [...lu.etapes[id].historique].reverse() : []);
  const relire = async () => { lu = await lireNas(); if (!lu || lu.code !== 200) console.log('lecture du NAS :', JSON.stringify(lu)); };
  const hauteurAvion = p => p.evaluate(() => [Math.round(document.querySelector('#cabine svg').getBoundingClientRect().height), document.documentElement.scrollHeight <= innerHeight]);

  console.log('— Sans mot de passe enregistré : aucune demande');
  await saisir(A, '#m-fdm', FDM.replace('/', '')); await fermerMenu(A);
  await siege(A, 'siege:0:0');
  let a0 = appels(A).length;
  await attendre30(A); await attendre30(A);
  verif('mission avec FDM, sans mot de passe : aucune demande en 60 s', appels(A).length - a0, 0);

  console.log('— Mise en place : A envoie, B reçoit');
  await garderMdp(A, MDP_TEST); await garderMdp(B, MDP_TEST);
  await maj(A); await fermerMenu(A);
  const id = (await etat(A)).id;
  await saisir(B, '#m-fdm', FDM.replace('/', '')); await maj(B); await fermerMenu(B);
  // la page vierge de B est retirée après la réception, l'étape reçue s'ouvre d'elle-même
  verif('B a ouvert l\'étape de A', (await etat(B)).id, id);
  const hA0 = await hauteurAvion(A);

  console.log('— C79 : B modifie, A est prévenu (vérification toutes les 30 s)');
  await siege(B, 'siege:1:0'); await maj(B); await fermerMenu(B);
  const avantA = JSON.stringify(await etat(A));
  a0 = appels(A).length;
  await attendre30(A);
  const l1 = appels(A).slice(a0);
  verif('une seule demande en 30 s : lecture seule (aucun envoi, aucun « revenir »), avec le mot de passe enregistré', l1.map(x => [x.action, x.mdp, x.envois, x.revenir]), [['maj', true, 0, null]]);
  vrai('bandeau « Modifié par XYZ à hh:mm (étape n) »', /^Modifié par XYZ à \d\d:\d\d \(étape \d+\)$/.test(await bandeau(A) || ''), await bandeau(A));
  verif('pastille ORANGE sur ☰', await pastille(A), 'orange autre');
  verif('rien n\'a changé à l\'écran tout seul', JSON.stringify(await etat(A)) === avantA, true);
  verif('C78 : le bandeau ne fait pas défiler la page, l\'avion garde sa taille', await hauteurAvion(A), hA0);
  await A.screenshot({ path: 'tests/sorties/autre-ipad-bandeau.png' });

  console.log('— Arrière-plan : aucune demande ; retour au premier plan : reprise');
  await A.evaluate(() => { window.__vis = 'hidden'; document.dispatchEvent(new Event('visibilitychange')); });
  a0 = appels(A).length;
  await attendre30(A); await attendre30(A); await attendre30(A);
  verif('arrière-plan : aucune demande en 90 s', appels(A).length - a0, 0);
  await A.evaluate(() => { window.__vis = 'visible'; document.dispatchEvent(new Event('visibilitychange')); });
  await A.waitForTimeout(400);
  verif('retour au premier plan : une vérification tout de suite', appels(A).length - a0, 1);
  await attendre30(A);
  verif('puis toutes les 30 s', appels(A).length - a0, 2);

  console.log('— Refuser, puis MAJ');
  await A.click('#ba-refus');
  verif('Refuser : bandeau caché, mon écran gardé', [await bandeau(A), JSON.stringify(await etat(A)) === avantA], [null, true]);
  await attendre30(A);
  verif('la même version n\'est plus signalée', await bandeau(A), null);
  await relire(); let nv = versions(id).length;
  await maj(A); await relire();
  verif('MAJ après Refuser : pas de question, ma version part et devient la dernière', [await A.locator('#cf-mienne').count(), versions(id).length - nv, versions(id).at(-1).tri], [0, 1, 'ABC']);
  vrai('la version de XYZ reste dans l\'historique', versions(id).some(v => v.tri === 'XYZ'));
  await fermerMenu(A);

  console.log('— Version encore plus récente après Refuser');
  await maj(B); await fermerMenu(B); // B reçoit la version de A
  await siege(B, 'siege:2:0'); await maj(B); await fermerMenu(B);
  await attendre30(A);
  vrai('nouvelle version de XYZ : le bandeau revient', (await bandeau(A) || '').startsWith('Modifié par XYZ'), await bandeau(A));

  console.log('— Récupérer');
  await A.click('#ba-recup'); await majFin(A); await A.waitForTimeout(200);
  const eB = await etat(B), eA = await etat(A);
  verif('Récupérer : A a la version de B (chargement identique), bandeau et pastille orange partis', [JSON.stringify(eA.charges) === JSON.stringify(eB.charges), await bandeau(A), await pastille(A)], [true, null, 'vert']);

  console.log('— C80 : MAJ avec conflit');
  await siege(A, 'siege:3:0'); // A modifie sans envoyer
  await siege(B, 'siege:4:0'); await maj(B); await fermerMenu(B); // B modifie la même étape et envoie
  const localA = JSON.stringify((await etat(A)).charges);
  await relire(); nv = versions(id).length;
  await menu(A); await A.click('#m-maj');
  await A.locator('#cf-mienne').waitFor();
  const txt = await A.textContent('#fenetre .conflit-txt');
  vrai('question : « Le NAS a une version plus récente : XYZ à hh:mm (étape n, résumé) »', /^Le NAS a une version plus récente : XYZ à \d\d:\d\d \(étape \d+, \d+ pax · D\/L .+\)$/.test(txt), txt);
  verif('trois boutons, Annuler rouge', await A.$$eval('#fenetre .actions button', t => t.map(x => [x.textContent, x.classList.contains('annuler')])), [['Récupérer la sienne', false], ['Envoyer la mienne', false], ['Annuler', true]]);
  vrai('la fenêtre est par-dessus le menu', await A.evaluate(() => Number(getComputedStyle(document.querySelector('#fenetre')).zIndex) > Number(getComputedStyle(document.querySelector('#menu')).zIndex)));
  await A.screenshot({ path: 'tests/sorties/autre-ipad-conflit.png' });
  await A.click('#cf-annuler'); await majFin(A); await relire();
  verif('Annuler : rien n\'est envoyé, rien ne change', [versions(id).length - nv, JSON.stringify((await etat(A)).charges) === localA, (await toast(A)).startsWith('MAJ annulée')], [0, true, true]);
  await A.click('#m-maj'); await A.locator('#cf-mienne').waitFor(); await A.click('#cf-mienne'); await majFin(A); await relire();
  verif('Envoyer la mienne : ma version devient la dernière, la sienne reste dans l\'historique', [versions(id).length - nv, versions(id).at(-1).tri, versions(id).at(-2).tri, JSON.stringify((await etat(A)).charges) === localA], [1, 'ABC', 'XYZ', true]);
  // conflit de nouveau, cette fois « Récupérer la sienne »
  await maj(B); await fermerMenu(B);
  await siege(B, 'siege:5:0'); await maj(B); await fermerMenu(B);
  await siege(A, 'siege:6:0');
  const sienne = JSON.stringify((await etat(B)).charges);
  await relire(); nv = versions(id).length;
  await menu(A); await A.click('#m-maj'); await A.locator('#cf-sienne').waitFor(); await A.click('#cf-sienne'); await majFin(A); await A.waitForTimeout(200);
  await relire();
  const vs = versions(id).slice(nv);
  // ma version n'est PAS envoyée : la dernière version du NAS reste la sienne (trigramme XYZ)
  verif('Récupérer la sienne : rien n\'est envoyé pour cette étape, la dernière version du NAS reste celle de XYZ', [vs.length, versions(id).at(-1).tri], [0, 'XYZ']);
  await menu(A);
  const hist = await A.$$eval('#m-hist > div', t => t.map(x => x.textContent));
  verif('A a maintenant la version de B ; la sienne est gardée sur cet iPad (Historique, bouton Reprendre)', [JSON.stringify((await etat(A)).charges) === sienne, hist.some(x => x.includes('gardée sur cet iPad')), await A.locator('#m-hist [data-reprendre]').count()], [true, true, 1]);
  await fermerMenu(A);

  console.log('— MAJ sans conflit : pas de question');
  await fermerMenu(A); await siege(A, 'siege:7:0');
  await relire(); nv = versions(id).length;
  await maj(A); await relire();
  verif('rien de nouveau d\'un autre iPad : MAJ normale, aucune question', [await A.locator('#cf-mienne').count(), versions(id).length - nv, (await toast(A)).startsWith('MAJ faite')], [0, 1, true]);
  await fermerMenu(A);

  console.log('— NAS injoignable : silence');
  s.etat.nasEteint = true;
  await siege(B, 'siege:8:0');
  const t0 = await toast(A);
  await attendre30(A);
  verif('NAS injoignable : pas de bandeau, pas de message, pastille inchangée', [await bandeau(A), await toast(A) === t0, await pastille(A)], [null, true, 'vert']);
  s.etat.nasEteint = false;

  console.log('— Mot de passe refusé : plus aucune demande');
  await garderMdp(A, 'mauvais-mdp-2030');
  a0 = appels(A).length;
  await attendre30(A);
  verif('une demande, refusée par le NAS', appels(A).length - a0, 1);
  await attendre30(A); await attendre30(A); await attendre30(A);
  verif('après le refus : aucune demande répétée (90 s)', appels(A).length - a0, 1);
  await menu(A);
  verif('le menu ouvre d\'office « MOT DE PASSE », état « refusé : à revalider »', [await A.isVisible('#m-mdp-corps'), await A.textContent('#m-mdp-etat')], [true, 'refusé : à revalider']);

  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
