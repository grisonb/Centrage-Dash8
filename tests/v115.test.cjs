// v1.15 : C81 (cargo sur 1 à 4 sièges), C82 (ordre de placement), C83 (poubelle), C84 (palettes, chiffres verticaux),
// C85 (texte de la fenêtre palette), C86 (case du poids normale), C87 (claviers carrés dans un cadre jaune, fenêtres
// entières à 1080 × 810), C89 (sièges + 10 %). Faux NAS seulement (jamais le vrai), exemples et trigrammes INVENTÉS.
// Lancer : outils/nodew.sh tests/v115.test.cjs
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
const { MDP_TEST } = require('./faux-nas.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (detail ? ` [${detail}]` : ''), !!cond, true);
const MID = 'm-v115', FDM = '041/2030';

function etape(id, vol, charges, extra = {}) {
  return {
    id, cree: 1000 + Number(vol), modifie: 2000 + Number(vol), version: 'Pax', indicatif: 'MILAN 78', trajet: 'LFAA-LFBB', vol: String(vol), date: '17/12/26', equipage: '',
    carbu: { dl: 3000, etape: 1500 }, maxJour: {}, charges: { Pax: charges }, bagages: { Pax: {} }, sieges: { Pax: {} },
    cdm: [], conditions: [], si: [], notes: [], prepare: '', approuve: '', clignote: false, fdm: FDM, mission: MID, ...extra,
  };
}

(async () => {
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const ouvrirIpad = async ip => {
    const ctx = await nouvelIpad(b, s, ip);
    const p = await ctx.newPage();
    p.on('pageerror', e => erreurs.push(e.message));
    p.on('dialog', d => d.accept());
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    return p;
  };
  const p = await ouvrirIpad('ipad-V');
  const charger = async (etapes, courant, reglages = { tri: 'ABC', mdp: MDP_TEST }, q = p) => {
    await q.evaluate(([t, c, mid, fdm, r]) => {
      localStorage.clear();
      localStorage.setItem('centrage-dash8.missions', JSON.stringify([{ id: mid, nom: '', fdm, cree: 1 }]));
      localStorage.setItem('centrage-dash8.centrages', JSON.stringify(t));
      localStorage.setItem('centrage-dash8.courant', c);
      if (r) localStorage.setItem('centrage-dash8.synchro', JSON.stringify(r));
    }, [etapes, courant, MID, FDM, reglages]);
    await q.reload(); await q.waitForFunction(() => window.__app);
  };
  const etat = (q = p) => q.evaluate(() => window.__app.etat());
  const calc = () => p.evaluate(() => JSON.stringify(window.__app.calcul().c));
  const rang = (i, q = p) => q.$$eval(`[data-k^="siege:${i}:"]`, t => t.map(x => x.dataset.etat).join(''));
  const ouvrirRang = async i => { await p.click(`[data-k="rang:${i}"].plus`); await p.locator('#rg').waitFor(); };
  const taper = async (zone, chiffres) => { await p.click(`${zone} .kp [data-t="C"]`); for (const c of chiffres) await p.click(`${zone} .kp [data-t="${c}"]`); };
  const fond = sel => p.$eval(sel, e => getComputedStyle(e).backgroundColor);
  const toast = () => p.textContent('#toast');
  // un avion qui a cette version (bouton de version non grisé)
  const avionPour = v => p.evaluate(v => {
    const sel = document.querySelector('#indicatif');
    for (const o of sel.options) { sel.value = o.value; sel.dispatchEvent(new Event('change')); if (!document.querySelector(`[data-version="${v}"]`).classList.contains('off')) return o.value; }
    return null;
  }, v);
  // fenêtre entière sur l'écran (1080 × 786 : 810 moins la barre d'état), sans défilement dedans
  const fenetreEntiere = () => p.evaluate(() => { const f = document.querySelector('#fenetre'), r = f.getBoundingClientRect(); return { haut: Math.round(r.top), bas: Math.round(r.bottom), h: Math.round(r.height), entiere: r.top >= 0 && r.bottom <= innerHeight + 0.5 && f.scrollHeight <= f.clientHeight + 1 }; });
  // style d'un clavier (C87) : cadre jaune pâle, touches 62 × 62 blanches à bord jaune, 6 par ligne, ⌫ et C plus jaunes
  const styleClavier = () => p.evaluate(() => {
    const c = document.querySelector('#fenetre .cadre-kp'); if (!c) return null;
    const t = [...c.querySelectorAll('.kp button')], cs = x => getComputedStyle(x), r = x => x.getBoundingClientRect();
    const lignes = new Set(t.map(x => Math.round(r(x).top))).size;
    return {
      cadre: cs(c).backgroundColor, bordCadre: cs(c).borderTopColor, touches: t.length, lignes,
      // v1.22 : fenêtre du rang moins haute (iPad 786 points) : touches carrées de 56 (62 dans les autres fenêtres)
      carrees: t.every(x => { const c = document.querySelector('#rg') ? 56 : 62; return Math.abs(r(x).width - c) < 1 && Math.abs(r(x).height - c) < 1; }),
      blanches: t.filter(x => !x.classList.contains('c')).every(x => cs(x).backgroundColor === 'rgb(255, 255, 255)' && cs(x).borderTopColor === 'rgb(226, 200, 78)' && parseFloat(cs(x).borderBottomWidth) > parseFloat(cs(x).borderTopWidth)),
      effacer: t.filter(x => x.classList.contains('c')).map(x => [x.dataset.t, cs(x).backgroundColor]),
      caseBlanche: (() => { const a = c.querySelector('.affiche, .poids-bag'); return a ? [cs(a).backgroundColor, cs(a).borderTopColor] : null; })(),
    };
  });
  const CLAVIER_OK = { cadre: 'rgb(255, 247, 179)', bordCadre: 'rgb(226, 200, 78)', touches: 12, lignes: 2, carrees: true, blanches: true, effacer: [['⌫', 'rgb(251, 231, 166)'], ['C', 'rgb(251, 231, 166)']], caseBlanche: ['rgb(255, 255, 255)', 'rgb(212, 182, 44)'] };

  // ------------------------------------------------------------------ C81 : cargo sur 1 à 4 sièges
  console.log('— C81 : sièges occupés par le cargo');
  await charger([etape('e-1', 5, {})], 'e-1');
  await ouvrirRang(2); await p.click('#rg [data-mode="cargo"]');
  verif('ligne « Sièges occupés par le cargo (sur les 4 du rang) », 4 boutons, défaut 4', [(await p.textContent('#rg')).includes('Sièges occupés par le cargo (sur les 4 du rang)'), await p.locator('#rg .nc-bt').count(), await p.getAttribute('#rg .nc-bt.on', 'data-nc')], [true, 4, '4']);
  verif('boutons 1 à 4 avec petits sièges dessinés (marron = cargo, même ordre que le dessin)', await p.$$eval('#rg .nc-bt', t => t.map(x => x.querySelector('b').textContent + ':' + [...x.querySelectorAll('.nc-mini i')].map(i => (i.classList.contains('p') ? 'C' : '-')).join(''))), ['1:C---', '2:CC--', '3:CC-C', '4:CCCC']);
  vrai('la ligne est au-dessus de la case kg', await p.evaluate(() => document.querySelector('.nc-ligne').getBoundingClientRect().bottom <= document.querySelector('#rg-b').getBoundingClientRect().top));
  const hCargo = await p.$eval('#rg-b', x => Math.round(x.getBoundingClientRect().height));
  await taper('#rg', '120'); await p.click('#rg [data-nc="2"]');
  verif('le nombre choisi est marron, la case kg garde 120', [await p.getAttribute('#rg .nc-bt.on', 'data-nc'), (await p.textContent('#rg-b')).replace(/\s/g, '')], ['2', '120kg']);
  await p.screenshot({ path: 'tests/sorties/v115-rang-cargo.png' });
  verif('C87 fenêtre du rang CARGO entière à 1080 × 810', (await fenetreEntiere()).entiere, true);
  await p.click('#rg-ok');
  verif('dessin : 2 sièges marron avec valise (v1.16 C92 : côte à côte, côté haut), les 2 autres vides', await rang(2), 'BBvv');
  verif('enregistré : place des sièges du cargo', (await etat()).sieges.Pax.Q84, ['C', 'C', '', '']);
  const calcs = [];
  for (const k of [1, 2, 3, 4]) {
    await ouvrirRang(2); await p.click(`#rg [data-nc="${k}"]`); await p.click('#rg-ok');
    calcs.push([await rang(2), await calc()]);
  }
  verif('dessin selon N (v1.16 C92) : 1 hublot haut, 2 côte à côte côté haut, 3 = + hublot bas, 4 plein', calcs.map(x => x[0]), ['Bvvv', 'BBvv', 'BBvB', 'BBBB']);
  verif('calcul IDENTIQUE quel que soit N (masse au bras du rang)', calcs.every(x => x[1] === calcs[0][1]), true);
  verif('N = 4 : rien de mémorisé (comme avant)', (await etat()).sieges.Pax.Q84 ?? null, null);
  vrai('masse 120 kg au-dessus du rang', (await p.textContent('[data-k="rang:2"].masse')).replace(/\s/g, '') === '120kg');
  // toucher un siège vide d'un rang cargo : fenêtre du rang (un rang reste PAX ou CARGO)
  await ouvrirRang(2); await p.click('#rg [data-nc="1"]'); await p.click('#rg-ok');
  await p.click('[data-k="siege:2:2"]');
  verif('toucher un siège vide d\'un rang cargo : fenêtre du rang (pas de passager posé dessus)', [await p.locator('#rg').count(), await p.getAttribute('#rg .nc-bt.on', 'data-nc')], [1, '1']);
  await p.click('#rg-a');
  // anciennes données : cargo sans nombre mémorisé → 4
  await charger([etape('e-1', 5, { Q86: 300 })], 'e-1');
  verif('anciennes données (cargo sans nombre) : 4 sièges marron', await rang(4), 'BBBB');
  await ouvrirRang(4);
  verif('anciennes données : la fenêtre propose 4', [await p.getAttribute('#rg [data-mode="cargo"]', 'class'), await p.getAttribute('#rg .nc-bt.on', 'data-nc')], ['cargo', '4']);
  // Reproduire aux rangs copie aussi le nombre
  await p.click('#rg [data-nc="3"]'); await p.click('#rg [data-j="7"]'); await p.click('#rg [data-j="8"]'); await p.click('#rg-ok');
  verif('Reproduire : les rangs choisis reçoivent les kg ET le nombre de sièges', [await rang(4), await rang(7), await rang(8), (await etat()).charges.Pax.Q89, (await etat()).charges.Pax.Q90], ['BBvB', 'BBvB', 'BBvB', 300, 300]);
  // Combi : rangs de 1 et 2 sièges : boutons limités, reproduire sur un rang de 2 = au plus 2
  const avCombi = await avionPour('Combi');
  vrai('un avion a la version Combi', avCombi, String(avCombi));
  await p.click('#versions [data-version="Combi"]');
  await ouvrirRang(1);
  await p.click('#rg [data-mode="cargo"]');
  verif('Combi rang de 2 sièges : boutons 1 et 2, « sur les 2 du rang »', [await p.locator('#rg .nc-bt').count(), (await p.textContent('#rg')).includes('(sur les 2 du rang)')], [2, true]);
  await p.click('#rg-a');
  await ouvrirRang(3); await p.click('#rg [data-mode="cargo"]'); await taper('#rg', '90'); await p.click('#rg [data-nc="3"]'); await p.click('#rg [data-j="1"]'); await p.click('#rg-ok');
  verif('Reproduire 3 sièges sur un rang de 2 : les 2 sièges', [await rang(3), await rang(1)], ['BBvB', 'BB']);

  // copie du chargement (C73) : le nombre suit
  console.log('— C81 : copie du chargement et synchro');
  await charger([etape('e-1', 5, { Q86: 200 }, { sieges: { Pax: { Q86: ['C', '', '', ''] } }, ordreSieges: 2 }), etape('e-2', 6, {})], 'e-2');
  await p.click('#btn-liste'); await p.locator('#l-liste').waitFor();
  await p.click('#l-copie [data-copie="e-1"]'); await p.click('#l-copier'); await p.click('#cp-oui');
  verif('copie du chargement : 1 siège cargo copié', [await rang(4), (await etat()).charges.Pax.Q86], ['Bvvv', 200]);
  // synchro : export sur cet iPad, import sur un autre
  await p.click('#btn-menu'); await p.waitForTimeout(250); await p.click('#m-exporter'); await p.waitForFunction(() => !document.querySelector('#m-exporter').disabled);
  await p.click('#m-fermer');
  const B = await ouvrirIpad('ipad-W');
  await B.evaluate(([fdm, mdp]) => { localStorage.setItem('centrage-dash8.missions', JSON.stringify([{ id: 'm-w', nom: '', fdm, cree: 1 }])); localStorage.setItem('centrage-dash8.synchro', JSON.stringify({ tri: 'XYZ', mdp })); }, [FDM, MDP_TEST]);
  await B.reload(); await B.waitForFunction(() => window.__app);
  await B.click('#btn-menu'); await B.waitForTimeout(250); await B.click('#m-importer'); await B.waitForFunction(() => !document.querySelector('#m-exporter').disabled);
  await B.click('#m-fermer');
  await B.click('#btn-liste'); await B.locator('#l-liste').waitFor(); await B.click('#l-liste [data-ouvrir="e-2"]').catch(() => {}); if (await B.locator('#l-f').count()) await B.click('#l-f');
  verif('synchro : l\'autre iPad a le même nombre de sièges cargo (même dessin)', [(await etat(B)).id, await rang(4, B)], ['e-2', 'Bvvv']);
  await B.context().close();

  // ------------------------------------------------------------------ C82 : ordre de placement
  console.log('— C82 : ordre de placement');
  await charger([etape('e-1', 5, {})], 'e-1');
  const places = [];
  for (const a of [1, 2, 3, 4]) { await ouvrirRang(0); await p.click(`#rg [data-a="${a}"]`); await p.click('#rg [data-e="0"]'); await p.click('#rg-ok'); places.push(await rang(0)); }
  verif('1 = hublot haut ; 2 = les deux hublots ; 3 = + couloir haut ; 4 = plein', places, ['Avvv', 'AvvA', 'AAvA', 'AAAA']);
  await ouvrirRang(0); await p.click('#rg [data-a="2"]'); await p.click('#rg [data-e="1"]'); await p.click('#rg-ok');
  verif('adultes placés avant les enfants dans cet ordre (2 A + 1 E)', await rang(0), 'AEvA');
  await ouvrirRang(0); await p.click('#rg [data-a="1"]'); await p.click('#rg [data-e="2"]'); await p.click('#rg-ok');
  verif('1 A + 2 E : A au hublot haut, E aux autres places dans l\'ordre', await rang(0), 'AEvE');
  await ouvrirRang(1); await p.click('#rg [data-a="2"]'); await p.click('#rg [data-j="5"]'); await p.click('#rg-ok');
  verif('Reproduire aux rangs : même ordre', [await rang(1), await rang(5)], ['AvvA', 'AvvA']);
  // sièges choisis au doigt : ne bougent pas
  await p.click('[data-k="siege:3:1"]'); await p.click('[data-k="siege:3:2"]');
  verif('sièges choisis au doigt (les deux couloirs) : gardés tels quels', await rang(3), 'vAAv');
  await ouvrirRang(6); await p.click('#rg [data-a="1"]'); await p.click('#rg-ok');
  await p.reload(); await p.waitForFunction(() => window.__app);
  verif('… après une autre modification et un rechargement', await rang(3), 'vAAv');
  // anciennes données : rang placé par l'appli (à la suite) redessiné ; rang choisi au doigt gardé ; calcul identique
  const ancienne = etape('e-1', 5, { O84: 2, O85: 1, P85: 1, O86: 2 }, { sieges: { Pax: { Q84: ['A', 'A', '', ''], Q85: ['A', 'E', '', ''], Q86: ['', 'A', '', 'A'] } } });
  await charger([ancienne], 'e-1');
  const cAvant = await calc();
  verif('anciennes données : rangs placés par l\'appli redessinés dans le nouvel ordre, rang au doigt gardé', [await rang(2), await rang(3), await rang(4)], ['AvvA', 'AvvE', 'vAvA']);
  verif('anciennes données : le dessin change, pas le calcul ni les données (rien d\'écrit avant une modification)', [await calc() === cAvant, (await etat()).ordreSieges ?? null, (await etat()).sieges.Pax.Q84], [true, null, ['A', 'A', '', '']]);
  await p.click('[data-k="siege:9:0"]');
  verif('à la première modification : conversion écrite (même dessin)', [(await etat()).ordreSieges, (await etat()).sieges.Pax.Q84, await rang(2), await rang(4)], [2, ['A', '', '', 'A'], 'AvvA', 'vAvA']);

  // ------------------------------------------------------------------ C86 : case du poids
  console.log('— C86 : case « Poids par bagage » toujours normale');
  await ouvrirRang(10); await p.click('#rg [data-a="2"]'); await p.click('#rg [data-g="1"]');
  const caseP = () => p.$eval('#rg-p', x => { const c = getComputedStyle(x), r = x.getBoundingClientRect(); return { fond: c.backgroundColor, bord: c.borderTopColor, h: Math.round(r.height), aligne: c.textAlign, kg: x.textContent.includes('kg'), taille: parseFloat(c.fontSize), manque: x.classList.contains('manque') }; });
  const vide = await caseP();
  verif('poids vide : case blanche à bord jaune foncé, hauteur normale, « kg », gros chiffres à droite, jamais rose', vide, { fond: 'rgb(255, 255, 255)', bord: 'rgb(184, 150, 26)', h: hCargo, aligne: 'right', kg: true, taille: 26, manque: false });
  await taper('#rg', '0');
  const zero = await caseP();
  verif('poids 0 : même case (pas de couleur d\'erreur)', [zero.fond, zero.h, zero.manque], ['rgb(255, 255, 255)', hCargo, false]);
  vrai('« = 0 kg pour le rang » reste', (await p.textContent('#rg-bt')).replace(/\s/g, '') === '=0kgpourlerang');
  verif('C87 clavier du rang PAX (bagages)', await styleClavier(), { ...CLAVIER_OK, caseBlanche: ['rgb(255, 255, 255)', 'rgb(184, 150, 26)'] });
  verif('C87 boutons de choix 0-4 restent gris', await fond('#rg [data-a="3"]'), 'rgb(238, 242, 246)');
  await p.click('#rg [data-j="11"]'); await p.click('#rg [data-j="12"]');
  await p.screenshot({ path: 'tests/sorties/v115-rang-pax.png' });
  const fe = await fenetreEntiere();
  verif('C87 fenêtre du rang PAX entière à 1080 × 810 (bagages, clavier, Reproduire, boutons du bas)', fe.entiere, true);
  console.log(`    fenêtre du rang PAX : ${fe.h} pt (haut ${fe.haut}, bas ${fe.bas})`);
  await p.click('#rg-a');

  // ------------------------------------------------------------------ C87 : tous les claviers
  console.log('— C87 : style de TOUS les claviers');
  await ouvrirRang(10); await p.click('#rg [data-mode="cargo"]');
  verif('rang CARGO', await styleClavier(), CLAVIER_OK); await p.click('#rg-a');
  const appuiLong = async sel => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.waitForTimeout(700); await p.mouse.up(); };
  await appuiLong('[data-k="siege:12:0"]'); await p.click('#sg [data-c="B"]');
  verif('siège (bagage)', await styleClavier(), { ...CLAVIER_OK, caseBlanche: ['rgb(255, 255, 255)', 'rgb(184, 150, 26)'] });
  verif('fenêtre du siège entière', (await fenetreEntiere()).entiere, true); await p.click('#sg-a');
  for (const [nom, sel] of [['soute CPT 3', '[data-k="soute:cpt3"]'], ['penderie', '[data-k="soute:pend"]'], ['carburant', '[data-champ="dl"]'], ['max du jour', '[data-champ="zfw"]']]) {
    await p.click(sel);
    verif(nom, await styleClavier(), CLAVIER_OK);
    verif(`fenêtre ${nom} entière`, (await fenetreEntiere()).entiere, true);
    await p.click('#pv-a');
  }

  // ------------------------------------------------------------------ C84, C85 : palettes
  console.log('— C84 / C85 : palettes');
  // attend que le dessin ait sa taille (juste après un rechargement, les cases mesurent encore 0)
  const palettes = async () => { await p.waitForFunction(() => { const r = document.querySelector('[data-k^="palette:"] rect'); return r && r.getBoundingClientRect().height > 0; }); return p.$$eval('[data-k^="palette:"]', t => t.map(g => {
    const r = g.querySelector('rect').getBoundingClientRect(), nT = g.querySelector('.pal-n'), m = g.querySelector('.pal-m'), nr = nT.getBoundingClientRect();
    const ts = m ? [...m.querySelectorAll('tspan')] : [];
    const ra = g.querySelector('rect'), bas = Number(ra.getAttribute('y')) + Number(ra.getAttribute('height'));
    return { n: nT.textContent, nHaut: nr.top - r.top < r.height * 0.22, ecartN: Math.round(nr.top - r.top), hCase: Math.round(r.height), fond: g.querySelector('rect').getAttribute('fill'),
      lignes: ts.map(x => x.textContent), taille: m ? m.getAttribute('font-size') : null,
      vertical: ts.every((x, i) => i === 0 || (Number(x.getAttribute('y')) > Number(ts[i - 1].getAttribute('y')) && x.getAttribute('x') === ts[0].getAttribute('x'))),
      kgPetit: ts.length ? Number(ts.at(-1).getAttribute('font-size')) < Number(m.getAttribute('font-size')) : null,
      // « kg » (avec le jambage du g) au-dessus du bas de la case, 1er chiffre sous le n°
      dedans: m ? Number(ts.at(-1).getAttribute('y')) + 0.25 * Number(ts.at(-1).getAttribute('font-size')) <= bas && Number(ts[0].getAttribute('y')) - 0.75 * Number(m.getAttribute('font-size')) >= Number(nT.getAttribute('y')) : true,
      couleur: m ? m.getAttribute('fill') : null };
  })); };
  const avions = {}; for (const v of ['Fret', 'Combi', 'ECA']) avions[v] = await avionPour(v);
  console.log('    avions :', JSON.stringify(avions));
  await charger([etape('e-1', 5, { S84: 500, S85: 1250, S86: 7, S87: 30 }, { version: 'Fret', indicatif: avions.Fret, charges: { Fret: { S84: 500, S85: 1250, S86: 7, S87: 30 } } })], 'e-1');
  const pf = await palettes();
  verif('Fret : 14 palettes, n° tout en haut de chaque case', [pf.length, pf.every(x => x.nHaut)], [14, true]);
  if (!pf.every(x => x.nHaut)) console.log('   ', JSON.stringify(pf.map(x => [x.ecartN, x.hCase])));
  verif('masse à la verticale, un chiffre par ligne puis « kg » (500, 1250, 7, 30)', pf.slice(0, 4).map(x => x.lignes.join('/')), ['5/0/0/kg', '1/2/5/0/kg', '7/kg', '3/0/kg']);
  verif('chiffres alignés (même x), de haut en bas, « kg » plus petit, bleu du n° (v1.16 C90), dans la case', pf.slice(0, 4).map(x => [x.vertical, x.kgPetit, x.couleur, x.dedans]), Array(4).fill([true, true, '#2b3440', true]));
  verif('même taille de chiffres pour toutes les palettes chargées', new Set(pf.filter(x => x.taille).map(x => x.taille)).size, 1);
  verif('palette vide : n° seul, fond blanc ; chargée : fond marron clair', [pf[5].lignes.length, pf[5].fond, pf[0].fond], [0, '#fff', '#efe2d2']);
  await p.screenshot({ path: 'tests/sorties/v115-palettes-fret.png' });
  await p.click('[data-k="palette:S85"]');
  verif('toucher la case ouvre la saisie (1 250 kg)', (await p.textContent('#pv')).replace(/\s/g, ''), '1250kg');
  verif('C85 texte « Palette 32 kg / Couverture 17 kg / Filet 9 kg / 2 Chaussettes 78 kg » sous la barre', [await p.textContent('.info-palette'), await p.evaluate(() => document.querySelector('.info-palette').getBoundingClientRect().top >= document.querySelector('#pv-barres .bsoute').getBoundingClientRect().bottom - 1)], ['Palette 32 kg / Couverture 17 kg / Filet 9 kg / 2 Chaussettes 78 kg', true]);
  verif('C85 texte ≈ 15 px, bleu foncé, sur une ligne', await p.$eval('.info-palette', x => [parseFloat(getComputedStyle(x).fontSize), getComputedStyle(x).color, x.getBoundingClientRect().height < 24]), [15, 'rgb(11, 63, 122)', true]);
  vrai('C85 « Max du tableur (M78, Fret) » au lieu de « MILAN 78 »', (await p.textContent('#pv-barres')).includes(`Max du tableur (${avions.Fret.replace('MILAN ', 'M')}, Fret).`) && !(await p.textContent('#pv-barres')).includes('MILAN'), await p.textContent('#pv-barres .note'));
  verif('C87 clavier de la palette', await styleClavier(), CLAVIER_OK);
  verif('fenêtre palette entière', (await fenetreEntiere()).entiere, true);
  await p.screenshot({ path: 'tests/sorties/v115-fenetre-palette.png' });
  await p.click('#pv-a');
  for (const [v, ch, cle] of [['Combi', { O91: 2400 }, 'O91'], ['ECA', { O89: 900 }, 'O89']]) {
    await charger([etape('e-1', 5, {}, { version: v, indicatif: avions[v], charges: { [v]: ch } })], 'e-1');
    const x = (await palettes())[0];
    verif(`${v} : n° en haut, chiffres verticaux`, [x.nHaut, x.lignes.join('/'), x.vertical], [true, String(ch[cle]).split('').join('/') + '/kg', true]);
  }

  // ------------------------------------------------------------------ C89 : sièges
  console.log('— C89 : sièges + 10 %');
  await charger([etape('e-1', 5, {})], 'e-1');
  const sg = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(); const a = r('[data-k="siege:5:1"] rect:not([fill="transparent"])'), c = r('[data-k="siege:5:2"] rect:not([fill="transparent"])'); return [a.width, a.height, c.top - a.bottom, document.documentElement.scrollHeight <= innerHeight]; });
  vrai('siège ≈ 34 × 29 points (v1.14 : 31 × 26,4), allée ≈ 42, page sans défilement', Math.abs(sg[0] - 34) < 0.6 && Math.abs(sg[1] - 29) < 0.6 && sg[2] >= 41 && sg[3], sg.map(v => typeof v === 'number' ? v.toFixed(1) : v).join(' · '));
  verif('JS et PSC : même taille que les sièges passagers', await p.evaluate(() => ['co', 'steward:P78', 'steward:P79'].map(k => { const x = document.querySelector(`[data-k="${k}"] rect[width="67"]`); return x ? x.getAttribute('height') : null; })), ['57', '57', '57']);

  // ------------------------------------------------------------------ C83 : poubelle
  console.log('— C83 : poubelle');
  const trois = () => [etape('e-1', 5, { O84: 1 }), etape('e-2', 6, { O85: 2 }), etape('e-3', 7, { O86: 3 })];
  const vols = async () => (await p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.centrages')))).filter(x => x.mission === MID).sort((x, y) => Number(x.vol) - Number(y.vol)).map(x => `${x.id}:${x.vol}`);
  await charger(trois(), 'e-2');
  await p.click('#btn-corbeille');
  verif('en-tête « M78 · Pax · étape 6 »', await p.textContent('#cb-entete'), 'M78 · Pax · étape 6');
  verif('3 boutons + Annuler rouge', [await p.$$eval('#fenetre .choix-corbeille button b', t => t.map(x => x.textContent)), await fond('#cb-annuler')], [['Réinitialiser Chargement', 'Supprimer cette Étape', 'Effacer toutes les Étapes'], 'rgb(211, 47, 47)']); // v1.27 (C138)
  await p.screenshot({ path: 'tests/sorties/v115-poubelle.png' });
  await p.click('#cb-charge'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */;
  verif('Réinitialiser : carburant, vol, trajet gardés ; chargement vide', [(await etat()).carbu, (await etat()).vol, (await etat()).trajet, (await etat()).charges], [{ dl: 3000, etape: 1500 }, '6', 'LFAA-LFBB', { Pax: {} }]);
  await p.click('#btn-corbeille'); await p.click('#cb-etape'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */;
  verif('Supprimer cette Étape (6) : la 7 devient 6, on arrive sur la précédente (5)', [await vols(), (await etat()).id, await p.textContent('#btn-liste')], [['e-1:5', 'e-3:6'], 'e-1', 'Étape 5 / 6']);
  await p.click('#btn-corbeille'); await p.click('#cb-etape'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */;
  verif('Supprimer la 1re étape : les suivantes renumérotées, on arrive sur la suivante', [await vols(), (await etat()).id], [['e-3:5'], 'e-3']);
  await p.click('#btn-corbeille'); await p.click('#cb-etape'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */;
  verif('Supprimer la seule étape : remise à vide (étape 1 / 1)', [(await etat()).id !== 'e-3', (await etat()).vol, (await etat()).carbu.dl, (await etat()).mission, await p.textContent('#btn-liste')], [true, '', null, MID, 'Étape 1 / 1']);
  // étape supprimée bien envoyée au prochain Exporter ; « toutes les étapes » : rien d'effacé sur le NAS
  await charger(trois(), 'e-2');
  const exporter = async () => { await p.click('#btn-menu'); await p.waitForTimeout(250); await p.click('#m-exporter'); await p.waitForFunction(() => !document.querySelector('#m-exporter').disabled || !!document.querySelector('#cf-oui')); if (await p.locator('#cf-oui').count()) { await p.click('#cf-oui'); await p.waitForFunction(() => !document.querySelector('#m-exporter').disabled); } await p.click('#m-fermer'); };
  await exporter();
  const nas = () => s.etat.nas.missions[FDM].etapes;
  const supprimee = id => !!(nas()[id] && nas()[id].versions.at(-1).supprime);
  verif('export : 3 étapes sur le faux NAS', ['e-1', 'e-2', 'e-3'].map(supprimee), [false, false, false]);
  await p.click('#btn-corbeille'); await p.click('#cb-etape'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */;
  verif('suppression sur l\'iPad : rien n\'est encore changé sur le NAS', supprimee('e-2'), false);
  await exporter();
  verif('au prochain Exporter : l\'étape supprimée disparaît du NAS, la renumérotée suit', [supprimee('e-2'), JSON.parse(nas()['e-3'].versions.at(-1).dj).vol], [true, '6']);
  // une 2e mission (plus ancienne) sur l'iPad : « toutes les étapes » l'ouvre ensuite
  await p.evaluate(() => { const l = JSON.parse(localStorage.getItem('centrage-dash8.missions')); l.push({ id: 'm-autre', nom: 'Autre mission', fdm: '', cree: 5 }); localStorage.setItem('centrage-dash8.missions', JSON.stringify(l));
    const t = JSON.parse(localStorage.getItem('centrage-dash8.centrages')); t.push({ ...t[0], id: 'x-1', mission: 'm-autre', fdm: '', vol: '1', modifie: 10 }); localStorage.setItem('centrage-dash8.centrages', JSON.stringify(t)); });
  await p.reload(); await p.waitForFunction(() => window.__app);
  const avantNas = JSON.stringify(nas());
  // v1.27 (C138) : « Effacer toutes les Étapes » : page blanche ; la mission sauvegardée reste (rien n'est supprimé)
  await p.click('#btn-corbeille'); await p.click('#cb-tout'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */;
  if (await p.locator('#sv-annuler').count()) { await p.click('#sv-annuler'); verif('Annuler : rien ne change', [(await vols()).length, (await etat()).mission], [2, MID]); await p.click('#btn-corbeille'); await p.click('#cb-tout'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */; await p.click('#sv-oui'); }
  verif('page blanche : la mission et ses 2 étapes restent sur l\'iPad', [await vols(), (await etat()).mission !== MID && (await etat()).mission !== 'm-autre', await p.textContent('#btn-liste')], [['e-1:5', 'e-3:6'], true, 'Étape 1 / 1']);
  verif('rien n\'est effacé sur le NAS', JSON.stringify(nas()), avantNas);
  const blanche = (await etat()).mission;
  await p.click('#btn-corbeille'); await p.click('#cb-tout'); if (await p.locator('#cf-oui').count()) await p.click('#cf-oui') /* v1.28 (C141) : confirmation */;
  const ms = await p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.missions')));
  verif('page blanche effacée : nouvelle page blanche (sans nom ni FDM), l\'ancienne vide n\'est pas gardée', [ms.length, ms.some(m => m.id === blanche), ms.map(m => m.id).includes(MID), ms.map(m => m.id).includes('m-autre'), await p.textContent('#btn-liste')], [3, false, true, true, 'Étape 1 / 1']);

  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
