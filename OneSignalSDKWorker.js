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
  '/img/3d/iron-m.webp',
  '/img/3d/avocado.webp',
  '/img/3d/avocado-m.webp',
  '/img/3d/fish.webp',
  '/img/3d/fish-m.webp',
  '/img/3d/chicken.webp',
  '/img/3d/chicken-m.webp',
  '/img/3d/potato.webp',
  '/img/3d/potato-m.webp',
  '/img/3d/pan.webp',
  '/img/3d/pan-m.webp',
  '/img/3d/rice.webp',
  '/img/3d/rice-m.webp',
  '/img/3d/oats.webp',
  '/img/3d/oats-m.webp',
  '/img/3d/meatballs.webp',
  '/img/3d/meatballs-m.webp',
  '/img/3d/probiotic.webp',
  '/img/3d/probiotic-m.webp',
  '/img/3d/magnesium.webp',
  '/img/3d/magnesium-m.webp',
  '/img/3d/zinc.webp',
  '/img/3d/zinc-m.webp',
  '/img/3d/d3.webp',
  '/img/3d/d3-m.webp',
  '/img/3d/b12.webp',
  '/img/3d/b12-m.webp',
  '/img/3d/b12a.webp',
  '/img/3d/b12a-m.webp',
  '/img/3d/b12b.webp',
  '/img/3d/b12b-m.webp',
  '/img/3d/great.webp',
  '/img/3d/great-m.webp',
  '/img/3d/tired.webp',
  '/img/3d/tired-m.webp',
  '/img/3d/lowSugar.webp',
  '/img/3d/lowSugar-m.webp',
  '/img/3d/nausea.webp',
  '/img/3d/nausea-m.webp',
  '/img/3d/ring.webp',
  '/img/3d/ring-m.webp',
  '/img/3d/bead.webp',
  '/img/3d/check.webp',
  '/img/3d/check-m.webp',
  '/img/3d/flame.webp',
  '/img/3d/flame-m.webp',
  '/img/3d/glass.webp',
  '/img/3d/lemon.webp',
  '/img/3d/lemon-m.webp',
  '/img/3d/egg.webp',
  '/img/3d/egg-m.webp',
  '/img/3d/apple.webp',
  '/img/3d/apple-m.webp',
  '/img/3d/bowl.webp',
  '/img/3d/bowl-m.webp',
  '/img/3d/toast.webp',
  '/img/3d/toast-m.webp',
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
