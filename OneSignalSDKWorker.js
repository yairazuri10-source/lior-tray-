// LIOR TRAY service worker.
// One worker for both jobs, because OneSignal and the app share the "/" scope:
//   1. Push notifications (OneSignal SDK, imported below)
//   2. Offline support: the app shell is cached so the app opens without a connection.
// API calls (/api/*) are never cached.

try {
  importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js');
} catch (e) {
  // Offline on first install: push will attach on the next update.
}

const CACHE = 'lior-tray-shell-v13';
const SHELL = [
  '/',
  '/index.html',
  '/css/app.css',
  '/css/board.css',
  '/js/profile.js',
  '/js/icons.js',
  '/js/motion.js',
  '/js/board.js',
  '/js/app.js',
  '/js/a11y.js',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/img/3d/iron.webp',
  '/img/3d/iron-s.webp',
  '/img/3d/avocado.webp',
  '/img/3d/avocado-s.webp',
  '/img/3d/fish.webp',
  '/img/3d/fish-s.webp',
  '/img/3d/chicken.webp',
  '/img/3d/chicken-s.webp',
  '/img/3d/potato.webp',
  '/img/3d/potato-s.webp',
  '/img/3d/pan.webp',
  '/img/3d/pan-s.webp',
  '/img/3d/rice.webp',
  '/img/3d/rice-s.webp',
  '/img/3d/oats.webp',
  '/img/3d/oats-s.webp',
  '/img/3d/meatballs.webp',
  '/img/3d/meatballs-s.webp',
  '/img/3d/probiotic.webp',
  '/img/3d/probiotic-s.webp',
  '/img/3d/magnesium.webp',
  '/img/3d/magnesium-s.webp',
  '/img/3d/zinc.webp',
  '/img/3d/zinc-s.webp',
  '/img/3d/d3.webp',
  '/img/3d/d3-s.webp',
  '/img/3d/b12.webp',
  '/img/3d/b12-s.webp',
  '/img/3d/b12a.webp',
  '/img/3d/b12a-s.webp',
  '/img/3d/b12b.webp',
  '/img/3d/b12b-s.webp',
  '/img/3d/great.webp',
  '/img/3d/great-s.webp',
  '/img/3d/tired.webp',
  '/img/3d/tired-s.webp',
  '/img/3d/lowSugar.webp',
  '/img/3d/lowSugar-s.webp',
  '/img/3d/nausea.webp',
  '/img/3d/nausea-s.webp',
  '/img/3d/ring.webp',
  '/img/3d/ring-s.webp',
  '/img/3d/bead.webp',
  '/img/3d/check.webp',
  '/img/3d/check-s.webp',
  '/img/3d/flame.webp',
  '/img/3d/flame-s.webp',
  '/img/3d/glass.webp',
  '/img/3d/lemon.webp',
  '/img/3d/lemon-s.webp',
  '/img/3d/egg.webp',
  '/img/3d/egg-s.webp',
  '/img/3d/apple.webp',
  '/img/3d/apple-s.webp',
  '/img/3d/bowl.webp',
  '/img/3d/bowl-s.webp',
  '/img/3d/toast.webp',
  '/img/3d/toast-s.webp',
  '/img/3d/tea.webp'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('lior-tray-shell-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never cache private data or push traffic.
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) return;
  if (/onesignal\.com$/.test(url.hostname)) return;

  // Fonts: cache first (they never change).
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      }))
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // App files: network first so updates arrive immediately, cache when offline.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('/index.html') : undefined)))
  );
});
