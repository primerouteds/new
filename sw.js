const CACHE = 'primeroute-v2';

const PRECACHE = [
  'index.html',
  'tracking.html',
  'login.html',
  'css/variables.css',
  'css/main.css',
  'img/logo-full.jpg',
  'img/logo-icon.png',
  'img/icon-192.png',
  'img/icon-512.png',
  'manifest.json'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (e.request.url.includes('firebaseio.com') ||
      e.request.url.includes('googleapis.com')  ||
      e.request.url.includes('gstatic.com'))     return;

  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res.ok && e.request.url.match(/\.(html|css|js|png|jpg|json)$/)) {
          caches.open(CACHE).then(c => c.put(e.request, res.clone()));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then(cached => cached || caches.match('index.html')))
  );
});
