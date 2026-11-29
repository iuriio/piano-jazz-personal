// keytrainer pocket, offline.
//
// The page itself: network first, so a deploy shows up on the next open; the
// cached copy only when there is no network. Built assets have a content hash
// in their name, so once fetched they never change: cache first. The piano
// samples already sit in the Cache API (sound/sampled.ts) and are left alone.

const CACHE = 'pocket-v1'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== location.origin) return

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put('/pocket/', copy))
          return res
        })
        .catch(() => caches.match('/pocket/')),
    )
    return
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/pocket/')) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone()
              caches.open(CACHE).then((c) => c.put(req, copy))
            }
            return res
          }),
      ),
    )
  }
})
