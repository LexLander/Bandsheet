// Тримає сторінку сцени та її файли на пристрої. Реєструє lib/offlinePage.ts.
const CACHE = 'stage-v1'
const NETWORK_WAIT_MS = 4000

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('message', (event) => {
  if (event.data?.type === 'keep') event.waitUntil(keep(event.data))
})

// Спершу файли, потім сторінка: збережена сторінка завжди має все потрібне.
async function keep({ page, assets }) {
  const cache = await caches.open(CACHE)
  const kept = new Set((await cache.keys()).map((request) => request.url))
  await cache.addAll(assets.filter((url) => !kept.has(url)))
  const response = await fetch(page, { cache: 'no-cache' })
  if (!response.ok || response.redirected) return
  await cache.put(page, response)
  // Файли попередніх версій більше не потрібні.
  const needed = new Set([...assets, new URL(page, self.location.origin).href])
  for (const request of await cache.keys()) {
    if (!needed.has(request.url)) await cache.delete(request)
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate') event.respondWith(openPage(request, url.pathname))
  else if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(caches.match(request).then((kept) => kept ?? fetch(request)))
  }
})

// Мережа має перевагу, але слабкий сигнал не повинен тримати порожній екран.
async function openPage(request, path) {
  const kept = await caches.match(path)
  const network = fetch(request)
  if (!kept) return network
  const wait = new Promise((resolve) => setTimeout(() => resolve(kept), NETWORK_WAIT_MS))
  return Promise.race([network.catch(() => kept), wait])
}
