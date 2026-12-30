// v1.45 : mode intégré (C179) : fausse page Fiche, à l'adresse du site servie ICI (rien ne part sur Internet) ;
// glissement du doigt sur téléphone (C177). Données inventées. Lancer : outils/nodew.sh tests/v145.test.cjs [--captures]
const fs = require('node:fs'), path = require('node:path');
const { webkit, IPAD, RACINE } = require('./commun.cjs');
const { fiche } = require('./faux-suivi.cjs');
const PW = process.env.PW_CHEMIN || path.join(process.env.LOCALAPPDATA || '', 'Temp', 'npf-webkit', 'node_modules', 'playwright');
const { chromium } = require(fs.existsSync(PW) ? PW : 'playwright');
const CAPT = process.argv.includes('--captures') ? path.join(RACINE, 'donnees-privees', 'captures-c180') : null;
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const SITE = 'https://grisonb.github.io', FAUSSE = SITE + '/essai/fiche.html', AUTRE = 'https://autre.example/page.html';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const VERSION = /VERSION = '([\d.]+)'/.exec(fs.readFileSync(path.join(RACINE, 'sw.js'), 'utf8'))[1];
const PAGE = `<!DOCTYPE html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}#b{display:none}</style>
<iframe id=wb></iframe><iframe id=b srcdoc="<p>autre fenêtre"></iframe><script>window.recus=[];addEventListener('message',e=>recus.push({o:e.origin,...e.data}));
window.dire=m=>document.getElementById('wb').contentWindow.postMessage(m,'*');document.getElementById('wb').src='${SITE}/Centrage-Dash8/?integre=fiche';</script>`;
let n = 0, ko = 0, interdits = 0; const erreurs = [];
const verif = (nom, o, a) => { n++; const ok = JSON.stringify(o) === JSON.stringify(a); if (!ok) ko++; console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(o)}${ok ? '' : `  (attendu ${JSON.stringify(a)})`}`); };
async function contexte(b, options) {
  const c = await b.newContext({ ...options, serviceWorkers: 'block' });
  await c.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.href === FAUSSE || u.href === AUTRE) return route.fulfill({ contentType: TYPES['.html'], body: PAGE });
    const p = u.pathname.replace(/^\/Centrage-Dash8\//, ''), f = path.normalize(path.join(RACINE, p || 'index.html'));
    if (u.origin === SITE && u.pathname.startsWith('/Centrage-Dash8/') && f.startsWith(RACINE) && !/donnees-privees|\.git/.test(f) && fs.existsSync(f)) return route.fulfill({ contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    if (/synology/.test(u.hostname) && u.searchParams.get('action') !== 'revision') interdits++; // v1.52 : n° de rév. des masses, lecture publique
    return route.abort();
  });
  return c;
}
const F = (i, x = {}) => fiche('f' + i, i, 'LFA' + 'ABCDE'[i - 1], 'LFA' + 'BCDEF'[i - 1], { fdm: '023/2026', avion: 'M75', config: 'Pax', psc: '', refuelling: false, fuelTOAffiche: 5000 - i * 100, etapeFuelAffiche: 1000, fuelLdgAffiche: 3900 - i * 100, equipage: 'ABC/DEF/GHI/JKL', ...x });
async function ouvrir(b, options, url = FAUSSE) {
  const c = await contexte(b, options), p = await c.newPage(); p.on('pageerror', e => erreurs.push(e.message)); p.setDefaultTimeout(8000);
  await p.goto(url); const w = await (await p.waitForSelector('#wb')).contentFrame(); await w.waitForFunction(() => window.__app);
  const o = { c, p, w };
  o.dire = m => p.evaluate(x => window.dire(x), m);
  o.recus = () => p.evaluate(() => window.recus.map(({ o, app, v, ...r }) => r));
  o.attendre = (type, nb = 1) => p.waitForFunction(([t, k]) => window.recus.filter(r => r.type === t).length >= k, [type, nb], { timeout: 6000 });
  o.etapes = (fiches, ouvrirId = null, plus = {}) => o.dire({ app: 'fiche', v: 1, type: 'etapes', fdm: '023/2026', ouvrirId, fiches, ...plus });
  o.importer = async () => { await w.waitForSelector('#sv-oui'); const t = (await w.textContent('#sv-tete')).replace(/\s/g, ' '); await w.click('#sv-oui'); await w.waitForFunction(() => document.querySelector('#fenetre').hidden); await w.waitForTimeout(80); return t; };
  o.ou = () => w.evaluate(() => { const e = window.__app.etat(); return [e.vol, e.trajet, document.querySelector('#btn-liste').textContent.replace(/\s+/g, '')]; });
  o.stock = () => w.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
  o.photo = nom => CAPT && p.screenshot({ path: path.join(CAPT, nom + '.png') });
  return o;
}
const TEL = { viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'fr-FR', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1' };
const IP = { ...IPAD, viewport: { width: 1080, height: 786 } };

async function echanges(b, nom) {
  const o = await ouvrir(b, IP), { w } = o; await o.attendre('pret');
  verif(`${nom} : pret au chargement`, await o.recus(), [{ type: 'pret', version: VERSION }]);
  verif(`${nom} : origine et forme des messages`, await o.p.evaluate(() => window.recus.map(r => [r.o, r.app, r.v])[0]), [SITE, 'wb', 1]);
  await o.dire({ app: 'fiche', v: 1, type: 'ouvrir' }); await o.attendre('pret', 2); verif(`${nom} : pret en réponse à ouvrir`, (await o.recus()).length, 2);
  await o.etapes([F(1), F(2), F(3)], 'f2'); await o.attendre('recu');
  verif(`${nom} : recu`, (await o.recus()).at(-1), { type: 'recu', fdm: '023/2026', nb: 3 });
  await w.waitForSelector('#sv-oui'); await o.photo(nom + '-resume'); await o.importer();
  verif(`${nom} : mission créée, étape demandée ouverte`, [await o.ou(), await w.evaluate(() => window.__app.etat().fdm)], [[F(2).vol || (await o.ou())[0], 'LFAB-LFAC', 'Étape2/3'], '023/2026']);
  await o.photo(nom + '-ipad');
  verif(`${nom} : barre réduite, page sans défilement`, await w.evaluate(() => [[...document.querySelectorAll('.bar > *')].slice(-3).map(x => x.id).join(), document.querySelector('#btn-fiche').textContent, ['#bande-haut', '.bar .t'].map(s => getComputedStyle(document.querySelector(s)).display), document.documentElement.scrollHeight <= innerHeight, document.documentElement.scrollWidth <= innerWidth]), ['btn-corbeille,btn-fiche,btn-menu', 'Fiche', ['none', 'none'], true, true]);
  verif(`${nom} : bouton Fiche : jaune gras sur bleu foncé, forme et hauteur de la poubelle`, await w.evaluate(() => { const f = document.querySelector('#btn-fiche'), c = document.querySelector('#btn-corbeille'), s = getComputedStyle(f), r = f.getBoundingClientRect(), q = c.getBoundingClientRect(); return [s.color, s.backgroundColor, s.fontWeight, s.borderRadius === getComputedStyle(c).borderRadius, r.height === q.height && r.top === q.top]; }), ['rgb(242, 201, 76)', 'rgb(11, 42, 138)', '800', true, true]);
  await o.etapes([F(1), F(2), F(3)]); await o.attendre('recu', 2); await w.waitForFunction(() => /1\s*\/\s*3/.test(document.querySelector('#btn-liste').textContent));
  verif(`${nom} : rien de nouveau : aucun résumé, étape 1 sans ouvrirId`, [await w.locator('#fenetre').isHidden(), (await o.ou())[2]], [true, 'Étape1/3']);
  // valeur tapée à la main (carburant au décollage 4 700), l'autre suit
  await w.click('button.v[data-champ="dl"]'); for (const k of '4700') await w.click(`#fenetre [data-t="${k}"], #fenetre button:text-is("${k}")`);
  await w.click('#fenetre button:text-is("OK"), #fenetre .ok');
  const carbu = () => w.evaluate(() => { const e = window.__app.etat().carbu; return [e.dl, e.etape]; }); const tapee = await carbu();
  await o.etapes([F(1, { fuelTOAffiche: 4800, etapeFuelAffiche: 1200, fuelLdgAffiche: 3600 }), F(2), F(3)], 'f1'); await o.importer();
  verif(`${nom} : valeur tapée jamais remplacée, valeur non retouchée suit`, [tapee, await carbu()], [[4700, 1000], [4700, 1200]]);
  await o.etapes([F(1, { fuelTOAffiche: 4800, etapeFuelAffiche: 1200, fuelLdgAffiche: 3600 }), F(2)], 'f1'); await o.attendre('recu', 4); await w.waitForFunction(() => /plus dans Suivi/.test(document.body.textContent)); await o.photo(nom + '-supprimee');
  verif(`${nom} : étape supprimée dans Suivi : signalée, gardée`, [/LFAC-LFAD.{0,30}plus dans Suivi, gardée ici/.test(await w.evaluate(() => document.body.textContent)), (await o.ou())[2]], [true, 'Étape1/3']);
  // « Fiche » : saisie en cours validée, mission enregistrée AVANT fermer
  const fini = () => w.evaluate(() => { const l = JSON.parse(localStorage['centrage-dash8.missions']).find(m => m.fdm === '023/2026'), s = JSON.parse(localStorage['centrage-dash8.sauvegardes'])[l.id]; return [s.etapes.length, s.etapes.some(e => e.carbu.dl === 4700), s.etapes.map(e => e.equipage).includes('ZZZ/YYY')]; });
  verif(`${nom} : avant : pas encore dans la sauvegarde`, (await fini())[1], false);
  await w.fill('#equipage', 'ZZZ/YYY'); await o.p.evaluate(() => { window.au = null; addEventListener('message', e => { if (/ferme/.test(e.data.type)) window.au = localStorage['centrage-dash8.sauvegardes'].includes('ZZZ/YYY'); }); });
  await w.click('#btn-fiche'); await o.attendre('fermer');
  verif(`${nom} : « Fiche » : enregistré puis fermer`, [await fini(), await o.p.evaluate(() => window.au), (await o.recus()).filter(r => /ferm/.test(r.type))], [[3, true, true], true, [{ type: 'fermer', id: 'f1' }]]);
  await o.etapes([F(1, { fuelTOAffiche: 4800, etapeFuelAffiche: 1300, fuelLdgAffiche: 3500 }), F(2), F(3)], 'f1'); await w.waitForSelector('#sv-oui');
  await o.dire({ app: 'fiche', v: 1, type: 'demande-fermeture' }); await o.attendre('ferme-ok');
  verif(`${nom} : demande-fermeture pendant le résumé : ferme-ok, rien d'importé`, [(await o.recus()).at(-1), await carbu(), await w.locator('#fenetre').isHidden()], [{ type: 'ferme-ok' }, [4700, 1200], true]);
  // ---- messages refusés
  await w.waitForTimeout(150); const avant = await o.stock(), nb = (await o.recus()).length, bon = { app: 'fiche', v: 1, type: 'etapes', fdm: '099/2026', ouvrirId: null, fiches: [F(1, { fdm: '099/2026' })] };
  await o.p.evaluate(m => { const f = document.querySelector('#b').contentWindow; f.eval(`parent.document.getElementById('wb').contentWindow.postMessage(${JSON.stringify(m)}, '*')`); }, bon);
  await w.evaluate(m => window.postMessage(m, '*'), bon);
  for (const m of [null, 'x', 3, {}, { ...bon, app: 'npf' }, { ...bon, app: undefined }, { ...bon, v: undefined }, { ...bon, v: '1' }, { ...bon, type: 'inconnu' }, { ...bon, type: 'constructor' }]) await o.dire(m);
  await w.waitForTimeout(350); verif(`${nom} : autre fenêtre, app / v / type inconnus : ignorés`, [await o.stock() === avant, (await o.recus()).length - nb], [true, 0]);
  await o.dire({ ...bon, v: 2 }); await o.attendre('erreur'); await o.photo(nom + '-v2');
  verif(`${nom} : v 2 : message de mise à jour, rien de modifié`, [/Mettez à jour Weight & Balance/.test(await w.evaluate(() => document.body.textContent)), await o.stock() === avant, (await o.recus()).at(-1).message], [true, true, 'Mettez à jour Weight & Balance']);
  await o.dire({ ...bon, fdm: 'abc' }); await o.attendre('erreur', 2); await o.dire({ ...bon, fiches: 'x' }); await o.attendre('erreur', 3);
  verif(`${nom} : FDM incorrecte, aucune fiche : erreur, rien de modifié`, await o.stock() === avant, true);
  // autre FDM puis retour : la mission existante est rouverte, pas recréée
  await o.dire(bon); await o.importer(); await o.etapes([F(1, { fuelTOAffiche: 4800, etapeFuelAffiche: 1200, fuelLdgAffiche: 3600 }), F(2), F(3)], 'f3'); await w.waitForFunction(() => /3\s*\/\s*3/.test(document.querySelector('#btn-liste').textContent));
  verif(`${nom} : FDM déjà là : rouverte, pas recréée`, await w.evaluate(() => JSON.parse(localStorage['centrage-dash8.missions']).filter(m => m.fdm === '023/2026').length), 1);
  await w.click('#btn-menu'); verif(`${nom} : menu : Exporter, Importer là, Importer depuis Suivi retiré`, await w.$$eval('#m-exporter, #m-importer, #m-suivi', t => t.map(x => !!x.offsetParent)), [true, true, false]);
  // seule, à côté (même mémoire) : une mission créée ailleurs n'est jamais effacée
  const seul = await o.c.newPage(); await seul.goto(SITE + '/Centrage-Dash8/'); await seul.waitForFunction(() => window.__app);
  await w.click('#m-fermer'); await o.dire({ ...bon, fdm: '077/2026', fiches: [F(1, { fdm: '077/2026' })] }); await o.importer();
  await seul.click('#btn-menu'); await seul.fill('#m-mission', 'Nom essai'); await seul.locator('#m-mission').blur();
  verif(`${nom} : W&B seul ouvert à côté : la mission créée dans la Fiche reste`, await seul.evaluate(() => JSON.parse(localStorage['centrage-dash8.missions']).some(m => m.fdm === '077/2026')), true);
  verif(`${nom} : W&B seul : ni bouton Fiche ni barre réduite`, await seul.evaluate(() => [!!document.querySelector('#btn-fiche'), document.documentElement.classList.contains('integre')]), [false, false]);
  await seul.goto(SITE + '/Centrage-Dash8/?integre=fiche'); await seul.waitForFunction(() => window.__app); verif(`${nom} : ?integre=fiche hors iframe : appli normale`, await seul.locator('#btn-fiche').count(), 0);
  await o.c.close();
  const x = await ouvrir(b, IP, AUTRE); await x.w.waitForTimeout(200); const s0 = await x.stock(); await x.dire(bon); await x.w.waitForTimeout(400);
  verif(`${nom} : autre origine : ignorée, rien ne lui est envoyé`, [await x.stock() === s0, await x.recus()], [true, []]); await x.c.close();
}
// Nouvelle version : service worker simulé (il prend la main juste après l'ouverture)
async function maj(b, nom) {
  const c = await contexte(b, IP); await c.addInitScript(() => { const s = new EventTarget(); Object.assign(s, { controller: {}, register: async () => ({}), getRegistration: async () => ({ update: async () => {} }) }); Object.defineProperty(Navigator.prototype, 'serviceWorker', { get: () => s, configurable: true }); });
  const essai = async url => { const p = await c.newPage(); await p.goto(url); const w = url === FAUSSE ? await (await p.waitForSelector('#wb')).contentFrame() : p.mainFrame(); await w.waitForFunction(() => window.__app); await w.evaluate(() => { window.temoin = 1; sessionStorage.removeItem('maj-rechargee'); navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); }).catch(() => {}); await p.waitForTimeout(900); await w.waitForFunction(() => window.__app); return w.evaluate(() => [window.temoin === 1, !!document.querySelector('#maj-prete')]); };
  verif(`${nom} : intégré : pas de rechargement, bouton « Nouvelle version prête »`, await essai(FAUSSE), [true, true]);
  verif(`${nom} : seul : rechargement à l'ouverture comme avant`, await essai(SITE + '/Centrage-Dash8/'), [false, false]); await c.close();
}
// Vrais touchers (Chromium) : le navigateur décide lui-même entre défilement et glissement
async function doigt(b) {
  const o = await ouvrir(b, TEL), { p, w } = o; await o.attendre('pret'); await o.etapes([F(1), F(2), F(3)], 'f2'); await w.waitForSelector('#sv-oui'); await o.photo('tel-resume'); await o.importer(); await o.photo('tel');
  verif('téléphone intégré : « Fiche » et étape visibles, rien ne dépasse', await w.evaluate(() => [['#btn-fiche', '#btn-liste', '#btn-menu'].every(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.width > 0; }), document.documentElement.scrollWidth <= innerWidth]), [true, true]);
  for (const l of [320, 360, 375, 390, 430]) { await p.setViewportSize({ width: l, height: 760 }); await w.waitForTimeout(150); await o.photo('tel-' + l);
    verif(`téléphone ${l} points (« Étape 10 / 12 ») : une seule ligne, rien ne dépasse`, await w.evaluate(() => { document.querySelector('#btn-liste').dataset.t = document.querySelector('#btn-liste').innerHTML; document.querySelector('#btn-liste').textContent = 'Étape 10 / 12'; const t = ['#et-prec', '#btn-liste', '#et-suiv', '#btn-corbeille', '#btn-fiche', '#btn-menu'].map(s => document.querySelector(s).getBoundingClientRect()); const r = [t.every(x => Math.abs(x.top - t[0].top) < 2), t.every((x, i) => x.left >= (i ? t[i - 1].right : 0)) && t.at(-1).right <= innerWidth, document.documentElement.scrollWidth <= innerWidth]; document.querySelector('#btn-liste').innerHTML = document.querySelector('#btn-liste').dataset.t; return r; }), [true, true, true]); }
  await p.setViewportSize({ width: 390, height: 760 });
  const seul = await o.c.newPage(); await seul.goto(SITE + '/Centrage-Dash8/'); await seul.waitForFunction(() => window.__app); const cdp = await o.c.newCDPSession(seul);
  const pos = async () => (/(\d)\s*\/\s*3/.exec(await seul.textContent('#btn-liste')) || [])[1];
  const glisser = async (x, y, dx, dy, pas = 12, coude = null) => {
    const t = (type, a, c) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: a, y: c }] });
    await t('touchStart', x, y);
    for (let i = 1; i <= pas; i++) { const k = i / pas; if (coude) await t('touchMove', x + (k > .5 ? dx * (k - .5) * 2 : 0), y + dy * Math.min(1, k * 2)); else await t('touchMove', x + dx * k, y + dy * k); await seul.waitForTimeout(14); }
    await t('touchEnd'); await seul.waitForTimeout(550);
  };
  const y = s => seul.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return Math.round(r.top + r.height / 2); }, s);
  const haut = () => seul.evaluate(() => window.scrollTo(0, 0));
  const p0 = await pos();
  await seul.evaluate(() => document.querySelector('#cabine').scrollIntoView({ block: 'center' })); let c = Math.min(600, await y('#cabine'));
  await glisser(300, c, -200, 6); const p1 = await pos(); await glisser(90, c, 200, -6); const p2 = await pos();
  verif('téléphone : gauche = suivante, droite = précédente (sur l\'avion)', [p0, p1, p2], ['2', '3', '2']);
  await seul.evaluate(() => document.querySelector('#masses').scrollIntoView({ block: 'center' })); c = await y('#masses'); await glisser(300, c, -200, 4); verif('téléphone : aussi sur les masses', await pos(), '3'); await glisser(90, c, 200, 4);
  await haut(); await glisser(200, 600, 0, -300); const s1 = await seul.evaluate(() => scrollY); verif('téléphone : défilement vertical : la page défile, même étape', [s1 > 100, await pos()], [true, '2']);
  await haut(); await glisser(320, 600, -110, -260); verif('téléphone : défilement en biais : même étape', await pos(), '2');
  await haut(); await glisser(320, 600, -250, -160, 20, true); verif('téléphone : défilement puis doigt de côté : même étape', [await pos(), await seul.evaluate(() => scrollY) > 40], ['2', true]);
  await haut(); await glisser(300, 500, -50, 0); verif('téléphone : glissement trop court : même étape', await pos(), '2');
  await seul.click('#btn-liste'); await glisser(300, 400, -200, 0); verif('téléphone : fenêtre ouverte : même étape', await pos(), '2'); await seul.keyboard.press('Escape');
  await haut(); await seul.click('#btn-menu'); await glisser(300, 400, -200, 0); verif('téléphone : menu ouvert : même étape', await pos(), '2'); await o.c.close();
}
(async () => {
  const wk = await webkit.launch(), ch = await chromium.launch();
  const r = await Promise.allSettled([echanges(wk, 'WebKit'), echanges(ch, 'Chromium'), maj(wk, 'WebKit'), maj(ch, 'Chromium'), doigt(ch)]);
  for (const x of r) if (x.status === 'rejected') { ko++; console.log('KO  arrêt : ' + String(x.reason.stack).slice(0, 700)); }
  verif('aucun appel au NAS, aucune erreur', [interdits, erreurs], [0, []]);
  console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})();
