// v1.14 (C79), v1.15 (C88) : un autre iPad EXPORTE une nouvelle version de la mission ouverte. Deux iPads simulés sur le
// faux NAS (jamais le vrai) : vérification toutes les 30 s seulement au premier plan, après le 1er export / import de la
// mission, en pause quand le menu ou une fenêtre est ouvert ; le bandeau « Nouvelle version exportée par XYZ à hh:mm »
// PRÉVIENT seulement (rien ne change seul), « Importer » passe par la confirmation, la croix l'écarte ; NAS injoignable
// silencieux ; aucune demande sans mot de passe enregistré ni après un refus. Trigrammes et mot de passe INVENTÉS.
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
  const finEchange = p => p.waitForFunction(() => !document.querySelector('#m-exporter').disabled);
  const echanger = async (p, bouton, reponse = '#cf-non') => {
    if (bouton.startsWith('#m-')) await menu(p);
    await p.click(bouton);
    await p.waitForFunction(() => !document.querySelector('#m-exporter').disabled || !!document.querySelector('#cf-oui'));
    let q = null;
    if (await p.locator('#cf-oui').count()) {
      q = await p.textContent('#cf-texte');
      p.dessus = await p.evaluate(() => Number(getComputedStyle(document.querySelector('#fenetre')).zIndex) > Number(getComputedStyle(document.querySelector('#menu')).zIndex));
      await p.click(reponse); await finEchange(p);
    }
    await p.waitForTimeout(100);
    return q;
  };
  const exporter = (p, r) => echanger(p, '#m-exporter', r);
  const importer = (p, r) => echanger(p, '#m-importer', r);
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

  console.log('— Mot de passe enregistré mais mission jamais exportée : aucune demande');
  await garderMdp(A, MDP_TEST); await garderMdp(B, MDP_TEST);
  a0 = appels(A).length;
  await attendre30(A); await attendre30(A);
  verif('avant le 1er export / import de la mission : aucune demande en 60 s (aucun dossier vide créé sur le NAS)', appels(A).length - a0, 0);

  console.log('— Mise en place : A exporte, B importe');
  await exporter(A); await fermerMenu(A);
  const id = (await etat(A)).id;
  await saisir(B, '#m-fdm', FDM.replace('/', '')); await importer(B); await fermerMenu(B);
  verif('B a importé l\'étape de A', (await etat(B)).id, id);
  const hA0 = await hauteurAvion(A);

  console.log('— C88 : B exporte, A est seulement prévenu (vérification toutes les 30 s)');
  await siege(B, 'siege:1:0'); await exporter(B); await fermerMenu(B);
  const avantA = JSON.stringify(await etat(A));
  a0 = appels(A).length;
  await attendre30(A);
  const l1 = appels(A).slice(a0);
  verif('une seule demande en 30 s : lecture seule (aucun envoi, aucun « revenir »), avec le mot de passe enregistré', l1.map(x => [x.action, x.mdp, x.envois, x.revenir]), [['maj', true, 0, null]]);
  vrai('bandeau « Nouvelle version exportée par XYZ à hh:mm » avec « Importer » et une croix', /^Nouvelle version exportée par XYZ à \d\d:\d\d$/.test(await bandeau(A) || '') && await A.isVisible('#ba-importer') && await A.isVisible('#ba-fermer'), await bandeau(A));
  verif('pastille ORANGE sur ☰', await pastille(A), 'orange autre');
  verif('rien n\'a changé à l\'écran tout seul (aucune fusion)', JSON.stringify(await etat(A)) === avantA, true);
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

  console.log('— En pause quand le menu ou une fenêtre est ouvert');
  await menu(A); a0 = appels(A).length;
  await attendre30(A); await attendre30(A);
  verif('menu ouvert : aucune demande en 60 s', appels(A).length - a0, 0);
  await fermerMenu(A); await A.click('#btn-liste'); a0 = appels(A).length;
  await attendre30(A);
  verif('fenêtre ouverte : aucune demande en 30 s', appels(A).length - a0, 0);
  await A.click('#l-f');

  console.log('— La croix écarte cette version');
  await A.click('#ba-fermer');
  verif('croix : bandeau caché, mon écran gardé', [await bandeau(A), JSON.stringify(await etat(A)) === avantA], [null, true]);
  await attendre30(A);
  verif('la même version n\'est plus signalée', await bandeau(A), null);
  await siege(B, 'siege:2:0'); await exporter(B); await fermerMenu(B);
  await attendre30(A);
  vrai('nouvel export de XYZ : le bandeau revient', (await bandeau(A) || '').startsWith('Nouvelle version exportée par XYZ'), await bandeau(A));

  console.log('— « Importer » du bandeau');
  const qi = await echanger(A, '#ba-importer');
  const eB = await etat(B), eA = await etat(A);
  verif('rien à perdre : sans question, A a la version de B, bandeau parti, pastille verte', [qi, JSON.stringify(eA.charges) === JSON.stringify(eB.charges), await bandeau(A), await pastille(A)], [null, true, null, 'vert']);
  await siege(A, 'siege:3:0'); // A modifie sans exporter
  await siege(B, 'siege:4:0'); await exporter(B); await fermerMenu(B);
  await attendre30(A);
  const localA = JSON.stringify((await etat(A)).charges);
  vrai('A modifié + nouvel export de XYZ : bandeau', !!(await bandeau(A)));
  const q2 = await echanger(A, '#ba-importer', '#cf-non');
  verif('« Importer » du bandeau : confirmation de perte ; Annuler = rien ne change', [q2, JSON.stringify((await etat(A)).charges) === localA], ['Tes modifications depuis ton dernier export seront perdues. Importer quand même ?', true]);
  const q3 = await exporter(A, '#cf-non');
  vrai('Exporter de A : « XYZ a exporté à hh:mm après ton dernier import. Remplacer sa version par la tienne ? »', /^XYZ a exporté à \d\d:\d\d après ton dernier import\. Remplacer sa version par la tienne \?$/.test(q3 || ''), q3);
  verif('la confirmation est par-dessus le menu', A.dessus, true);
  await relire(); const nv = versions(id).length;
  await exporter(A, '#cf-oui'); await relire();
  verif('Remplacer : la version de A devient la dernière du NAS (ABC), celle de XYZ reste dans l\'historique', [versions(id).length - nv, versions(id).at(-1).tri, versions(id).some(v => v.tri === 'XYZ')], [1, 'ABC', true]);
  await fermerMenu(A);
  await attendre30(A);
  verif('après mon export : plus de bandeau', await bandeau(A), null);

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
