import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { memoryCaches } from '../test/offlineCache.ts'

vi.mock('./vocabulary.ts', () => ({ loadLevel: vi.fn(async () => [{ translations: { en: 'hello', zh: '你好' } }, { translations: { en: 'world', zh: '世界' } }]) }))
vi.mock('./practiceContent.ts', () => ({ loadPracticeDeck: vi.fn(async () => [{ text: { en: 'hello', zh: '你好' } }]) }))
vi.mock('../data/alphabet.ts', () => ({ getAlphabet: () => [] }))
vi.mock('../data/syllables.ts', () => ({ getSyllables: () => [] }))
let storage: ReturnType<typeof memoryCaches>
const fetcher = vi.fn<typeof fetch>()
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })

beforeEach(() => {
  vi.resetModules()
  storage = memoryCaches()
  fetcher.mockReset()
  vi.stubGlobal('caches', storage)
  vi.stubGlobal('fetch', fetcher)
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { controller: {} } })
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('saves published audio durably, deduplicates/resumes, and resolves it after a module restart before any catalog request', async () => {
  fetcher.mockImplementation(async input => {
    if (String(input).endsWith('/profiles')) return json({ profiles: [{ id: 'voice', language: 'zh' }] })
    if (String(input).endsWith('/lookup')) return json({ clips: [{ state: 'ready', url: '/v1/generation/speech/hello/audio.m4a', durationMs: 900 }, { state: 'pending' }] })
    return new Response('recording', { headers: { 'content-type': 'audio/mp4' } })
  })
  let downloads = await import('./offlineDownloads.ts')
  await downloads.downloadAudio('zh', [1, 2])
  expect(downloads.getDownloadState()).toMatchObject({ saved: 1, unavailable: 1, done: 2, error: false, running: false })
  expect(fetcher).toHaveBeenCalledTimes(3)
  expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body)).clips).toHaveLength(2)
  vi.resetModules()
  fetcher.mockReset().mockRejectedValue(new Error('offline'))
  const { lookupSharedSpeech } = await import('./sharedSpeech.ts')
  expect(await lookupSharedSpeech(' 你好 ', 'zh-CN')).toMatchObject({ url: '/__offline__/speech?lang=zh&text=%E4%BD%A0%E5%A5%BD', durationMs: 900 })
  expect(fetcher).not.toHaveBeenCalled()
  fetcher.mockImplementation(async input => String(input).endsWith('/profiles') ? json({ profiles: [{ id: 'voice', language: 'zh' }] }) : json({ clips: [{ state: 'missing' }] }))
  downloads = await import('./offlineDownloads.ts')
  await downloads.downloadAudio('zh', [1])
  expect(downloads.getDownloadState()).toMatchObject({ saved: 1, unavailable: 1, done: 2 })
  expect(fetcher).toHaveBeenCalledTimes(2)
})

it('reports a language with no published voice honestly and does not issue per-clip requests', async () => {
  fetcher.mockResolvedValue(json({ profiles: [{ id: 'voice', language: 'zh' }] }))
  const downloads = await import('./offlineDownloads.ts')
  await downloads.downloadAudio('en', [1])
  expect(downloads.getDownloadState()).toMatchObject({ saved: 0, unavailable: 2, done: 2 })
  expect(downloads.getDownloadState().message).toContain('No published voice')
  expect(fetcher).toHaveBeenCalledTimes(1)
})

it('keeps saved clips discoverable while offline and skips catalog work for unsaved clips and profile warming', async () => {
  const { saveDownloadedSpeech } = await import('./offlineStorage.ts')
  await saveDownloadedSpeech('你好', 'zh', await new Response('saved recording', { headers: { 'content-type': 'audio/mp4' } }).blob())
  // Restart the module state so synchronous metadata has not been warmed yet.
  vi.resetModules()
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  fetcher.mockRejectedValue(new Error('offline'))
  const { lookupSharedSpeech, getKnownSharedSpeech, warmSharedSpeechProfiles } = await import('./sharedSpeech.ts')
  expect(getKnownSharedSpeech('你好', 'zh')).toBeUndefined()
  expect(await lookupSharedSpeech('你好', 'zh')).toMatchObject({ url: '/__offline__/speech?lang=zh&text=%E4%BD%A0%E5%A5%BD' })
  expect(await lookupSharedSpeech('世界', 'zh')).toBeNull()
  warmSharedSpeechProfiles()
  expect(fetcher).not.toHaveBeenCalled()
})

it('keeps network failure distinct from missing recordings', async () => {
  fetcher.mockRejectedValue(new Error('network disconnected'))
  const downloads = await import('./offlineDownloads.ts')
  await downloads.downloadAudio('zh', [1])
  expect(downloads.getDownloadState()).toMatchObject({ saved: 0, unavailable: 0, done: 0, error: true, message: 'network disconnected' })
})

it('retains a complete lesson pack when an upgrade is cancelled and resumes saved files on retry', async () => {
  const { OFFLINE_APP_CACHE, APP_INFO_PATH } = await import('./offlineStorage.ts')
  const old = { version: 'old', cacheName: `${OFFLINE_APP_CACHE}-old`, assets: ['/'], bytes: 3 }
  await (await storage.open(OFFLINE_APP_CACHE)).put(APP_INFO_PATH, json(old))
  await (await storage.open(old.cacheName)).put('/', new Response('old'))
  const downloads = await import('./offlineDownloads.ts')
  let blocked!: () => void
  let requested!: () => void
  const waiting = new Promise<void>(resolve => { requested = resolve })
  fetcher.mockImplementation(async (input, options) => {
    if (String(input) === '/offline-manifest.json') return json({ version: 'new', assets: ['/', '/assets/new.js'] })
    if (String(input) === '/') return new Response('<meta name="offline-build" content="new">')
    requested()
    await new Promise<void>(resolve => {
      blocked = resolve
      options?.signal?.addEventListener('abort', () => { resolve() }, { once: true })
    })
    options?.signal?.throwIfAborted()
    return new Response('new code')
  })
  const job = downloads.downloadLessons()
  await waiting
  downloads.cancelDownload()
  blocked()
  await job
  expect(downloads.getDownloadState()).toMatchObject({ running: false, error: false, done: 1 })
  expect((await downloads.getOfflineInventory()).app?.version).toBe('old')
  fetcher.mockImplementation(async input => String(input) === '/offline-manifest.json' ? json({ version: 'new', assets: ['/', '/assets/new.js'] }) : new Response('new code'))
  await downloads.downloadLessons()
  expect((await downloads.getOfflineInventory()).app?.version).toBe('new')
  expect(fetcher.mock.calls.slice(-2).map(call => call[0])).toEqual(['/offline-manifest.json', '/assets/new.js'])
  expect(await storage.has(old.cacheName)).toBe(false)
})

it('does not mark lessons ready after quota failure, counts partial files, and can remove them', async () => {
  const { OFFLINE_APP_CACHE } = await import('./offlineStorage.ts')
  const cache = await storage.open(`${OFFLINE_APP_CACHE}-full`)
  vi.mocked(cache.put).mockRejectedValueOnce(new DOMException('full', 'QuotaExceededError'))
  fetcher.mockImplementation(async input => String(input) === '/offline-manifest.json' ? json({ version: 'full', assets: ['/'] }) : new Response('<meta content="full">'))
  const downloads = await import('./offlineDownloads.ts')
  await downloads.downloadLessons()
  expect(downloads.getDownloadState()).toMatchObject({ error: true, running: false })
  expect(downloads.getDownloadState().message).toContain('storage is full')
  expect((await downloads.getOfflineInventory()).app).toBeNull()
  await cache.put('/partial', new Response('part'))
  expect((await downloads.getOfflineInventory()).lessonBytes).toBe(4)
  await downloads.removeOfflineLessons()
  expect((await downloads.getOfflineInventory()).lessonBytes).toBe(0)
})

it('does not report an evicted app asset as a complete pack and removes only selected language audio', async () => {
  const { OFFLINE_APP_CACHE, APP_INFO_PATH, saveDownloadedSpeech, downloadedSpeech } = await import('./offlineStorage.ts')
  await (await storage.open(OFFLINE_APP_CACHE)).put(APP_INFO_PATH, json({ version: 'x', cacheName: `${OFFLINE_APP_CACHE}-x`, assets: ['/', '/missing'], bytes: 10 }))
  await (await storage.open(`${OFFLINE_APP_CACHE}-x`)).put('/', new Response('root'))
  await saveDownloadedSpeech('hello', 'en', await new Response('en', { headers: { 'content-type': 'audio/mp4' } }).blob())
  await saveDownloadedSpeech('你好', 'zh', await new Response('zh', { headers: { 'content-type': 'audio/mp4' } }).blob())
  const downloads = await import('./offlineDownloads.ts')
  expect((await downloads.getOfflineInventory()).app).toBeNull()
  await downloads.removeOfflineAudio('en')
  expect(await downloadedSpeech('hello', 'en')).toBeNull()
  expect(await downloadedSpeech('你好', 'zh')).not.toBeNull()
  expect((await downloads.getOfflineInventory()).audio).toEqual([{ language: 'zh', count: 1, bytes: 2 }])
})
