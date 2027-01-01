// Keeps the app's own files on the phone, so that it opens without a connection. npm run ship sets the version.
const VERSION = '979a90f12e1b';
const FILES = ['./', 'index.html', 'style.css', 'config.js', 'manifest.webmanifest', 'js/app.js', 'js/rules.js', 'js/store.js', 'js/screens.js', 'js/timeline.js', 'js/map.js', 'js/forms.js', 'js/media.js', 'js/chat.js',
  'vendor/firebase.js', 'vendor/mediabunny.js', 'vendor/barlow-500.woff2', 'vendor/barlow-700.woff2', 'vendor/barlow-500-ext.woff2', 'vendor/barlow-700-ext.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-512-maskable.png', 'tests/sample-backup.json'];
const NAME = 'planner-' + VERSION, home = new URL('./', self.registration?.scope || location.href);

self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'}))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith('planner-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'next') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== home.origin || !u.pathname.startsWith(home.pathname)) return;   // Firebase's requests are left alone
  const want = e.request.mode === 'navigate' && (u.pathname === home.pathname || u.pathname === home.pathname + 'index.html') ? 'index.html' : u.pathname;
  e.respondWith(caches.open(NAME).then(c => c.match(new URL(want, home), {ignoreSearch: true})).then(r => r || fetch(e.request)));
});
