import { beforeEach, expect, it, vi } from 'vitest'
import source from '../../public/sw.js?raw'
import { memoryCaches } from '../test/offlineCache.ts'

type WorkerEvent = { request: Request; waitUntil: (promise: Promise<unknown>) => void; respondWith: (promise: Promise<Response | undefined>) => void }
let handlers: Map<string, (event: WorkerEvent) => void>
let storage: ReturnType<typeof memoryCaches>
beforeEach(() => {
  storage = memoryCaches()
  handlers = new Map()
  const worker = { location: { origin: 'http://localhost' }, clients: { claim: vi.fn() }, addEventListener: (type: string, handler: (event: WorkerEvent) => void) => handlers.set(type, handler) }
  new Function('self', 'caches', 'fetch', source)(worker, storage, vi.fn().mockRejectedValue(new Error('offline')))
})

function fetchThroughWorker(request: Request): Promise<Response | undefined> {
  return new Promise(resolve => {
    handlers.get('fetch')!({ request, respondWith: promise => { void promise.then(resolve) }, waitUntil: () => {} })
  })
}

it('preserves explicit lesson/audio packs and unrelated caches during activation', async () => {
  for (const name of ['freelang-v11', 'freelang-v12', 'freelang-offline-app-v1', 'freelang-offline-app-v1-build', 'freelang-offline-audio-v1', 'unrelated-cache']) await storage.open(name)
  await new Promise<void>(resolve => handlers.get('activate')!({ request: {} as Request, respondWith: () => {}, waitUntil: promise => { void promise.then(() => resolve()) } }))
  expect(await storage.keys()).toEqual(['freelang-v12', 'freelang-offline-app-v1', 'freelang-offline-app-v1-build', 'freelang-offline-audio-v1', 'unrelated-cache'])
})

it('serves the completed pinned shell after runtime cache removal for any app navigation', async () => {
  await (await storage.open('freelang-offline-app-v1')).put('/__offline__/app-info', new Response(JSON.stringify({ cacheName: 'freelang-offline-app-v1-build' })))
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
