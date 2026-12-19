// Mesure de la hauteur de l'écran principal sur iPad 9 (1080 × 810, barre d'état iOS de 24 points ôtée) :
// avion vide puis avion très chargé. Usage : outils/nodew.sh tests/hauteur.cjs
// v1.7 : bas du bouton « Feuille de centrage » 738,8 (vide) et 772,8 (très chargé) sur 786.
// v1.8 : plus de bouton en bas (il est dans le menu ☰) : bas des 3 cases du bas, hauteur de page, contenu des cases.
const path = require('path');
const { webkit, demarrerServeur, IPAD, protegerNas } = require('./commun.cjs');
(async () => {
  const s = await demarrerServeur(); const b = await webkit.launch();
  const p = await b.newPage({ ...IPAD, viewport: { width: 1080, height: 786 } });
  await protegerNas(p);
  await p.goto(s.url); await p.waitForFunction(() => window.__app);
  const mesure = async nom => {
    const m = await p.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect();
      // place libre restante dans chaque case du bas (contenu réel / hauteur de la case)
      const libre = [...document.querySelectorAll('#principal .k')].map(k => Math.round(k.getBoundingClientRect().bottom - Math.max(...[...k.children].map(c => c.getBoundingClientRect().bottom))));
      return { bas: r('#principal').bottom, vue: innerHeight, doc: document.documentElement.scrollHeight, avion: r('#cabine svg').height, larg: r('#cabine svg').width, libre };
    });
    console.log(`${nom} : bas des cases ${Math.round(m.bas * 10) / 10} / ${m.vue} · page ${m.doc} ${m.doc <= m.vue ? '(sans défilement)' : '(DÉFILEMENT)'} · avion ${m.larg.toFixed(0)} × ${m.avion.toFixed(1)} · place libre dans les cases ${m.libre.join(' / ')}`);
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
