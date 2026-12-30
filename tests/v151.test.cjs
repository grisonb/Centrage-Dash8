// v1.51 : bande invisible en haut (C185), un seul « Étape suivante » (C186), Nom Mission et N° FDM dans la barre (C187).
// Données inventées ; rien ne part sur Internet. Lancer : outils/nodew.sh tests/v151.test.cjs [--captures]
const fs = require('node:fs'), path = require('node:path');
const { webkit, IPAD, RACINE } = require('./commun.cjs');
const { fiche } = require('./faux-suivi.cjs');
const PW = process.env.PW_CHEMIN || path.join(process.env.LOCALAPPDATA || '', 'Temp', 'npf-webkit', 'node_modules', 'playwright');
const { chromium } = require(fs.existsSync(PW) ? PW : 'playwright');
const CAPT = process.argv.includes('--captures') ? path.join(RACINE, 'donnees-privees', 'captures-c187') : null; if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const SITE = 'https://grisonb.github.io', W = SITE + '/Centrage-Dash8/', FAUSSE = SITE + '/essai/fiche.html';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
let n = 0, ko = 0, dehors = 0; const erreurs = [], AN = new Date().getFullYear();
const verif = (nom, o, a) => { n++; const ok = JSON.stringify(o) === JSON.stringify(a); if (!ok) ko++; console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(o)}${ok ? '' : `  (attendu ${JSON.stringify(a)})`}`); };
async function ouvrir(b, options, integre) {
  const c = await b.newContext({ locale: 'fr-FR', ...options, serviceWorkers: 'block' });
  await c.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.href === FAUSSE) return r.fulfill({ contentType: TYPES['.html'], body: `<!DOCTYPE html><meta name=viewport content="width=device-width"><style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style><iframe id=wb></iframe><script>window.recus=[];addEventListener('message',e=>recus.push(e.data));document.getElementById('wb').src='${W}?integre=fiche'</script>` });
    const f = path.join(RACINE, u.pathname.replace(/^\/Centrage-Dash8\//, '') || 'index.html');
    if (u.href.startsWith(W) && !/donnees-privees|\.git/.test(f) && fs.existsSync(f)) return r.fulfill({ contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: lire(f) });
    dehors += /synology/.test(u.hostname) && u.searchParams.get('action') !== 'revision' ? 1 : 0; return r.abort();
  });
  const p = await c.newPage(); p.setDefaultTimeout(30000); p.on('pageerror', e => erreurs.push(e.message));
  await p.goto(integre ? FAUSSE : W);
  const w = integre ? await (await p.waitForSelector('#wb')).contentFrame() : p.mainFrame(); await w.waitForFunction(() => window.__app);
  return { c, p, w, photo: nom => CAPT && p.screenshot({ path: path.join(CAPT, nom + '.png') }) };
}
/** Quatre pages à la fois au plus. */
async function parQuatre(taches) { const t = [...taches]; await Promise.all([1, 2, 3, 4].map(async () => { while (t.length) await t.shift()(); })); }
const cache = new Map(), lire = f => cache.get(f) || (cache.set(f, fs.readFileSync(f)), cache.get(f));
const mission = w => w.evaluate(() => { const l = JSON.parse(localStorage['centrage-dash8.missions'] || '[]'), m = l.find(x => x.id === window.__app.etat().mission) || (l.length === 1 ? l[0] : {}); return [m.nom || '', m.fdm || '']; });
const cases = w => w.evaluate(() => ['#h-mission', '#h-fdm', '#m-mission', '#m-fdm'].map(s => document.querySelector(s).value));
/** Place des éléments de la barre : sur combien de lignes, chevauchement, débordement, texte coupé. */
const barre = w => w.evaluate(() => {
  const vus = ['#rev-titre', '#date', '#trajet', '#vol', '#equipage', '#h-mission', '#h-fdm', '#et-prec', '#btn-liste', '#et-suiv', '#btn-corbeille', '#btn-fiche', '#btn-menu']
    .map(s => document.querySelector(s)).filter(x => x && x.closest('.bar') && x.getBoundingClientRect().width).map(x => ({ id: x.id, r: x.getBoundingClientRect(), coupe: x.id !== 'btn-menu' && x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline' }));
  const centre = x => x.r.top + x.r.height / 2, lignes = [];
  for (const x of vus) { const l = lignes.find(t => Math.abs(centre(t[0]) - centre(x)) < 8); if (l) l.push(x); else lignes.push([x]); }
  const touche = lignes.some(l => l.sort((a, b) => a.r.left - b.r.left).some((x, i) => i && x.r.left < l[i - 1].r.right - 0.5));
  lignes.sort((a, b) => centre(a[0]) - centre(b[0]));
  return { lignes: lignes.map(l => l.map(x => x.id).join(' ')), touche, dehors: vus.some(x => x.r.left < 0 || x.r.right > innerWidth + 0.5), coupe: vus.filter(x => x.coupe).map(x => x.id), defile: document.documentElement.scrollWidth > innerWidth, l: Math.round(document.querySelector('#h-mission').getBoundingClientRect().width) };
});
const LIGNE = 'date trajet vol equipage h-mission h-fdm et-prec btn-liste et-suiv btn-corbeille';
async function remplir(w, nom = 'Mission du 30/12') {
  for (const [s, v] of [['#date', '301226'], ['#trajet', 'LFTHLFKB'], ['#vol', '88'], ['#equipage', 'ABCDEFGHIJKL']]) { await w.fill(s, v); await w.locator(s).blur(); }
  await w.fill('#h-mission', nom); await w.locator('#h-mission').blur();
}

async function saisies(b) {
  const o = await ouvrir(b, { ...IPAD, viewport: { width: 1080, height: 786 } }), { p, w } = o;
  // C185
  verif('bande : fixe, en haut, toute la largeur, 12 px, invisible, couleur de la barre', await w.evaluate(() => { const x = document.querySelector('#bande-haut'), s = getComputedStyle(x), r = x.getBoundingClientRect(); return [s.position, r.top, r.left, r.width === innerWidth, r.height, s.webkitBackgroundClip || s.backgroundClip, s.pointerEvents, s.backgroundColor === getComputedStyle(document.querySelector('.bar')).backgroundColor, x.textContent]; }), ['fixed', 0, 0, true, 12, 'text', 'none', true, '']);
  verif('bande : aucun pixel changé en haut', await (async () => { const z = { clip: { x: 0, y: 0, width: 1080, height: 48 } }, a = await p.screenshot(z); await w.evaluate(() => { document.querySelector('#bande-haut').style.display = 'none'; }); const c = await p.screenshot(z); await w.evaluate(() => { document.querySelector('#bande-haut').style.display = ''; }); return a.equals(c); })(), true);
  verif('bande : les touchers passent dessous (barre, puis voile)', await w.evaluate(() => { const a = document.elementFromPoint(innerWidth / 2, 4).className; document.querySelector('#btn-liste').click(); const c = document.elementFromPoint(innerWidth / 2, 4).id; return [a, c]; }), ['bar', 'voile']);
  await p.mouse.click(20, 4); verif('toucher à 4 points du haut : ferme la fenêtre par son voile', await w.locator('#fenetre').isHidden(), true);
  await p.tap('#btn-menu', { position: { x: 20, y: 1 } }); verif('☰ touché par son bord du haut : menu ouvert', await w.locator('#menu').isVisible(), true); await w.click('#m-fermer');
  const remonte = f => w.evaluate(async t => { let k = 0; const v = window.scrollTo; window.scrollTo = (...a) => { if (a[0] === 0 && a[1] === 0) k++; v.apply(window, a); }; const q = s => document.querySelector(s); if (t === 'fenetre') { q('#btn-liste').click(); q('#l-f').click(); } else if (t === 'menu') { q('#btn-menu').click(); q('#m-fermer').click(); } else { q('#vol').focus(); q('#vol').blur(); await new Promise(r => setTimeout(r, 450)); } window.scrollTo = v; return k > 0; }, f);
  verif('page remise en haut après une fenêtre, le menu, le clavier', [await remonte('fenetre'), await remonte('menu'), await remonte('clavier')], [true, true, true]);
  // C187
  await w.fill('#h-mission', ''); await w.locator('#h-mission').blur();
  verif('vides : textes en gris', await w.evaluate(() => ['#h-mission', '#h-fdm'].map(s => { const x = document.querySelector(s); return [x.value, x.placeholder]; })), [['', 'Nom Mission'], ['', 'N° FDM']]);
  await remplir(w, 'Feux Corse'); verif('nom tapé dans la barre : enregistré, le même dans le menu', [await mission(w), await cases(w)], [['Feux Corse', ''], ['Feux Corse', '', 'Feux Corse', '']]);
  await w.click('#h-fdm'); await p.keyboard.type('23'); await p.keyboard.press('Enter');
  verif('23 donne 023/année, le même dans le menu', [await mission(w), (await cases(w))[1], (await cases(w))[3], await w.evaluate(() => window.__app.etat().fdm)], [['Feux Corse', `023/${AN}`], `023/${AN}`, `023/${AN}`, `023/${AN}`]);
  await w.fill('#h-fdm', '0232025'); await w.locator('#h-fdm').blur(); verif('année modifiable', (await mission(w))[1], '023/2025');
  await w.fill('#h-fdm', 'Corse'); await w.locator('#h-fdm').blur();
  const rouge = () => w.evaluate(() => { const x = document.querySelector('#h-fdm'); return [x.value, x.classList.contains('faux'), getComputedStyle(x).borderTopColor]; });
  verif('sans « / » : refusé, case en rouge, rien d\'enregistré', [await rouge(), await mission(w), /doit contenir/.test(await w.evaluate(() => document.body.textContent))], [['Corse', true, 'rgb(196, 22, 28)'], ['Feux Corse', '023/2025'], true]);
  await o.photo('ipad-fdm-refuse');
  await w.fill('#h-fdm', '24'); await w.locator('#h-fdm').blur(); verif('corrigé : plus de rouge, enregistré', [(await rouge()).slice(0, 2), (await mission(w))[1]], [[`024/${AN}`, false], `024/${AN}`]);
  await w.click('#btn-menu'); await w.fill('#m-mission', 'Nom du menu'); await w.locator('#m-mission').blur(); await w.fill('#m-fdm', '31'); await w.locator('#m-fdm').blur(); await w.click('#m-fermer');
  verif('changés dans le menu : les mêmes dans la barre', (await cases(w)).slice(0, 2), ['Nom du menu', `031/${AN}`]);
  await w.focus('#h-mission'); await w.fill('#h-mission', 'Tapé puis menu'); await w.evaluate(() => document.querySelector('#btn-menu').click());
  verif('menu ouvert pendant la saisie : saisie prise en compte', [await w.inputValue('#m-mission'), (await mission(w))[0]], ['Tapé puis menu', 'Tapé puis menu']); await w.click('#m-fermer');
  // C186
  verif('plus de « Étape suivante » dans la barre', await w.evaluate(() => [!!document.querySelector('#btn-etape'), /suivante/.test(document.querySelector('.bar').textContent)]), [false, false]);
  await w.click('#btn-liste'); await o.photo('ipad-fenetre-etapes');
  verif('fenêtre : « Étape suivante », bleu de « Insérer », fond bleu pastel', await w.evaluate(() => { const b = document.querySelector('#l-n'), s = getComputedStyle(b), i = document.querySelector('.inserer'); return [b.textContent, s.color === getComputedStyle(i).color, s.color, s.backgroundColor]; }), ['Étape suivante', true, 'rgb(11, 79, 138)', 'rgb(219, 234, 254)']);
  await w.click('#l-n'); verif('question : Oui / Non / Annuler', await w.$$eval('#fenetre button', t => t.map(x => (x.querySelector('b') || x).textContent)), ['Oui, copier', 'Non, cabine vide', 'Annuler']);
  const nb = () => w.evaluate(() => [document.querySelector('#btn-liste').textContent.replace(/\s+/g, ''), window.__app.etat().charges.Pax?.CPT]);
  const avant = await nb(); await w.click('#et-annuler'); verif('Annuler : rien ne change', await nb(), avant);
  await w.fill('#vol', ''); await w.type('#vol', '88'); await w.click('#btn-liste'); verif('n° de vol tapé puis « Étape n/N » : ouvre dès le premier toucher', await w.locator('#l-n').isVisible(), true); await w.click('#l-f');
  await w.click('#btn-liste'); await w.click('#l-n'); await w.click('#et-oui'); const deux = await w.evaluate(() => { const e = window.__app.etat(); return [e.trajet, e.vol]; });
  verif('Oui : étape ajoutée, départ = arrivée d\'avant ; mission et FDM toujours affichés', [deux, (await cases(w)).slice(0, 2)], [['LFKB-', '89'], ['Tapé puis menu', `031/${AN}`]]);
  await o.c.close();
}
async function places(b, bc) {
  await parQuatre([['ipad', 1080, 786], ['ipad', 1180, 820], ['pc', 1366, 768], ['pc', 1920, 1080]].flatMap(([ec, width, height]) => [false, true].map(integre => async () => {
    const nom = `${ec} ${width}${integre ? ' dans la Fiche' : ''}`, o = await ouvrir(ec === 'pc' ? bc : b, ec === 'pc' ? { viewport: { width, height } } : { ...IPAD, viewport: { width, height } }, integre);
    await remplir(o.w); if (!integre) { await o.w.fill('#h-fdm', '23'); await o.w.locator('#h-fdm').blur(); } else await integrer(o);
    await o.photo(nom.replace(/ /g, '-'));
    const r = await barre(o.w); verif(`${nom} : une seule ligne, rien de coupé ni qui se touche (nom : ${r.l} px)`, [r.lignes, r.touche, r.dehors, r.coupe, r.defile, r.l >= 115], [[integre ? LIGNE + ' btn-fiche btn-menu' : 'rev-titre ' + LIGNE + ' btn-menu'], false, false, [], false, true]);
    await o.c.close();
  })));
  await parQuatre([320, 360, 375, 390, 430].flatMap(width => [false, true].map(integre => async () => {
    const nom = `tel ${width}${integre ? ' dans la Fiche' : ''}`, o = await ouvrir(b, { ...IPAD, viewport: { width, height: 700 }, isMobile: true, hasTouch: true }, integre);
    await remplir(o.w); if (integre) await integrer(o); else { await o.w.fill('#h-fdm', '23'); await o.w.locator('#h-fdm').blur(); }
    await o.w.evaluate(() => window.scrollTo(0, 0)); await o.photo(nom.replace(/ /g, '-'));
    const r = await barre(o.w); verif(`${nom} : 2 lignes propres`, [r.lignes, r.touche, r.dehors, r.coupe, r.defile], [[integre ? 'et-prec btn-liste et-suiv btn-corbeille btn-fiche btn-menu' : 'rev-titre et-prec btn-liste et-suiv btn-corbeille btn-menu', 'h-mission h-fdm'], false, false, [], false]);
    const d = await o.w.evaluate(async () => { document.querySelector('#centrage').scrollIntoView(); await new Promise(r => setTimeout(r, 150)); const y = scrollY; document.querySelector('#btn-liste').click(); document.querySelector('#l-f').click(); await new Promise(r => setTimeout(r, 400)); const b = document.querySelector('.bar').getBoundingClientRect(), t = document.querySelector('#bandeau-tel').getBoundingClientRect(); return [y > 100, scrollY === y, Math.abs(t.top - b.bottom) < 1.5]; });
    if (width === 390) verif(`${nom} : fermer une fenêtre ne remonte pas la page ; bandeau collé sous la barre`, d, [true, true, true]);
    await o.c.close();
  })));
}
async function integrer({ p, w }) {
  await p.evaluate(f => document.getElementById('wb').contentWindow.postMessage({ app: 'fiche', v: 1, type: 'etapes', fdm: '023/2026', ouvrirId: null, fiches: [f] }, '*'),
    fiche('f1', 1, 'LFAA', 'LFAB', { fdm: '023/2026', avion: 'M75', config: 'Pax', psc: '', refuelling: false, fuelTOAffiche: 4900, etapeFuelAffiche: 1000, fuelLdgAffiche: 3800, equipage: 'ABC/DEF/GHI/JKL' }));
  await w.click('#sv-oui'); await w.waitForFunction(() => document.querySelector('#fenetre').hidden); await w.waitForTimeout(80);
}
async function dansFiche(b) {
  const o = await ouvrir(b, { ...IPAD, viewport: { width: 1080, height: 786 } }, true), { p, w } = o; await integrer(o);
  verif('dans la Fiche : FDM affiché, pas modifiable (barre et menu) ; bande absente', [(await cases(w))[1], await w.evaluate(() => ['#h-fdm', '#m-fdm'].map(s => document.querySelector(s).readOnly)), await w.locator('#bande-haut').isHidden()], ['023/2026', [true, true], true]);
  await w.click('#h-fdm'); await p.keyboard.type('99'); await p.keyboard.press('Enter'); verif('dans la Fiche : taper dans le FDM ne change rien', [(await cases(w))[1], (await mission(w))[1]], ['023/2026', '023/2026']);
  await w.focus('#h-mission'); await w.fill('#h-mission', 'Nom en cours'); await w.click('#btn-fiche'); await p.waitForFunction(() => window.recus.some(r => r.type === 'fermer'));
  verif('dans la Fiche : nom tapé puis « Fiche » : enregistré', (await mission(w))[0], 'Nom en cours');
  await o.c.close();
}
(async () => {
  const [b, bc] = await Promise.all([webkit.launch(), chromium.launch()]);
  await Promise.all([saisies(b), dansFiche(b)]); await places(b, bc);
  verif('aucune erreur ; aucun appel au NAS', [erreurs, dehors], [[], 0]);
  console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
