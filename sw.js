// Al publicar cambios, sube VERSION: así el celular descarga la app nueva.
const VERSION = 7;
const CACHE = 'misfinanzas-' + VERSION;
const ARCHIVOS = ['./', 'index.html', 'estilos.css', 'app.js', 'finanzas.js', 'manifest.webmanifest',
  'gym.css', 'gym-vista.js', 'gym.js', 'ejercicios.js', 'mapa.js',
  'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys()
    .then(claves => Promise.all(claves.filter(k => k.startsWith('misfinanzas-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', ev => {
  const { request } = ev;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  ev.respondWith(caches.open(CACHE).then(async c =>
    await c.match(request, { ignoreSearch: true })
    ?? (request.mode === 'navigate' ? await c.match('index.html') : undefined)
    ?? fetch(request)));
});
