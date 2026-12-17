// Petit serveur de fichiers pour essayer l'appli en local (node outils/serveur.mjs [port]).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const racine = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
export function demarrer(port = 8088) {
  const s = createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = normalize(join(racine, p));
    if (!f.startsWith(racine) || /donnees-privees|node_modules|\.git/.test(f)) { res.writeHead(403); return res.end(); }
    try { const d = await readFile(f); res.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(d); }
    catch { res.writeHead(404); res.end('absent'); }
  });
  return new Promise(ok => s.listen(port, '127.0.0.1', () => ok(s)));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2]) || 8088;
  await demarrer(port);
  console.log(`http://127.0.0.1:${port}/`);
}
