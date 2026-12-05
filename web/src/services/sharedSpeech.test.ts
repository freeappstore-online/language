import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const fetcher = vi.fn<typeof fetch>()
const profiles = { profiles: [{ id: 'zh-profile', language: 'zh' }] }
const json = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body)))

beforeEach(() => {
  vi.resetModules()
  fetcher.mockReset()
  vi.stubGlobal('fetch', fetcher)
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

it('discovers profiles by language and deduplicates canonical text without changing case or punctuation', async () => {
  fetcher.mockImplementation(input => String(input).endsWith('/profiles')
    ? json({ profiles: [{ id: 'fr-profile', language: 'fr' }] })
    : json({ clips: [{ state: 'ready', url: '/v1/generation/speech/id/audio/take.m4a', durationMs: 1200 }] }))
  const { lookupSharedSpeech } = await import('./sharedSpeech.ts')
  const results = await Promise.all([
    lookupSharedSpeech(' Cafe\u0301? ', 'fr-FR'), lookupSharedSpeech('Café?', 'fr'),
  ])
  expect(results).toEqual(Array(2).fill({ url: 'https://api.freeappstore.online/v1/generation/speech/id/audio/take.m4a', durationMs: 1200 }))
  expect(fetcher).toHaveBeenCalledTimes(2)
  expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body))).toEqual({ clips: [{ text: 'Café?', profileId: 'fr-profile' }] })
  await lookupSharedSpeech('Café?', 'fr')
  expect(fetcher).toHaveBeenCalledTimes(2)
  await lookupSharedSpeech('café?', 'fr')
  expect(fetcher).toHaveBeenCalledTimes(3)
})

it('keeps unavailable languages on device and refreshes profiles after their short lifetime', async () => {
  let addedRussian = false
  fetcher.mockImplementation(input => String(input).endsWith('/profiles')
    ? json(addedRussian ? { profiles: [{ id: 'ru-profile', language: 'ru' }] } : profiles)
    : json({ clips: [{ state: 'pending' }] }))
  const { lookupSharedSpeech } = await import('./sharedSpeech.ts')
  expect(await lookupSharedSpeech('окно', 'ru-RU')).toBeNull()
  expect(await lookupSharedSpeech('дверь', 'ru')).toBeNull()
  expect(fetcher).toHaveBeenCalledTimes(1)
  addedRussian = true
  const now = Date.now()
  vi.spyOn(Date, 'now').mockReturnValue(now + 30_001)
  expect(await lookupSharedSpeech('окно', 'ru')).toBeNull()
  expect(fetcher).toHaveBeenCalledTimes(3)
  expect(JSON.parse(String(fetcher.mock.calls[2][1]?.body)).clips[0].profileId).toBe('ru-profile')
})

it.each(['missing', 'pending', 'unavailable'])('caches %s briefly instead of looking it up for every repeat', async state => {
  fetcher.mockImplementation(input => String(input).endsWith('/profiles') ? json(profiles) : json({ clips: [{ state }] }))
  const { lookupSharedSpeech } = await import('./sharedSpeech.ts')
  expect(await lookupSharedSpeech('你好', 'zh')).toBeNull()
  expect(await lookupSharedSpeech('你好', 'zh')).toBeNull()
  expect(fetcher).toHaveBeenCalledTimes(2)
})

it('handles network failure and rejects invalid inputs and external playback URLs', async () => {
  const { lookupSharedSpeech } = await import('./sharedSpeech.ts')
  expect(await lookupSharedSpeech('line\nbreak', 'zh')).toBeNull()
  expect(await lookupSharedSpeech(' '.repeat(10), 'zh')).toBeNull()
  expect(await lookupSharedSpeech('x'.repeat(501), 'zh')).toBeNull()
  expect(fetcher).not.toHaveBeenCalled()
  fetcher.mockRejectedValueOnce(new Error('offline'))
  expect(await lookupSharedSpeech('你好', 'zh')).toBeNull()
  expect(await lookupSharedSpeech('您好', 'zh')).toBeNull()
  expect(fetcher).toHaveBeenCalledTimes(1)
  const now = Date.now()
  vi.spyOn(Date, 'now').mockReturnValue(now + 5_001)
  fetcher.mockImplementation(input => String(input).endsWith('/profiles')
    ? json(profiles) : json({ clips: [{ state: 'ready', url: 'https://other.example/audio.m4a' }] }))
  expect(await lookupSharedSpeech('你好', 'zh')).toBeNull()
})

it('exposes fresh recording metadata synchronously without skipping undiscovered clips', async () => {
  fetcher.mockImplementation(input => String(input).endsWith('/profiles') ? json(profiles)
    : json({ clips: [{ state: 'ready', url: '/v1/generation/speech/id/audio/take.m4a' }] }))
  const { lookupSharedSpeech, getKnownSharedSpeech } = await import('./sharedSpeech.ts')
  expect(getKnownSharedSpeech('你好', 'zh')).toBeUndefined()
  const clip = await lookupSharedSpeech('你好', 'zh')
  expect(getKnownSharedSpeech('你好', 'zh-CN')).toEqual(clip)
  expect(getKnownSharedSpeech('再见', 'zh')).toBeUndefined()
  expect(getKnownSharedSpeech('окно', 'ru')).toBeNull()
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 30_001)
  expect(getKnownSharedSpeech('你好', 'zh')).toBeUndefined()
})
