// Mesure de la hauteur de l'écran principal sur iPad 9 (1080 × 810, barre d'état iOS de 24 points ôtée) :
// bas du bouton « Feuille de centrage », avion vide puis avion très chargé. Usage : outils/nodew.sh tests/hauteur.cjs
const path = require('path');
const { webkit, demarrerServeur, IPAD } = require('./commun.cjs');
(async () => {
  const s = await demarrerServeur(); const b = await webkit.launch();
  const p = await b.newPage({ ...IPAD, viewport: { width: 1080, height: 786 } });
  await p.goto(s.url); await p.waitForFunction(() => window.__app);
  const mesure = async nom => {
    const [bas, vue, doc] = await p.evaluate(() => [document.querySelector('#btn-feuille').getBoundingClientRect().bottom, innerHeight, document.documentElement.scrollHeight]);
    console.log(`${nom} : bas du bouton ${Math.round(bas * 10) / 10} / ${vue} · page ${doc} ${doc <= vue ? '(sans défilement)' : '(DÉFILEMENT)'}`);
  };
  await mesure('avion vide');
  await p.evaluate(() => {
    const e = window.__app.etat(); const ch = e.charges.Pax = {}; const bg = (e.bagages ??= {}).Pax = {};
    for (let r = 82; r <= 96; r++) { ch['O' + r] = 3; ch['P' + r] = 1; ch['Q' + r] = 100; bg['Q' + r] = { n: 4, p: 25 }; }
    ch.Q97 = 1234; ch.R77 = 1; ch.P78 = 1; ch.P79 = 1; ch.O101 = 1708; ch.O102 = 234; ch.O99 = 227; ch.O98 = 42;
    e.carbu = { dl: 5600, etape: 4100 };
  });
  await p.click('#versions [data-version="Pax"]');
  await mesure('avion très chargé');
  await p.screenshot({ path: path.join(__dirname, 'sorties', 'hauteur-charge.png') });
  await b.close(); s.srv.close();
})();
