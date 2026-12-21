// v1.23 : barres de masse sur une échelle commune (C125). Hors ligne (aucun appel au NAS). Exemples INVENTÉS.
// Lancer : outils/nodew.sh tests/v123.test.cjs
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
  fdm: '', mission: 'm-v123', ordreSieges: 2,
});
const PAX_EX = Object.fromEntries([...Array(15)].map((_, i) => ['O' + (82 + i), 4])); PAX_EX.O101 = 762; // D/L 29 000, ATT 28 000, ZFW 24 000
const NOMS = ['Décollage', 'Atterrissage', 'Sans Carburant']; // v1.25 (C129)

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const b = await webkit.launch();
  const erreurs = [];
  const p = await (await nouvelIpad(b, s, 'ipad-v123')).newPage();
  p.on('pageerror', e => erreurs.push(e.message));
  await p.setViewportSize({ width: 1080, height: 810 });
  await p.goto(s.url); await p.waitForFunction(() => window.__app);
  const charger = async e => {
    await p.evaluate(e => { localStorage.clear(); localStorage.setItem('centrage-dash8.missions', JSON.stringify([{ id: 'm-v123', nom: '', fdm: '', cree: 1 }])); localStorage.setItem('centrage-dash8.centrages', JSON.stringify([e])); localStorage.setItem('centrage-dash8.courant', e.id); }, e);
    await p.reload(); await p.waitForFunction(() => window.__app);
  };
  // piste commune (0 kg → plus grande max structurale) = largeur de la barre la plus longue
  const barres = () => p.evaluate(noms => noms.map(nom => { const g = document.querySelector(`[data-jauge="${nom}"]`), gb = g.querySelector('.gb').getBoundingClientRect(), f = g.querySelector('.fill').getBoundingClientRect(), t = g.querySelector('.trait-max').getBoundingClientRect(), gs = g.querySelector('.gs');
    return { gauche: gb.left, long: gb.width, rempli: f.width, fillGauche: f.left, trait: t.left + t.width / 2 - gb.left, fond: getComputedStyle(g.querySelector('.fill')).backgroundColor, texte: gs.textContent.replace(/\s/g, ' '),
      entier: gs.scrollWidth <= gs.clientWidth + 0.5 && gs.getBoundingClientRect().height < parseFloat(getComputedStyle(gs).fontSize) * 1.7 && gs.getBoundingClientRect().right <= g.getBoundingClientRect().right + 0.5 }; }), NOMS);
  const proche = (a, b, tol = 1.5) => Math.abs(a - b) <= tol;

  console.log('— C125 : échelle commune, Pax M80 (29 574 / 28 123 / 26 308)');
  await charger(etape('Pax', 'MILAN 80', PAX_EX, { tow: 29000 }, { dl: 5000, etape: 1000 }));
  const m = await p.evaluate(() => { const c = window.__app.calcul().c; return { masses: [c.H39, c.H43, c.H35], jour: [c.D40, c.D44, c.D36] }; });
  verif('masses de l\'exemple', m, { masses: [29000, 28000, 24000], jour: [29000, 28123, 26308] });
  const st = [29574, 28123, 26308], ech = Math.max(...st);
  const r = await barres(), piste = r[0].long;
  verif('3 barres : même départ (0 kg à gauche)', r.map(x => Math.round(x.gauche - r[0].gauche)), [0, 0, 0]);
  verif('longueurs ∝ max structurales (≈ 100 % / 95 % / 89 %)', r.map(x => Math.round(x.long / piste * 1000) / 10), st.map(v => Math.round(v / ech * 1000) / 10));
  vrai('remplissage = masse sur la même échelle (0 kg → 29 574 kg)', r.every((x, i) => proche(x.rempli, m.masses[i] / ech * piste)), JSON.stringify(r.map((x, i) => [Math.round(x.rempli), Math.round(m.masses[i] / ech * piste)])));
  vrai('trait rouge : Décollage à 29 000 (max du jour), Atterrissage et Sans carburant au bout de leur barre', proche(r[0].trait, 29000 / ech * piste) && proche(r[1].trait, r[1].long) && proche(r[2].trait, r[2].long), JSON.stringify(r.map(x => [Math.round(x.trait), Math.round(x.long)])));
  verif('hachures seulement au-delà de la max du jour (Décollage)', await p.$$eval('#jauges .gauge', t => t.map(g => !!g.querySelector('.hors-jour'))), [true, false, false]);
  verif('sous chaque barre : « marge … · max structurale … »', r.map(x => x.texte), ['marge 0 kg · max structurale 29 574 kg', 'marge 123 kg · max structurale 28 123 kg', 'marge 2 308 kg · max structurale 26 308 kg']);
  vrai('textes entiers, sur une ligne, rien de coupé', r.every(x => x.entier));
  // v1.24 : la ligne des masses finit au bout de SA barre (le « x » de « max » au niveau du bout), à 1080 et sur grand écran
  for (const w of [1080, 1366]) {
    await p.setViewportSize({ width: w, height: w === 1080 ? 810 : 1024 }); await p.waitForTimeout(150);
    const al = await p.$$eval('#jauges .gauge', t => t.map(g => { const gb = g.querySelector('.gb').getBoundingClientRect(), m = g.querySelector('.gl .m').getBoundingClientRect(), n = g.querySelector('.gl .nom').getBoundingClientRect(), gl = g.querySelector('.gl'); return [Math.abs(m.right - gb.right) <= 1, n.right <= m.left, gl.scrollWidth <= gl.clientWidth + 0.5]; }));
    verif(`${w} px : « / … kg max » finit au bout de chaque barre, titre non recouvert, rien de coupé`, al, [[true, true, true], [true, true, true], [true, true, true]]);
  }
  await p.setViewportSize({ width: 1080, height: 810 }); await p.waitForTimeout(150);
  verif('titre, pastille et « / … kg max » inchangés', await p.$$eval('#jauges .gauge .gl', t => t.map(g => g.textContent.replace(/\s/g, ' '))), ['Décollage29 000 kg/ 29 000 kg max', 'Atterrissage28 000 kg/ 28 123 kg max', 'Sans Carburant24 000 kg/ 26 308 kg max']);

  console.log('— Max du jour plus basse, puis au-delà de la max structurale');
  await charger(etape('Pax', 'MILAN 80', PAX_EX, { tow: 27000, ldw: 26000 }, { dl: 5000, etape: 1000 }));
  const r2 = await barres();
  vrai('max du jour 27 000 / 26 000 : traits déplacés à la bonne place, longueurs inchangées', proche(r2[0].trait, 27000 / ech * piste) && proche(r2[1].trait, 26000 / ech * piste) && r2.every((x, i) => proche(x.long, r[i].long, 0.5)), JSON.stringify(r2.map(x => Math.round(x.trait))));
  verif('dépassement de la max du jour : rouge, « dépassement … · max structurale … »', [r2[0].fond, r2[0].texte], ['rgb(196, 22, 28)', 'dépassement 2 000 kg · max structurale 29 574 kg']);
  await charger(etape('Pax', 'MILAN 80', { ...PAX_EX, O97: 4, O101: 1300, O102: 454, O100: 500, O99: 400, O98: 300 }, {}, { dl: 5000, etape: 1000 }));
  const m3 = await p.evaluate(() => { const c = window.__app.calcul().c; return [c.H39, c.H43, c.H35]; });
  const r3 = await barres();
  vrai('au-delà de la max structurale : barre pleine rouge, remplissage arrêté au bout de la barre', m3.every((v, i) => v > st[i]) && r3.every(x => proche(x.rempli, x.long, 0.5) && x.fond === 'rgb(196, 22, 28)'), JSON.stringify([m3, r3.map(x => [Math.round(x.rempli), Math.round(x.long), x.fond])]));
  vrai('textes entiers même en dépassement', r3.every(x => x.entier), JSON.stringify(r3.map(x => x.texte)));

  console.log('— Autres versions : échelle commune');
  for (const [v, av] of [['Fret', 'MILAN 80'], ['ABE', 'MILAN 73'], ['ECA', 'MILAN 78']]) {
    await charger(etape(v, av, {})); if (await p.isVisible('#indispo')) continue;
    const s3 = await p.evaluate(async ([v, av]) => { const { struct } = await import('./js/etat.js'); const x = struct(v, av); return [x.tow, x.ldw, x.zfw]; }, [v, av]);
    const rr = await barres(), pp = Math.max(...rr.map(x => x.long)), e3 = Math.max(...s3);
    vrai(`${v} ${av.replace('MILAN ', 'M')} : longueurs ∝ max structurales ${s3.join(' / ')}, textes entiers`, rr.every((x, i) => proche(x.long / pp, s3[i] / e3, 0.004)) && rr.every(x => x.entier), JSON.stringify(rr.map(x => Math.round(x.long))));
  }

  verif('badge de version (v1.2x ou plus récente)', (await p.textContent('#rev-titre')).replace(/v1\.([2-9][0-9])/, (x, n) => (Number(n) >= 20 ? 'v1.2x' : x)), 'v1.2x · Rév. 34');
  vrai('version plus récente que 1.23', await p.evaluate(async () => { const { VERSION } = await import('./js/version.js'); const n = v => v.split('.').map(Number); const [a, c] = [n(VERSION), n('1.23')]; return (a[0] > c[0] || (a[0] === c[0] && a[1] > c[1])); }));
  verif('aucune erreur JavaScript', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies${ko ? `, ${ko} ÉCHEC(S).` : '.'}  (${Math.round((Date.now() - debut) / 1000)} s)`);
  await b.close(); s.srv.close();
  process.exit(ko ? 1 : 0);
})();
