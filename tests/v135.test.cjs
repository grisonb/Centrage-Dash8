// v1.35 (C158 à C166), test rapide. Téléphone : iPhone (WebKit 390 × 844), petit écran (WebKit 360 × 740), Android
// (Chromium 412 × 915), paysage (844 × 390) ; iPad (WebKit 1080 × 810 et 786) et PC (Chromium 1366 × 768, 1920 × 1080).
// Contrôles : nez (radôme, pare-brise en V, vitres latérales, double cloison ; court sur iPad, long sur PC s'il y a la
// place) ; téléphone : ligne du vol avec étiquettes sur 2 lignes alignées, ⊕ à droite des rangs (même fenêtre que le rang),
// masses et « zone hélice » à gauche, hauteur collée ≤ 25 %, fenêtres jamais sous la barre (page défilée en bas, titre et
// boutons visibles) ; iPad : la page ne défile pas. Jamais le vrai NAS (serveur local, appels au NAS bloqués).
// Lancer : outils/nodew.sh tests/v135.test.cjs [--captures]
const fs = require('node:fs');
const path = require('node:path');
const { webkit, demarrerServeur, protegerNas, IPAD } = require('./commun.cjs');
const PW = process.env.PW_CHEMIN || path.join(process.env.LOCALAPPDATA || '', 'Temp', 'npf-webkit', 'node_modules', 'playwright');
const { chromium } = require(fs.existsSync(PW) ? PW : 'playwright');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (cond ? '' : ` [${detail}]`), !!cond, true);
const CAPT = process.argv.includes('--captures') ? path.join(__dirname, '..', 'donnees-privees', 'captures-v135') : null;
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const TEL = (l, h, ua) => ({ viewport: { width: l, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', userAgent: ua });
const VERSIONS = ['Pax', 'Pax +Tank', 'Fret', 'Combi', 'Combi + Tank', 'ECA', 'ABE'];

const charger = (p, ind, v) => p.evaluate(async ([ind, v]) => {
  const { DEF } = await import('./js/etat.js'); const d = DEF[v]; const e = window.__app.etat();
  e.indicatif = ind; e.version = v;
  const ch = e.charges[v] = {};
  d.rangs.forEach((r, i) => { ch[r.A] = Math.max(0, r.sieges - 1 - (i % 2)); if (i % 4 === 3) ch[r.B] = 100; });
  d.soutes.forEach((x, i) => { ch[x.cle] = 150 + 40 * i; }); (d.palettes || []).forEach((x, i) => { if (i % 2 === 0) ch[x.cle] = 400 + 50 * i; });
  d.stewards.forEach(x => { ch[x.cle] = 1; }); ch[d.co.A] = 1;
  e.carbu = { dl: 4600, etape: 1500 }; e.date = '21/12/26'; e.trajet = 'LFTH-LFPB'; e.vol = '123'; e.equipage = 'ABC XYZ';
}, [ind, v]);
const redessiner = async (p, v) => { const autre = v === 'Pax' ? 'ABE' : 'Pax'; await p.click(`#versions [data-version="${autre}"]`); await p.click(`#versions [data-version="${v}"]`); await p.waitForTimeout(80); };
const ouvrirCas = async (p, ind, v) => { await p.selectOption('#indicatif', ind); await p.click(`#versions [data-version="${v}"]`); await charger(p, ind, v); await redessiner(p, v); };
const fenetre = p => p.evaluate(() => { const f = document.querySelector('#fenetre'); return f.hidden ? null : (f.querySelector('h2, .entete-f, #rg') || f).textContent.replace(/\s+/g, ' ').trim().slice(0, 40); });
const fermer = async p => { for (let i = 0; i < 3; i++) { if (await p.locator('#fenetre').isHidden() && await p.locator('#menu').isHidden()) return; await p.keyboard.press('Escape'); await p.waitForTimeout(120); } };
// la fenêtre (ou le menu) ouverte est entière et AU-DESSUS de tout : son haut et ses boutons du bas sont visibles
const visible = p => p.evaluate(() => {
  const f = [...document.querySelectorAll('#fenetre:not([hidden]), #menu:not([hidden])')][0]; if (!f) return 'aucune';
  const r = f.getBoundingClientRect(), dessus = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && f.contains(e); };
  const pb = [];
  if (r.top < -0.5 || r.left < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) pb.push(`hors écran ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
  for (const y of [r.top + 6, r.top + 20]) for (const x of [r.left + 30, (r.left + r.right) / 2, r.right - 30]) if (!dessus(x, y)) pb.push(`haut caché en ${Math.round(x)},${Math.round(y)} par ${document.elementFromPoint(x, y)?.className || '?'}`);
  for (const bt of f.querySelectorAll('.actions button')) { const q = bt.getBoundingClientRect(); if (q.bottom > innerHeight + 0.5 || !dessus((q.left + q.right) / 2, (q.top + q.bottom) / 2)) pb.push(`bouton ${bt.textContent.trim()} caché`); }
  return pb.length ? pb.slice(0, 3).join(' ; ') : 'ok';
});
// éléments du nez dans le fuselage (premier groupe du dessin ; iPad / PC : groupe du nez affiché)
const nez = p => p.evaluate(() => {
  const svg = document.querySelector('#cabine svg'); const tel = svg.classList.contains('cabine-tel');
  const g = tel ? svg.firstElementChild : svg.querySelector('.nez:not([display="none"])');
  return { type: tel ? 'téléphone' : g.classList.contains('nez-long') ? 'long' : 'court', chevrons: g.querySelectorAll('polyline').length, rect: g.querySelectorAll('rect').length, traits: g.querySelectorAll('line').length };
});

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const erreurs = [];

  for (const ap of [{ nom: 'iPhone 390 × 844', court: '390', moteur: webkit, ctx: TEL(390, 844, UA_IPHONE) }, { nom: 'Android 412 × 915', court: '412', moteur: chromium, ctx: TEL(412, 915, UA_ANDROID) },
    { nom: 'petit écran 360 × 740', court: '360', moteur: webkit, ctx: TEL(360, 740, UA_IPHONE) }, { nom: 'paysage 844 × 390', court: 'paysage', moteur: webkit, ctx: TEL(844, 390, UA_IPHONE) }]) {
    console.log(`\n— ${ap.nom}`);
    const b = await ap.moteur.launch(); const ctx = await b.newContext(ap.ctx); await protegerNas(ctx);
    const p = await ctx.newPage(); p.on('pageerror', e => erreurs.push(`${ap.nom} : ${e.message}`));
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    const H = ap.ctx.viewport.height;
    await ouvrirCas(p, 'MILAN 79', 'Pax');
    verif('badge ≥ v1.35', await p.evaluate(() => { const m = document.querySelector('#rev-titre').textContent.replace(/\s+/g, ' ').match(/^v1\.(\d+) · Rév\. 34$/); return !!m && Number(m[1]) >= 35; }), true);

    // ligne du vol (C164)
    const v = await p.evaluate(() => {
      const r = id => document.getElementById(id).getBoundingClientRect(), [d, t, n, e, bt] = ['date', 'trajet', 'vol', 'equipage', 'equipage'].map(r);
      const seps = [...document.querySelectorAll('#tel-vol .sep')].filter(x => x.getBoundingClientRect().width > 0).length;
      const etiq = [...document.querySelectorAll('#tel-vol .tv-l')].map(x => x.textContent);
      const coupe = ['date', 'trajet', 'vol', 'equipage'].filter(id => { const x = document.getElementById(id); return x.scrollWidth > x.clientWidth + 1; });
      const egal = (a, c) => Math.abs(a - c) < 1.5;
      return { etiq, seps, ligne1: egal(d.top, t.top) && egal(t.top, n.top) && egal(d.height, t.height) && egal(t.height, n.height), ligne2: egal(e.top, bt.top) && egal(e.height, bt.height) && e.top > d.bottom,
        bords: egal(d.left, e.left) && egal(n.right, bt.right), plusLarge: t.width > d.width && t.width > n.width, pleine: egal(n.right - d.left, document.querySelector('#tel-vol').clientWidth - 16), coupe, haut: [d, t, n, e, bt].every(x => x.height >= 40) };
    });
    verif('ligne du vol : étiquettes Date, Terrains, N° vol, Équipage ; aucun « · » ; ligne 1 et ligne 2 de même hauteur, bords alignés, toute la largeur, Terrains la plus large ; rien de coupé ; ≥ 40',
      [v.etiq, v.seps, v.ligne1, v.ligne2, v.bords, v.plusLarge, v.pleine, v.coupe, v.haut], [['Date', 'Terrains', 'N° vol', 'Équipage'], 0, true, true, true, true, true, [], true]);
    if (CAPT && ap.court === '390') await p.screenshot({ path: path.join(CAPT, 'apres-tel-390-ligne-vol.png'), clip: { x: 0, y: 0, width: 390, height: 200 } });

    // nez du téléphone, JS dans l'axe
    const nz = await nez(p);
    verif('nez du téléphone : radôme + pare-brise (2 chevrons, 3 traits) + vitres latérales (4 traits droits, 2 rectangles) + double cloison', [nz.type, nz.chevrons, nz.rect, nz.traits], ['téléphone', 2, 2, 1 + 3 + 4 + 2]);

    // 7 versions + MR : ⊕ à droite, masses et zone hélice à gauche, ⊕ = fenêtre du rang
    for (const [ind, ver] of [...VERSIONS.map(x => ['MILAN 79', x]), ['MILAN 73', 'Pax']]) {
      await ouvrirCas(p, ind, ver);
      const d = await p.evaluate(() => {
        const svg = document.querySelector('#cabine svg.cabine-tel'), fus = svg.querySelector('path').getBoundingClientRect();
        const plus = [...svg.querySelectorAll('[data-k^="rang:"].plus')], aisle = [...svg.querySelectorAll('[data-k^="rang:"]:not(.plus):not(.masse) text')];
        const masses = [...svg.querySelectorAll('[data-k^="rang:"].masse text'), ...svg.querySelectorAll('text.helice')].map(x => x.getBoundingClientRect());
        const js = svg.querySelector('[data-k="co"] g rect').getBoundingClientRect(), a0 = aisle[0]?.getBoundingClientRect();
        return { n: aisle.length, plus: plus.length, droite: plus.every(g => g.querySelector('circle').getBoundingClientRect().left >= fus.right - 0.5 && g.querySelector('circle').getBoundingClientRect().right <= innerWidth),
          zone: plus.every(g => { const r = g.querySelector('rect').getBoundingClientRect(); return r.width >= 40 && r.height >= 34; }),
          gauche: masses.every(r => r.right <= fus.left + 0.5 && r.left >= -0.5), nbMasses: masses.length,
          axe: a0 ? Math.abs((js.left + js.right) / 2 - (a0.left + a0.right) / 2) < 1.5 : true, large: document.documentElement.scrollWidth <= innerWidth };
      });
      const idx = d.n ? [...new Set([0, Math.floor(d.n / 2), d.n - 1])] : [];
      const diff = [];
      for (const i of idx) {
        await p.locator(`#cabine [data-k="rang:${i}"].plus`).click(); const a = await fenetre(p); await fermer(p);
        await p.locator(`#cabine [data-k="rang:${i}"]:not(.plus):not(.masse)`).first().click(); const r = await fenetre(p); await fermer(p);
        if (!a || a !== r) diff.push(`rang ${i} : ⊕ ${a} / rang ${r}`);
      }
      verif(`${ind} ${ver} : ⊕ à droite hors du fuselage (zone ≥ 40 × 34), masses / zone hélice à gauche, JS dans l'axe, pas de défilement horizontal, ⊕ = fenêtre du rang`,
        [d.plus === d.n, d.droite, d.zone, d.gauche, d.axe, d.large, diff], [true, true, true, true, true, true, []]);
    }
    await ouvrirCas(p, 'MILAN 79', 'Pax');
    if (CAPT && ap.court === '390') { const c = await p.locator('#cabine').boundingBox(); await p.evaluate(y => scrollTo(0, y), c.y - 200); await p.screenshot({ path: path.join(CAPT, 'apres-tel-390-nez.png') }); await p.evaluate(y => scrollTo(0, y), c.y + 500); await p.screenshot({ path: path.join(CAPT, 'apres-tel-390-rangs.png') }); }

    // hauteur collée
    await p.evaluate(() => { const c = document.querySelector('#cabine'); scrollTo(0, c.getBoundingClientRect().top + scrollY + 300); }); await p.waitForTimeout(150);
    const colle = await p.evaluate(() => Math.round(document.querySelector('#resume').getBoundingClientRect().bottom));
    if (ap.court === 'paysage') console.log(`    hauteur collée en paysage : ${colle} points sur ${H} = ${Math.round(100 * colle / H)} %`);
    else vrai(`hauteur collée (barre + résultat + Pax/Cargo) : ${colle} points sur ${H} = ${Math.round(100 * colle / H)} % (≤ 25 %, sans la 2e ligne de la barre demandée en 1.51 : 45)`, colle - 45 <= 0.25 * H, colle);

    // C166 : page défilée tout en bas, puis chaque fenêtre : entière, au-dessus de la barre
    const essais = [['rang (⊕)', '#cabine [data-k="rang:5"].plus'], ['rang (n°)', '#cabine [data-k="rang:12"]:not(.plus):not(.masse)'], ['soute CPT 3 (clavier kg)', '#cabine [data-k="soute:cpt3"]'],
      ['Galley', '#cabine [data-k="soute:galley"]'], ['CPT 2', '#cabine [data-k="soute:cpt2"]'], ['carburant (clavier kg)', '#v-dl'], ['max du jour', '#v-tow'], ['étapes', '#btn-liste'], ['poubelle', '#btn-corbeille']];
    const pbs = [];
    for (const [nom, sel] of essais) {
      await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(100);
      await p.locator(sel).first().click(); await p.waitForTimeout(250);
      const r = await visible(p); if (r !== 'ok') pbs.push(`${nom} : ${r}`);
      if (CAPT && ap.court === '390' && nom === 'rang (⊕)') await p.screenshot({ path: path.join(CAPT, 'apres-tel-390-fenetre-rang.png') });
      await fermer(p);
    }
    await p.click('#btn-menu'); await p.waitForTimeout(400); let r = await visible(p); if (r !== 'ok') pbs.push(`menu ☰ : ${r}`);
    await p.click('#m-charger'); await p.waitForTimeout(300); r = await visible(p); if (r !== 'ok') pbs.push(`Charger Mission : ${r}`);
    await fermer(p);
    vrai(`page défilée en bas : ${essais.length + 2} fenêtres (rang, soutes, claviers kg, Galley / CPT, étapes, poubelle, menu ☰, Charger Mission) entières, titre et boutons visibles, jamais sous la barre`, !pbs.length, pbs.join(' | '));
    await b.close();
  }

  // iPad et PC : nez court / long ; l'iPad ne défile pas
  for (const [nom, moteur, opt, attendu] of [['iPad 1080 × 810', webkit, IPAD, 'court'], ['iPad 1080 × 786', webkit, { ...IPAD, viewport: { width: 1080, height: 786 } }, 'court'],
    ['PC 1366 × 768', chromium, { viewport: { width: 1366, height: 768 } }, 'long'],
    // v1.35 (C167) : Chrome agrandi 1917 × 1018 : la page sous les barres d'onglets et d'adresse fait environ 1917 × 889
    ['PC 1917 × 889 (Chrome agrandi 1917 × 1018)', chromium, { viewport: { width: 1917, height: 889 } }, 'long'], ['PC 1917 × 931', chromium, { viewport: { width: 1917, height: 931 } }, 'long'],
    ['PC 1920 × 1080 (plein écran)', chromium, { viewport: { width: 1920, height: 1080 } }, 'court']]) {
    console.log(`\n— ${nom}`);
    const b = await moteur.launch(); const ctx = await b.newContext(opt); await protegerNas(ctx);
    const p = await ctx.newPage(); p.on('pageerror', e => erreurs.push(`${nom} : ${e.message}`));
    await p.goto(s.url); await p.waitForFunction(() => window.__app); await ouvrirCas(p, 'MILAN 79', 'Pax'); await p.waitForTimeout(200);
    const z = await nez(p);
    const pl = await p.evaluate(() => { const svg = document.querySelector('#cabine svg'), r = svg.getBoundingClientRect(), b = svg.viewBox.baseVal, e = Math.min(r.width / b.width, r.height / b.height);
      return { libre: Math.round(r.width - b.width * e), defile: document.documentElement.scrollHeight > innerHeight + 0.5 }; });
    console.log(`    nez ${z.type} ; place libre restante à côté du dessin : ${pl.libre} points`);
    // la cabine ne bouge pas : position des sièges avec le nez long = position avec le nez court (cadre remis)
    const fixe = await p.evaluate(() => { const svg = document.querySelector('#cabine svg'), q = () => [...svg.querySelectorAll('[data-k] rect')].slice(0, 40).map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width].map(v => Math.round(v * 2) / 2).join(','); }).join(' ');
      const avant = q(), plus = Number(svg.dataset.nezPlus) || 0; if (!plus) return true; const vb = svg.getAttribute('viewBox');
      const b = svg.viewBox.baseVal; svg.setAttribute('viewBox', `${b.x + plus} ${b.y} ${b.width - 2 * plus} ${b.height}`); const apres = q(); svg.setAttribute('viewBox', vb); return avant === apres; });
    vrai(`${nom} : cabine et JS au même endroit qu'avec le nez court`, fixe);
    const haut = await p.evaluate(() => { const n = document.querySelector('#cabine svg .nez:not([display="none"])').getBoundingClientRect(), v = document.querySelector('#versions').getBoundingClientRect(), i = document.querySelector('#indicatif').closest('div,label,section').getBoundingClientRect(); return n.top >= Math.max(v.bottom, i.bottom) - 0.5 || n.top >= document.querySelector('#cabine svg').getBoundingClientRect().top - 0.5; });
    vrai(`${nom} : le nez reste dans le cadre du dessin, sous les boutons Avion / Versions`, haut);
    verif(`${nom} : nez ${attendu || 'selon la place'} (2 chevrons, 2 rectangles, radôme et traits), la page ne défile pas`, [attendu ? z.type : (z.type === 'long' || z.type === 'court'), z.chevrons, z.rect, z.traits >= 8, pl.defile], [attendu || true, 2, 2, true, false]);
    if (CAPT && nom !== 'iPad 1080 × 786') await p.screenshot({ path: path.join(CAPT, `apres-${nom.startsWith('iPad') ? 'ipad-1080' : 'pc-' + nom.slice(3, 14).replace(/[^0-9]+/g, 'x').replace(/x$/, '')}-nez.png`), ...(nom.startsWith('PC 1917 × 889') ? {} : { clip: { x: 0, y: 0, width: nom.startsWith('PC 19') ? 900 : 700, height: nom.startsWith('PC 19') ? 650 : 400 } }) });
    await b.close();
  }

  s.srv.close();
  verif('aucune erreur de page', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies.  (${Math.round((Date.now() - debut) / 1000)} s)`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
