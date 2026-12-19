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
 * v1.8 : faux NAS de synchro sous /nas/centrage-sync.php (tests/faux-nas.cjs) ; etat.nasEteint : le NAS ne répond pas ;
 * /nas-absent/… : script pas installé (page HTML 404, comme un serveur web). VRAI_SYNC=http://… : relais vers un vrai
 * centrage-sync.php local (php -S), jamais le NAS.
 */
function demarrerServeur() {
  const etat = { hors: false, requetes: [], nasEteint: false, appelsNas: 0 };
  const nas = require('./faux-nas.cjs').fauxNas();
  etat.nas = nas;
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    const p0 = decodeURIComponent(u.pathname);
    etat.requetes.push(p0);
    if (etat.hors) { req.socket.destroy(); return; }
    if (p0.startsWith('/nas-absent/')) { res.writeHead(404, { 'Content-Type': 'text/html' }); res.end('<html><body>404 Not Found</body></html>'); return; }
    if (p0 === '/nas/centrage-sync.php') {
      etat.appelsNas++;
      if (etat.nasEteint) { req.socket.destroy(); return; }
      let corps = '';
      req.on('data', c => { corps += c; });
      req.on('end', () => {
        if (process.env.VRAI_SYNC) { // relais vers le vrai script PHP local, avec l'origine de l'app
          const r2 = http.request(process.env.VRAI_SYNC + '/carnet-api/centrage-sync.php' + u.search, { method: req.method,
            headers: { 'Content-Type': 'text/plain;charset=UTF-8', Origin: 'https://grisonb.github.io', 'Content-Length': Buffer.byteLength(corps) } }, r => {
            let t = ''; r.on('data', c => { t += c; }); r.on('end', () => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(t); });
          });
          r2.on('error', () => { req.socket.destroy(); });
          r2.end(corps);
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(nas.repondre(u.searchParams.get('action'), req.method, corps)));
      });
      return;
    }
    const p = p0.endsWith('/') ? p0 + 'index.html' : p0;
    const f = path.normalize(path.join(RACINE, p));
    if (!f.startsWith(RACINE) || /donnees-privees|node_modules|[\\/]\.git/.test(f)) { res.writeHead(403); res.end(); return; }
    fs.readFile(f, (err, d) => {
      if (err) { res.writeHead(404); res.end('absent'); return; }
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

module.exports = { webkit, demarrerServeur, IPAD, RACINE };
