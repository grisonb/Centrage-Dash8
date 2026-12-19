// v1.16 : C92 (cargo : 2 sièges CÔTE À CÔTE, hublot + couloir du côté haut ; passagers inchangés ; anciens rangs
// redessinés), C93 (bouton 1-4 choisi clair, petits sièges ≈ 20 % plus gros, fenêtre entière), C90 (chiffres des palettes
// en bleu marine comme le n° de palette). Hors ligne (aucun appel au NAS). Exemples INVENTÉS.
// Lancer : outils/nodew.sh tests/v116.test.cjs
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const MID = 'm-v116';
function etape(id, vol, version, indicatif, charges = {}, extra = {}) {
  return {
    id, cree: 1000 + vol, modifie: 2000 + vol, version, indicatif, trajet: 'LFAA-LFBB', vol: String(vol), date: '19/12/26', equipage: '',
    carbu: { dl: 3000, etape: 1500 }, maxJour: {}, charges: { [version]: charges }, bagages: { [version]: {} }, sieges: { [version]: {} },
    cdm: [], conditions: [], si: [], notes: [], prepare: '', approuve: '', clignote: false, fdm: '', mission: MID, ordreSieges: 2, ...extra,
  };
}
(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const p = await (await nouvelIpad(b, s, 'ipad-v116')).newPage();
  p.on('pageerror', e => erreurs.push(e.message));
  await p.goto(s.url); await p.waitForFunction(() => window.__app);
  const charger = async (t, c) => {
    await p.evaluate(([t, c, mid]) => { localStorage.clear(); localStorage.setItem('centrage-dash8.missions', JSON.stringify([{ id: mid, nom: '', fdm: '', cree: 1 }])); localStorage.setItem('centrage-dash8.centrages', JSON.stringify(t)); localStorage.setItem('centrage-dash8.courant', c); }, [t, c, MID]);
    await p.reload(); await p.waitForFunction(() => window.__app);
  };
  const avionPour = v => p.evaluate(v => { const sel = document.querySelector('#indicatif'); for (const o of sel.options) { sel.value = o.value; sel.dispatchEvent(new Event('change')); if (!document.querySelector(`[data-version="${v}"]`).classList.contains('off')) return o.value; } return null; }, v);
  const rang = i => p.$$eval(`[data-k^="siege:${i}:"]`, t => t.map(x => x.dataset.etat).join(''));
  const calc = () => p.evaluate(() => JSON.stringify(window.__app.calcul().c));
  const ouvrirRang = async i => { await p.click(`[data-k="rang:${i}"].plus`); await p.locator('#rg').waitFor(); };
  const av = {}; for (const v of ['Pax', 'Combi', 'Fret']) av[v] = await avionPour(v);

  console.log('— C92 : cargo côte à côte');
  await charger([etape('e-1', 1, 'Pax', av.Pax, { Q86: 200 })], 'e-1');
  await ouvrirRang(4);
  verif('petits sièges des boutons (haut → bas) : 1 hublot haut ; 2 hublot + couloir haut ; 3 + hublot bas ; 4 plein',
    await p.$$eval('#rg .nc-bt', t => t.map(x => x.querySelector('b').textContent + ':' + [...x.querySelectorAll('.nc-mini i')].map(i => (i.classList.contains('p') ? 'C' : '-')).join(''))), ['1:C---', '2:CC--', '3:CC-C', '4:CCCC']);
  await p.click('#rg-a');
  const dessins = [], calcs = [];
  for (const k of [1, 2, 3, 4]) { await ouvrirRang(4); await p.click(`#rg [data-nc="${k}"]`); await p.click('#rg-ok'); dessins.push(await rang(4)); calcs.push(await calc()); }
  verif('dessin de l\'avion : 1 Bvvv ; 2 BBvv (côte à côte) ; 3 BBvB ; 4 BBBB', dessins, ['Bvvv', 'BBvv', 'BBvB', 'BBBB']);
  verif('calcul identique quel que soit le nombre', calcs.every(x => x === calcs[0]), true);
  await ouvrirRang(4); await p.click('#rg [data-nc="2"]'); await p.click('#rg [data-j="7"]'); await p.click('#rg-ok');
  verif('Reproduire aux rangs : même dessin côte à côte', [await rang(4), await rang(7)], ['BBvv', 'BBvv']);
  await p.screenshot({ path: 'tests/sorties/v116-avion-cargo-2.png' });
  await ouvrirRang(0); await p.click('#rg [data-a="2"]'); await p.click('#rg-ok');
  verif('PASSAGERS inchangés (C82) : 2 adultes = les deux hublots', await rang(0), 'AvvA');
  // ancien rang cargo à 2 (enregistré en 1.15 : les deux hublots) : redessiné côte à côte, calcul identique
  await charger([etape('e-2', 2, 'Pax', av.Pax, { Q86: 200, O82: 2 }, { sieges: { Pax: { Q86: ['C', '', '', 'C'], Q82: ['A', '', '', 'A'] } } })], 'e-2');
  const cAncien = await calc();
  verif('ancien rang cargo à 2 (1.15) : redessiné côte à côte ; rang passagers gardé', [await rang(4), await rang(0)], ['BBvv', 'AvvA']);
  verif('… le calcul ne change pas, les données ne sont pas réécrites', [await calc() === cAncien, (await p.evaluate(() => window.__app.etat().sieges.Pax.Q86))], [true, ['C', '', '', 'C']]);
  // Combi : rang de 2 sièges (côté bas : couloir, hublot) : 1 = hublot
  await charger([etape('e-3', 3, 'Combi', av.Combi, { Q85: 80 }, { sieges: { Combi: { Q85: ['C', ''] } } })], 'e-3');
  verif('Combi rang de 2 sièges, cargo sur 1 : le hublot', await rang(1), 'vB');

  console.log('— C93 : bouton choisi clair, petits sièges plus gros');
  await charger([etape('e-1', 1, 'Pax', av.Pax, { Q86: 200 }, { sieges: { Pax: { Q86: ['C', 'C', '', ''] } } })], 'e-1');
  await ouvrirRang(4);
  const st = await p.evaluate(() => {
    const cs = x => getComputedStyle(x), on = document.querySelector('#rg .nc-bt.on'), off = document.querySelector('#rg .nc-bt:not(.on)');
    const mini = (bt, occ) => { const i = bt.querySelector(`.nc-mini i${occ ? '.p' : ':not(.p)'}`); const r = i.getBoundingClientRect(); return [cs(i).backgroundColor, cs(i).borderTopColor, Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]; };
    return { choisi: on.dataset.nc, fond: cs(on).backgroundColor, bord: [cs(on).borderTopColor, cs(on).borderTopWidth], chiffre: cs(on.querySelector('b')).color,
      occupeChoisi: mini(on, true), videChoisi: mini(on, false), occupe: mini(off, true), vide: mini(off, false) };
  });
  verif('bouton choisi : fond beige, bordure marron foncé 3 pt, chiffre marron foncé', [st.choisi, st.fond, st.bord, st.chiffre], ['2', 'rgb(239, 226, 210)', ['rgb(107, 66, 32)', '3px'], 'rgb(107, 66, 32)']);
  verif('petits sièges : occupé marron foncé plein, vide blanc bordé gris, ≈ 16 × 14,5 (13 × 12 avant), même dessin sur tous les boutons',
    [st.occupeChoisi, st.videChoisi, st.occupe, st.vide], [['rgb(107, 66, 32)', 'rgb(107, 66, 32)', 16, 14.5], ['rgb(255, 255, 255)', 'rgb(138, 150, 166)', 16, 14.5], ['rgb(107, 66, 32)', 'rgb(107, 66, 32)', 16, 14.5], ['rgb(255, 255, 255)', 'rgb(138, 150, 166)', 16, 14.5]]);
  await p.click('#rg [data-j="11"]');
  const fe = await p.evaluate(() => { const f = document.querySelector('#fenetre'), r = f.getBoundingClientRect(); return [Math.round(r.height), r.top >= 0 && r.bottom <= innerHeight && f.scrollHeight <= f.clientHeight + 1]; });
  verif('fenêtre du rang CARGO entière à 1080 × 810 (Reproduire, boutons du bas)', fe[1], true);
  console.log(`    hauteur de la fenêtre du rang CARGO : ${fe[0]} pt`);
  await p.screenshot({ path: 'tests/sorties/v116-rang-cargo-2.png' });
  await p.click('#rg-a');

  console.log('— C90 : chiffres des palettes en bleu marine');
  await charger([etape('e-4', 4, 'Fret', av.Fret, { S84: 500, S85: 1250 })], 'e-4');
  await p.waitForFunction(() => { const r = document.querySelector('[data-k^="palette:"] rect'); return r && r.getBoundingClientRect().height > 0; });
  const pal = await p.$$eval('[data-k^="palette:"] .pal-m', t => t.map(m => {
    const g = m.closest('g'), nT = g.querySelector('.pal-n'), cs = x => getComputedStyle(x).fill;
    return [cs(nT), [...m.querySelectorAll('tspan')].map(cs), cs(m) === cs(nT), getComputedStyle(m).fontWeight, g.querySelector('rect').getAttribute('fill'), g.querySelector('rect').getAttribute('stroke')];
  }));
  verif('chiffres et « kg » du même bleu que le n° de palette, gras ; fond marron clair et bordure inchangés',
    pal.map(x => [x[1].every(c => c === x[0]), x[2], x[3], x[4], x[5]]), [[true, true, '800', '#efe2d2', '#8a5a2b'], [true, true, '800', '#efe2d2', '#8a5a2b']]);
  await p.screenshot({ path: 'tests/sorties/v116-palettes-fret.png' });

  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}  (${Math.round((Date.now() - debut) / 1000)} s)`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
