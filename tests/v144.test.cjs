// v1.44 : la mise à jour du W&B n'efface que ses propres caches. Fiche Suivi Vol (dossier voisin, lu seulement) et W&B à la
// même adresse, dans le même navigateur : W&B mis à jour, puis les deux hors ligne. Témoin : l'ancien code casse la Fiche.
// Lancer : outils/nodew.sh tests/v144.test.cjs
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { webkit, protegerNas, RACINE } = require('./commun.cjs');
const PW = process.env.PW_CHEMIN || path.join(process.env.LOCALAPPDATA || '', 'Temp', 'npf-webkit', 'node_modules', 'playwright');
const { chromium } = require(fs.existsSync(PW) ? PW : 'playwright');
const FICHE = path.resolve(RACINE, '..', 'Fiche-suivi-vol');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' };
let n = 0, ko = 0;
const verif = (nom, o, a) => { n++; const ok = JSON.stringify(o) === JSON.stringify(a); if (!ok) ko++; console.log(`${ok ? 'OK' : 'KO'}  ${nom} : ${JSON.stringify(o)}${ok ? '' : `  (attendu ${JSON.stringify(a)})`}`); };
const VERSION = /VERSION = '([\d.]+)'/.exec(fs.readFileSync(path.join(RACINE, 'sw.js'), 'utf8'))[1];
const LIGNE = 'if (k.startsWith(PREFIXE) && k !== CACHE) await caches.delete(k);', ANCIENNE = 'if (k !== CACHE) await caches.delete(k);';
if (!fs.readFileSync(path.join(RACINE, 'sw.js'), 'utf8').includes(LIGNE)) throw new Error('sw.js : ligne attendue absente');

function serveur() {
  const e = { hors: false, wb: { v: '0.1', ancien: true } };
  const srv = http.createServer((req, res) => {
    if (e.hors) { req.socket.destroy(); return; }
    const p0 = decodeURIComponent(new URL(req.url, 'http://x').pathname), m = /^\/(wb|fiche)\/(.*)$/.exec(p0.endsWith('/') ? p0 + 'index.html' : p0);
    const base = m && (m[1] === 'wb' ? RACINE : FICHE), f = m && path.normalize(path.join(base, m[2]));
    if (!m || !f.startsWith(base) || /donnees-privees|node_modules|[\\/]\.git/.test(f)) { res.writeHead(404); res.end(); return; }
    fs.readFile(f, (err, d) => {
      if (err) { res.writeHead(404); res.end(); return; }
      if (m[1] === 'wb' && m[2] === 'sw.js') { d = String(d).replace(`VERSION = '${VERSION}'`, `VERSION = '${e.wb.v}'`); if (e.wb.ancien) d = d.replace(LIGNE, ANCIENNE); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(d);
    });
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ srv, e, url: `http://127.0.0.1:${srv.address().port}/` })));
}
async function essai(nom, moteur, ancien) {
  const s = await serveur(), b = await moteur.launch(), c = await b.newContext({ viewport: { width: 1180, height: 820 }, locale: 'fr-FR' });
  await protegerNas(c);
  const wb = await c.newPage(), fiche = await c.newPage();
  const caches_ = () => wb.evaluate(async () => (await caches.keys()).sort());
  const prete = p => p.evaluate(async () => { const r = await navigator.serviceWorker.ready; for (let i = 0; i < 200 && (!r.active || r.active.state !== 'activated'); i++) await new Promise(ok => setTimeout(ok, 50)); });
  await wb.goto(s.url + 'wb/'); await wb.waitForFunction(() => window.__app); await prete(wb);
  await fiche.goto(s.url + 'fiche/'); await prete(fiche);
  await wb.evaluate(async () => { await (await caches.open('autre-appli-v1')).put('x', new Response('x')); localStorage.setItem('autre-appli', 'gardé'); });
  const avant = await caches_();
  s.e.wb = { v: VERSION, ancien };
  await wb.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); }).catch(() => {});
  for (let i = 0; i < 200; i++) { const k = await caches_().catch(() => []); if (k.includes('centrage-dash8-' + VERSION) && !k.includes('centrage-dash8-0.1')) break; await wb.waitForTimeout(100); }
  await wb.waitForTimeout(400);
  const apres = await caches_(), stock = await wb.evaluate(() => localStorage.getItem('autre-appli'));
  s.e.hors = true; // plus de réseau
  const ouvre = async (chemin, sel) => { const p = await c.newPage(); try { await p.goto(s.url + chemin, { timeout: 8000 }); await p.waitForSelector(sel, { state: 'attached', timeout: 8000 }); const t = await p.title(); return t; } catch (_) { return null; } finally { await p.close(); } };
  const tWb = await ouvre('wb/', '#cabine svg'), tF = await ouvre('fiche/', 'svg');
  await b.close(); s.srv.close();
  return { avant, apres, stock, wb: !!tWb, fiche: !!tF, nom };
}
(async () => {
  await Promise.all([['WebKit', webkit], ['Chromium', chromium]].map(async ([nom, m]) => {
    const [neuf, temoin] = await Promise.all([essai(nom, m, false), essai(nom, m, true)]);
    const autres = l => l.filter(k => !k.startsWith('centrage-dash8-'));
    verif(`${nom} : avant : 3 applis en cache`, [neuf.avant.length, neuf.avant.includes('centrage-dash8-0.1'), autres(neuf.avant).some(k => k.startsWith('fiche-suivi-vol-'))], [3, true, true]);
    verif(`${nom} : W&B mis à jour : son ancienne version effacée, les autres caches intacts`, [neuf.apres.filter(k => k.startsWith('centrage-dash8-')), autres(neuf.apres)], [['centrage-dash8-' + VERSION], autres(neuf.avant)]);
    verif(`${nom} : stockage d'une autre appli gardé`, neuf.stock, 'gardé');
    verif(`${nom} : hors ligne : W&B s'ouvre, Fiche s'ouvre`, [neuf.wb, neuf.fiche], [true, true]);
    verif(`${nom} : témoin (ancien code) : les autres caches étaient effacés, Fiche ne s'ouvrait plus`, [autres(temoin.apres), temoin.wb, temoin.fiche], [[], true, false]);
  }));
  console.log(`\n${n - ko}/${n} vérifications réussies.`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
