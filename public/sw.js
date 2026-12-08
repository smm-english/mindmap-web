const CACHE_PREFIX = 'mindloom-static-'
const META_CACHE = 'mindloom-meta'
const META_KEY = new URL('__active_build__', self.registration.scope).href
const APP_SHELL = self.registration.scope

function manifestAssets(manifest) {
  const assets = new Set([
    APP_SHELL,
    new URL('manifest.webmanifest', self.registration.scope).href,
    new URL('mindloom.svg', self.registration.scope).href,
    new URL('pwa-192.png', self.registration.scope).href,
    new URL('pwa-512.png', self.registration.scope).href,
  ])
  for (const entry of Object.values(manifest)) {
    if (!entry || typeof entry !== 'object') continue
    const css = Array.isArray(entry.css) ? entry.css : []
    const entryAssets = Array.isArray(entry.assets) ? entry.assets : []
    for (const path of [entry.file, ...css, ...entryAssets]) {
      if (typeof path === 'string') assets.add(new URL(path, self.registration.scope).href)
    }
  }
  return assets
}

async function buildCacheName(manifestText) {
  const bytes = new TextEncoder().encode(manifestText)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const suffix = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16)
  return `${CACHE_PREFIX}${suffix}`
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const manifestUrl = new URL('mindloom-build.json', self.registration.scope)
    const manifestResponse = await fetch(manifestUrl)
    if (!manifestResponse.ok) throw new Error('Mindloom build manifest could not be loaded.')
    const manifestText = await manifestResponse.text()
    const manifest = JSON.parse(manifestText)
    const cacheName = await buildCacheName(manifestText)
    const assets = manifestAssets(manifest)
    const cache = await caches.open(cacheName)
    await cache.addAll([...assets])
    const metadata = await caches.open(META_CACHE)
    await metadata.put(META_KEY, new Response(cacheName))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const metadata = await caches.open(META_CACHE)
    const activeName = await metadata.match(META_KEY).then((response) => response?.text())
    const cacheNames = await caches.keys()
    await Promise.all(cacheNames
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== activeName)
      .map((name) => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  event.respondWith((async () => {
    const metadata = await caches.open(META_CACHE)
    const cacheName = await metadata.match(META_KEY).then((response) => response?.text())
    const cache = await caches.open(cacheName ?? `${CACHE_PREFIX}fallback`)
    if (request.mode === 'navigate') {
      try {
        const response = await fetch(request)
        if (response.ok) {
          await cache.put(request, response.clone())
          try {
            const manifestUrl = new URL('mindloom-build.json', self.registration.scope)
            const latestManifest = await fetch(manifestUrl, { cache: 'no-store' })
            if (latestManifest.ok) {
              const assets = manifestAssets(await latestManifest.json())
              await Promise.all([...assets].map(async (assetUrl) => {
                if (await cache.match(assetUrl)) return
                const asset = await fetch(assetUrl)
                if (asset.ok) await cache.put(assetUrl, asset)
              }))
            }
          } catch (error) {
            console.warn('Mindloom could not refresh its offline assets.', error)
          }
        }
        return response
      } catch {
        return await cache.match(request) ?? await cache.match(APP_SHELL)
      }
    }

    const cached = await cache.match(request)
    if (cached) return cached
    const response = await fetch(request)
    if (response.ok) await cache.put(request, response.clone())
    return response
  })())
})
