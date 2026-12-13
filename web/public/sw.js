const CACHE = 'freelang-v13'
const OFFLINE_APP = 'freelang-offline-app-v1'
const OFFLINE_AUDIO = 'freelang-offline-audio-v1'
const DICTIONARY = 'freelang-dictionary-v1'
const MAX_DICTIONARY_ENTRIES = 300

self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(['/']))
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('freelang-v') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

function validAsset(path, response) {
  const type = response?.headers.get('content-type') ?? ''
  return response?.status === 200 && (!path.endsWith('.js') || /(?:java|ecma)script/i.test(type))
    && (!path.endsWith('.css') || type.toLowerCase().includes('text/css'))
}

async function cachedShell() {
  try {
    const info = await (await caches.open(OFFLINE_APP)).match('/__offline__/app-info')
    const pack = info ? await info.json() : null
    if (typeof pack?.cacheName === 'string' && pack.cacheName.startsWith(`${OFFLINE_APP}-`)
      && Array.isArray(pack.assets) && pack.assets.includes('/') && await caches.has(pack.cacheName)) {
      const cache = await caches.open(pack.cacheName)
      const paths = new Set((await cache.keys()).map(request => {
        const url = new URL(request.url)
        return url.pathname + url.search
      }))
      if (pack.assets.every(path => typeof path === 'string' && paths.has(path))) {
        const executableAssets = pack.assets.filter(path => /\.(?:js|css)$/.test(path))
        const valid = await Promise.all(executableAssets.map(async path => {
          const response = await cache.match(path)
          return validAsset(path, response)
        }))
        const pinned = await cache.match('/')
        if (pinned?.ok && valid.every(Boolean)) return pinned
      }
    }
  } catch { /* A damaged explicit pack must not hide a usable runtime shell. */ }
  return (await caches.open(CACHE)).match('/')
}

/** Keep recent lookups; the oldest are dropped first. */
async function saveDictionaryEntry(request, response) {
  const cache = await caches.open(DICTIONARY)
  await cache.put(request, response)
  const keys = await cache.keys()
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_DICTIONARY_ENTRIES)).map(key => cache.delete(key)))
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return

  const url = new URL(e.request.url)

  // Semantic recording URLs remain playable after a reload without catalog discovery.
  if (url.origin === self.location.origin && url.pathname === '/__offline__/speech') {
    e.respondWith((async () => {
      const cached = await (await caches.open(OFFLINE_AUDIO)).match(e.request.url)
      if (!cached) return new Response('Recording not downloaded', { status: 404 })
      const range = e.request.headers.get('range')
      if (!range) return cached
      const bytes = await cached.arrayBuffer()
      const match = /^bytes=(\d*)-(\d*)$/.exec(range)
      if (!match || (!match[1] && !match[2])) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${bytes.byteLength}` } })
      const start = match[1] ? Number(match[1]) : Math.max(0, bytes.byteLength - Number(match[2]))
      const end = match[1] && match[2] ? Math.min(Number(match[2]), bytes.byteLength - 1) : bytes.byteLength - 1
      if (start > end || start >= bytes.byteLength) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${bytes.byteLength}` } })
      const headers = new Headers(cached.headers)
      headers.set('Content-Range', `bytes ${start}-${end}/${bytes.byteLength}`)
      headers.set('Content-Length', String(end - start + 1))
      headers.set('Accept-Ranges', 'bytes')
      return new Response(bytes.slice(start, end + 1), { status: 206, headers })
    })())
    return
  }

  // Standalone files, including the audio diagnostic, keep their own cache key.
  const appNavigation = url.pathname === '/index.html' || !/\.[^/]+$/.test(url.pathname)

  // SPA navigation: always network-first, never serve stale index.html
  if (e.request.mode === 'navigate' && url.origin === self.location.origin && appNavigation) {
    e.respondWith(
      fetch(e.request)
        .then(async (res) => {
          if (!res.ok || !res.headers.get('content-type')?.includes('text/html')) return await cachedShell() || res
          const clone = res.clone()
          e.waitUntil(caches.open(CACHE).then((cache) => cache.put('/', clone)).catch(() => {}))
          return res
        })
        .catch(() => cachedShell())
    )
    return
  }

  // Hashed assets (contain hash in filename): cache-first (immutable)
  if (url.origin === self.location.origin && url.pathname.match(/\/assets\/.+-[a-zA-Z0-9_-]{8}\./)) {
    e.respondWith(
      caches.match(e.request).then(async (cached) => {
        if (validAsset(url.pathname, cached)) return cached
        // Older versions may have cached an HTML rewrite under a missing chunk
        // URL. Prefer another valid copy instead of letting that entry shadow it.
        if (cached) for (const name of await caches.keys()) {
          const candidate = await (await caches.open(name)).match(e.request)
          if (validAsset(url.pathname, candidate)) return candidate
        }
        return fetch(e.request).then((res) => {
          if (validAsset(url.pathname, res)) {
            const clone = res.clone()
            e.waitUntil(caches.open(CACHE).then((cache) => cache.put(e.request, clone)).catch(() => {}))
          }
          return res
        })
      })
    )
    return
  }

  // Dictionary proxy: network-first, keeping words already looked up for offline use
  if (url.pathname === '/api/dictionary') {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res.status === 200) {
            const clone = res.clone()
            e.waitUntil(saveDictionaryEntry(e.request, clone).catch(() => {}))
          }
          return res
        })
        .catch(async () => await (await caches.open(DICTIONARY)).match(e.request) || Response.error())
    )
    return
  }

  // Other assets: network-first
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        // Media uses Range requests; Cache.put rejects partial (206) responses.
        if (res.status === 200 && url.origin === self.location.origin) {
          const clone = res.clone()
          e.waitUntil(caches.open(CACHE).then((cache) => cache.put(e.request, clone)).catch(() => {}))
        }
        return res
      })
      .catch(() => caches.match(e.request))
  )
})
