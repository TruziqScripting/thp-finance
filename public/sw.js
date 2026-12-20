const CACHE = 'thp-finance-v10';
const SHELL = [
  './',
  'index.html',
  'theme.js',
  'config.js',
  'fonts.css',
  'manifest.webmanifest',
  'assets/brand/logos/thp-mark-current.svg',
  'assets/brand/logos/thp-wordmark-horizontal-current.svg',
  'assets/fonts/ClashDisplay-500.woff2',
  'assets/fonts/ClashDisplay-600.woff2',
  'assets/fonts/ClashDisplay-700.woff2',
  'assets/fonts/Urbanist-latin.woff2',
  'assets/fonts/Urbanist-latin-ext.woff2',
  'icons/icon-192-v5.png',
  'icons/icon-512-v5.png',
  'icons/apple-touch-icon-v5.png',
  'icons/favicon-32-v5.png'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  const u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then((res) => {
      const c = res.clone();
      caches.open(CACHE).then((x) => x.put('index.html', c));
      return res;
    }).catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then((res) => {
    if (res.ok) {
      const c = res.clone();
      caches.open(CACHE).then((x) => x.put(r, c));
    }
    return res;
  })));
});
