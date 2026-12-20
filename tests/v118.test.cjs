// v1.18 : C99 (« kg » après chaque valeur du détail cargo), C100 (texte centré dans les pastilles et l'en-tête de la
// fenêtre du rang), C101 (pastilles plus hautes, polices plus grandes, avion inchangé). Hors ligne (aucun appel au NAS).
// Exemples INVENTÉS. Lancer : outils/nodew.sh tests/v118.test.cjs
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (detail ? ` [${detail}]` : ''), !!cond, true);
const MID = 'm-v118';
const etape = (version, indicatif, ch) => ({
  id: 'e-1', cree: 1, modifie: 2, version, indicatif, trajet: 'LFAA-LFBB', vol: '1', date: '19/12/26', equipage: '', carbu: { dl: 3000, etape: 1500 },
  maxJour: {}, charges: { [version]: ch }, bagages: {}, sieges: {}, cdm: [], conditions: [], si: [], notes: [], prepare: '', approuve: '', clignote: false,
  fdm: '', mission: MID, ordreSieges: 2,
});
const EXEMPLE = { O82: 4, O83: 4, O84: 4, O85: 4, O86: 4, O87: 4, O88: 1, Q94: 120, Q95: 120, Q96: 120, Q97: 120, O101: 1000 };
// hauteur de l'avion (dessin) en 1.17, mesurée sur le commit b855dc2 avec les mêmes chargements
const AVION117 = { pax: 250.5, fret: 240.8 };
const FRET = Object.fromEntries([...Array(14)].map((_, i) => ['S' + (84 + i), 1250]).concat([['P98', 40], ['P99', 900], ['P100', 300]]));

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const p = await (await nouvelIpad(b, s, 'ipad-v118')).newPage();
  p.on('pageerror', e => erreurs.push(e.message));
  await p.setViewportSize({ width: 1080, height: 810 });
  await p.goto(s.url); await p.waitForFunction(() => window.__app);
  const charger = async e => {
    await p.evaluate(([e, mid]) => { localStorage.clear(); localStorage.setItem('centrage-dash8.missions', JSON.stringify([{ id: mid, nom: '', fdm: '', cree: 1 }])); localStorage.setItem('centrage-dash8.centrages', JSON.stringify([e])); localStorage.setItem('centrage-dash8.courant', e.id); }, [e, MID]);
    await p.reload(); await p.waitForFunction(() => window.__app);
  };
  const sp = t => t.replace(/\u202f/g, ' ');
  // mesure complète de la bande et des pastilles
  const mesure = () => p.evaluate(() => {
    const R = x => x.getBoundingClientRect(), r1 = v => Math.round(v * 10) / 10;
    const ps = [...document.querySelectorAll('#resume .pst')], vers = R(document.querySelector('.ligne-vol .chips'));
    const svg = R(document.querySelector('#cabine svg')), textes = [...document.querySelectorAll('#cabine svg text')].map(t => R(t).top);
    const centre = (x, y) => Math.abs((R(x).left + R(x).right) / 2 - (R(y).left + R(y).right) / 2);
    const l = document.querySelector('.ligne-vol'), h1 = R(l).height, r = document.querySelector('#resume');
    r.style.display = 'none'; const h0 = R(l).height; r.style.display = '';
    return {
      haut: ps.map(x => r1(R(x).height)), b: parseFloat(getComputedStyle(ps[0].querySelector('b')).fontSize),
      det: parseFloat(getComputedStyle(ps[1].querySelector('span')).fontSize),
      centre: ps.every(x => ['b', 'span'].every(t => getComputedStyle(x.querySelector(t)).textAlign === 'center' || getComputedStyle(x).textAlign === 'center') && centre(x.querySelector('b'), x) < 1.5 && centre(x.querySelector('span'), x) < 1.5),
      margeHaut: Math.min(...ps.map(x => R(x.querySelector('b')).top - R(x).top)), margeBas: Math.min(...ps.map(x => R(x).bottom - R(x.querySelector('span')).bottom)),
      uneLigne: ps.every(x => R(x.querySelector('span')).height < parseFloat(getComputedStyle(x.querySelector('span')).fontSize) * 1.6),
      chevauche: R(ps[0]).left < vers.right - 0.5, sortDroite: R(ps[ps.length - 1]).right > R(document.querySelector('.card.vol')).right,
      sousEtiquettes: Math.max(...ps.map(x => R(x).bottom)) <= Math.min(svg.top + 8, ...textes) + 0.5,
      avion: r1(svg.height), bandeMeme: h1 <= h0 + 0.5, page: document.documentElement.scrollHeight <= innerHeight,
    };
  });

  console.log('— C99 : « kg » après chaque valeur du détail cargo');
  await charger(etape('Pax', 'MILAN 80', EXEMPLE));
  verif('détail cargo (exemple de la capture)', sp(await p.$eval('#pst-cargo span', x => x.textContent)), 'cab. 480 kg · CPT3 1 000 kg · CPT4 0 kg');
  const tres = { ...EXEMPLE, O99: 200, O100: 300, O98: 40, O102: 400 };
  await charger(etape('Pax', 'MILAN 80', tres));
  const detTres = sp(await p.$eval('#pst-cargo span', x => x.textContent));
  verif('très chargé : tous les éléments, chacun avec « kg »', detTres, 'cab. 480 kg · galley 200 kg · CPT2 300 kg · pend. 40 kg · CPT3 1 000 kg · CPT4 400 kg');
  const mT = await mesure();
  vrai('très chargé : une seule ligne, rien ne chevauche les onglets, page sans défilement', mT.uneLigne && !mT.chevauche && !mT.sortDroite && mT.bandeMeme && mT.page, JSON.stringify(mT));
  vrai('très chargé : détail ≥ 8 px, gros chiffre ≥ 13 px', mT.det >= 8 && mT.b >= 13, `détail ${mT.det} px, chiffre ${mT.b} px`);
  await charger(etape('Fret', 'MILAN 80', FRET));
  verif('Fret : palettes et soutes avec « kg »', sp(await p.$eval('#pst-cargo span', x => x.textContent)), 'pend. 40 kg · pal. 17 500 kg · CPT3 900 kg · CPT4 300 kg');

  console.log('— C100 / C101 : texte centré, pastilles plus hautes, avion inchangé');
  for (const [nom, e] of [['pax', etape('Pax', 'MILAN 80', EXEMPLE)], ['fret', etape('Fret', 'MILAN 80', FRET)]]) {
    await charger(e); const m = await mesure();
    vrai(`${nom} : gros chiffre et détail centrés dans les 3 pastilles`, m.centre);
    vrai(`${nom} : pastilles 45 px de haut (1.17 : 26 à 33), gros chiffre 20 px (1.17 : 12 à 17)`, m.haut.every(h => h >= 44) && m.b === 20, `${m.haut} ; ${m.b} px ; détail ${m.det} px`);
    vrai(`${nom} : détail non coupé (marge en haut ≥ 2, en bas ≥ 3)`, m.margeHaut >= 2 && m.margeBas >= 3 && m.uneLigne, `haut ${m.margeHaut}, bas ${m.margeBas}`);
    vrai(`${nom} : sous les étiquettes de l'avion, bande même hauteur`, m.sousEtiquettes && m.bandeMeme && m.page && !m.chevauche);
    verif(`${nom} : hauteur de l'avion inchangée`, m.avion, AVION117[nom]);
  }
  // vrais touchers 24,5 pt au-dessus et 21 pt au-dessous du centre des onglets : zone de 45,5 pt, sans toucher au dessin de l'avion
  const toucher = async (v, dy) => { const bb = await p.locator(`.ligne-vol .chip[data-version="${v}"]`).boundingBox(); await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2 + dy); await p.waitForTimeout(150); return p.getAttribute('.ligne-vol .chip.on', 'data-version'); };
  const hautChip = (await p.locator('.ligne-vol .chip').first().boundingBox()).height;
  verif(`onglets faciles à toucher : zone de 44 pt (onglet dessiné ${hautChip} px)`, [await toucher('Pax', -24.5), await toucher('Fret', 21), await toucher('Pax', 21), await toucher('Fret', -24.5)], ['Pax', 'Fret', 'Pax', 'Fret']);

  console.log('— 7 versions + MR, pire cas');
  const avions = await p.$$eval('#indicatif option', t => t.map(o => o.value));
  const pire = {
    Pax: { ...tres, Q82: 90, P83: 0, O98: 150 },
    Fret: { ...FRET, P98: 150, P99: 1500, P100: 900 },
    Combi: { O84: 1, O85: 1, O86: 4, Q87: 1200, Q88: 1200, Q89: 1200, P101: 300, P102: 300, P103: 1500, P104: 900, ...Object.fromEntries([...Array(9)].map((_, i) => ['O' + (91 + i), 1250])) },
    ECA: { O84: 4, P85: 4, Q86: 1200, Q87: 1200, O89: 1250, O90: 1250, O91: 1250, P92: 150, P93: 1500, P94: 900 },
    ABE: { S85: 6000, P86: 150, P87: 1500, P88: 900 },
  };
  for (const v of ['Pax', 'Pax +Tank', 'Fret', 'Combi', 'Combi + Tank', 'ECA', 'ABE']) {
    const ch = pire[v.startsWith('Pax') ? 'Pax' : v.startsWith('Combi') ? 'Combi' : v];
    for (const av of avions) {
      await charger(etape(v, av, ch)); if (await p.isVisible('#indispo')) continue;
      const m = await mesure(), det = sp(await p.$eval('#pst-cargo span', x => x.textContent));
      const elements = det.split(' · '), avecKg = elements.every(x => / kg$/.test(x));
      vrai(`${v} ${av.replace('MILAN ', 'M')} : détail ${elements.length} éléments avec kg, 1 ligne, rien ne chevauche, avion et page OK`, avecKg && m.uneLigne && !m.chevauche && !m.sortDroite && m.bandeMeme && m.page && m.sousEtiquettes, `chiffre ${m.b} px, détail ${m.det} px`);
      break;
    }
  }
  await charger(etape('Pax', avions.find(a => /73/.test(a)), { ...pire.Pax, O89: 4 }));
  const mMR = await mesure();
  vrai('Pax MR (M73) pire cas : 1 ligne, rien ne chevauche, page sans défilement', mMR.uneLigne && !mMR.chevauche && mMR.bandeMeme && mMR.page && mMR.sousEtiquettes, `chiffre ${mMR.b} px, détail ${mMR.det} px`);

  console.log('— C100 : en-tête de la fenêtre du rang centré');
  await charger(etape('Pax', 'MILAN 80', EXEMPLE));
  await p.click('[data-k="rang:15"].plus'); await p.locator('#rg').waitFor();
  vrai('cases pax et cargo : chaque ligne centrée dans sa case', await p.evaluate(() => ['#rg-total', '#rg-cargo'].every(sel => {
    const c = document.querySelector(sel), r = c.getBoundingClientRect(), m = (r.left + r.right) / 2;
    return [...c.children].every(x => { const q = x.getBoundingClientRect(); return Math.abs((q.left + q.right) / 2 - m) < 1.5; });
  })));
  await p.click('#rg-a');

  verif('badge de version', (await p.textContent('#rev-titre')).replace(/v1\.1[89]/, 'v1.1x'), 'v1.1x · Rév. 34'); // 1.18 ou plus récent
  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}  (${Math.round((Date.now() - debut) / 1000)} s)`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
