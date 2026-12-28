// v1.42 (C175) : carburants lus tels qu'affichés dans Suivi. Faux NAS seulement, données inventées.
// Lancer : outils/nodew.sh tests/v142.test.cjs
const fs = require('node:fs'), path = require('node:path');
const { webkit, demarrerServeur, nouvelIpad, RACINE } = require('./commun.cjs');
const { fauxSuivi, fiche, MDP_SUIVI } = require('./faux-suivi.cjs');
const CAPT = process.argv.includes('--captures') ? path.join(RACINE, 'donnees-privees', 'captures-c175') : null;
let n = 0, ko = 0;
const verif = (nom, o, a) => { n++; const ok = JSON.stringify(o) === JSON.stringify(a); if (!ok) ko++; console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(o)}${ok ? '' : `  (attendu ${JSON.stringify(a)})`}`); };
(async () => {
  if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
  const s = await demarrerServeur(), b = await webkit.launch(), erreurs = [];
  const aff = (to, et, plus = {}) => ({ fuelTOAffiche: to, etapeFuelAffiche: et, fuelLdgAffiche: null, ...plus });
  const f1 = x => fiche('f1', 1, 'LFAA', 'LFBB', x);
  s.etat.suivi = fauxSuivi([f1(aff(5400, 1300)), fiche('f2', 2, 'LFBB', 'LFCC'), fiche('f3', 3, 'LFCC', 'LFDD', aff(null, null)), fiche('f4', 4, 'LFDD', 'LFEE', { fuelTOAffiche: 6200 })]);
  const c = await nouvelIpad(b, s, 'ipad'), p = await c.newPage(); p.on('pageerror', e => erreurs.push(e.message));
  await p.goto(s.url); await p.waitForFunction(() => window.__app);
  let premier = true;
  const importer = async photo => {
    await p.click('#btn-menu'); if (premier) { await p.fill('#m-fdm', '9122030'); await p.locator('#m-fdm').blur(); }
    await p.locator('#m-suivi').dispatchEvent('click'); if (premier) { await p.fill('#sv-mdp', MDP_SUIVI); await p.click('#sv-ok'); premier = false; }
    await p.waitForSelector('#sv-tete'); if (photo && CAPT) await p.screenshot({ path: path.join(CAPT, photo) });
    const r = await p.$$eval('.sv-l', t => t.map(x => [(x.querySelector('.sv-carbu') || {}).textContent || '', /Pas dans Suivi : .*carburant/.test(x.textContent)]));
    if (await p.locator('#sv-oui').count()) { await p.click('#sv-oui'); await p.waitForFunction(() => document.querySelector('#menu').hidden); } else { await p.click('#sv-non'); await p.click('#m-fermer'); }
    return r;
  };
  const carbu = () => p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.centrages')).filter(e => e.vol).sort((a, b) => a.vol - b.vol).map(e => [e.carbu.dl, e.carbu.etape]));
  const MSG = 'Carburant non confirmé : ouvre la fiche dans Suivi puis réimporte';
  verif('résumé : fiches 2 et 4 (champs absents) signalées, fiche 3 (null) : pas dans Suivi', await importer('resume.png'), [['', false], [MSG, false], ['', true], [MSG, false]]);
  verif('affichés pris (pas fuelTO 5001) ; ancienne : lecture d\'avant ; null : vide ; un seul champ présent : lui, l\'autre comme avant', await carbu(), [[5400, 1300], [5002, 1002], [null, null], [6200, 1004]]);
  s.etat.suivi.mettre(f1(aff(5650, 1250))); s.etat.suivi.mettre(fiche('f2', 2, 'LFBB', 'LFCC', aff(5900, 1002))); s.etat.suivi.mettre(fiche('f3', 3, 'LFCC', 'LFDD', aff(4000, 0)));
  verif('réimport après changement dans Suivi : plus que la 4 signalée', (await importer()).map(x => !!x[0]), [false, false, false, true]);
  verif('… valeurs suivies (l\'ancienne corrigée, 0 kg accepté)', await carbu(), [[5650, 1250], [5900, 1002], [4000, 0], [6200, 1004]]);
  await p.evaluate(() => { const k = 'centrage-dash8.centrages', t = JSON.parse(localStorage.getItem(k)); t.find(e => e.vol === '1').carbu.dl = 6100; localStorage.setItem(k, JSON.stringify(t)); }); await p.reload(); await p.waitForFunction(() => window.__app);
  s.etat.suivi.mettre(f1(aff(5700, 1260))); await importer();
  verif('décollage tapé ici : gardé ; étape non retouchée : suit', (await carbu())[0], [6100, 1260]);
  s.etat.suivi.mettre(fiche('f2', 2, 'LFBB', 'LFCC', aff(null, 1002))); await importer();
  verif('valeur devenue null dans Suivi : rien d\'effacé ici, fuelTO pas repris', (await carbu())[1], [5900, 1002]);
  verif('aucune erreur de page', erreurs, []);
  await b.close(); s.srv.close(); console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); console.log(`${n - ko}/${n} avant l'arrêt`); process.exit(1); });
