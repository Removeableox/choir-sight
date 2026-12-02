/* Choir Sight service worker — cache shell + hashed assets; network-first HTML. */
const SHELL_CACHE = 'choir-sight-shell-v2'
const ASSET_CACHE = 'choir-sight-assets-v2'
const SHELL_URLS = ['./', './index.html', './manifest.webmanifest']

function isHashedAsset(url) {
  try {
    const u = new URL(url)
    if (u.origin !== self.location.origin) return false
    // Vite hashed bundles: /assets/index-AbCdEf12.js
    return /\/assets\/[^/]+\.[a-z0-9]{6,}\.(js|css)$/i.test(u.pathname)
  } catch {
    return false
  }
}

function isNavigation(req) {
  return (
    req.mode === 'navigate' ||
    (req.method === 'GET' && (req.headers.get('accept') || '').includes('text/html'))
  )
}

function offlineShell() {
  const body = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Choir Sight — offline</title>
  <style>
    body{margin:0;font-family:system-ui,sans-serif;background:#0b1020;color:#e8eefc;
      display:grid;place-items:center;min-height:100vh;padding:1.5rem;text-align:center}
    .card{max-width:26rem;border:2px solid #5a6d9a;border-radius:14px;padding:1.25rem 1.4rem;background:#121a33}
    h1{font-size:1.25rem;margin:0 0 .5rem}
    p{margin:.4rem 0;color:#9aa8c7;line-height:1.4}
    button{margin-top:.9rem;min-height:2.75rem;padding:.55rem 1rem;border-radius:10px;
      border:2px solid #5a6d9a;background:#1a2448;color:#e8eefc;font-weight:700;cursor:pointer}
  </style>
</head>
<body>
  <div class="card" role="alert" data-offline-shell="1">
    <h1>You’re offline</h1>
    <p>Choir Sight couldn’t load the app shell. Your progress on this device is still saved — reconnect and reload to practice.</p>
    <p>We won’t reset your welcome or wipe local progress just because the network is down.</p>
    <button type="button" onclick="location.reload()">Try again</button>
  </div>
</body>
</html>`
  return new Response(body, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_URLS).catch(() => undefined)),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== SHELL_CACHE && k !== ASSET_CACHE)
          .map((k) => caches.delete(k)),
      ),
    ),
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return

  // Hashed JS/CSS: cache after first success; serve cache when offline.
  if (isHashedAsset(req.url)) {
    event.respondWith(
      caches.open(ASSET_CACHE).then(async (cache) => {
        const cached = await cache.match(req)
        try {
          const res = await fetch(req)
          if (res.ok) cache.put(req, res.clone()).catch(() => undefined)
          return res
        } catch {
          if (cached) return cached
          throw new Error('asset offline miss')
        }
      }),
    )
    return
  }

  // Navigations / HTML: network first so deploys update; cached shell fallback;
  // honest offline page if nothing is cached (never a blank silent re-onboard).
  if (isNavigation(req)) {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req)
          if (res.ok) {
            const cache = await caches.open(SHELL_CACHE)
            cache.put('./index.html', res.clone()).catch(() => undefined)
            cache.put('./', res.clone()).catch(() => undefined)
          }
          return res
        } catch {
          const cache = await caches.open(SHELL_CACHE)
          const cached =
            (await cache.match('./index.html')) ||
            (await cache.match('./')) ||
            (await cache.match(req))
          return cached || offlineShell()
        }
      })(),
    )
    return
  }

  // Other same-origin GETs: network with cache fallback; cache successful responses.
  if (req.url.startsWith(self.location.origin)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE)
        try {
          const res = await fetch(req)
          if (res.ok) cache.put(req, res.clone()).catch(() => undefined)
          return res
        } catch {
          const cached = await cache.match(req)
          if (cached) return cached
          throw new Error('offline miss')
        }
      })(),
    )
  }
})
