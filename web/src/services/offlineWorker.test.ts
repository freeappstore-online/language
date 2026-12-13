import { beforeEach, expect, it, vi } from 'vitest'
import source from '../../public/sw.js?raw'
import { memoryCaches } from '../test/offlineCache.ts'

type WorkerEvent = { request: Request; waitUntil: (promise: Promise<unknown>) => void; respondWith: (promise: Promise<Response | undefined>) => void }
let handlers: Map<string, (event: WorkerEvent) => void>
let storage: ReturnType<typeof memoryCaches>
let network: ReturnType<typeof vi.fn>
beforeEach(() => {
  storage = memoryCaches()
  handlers = new Map()
  const worker = { location: { origin: 'http://localhost' }, clients: { claim: vi.fn() }, addEventListener: (type: string, handler: (event: WorkerEvent) => void) => handlers.set(type, handler) }
  network = vi.fn().mockRejectedValue(new Error('offline'))
  new Function('self', 'caches', 'fetch', source)(worker, storage, network)
})

function fetchThroughWorker(request: Request): Promise<Response | undefined> {
  return new Promise((resolve, reject) => {
    handlers.get('fetch')!({ request, respondWith: promise => { void promise.then(resolve, reject) }, waitUntil: () => {} })
  })
}

it('preserves explicit lesson/audio packs and unrelated caches during activation', async () => {
  for (const name of ['freelang-v11', 'freelang-v12', 'freelang-v13', 'freelang-offline-app-v1', 'freelang-offline-app-v1-build', 'freelang-offline-audio-v1', 'unrelated-cache']) await storage.open(name)
  await new Promise<void>(resolve => handlers.get('activate')!({ request: {} as Request, respondWith: () => {}, waitUntil: promise => { void promise.then(() => resolve()) } }))
  expect(await storage.keys()).toEqual(['freelang-v13', 'freelang-offline-app-v1', 'freelang-offline-app-v1-build', 'freelang-offline-audio-v1', 'unrelated-cache'])
})

it('serves the completed pinned shell after runtime cache removal for any app navigation', async () => {
  await (await storage.open('freelang-offline-app-v1')).put('/__offline__/app-info', new Response(JSON.stringify({ cacheName: 'freelang-offline-app-v1-build', assets: ['/'] })))
  await (await storage.open('freelang-offline-app-v1-build')).put('/', new Response('pinned shell'))
  const response = await fetchThroughWorker({ method: 'GET', url: 'http://localhost/cards?level=21', mode: 'navigate' } as Request)
  expect(await response?.text()).toBe('pinned shell')
})

it('serves offline recordings with full, bounded, and suffix Range requests and rejects invalid ranges', async () => {
  const url = 'http://localhost/__offline__/speech?lang=en&text=hello'
  await (await storage.open('freelang-offline-audio-v1')).put(url, new Response('0123456789', { headers: { 'content-type': 'audio/mp4', 'content-length': '10' } }))
  expect(await (await fetchThroughWorker(new Request(url)))?.text()).toBe('0123456789')
  for (const [range, expected, contentRange] of [['bytes=2-5', '2345', 'bytes 2-5/10'], ['bytes=7-', '789', 'bytes 7-9/10'], ['bytes=-3', '789', 'bytes 7-9/10']]) {
    const response = await fetchThroughWorker(new Request(url, { headers: { Range: range } }))
    expect(response?.status).toBe(206)
    expect(response?.headers.get('content-range')).toBe(contentRange)
    expect(await response?.text()).toBe(expected)
  }
  expect((await fetchThroughWorker(new Request(url, { headers: { Range: 'bytes=11-20' } })))?.status).toBe(416)
  expect((await fetchThroughWorker(new Request(url + 'missing')))?.status).toBe(404)
})


it('keeps the good runtime shell when navigation returns a server error', async () => {
  await (await storage.open('freelang-v13')).put('/', new Response('good shell', { headers: { 'content-type': 'text/html' } }))
  network.mockResolvedValue(new Response('upstream failed', { status: 503, headers: { 'content-type': 'text/html' } }))
  const response = await fetchThroughWorker({ method: 'GET', url: 'http://localhost/cards', mode: 'navigate' } as Request)
  expect(await response?.text()).toBe('good shell')
  expect(await (await storage.match('/'))?.text()).toBe('good shell')
})

it('falls back to the runtime shell if the pinned pack metadata is corrupt', async () => {
  await (await storage.open('freelang-offline-app-v1')).put('/__offline__/app-info', new Response('{broken'))
  await (await storage.open('freelang-v13')).put('/', new Response('runtime shell'))
  const response = await fetchThroughWorker({ method: 'GET', url: 'http://localhost/cards', mode: 'navigate' } as Request)
  expect(await response?.text()).toBe('runtime shell')
})


it('uses the runtime shell when the pinned pack has lost one of its assets', async () => {
  await (await storage.open('freelang-offline-app-v1')).put('/__offline__/app-info', new Response(JSON.stringify({ cacheName: 'freelang-offline-app-v1-build', assets: ['/', '/assets/missing.js'] })))
  await (await storage.open('freelang-offline-app-v1-build')).put('/', new Response('incomplete pinned shell'))
  await (await storage.open('freelang-v13')).put('/', new Response('runtime shell'))
  const response = await fetchThroughWorker({ method: 'GET', url: 'http://localhost/cards', mode: 'navigate' } as Request)
  expect(await response?.text()).toBe('runtime shell')
})


it('does not let a cached HTML rewrite shadow a valid offline JavaScript chunk', async () => {
  const url = 'http://localhost/assets/chunk-abcdefgh.js'
  await (await storage.open('freelang-offline-app-v1-bad')).put(url, new Response('<html>wrong</html>', { headers: { 'content-type': 'text/html' } }))
  await (await storage.open('freelang-v13')).put(url, new Response('valid code', { headers: { 'content-type': 'application/javascript' } }))
  const response = await fetchThroughWorker(new Request(url))
  expect(await response?.text()).toBe('valid code')
})

it('keeps successful dictionary results for offline lookups', async () => {
  const url = 'https://freelang-api.example/api/dictionary?url=casa'
  network.mockResolvedValueOnce(new Response('definition'))
  expect(await (await fetchThroughWorker(new Request(url)))?.text()).toBe('definition')
  await vi.waitFor(async () => expect(await storage.has('freelang-dictionary-v1')).toBe(true))
  expect(await (await fetchThroughWorker(new Request(url)))?.text()).toBe('definition')
  expect((await fetchThroughWorker(new Request(`${url}-unknown`)))?.type).toBe('error')
})

it('drops the oldest dictionary results beyond the limit', async () => {
  const cache = await storage.open('freelang-dictionary-v1')
  const url = (index: number) => `https://freelang-api.example/api/dictionary?url=word-${index}`
  for (let index = 0; index < 300; index++) await cache.put(url(index), new Response('old'))
  network.mockResolvedValueOnce(new Response('new'))
  await fetchThroughWorker(new Request(url(300)))
  await vi.waitFor(async () => expect(await cache.match(url(0))).toBeUndefined())
  expect(await cache.keys()).toHaveLength(300)
  expect(await (await cache.match(url(300)))?.text()).toBe('new')
})
