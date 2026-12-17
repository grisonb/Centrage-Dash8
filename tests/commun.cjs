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

/** Serveur des fichiers du projet (jamais donnees-privees ni node_modules). hors : coupe le « réseau ». */
function demarrerServeur() {
  const etat = { hors: false, requetes: [] };
  const srv = http.createServer((req, res) => {
    const p0 = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    etat.requetes.push(p0);
    if (etat.hors) { req.socket.destroy(); return; }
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
