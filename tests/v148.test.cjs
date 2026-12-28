// v1.48 (C183) : « W&B » devant le nom des PDF ; étape ouverte annoncée à la Fiche (« etape », id dans « fermer »).
// Fausse Fiche à l'adresse du site servie ICI, données inventées : rien ne part sur Internet. Lancer : outils/nodew.sh tests/v148.test.cjs
const fs = require('node:fs'), path = require('node:path');
const { webkit, IPAD, RACINE } = require('./commun.cjs');
const { fiche } = require('./faux-suivi.cjs');
const SITE = 'https://grisonb.github.io', W = SITE + '/Centrage-Dash8/', FAUSSE = SITE + '/essai/fiche.html', AUTRE = 'https://autre.example/page.html';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const PAGE = `<!DOCTYPE html><meta charset=utf-8><style>body{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe id=wb></iframe><script>window.recus=[];addEventListener('message',e=>recus.push(e.data));
window.dire=m=>document.getElementById('wb').contentWindow.postMessage(m,'${SITE}');document.getElementById('wb').src='${W}?integre=fiche';</script>`;
let n = 0, ko = 0; const erreurs = [];
const verif = (nom, o, a) => { n++; const ok = JSON.stringify(o) === JSON.stringify(a); if (!ok) ko++; console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(o)}${ok ? '' : `  (attendu ${JSON.stringify(a)})`}`); };
const F = (i, x = {}) => fiche('f' + i, i, 'LFA' + 'ABCDE'[i - 1], 'LFA' + 'BCDEF'[i - 1], { fdm: '259/2026', avion: 'M75', config: 'Pax', psc: '', refuelling: false, fuelTOAffiche: 5000, etapeFuelAffiche: 1000, fuelLdgAffiche: 3900, equipage: 'ABC/DEF', ...x });
async function ouvrir(b, url, { partage = true, stock = null } = {}) {
  const c = await b.newContext({ ...IPAD, viewport: { width: 1080, height: 786 }, serviceWorkers: 'block' });
  await c.route('**/*', r => {
    const u = new URL(r.request().url()); if (u.href === FAUSSE || u.href === AUTRE) return r.fulfill({ contentType: TYPES['.html'], body: PAGE });
    const f = path.join(RACINE, decodeURIComponent(u.pathname).replace(/^\/Centrage-Dash8\//, '') || 'index.html');
    return u.href.startsWith(W) && fs.existsSync(f) ? r.fulfill({ contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.abort();
  });
  await c.addInitScript(([pa, st]) => {
    if (st && location.pathname === '/Centrage-Dash8/' && !localStorage.length) for (const [k, v] of Object.entries(st)) localStorage.setItem(k, v);
    window.partages = []; navigator.canShare = () => pa; navigator.share = async o => { window.partages.push([o.files[0].name, o.title]); };
    window.envois = []; const vrai = window.postMessage; // origine visée par chaque envoi à la page qui contient l'appli
    if (window.parent === window) window.postMessage = function (m, o) { window.envois.push(o); return vrai.apply(window, arguments); };
  }, [partage, stock]);
  const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => erreurs.push(e.message));
  await p.goto(url); const w = url === W ? p.mainFrame() : await (await p.waitForSelector('#wb')).contentFrame(); await w.waitForFunction(() => window.__app);
  const o = { c, p, w };
  o.etapes = (fiches, ouvrirId) => p.evaluate(m => window.dire(m), { app: 'fiche', v: 1, type: 'etapes', fdm: '259/2026', ouvrirId, fiches });
  o.nouveaux = async () => { await w.waitForTimeout(200); return p.evaluate(() => window.recus.splice(0).filter(m => m.type === 'etape' || m.type === 'fermer')); };
  o.noms = async () => { // PDF d'une étape puis de toutes : nom du fichier partagé (ou téléchargé)
    await w.click('#btn-menu'); await w.click('#btn-feuille'); await w.waitForSelector('#f-pages svg'); const t = [await w.textContent('#f-nom')];
    for (const x of ['#pa-une', '#pa-tout']) { await w.click('#f-partager'); await w.waitForSelector(x + ':not([disabled])');
      if (partage) { await w.click(x); await w.waitForFunction(k => window.partages.length === k, t.length); t.push(...(await w.evaluate(() => window.partages.at(-1))).slice(0, 1)); } else { const [d] = await Promise.all([p.waitForEvent('download'), w.click(x)]); t.push(d.suggestedFilename()); } }
    await w.click('#f-fermer'); return t; };
  return o;
}
const E = id => ({ app: 'wb', v: 1, type: 'etape', ...(id ? { id } : {}) });
const NOMS = ['W&B LFAB-LFAC rév. 34.pdf', 'W&B LFAB-LFAC rév. 34.pdf', 'W&B FDM 259-2026 toutes étapes rév. 34.pdf'];
(async () => {
  const b = await webkit.launch(), o = await ouvrir(b, FAUSSE), { w, p } = o;
  verif('avant tout envoi de la Fiche : aucun message « etape »', await o.nouveaux(), []);
  await o.etapes([F(1), F(2), F(3)], 'f2'); await w.waitForSelector('#sv-oui'); verif('pendant le résumé : rien', await o.nouveaux(), []);
  await w.click('#sv-oui'); verif('étape demandée ouverte : annoncée une seule fois', await o.nouveaux(), [E('f2')]);
  verif('PDF dans la Fiche : noms', await o.noms(), NOMS); verif('partager : aucun message en plus', await o.nouveaux(), []);
  await w.click('#et-suiv'); verif('flèche ›', await o.nouveaux(), [E('f3')]);
  await w.click('#et-prec'); await w.click('#et-prec'); verif('flèche ‹ deux fois', await o.nouveaux(), [E('f2'), E('f1')]);
  await w.click('#btn-liste'); await w.locator('#fenetre [data-ouvrir]').last().click(); verif('choix dans la liste', await o.nouveaux(), [E('f3')]);
  await w.fill('#equipage', 'XYZ/ABC'); await w.locator('#equipage').blur(); verif('saisie sans changer d\'étape : rien', await o.nouveaux(), []);
  await w.click('#btn-fiche'); verif('« Fiche » : fermer avec l\'id', await o.nouveaux(), [{ app: 'wb', v: 1, type: 'fermer', id: 'f3' }]);
  const stock = await w.evaluate(() => ({ ...localStorage }));
  // fiche 3 supprimée dans la Fiche : l'étape 3 reste ici, sans fiche
  await o.etapes([F(1), F(2)], 'f2'); verif('retour par la Fiche sur une autre étape', await o.nouveaux(), [E('f2')]);
  await w.click('#et-suiv'); verif('étape sans fiche : pas d\'id', await o.nouveaux(), [E()]);
  await w.click('#btn-fiche'); verif('étape sans fiche : fermer sans id', await o.nouveaux(), [{ app: 'wb', v: 1, type: 'fermer' }]);
  // import refusé (étapes tapées ici, mêmes vols) : la fiche est quand même reconnue
  const nus = { ...stock }, l = JSON.parse(nus['centrage-dash8.centrages']); l.forEach(e => { delete e.suivi; e.carbu = { dl: 4000, etape: 900 }; }); nus['centrage-dash8.centrages'] = JSON.stringify(l);
  const taches = [
    async () => { const r = await ouvrir(b, FAUSSE, { stock: nus }); await r.etapes([F(1), F(2), F(3)], 'f1'); await r.w.waitForSelector('#sv-non'); await r.w.click('#sv-non'); await r.nouveaux(); await r.w.click('#et-suiv'); verif('import refusé : bonne fiche quand même', await r.nouveaux(), [E('f2')]); await r.c.close(); },
    async () => { const a = await ouvrir(b, AUTRE, { stock }); await a.w.click('#et-prec'); await a.w.click('#btn-fiche'); verif('autre adresse que celle du site : ne reçoit rien', await a.nouveaux(), []); await a.c.close(); },
    async () => { const s = await ouvrir(b, W, { stock }); await s.w.click('#et-prec'); verif('appli seule : noms des PDF', await s.noms(), NOMS); await s.w.click('#et-prec'); verif('appli seule : aucun message envoyé, pas de bouton Fiche', [await s.w.evaluate(() => window.envois), await s.w.locator('#btn-fiche').count()], [[], 0]); await s.c.close(); },
    async () => { const d = await ouvrir(b, W, { stock, partage: false }); await d.w.click('#et-prec'); verif('téléchargement (PC) : « & » gardé', await d.noms(), NOMS); await d.c.close(); },
  ];
  for (const x of await Promise.allSettled(taches.map(f => f()))) if (x.status === 'rejected') { ko++; console.log('KO  arrêt : ' + String(x.reason.stack).slice(0, 500)); }
  verif('toujours l\'adresse exacte du site, jamais « * »', /postMessage\([^;]*, ORIGINE\)/.test(fs.readFileSync(path.join(RACINE, 'js/integre.js'), 'utf8')) && !fs.readdirSync(path.join(RACINE, 'js')).some(f => /postMessage\([^;]*['"]\*['"]/.test(fs.statSync(path.join(RACINE, 'js', f)).isFile() ? fs.readFileSync(path.join(RACINE, 'js', f), 'utf8') : '')), true);
  verif('aucune erreur', erreurs, []);
  console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
