// 画面の部品を端末に残し、圏外でも一瞬で開けるようにする。
// 部品を変えたら CACHE の番号を上げる。GitHub のデータはここでは扱わない。
const CACHE = 'opening-note-v5';
const ASSETS = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './src/app.js', './src/sealed.js', './src/vault.js', './src/github.js', './src/outbox.js', './src/sync.js', './src/derive.js', './src/estimates.js', './src/gantt.js', './src/bundles.js',
  './src/ui/dom.js', './src/ui/home.js', './src/ui/todo.js', './src/ui/gantt.js', './src/ui/memo.js', './src/ui/estimates.js', './src/ui/estimate-form.js', './src/ui/bundles.js', './src/ui/money.js', './src/ui/setup.js',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // 同じ住所のほかのアプリのキャッシュには触れない
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('opening-note-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => (await cache.match(e.request, { ignoreSearch: true })) ?? fetch(e.request)));
});
