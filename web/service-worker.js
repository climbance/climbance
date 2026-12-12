// The build prepends version and the public files with their integrity hashes.
const prefix = 'climb-shell-'
const cacheName = prefix + version
const files = new Set(assets.map(([path]) => path))

// addAll is atomic. A missing chunk served as index.html also fails integrity.
self.addEventListener('install', (event) => {
  const requests = assets.map(([path, integrity]) => new Request(path, {
    integrity, cache: 'no-store', credentials: 'omit', redirect: 'error',
  }))
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(requests)))
})

// No skipWaiting. Keep serving the previous build until its last window closes.
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const { origin, pathname } = new URL(request.url)
  if (origin !== self.location.origin || pathname === '/api' || pathname.startsWith('/api/')) return
  const file = files.has(pathname) ? pathname : request.mode === 'navigate' ? '/index.html' : null
  if (!file) return
  event.respondWith(caches.open(cacheName).then(async (cache) =>
    (await cache.match(file)) ?? fetch(request),
  ))
})
