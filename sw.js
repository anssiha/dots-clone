// The VERSION line is rewritten by scripts/stamp-version.js from a hash of the
// files below, so every change to the game gets a new cache and an update prompt.
const VERSION = '8ae00608e9';
const CACHE = `plink-${VERSION}`;

const ASSETS = [
  './',
  './index.html',
  './style.css',
  './main.js',
  './game.js',
  './render.js',
  './audio.js',
  './pwa.js',
  './save.js',
  './stats.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  // No skipWaiting here: a new version waits until the player accepts the update.
  // cache: 'reload' bypasses the HTTP cache so GitHub Pages cannot hand us stale files.
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((hit) => hit || fetch(event.request)),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
