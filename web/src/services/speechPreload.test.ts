import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { memoryCaches } from '../test/offlineCache.ts'
import { lookupSharedSpeech } from './sharedSpeech.ts'

vi.mock('./sharedSpeech.ts', () => ({ lookupSharedSpeech: vi.fn() }))
const fetcher = vi.fn<typeof fetch>()
const createObjectURL = vi.fn<(blob: Blob) => string>()
const revokeObjectURL = vi.fn()
const recording = (bytes = 10) => new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'audio/mp4' } })

beforeEach(() => {
  vi.resetModules()
  vi.mocked(lookupSharedSpeech).mockReset().mockImplementation(async text => ({ url: `https://api.freeappstore.online/audio/${text}`, durationMs: 1000 }))
  fetcher.mockReset().mockImplementation(async () => recording())
  createObjectURL.mockReset().mockImplementation(() => `blob:recording-${createObjectURL.mock.calls.length}`)
  revokeObjectURL.mockReset()
  vi.stubGlobal('fetch', fetcher)
  vi.stubGlobal('URL', class extends URL { static createObjectURL = createObjectURL; static revokeObjectURL = revokeObjectURL })
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

it('downloads canonical words once and keeps playable audio beyond the metadata lifetime', async () => {
  const { preloadWordSpeech, getPreloadedSpeech } = await import('./speechPreload.ts')
  await preloadWordSpeech([' Café? ', 'Cafe\u0301?', 'bonjour'], 'fr').done
  expect(lookupSharedSpeech).toHaveBeenCalledTimes(2)
  expect(fetcher).toHaveBeenCalledTimes(2)
  expect(createObjectURL.mock.calls[0][0].type).toBe('audio/mp4')
  vi.useFakeTimers()
  vi.advanceTimersByTime(31_000)
  expect(getPreloadedSpeech('Café?', 'FR')).toEqual(expect.objectContaining({ url: 'blob:recording-1', durationMs: 1000 }))
  await preloadWordSpeech(['Café?'], 'fr').done
  expect(fetcher).toHaveBeenCalledTimes(2)
})

it('prioritizes the current card and limits simultaneous downloads to two', async () => {
  const resolvers: ((response: Response) => void)[] = []
  fetcher.mockImplementation(() => new Promise(resolve => resolvers.push(resolve)))
  const { preloadWordSpeech } = await import('./speechPreload.ts')
  const preloader = preloadWordSpeech(['first', 'second', 'current', 'fourth'], 'en')
  preloader.prioritize('current')
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
    'https://api.freeappstore.online/audio/current', 'https://api.freeappstore.online/audio/first',
  ])
  resolvers[0](recording())
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3))
  resolvers[1](recording())
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(4))
  resolvers[2](recording())
  resolvers[3](recording())
  await preloader.done
})

it('aborts in-flight downloads and stops queued work when leaving the deck', async () => {
  fetcher.mockImplementation((_url, options) => new Promise((_resolve, reject) => {
    options?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
  }))
  const { preloadWordSpeech, getPreloadedSpeech } = await import('./speechPreload.ts')
  const preloader = preloadWordSpeech(['first', 'second', 'third'], 'en')
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
  preloader.stop()
  await preloader.done
  expect(fetcher).toHaveBeenCalledTimes(2)
  expect(fetcher.mock.calls[0][1]?.signal?.aborted).toBe(true)
  expect(getPreloadedSpeech('first', 'en')).toBeNull()
  expect(createObjectURL).not.toHaveBeenCalled()
})

it('bounds retained clips and revokes the least recently used recording', async () => {
  const { preloadWordSpeech, getPreloadedSpeech } = await import('./speechPreload.ts')
  await preloadWordSpeech(Array.from({ length: 64 }, (_, index) => `word${index}`), 'en').done
  getPreloadedSpeech('word0', 'en')
  await preloadWordSpeech(['word64'], 'en').done
  expect(getPreloadedSpeech('word0', 'en')).not.toBeNull()
  expect(getPreloadedSpeech('word1', 'en')).toBeNull()
  expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:recording-2')
})

it('keeps the recording used by active playback alive until released', async () => {
  const { preloadWordSpeech, getPreloadedSpeech, acquirePreloadedSpeech } = await import('./speechPreload.ts')
  await preloadWordSpeech(['playing'], 'en').done
  const lease = acquirePreloadedSpeech('playing', 'en')!
  await preloadWordSpeech(Array.from({ length: 64 }, (_, index) => `word${index}`), 'en').done
  expect(getPreloadedSpeech('playing', 'en')).not.toBeNull()
  expect(revokeObjectURL).not.toHaveBeenCalledWith(lease.clip.url)
  lease.release()
  lease.release()
  await preloadWordSpeech(Array.from({ length: 64 }, (_, index) => `next${index}`), 'en').done
  expect(getPreloadedSpeech('playing', 'en')).toBeNull()
  expect(revokeObjectURL).toHaveBeenCalledWith(lease.clip.url)
})

it('bounds retained bytes and rejects oversized or failed downloads', async () => {
  const { preloadWordSpeech, getPreloadedSpeech } = await import('./speechPreload.ts')
  fetcher.mockImplementation(async () => recording(512 * 1024))
  await preloadWordSpeech(Array.from({ length: 17 }, (_, index) => `word${index}`), 'en').done
  expect(getPreloadedSpeech('word0', 'en')).toBeNull()
  expect(revokeObjectURL).toHaveBeenCalledTimes(1)
  fetcher.mockResolvedValueOnce(recording(512 * 1024 + 1)).mockRejectedValueOnce(new Error('offline'))
  await preloadWordSpeech(['oversized', 'unavailable'], 'en').done
  expect(getPreloadedSpeech('oversized', 'en')).toBeNull()
  expect(getPreloadedSpeech('unavailable', 'en')).toBeNull()
  expect(createObjectURL).toHaveBeenCalledTimes(17)
})

it.each([
  ['HTML error page', () => new Response('<html>Unavailable</html>', { headers: { 'content-type': 'text/html' } })],
  ['missing media type', () => new Response(new Uint8Array(10))],
  ['partial response', () => new Response(new Uint8Array(10), { status: 206, headers: { 'content-type': 'audio/mp4', 'content-range': 'bytes 0-9/20' } })],
  ['partial body marked 200', () => new Response(new Uint8Array(10), { headers: { 'content-type': 'audio/mp4', 'content-range': 'bytes 0-9/20' } })],
  ['truncated body', () => new Response(new Uint8Array(5), { headers: { 'content-type': 'audio/mp4', 'content-length': '10' } })],
] as const)('does not pin a %s as ready audio and can recover on a later preload', async (_name, invalid) => {
  const { preloadWordSpeech, getPreloadedSpeech } = await import('./speechPreload.ts')
  fetcher.mockResolvedValueOnce(invalid())
  await preloadWordSpeech(['hello'], 'en').done
  expect(getPreloadedSpeech('hello', 'en')).toBeNull()
  expect(createObjectURL).not.toHaveBeenCalled()
  await preloadWordSpeech(['hello'], 'en').done
  expect(fetcher).toHaveBeenCalledTimes(2)
  expect(getPreloadedSpeech('hello', 'en')).not.toBeNull()
})

it('keeps fetched recordings on the device for offline practice without rewriting local ones', async () => {
  const storage = memoryCaches()
  vi.stubGlobal('caches', storage)
  vi.stubGlobal('Blob', (await new Response('').blob()).constructor) // jsdom's Blob cannot be stored in a Response.
  const { preloadWordSpeech } = await import('./speechPreload.ts')
  await preloadWordSpeech(['bonjour'], 'fr').done
  const { downloadedSpeech, audioKey, OFFLINE_AUDIO_CACHE } = await import('./offlineStorage.ts')
  expect(await downloadedSpeech('bonjour', 'fr')).toMatchObject({ durationMs: 1000 })
  const cache = await storage.open(OFFLINE_AUDIO_CACHE)
  vi.mocked(cache.put).mockClear()
  vi.mocked(lookupSharedSpeech).mockResolvedValue({ url: audioKey('merci', 'fr') })
  await preloadWordSpeech(['merci'], 'fr').done
  expect(cache.put).not.toHaveBeenCalled()
})
