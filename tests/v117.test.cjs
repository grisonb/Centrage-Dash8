// v1.17 : C98 (3 pastilles passagers / cargo / charge totale sur la ligne de l'avion), C96 (total cargo dans l'en-tête de
// la fenêtre du rang), C97 (case kg à la largeur du clavier, dans tous les claviers). Hors ligne (aucun appel au NAS).
// Exemples INVENTÉS. Lancer : outils/nodew.sh tests/v117.test.cjs
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (detail ? ` [${detail}]` : ''), !!cond, true);
const MID = 'm-v117';
const etape = (version, indicatif, ch, extra = {}) => ({
  id: 'e-1', cree: 1, modifie: 2, version, indicatif, trajet: 'LFAA-LFBB', vol: '1', date: '19/12/26', equipage: '', carbu: { dl: 3000, etape: 1500 },
  maxJour: {}, charges: { [version]: ch }, bagages: {}, sieges: {}, cdm: [], conditions: [], si: [], notes: [], prepare: '', approuve: '', clignote: false,
  fdm: '', mission: MID, ordreSieges: 2, ...extra,
});
// exemple de la capture : 25 adultes, cargo 120 kg aux rangs 16-19 (M80 MRE), CPT 3 1 000 kg
const EXEMPLE = { O82: 4, O83: 4, O84: 4, O85: 4, O86: 4, O87: 4, O88: 1, Q94: 120, Q95: 120, Q96: 120, Q97: 120, O101: 1000 };

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const p = await (await nouvelIpad(b, s, 'ipad-v117')).newPage();
  p.on('pageerror', e => erreurs.push(e.message));
  await p.setViewportSize({ width: 1080, height: 810 });
  await p.goto(s.url); await p.waitForFunction(() => window.__app);
  const charger = async e => {
    await p.evaluate(([e, mid]) => { localStorage.clear(); localStorage.setItem('centrage-dash8.missions', JSON.stringify([{ id: mid, nom: '', fdm: '', cree: 1 }])); localStorage.setItem('centrage-dash8.centrages', JSON.stringify([e])); localStorage.setItem('centrage-dash8.courant', e.id); }, [e, MID]);
    await p.reload(); await p.waitForFunction(() => window.__app);
  };
  // v1.21 (C117, C118) : détail en colonnes (nom au-dessus, masse dessous), lu ici « nom masse · nom masse »
  const pst = () => p.$$eval('#resume .pst', t => t.map(x => [x.querySelector('b').textContent, [...x.querySelectorAll('.col-d')].map(c => c.querySelector('i').textContent + ' ' + c.querySelector('b').textContent).join(' · ')]));
  const bande = () => p.evaluate(() => {
    const r = document.querySelector('#resume'), l = document.querySelector('.ligne-vol'), h1 = l.getBoundingClientRect().height;
    r.style.display = 'none'; const h0 = l.getBoundingClientRect().height; r.style.display = '';
    void h0; return { meme: Math.abs(h1 - 44) <= 0.5, // v1.21 (C116) : bande toujours de 44 px (marge au-dessus des onglets)
      entier: r.scrollWidth <= r.clientWidth + 0.5, police: parseFloat(r.style.fontSize), page: document.documentElement.scrollHeight <= innerHeight };
  });

  console.log('— C98 : 3 pastilles (exemple de la capture, M80 Pax)');
  await charger(etape('Pax', 'MILAN 80', EXEMPLE));
  // v1.18 (C99) : « kg » après chaque valeur du détail cargo (espaces fines insécables)
  // v1.21 (C119) : plus de pastille du total ; abréviations avec majuscule, sans point
  verif('pastilles : passagers, cargo (v1.21 : plus de total)', (await pst()).map(x => x.map(t => t.replace(/\u202f/g, ' '))), [['25 pax 2 125 kg', '25 Ad 2 125 kg · 0 Enf 0 kg · Bag 0 kg'], ['Cargo 1 480 kg', 'Cab 480 kg · CPT3 1 000 kg · CPT4 0 kg']]);
  verif('couleurs : bleu, marron', await p.$$eval('#resume .pst', t => t.map(x => getComputedStyle(x).backgroundColor)), ['rgb(232, 240, 251)', 'rgb(243, 230, 214)']); // v1.21 : plus de pastille du total (bleu marine)
  verif('gros texte 20 pt gras (v1.18, C101)', await p.$eval('#pst-pax b', x => [getComputedStyle(x).fontSize, getComputedStyle(x).fontWeight]), ['20px', '800']);
  verif('charge marchande du tableur inchangée (3 855 = 3 605 + penderie 30 + lest 220) ; lest 220', await p.evaluate(() => { const c = window.__app.calcul().c; return [c.T31, c.H9]; }), [3855, 220]);
  verif('bande même hauteur, pastilles entières, page sans défilement', await bande(), { meme: true, entier: true, police: 20, page: true });
  verif('onglets « Pax+Tank », « Combi+Tank » ; immatriculation sans espaces', [await p.$$eval('#versions .chip', t => t.map(x => x.textContent)), await p.textContent('#immat')], [['Pax', 'Pax+Tank', 'Fret', 'Combi', 'Combi+Tank', 'ECA', 'ABE'], (await p.textContent('#immat')).replace(/\s/g, '')]);
  await p.click('#pst-cargo'); await p.click('#pst-pax');
  verif('toucher une pastille : rien ne s\'ouvre', await p.isVisible('#fenetre'), false);
  await p.click('[data-k="siege:7:0"]'); await p.waitForTimeout(150);
  verif('mise à jour en direct (1 adulte de plus)', (await pst()).map(x => x[0]), ['26 pax 2 210 kg', 'Cargo 1 480 kg']); // v1.21 : plus de pastille du total
  await p.screenshot({ path: 'tests/sorties/v117-principal-pastilles.png' });

  console.log('— C98 : 7 versions + MR, pire cas (gros chiffres partout)');
  const avions = await p.$$eval('#indicatif option', t => t.map(o => o.value));
  const versions = ['Pax', 'Pax +Tank', 'Fret', 'Combi', 'Combi + Tank', 'ECA', 'ABE'];
  const pire = {
    Pax: { ...EXEMPLE, Q82: 90, P83: 0, O98: 150, O99: 200, O100: 300, O102: 400 },
    Fret: Object.fromEntries([...Array(14)].map((_, i) => ['S' + (84 + i), 1250]).concat([['P98', 150], ['P99', 1500], ['P100', 900]])),
    Combi: { O84: 1, O85: 1, O86: 4, Q87: 1200, Q88: 1200, Q89: 1200, P101: 300, P102: 300, P103: 1500, P104: 900, ...Object.fromEntries([...Array(9)].map((_, i) => ['O' + (91 + i), 1250])) },
    ECA: { O84: 4, P85: 4, Q86: 1200, Q87: 1200, O89: 1250, O90: 1250, O91: 1250, P92: 150, P93: 1500, P94: 900 },
    ABE: { S85: 6000, P86: 150, P87: 1500, P88: 900 },
  };
  for (const v of versions) {
    const ch = pire[v.startsWith('Pax') ? 'Pax' : v.startsWith('Combi') ? 'Combi' : v];
    for (const av of avions) {
      await charger(etape(v, av, ch));
      if (await p.isVisible('#indispo')) continue;
      const r = await bande();
      vrai(`${v} ${av.replace('MILAN ', 'M')} : bande même hauteur, pastilles entières (police ≥ 11), page sans défilement`, r.meme && r.entier && r.police >= 11 && r.page, JSON.stringify(r));
      break; // un avion par version (les noms des onglets ne changent pas d'un avion à l'autre)
    }
  }
  // MR : M73 Pax (rangs 1 à 16)
  await charger(etape('Pax', avions.find(a => /73/.test(a)), { ...EXEMPLE, O89: 4 }));
  const rMR = await bande();
  vrai('Pax MR : bande même hauteur, pastilles entières', rMR.meme && rMR.entier && rMR.page, JSON.stringify(rMR));
  await charger(etape('ABE', avions.find(a => /7[3-9]|80/.test(a)), pire.ABE));
  // v1.21 (C119) : plus de pastille du total (le retardant / eau reste affiché sur le dessin de l'avion)
  if (!(await p.isVisible('#indispo'))) verif('ABE : 2 pastilles, plus de total', await p.$$eval('#resume .pst', t => t.map(x => x.id)), ['pst-pax', 'pst-cargo']);

  console.log('— C96 : total cargo dans la fenêtre du rang');
  await charger(etape('Pax', 'MILAN 80', EXEMPLE));
  await p.click('[data-k="rang:15"].plus'); await p.locator('#rg').waitFor();
  const tete = () => p.evaluate(() => ({ pax: document.querySelector('#rg-total').innerText.replace(/[\u202f\u00a0]/g, ' ').split('\n'), cargo: document.querySelector('#rg-cargo b').textContent, det: [...document.querySelectorAll('#rg-cargo-det .col-d')].map(c => c.querySelector('i').textContent + ' ' + c.querySelector('b').textContent.replace(/\u202f/g, ' ')).join(' · '), l2: (document.querySelector('#rg-cargo-l2') || {}).textContent }));
  verif('en-tête : « 25 pax » + « Cargo 1 480 kg », kg après chaque valeur, lest non compté (v1.21 : colonnes comme les pastilles)', await tete(), { pax: ['25 pax 2 125 kg', '25 Ad', '2 125 kg', '0 Enf', '0 kg', 'Bag', '0 kg'], cargo: 'Cargo 1 480 kg', det: 'Cab 480 kg · CPT3 1 000 kg · CPT4 0 kg', l2: 'rangs 16-19 · lest 220 kg non compté' });
  verif('case cargo marron, bordure marron', await p.$eval('#rg-cargo', x => [getComputedStyle(x).backgroundColor, getComputedStyle(x).borderTopColor]), ['rgb(243, 230, 214)', 'rgb(138, 90, 43)']);
  for (const t of ['C', '2', '0', '0']) await p.click(`#rg .kp [data-t="${t}"]`);
  verif('en direct pendant la frappe (120 → 200 au rang 19)', [(await tete()).cargo, (await tete()).det], ['Cargo 1 560 kg', 'Cab 560 kg · CPT3 1 000 kg · CPT4 0 kg']);
  await p.click('#rg [data-j="0"]');
  verif('« Reproduire aux rangs » compté (rang 3 reçoit aussi 200)', [(await tete()).cargo, (await tete()).l2], ['Cargo 1 760 kg', 'rangs 3, 16-19 · lest 220 kg non compté']);
  // v1.21 (C121) : case cargo sur toute la largeur : la fenêtre peut être plus haute qu'en 1.16 ; elle reste entière, sans défilement
  vrai('fenêtre CARGO entière, sans défilement, rien ne dépasse', await p.evaluate(() => { const f = document.querySelector('#fenetre'), r = f.getBoundingClientRect(), z = document.querySelector('#rg').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && f.scrollHeight <= f.clientHeight + 1 && ![...document.querySelectorAll('#rg *')].some(x => x.getBoundingClientRect().right > z.right + 0.5); }));
  await p.screenshot({ path: 'tests/sorties/v117-rang-cargo.png' });
  await p.click('#rg [data-mode="pax"]');
  vrai('même en-tête en mode PAX', await p.isVisible('#rg-cargo') && await p.isVisible('#rg-total'));
  await p.click('#rg-a');
  verif('Annuler : rien ne change', (await pst())[1][0], 'Cargo 1 480 kg');
  // scénario le plus haut (comme en 1.16) : rang PAX, 2 bagages, clavier, 7 rangs à reproduire ; puis CARGO
  await charger(etape('Pax', 'MILAN 80', { ...EXEMPLE, O84: 2, Q84: 40, O99: 50 }));
  await p.click('[data-k="rang:2"].plus'); await p.locator('#rg').waitFor();
  await p.click('#rg [data-g="2"]'); await p.waitForTimeout(100);
  if (!(await p.locator('#rg .kp').count())) await p.click('#rg-p');
  for (const j of [5, 6, 7, 8, 9, 10, 11]) await p.click(`#rg [data-j="${j}"]`);
  // v1.21 (C121) / v1.22 : plus haute qu'en 1.16 (case cargo pleine largeur) ; entière et sans défilement, à 810 et à 786 (iPad)
  const hF = () => p.evaluate(() => { const f = document.querySelector('#fenetre'), r = f.getBoundingClientRect(); return { h: Math.round(r.height), entiere: r.top >= 0 && r.bottom <= innerHeight && f.scrollHeight <= f.clientHeight + 1 }; });
  const hp = await hF();
  vrai('fenêtre PAX (clavier + 7 rangs) entière, sans défilement', hp.entiere, JSON.stringify(hp));
  verif('Galley ajouté au détail quand il n\'est pas à 0', (await tete()).det, 'Cab 480 kg · Galley 50 kg · CPT3 1 000 kg · CPT4 0 kg');
  await p.click('#rg [data-mode="cargo"]');
  const hc = await hF();
  vrai('fenêtre CARGO (7 rangs) entière, sans défilement', hc.entiere, JSON.stringify(hc));
  await p.click('#rg [data-mode="pax"]'); await p.setViewportSize({ width: 1080, height: 786 }); await p.waitForTimeout(150);
  if (!(await p.locator('#rg .kp').count())) await p.click('#rg-p');
  vrai('à 786 (hauteur utile de l\'iPad) : fenêtre PAX (clavier + 7 rangs) entière, sans défilement', (await hF()).entiere, JSON.stringify(await hF()));
  await p.setViewportSize({ width: 1080, height: 810 });
  await p.click('#rg-a');

  console.log('— C97 : case kg à la largeur du clavier, dans tous les claviers');
  const mesureKp = sel => p.evaluate(sel => {
    const f = document.querySelector('#fenetre'), c = f.querySelector('.cadre-kp'), kp = c.querySelector('.kp'), a = f.querySelector(sel);
    const rf = f.getBoundingClientRect(), rc = c.getBoundingClientRect(), rk = kp.getBoundingClientRect(), ra = a.getBoundingClientRect();
    const cs = getComputedStyle(f), gauche = rc.left - rf.left - parseFloat(cs.paddingLeft), droite = rf.right - parseFloat(cs.paddingRight) - rc.right;
    return { kp: Math.round(rk.width), caseKg: Math.round(ra.width), centre: Math.abs(gauche - droite) <= 2, h: Math.round(ra.height) };
  }, sel);
  const okKp = (nom, m, sel = 'case') => vrai(`${nom} : ${sel} = largeur du clavier (≈ 422), cadre centré, hauteur 50 (comme en 1.16)`, Math.abs(m.caseKg - m.kp) <= 1 && m.kp >= 400 && m.kp <= 430 && m.centre && m.h === 50, JSON.stringify(m));
  await charger(etape('Pax', 'MILAN 80', EXEMPLE));
  await p.click('[data-k="rang:15"].plus'); await p.locator('#rg').waitFor();
  okKp('rang CARGO', await mesureKp('#rg-b')); await p.click('#rg-a');
  await p.click('[data-k="rang:0"].plus'); await p.locator('#rg').waitFor(); await p.click('#rg [data-g="1"]'); await p.waitForTimeout(100);
  if (!(await p.locator('#rg .kp').count())) await p.click('#rg-p');
  okKp('rang PAX (poids par bagage)', await mesureKp('.poids-ligne'), 'ligne du poids');
  verif('… case du poids : même hauteur', await p.$eval('#rg-p', x => Math.round(x.getBoundingClientRect().height)), 50);
  await p.click('#rg-a');
  const appuiLong = async sel => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.waitForTimeout(700); await p.mouse.up(); };
  await appuiLong('[data-k="siege:8:0"]'); await p.click('#sg [data-c="B"]');
  okKp('siège (bagage)', await mesureKp('.poids-ligne'), 'ligne du poids'); await p.click('#fenetre .act.annuler');
  for (const [nom, sel] of [['soute CPT 3', '[data-k="soute:cpt3"]'], ['penderie', '[data-k="soute:pend"]'], ['carburant', '[data-champ="dl"]'], ['max du jour', '[data-champ="zfw"]']]) {
    await p.click(sel); await p.locator('#pv').waitFor();
    okKp(nom, await mesureKp('#pv')); await p.click('#pv-a');
  }
  const fret = avions.find(a => true);
  await charger(etape('Fret', avions[2], { S84: 500 }));
  for (const av of avions) { if (!(await p.isVisible('#indispo'))) break; await charger(etape('Fret', av, { S84: 500 })); }
  await p.click('[data-k^="palette:"]'); await p.locator('#pv').waitFor();
  okKp('palette', await mesureKp('#pv')); await p.click('#pv-a');
  void fret;

  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}  (${Math.round((Date.now() - debut) / 1000)} s)`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
