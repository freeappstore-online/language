const CACHE = 'freelang-v12'
const OFFLINE_APP = 'freelang-offline-app-v1'
const OFFLINE_AUDIO = 'freelang-offline-audio-v1'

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
        .then((res) => {
          const clone = res.clone()
          caches.open(CACHE).then((cache) => cache.put('/', clone))
          return res
        })
        .catch(async () => {
          const info = await (await caches.open(OFFLINE_APP)).match('/__offline__/app-info')
          const pack = info ? await info.json() : null
          return (pack && await (await caches.open(pack.cacheName)).match('/')) || caches.match('/')
        })
    )
    return
  }

  // Hashed assets (contain hash in filename): cache-first (immutable)
  if (url.origin === self.location.origin && url.pathname.match(/\/assets\/.+-[a-zA-Z0-9_-]{8}\./)) {
    e.respondWith(
      caches.match(e.request).then((cached) => {
        if (cached) return cached
        return fetch(e.request).then((res) => {
          if (res.status === 200) {
            const clone = res.clone()
            caches.open(CACHE).then((cache) => cache.put(e.request, clone))
          }
          return res
        })
      })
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
          caches.open(CACHE).then((cache) => cache.put(e.request, clone))
        }
        return res
      })
      .catch(() => caches.match(e.request))
  )
})
