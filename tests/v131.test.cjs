// v1.34 : mise en page de la 1.34 (ligne du vol sur la page, bandeau résultat collé sous la barre) ; le détail de la
// nouvelle page est contrôlé par v134.test.cjs.
// v1.31 (C148) : présentation TÉLÉPHONE (iPhone ET Android). Même appli, même adresse, mêmes missions.
// iPhone 390 × 844 (WebKit), Android 412 × 915 (Chromium), petit écran 360 × 740 (WebKit), téléphone en paysage 844 × 390.
// Contrôles : pas de défilement horizontal ; barre fixe (version, étapes, poubelle, ☰ et bandeau résultat) visible en
// défilant ; 7 versions + MR dessinées à la verticale sans chevauchement ; chaque élément touchable donne le MÊME
// résultat que sur l'iPad (même fenêtre ou même changement) ; fenêtres dans la largeur, boutons ≥ 40 points ; menu ☰
// avec la ligne du vol ; mêmes chiffres que l'iPad pour le même chargement ; mission iPad ⇄ téléphone par le FAUX NAS.
// Jamais le vrai NAS (protegerNas / nouvelIpad). Trigrammes et mot de passe inventés.
// Lancer : outils/nodew.sh tests/v131.test.cjs   (--captures : captures dans donnees-privees/captures-v131)
const fs = require('node:fs');
const path = require('node:path');
const { webkit, demarrerServeur, nouvelIpad, protegerNas, IPAD } = require('./commun.cjs');
const { MDP_TEST } = require('./faux-nas.cjs');
const PW = process.env.PW_CHEMIN || path.join(process.env.LOCALAPPDATA || '', 'Temp', 'npf-webkit', 'node_modules', 'playwright');
const { chromium } = require(fs.existsSync(PW) ? PW : 'playwright');
let ko = 0, n = 0;
const verif = (nom, obtenu, attendu) => {
  n++; const ok = JSON.stringify(obtenu) === JSON.stringify(attendu); if (!ok) ko++;
  console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(obtenu)}${ok ? '' : '  (attendu ' + JSON.stringify(attendu) + ')'}`);
};
const vrai = (nom, cond, detail = '') => verif(nom + (cond ? '' : ` [${detail}]`), !!cond, true);
const CAPT = process.argv.includes('--captures') ? path.join(__dirname, '..', 'donnees-privees', 'captures-v131') : null;
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const TEL = (l, h, ua) => ({ viewport: { width: l, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', userAgent: ua });
const APPAREILS = [
  { nom: 'iPhone 390 × 844', court: '390', moteur: webkit, ctx: TEL(390, 844, UA_IPHONE) },
  { nom: 'Android 412 × 915', court: '412', moteur: chromium, ctx: TEL(412, 915, UA_ANDROID) },
  { nom: 'petit écran 360 × 740', court: '360', moteur: webkit, ctx: TEL(360, 740, UA_IPHONE) },
];
const VERSIONS = ['Pax', 'Pax +Tank', 'Fret', 'Combi', 'Combi + Tank', 'ECA', 'ABE'];
const CAS = [...VERSIONS.map(v => ['MILAN 79', v]), ['MILAN 73', 'Pax'], ['MILAN 73', 'Combi'], ['MILAN 73', 'ABE']];

// même chargement sur iPad et téléphone (passagers, bagages, cargo, soutes, palettes, stewards, JS, retardant)
const charger = (p, ind, v) => p.evaluate(async ([ind, v]) => {
  const { DEF } = await import('./js/etat.js'); const d = DEF[v]; const e = window.__app.etat();
  e.indicatif = ind; e.version = v;
  const ch = e.charges[v] = {}; const bg = (e.bagages ??= {})[v] = {};
  d.rangs.forEach((r, i) => { ch[r.A] = Math.max(0, r.sieges - 1 - (i % 2)); ch[r.E] = i % 3 === 0 ? 1 : 0; if (i % 4 === 3) { ch[r.B] = 100; bg[r.B] = { n: 4, p: 25 }; } });
  if (d.rangs.length > 2) { const r = d.rangs[d.rangs.length - 1]; ch[r.A] = 0; ch[r.E] = 0; ch[r.B] = 640; delete bg[r.B]; }
  d.soutes.forEach((x, i) => { ch[x.cle] = 150 + 40 * i; }); (d.palettes || []).forEach((x, i) => { if (i % 2 === 0) ch[x.cle] = 400 + 50 * i; });
  d.stewards.forEach(x => { ch[x.cle] = 1; }); ch[d.co.A] = 1; if (d.retardant) ch[d.retardant.cle] = 3000;
  e.carbu = { dl: 4600, etape: 1500 };
}, [ind, v]);
const redessiner = async (p, v) => { const autre = v === 'Pax' ? 'ABE' : 'Pax'; await p.click(`#versions [data-version="${autre}"]`); await p.click(`#versions [data-version="${v}"]`); await p.waitForTimeout(80); };
const ouvrirCas = async (p, ind, v) => { await p.selectOption('#indicatif', ind); await p.click(`#versions [data-version="${v}"]`); await charger(p, ind, v); await redessiner(p, v); };
const chiffres = p => p.evaluate(() => { const c = window.__app.calcul().c; return [c.H35, c.H39, c.H43, c.H11, c.AK45, c.AK46].map(x => Math.round(x * 1e6) / 1e6); });
// résultat d'un toucher : titre de la fenêtre ouverte (ou rien) et charges de l'étape
const resultat = p => p.evaluate(() => {
  const f = document.querySelector('#fenetre'); const e = window.__app.etat();
  return { fenetre: f.hidden ? null : (f.querySelector('h2, .entete-f, #rg') || f).textContent.replace(/\s+/g, ' ').trim().slice(0, 60), charges: JSON.stringify(e.charges[e.version]) };
});
const fermer = async p => { for (let i = 0; i < 3; i++) { if (await p.locator('#fenetre').isHidden() && await p.locator('#menu').isHidden() && await p.locator('#feuille').isHidden()) return; await p.keyboard.press('Escape'); await p.waitForTimeout(120); } };
// une fenêtre (ou le menu, ou la feuille) tient dans la largeur ; boutons et cases ≥ 40 points
const tientEnLargeur = p => p.evaluate(() => {
  const f = [...document.querySelectorAll('#fenetre:not([hidden]), #menu:not([hidden]), #feuille:not([hidden])')][0];
  if (!f) return { aucune: true };
  const q = f.getBoundingClientRect();
  const deb = [...f.querySelectorAll('*')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.right > innerWidth + 0.5 || r.left < -0.5); }).map(x => x.id || String(x.className) || x.tagName).slice(0, 4);
  const petits = [...f.querySelectorAll('button, input, select')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(x).visibility !== 'hidden' && (r.height < 39.5 || r.width < 39.5); })
    .map(x => `${x.id || x.className || x.tagName} ${Math.round(x.getBoundingClientRect().width)}×${Math.round(x.getBoundingClientRect().height)}`).slice(0, 6);
  return { dedans: q.left >= -0.5 && q.right <= innerWidth + 0.5, interieur: f.scrollWidth <= f.clientWidth + 1, deb, petits };
});

(async () => {
  const debut = Date.now();
  const s = await demarrerServeur();
  const erreurs = [];
  // iPad de référence (WebKit, 1080 × 810)
  const bI = await webkit.launch();
  const cI = await bI.newContext({ ...IPAD, viewport: { width: 1080, height: 810 } }); await protegerNas(cI);
  const I = await cI.newPage(); I.on('pageerror', e => erreurs.push(`iPad : ${e.message}`));
  await I.goto(s.url); await I.waitForFunction(() => window.__app);
  verif('iPad : présentation iPad (pas de classe « tel », pas de bandeau téléphone)', await I.evaluate(() => [document.documentElement.classList.contains('tel'), !!document.querySelector('#bandeau-tel, #sec-vol-tel, #tel-vol')]), [false, false]);

  // v1.52 : un seul téléphone (--390, --412, --360) ou aucun (--reste : paysage et mission) ; sans option : tout
  const seul = process.argv.find(x => /^--(390|412|360|reste)$/.test(x));
  for (const ap of APPAREILS.filter(x => !seul || seul === `--${x.court}`)) {
    console.log(`\n— ${ap.nom}`);
    const b = await ap.moteur.launch();
    const ctx = await b.newContext(ap.ctx); await protegerNas(ctx);
    const p = await ctx.newPage(); p.on('pageerror', e => erreurs.push(`${ap.nom} : ${e.message}`));
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    const larg = ap.ctx.viewport.width;
    verif('présentation téléphone ; version ≥ 1.31 sur le badge', await p.evaluate(() => { const t = document.querySelector('#rev-titre').textContent.replace(/\s+/g, ' '), m = t.match(/^v1\.(\d+) · Rév\. 34$/); return [document.documentElement.classList.contains('tel'), !!m && Number(m[1]) >= 31]; }), [true, true]);
    if (CAPT && ap.court !== '412') await p.screenshot({ path: path.join(CAPT, `tel-${ap.court}-ouverture.png`) });
    // barre fixe : badge, étapes, poubelle, ☰ ; bandeau : 3 masses, % MAC D/L, % MAC ATT, enveloppe
    const barre = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(); const b = r('.bar');
      return { h: Math.round(b.height * 10) / 10, ligne: ['#rev-titre', '#btn-liste', '#et-prec', '#et-suiv', '#btn-corbeille', '#btn-menu'].every(x => { const q = r(x); return q.width > 0 && q.top < b.top + 50 && q.right <= innerWidth + 0.5; }),
        bandeau: [...document.querySelectorAll('#bandeau-tel .bt-m, #bandeau-tel .bt-mac, #bandeau-tel .bt-env')].length, cache: ['#vol-haut', '#equipage'].map(x => document.querySelector(x).closest('#tel-vol') !== null) }; });
    verif('barre du haut sur une ligne (badge, ‹ Étape ›, poubelle, ☰) ; bandeau de 6 cases ; ligne du vol et « Étape suivante » sur la page (v1.34)', [barre.ligne, barre.bandeau, barre.cache], [true, 6, [true, true]]);
    console.log(`    hauteur de la barre du haut : ${barre.h} points`);

    for (const [ind, v] of CAS) {
      await ouvrirCas(p, ind, v);
      const m = await p.evaluate(() => {
        const svg = document.querySelector('#cabine svg'), sv = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
        const hors = [...svg.querySelectorAll('rect, text, path, circle, line')].filter(x => { const r = x.getBoundingClientRect(); return r.width && (r.left < sv.left - 0.5 || r.right > sv.right + 0.5); }).length;
        const t = [...svg.querySelectorAll('text')].filter(x => x.textContent.trim()).map(x => { const r = x.getBoundingClientRect(), f = parseFloat(x.getAttribute('font-size')) * sv.width / vb.width; return { t: x.textContent, r: { l: r.left, r: r.right, h: r.top + 0.23 * f, b: r.bottom - 0.25 * f } }; });
        const sur = [];
        for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) { const a = t[i].r, c = t[j].r; if (Math.min(a.r, c.r) - Math.max(a.l, c.l) > 0.5 && Math.min(a.b, c.b) - Math.max(a.h, c.h) > 0.5) sur.push(`${t[i].t}/${t[j].t}`); }
        // zones de toucher des sièges, palettes, soutes (≥ 40 × 34 points) et taille des sièges dessinés
        const zones = [...svg.querySelectorAll('[data-k^="siege:"] > rect[fill="transparent"], [data-k^="palette:"] > rect, [data-k^="soute:"] > rect, [data-k^="rang:"].plus > rect[fill="transparent"]')] /* v1.34 : rang touché par son ⊕ (n° dans l'allée étroite : en plus) */.map(x => x.getBoundingClientRect());
        const s1 = svg.querySelector('[data-k^="siege:"] rect:not([fill="transparent"])'), ts = s1 ? s1.getBoundingClientRect() : null;
        return { tel: svg.classList.contains('cabine-tel'), vertical: vb.height > vb.width * 1.5, hors, sur: sur.slice(0, 4), petit: zones.filter(r => r.width < 39.5 || r.height < 33.5).length,
          siege: ts ? [Math.round(ts.width * 10) / 10, Math.round(ts.height * 10) / 10] : null, page: document.documentElement.scrollWidth <= document.documentElement.clientWidth };
      });
      vrai(`${ind} ${v} : avion vertical (nez en haut), rien hors du dessin, aucun texte sur un autre, zones de toucher ≥ 40 × 34, pas de défilement horizontal`,
        m.tel && m.vertical && !m.hors && !m.sur.length && !m.petit && m.page, JSON.stringify(m));
      if (ap.court === '390' && v === 'Pax' && ind === 'MILAN 79') console.log(`    siège dessiné : ${m.siege.join(' × ')} points`);
      await charger(I, ind, v); await I.selectOption('#indicatif', ind); await redessiner(I, v);
      verif(`${ind} ${v} : mêmes chiffres que l'iPad (ZFW, TOW, LDW, Masse de Base, % MAC D/L, ATT)`, await chiffres(p), await chiffres(I));
      const bandeau = await p.evaluate(() => [...document.querySelectorAll('#bandeau-tel .bt-m b, #bandeau-tel .bt-mac b')].map(x => x.textContent));
      const ipad = await I.evaluate(() => [...[...document.querySelectorAll('.gauge .pastille')].map(x => x.textContent.replace(' kg', '')), ...[...document.querySelectorAll('.mac span')].map(x => x.textContent)]);
      verif(`${ind} ${v} : bandeau du téléphone = barres et % MAC de l'iPad`, bandeau, ipad);
      if (CAPT && ap.court === '390' && ind === 'MILAN 79' && ['Pax', 'Fret', 'ABE'].includes(v)) await p.screenshot({ path: path.join(CAPT, `tel-390-page-${v}.png`), fullPage: true });
    }

    console.log('  barre fixe en défilant');
    await ouvrirCas(p, 'MILAN 79', 'Pax');
    await p.evaluate(() => window.scrollTo(0, 1600)); await p.waitForTimeout(150);
    verif('après défilement : barre en haut, bandeau collé juste dessous, visibles ; pas de défilement horizontal', await p.evaluate(() => { const b = document.querySelector('.bar').getBoundingClientRect(); return [scrollY > 1000, Math.round(b.top), Math.abs(document.querySelector('#bandeau-tel').getBoundingClientRect().top - b.bottom) <= 1, document.documentElement.scrollWidth <= innerWidth]; }), [true, 0, true, true]);
    await p.evaluate(() => window.scrollTo(0, 0));

    console.log('  toucher = même résultat que sur l\'iPad');
    for (const [ind, v] of [['MILAN 79', 'Pax'], ['MILAN 79', 'Fret'], ['MILAN 79', 'Combi'], ['MILAN 79', 'ABE'], ['MILAN 73', 'Pax']]) {
      const cles = await p.evaluate(() => [...new Set([...document.querySelectorAll('#cabine [data-k]')].map(x => x.dataset.k))]);
      await ouvrirCas(p, ind, v); await ouvrirCas(I, ind, v);
      const kT = await p.evaluate(() => [...new Set([...document.querySelectorAll('#cabine [data-k]')].map(x => x.dataset.k))].sort());
      const kI = await I.evaluate(() => [...new Set([...document.querySelectorAll('#cabine [data-k]')].map(x => x.dataset.k))].sort());
      verif(`${ind} ${v} : mêmes éléments touchables que sur l'iPad (${kI.length})`, kT, kI);
      const essais = kI.filter((k, i) => !k.startsWith('siege:') || /^siege:(0|5|10):[03]$/.test(k));
      const diff = [], larges = [];
      for (const k of essais) {
        const r = [];
        for (const q of [p, I]) {
          await ouvrirCas(q, ind, v);
          await q.locator(`#cabine [data-k="${k}"]`).first().click(); await q.waitForTimeout(150);
          r.push(await resultat(q));
          if (q === p && r[0].fenetre) { const t = await tientEnLargeur(p); if (!t.dedans || !t.interieur || t.deb.length || t.petits.length) larges.push(`${k} ${JSON.stringify(t)}`); }
          await fermer(q);
        }
        if (JSON.stringify(r[0]) !== JSON.stringify(r[1])) diff.push(`${k} : ${JSON.stringify(r[0])} / ${JSON.stringify(r[1])}`);
      }
      vrai(`${ind} ${v} : ${essais.length} touchers (rangs, sièges, JS, stewards, soutes, palettes…) : même fenêtre / même effet que sur l'iPad`, !diff.length, diff.slice(0, 3).join(' | '));
      vrai(`${ind} ${v} : chaque fenêtre ouverte tient en largeur, boutons ≥ 40 points`, !larges.length, larges.slice(0, 3).join(' | '));
      void cles;
    }

    console.log('  fenêtres');
    await ouvrirCas(p, 'MILAN 79', 'Pax');
    const fen = [];
    const essaiFen = async (nom, ouvrir) => { await ouvrir(); await p.waitForTimeout(200); const t = await tientEnLargeur(p); if (t.aucune || !t.dedans || !t.interieur || t.deb.length || t.petits.length) fen.push(`${nom} ${JSON.stringify(t)}`); return t; };
    await essaiFen('rang PAX', () => p.click('[data-k="rang:5"]'));
    if (CAPT && ap.court === '390') await p.screenshot({ path: path.join(CAPT, 'tel-390-fenetre-rang.png') });
    await essaiFen('rang CARGO + clavier', () => p.click('#rg [data-mode="cargo"]'));
    await essaiFen('Reproduire aux rangs (un rang choisi)', () => p.locator('#rg .ch').first().click());
    await fermer(p);
    await essaiFen('Poubelle', () => p.click('#btn-corbeille'));
    await essaiFen('confirmation de la Poubelle', () => p.click('#cb-charge'));
    await fermer(p);
    await essaiFen('liste des étapes', () => p.click('#btn-liste')); await fermer(p);
    await essaiFen('carburant (pavé numérique)', () => p.click('#v-dl')); await fermer(p);
    await essaiFen('max du jour', () => p.click('#v-tow')); await fermer(p);
    await essaiFen('menu ☰', () => p.click('#btn-menu'));
    if (CAPT && ap.court === '390') await p.screenshot({ path: path.join(CAPT, 'tel-390-menu.png') });
    await essaiFen('Charger Mission', () => p.click('#m-charger').then(async () => { if (await p.locator('#sv-oui').count()) await p.click('#sv-oui'); }));
    await fermer(p);
    await essaiFen('Sauvegarder… (Nouvelle Mission avec modifications)', async () => { await p.click('#btn-menu'); await p.click('#m-nouvelle'); });
    await fermer(p);
    await essaiFen('feuille de centrage (impression)', async () => { await p.click('#btn-menu'); await p.click('#btn-feuille'); await p.waitForSelector('#f-pages .page-a4', { timeout: 15000 }); });
    const pages = await p.evaluate(() => document.querySelectorAll('#f-pages .page-a4').length);
    await fermer(p);
    vrai('fenêtres (rang PAX / CARGO + clavier, Reproduire, Poubelle et confirmation, étapes, pavés, menu, Charger Mission, Sauvegarder, feuille) : dans la largeur, boutons ≥ 40', !fen.length, fen.join(' | '));
    verif('feuille de centrage depuis le menu du téléphone : 4 pages', pages, 4);

    console.log('  ligne du vol (sur la page, v1.34)');
    await p.evaluate(() => window.scrollTo(0, 0));
    const menu = await p.evaluate(() => ({ menu: !!document.querySelector('#menu #vol-haut, #btn-etape'), champs: ['#date', '#trajet', '#vol', '#equipage', '#date'].map(x => !!document.querySelector('#tel-vol ' + x)),
      clavier: ['#vol', '#date'].map(x => document.querySelector(x).getAttribute('inputmode')) }));
    verif('ligne du vol sur la page (date, terrains, n° de vol, équipage, « Étape suivante »), plus dans le menu ; clavier numérique pour n° et date', [menu.menu, menu.champs, menu.clavier], [false, [true, true, true, true, true], ['numeric', 'numeric']]);
    await p.fill('#trajet', ''); await p.locator('#trajet').pressSequentially('LFKBLFOE'); await p.fill('#vol', ''); await p.locator('#vol').pressSequentially('12');
    verif('saisie sur la page : enregistrée dans l\'étape (même mise en forme que sur iPad)', await p.evaluate(() => [window.__app.etat().trajet, window.__app.etat().vol]), ['LFKB-LFOE', '12']);
    verif('aucune erreur de page', erreurs.filter(e => e.startsWith(ap.nom)), []);
    await b.close();
  }

  console.log('\n— Téléphone tenu en paysage (844 × 390)');
  {
    const b = await webkit.launch(); const ctx = await b.newContext(TEL(844, 390, UA_IPHONE)); await protegerNas(ctx);
    const p = await ctx.newPage(); p.on('pageerror', e => erreurs.push(`paysage : ${e.message}`));
    await p.goto(s.url); await p.waitForFunction(() => window.__app);
    await ouvrirCas(p, 'MILAN 79', 'Pax');
    const r = await p.evaluate(() => ({ tel: document.documentElement.classList.contains('tel'), h: Math.round(document.querySelector('.bar').getBoundingClientRect().height), large: document.documentElement.scrollWidth <= innerWidth,
      coupe: [...document.querySelectorAll('.bar *, #tel-vol *, .card.vol *, #principal *')].filter(x => { const q = x.getBoundingClientRect(); return q.width && q.right > innerWidth + 0.5; }).length,
      bandeau: new Set([...document.querySelectorAll('#bandeau-tel > .bt-l > *')].map(x => Math.round(x.getBoundingClientRect().top))).size }));
    verif('paysage : présentation téléphone gardée, rien de coupé, pas de défilement horizontal, bandeau sur une ligne', [r.tel, r.large, r.coupe, r.bandeau], [true, true, 0, 1]);
    console.log(`    hauteur du bloc fixe en paysage : ${r.h} points sur 390`);
    if (CAPT) await p.screenshot({ path: path.join(CAPT, 'tel-paysage-844.png') });
    await b.close();
  }

  console.log('\n— Mission iPad ⇄ téléphone (faux NAS)');
  {
    const b = await webkit.launch();
    const appareil = async (ip, tri, options) => {
      const ctx = await nouvelIpad(b, s, ip, options); const p = await ctx.newPage();
      p.on('pageerror', e => erreurs.push(`${ip} : ${e.message}`));
      await p.goto(s.url); await p.waitForFunction(() => window.__app);
      await p.evaluate(([t, m]) => localStorage.setItem('centrage-dash8.synchro', JSON.stringify({ tri: t, mdp: m })), [tri, MDP_TEST]);
      await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); });
      return p;
    };
    const X = await appareil('ipad-x', 'ABC', { viewport: { width: 1080, height: 810 } });
    const Y = await appareil('tel-y', 'XYZ', TEL(390, 844, UA_IPHONE));
    verif('iPad simulé en présentation iPad, téléphone simulé en présentation téléphone', [await X.evaluate(() => document.documentElement.classList.contains('tel')), await Y.evaluate(() => document.documentElement.classList.contains('tel'))], [false, true]);
    const menu = async p => { if (await p.locator('#menu').isHidden()) { await p.click('#btn-menu'); await p.waitForTimeout(200); } };
    const nouvelle = async (p, fdm) => { await menu(p); await p.click('#m-nouvelle'); if (await p.locator('#sv-oui').count()) await p.click('#sv-oui'); await p.locator('#nm-fdm').pressSequentially(fdm); await p.click('#nm-ok'); await p.waitForTimeout(150); };
    const exporter = async p => { await menu(p); await p.click('#m-exporter'); await p.waitForFunction(() => /exportée/.test(document.querySelector('#toast').textContent) && !document.querySelector('#m-exporter').disabled, null, { timeout: 8000 }); await p.click('#m-fermer'); };
    const importer = async p => { await menu(p); await p.evaluate(() => { document.querySelector('#toast').textContent = ''; }); await p.click('#m-importer');
      await p.waitForFunction(() => /importée/.test(document.querySelector('#toast').textContent) || document.querySelector('#cf-oui'), null, { timeout: 8000 });
      if (await p.locator('#cf-oui').count()) { await p.click('#cf-oui'); await p.waitForFunction(() => /importée/.test(document.querySelector('#toast').textContent), null, { timeout: 8000 }); }
      if (await p.locator('#menu').isVisible()) await p.click('#m-fermer'); };
    const contenu = p => p.evaluate(() => { const e = window.__app.etat(); return JSON.stringify([e.indicatif, e.version, e.charges[e.version], e.bagages?.[e.version] || {}, e.sieges?.[e.version] || {}, e.carbu, e.maxJour?.[e.version] || {}]); });
    await nouvelle(X, '0412031');
    await ouvrirCas(X, 'MILAN 79', 'Pax'); await X.click('[data-k="siege:2:0"]'); await X.waitForTimeout(100);
    await exporter(X);
    await nouvelle(Y, '0412031'); await importer(Y);
    verif('mission faite sur iPad, exportée, importée sur le téléphone : identique (avion, version, charges, sièges, carburant)', await contenu(Y), await contenu(X));
    verif('même calcul sur le téléphone', await chiffres(Y), await chiffres(X));
    await Y.click('[data-k="siege:6:3"]'); await Y.waitForTimeout(100); await Y.click('[data-k="soute:cpt3"]'); await Y.waitForTimeout(150);
    await Y.locator('#fenetre .kp button', { hasText: /^C$/ }).first().click().catch(() => {});
    for (const t of ['8', '0', '0']) await Y.locator('#fenetre .kp button', { hasText: new RegExp(`^${t}$`) }).first().click();
    await Y.locator('#fenetre .actions .ok, #fenetre #pv-ok').first().click(); await Y.waitForTimeout(150);
    await exporter(Y);
    await importer(X);
    verif('modifiée sur le téléphone, exportée, importée sur l\'iPad : identique', await contenu(X), await contenu(Y));
    vrai('la modification du téléphone est bien arrivée (CPT 3 à 800 kg)', JSON.parse(await contenu(X))[2].O101 === 800, await contenu(X));
    vrai('aucun appel au vrai NAS : tout passe par le faux NAS', s.etat.appelsNas > 0 && s.etat.nas !== undefined);
    await b.close();
  }

  verif('aucune erreur de page', erreurs, []);
  await bI.close(); s.srv.close();
  console.log(`\n${n - ko}/${n} vérifications réussies.  (${Math.round((Date.now() - debut) / 1000)} s)`);
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
