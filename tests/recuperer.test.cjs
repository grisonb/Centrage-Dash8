// v1.14 (C80) : « Récupérer la sienne » : après l'opération, la DERNIÈRE version sur le NAS doit être celle de l'autre
// iPad (son trigramme), sinon il recevrait ma version et verrait « modifié par » moi. Deux iPads, faux NAS (ou vrai
// centrage-sync.php local avec VRAI_SYNC) : A modifie et envoie, B modifie, B fait MAJ et choisit « Récupérer la
// sienne », puis A fait MAJ : A garde SA version, sans question ni bandeau. Trigrammes et mot de passe INVENTÉS.
// Lancer : outils/nodew.sh tests/recuperer.test.cjs
const http = require('node:http');
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
const { MDP_TEST } = require('./faux-nas.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const FDM = '026/2030';

(async () => {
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
    await p.evaluate(([t, m]) => localStorage.setItem('centrage-dash8.synchro', JSON.stringify({ tri: t, mdp: m })), [tri, MDP_TEST]);
    p.ip = ip; return p;
  };
  const A = await ipad('ipad-A', 'ABC'), B = await ipad('ipad-B', 'XYZ');
  const menu = async p => { if (await p.locator('#menu').isHidden()) { await p.click('#btn-menu'); await p.waitForTimeout(250); } };
  const fermerMenu = async p => { if (await p.locator('#menu').isVisible()) await p.click('#m-fermer'); };
  const majFin = p => p.waitForFunction(() => !document.querySelector('#m-maj').disabled && !document.querySelector('#m-maj').classList.contains('tourne'));
  const maj = async p => { await menu(p); await p.click('#m-maj'); await majFin(p); await p.waitForTimeout(100); };
  const fdm = async p => { await menu(p); await p.fill('#m-fdm', ''); await p.locator('#m-fdm').pressSequentially(FDM.replace('/', '')); await p.$eval('#m-fdm', el => el.blur()); await fermerMenu(p); };
  const etat = p => p.evaluate(() => window.__app.etat());
  const siege = async (p, k) => { await fermerMenu(p); await p.click(`[data-k="${k}"]`); };
  const lireNas = async () => {
    const corps = JSON.stringify({ fdm: FDM, tri: 'KLM', envois: [], connus: {}, revenir: null });
    if (!process.env.VRAI_SYNC) return s.etat.nas.repondre('maj', 'POST', corps, { 'x-centrage-mdp': MDP_TEST }, 'lecture-test');
    return new Promise((ok, ko2) => {
      const r2 = http.request(process.env.VRAI_SYNC + '/carnet-api/centrage-sync.php?action=maj', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8', Origin: 'https://grisonb.github.io', 'X-Centrage-Mdp': MDP_TEST, 'Content-Length': Buffer.byteLength(corps) } },
        r => { let x = ''; r.on('data', c => { x += c; }); r.on('end', () => ok(JSON.parse(x))); });
      r2.on('error', ko2); r2.end(corps);
    });
  };
  const versions = async id => { const l = await lireNas(); return [...l.etapes[id].historique].reverse(); };

  // mise en place : A envoie une étape, B la reçoit
  await fdm(A); await siege(A, 'siege:0:0'); await maj(A); await fermerMenu(A);
  const id = (await etat(A)).id;
  await fdm(B); await maj(B); await fermerMenu(B);
  verif('B a reçu et ouvert l\'étape de A', (await etat(B)).id, id);

  console.log('— A modifie et envoie, B modifie, B : MAJ → « Récupérer la sienne »');
  await siege(A, 'siege:1:0'); await maj(A); await fermerMenu(A);
  const versionA = JSON.stringify((await etat(A)).charges);
  const nA = (await versions(id)).length;
  await siege(B, 'siege:2:0');
  const versionB = JSON.stringify((await etat(B)).charges);
  await menu(B); await B.click('#m-maj'); await B.locator('#cf-sienne').waitFor(); await B.click('#cf-sienne'); await majFin(B); await B.waitForTimeout(200);
  const v = await versions(id), der = v.at(-1);
  verif('NAS : la DERNIÈRE version est celle de A (trigramme ABC, même n°, rien de nouveau envoyé par B)', [der.tri, v.length - nA, der.revenuDe ?? null], ['ABC', 0, null]);
  verif('B a maintenant la version de A', JSON.stringify((await etat(B)).charges), versionA);
  await menu(B);
  const hist = await B.$$eval('#m-hist > div', t => t.map(x => x.textContent));
  verif('B : sa version reste récupérable dans l\'Historique de son iPad (bouton « Reprendre »)', [hist.some(x => x.includes('gardée sur cet iPad')), await B.locator('#m-hist [data-reprendre]').count()], [true, 1]);
  await fermerMenu(B);

  console.log('— A fait MAJ : il garde SA version, sans question');
  await menu(A); await A.click('#m-maj'); await majFin(A); await A.waitForTimeout(200);
  verif('A : aucune question, rien reçu, sa version gardée, toujours « modifié par ABC »', [await A.locator('#cf-sienne').count(), await A.textContent('#toast'), JSON.stringify((await etat(A)).charges) === versionA, (await etat(A)).sync.tri], [0, 'MAJ faite : 0 envoyée, 0 reçue.', true, 'ABC']);
  await fermerMenu(A);
  await A.clock.fastForward(30000); await A.waitForTimeout(400);
  verif('A : pas de bandeau « Modifié par XYZ » à la vérification suivante', await A.evaluate(() => document.querySelector('#bandeau-autre').hidden), true);

  console.log('— B reprend sa version gardée');
  await menu(B); await B.click('#m-hist [data-reprendre]'); await B.waitForTimeout(200);
  verif('« Reprendre » : B retrouve sa version, à envoyer à la prochaine MAJ', [JSON.stringify((await etat(B)).charges), await B.evaluate(() => document.querySelector('#pastille-sync').className)], [versionB, 'pastille-sync orange']);
  await B.click('#m-maj'); await majFin(B);
  const v2 = await versions(id);
  verif('MAJ de B : sa version devient la dernière (XYZ), sans question', [await B.locator('#cf-sienne').count(), v2.at(-1).tri], [0, 'XYZ']);

  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
