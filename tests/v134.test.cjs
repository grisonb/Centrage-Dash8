// v1.34 (C150 à C157) : page TÉLÉPHONE réorganisée (test rapide). iPhone (WebKit 390 × 844), Android (Chromium 412 × 915),
// petit écran (WebKit 360 × 740), téléphone en paysage (844 × 390) ; iPad (WebKit 1080 × 810) pour la ligne du vol.
// Contrôles : ordre des blocs ; ce qui défile et ce qui reste collé (barre, bandeau résultat, pastilles Pax / Cargo) et
// sa hauteur (≤ 25 % de l'écran) ; ligne du vol sur la page (date en premier, 2 lignes, plus dans le menu) ; avion +
// versions en grille 4 × 2 de cases identiques ; dessin : JS au milieu dans l'axe, entre cockpit et cloison, ⊕ au bout
// de chaque rang à gauche hors du fuselage, qui ouvre la même fenêtre que le rang ; pas de défilement horizontal ;
// 7 versions + MR. Jamais le vrai NAS (serveur local, appels au NAS bloqués).
// Lancer : outils/nodew.sh tests/v134.test.cjs [--captures]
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
const CAPT = process.argv.includes('--captures') ? path.join(__dirname, '..', 'donnees-privees', 'captures-v134') : null;
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const TEL = (l, h, ua) => ({ viewport: { width: l, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', userAgent: ua });
const APPAREILS = [
  { nom: 'iPhone 390 × 844', court: '390', moteur: webkit, ctx: TEL(390, 844, UA_IPHONE) },
  { nom: 'Android 412 × 915', court: '412', moteur: chromium, ctx: TEL(412, 915, UA_ANDROID) },
  { nom: 'petit écran 360 × 740', court: '360', moteur: webkit, ctx: TEL(360, 740, UA_IPHONE) },
];
const VERSIONS = ['Pax', 'Pax +Tank', 'Fret', 'Combi', 'Combi + Tank', 'ECA', 'ABE'];
const CAS = [...VERSIONS.map(v => ['MILAN 79', v]), ['MILAN 73', 'Pax']]; // 7 versions + MR (MILAN 73)

const charger = (p, ind, v) => p.evaluate(async ([ind, v]) => {
  const { DEF } = await import('./js/etat.js'); const d = DEF[v]; const e = window.__app.etat();
  e.indicatif = ind; e.version = v;
  const ch = e.charges[v] = {};
  d.rangs.forEach((r, i) => { ch[r.A] = Math.max(0, r.sieges - 1 - (i % 2)); if (i % 4 === 3) ch[r.B] = 100; });
  d.soutes.forEach((x, i) => { ch[x.cle] = 150 + 40 * i; }); (d.palettes || []).forEach((x, i) => { if (i % 2 === 0) ch[x.cle] = 400 + 50 * i; });
  d.stewards.forEach(x => { ch[x.cle] = 1; }); ch[d.co.A] = 1; if (d.retardant) ch[d.retardant.cle] = 3000;
  e.carbu = { dl: 4600, etape: 1500 }; e.date = '21/12/26'; e.trajet = 'LFTH-LFPB'; e.vol = '123'; e.equipage = 'ABC XYZ';
}, [ind, v]);
const redessiner = async (p, v) => { const autre = v === 'Pax' ? 'ABE' : 'Pax'; await p.click(`#versions [data-version="${autre}"]`); await p.click(`#versions [data-version="${v}"]`); await p.waitForTimeout(80); };
const ouvrirCas = async (p, ind, v) => { await p.selectOption('#indicatif', ind); await p.click(`#versions [data-version="${v}"]`); await charger(p, ind, v); await redessiner(p, v); };
const fenetre = p => p.evaluate(() => { const f = document.querySelector('#fenetre'); return f.hidden ? null : (f.querySelector('h2, .entete-f, #rg') || f).textContent.replace(/\s+/g, ' ').trim().slice(0, 40); });
const fermer = async p => { for (let i = 0; i < 3 && !(await p.locator('#fenetre').isHidden()); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(100); } };
// ordre (position dans la page) et état collé des blocs
const BLOCS = [['barre', '.bar'], ['vol', '#tel-vol'], ['avion + versions', '#versions'], ['carburant', '#principal .col > .k:first-child'], ['résultat', '#bandeau-tel'],
  ['pastilles', '#resume'], ['dessin', '#cabine'], ['max du jour', '#principal .col > .k.grand'], ['masses', '#masses'], ['centrage', '#centrage']];
const positions = p => p.evaluate(B => B.map(([nom, s]) => { const r = document.querySelector(s).getBoundingClientRect(); return [nom, Math.round(r.top + scrollY), Math.round(r.top), Math.round(r.bottom), Math.round(r.height)]; }), BLOCS);

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const erreurs = [];

  for (const ap of APPAREILS) {
    console.log(`\n— ${ap.nom}`);
    const b = await ap.moteur.launch(); const ctx = await b.newContext(ap.ctx); await protegerNas(ctx);
    const p = await ctx.newPage(); p.on('pageerror', e => erreurs.push(`${ap.nom} : ${e.message}`));
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    const H = ap.ctx.viewport.height, Lg = ap.ctx.viewport.width;
    verif('présentation téléphone, badge ≥ v1.34', await p.evaluate(() => { const m = document.querySelector('#rev-titre').textContent.replace(/\s+/g, ' ').match(/^v1\.(\d+) · Rév\. 34$/); return [document.documentElement.classList.contains('tel'), !!m && Number(m[1]) >= 34]; }), [true, true]);
    await ouvrirCas(p, 'MILAN 79', 'Pax');
    if (CAPT && ap.court === '390') await p.screenshot({ path: path.join(CAPT, 'tel-390-ouverture.png') });

    // ordre des blocs (haut de page)
    const pos = await positions(p);
    vrai('ordre de la page : barre, vol, avion + versions, carburant, résultat, pastilles, dessin, max du jour, masses, centrage', pos.every((x, i) => i === 0 || x[1] > pos[i - 1][1]), JSON.stringify(pos.map(x => x.slice(0, 2))));

    // ligne du vol (C156, C157) : sur la page, date en premier, 2 lignes, rien dans le menu
    const vol = await p.evaluate(() => {
      const r = id => document.getElementById(id).getBoundingClientRect();
      const l1 = ['date', 'trajet', 'vol'].map(r), l2 = ['equipage', 'btn-etape'].map(r);
      const coupe = ['date', 'trajet', 'vol', 'equipage'].filter(id => { const x = document.getElementById(id); return x.scrollWidth > x.clientWidth + 1; });
      return { surPage: !!document.querySelector('#tel-vol #vol-haut') && !!document.querySelector('#tel-vol #btn-etape') && !document.querySelector('#menu #vol-haut, #menu #btn-etape'),
        dateAvant: l1[0].right <= l1[1].left, ligne1: l1.every(x => Math.abs(x.top - l1[0].top) < 2), ligne2: l2.every(x => Math.abs(x.top - l2[0].top) < 3) && l2[0].top > l1[0].bottom,
        coupe, haut: [...l1, ...l2].every(x => x.height >= 40), clavier: ['date', 'vol'].map(id => document.getElementById(id).inputMode) };
    });
    verif('vol sur la page (pas dans le menu) ; date avant les aéroports ; 2 lignes (étiquettes depuis la 1.35) ; rien de coupé ; cases ≥ 40 ; clavier numérique (date, n°)', [vol.surPage, vol.dateAvant, vol.ligne1, vol.ligne2, vol.coupe, vol.haut, vol.clavier], [true, true, true, true, [], true, ['numeric', 'numeric']]);

    // avion + versions (C155) : grille 4 × 2, cases identiques ; avion à gauche sur 2 lignes
    const gr = await p.evaluate(() => {
      const c = [...document.querySelectorAll('#versions .chip')].map(x => x.getBoundingClientRect()), sel = document.querySelector('.ligne-vol .sel').getBoundingClientRect();
      const lignes = [...new Set(c.map(r => Math.round(r.top)))];
      return { n: c.length, lignes: lignes.map(t => c.filter(r => Math.round(r.top) === t).length), memes: c.every(r => Math.abs(r.width - c[0].width) < 0.6 && Math.abs(r.height - c[0].height) < 0.6),
        hauteur: c[0].height >= 40, avionGauche: sel.right <= Math.min(...c.map(r => r.left)), avion2lignes: Math.abs(sel.top - c[0].top) < 1.5 && Math.abs(sel.bottom - c[c.length - 1].bottom) < 1.5,
        deuxLignes: [...document.querySelectorAll('#versions .chip')].filter(x => /Tank/.test(x.dataset.l)).map(x => x.getClientRects().length && x.innerHTML.includes('<br>')) };
    });
    verif('avion à gauche sur 2 lignes ; 7 versions en grille 4 + 3 ; cases toutes identiques, ≥ 40 ; « + Tank » sur 2 lignes', [gr.avionGauche, gr.avion2lignes, gr.n, gr.lignes, gr.memes, gr.hauteur, gr.deuxLignes], [true, true, 7, [4, 3], true, true, [true, true]]);

    // défilement : barre, résultat, pastilles restent collés ; le reste défile
    await p.evaluate(() => { const c = document.querySelector('#cabine'); scrollTo(0, c.getBoundingClientRect().top + scrollY + 200); }); await p.waitForTimeout(150);
    const pd = await positions(p), q = Object.fromEntries(pd.map(x => [x[0], x]));
    const colle = q.pastilles[3];
    vrai('en défilant : barre en haut, résultat collé sous la barre, pastilles collées sous le résultat ; vol, versions, carburant partis',
      q.barre[2] === 0 && Math.abs(q['résultat'][2] - q.barre[3]) <= 1 && Math.abs(q.pastilles[2] - q['résultat'][3]) <= 1 && q.vol[3] <= q.barre[3] && q['avion + versions'][3] <= q.barre[3] && q.carburant[3] <= q.barre[3],
      JSON.stringify(pd));
    vrai(`hauteur de ce qui reste collé (barre + résultat + Pax/Cargo) : ${colle} points sur ${H} = ${Math.round(100 * colle / H)} % (objectif ≤ 25 %)`, colle <= 0.25 * H, colle);
    if (CAPT && ap.court === '390') await p.screenshot({ path: path.join(CAPT, 'tel-390-defilement.png') });
    await p.evaluate(() => scrollTo(0, 0));

    // les 7 versions + MR : dessin, ⊕, JS, pas de défilement horizontal
    for (const [ind, v] of CAS) {
      await ouvrirCas(p, ind, v);
      const d = await p.evaluate(() => {
        const svg = document.querySelector('#cabine svg.cabine-tel'); if (!svg) return null;
        const fus = svg.querySelector('path').getBoundingClientRect();
        const plus = [...svg.querySelectorAll('[data-k^="rang:"].plus')];
        const aisle = [...svg.querySelectorAll('[data-k^="rang:"]:not(.plus):not(.masse) text')];
        const seat = svg.querySelector('[data-k="co"] g rect').getBoundingClientRect();
        const fusel = svg.firstElementChild; // fuselage, cockpit et cloison (dessinés en premier)
        const lignes = [...fusel.querySelectorAll('line')].map(l => l.getBoundingClientRect().top).sort((a, b) => a - b);
        const chevron = [...fusel.querySelectorAll('polyline')].map(l => l.getBoundingClientRect());
        const sieges = [...svg.querySelectorAll('[data-k^="siege:"] g')].map(x => x.getBoundingClientRect());
        return { rangs: aisle.length, plus: plus.length,
          plusDehors: plus.every(g => { const c = g.querySelector('circle').getBoundingClientRect(); return c.right <= fus.left + 0.5 || c.left >= fus.right - 0.5; }), // v1.35 (C165) : à droite
          plusTouche: plus.every(g => { const r = g.querySelector('rect').getBoundingClientRect(); return r.width >= 40 && r.height >= 34; }),
          plusAligne: plus.every((g, i) => { const c = g.querySelector('circle').getBoundingClientRect(), t = aisle[i].getBoundingClientRect(); return Math.abs((c.top + c.bottom) / 2 - (t.top + t.bottom) / 2) < 12; }),
          jsAxe: aisle.length ? Math.abs((seat.left + seat.right) / 2 - (aisle[0].getBoundingClientRect().left + aisle[0].getBoundingClientRect().right) / 2) < 1.5 : null,
          jsEntre: seat.top > Math.max(...chevron.map(r => r.top)) && seat.bottom < lignes[lignes.length - 2], // v1.35 : cloison = 2 traits du bas (radôme au-dessus)
          seatW: Math.round(sieges[0]?.width || 0), large: document.documentElement.scrollWidth <= innerWidth };
      });
      if (!d) { vrai(`${ind} ${v} : dessin vertical`, false); continue; }
      verif(`${ind} ${v} : un ⊕ par rang, hors du fuselage (à droite depuis la 1.35), aligné sur son rang, zone ≥ 40 × 34 ; JS au milieu (axe), entre cockpit et cloison ; pas de défilement horizontal`,
        [d.plus === d.rangs, d.plusDehors, d.plusAligne, d.plusTouche, d.jsAxe ?? true, d.jsEntre, d.large], [true, true, true, true, true, true, true]);
      // ⊕ : même fenêtre que le toucher du rang (premier, zone hélice, dernier)
      const idx = [...new Set([0, Math.floor(d.rangs / 2), d.rangs - 1])].filter(i => i >= 0 && d.rangs);
      const diff = [];
      for (const i of idx) {
        await p.locator(`#cabine [data-k="rang:${i}"].plus`).click(); const a = await fenetre(p); await fermer(p);
        await p.locator(`#cabine [data-k="rang:${i}"]:not(.plus):not(.masse)`).first().click(); const r = await fenetre(p); await fermer(p);
        if (!a || a !== r) diff.push(`rang ${i} : ⊕ ${a} / rang ${r}`);
      }
      vrai(`${ind} ${v} : ⊕ touché = même fenêtre que le rang (${idx.length} rangs essayés)`, !diff.length || !d.rangs, diff.join(' | '));
      if (CAPT && ap.court === '390' && ind === 'MILAN 79' && (v === 'Pax' || v === 'Fret')) await p.screenshot({ path: path.join(CAPT, `tel-390-page-${v}.png`), fullPage: true });
    }
    if (CAPT && ap.court === '360') { await ouvrirCas(p, 'MILAN 79', 'Pax'); await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: path.join(CAPT, 'tel-360-ouverture.png') }); }
    await b.close();
  }

  // téléphone en paysage
  console.log('\n— Téléphone tenu en paysage (844 × 390)');
  {
    const b = await webkit.launch(); const ctx = await b.newContext(TEL(844, 390, UA_IPHONE)); await protegerNas(ctx);
    const p = await ctx.newPage(); p.on('pageerror', e => erreurs.push('paysage : ' + e.message));
    await p.goto(s.url); await p.waitForFunction(() => window.__app); await ouvrirCas(p, 'MILAN 79', 'Pax');
    await p.evaluate(() => { const c = document.querySelector('#cabine'); scrollTo(0, c.getBoundingClientRect().top + scrollY + 100); }); await p.waitForTimeout(150);
    const r = await p.evaluate(() => ({ tel: document.documentElement.classList.contains('tel'), large: document.documentElement.scrollWidth <= innerWidth, colle: Math.round(document.querySelector('#resume').getBoundingClientRect().bottom),
      bandeau: new Set([...document.querySelectorAll('#bandeau-tel > .bt-l > *')].map(x => Math.round(x.getBoundingClientRect().top))).size }));
    verif('paysage : présentation téléphone, pas de défilement horizontal, résultat sur une ligne', [r.tel, r.large, r.bandeau], [true, true, 1]);
    console.log(`    hauteur collée en paysage : ${r.colle} points sur 390 = ${Math.round(100 * r.colle / 390)} %`);
    if (CAPT) await p.screenshot({ path: path.join(CAPT, 'tel-paysage-844.png') });
    await b.close();
  }

  // iPad : ligne du vol, date en premier (C157)
  console.log('\n— iPad 1080 × 810 : ligne du vol');
  {
    const b = await webkit.launch(); const ctx = await b.newContext(IPAD); await protegerNas(ctx);
    const p = await ctx.newPage(); p.on('pageerror', e => erreurs.push('iPad : ' + e.message));
    await p.goto(s.url); await p.waitForFunction(() => window.__app); await ouvrirCas(p, 'MILAN 79', 'Pax');
    const r = await p.evaluate(() => {
      const ids = ['date', 'trajet', 'vol', 'equipage'], x = ids.map(id => document.getElementById(id).getBoundingClientRect());
      return { tel: document.documentElement.classList.contains('tel'), ordre: x.every((r, i) => i === 0 || r.left >= x[i - 1].right), ligne: x.every(r => Math.abs(r.top - x[0].top) < 1),
        dansBarre: !!document.querySelector('header.bar #vol-haut'), coupe: ids.filter(id => { const e = document.getElementById(id); return e.scrollWidth > e.clientWidth + 1; }),
        defile: document.documentElement.scrollHeight > innerHeight + 0.5, large: document.documentElement.scrollWidth <= innerWidth };
    });
    verif('iPad : date · terrains · vol · équipage, sur une ligne dans la barre, rien de coupé, la page ne défile pas', [r.tel, r.ordre, r.ligne, r.dansBarre, r.coupe, r.defile, r.large], [false, true, true, true, [], false, true]);
    if (CAPT) await p.screenshot({ path: path.join(CAPT, 'ipad-1080-ligne-vol.png') });
    await b.close();
  }

  s.srv.close();
  verif('aucune erreur de page', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies.  (${Math.round((Date.now() - debut) / 1000)} s)`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
