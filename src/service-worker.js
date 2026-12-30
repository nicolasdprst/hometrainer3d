// Une version reste cohérente pendant toute la sortie. La nouvelle version
// sera activée à la fermeture des anciennes fenêtres, sans forcer le rechargement.
const prefix = 'velosim/' + self.registration.scope + '|'
const cacheName = prefix + '__VERSION__'
const urls = new Set(__FILES__.map(path => new URL(path, self.registration.scope).href))
const environment = new URL('./col-assets/', self.registration.scope).href
const index = new URL('./index.html', self.registration.scope).href

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...urls].map(url => new Request(url, { cache: 'reload' })))))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  url.search = ''
  const key = url.href === self.registration.scope ? index : url.href
  // Le lien de mise à jour ouvre la version du serveur en ligne et reste
  // utilisable au prochain lancement sans réseau.
  if (key === new URL('./rouler.html', self.registration.scope).href) {
    event.respondWith(fetch(request, { cache: 'no-cache' })
      .catch(() => caches.open(cacheName).then(cache => cache.match(index))))
    return
  }
  // Le décor optionnel entre dans le cache au premier passage uniquement.
  if (key.startsWith(environment)) {
    event.respondWith(caches.open(cacheName).then(async cache => {
      const hit = await cache.match(key)
      if (hit) return hit
      const response = await fetch(request)
      if (response.ok) await cache.put(key, response.clone()).catch(() => {})
      return response
    }))
    return
  }
  if (!urls.has(key)) return
  event.respondWith(caches.open(cacheName).then(async cache =>
    (await cache.match(key)) || fetch(request)))
})
