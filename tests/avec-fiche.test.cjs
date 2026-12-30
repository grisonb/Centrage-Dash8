// Vraie Fiche Suivi Vol (dossier voisin, lu seulement) + vrai W&B, même adresse, servis ici : rien ne part sur Internet.
// 1. la barre du haut du W&B reste nette (pixels identiques, rien dessus) après chaque manœuvre ; 2. W&B rechargé dans son
// panneau : rien de perdu. Données inventées. Lancer : outils/nodew.sh tests/avec-fiche.test.cjs [--captures]
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { webkit, IPAD, RACINE } = require('./commun.cjs');
const FICHE = path.resolve(RACINE, '..', 'Fiche-suivi-vol');
if (!fs.existsSync(FICHE)) { console.log('Fiche Suivi Vol absente : test non lancé.'); process.exit(0); }
const { fauxLog } = require(path.join(FICHE, 'tests', 'faux-log.cjs'));
const CAPT = process.argv.includes('--captures') ? path.join(RACINE, 'donnees-privees', 'captures-c182') : null; if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const SITE = 'https://grisonb.github.io', TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', webmanifest: 'application/manifest+json', pdf: 'application/pdf', ttf: 'font/ttf', txt: 'text/plain' };
let n = 0, ko = 0; const erreurs = [];
const verif = (nom, o, a) => { n++; const ok = JSON.stringify(o) === JSON.stringify(a); if (!ok) ko++; console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(o)}${ok ? '' : `  (attendu ${JSON.stringify(a)})`}`); };
const L = { format: 'fr', fl: 250, nm: 327, ete: '1h01m', etape: 1046, deg: 370, min: 1975, total: 2024, att: 878, alts: [{ code: 'LFAX', dist: 41, used: 205 }] };
const VOLS = [['LFAA', 'LFAB', '0800', '0901'], ['LFAB', 'LFAC', '1000', '1101'], ['LFAC', 'LFAD', '1200', '1301']];
(async () => {
  let origine; const s = http.createServer((q, r) => {
    let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
    const wb = u.startsWith('/Centrage-Dash8/'), f = path.normalize(path.join(wb ? RACINE : FICHE, u.replace(/^\/[^/]+\//, '')));
    if (!f.startsWith(wb ? RACINE : FICHE) || /donnees-privees|\.git[\\/]/.test(f)) { r.writeHead(404); r.end(); return; }
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[u.split('.').pop()] || 'application/octet-stream' }); r.end(/\/(wb|integre)\.js$/.test(u) ? b.toString().replaceAll(SITE, origine) : b); });
  });
  await new Promise(k => s.listen(0, '127.0.0.1', k)); origine = `http://127.0.0.1:${s.address().port}`;
  const b = await webkit.launch(), logs = await Promise.all(VOLS.map(([dep, arr, etd, etaZ]) => fauxLog(`${dep}${arr}.pdf`, { ...L, dep, arr, etd, etaZ })));
  const monter = async () => {
    const c = await b.newContext({ ...IPAD, viewport: { width: 1080, height: 786 }, serviceWorkers: 'block' }); await c.route('https://**', r => r.abort());
    await c.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true })); // appli de l'écran d'accueil
    await c.addInitScript(() => { window.messages = []; document.addEventListener('DOMContentLoaded', () => { const x = document.getElementById('toast'); if (x) window.messages.push(x.textContent); if (x) new MutationObserver(() => window.messages.push(x.textContent)).observe(x, { childList: true }); }); });
    const p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', e => /action=revision due to access control/.test(e.message) || erreurs.push(e.message)); await p.goto(origine + '/Fiche-suivi-vol/'); await p.waitForSelector('body[data-pret="1"]');
    await p.setInputFiles('#choix-fichiers', logs); await p.waitForFunction(() => document.getElementById('indication').textContent.endsWith('/ 3'));
    await p.evaluate(async () => { const st = await import('./js/stockage.js'); for (const f of await st.toutesLesFiches()) { f.fdm = '012/2030'; await st.enregistrerFiche(f); } });
    await p.reload(); await p.waitForSelector('body[data-pret="1"]'); await p.waitForTimeout(500);
    const o = { c, p };
    o.w = async () => (await p.waitForSelector('#cadre-wb', { state: 'attached' })).contentFrame();
    o.ouvrir = async importer => { await p.click('#btn-centrage'); const w = await o.w(); await p.waitForFunction(() => document.getElementById('panneau-wb').dataset.recu); await w.waitForTimeout(250); if (importer !== null && await w.locator('#sv-oui').isVisible()) { await w.click(importer === false ? '#sv-non' : '#sv-oui'); await w.waitForTimeout(150); } return w; };
    o.fermer = async () => { await (await o.w()).click('#btn-fiche'); await p.waitForSelector('#panneau-wb', { state: 'hidden' }); };
    o.etape = async k => { for (let i = 0; i < 4; i++) { const a = parseInt(await p.textContent('#indication'), 10); if (a === k) return; await p.click(a < k ? '#btn-suiv' : '#btn-prec'); await p.waitForTimeout(120); } };
    return o;
  };
  // État de la barre : ce qui est au-dessus d'elle, transparence ou filtre sur elle et ses parents (deux pages), défilement
  const lire = async (p, w) => {
    const cote = () => { const t = []; for (let x = document.querySelector(window.parent !== window ? 'header.bar' : '#cadre-wb'); x; x = x.parentElement) { const q = getComputedStyle(x); if (q.opacity !== '1' || q.filter !== 'none' || (q.backdropFilter || q.webkitBackdropFilter || 'none') !== 'none' || (q.maskImage || 'none') !== 'none' || q.mixBlendMode !== 'normal') t.push(x.id || x.tagName); } return t; };
    return { transparents: [...await p.evaluate(cote), ...await w.evaluate(cote)],
      dessus: [...await p.evaluate(() => [60, 300, 540, 800, 1040].filter(x => document.elementFromPoint(x, 28).id !== 'cadre-wb')), ...await w.evaluate(() => [60, 300, 540, 800, 1040].filter(x => !document.elementFromPoint(x, 22).closest('header.bar')))],
      voiles: await w.evaluate(() => ['#voile', '#voile-menu', '#fenetre', '#menu', '#feuille'].filter(q => !document.querySelector(q).hidden)), defile: [await p.evaluate(() => scrollY + document.body.scrollTop), await w.evaluate(() => scrollY)] };
  };
  const NET = { transparents: [], dessus: [], voiles: [], defile: [0, 0] };
  const nettete = async () => {
    const o = await monter(), { p } = o; await o.etape(1); let w = await o.ouvrir(); await w.waitForTimeout(5300);
    const image = async () => { await w.evaluate(() => { document.activeElement.blur(); }); return (await p.screenshot({ clip: { x: 0, y: 0, width: 1080, height: 56 } })).toString('base64'); };
    const ref = await image(); if (CAPT) await p.screenshot({ path: path.join(CAPT, 'reference.png') });
    const M = {
      'fermer, rouvrir': async () => { await o.fermer(); w = await o.ouvrir(); },
      'changer d\'étape et revenir': async () => { await w.click('#et-suiv'); await w.click('#et-prec'); },
      'glisser entre deux étapes': async () => { for (const s of [-1, 1]) { await p.mouse.move(540, 600); await p.mouse.down(); await p.mouse.move(540 + s * 100, 600, { steps: 4 }); await p.mouse.move(540 + s * 200, 600, { steps: 4 }); await p.mouse.up(); await w.waitForTimeout(500); } },
      'menu ☰': async () => { await w.click('#btn-menu'); await w.click('#m-fermer'); await w.click('#btn-menu'); await p.mouse.click(100, 400); },
      'Feuille de centrage, choix Partager, Annuler': async () => { await w.click('#btn-menu'); await w.click('#btn-feuille'); await w.click('#f-partager'); await w.click('#pa-non'); await w.click('#f-fermer'); },
      'Feuille ouverte, choix ouvert, W&B fermé par la Fiche': async () => { await w.click('#btn-menu'); await w.click('#btn-feuille'); await w.click('#f-partager'); await p.evaluate(() => history.back()); await p.waitForSelector('#panneau-wb', { state: 'hidden' }); w = await o.ouvrir(); if (await w.locator('#fenetre').isVisible()) await w.click('#pa-non'); if (await w.locator('#feuille').isVisible()) await w.click('#f-fermer'); },
      'menu ouvert, W&B fermé par la Fiche': async () => { await w.click('#btn-menu'); await p.evaluate(() => history.back()); await p.waitForSelector('#panneau-wb', { state: 'hidden' }); w = await o.ouvrir(); if (await w.locator('#menu').isVisible()) await w.click('#m-fermer'); },
      'résumé d\'import : annulé': async () => { await o.fermer(); await p.evaluate(async () => { const st = await import('./js/stockage.js'); window.__v = await st.toutesLesFiches(); }); await w.evaluate(() => { const e = window.__app.etat(); e.suivi && (e.suivi.pscEssai = 1); }); w = await o.ouvrir(false); },
      'résumé ouvert, W&B fermé par la Fiche': async () => { await o.fermer(); w = await o.ouvrir(null); await p.evaluate(() => history.back()); await p.waitForSelector('#panneau-wb', { state: 'hidden' }); w = await o.ouvrir(); },
      'saisie dans la barre puis fin de saisie': async () => { await w.click('#equipage'); await w.fill('#equipage', await w.inputValue('#equipage')); await w.locator('#equipage').blur(); },
      '5 ouvertures / fermetures rapides': async () => { for (let i = 0; i < 5; i++) { await o.fermer(); w = await o.ouvrir(); } },
    };
    for (const [nom, f] of Object.entries(M)) { await f(); await w.waitForTimeout(250); const t = await w.locator('#toast').isVisible(); const e = await lire(p, w), i = await image(); verif(`barre nette après : ${nom}`, [e, i === ref], [NET, true]); if (i !== ref && CAPT) fs.writeFileSync(path.join(CAPT, nom.replace(/\W+/g, '-') + '.png'), Buffer.from(i, 'base64')); }
    // règle d'iPadOS 26 (flou du système en haut des applis installées) : élément fixe trouvé en haut au centre par la page principale
    console.log('(élément du haut, page principale) ' + JSON.stringify(await p.evaluate(() => { const l = []; for (let x = document.elementFromPoint(innerWidth / 2, 4); x; x = x.parentElement) { const r = x.getBoundingClientRect(), q = getComputedStyle(x); if (/fixed|sticky/.test(q.position)) l.push([x.id || x.className, q.position, Math.round(r.width) + '×' + Math.round(r.height), q.backgroundColor]); } return [getComputedStyle(document.documentElement).getPropertyValue('--marge-haut'), l]; })));
    const seul = await o.c.newPage(); await seul.goto(origine + '/Centrage-Dash8/'); await seul.waitForFunction(() => window.__app);
    console.log('(élément du haut, W&B seul) ' + JSON.stringify(await seul.evaluate(() => { const x = document.elementFromPoint(innerWidth / 2, 4).closest('header.bar'), r = x.getBoundingClientRect(), q = getComputedStyle(x); return [x.className, q.position, Math.round(r.width) + '×' + Math.round(r.height), q.backgroundColor]; })));
    await o.c.close();
  };
  const recharge = async () => {
    const o = await monter(), { p } = o; await o.etape(1); let w = await o.ouvrir();
    const etapes = () => w.evaluate(() => JSON.stringify(JSON.parse(localStorage['centrage-dash8.centrages']).map(({ modifie, modifVersion, ...e }) => e).sort((a, b) => (a.id < b.id ? -1 : 1))));
    const msg = () => w.evaluate(() => window.messages.some(x => /non sauvegardées reprises/.test(x)));
    await o.fermer(); let avant = await etapes(); await p.evaluate(() => document.getElementById('cadre-wb').contentWindow.location.reload()); await p.waitForTimeout(1200); w = await o.w(); await w.waitForFunction(() => window.__app);
    verif('rechargé après « Fiche » : étapes identiques, pas de message', [await etapes() === avant, await msg()], [true, false]);
    w = await o.ouvrir(); await w.click('[data-k="rang:5"]').catch(() => {}); if (await w.locator('#fenetre').isVisible()) await p.keyboard.press('Escape');
    await w.click('[data-k^="siege:"]'); await w.fill('#equipage', 'ABC/XYZ'); // case pas quittée : dernier caractère juste tapé
    avant = await etapes(); const E = () => w.evaluate(() => { const e = window.__app.etat(); return [e.id, e.equipage, JSON.stringify(e.charges)]; }), e0 = await E();
    await p.evaluate(() => document.getElementById('cadre-wb').contentWindow.location.reload()); await p.waitForTimeout(1500); w = await o.w(); await w.waitForFunction(() => window.__app); const m = await msg();
    if (await w.locator('#sv-oui').isVisible()) await w.click('#sv-non');
    verif('rechargé pendant la saisie : même étape, rien de perdu, message affiché', [JSON.stringify(await E()) === JSON.stringify(e0), await etapes() === avant, m, e0[1]], [true, true, true, 'ABC/XYZ']);
    verif('… barre nette après ce rechargement', await lire(p, w), NET);
    // toute la Fiche rechargée (iPad qui manque de mémoire), W&B ouvert et pas fermé par « Fiche »
    await p.reload(); await p.waitForSelector('body[data-pret="1"]'); await p.waitForTimeout(400); await o.etape(1); w = await o.ouvrir(); verif('Fiche entière rechargée puis W&B rouvert : rien de perdu', [await etapes() === avant, (await E())[1]], [true, 'ABC/XYZ']);
    await o.fermer(); await o.c.close();
  };
  for (const x of await Promise.allSettled([nettete(), recharge()])) if (x.status === 'rejected') { ko++; console.log('KO  arrêt : ' + String(x.reason.stack).slice(0, 700)); }
  verif('aucune erreur', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
