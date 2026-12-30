// v1.47 (C181) : partage de la Feuille : cette étape / toutes les étapes. Données inventées, rien ne part sur Internet.
// Lancer : outils/nodew.sh tests/v147.test.cjs [--captures]. REF=<dossier> : version précédente, pour comparer le PDF d'une étape.
const fs = require('node:fs'), path = require('node:path');
const { webkit, IPAD, RACINE } = require('./commun.cjs');
const { PDFDocument, PDFRawStream, PDFArray, decodePDFRawStream } = require(path.join(RACINE, 'node_modules', 'pdf-lib'));
const CAPT = process.argv.includes('--captures') ? path.join(RACINE, 'donnees-privees', 'captures-c181') : null, REF = path.join(RACINE, 'donnees-privees', 'ref-146');
if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const SITE = 'https://grisonb.github.io', W = SITE + '/Centrage-Dash8/', FAUSSE = SITE + '/essai/fiche.html';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
let n = 0, ko = 0; const erreurs = [];
const verif = (nom, o, a) => { n++; const ok = JSON.stringify(o) === JSON.stringify(a); if (!ok) ko++; console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(o).slice(0, 400)}${ok ? '' : `  (attendu ${JSON.stringify(a).slice(0, 400)})`}`); };
const TEL = { viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'fr-FR', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1' };
async function ouvrir(b, { racine = RACINE, integre = false, partage = true, options = { ...IPAD, viewport: { width: 1080, height: 786 } }, stock = null } = {}) {
  const c = await b.newContext({ ...options, serviceWorkers: 'block' });
  await c.route('**/*', r => {
    const u = new URL(r.request().url()); if (u.href === FAUSSE) return r.fulfill({ contentType: TYPES['.html'], body: `<!DOCTYPE html><style>body{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe id=wb src="${W}?integre=fiche"></iframe>` });
    const f = path.normalize(path.join(racine, decodeURIComponent(u.pathname).replace(/^\/Centrage-Dash8\//, '') || 'index.html'));
    if (u.href.startsWith(W) && f.startsWith(racine) && fs.existsSync(f)) return r.fulfill({ contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    return r.abort();
  });
  await c.addInitScript(([st, pa]) => {
    if (st && !localStorage.length) for (const [k, v] of Object.entries(st)) localStorage.setItem(k, v);
    const D = Date; window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [1900000000000])); } static now() { return D.now(); } }; // PDF : date de création fixe
    window.partages = [];
    navigator.canShare = () => pa;
    // comme iOS : refusé sans toucher juste avant
    navigator.share = async o => { if (!navigator.userActivation.isActive) throw new DOMException('pas de toucher', 'NotAllowedError'); const f = o.files[0]; window.partages.push({ nom: f.name, b: [...new Uint8Array(await f.arrayBuffer())] }); };
  }, [stock, partage]);
  const p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => erreurs.push(e.message));
  await p.goto(integre ? FAUSSE : W); const w = integre ? await (await p.waitForSelector('#wb')).contentFrame() : p.mainFrame(); await w.waitForFunction(() => window.__app);
  const o = { c, p, w };
  o.feuille = async () => { await w.click('#btn-menu'); await w.click('#btn-feuille'); await w.waitForSelector('#f-pages svg'); };
  o.partage = async bouton => { const k = await w.evaluate(() => window.partages.length); await w.click('#f-partager'); if (bouton) { await w.waitForSelector(bouton + ':not([disabled])'); await w.click(bouton); } await w.waitForFunction(q => window.partages.length > q, k); const x = await w.evaluate(() => window.partages.at(-1)); return { nom: x.nom, octets: Buffer.from(x.b) }; };
  o.photo = nom => CAPT && p.screenshot({ path: path.join(CAPT, nom + '.png') });
  return o;
}
/** Contenu de chaque page (noms de ressources tirés au hasard par pdf-lib : neutralisés). */
async function pages(octets) {
  const d = await PDFDocument.load(octets, { updateMetadata: false });
  return { titre: d.getTitle(), pages: d.getPages().map(pg => { const c = pg.node.Contents(), l = c instanceof PDFArray ? c.asArray().map(r => d.context.lookup(r)) : [c]; return pg.getWidth().toFixed(1) + l.map(s => Buffer.from(s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : s.getUnencodedContents()).toString('latin1')).join('').replace(/\/([A-Za-z-]+)-\d+/g, '/$1'); }) };
}
(async () => {
  const b = await webkit.launch(), o = await ouvrir(b), { w } = o;
  // une seule étape : aucune question
  await w.fill('#trajet', 'LFAA-LFAB'); await w.fill('#vol', '1'); await w.locator('#vol').blur(); await w.selectOption('#indicatif', 'MILAN 79');
  await o.feuille(); await w.click('#f-partager'); await w.waitForFunction(() => window.partages.length === 1);
  verif('une seule étape : aucune question, partage direct', [await w.locator('#fenetre').isHidden(), await w.evaluate(() => window.partages[0].nom)], [true, 'W&B LFAA-LFAB rév. 34.pdf']); await w.click('#f-fermer');
  // 3 étapes : Pax sur M79, Fret sur M75, Combi sur M79
  const suite = async (trajet, avion, version, x) => { await w.click('#btn-liste'); await w.click('#l-n'); const oui = w.locator('#fenetre .act.ok, #fenetre .btn').first(); if (await oui.isVisible().catch(() => false)) await oui.click(); await w.fill('#trajet', trajet); await w.locator('#trajet').blur(); await w.selectOption('#indicatif', avion); await w.click(`[data-version="${version}"]`); await w.evaluate(c => { const e = window.__app.etat(); e.carbu = c; }, x); await w.fill('#equipage', 'ABC/DEF'); await w.locator('#equipage').blur(); };
  await suite('LFAB-LFAC', 'MILAN 75', 'Fret', { dl: 5000, etape: 1200 }); await suite('LFAC-LFAD', 'MILAN 79', 'Combi', { dl: 4100, etape: 900 });
  await w.click('#btn-menu'); await w.fill('#m-fdm', '0232026'); await w.locator('#m-fdm').blur(); await w.click('#m-fermer');
  const lu = await w.evaluate(() => JSON.parse(localStorage['centrage-dash8.centrages']).map(e => [e.vol, e.trajet, e.indicatif, e.version]).sort());
  verif('3 étapes préparées, versions différentes', lu, [['1', 'LFAA-LFAB', 'MILAN 79', 'Pax'], ['2', 'LFAB-LFAC', 'MILAN 75', 'Fret'], ['3', 'LFAC-LFAD', 'MILAN 79', 'Combi']]);
  await w.click('#et-prec'); // étape 2 ouverte
  await o.feuille(); await w.click('#f-partager'); await w.waitForSelector('#pa-tout:not([disabled])'); await o.photo('choix-ipad');
  verif('question : trois boutons, Annuler rouge', [await w.$$eval('.choix-partage button', t => t.map(x => x.textContent)), await w.$eval('#pa-non', x => getComputedStyle(x).backgroundColor === getComputedStyle(document.querySelector('#f-fermer')).backgroundColor)], [['Cette étape', 'Toutes les étapes (3)', 'Annuler'], true]);
  const st = () => w.evaluate(() => JSON.stringify({ ...localStorage })), s0 = await st();
  await w.click('#pa-non'); await w.waitForTimeout(200); verif('Annuler ne fait rien', [await w.locator('#fenetre').isHidden(), await w.locator('#feuille').isVisible(), await w.evaluate(() => window.partages.length), await st() === s0], [true, true, 1, true]);
  const une = await o.partage('#pa-une'), tout = await o.partage('#pa-tout'), pt = await pages(tout.octets);
  verif('noms des fichiers', [une.nom, tout.nom, pt.titre], ['W&B LFAB-LFAC rév. 34.pdf', 'W&B FDM 023-2026 toutes étapes rév. 34.pdf', 'W&B FDM 023-2026 toutes étapes rév. 34']);
  await w.click('#f-fermer');
  // chaque étape partagée seule : le PDF complet = les mêmes pages, bout à bout, dans l'ordre
  const seules = []; await w.click('#et-prec');
  for (let i = 0; i < 3; i++) { await o.feuille(); seules.push(await o.partage('#pa-une')); await w.click('#f-fermer'); if (i < 2) await w.click('#et-suiv'); }
  const ps = await Promise.all(seules.map(x => pages(x.octets))), attendu = ps.flatMap(x => x.pages);
  verif('bon nombre de pages', [ps.map(x => x.pages.length), pt.pages.length], [ps.map(x => x.pages.length), attendu.length]);
  verif('ordre : étapes 1, 2, 3 ; chaque page identique à celle de l\'étape seule', [pt.pages.map((x, i) => x === attendu[i]).every(Boolean), new Set(attendu).size === attendu.length], [true, true]);
  if (CAPT) fs.writeFileSync(path.join(CAPT, 'toutes.pdf'), tout.octets);
  const stock = await w.evaluate(() => ({ ...localStorage }));
  const taches = [
    async () => { if (!fs.existsSync(REF)) return console.log('(PDF 1.46 : dossier de référence absent, pas comparé)'); const r = await ouvrir(b, { racine: REF, stock }), t = []; for (let i = 0; i < 2; i++) await r.w.click('#et-prec'); for (let i = 0; i < 3; i++) { await r.feuille(); const x = await r.partage(null); t.push([x.nom, await pages(x.octets), x.octets.length]); await r.w.click('#f-fermer'); if (i < 2) await r.w.click('#et-suiv'); }
      verif('PDF une étape : identique à la 1.46 (nom et titre avec « W&B » en plus, contenu de chaque page, taille à 40 octets près) × 3', t.map(([nom, x, l], i) => ['W&B ' + nom === seules[i].nom, JSON.stringify({ ...x, titre: 'W&B ' + x.titre }) === JSON.stringify(ps[i]), Math.abs(l - seules[i].octets.length) < 40]), Array(3).fill([true, true, true])); await r.c.close(); },
    async () => { const i = await ouvrir(b, { integre: true, stock }); await i.feuille(); const x = await i.partage('#pa-tout'); verif('intégré à la Fiche : même PDF complet', [x.nom, JSON.stringify((await pages(x.octets)).pages) === JSON.stringify(pt.pages)], [tout.nom, true]); await i.c.close(); },
    async () => { const t = await ouvrir(b, { options: TEL, stock }); await t.feuille(); await t.w.click('#f-partager'); await t.w.waitForSelector('#pa-tout:not([disabled])'); await t.photo('choix-tel'); const r = await t.w.$$eval('.choix-partage button', l => l.every(x => { const q = x.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth && q.bottom <= innerHeight && q.height >= 44; })); await t.w.click('#pa-non'); verif('téléphone : fenêtre entière à l\'écran, partage complet', [r, (await t.partage('#pa-tout')).nom], [true, tout.nom]); await t.c.close(); },
    async () => { const d = await ouvrir(b, { partage: false, stock }); await d.feuille(); await d.w.click('#f-partager'); await d.w.waitForSelector('#pa-tout:not([disabled])'); const [dl] = await Promise.all([d.p.waitForEvent('download'), d.w.click('#pa-tout')]); verif('sans partage (PC) : téléchargement', dl.suggestedFilename(), tout.nom); await d.c.close(); },
    async () => { // étape 2 : version impossible sur son avion ; mission sans FDM, avec un nom
      const s2 = { ...stock }, e = JSON.parse(s2['centrage-dash8.centrages']); Object.assign(e.find(x => x.vol === '2'), { indicatif: 'MILAN 73', version: 'ECA', charges: {} }); s2['centrage-dash8.centrages'] = JSON.stringify(e);
      const x = await ouvrir(b, { stock: s2 }); await x.feuille(); await x.w.click('#f-partager'); await x.w.waitForSelector('#pa-note:not([hidden])'); await x.photo('choix-bloque');
      verif('une étape sans calcul : pas de PDF incomplet, étape nommée', [await x.w.$eval('#pa-tout', q => q.disabled), /^Étape 2 : La version ECA n'existe pas sur le MILAN 73/.test(await x.w.textContent('#pa-note'))], [true, true]); await x.c.close(); },
    async () => { const s3 = { ...stock }, m = JSON.parse(s3['centrage-dash8.missions']); m.forEach(q => { q.fdm = ''; q.nom = 'Essai / Nord'; }); s3['centrage-dash8.missions'] = JSON.stringify(m); const x = await ouvrir(b, { stock: s3 }); await x.feuille(); verif('mission sans FDM : son nom', (await x.partage('#pa-tout')).nom, 'W&B Essai - Nord toutes étapes rév. 34.pdf'); await x.c.close(); },
    async () => { // 10 étapes : durée de préparation
      const s4 = { ...stock }, e = JSON.parse(s4['centrage-dash8.centrages']), m = e.find(x => x.vol === '3'); s4['centrage-dash8.centrages'] = JSON.stringify([...e, ...Array.from({ length: 7 }, (_, i) => ({ ...m, id: 'z' + i, vol: String(4 + i), cree: 9e12 + i }))]);
      const x = await ouvrir(b, { stock: s4 }); await x.feuille(); const t0 = Date.now(); await x.w.click('#f-partager'); const att = await x.w.textContent('#pa-tout'); await x.w.waitForSelector('#pa-tout:not([disabled])'); console.log(`(10 étapes : « ${att} », prêt en ${Date.now() - t0} ms)`); await x.w.click('#pa-tout'); await x.w.waitForFunction(() => window.partages.length); verif('10 étapes', (await pages(Buffer.from(await x.w.evaluate(() => window.partages[0].b)))).pages.length, ps[0].pages.length + ps[1].pages.length + 8 * ps[2].pages.length); await x.c.close(); },
  ];
  for (const x of await Promise.allSettled(taches.map(f => f()))) if (x.status === 'rejected') { ko++; console.log('KO  arrêt : ' + String(x.reason.stack).slice(0, 500)); }
  verif('aucune erreur', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
