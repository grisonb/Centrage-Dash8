// v1.21 : bande du haut (C114, C116, C117, C118, C119), fenêtre du rang (C121), barres de masse (C122), étiquettes du
// graphique (C120). Hors ligne (aucun appel au NAS). Exemples INVENTÉS. Lancer : outils/nodew.sh tests/v121.test.cjs
const { webkit, demarrerServeur, nouvelIpad } = require('./commun.cjs');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (detail ? ` [${detail}]` : ''), !!cond, true);
const etape = (version, indicatif, ch, maxJour = {}) => ({
  id: 'e-1', cree: 1, modifie: 2, version, indicatif, trajet: 'LFAA-LFBB', vol: '1', date: '20/12/26', equipage: '', carbu: { dl: 3000, etape: 1500 },
  maxJour: { [version]: maxJour }, charges: { [version]: ch }, bagages: {}, sieges: {}, cdm: [], conditions: [], si: [], notes: [], prepare: '', approuve: '', clignote: false,
  fdm: '', mission: 'm-v121', ordreSieges: 2,
});
const PAX = { O82: 4, O83: 4, O84: 4, O85: 4, O86: 4, O87: 4, O88: 1, Q94: 120, Q95: 120, Q96: 120, Q97: 120, O101: 1000 };
const PIRE = { ...PAX, O98: 30, O99: 40, O100: 40, O101: 800, O102: 0 }; // Pax+Tank : Cab, Galley, CPT2, Pend, CPT3, CPT4
const VERSIONS = ['Pax', 'Pax +Tank', 'Fret', 'Combi', 'Combi + Tank', 'ECA', 'ABE'];

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const p = await (await nouvelIpad(b, s, 'ipad-v121')).newPage();
  p.on('pageerror', e => erreurs.push(e.message));
  await p.setViewportSize({ width: 1080, height: 810 });
  await p.goto(s.url); await p.waitForFunction(() => window.__app);
  const charger = async e => {
    await p.evaluate(e => { localStorage.clear(); localStorage.setItem('centrage-dash8.missions', JSON.stringify([{ id: 'm-v121', nom: '', fdm: '', cree: 1 }])); localStorage.setItem('centrage-dash8.centrages', JSON.stringify([e])); localStorage.setItem('centrage-dash8.courant', e.id); }, e);
    await p.reload(); await p.waitForFunction(() => window.__app);
  };
  const onglets = () => p.evaluate(() => [...document.querySelectorAll('.ligne-vol .chip'), document.querySelector('.sel-txt')].map(c => { const r = c.getBoundingClientRect(); return [Math.round(r.left * 4) / 4, Math.round(r.top * 4) / 4, Math.round(r.width * 4) / 4, Math.round(r.height * 4) / 4]; }));
  const bande = () => p.evaluate(() => {
    const r = document.querySelector('#resume'), ps = [...r.querySelectorAll('.pst')], chips = document.querySelector('.ligne-vol .chips').getBoundingClientRect(), carte = document.querySelector('.card.vol').getBoundingClientRect();
    // textes du dessin sous les pastilles (même largeur) : la pastille s'arrête au-dessus ; onglets : pas plus bas que le haut du dessin
    const svg = document.querySelector('#cabine svg'), textes = [...svg.querySelectorAll('text')].filter(x => x.textContent.trim()).map(x => x.getBoundingClientRect());
    const sous = q => textes.filter(t => t.left < q.right && q.left < t.right).map(t => t.top + 2);
    return { n: ps.length, chev: ps.length && ps[0].getBoundingClientRect().left < chips.right - 0.5, sortie: ps.some(x => x.getBoundingClientRect().right > carte.right || x.getBoundingClientRect().top < carte.top),
      coupe: [...r.querySelectorAll('*')].filter(x => x.scrollWidth > x.clientWidth + 0.5 || x.scrollHeight > x.clientHeight + 1).map(x => x.className), points: /…|\.\s|\.$/.test(r.textContent.replace(/\d\.\d/g, '')),
      surDessin: ps.some(x => { const q = x.getBoundingClientRect(); return sous(q).some(t => q.bottom > t); }) || [...document.querySelectorAll('.ligne-vol .chip')].some(c => c.getBoundingClientRect().bottom > svg.getBoundingClientRect().top + 0.5), page: document.documentElement.scrollHeight <= innerHeight, avion: Math.round(svg.getBoundingClientRect().height * 10) / 10 };
  });

  console.log('— C114 : onglets de taille et de place fixes ; C116 : marge au-dessus');
  await charger(etape('Pax', 'MILAN 80', {}));
  const ref = await onglets();
  const differents = [];
  for (const [quoi, ch] of [['vide', {}], ['chargé', PIRE]]) for (const v of VERSIONS) {
    await charger(etape(v, 'MILAN 80', ch)); if (await p.isVisible('#indispo')) continue;
    const o = await onglets(); if (JSON.stringify(o) !== JSON.stringify(ref)) differents.push(`${v} ${quoi}`);
  }
  verif('7 versions vides et chargées : chaque onglet et le bouton M80 au même endroit, même taille', differents, []);
  verif('onglets : 44 px de haut, texte 15 px, marge intérieure fixe 8 px', await p.evaluate(() => [...new Set([...document.querySelectorAll('.ligne-vol .chip')].map(c => [c.getBoundingClientRect().height, getComputedStyle(c).fontSize, getComputedStyle(c).paddingLeft].join(' ')))]), ['44 15px 8px']);
  vrai('Pax et Pax+Tank vides : onglets identiques (largeur réservée au texte en gras)', JSON.stringify((await charger(etape('Pax', 'MILAN 80', {})), await onglets())) === JSON.stringify((await charger(etape('Pax +Tank', 'MILAN 80', {})), await onglets())));
  const marge = await p.evaluate(() => { const c = document.querySelector('.card.vol'), bord = c.getBoundingClientRect().top + parseFloat(getComputedStyle(c).borderTopWidth); return [document.querySelector('.ligne-vol .chip'), document.querySelector('.sel-txt')].map(x => Math.round((x.getBoundingClientRect().top - bord) * 10) / 10); });
  vrai('onglets et bouton M80 : marge visible de 4 à 6 px sous le bord haut de la bande, entièrement visibles', marge.every(m => m >= 4 && m <= 6), JSON.stringify(marge));
  verif('plus de resserrage automatique des onglets', await p.evaluate(() => document.querySelector('.ligne-vol').style.getPropertyValue('--pad-onglet')), '');

  console.log('— C119 : plus de pastille du total ; C117, C118 : détail en colonnes');
  await charger(etape('Pax', 'MILAN 80', PAX));
  verif('2 pastilles (pax, cargo), pas de total', await p.$$eval('#resume .pst', t => t.map(x => x.id)), ['pst-pax', 'pst-cargo']);
  const col = sel => p.$$eval(sel + ' .col-d', t => t.map(c => [c.querySelector('i').textContent, c.querySelector('b').textContent.replace(/\s/g, ' ')]));
  verif('pax : première ligne inchangée, colonnes « 4 Ad » / « … kg »', [await p.textContent('#pst-pax > b'), await col('#pst-pax')], ['25 pax 2 125 kg', [['25 Ad', '2 125 kg'], ['0 Enf', '0 kg'], ['Bag', '0 kg']]]);
  verif('cargo : colonnes Cab, CPT3, CPT4', [await p.textContent('#pst-cargo > b'), await col('#pst-cargo')], ['Cargo 1 480 kg', [['Cab', '480 kg'], ['CPT3', '1 000 kg'], ['CPT4', '0 kg']]]);
  vrai('nom en petit AU-DESSUS, masse en gras dessous', await p.evaluate(() => [...document.querySelectorAll('#resume .col-d')].every(c => { const i = c.querySelector('i'), b = c.querySelector('b'); return i.getBoundingClientRect().bottom <= b.getBoundingClientRect().top + 1 && parseFloat(getComputedStyle(i).fontSize) < parseFloat(getComputedStyle(b).fontSize) && +getComputedStyle(b).fontWeight >= 700; })));
  await charger(etape('Pax +Tank', 'MILAN 80', PIRE));
  verif('pire cas Pax+Tank : 6 éléments cargo', await col('#pst-cargo').then(l => l.map(x => x[0])), ['Cab', 'Galley', 'CPT2', 'Pend', 'CPT3', 'CPT4']);
  const bp = await bande();
  verif('pire cas : rien de coupé, pas de « … » ni de point, pastilles ne chevauchent pas les onglets ni les textes du dessin', [bp.coupe, bp.points, bp.chev, bp.sortie, bp.surDessin], [[], false, false, false, false]);
  verif('pire cas : page sans défilement, avion de même taille qu\'en 1.20', [bp.page, bp.avion], [true, 250.5]);
  for (const v of VERSIONS) {
    await p.click(`#versions [data-version="${v}"]`);
    await p.evaluate(async v => { const { DEF } = await import('./js/etat.js'); const d = DEF[v]; const e = window.__app.etat(); const ch = e.charges[v] = {};
      d.rangs.forEach(r => { ch[r.A] = r.sieges - 1; ch[r.E] = 1; ch[r.B] = 100; }); d.soutes.forEach(x => { ch[x.cle] = 1234; }); (d.palettes || []).forEach(x => { ch[x.cle] = 900; }); if (d.retardant) ch[d.retardant.cle] = 3000; }, v);
    await p.click(`#versions [data-version="${v === 'Pax' ? 'ABE' : 'Pax'}"]`); await p.click(`#versions [data-version="${v}"]`);
    const x = await bande();
    vrai(`${v} M80 extrême (toutes les soutes) : rien de coupé, pas de « … », pas de chevauchement, page sans défilement`, !x.coupe.length && !x.points && !x.chev && !x.sortie && !x.surDessin && x.page, JSON.stringify(x));
  }

  console.log('— C121 : fenêtre du rang en colonnes');
  const fen = () => p.evaluate(() => { const f = [...document.querySelectorAll('.fenetre')].find(x => !x.hidden && x.querySelector('#rg')), r = f.getBoundingClientRect();
    const els = [...f.querySelectorAll('.totaux-f > div, .totaux-f .det, .col-d, .l2, h2')];
    return { l: Math.round(r.width), dansEcran: r.top >= 0 && r.bottom <= innerHeight, defile: f.scrollHeight > f.clientHeight + 1, points: /…/.test(f.querySelector('.entete-f').textContent),
      coupe: els.filter(x => x.scrollWidth > x.clientWidth + 0.5 || x.getBoundingClientRect().right > r.right - 1 || x.getBoundingClientRect().left < r.left + 1).map(x => x.className || x.tagName),
      cargoLarge: (() => { const c = f.querySelector('#rg-cargo').getBoundingClientRect(), h = f.querySelector('h2').getBoundingClientRect(); return c.top >= h.bottom - 1 && c.width > r.width * 0.85; })() }; });
  for (const h of [810, 786]) {
    await p.setViewportSize({ width: 1080, height: h });
    await charger(etape('Pax +Tank', 'MILAN 80', PIRE));
    await p.click('[data-k="rang:5"].plus'); await p.locator('#rg').waitFor();
    const r1 = await fen();
    await p.click('#rg [data-g="2"]'); const r2 = await fen();
    await p.click('#rg [data-mode="cargo"]'); const r3 = await fen();
    verif(`${h} pt : PAX, PAX + clavier, CARGO + clavier : largeur 520, dans l'écran sans défilement, rien de coupé, pas de « … », cargo sur toute la largeur`,
      [r1, r2, r3].map(r => [r.l, r.dansEcran, r.defile, r.coupe, r.points, r.cargoLarge]), [r1, r2, r3].map(() => [520, true, false, [], false, true]));
    if (h === 810) {
      verif('colonnes de la fenêtre : mêmes noms que les pastilles, lest en petite ligne entière', [await col('#rg-total'), await col('#rg-cargo').then(l => l.map(x => x[0])), (await p.textContent('#rg-cargo-l2'))],
        [[['21 Ad', '1 785 kg'], ['0 Enf', '0 kg'], ['Bag', '0 kg']], ['Cab', 'Galley', 'CPT2', 'Pend', 'CPT3', 'CPT4'], 'rangs 16-19 · lest 220 kg non compté']); // rang 5 passé en cargo : 4 adultes de moins
    }
    await p.click('#rg-a');
  }
  await p.setViewportSize({ width: 1080, height: 810 });

  console.log('— C122 : barres de masse (longueur = max structurale, trait rouge à la max du jour)');
  const barre = nom => p.$eval(`[data-jauge="${nom}"]`, g => { const gb = g.querySelector('.gb').getBoundingClientRect(), t = g.querySelector('.trait-max').getBoundingClientRect(), f = g.querySelector('.fill').getBoundingClientRect(), h = g.querySelector('.hors-jour');
    return { long: Math.round(gb.width), trait: Math.round((t.left + t.width / 2 - gb.left) / gb.width * 1000) / 10, rempli: Math.round(f.width), hachure: h ? Math.round(h.getBoundingClientRect().left - gb.left) : null, max: g.querySelector('.mx').textContent.replace(/\s/g, ' '), marge: g.querySelector('.gs').textContent.replace(/\s/g, ' '), etat: g.querySelector('.pastille').className.split(' ')[1] }; });
  await charger(etape('Pax', 'MILAN 80', PAX));
  const sans = await barre('Décollage');
  await charger(etape('Pax', 'MILAN 80', PAX, { tow: 29000 }));
  const avec = await barre('Décollage');
  vrai('sans max du jour : trait rouge au bout, pas de partie hachurée', sans.trait >= 99 && sans.hachure === null, JSON.stringify(sans));
  vrai('max du jour 29 000 : même longueur de barre, même remplissage, trait rouge déplacé vers la gauche', avec.long === sans.long && Math.abs(avec.rempli - sans.rempli) <= 1 && avec.trait < 99.5 && avec.trait > 80 /* v1.23 (C125) : échelle depuis 0 kg */, JSON.stringify(avec));
  vrai('partie entre le trait et le bout hachurée claire', avec.hachure !== null && Math.abs(avec.hachure - avec.trait / 100 * avec.long) <= 3);
  const tow = await p.evaluate(() => window.__app.calcul().c.H39);
  verif('texte et marge par rapport à la max du jour', [avec.max, avec.marge], ['/ 29 000 kg max', `marge ${(29000 - tow).toLocaleString('fr-FR').replace(/\s/g, ' ')} kg · max structurale 29 574 kg`]); // v1.23 (C125)
  await charger(etape('Pax', 'MILAN 80', { ...PAX, O102: 454, O100: 300, O99: 200 }, { tow: 25000 }));
  const rouge = await barre('Décollage');
  vrai('au-delà de la max du jour : remplissage rouge au-delà du trait, pastille rouge, « dépassement »', rouge.etat === 'rouge' && rouge.rempli > rouge.trait / 100 * rouge.long && /dépassement/.test(rouge.marge), JSON.stringify(rouge));
  await charger(etape('Pax', 'MILAN 80', { ...PAX, O82: 4, O89: 4, O90: 4, O91: 4, O92: 4, O93: 4, Q94: 400, Q95: 400, Q96: 400, Q97: 400, O101: 1700, O102: 454, O100: 500, O98: 300, O99: 400 }));
  const plein = await barre('Sans Carburant');
  vrai('au-delà de la max structurale : barre pleine rouge', plein.etat === 'rouge' && plein.rempli >= plein.long - 1, JSON.stringify(plein));

  console.log('— C120 : étiquettes du graphique entières près du bord droit');
  const etiq = () => p.evaluate(() => { const z = document.querySelector('#graphe svg > rect').getBoundingClientRect(), t = [...document.querySelectorAll('#graphe .etiq-pt')].map(x => x.getBoundingClientRect());
    return { n: t.length, gauche: [...document.querySelectorAll('#graphe .etiq-pt')].map(x => x.getAttribute('text-anchor') === 'end'), dedans: t.every(r => r.left >= z.left - 0.5 && r.right <= z.right + 0.5 && r.top >= z.top - 0.5 && r.bottom <= z.bottom + 0.5),
      recouvre: t.some((a, i) => t.some((c, j) => i < j && a.left < c.right && c.left < a.right && a.top < c.bottom - 1 && c.top < a.bottom - 1)) }; });
  await charger(etape('Pax', 'MILAN 80', { Q94: 200, Q95: 200, Q96: 200, Q97: 200, O101: 400 }));
  const mac = await p.evaluate(() => Math.round(window.__app.calcul().c.AK45 * 10) / 10);
  verif(`points vers ${mac} % MAC : 3 étiquettes à gauche du point, entières dans le cadre, sans recouvrement`, await etiq(), { n: 3, gauche: [true, true, true], dedans: true, recouvre: false });
  await charger(etape('Pax', 'MILAN 80', { Q94: 150, Q95: 150, Q96: 150, Q97: 150, O101: 400 }));
  const mix = await etiq();
  vrai('cas mêlé (une à gauche, les autres à droite) : entières, sans recouvrement', mix.n === 3 && mix.gauche.some(Boolean) && mix.gauche.some(x => !x) && mix.dedans && !mix.recouvre, JSON.stringify(mix));
  await charger(etape('Pax', 'MILAN 80', PAX));
  const milieu = await etiq();
  vrai('cas ordinaire : étiquettes à droite, entières', milieu.n === 3 && milieu.gauche.every(x => !x) && milieu.dedans && !milieu.recouvre, JSON.stringify(milieu));
  await charger(etape('ABE', 'MILAN 73', { S85: 6000, P87: 1500, P88: 900 }));
  verif('point hors axes (1.20) inchangé', await p.$$eval('#graphe .hors-axes', t => t.map(g => g.textContent)), ['◀ D/L 14,4 %', 'ATT 56,6 % ▶', '◀ ZFW 12,3 %']);

  console.log('— Règle absolue : 7 versions + MR, pire cas');
  const pire = { Pax: { ...PIRE, O98: 150, O99: 200, O100: 300, O102: 400, Q82: 90 }, Fret: Object.fromEntries([...Array(14)].map((_, i) => ['S' + (84 + i), 1250])), Combi: { O84: 1, O85: 1, O86: 4, Q87: 1200, Q88: 1200, P101: 300, P102: 300, P103: 1500, P104: 900 }, ECA: { O84: 4, P85: 4, Q86: 1200, O89: 1250, O90: 1250, P92: 150, P93: 1500, P94: 900 }, ABE: { S85: 6000, P86: 150, P87: 1500, P88: 900 } };
  for (const v of VERSIONS) {
    await charger(etape(v, v === 'ECA' ? 'MILAN 79' : 'MILAN 80', pire[v.startsWith('Pax') ? 'Pax' : v.startsWith('Combi') ? 'Combi' : v], { tow: 20000, ldw: 20000, zfw: 20000 }));
    if (await p.isVisible('#indispo')) { console.log(`   (${v} : indisponible)`); continue; }
    const x = await bande();
    vrai(`${v} pire cas (max du jour basses, alertes) : page sans défilement, rien de coupé`, x.page && !x.coupe.length && !x.chev, JSON.stringify(x));
  }
  await charger(etape('Pax', 'MILAN 73', { ...pire.Pax, O89: 4 }));
  const mr = await bande();
  vrai('Pax MR (M73) pire cas : page sans défilement, rien de coupé', mr.page && !mr.coupe.length && !mr.chev, JSON.stringify(mr));

  verif('badge de version (v1.2x ou plus récente)', (await p.textContent('#rev-titre')).replace(/v1\.([2-9][0-9])/, (x, n) => (Number(n) >= 20 ? 'v1.2x' : x)), 'v1.2x · Rév. 34');
  vrai('1.21 plus récente que 1.20', await p.evaluate(async () => { const { VERSION } = await import('./js/version.js'); const n = v => v.split('.').map(Number); const [a, c] = [n(VERSION), n('1.20')]; return (a[0] > c[0] || (a[0] === c[0] && a[1] > c[1])); }));
  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}  (${Math.round((Date.now() - debut) / 1000)} s)`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
