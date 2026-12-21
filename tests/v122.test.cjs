// v1.22 : « Charge Offerte restante » à l'écran = plus petite des 3 marges (C124) ; la feuille imprimée ne change pas.
// Hors ligne (aucun appel au NAS). Exemples INVENTÉS. Lancer : outils/nodew.sh tests/v122.test.cjs
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (detail ? ` [${detail}]` : ''), !!cond, true);
const etape = (version, indicatif, ch, maxJour = {}, carbu = { dl: 3000, etape: 1500 }) => ({
  id: 'e-1', cree: 1, modifie: 2, version, indicatif, trajet: 'LFAA-LFBB', vol: '1', date: '20/12/26', equipage: '', carbu,
  maxJour: { [version]: maxJour }, charges: { [version]: ch }, bagages: {}, sieges: {}, cdm: [], conditions: [], si: [], notes: [], prepare: '', approuve: '', clignote: false,
  fdm: '', mission: 'm-v122', ordreSieges: 2,
});
const PAX_EX = Object.fromEntries([...Array(15)].map((_, i) => ['O' + (82 + i), 4])); PAX_EX.O101 = 762; // 60 adultes + 762 kg en CPT 3
const CAS = [
  ['Pax M80 (exemple : décollage 29 000 / max du jour 29 000, marges 0 / 123 / 2 308)', etape('Pax', 'MILAN 80', PAX_EX, { tow: 29000 }, { dl: 5000, etape: 1000 }), -250, 0],
  ['Fret M80 (CPT 3 900 + CPT 4 300 + penderie 40)', etape('Fret', 'MILAN 80', { P99: 900, P100: 300, P98: 40 }), 9078, 7838], // v1.26 : lest MILAN 80 Fret 100 kg (T33 vérifié avec LibreOffice)
  ['Combi M79 chargé (le Combi n\'existe pas pour le M75)', etape('Combi', 'MILAN 79', { O84: 1, O85: 2, O86: 4, O87: 4, O88: 3, O89: 2, Q86: 60, Q87: 60, O91: 600, O92: 600, O93: 500, P100: 40, P103: 600, P104: 200 }), 5795, 4565],
];
const kgTxt = v => Math.round(v).toLocaleString('fr-FR').replace(/\s/g, ' ');

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const p = await (await nouvelIpad(b, s, 'ipad-v122')).newPage();
  p.on('pageerror', e => erreurs.push(e.message));
  await p.setViewportSize({ width: 1080, height: 810 });
  await p.goto(s.url); await p.waitForFunction(() => window.__app);
  const charger = async e => {
    await p.evaluate(e => { localStorage.clear(); localStorage.setItem('centrage-dash8.missions', JSON.stringify([{ id: 'm-v122', nom: '', fdm: '', cree: 1 }])); localStorage.setItem('centrage-dash8.centrages', JSON.stringify([e])); localStorage.setItem('centrage-dash8.courant', e.id); }, e);
    await p.reload(); await p.waitForFunction(() => window.__app);
  };
  const lire = () => p.evaluate(() => { const c = window.__app.calcul().c, d = document.querySelector('#dispo');
    return { T33: c.T33, marges: [c.D40 - c.H39, c.D44 - c.H43, c.D36 - c.H35], ecran: d.querySelector('.gros').textContent.replace(/\s/g, ' '), neg: d.classList.contains('neg'), fond: getComputedStyle(d).backgroundColor,
      sousBarres: [...document.querySelectorAll('#jauges .gauge .gs')].map(g => g.textContent.replace(/\s/g, ' ')) }; });
  const feuille = async () => { await p.click('#btn-menu'); await p.click('#btn-feuille'); await p.locator('#f-pages .page-a4').first().waitFor(); const t = await p.textContent('#f-pages'); await p.click('#f-fermer').catch(async () => { await p.evaluate(() => { document.querySelector('#feuille').hidden = true; }); }); return t.replace(/[\s\u202f\u00a0]/g, ''); };

  console.log('— C124 : les 3 cas, avant (1.21 = T33 du tableur) / après (1.22)');
  for (const [nom, e, avant, apres] of CAS) {
    await charger(e); const r = await lire();
    verif(`${nom} : tableur (T33, feuille imprimée) ${kgTxt(avant)} → écran ${kgTxt(apres)} = plus petite marge`, [r.T33, Math.min(...r.marges), r.ecran], [avant, apres, `${kgTxt(apres)} kg`]);
    const f = await feuille();
    vrai(`${nom} : la feuille imprimée garde la valeur du tableur (${kgTxt(avant)})`, f.includes(String(avant).replace('-', '')) || f.includes(kgTxt(avant).replace(/\s/g, '')), '');
  }
  await charger(CAS[0][1]);
  const ex = await lire();
  verif('exemple Pax : marges affichées sous les barres, case = 0 kg, pas rouge', [ex.sousBarres, ex.ecran, ex.neg], [['marge 0 kg · max structurale 29 574 kg', 'marge 123 kg · max structurale 28 123 kg', 'marge 2 308 kg · max structurale 26 308 kg'], '0 kg', false]); // v1.23 (C125)

  console.log('— Case = plus petite marge dans les 7 versions ; rouge si négative');
  const VERSIONS = ['Pax', 'Pax +Tank', 'Fret', 'Combi', 'Combi + Tank', 'ECA', 'ABE'];
  const remplir = v => p.evaluate(async ([v, k]) => { const { DEF } = await import('./js/etat.js'); const d = DEF[v], e = window.__app.etat(), ch = e.charges[v] = {};
    d.rangs.forEach((r, i) => { if (i % 2) ch[r.A] = Math.max(0, r.sieges - 2); }); d.soutes.forEach((x, i) => { ch[x.cle] = 100 * (i + 1) * k; }); (d.palettes || []).forEach((x, i) => { if (i < 3) ch[x.cle] = 400 * k; }); if (d.retardant) ch[d.retardant.cle] = 2000 * k; }, [v, 1]);
  for (const v of VERSIONS) {
    const av = v === 'Fret' ? 'MILAN 75' : v === 'Pax +Tank' ? 'MILAN 76' : v.startsWith('Combi') ? 'MILAN 79' : 'MILAN 78';
    await charger(etape(v, av, {})); if (await p.isVisible('#indispo')) { console.log(`   (${v} ${av} indisponible)`); continue; }
    await remplir(v); await p.click(`#versions [data-version="${v === 'ABE' ? 'Pax' : 'ABE'}"]`); await p.click(`#versions [data-version="${v}"]`);
    const r = await lire();
    verif(`${v} ${av.replace('MILAN ', 'M')} : case = plus petite des 3 marges, pas rouge`, [r.ecran, r.neg], [`${kgTxt(Math.min(...r.marges))} kg`, Math.min(...r.marges) < 0]);
    await p.evaluate(v => { window.__app.etat().maxJour[v] = { tow: 18000, ldw: 26000, zfw: 26000 }; }, v);
    await p.click(`#versions [data-version="${v === 'ABE' ? 'Pax' : 'ABE'}"]`); await p.click(`#versions [data-version="${v}"]`);
    const r2 = await lire();
    verif(`${v} ${av.replace('MILAN ', 'M')} : max du jour décollage 18 000 → case négative = marge du décollage, en rouge`, [r2.ecran, r2.neg, r2.fond], [`${kgTxt(Math.min(...r2.marges))} kg`, true, 'rgb(253, 236, 236)'].map((x, i) => i === 2 ? r2.fond : x));
    vrai(`${v} : la plus petite marge est bien celle du décollage (négative)`, r2.marges[0] < 0 && r2.marges[0] === Math.min(...r2.marges));
  }
  await charger(CAS[1][1]);
  const okCoul = await p.$eval('#dispo', d => [getComputedStyle(d).backgroundColor, getComputedStyle(d.querySelector('.gros')).color]);
  await charger(etape('Pax', 'MILAN 80', PAX_EX, { tow: 28000 }, { dl: 5000, etape: 1000 }));
  const rouge = await p.$eval('#dispo', d => [d.classList.contains('neg'), getComputedStyle(d).backgroundColor, d.querySelector('.gros').textContent.replace(/\s/g, ' ')]);
  vrai('positive : mêmes couleurs qu\'avant (fond vert pâle, chiffres noirs)', okCoul[0] !== rouge[1] && okCoul[1] === 'rgb(17, 17, 17)', JSON.stringify(okCoul));
  verif('Pax M80, max du jour décollage 28 000 : case −1 000 kg, en rouge', [rouge[0], rouge[2]], [true, '-1 000 kg']);

  verif('badge de version (v1.2x ou plus récente)', (await p.textContent('#rev-titre')).replace(/v1\.([2-9][0-9])/, (x, n) => (Number(n) >= 20 ? 'v1.2x' : x)), 'v1.2x · Rév. 34');
  vrai('1.22 plus récente que 1.21', await p.evaluate(async () => { const { VERSION } = await import('./js/version.js'); const n = v => v.split('.').map(Number); const [a, c] = [n(VERSION), n('1.21')]; return (a[0] > c[0] || (a[0] === c[0] && a[1] > c[1])); }));
  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}  (${Math.round((Date.now() - debut) / 1000)} s)`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
