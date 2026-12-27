// Service worker : tout le site est mis en cache pour fonctionner sans réseau.
// Chaque fichier est téléchargé avec ?v=<version> pour ne jamais reprendre une ancienne copie.
const VERSION = '1.42';
const CACHE = 'centrage-dash8-' + VERSION;
const FICHIERS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'vendor/pdf-lib.min.js',
  'icones/app-16.png', 'icones/app-32.png', 'icones/app-152.png', 'icones/app-167.png', 'icones/app-180.png',
  'icones/app-192.png', 'icones/app-512.png',
  'js/app.js', 'js/version.js', 'js/moteur.js', 'js/donnees.js', 'js/feuille.js', 'js/impression.js', 'js/rendu.js',
  'js/modele-impression.js', 'js/dessins-avion.js', 'js/cabine.js', 'js/cabine-telephone.js', 'js/enveloppe.js', 'js/etat.js', 'js/stockage.js', 'js/suivi.js', 'js/psc.js', 'js/missions.js', 'js/sauvegarde.js', 'js/saisie.js', 'js/reprise.js', 'js/sieges.js', 'js/synchro.js', 'js/soutes-max.js',
  'images/avion-page1.jpg',
];

self.addEventListener('install', ev => {
  ev.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(FICHIERS.map(async f => {
      const r = await fetch(f + (f.includes('?') ? '&' : '?') + 'v=' + VERSION, { cache: 'reload' });
      if (!r.ok) throw new Error('Téléchargement impossible : ' + f);
      await c.put(f, r);
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', ev => {
  ev.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', ev => {
  if (ev.request.method !== 'GET') return;
  ev.respondWith((async () => {
    const c = await caches.open(CACHE);
    const r = await c.match(ev.request, { ignoreSearch: true });
    if (r) return r;
    try { return await fetch(ev.request); } catch (e) {
      if (ev.request.mode === 'navigate') return (await c.match('index.html')) || Response.error();
      throw e;
    }
  })());
});
