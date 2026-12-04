// ============ Service Worker · 美股期权教程 PWA ============
// network-first 策略（开发期确保拿最新），回退缓存；仅缓存本地静态资源
const CACHE_NAME = 'us-options-guide-v6';
const ASSETS = [
  './',
  './index.html',
  './app.js',
  './charts.js',
  './lesson-charts.js',
  './content-chunks/content-core.js',
  './content-chunks/content-loader.js',
  './manifest.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      // 分片正文按需缓存；core/loader 预缓存
      Promise.allSettled(ASSETS.map(url => cache.add(url)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys =>
      // 删除所有旧版本缓存
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  // 只处理 GET
  if (req.method !== 'GET') return;
  // 只处理同源
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 网络优先：先尝试网络拿最新，失败再用缓存
  e.respondWith(
    fetch(req).then(resp => {
      if (resp && resp.status === 200) {
        const clone = resp.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(req, clone)).catch(() => {});
      }
      return resp;
    }).catch(() => caches.match(req).then(cached => cached || caches.match('./index.html')))
  );
});
