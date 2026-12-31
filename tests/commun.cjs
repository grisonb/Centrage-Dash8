// Outils communs aux tests de l'appli : serveur statique local + Playwright WebKit (moteur de Safari).
// Sous WSL, WebKit tourne avec Node Windows (outils/nodew.sh). Aucun accès réseau extérieur.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PW = process.env.PW_CHEMIN || path.join(process.env.LOCALAPPDATA || '', 'Temp', 'npf-webkit', 'node_modules', 'playwright');
const { webkit } = require(fs.existsSync(PW) ? PW : 'playwright');
const RACINE = path.resolve(__dirname, '..');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png',
};

/**
 * Serveur des fichiers du projet (jamais donnees-privees ni node_modules). hors : coupe le « réseau ».
 * etat.nas : faux NAS de synchro (tests/faux-nas.cjs), branché sur chaque iPad simulé par brancherNas().
 */
function demarrerServeur() {
  const etat = { hors: false, requetes: [], nasEteint: false, nasAbsent: false, appelsNas: 0 };
  etat.nas = require('./faux-nas.cjs').fauxNas();
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const p0 = decodeURIComponent(u.pathname);
    etat.requetes.push(p0);
    if (etat.hors) { req.socket.destroy(); return; }
    const p = p0.endsWith('/') ? p0 + 'index.html' : p0;
    const f = path.normalize(path.join(RACINE, p));
    if (!f.startsWith(RACINE) || /donnees-privees|node_modules|[\\/]\.git/.test(f)) { res.writeHead(403); res.end(); return; }
    fs.readFile(f, (err, d) => {
      if (err) { res.writeHead(404); res.end('absent'); return; }
      // v1.53 : etat.majMasses : l'appli servie avec la mise à jour des masses active (réglage unique de js/version.js)
      if (etat.majMasses && p === '/js/version.js') d = String(d).replace('MAJ_MASSES = false', 'MAJ_MASSES = true');
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(d);
    });
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ srv, etat, url: `http://127.0.0.1:${srv.address().port}/` })));
}

const IPAD = {
  viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true, acceptDownloads: true, locale: 'fr-FR',
  userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1',
};

/**
 * v1.9 : garde-fou de TOUS les tests : dans la page, tout appel vers le NAS (synology.me) échoue avant de partir
 * (même quand le service worker de l'appli est actif, ce qui empêche l'interception de Playwright).
 * cible : contexte ou page Playwright.
 */
async function protegerNas(cible) {
  await cible.addInitScript(() => {
    const f = window.fetch.bind(window);
    window.fetch = (u, o) => (/synology\.me/i.test(String((u && u.url) || u)) ? Promise.reject(new TypeError('NAS bloqué dans les tests')) : f(u, o));
  });
}

/**
 * v1.9 : l'adresse du NAS est écrite dans l'appli. Dans les tests, TOUT appel vers le NAS est intercepté dans le
 * navigateur (jamais le vrai NAS) et servi par le faux NAS (s.etat.nas) — ou, avec VRAI_SYNC=http://…, relayé vers un
 * vrai centrage-sync.php LOCAL (php -S). s.etat.nasEteint : pas de réponse ; s.etat.nasAbsent : page HTML 404
 * (script pas installé). ip : adresse simulée de cet iPad (le blocage après 5 essais faux est par adresse).
 */
async function brancherNas(ctx, s, ip = 'ipad') {
  // le contexte DOIT être créé avec serviceWorkers: 'block' (sinon les appels passent à côté de l'interception)
  if (!ctx.__swBloque) throw new Error('brancherNas : créer le contexte avec nouvelIpad() (service worker bloqué)');
  await ctx.route(u => /(^|\.)synology\.me$/i.test(new URL(u).hostname), async route => {
    const req = route.request(), u = new URL(req.url()), h = req.headers();
    const cors = { 'Access-Control-Allow-Origin': h.origin || '*', 'Access-Control-Allow-Headers': 'Content-Type, X-Centrage-Mdp', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
    // v1.52 : les demandes des données avions (toutes les 30 s) sont comptées à part, avec leur sorte
    const rev = /^revision/.test(u.searchParams.get('action') || '');
    if (rev) { if (req.method() !== 'OPTIONS') (s.etat.journalRev ??= []).push({ ip, action: u.searchParams.get('action'), methode: req.method(), mdp: h['x-centrage-mdp'] !== undefined, url: req.url(), corps: req.postData() || '' }); } else s.etat.appelsNas++;
    if (u.pathname === '/carnet-api/fiche-sync.php' && s.etat.suivi) { // v1.39 (C172) : faux Suivi (tests/faux-suivi.cjs)
      const c2 = { ...cors, 'Access-Control-Allow-Headers': 'Content-Type, X-Carnet-Cle, X-Carnet-Empreinte' };
      if (s.etat.nasEteint) return route.abort('connectionrefused');
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: c2, body: '' });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: c2, body: JSON.stringify(s.etat.suivi.repondre(u.searchParams, req.method(), req.postData() || '', h)) });
    }
    if (u.pathname !== '/carnet-api/centrage-sync.php') return route.abort('blockedbyclient');
    if (s.etat.nasEteint) return route.abort('connectionrefused');
    if (s.etat.nasAbsent) return route.fulfill({ status: 404, contentType: 'text/html', body: '<html><body>404 Not Found</body></html>' });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors, body: '' });
    const corps = req.postData() || '';
    // v1.14 : journal des appels (par iPad) pour vérifier ce qui est demandé au NAS (mot de passe : seulement présent / absent)
    if (!rev) { let q = {}; try { q = JSON.parse(corps || '{}'); } catch (_) { /* rien */ }
      (s.etat.journal ??= []).push({ ip, action: u.searchParams.get('action'), mdp: h['x-centrage-mdp'] !== undefined, envois: (q.envois || []).length, revenir: q.revenir || null }); }
    if (process.env.VRAI_SYNC) { // relais vers le vrai script PHP local, avec l'origine de l'appli
      const t = await new Promise(ok => {
        const en = { 'Content-Type': 'text/plain;charset=UTF-8', Origin: 'https://grisonb.github.io', 'Content-Length': Buffer.byteLength(corps) };
        if (h['x-centrage-mdp'] !== undefined) en['X-Centrage-Mdp'] = h['x-centrage-mdp'];
        const r2 = http.request(process.env.VRAI_SYNC + '/carnet-api/centrage-sync.php' + u.search, { method: req.method(), headers: en }, r => {
          let x = ''; r.on('data', c => { x += c; }); r.on('end', () => ok(x));
        });
        r2.on('error', () => ok(null));
        r2.end(corps);
      });
      if (t === null) return route.abort('connectionrefused');
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: t });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors,
      body: JSON.stringify(s.etat.nas.repondre(u.searchParams.get('action'), req.method(), corps, h, ip)) });
  });
}

/** iPad simulé pour la synchro : service worker bloqué, appels au NAS servis par le faux NAS (jamais le vrai). */
async function nouvelIpad(b, s, ip, options = {}) {
  const ctx = await b.newContext({ ...IPAD, viewport: { width: 1080, height: 786 }, ...options, serviceWorkers: 'block' });
  ctx.__swBloque = true;
  await brancherNas(ctx, s, ip);
  return ctx;
}

module.exports = { brancherNas, nouvelIpad, protegerNas, webkit, demarrerServeur, IPAD, RACINE };
