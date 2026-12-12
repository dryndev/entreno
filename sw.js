// Service worker: guarda la app en el mÃ³vil para que abra sin conexiÃ³n.
// Cada vez que se cambie algÃºn archivo de la app, hay que subir el nÃºmero de VERSION:
// los mÃ³viles detectan la versiÃ³n nueva y muestran el aviso "Actualizar".
const VERSION = 'entreno-v10';
const ARCHIVOS = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.json', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  // cache: 'reload' = saltarse la cachÃ© HTTP del navegador y bajar siempre lo Ãºltimo
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS.map(u => new Request(u, { cache: 'reload' })))));
});

// La app manda este mensaje cuando el usuario pulsa "Actualizar"
self.addEventListener('message', e => { if (e.data === 'actualizar') self.skipWaiting(); });

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(VERSION)
      .then(c => c.match(req, { ignoreSearch: true }))
      .then(r => r || fetch(req))
  );
});
