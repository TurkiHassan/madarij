const cacheName = __READING_CACHE_NAME__
const fileNames = __READING_FILES__
const cachePrefix = 'madarij-offline:'
const scope = self.registration.scope
const offlineFiles = new Set(fileNames.map((name) => new URL(name, scope).href))
const home = new URL('index.html', scope).href

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([...offlineFiles])))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith(cachePrefix) && key !== cacheName).map((key) => caches.delete(key)),
    )).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(cacheName)
      return await cache.match(home) ?? Response.error()
    }))
  } else if (offlineFiles.has(request.url)) {
    event.respondWith(caches.open(cacheName).then(async (cache) => await cache.match(request, { ignoreVary: true }) ?? fetch(request)))
  }
})
