// v1.43 (C176) : import depuis Suivi : avion, version, PSC / équipage, refuelling. Faux NAS seulement, données inventées.
// Lancer : outils/nodew.sh tests/v143.test.cjs [--captures]
const fs = require('node:fs'), path = require('node:path');
const { webkit, demarrerServeur, nouvelIpad, RACINE } = require('./commun.cjs');
const { fauxSuivi, fiche, MDP_SUIVI } = require('./faux-suivi.cjs');
const CAPT = process.argv.includes('--captures') ? path.join(RACINE, 'donnees-privees', 'captures-c176') : null;
let n = 0, ko = 0;
const verif = (nom, o, a) => { n++; const ok = JSON.stringify(o) === JSON.stringify(a); if (!ok) ko++; console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(o)}${ok ? '' : `  (attendu ${JSON.stringify(a)})`}`); };
(async () => {
  if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
  const b = await webkit.launch(), erreurs = [];
  const T47 = { avion: 'M75', config: 'Pax', psc: '', refuelling: false, fuelTOAffiche: 5000, etapeFuelAffiche: 1000, fuelLdgAffiche: 4000, equipage: 'ABC/DEF/GHI/JKL' };
  const F = (x = {}, i = 1) => fiche('f' + i, i, 'LFA' + 'ABCDE'[i - 1], 'LFA' + 'BCDEF'[i - 1], { ...T47, ...x });
  const ouvrir = async (fiches, options = {}) => {
    const s = await demarrerServeur(); s.etat.suivi = fauxSuivi(fiches);
    const c = await nouvelIpad(b, s, 'ipad', options), p = await c.newPage(); p.on('pageerror', e => erreurs.push(e.message)); p.on('dialog', d => d.accept());
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    const o = { s, p, mettre: (x, i) => s.etat.suivi.mettre(F(x, i)), premier: true };
    o.etat = () => p.evaluate(() => { const e = window.__app.etat(); return [e.indicatif.replace('MILAN ', 'M'), e.version]; });
    o.sieges = () => p.evaluate(async () => { const { DEF } = await import('./js/etat.js'), e = window.__app.etat(), d = DEF[e.version], ch = e.charges[e.version] || {}; return [...(ch[d.co.A] ? ['js'] : []), ...d.stewards.filter(x => ch[x.cle]).map(x => x.pos)].join(' '); });
    o.importer = async photo => {
      await p.click('#btn-menu'); if (o.premier) { await p.fill('#m-fdm', '9122030'); await p.locator('#m-fdm').blur(); }
      await p.locator('#m-suivi').dispatchEvent('click'); if (o.premier) { await p.fill('#sv-mdp', MDP_SUIVI); await p.click('#sv-ok'); o.premier = false; }
      await p.waitForSelector('#sv-tete'); if (photo && CAPT) await p.screenshot({ path: path.join(CAPT, photo + '.png') });
      const r = await p.evaluate(() => { const t = x => x.textContent.replace(/\s/g, ' '), a = document.querySelector('#sv-avion');
        return { avion: a && t(a), premier: a && a.nextElementSibling.id === 'sv-tete' && Number(getComputedStyle(a).fontWeight) >= 700, tete: t(document.querySelector('#sv-tete')),
          l: [...document.querySelectorAll('.sv-l')].map(x => ({ tout: t(x), ocre: [...x.querySelectorAll('.sv-carbu')].map(t), refuel: [...x.querySelectorAll('span')].some(y => y.textContent === 'refuelling') })) }; });
      r.utile = !!await p.locator('#sv-oui').count();
      if (r.utile) { await p.click('#sv-oui'); await p.waitForFunction(() => document.querySelector('#menu').hidden); } else { await p.click('#sv-non'); await p.click('#m-fermer'); }
      return r;
    };
    o.version = v => p.click(`[data-version="${v}"]`);
    o.fin = () => { s.srv.close(); return c.close(); };
    return o;
  };
  const taches = [], T = f => taches.push(f);

  // ---- chaque config sur MR (M74), MRE complet (M79) et M75 (sans Pax+Tank ni Combi)
  const CLE = { 'Pax': 'Pax', 'Pax + Tank': 'Pax +Tank', 'Fret': 'Fret', 'Combi': 'Combi', 'Combi + Tank': 'Combi + Tank', 'ECA': 'ECA', 'ABE': 'ABE' };
  const POSSIBLE = { M73: ['Pax', 'ABE'], M74: ['Pax', 'ABE'], M75: ['Pax', 'Fret', 'ECA', 'ABE'], M79: Object.keys(CLE) };
  for (const avion of Object.keys(POSSIBLE)) T(async () => {
    const o = await ouvrir([F({ avion })]);
    const r0 = await o.importer(); verif(`${avion} : première ligne, en gras`, [r0.avion, r0.premier], [`Avion : ${avion}`, true]);
    for (const config of Object.keys(CLE)) { // réimports : l'avion et la version, jamais touchés ici, suivent Suivi
      o.mettre({ avion, config: 'Pax' }); await o.importer(); o.mettre({ avion, config });
      const r = await o.importer(avion === 'M73' && config === 'ECA' ? 'version-impossible' : null), ok = POSSIBLE[avion].includes(config);
      verif(`${avion}, config « ${config} »`, [await o.etat(), r.l[0].ocre], [[avion, ok ? CLE[config] : 'Pax'], ok ? [] : [`Suivi : version ${config}, impossible sur le ${avion} : version laissée Pax`]]);
    }
    await o.fin();
  });

  // ---- choisis à la main ; réimport
  T(async () => {
    const o = await ouvrir([F({ avion: 'M75', config: 'ECA', paxBase: '2', psc: 'GHI / JKL', pax: '14' })]);
    await o.p.selectOption('#indicatif', 'MILAN 79'); await o.version('Combi');
    const r = await o.importer('choisis-main');
    verif('avion et version choisis à la main : gardés, dit', [await o.etat(), r.avion, r.l[0].ocre], [['M79', 'Combi'], 'Avion : M75 dans Suivi, M79 gardé ici', ['Avion M79 choisi ici : gardé (Suivi : M75)', 'Version Combi choisie ici : gardée (Suivi : ECA)']]);
    verif('… PSC placés dans la version gardée', await o.sieges(), 'av'); await o.fin();
  });
  T(async () => {
    const o = await ouvrir([F({ avion: 'M80', config: 'Pax', paxBase: '2', psc: 'GHI / JKL', pax: '14' })]);
    const r = await o.importer('resume-avion'); verif('importés (annoncés)', [await o.etat(), /avion M78 → M80/.test(r.l[0].tout), await o.sieges()], [['M80', 'Pax'], true, 'av arr']);
    o.mettre({ avion: 'M79', config: 'Fret', paxBase: '2', psc: 'GHI / JKL', pax: '14' });
    const r2 = await o.importer('reimport'); verif('réimport : avion, version et PSC suivent (C174)', [await o.etat(), await o.sieges(), r2.tete.startsWith('avion ou version à changer (1 étape)'), /avion M80 → M79 · version Pax → Fret/.test(r2.l[0].tout)], [['M79', 'Fret'], 'js', true, true]);
    verif('réimport sans changement : rien à faire', (await o.importer()).utile, false);
    await o.version('Pax'); await o.p.selectOption('#indicatif', 'MILAN 76'); o.mettre({ avion: 'M75', config: 'ECA', paxBase: '2', psc: 'GHI / JKL', pax: '14' }); await o.importer();
    verif('retouchés ici après l\'import : gardés', await o.etat(), ['M76', 'Pax']); await o.fin();
  });
  T(async () => {
    const o = await ouvrir([F({ avion: 'M79', config: 'Pax' })]); await o.importer(); await o.p.click('[data-k="siege:3:0"]');
    o.mettre({ avion: 'M79', config: 'Fret' }); const r = await o.importer(); verif('cabine déjà chargée en Pax, Suivi passe en Fret : version gardée, dit', [await o.etat(), r.l[0].ocre], [['M79', 'Pax'], ['Version Pax gardée : cabine déjà chargée (Suivi : Fret)']]);
    const s0 = await o.p.evaluate(() => window.__app.etat().charges.Pax); o.mettre({ avion: 'M79', config: 'Pax + Tank' }); await o.importer();
    verif('… Pax + Tank (version sœur) : chargement repris', [await o.etat(), await o.p.evaluate(() => window.__app.etat().charges['Pax +Tank'])], [['M79', 'Pax +Tank'], s0]);
    o.mettre({ avion: 'M73', config: 'Pax' }); await o.importer(); verif('… puis M73 en Pax', await o.etat(), ['M73', 'Pax']); await o.fin();
  });
  T(async () => {
    const o = await ouvrir([F({ avion: 'M73', config: 'Pax' })]); await o.version('ECA'); const r = await o.importer();
    verif('ECA choisie ici, Suivi : M73 : avion pas changé, dit', [await o.etat(), r.l[0].ocre[0]], [['M78', 'ECA'], 'Avion laissé M78 : la version ECA n\'existe pas sur le M73']); await o.fin();
  });
  T(async () => { // PSC touché à la main, puis version changée par Suivi : rien n'est replacé (C174)
    const x = { avion: 'M79', paxBase: '2', psc: 'GHI / JKL', pax: '14' }, o = await ouvrir([F(x)]); await o.importer();
    await o.p.click('[data-k="steward:P78"]'); await o.p.click('[data-k="steward:P79"]'); o.mettre({ ...x, config: 'ECA' }); await o.importer();
    verif('PSC enlevés à la main, version changée par Suivi : aucun PSC remis', [await o.etat(), await o.sieges()], [['M79', 'ECA'], '']); await o.fin();
  });

  // ---- vieille fiche : rien n'est déduit
  T(async () => {
    const o = await ouvrir([fiche('f1', 1, 'LFAA', 'LFAB', { equipage: 'ABC/DEF/GHI/JKL' })]); const r = await o.importer('vieille-fiche');
    verif('champs absents : avion inconnu, rien changé, équipage tel quel', [r.avion, await o.etat(), await o.p.inputValue('#equipage'), r.l[0].refuel, r.l[0].ocre], ['Avion : inconnu (fiche pas encore mise à jour dans Suivi)', ['M78', 'Pax'], 'ABC/DEF/GHI/JKL', false, ['Carburant non confirmé : ouvre la fiche dans Suivi puis réimporte']]);
    await o.fin();
  });

  // ---- PSC et équipage
  T(async () => {
    const o = await ouvrir([F()]);
    for (const [psc, base, eq, note] of [['', '0', 'ABC/DEF', null], ['', '2', 'ABC/DEF', 'Suivi : 2 PSC mais 0 trigramme'], ['MNO', '1', 'ABC/DEF/MNO', null], ['MNO', '2', 'ABC/DEF/MNO', 'Suivi : 2 PSC mais 1 trigramme'],
      ['MNO / PQR', '2', 'ABC/DEF/MNO/PQR', null], ['MNO / PQR', '1', 'ABC/DEF/MNO/PQR', 'Suivi : 1 PSC mais 2 trigrammes'], ['MNO', '0', 'ABC/DEF/MNO', 'Suivi : 0 PSC mais 1 trigramme']]) {
      o.mettre({ psc, paxBase: base, pax: '14' }); const r = await o.importer(psc === 'MNO' && base === '2' ? 'psc-different' : null);
      verif(`psc « ${psc} », paxBase ${base}`, [await o.p.inputValue('#equipage'), r.l[0].ocre, (await o.sieges()).split(' ').filter(Boolean).length], [eq, note ? [note] : [], +base]);
    }
    o.mettre({ equipage: 'ABC/MNO', psc: 'MNO', paxBase: '1' }); await o.importer(); verif('FDM sans PIL (PSC déjà 2e) : pas deux fois', await o.p.inputValue('#equipage'), 'ABC/MNO');
    await o.p.fill('#equipage', 'XYZ/UVW/RST/KLM'); await o.p.locator('#equipage').blur(); o.mettre({ psc: 'PQR', paxBase: '1' }); await o.importer();
    verif('équipage tapé à la main : gardé', await o.p.inputValue('#equipage'), 'XYZ/UVW/RST/KLM'); await o.fin();
  });

  // ---- refuelling
  T(async () => {
    const o = await ouvrir([F({ fuelLdgAffiche: 4300 }), F({ fuelTOAffiche: 4900, fuelLdgAffiche: 3900 }, 2), F({ fuelTOAffiche: 4000, fuelLdgAffiche: 3000 }, 3), F({ fuelTOAffiche: 6000, refuelling: true, avion: 'M76', fuelLdgAffiche: null }, 4), F({ fuelTOAffiche: 9000 }, 5)]);
    const r = await o.importer('refuelling');
    verif('écart 600 kg signalé ; 100 kg pile non ; avec refuelling : mention ; atterrissage inconnu : rien', r.l.map(x => [x.ocre.map(t => t.replace(/\s/g, ' ')), x.refuel]), [[[], false], [['Étape 2 : décollage 4 900 kg > atterrissage étape 1 : 4 300 kg, sans refuelling'], false], [[], false], [[], true], [[], false]]);
    verif('avions différents : étapes dites', r.avion, 'Avion : M75 (étapes 1, 2, 3, 5) · M76 (étape 4)');
    verif('rien changé par le contrôle : carburants de Suivi', await o.p.evaluate(() => JSON.parse(localStorage.getItem('centrage-dash8.centrages')).filter(e => e.vol).sort((a, b) => a.vol - b.vol).map(e => [e.indicatif, e.carbu.dl])), [['MILAN 75', 5000], ['MILAN 75', 4900], ['MILAN 75', 4000], ['MILAN 76', 6000], ['MILAN 75', 9000]]);
    o.mettre({ fuelTOAffiche: 4401, fuelLdgAffiche: 3900 }, 2); const r2 = await o.importer(); verif('101 kg : signalé', r2.l[1].ocre.length, 1); await o.fin();
  });
  T(async () => { const o = await ouvrir([F({ avion: 'M73', config: 'ECA', paxBase: '2', psc: 'MNO' })], { viewport: { width: 390, height: 844 }, isMobile: true }); await o.importer('telephone'); verif('téléphone : importé, pas de défilement en largeur', [await o.etat(), await o.p.evaluate(() => document.documentElement.scrollWidth > innerWidth)], [['M73', 'Pax'], false]); await o.fin(); });

  const file = taches.slice();
  await Promise.all(Array.from({ length: 4 }, async () => { for (let f; (f = file.shift());) await f().catch(e => { ko++; n++; console.log('KO  arrêt : ' + String(e.stack).slice(0, 500)); }); }));
  verif('aucune erreur de page', erreurs, []);
  await b.close(); console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})();
