/* Savings Runway: offline support. Bump VERSION whenever a cached file other than index.html changes. */
const VERSION = 'runway-v2';
const ASSETS = ['./', 'index.html', 'manifest.webmanifest', 'xlsx.full.min.js',
  'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-512-maskable.png', 'favicon.png'];
const PAGE = new URL('index.html', self.location).href;
const ROOT = new URL('./', self.location).href;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('runway-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* A navigation must not be answered with a redirected response (Safari and Chrome both refuse it). */
async function clean(res) {
  if (!res || !res.redirected) return res;
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers });
}

async function cachedPage() {
  const c = await caches.open(VERSION);
  return (await c.match(PAGE)) || (await c.match(ROOT)) || (await caches.match(PAGE)) || (await caches.match(ROOT));
}

/* The app page: newest copy from the network when it answers within 3 seconds, otherwise the saved copy. */
function page(req) {
  const path = new URL(req.url).pathname;
  const isApp = path.endsWith('/') || path.endsWith('/index.html');
  const net = fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })).then(async res => {
    if (isApp && res.ok) {
      const c = await caches.open(VERSION);
      const copy = await clean(res.clone());
      await c.put(PAGE, copy.clone());
      await c.put(ROOT, copy);
    }
    return res;
  });
  const timeout = new Promise(r => setTimeout(r, 3000));
  return Promise.race([net.catch(() => null), timeout]).then(async res => {
    if (res && (res.ok || !isApp)) return clean(res);
    const saved = await cachedPage();
    if (saved) return clean(saved);
    return clean(await net);
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  /* The app's update check asks the server directly for the newest page. */
  if (url.searchParams.has('fresh')) return;
  if (req.mode === 'navigate') { e.respondWith(page(req)); return; }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
    if (res.ok && url.pathname.startsWith(new URL('./', self.location).pathname)) {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put(req, copy));
    }
    return res;
  })));
});
