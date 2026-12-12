import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const options = { englishWord: 'hello', targetWord: 'hola', targetLang: 'es' }
const entry = () => new Response(JSON.stringify({
  word: 'hola',
  entries: [{ lang_code: 'es', senses: [{ glosses: ['hello'] }] }],
}), { status: 200 })

describe('dictionary provider resilience', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it.each([
    ['HTTP failure', () => Promise.resolve(new Response('', { status: 500 }))],
    ['network failure', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['invalid JSON', () => Promise.resolve(new Response('invalid JSON', { status: 200 }))],
  ])('tries the next provider after a preferred provider %s', async (_, failure) => {
    const { lookupCardDictionary } = await import('./dictionary.ts')
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockImplementationOnce(failure)
      .mockResolvedValueOnce(entry())

    const result = await lookupCardDictionary(options)

    expect(result?.entries[0]?.senses[0]?.definition).toBe('hello')
    expect(result?.definitionLanguageCode).toBe('en')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(decodeURIComponent(String(fetchMock.mock.calls[0]?.[0]))).toContain('/es/word/hola?lang=es')
    expect(decodeURIComponent(String(fetchMock.mock.calls[1]?.[0]))).toContain('/en/word/hola?lang=es')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('returns and caches a genuine not-found result', async () => {
    const { lookupCardDictionary } = await import('./dictionary.ts')
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('', { status: 404 }))

    await expect(lookupCardDictionary(options)).resolves.toBeNull()
    await expect(lookupCardDictionary(options)).resolves.toBeNull()

    expect(fetchMock).toHaveBeenCalledTimes(5)
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each([404, 503])('reports a retryable error after a failure when later providers return %s', async (status) => {
    const { lookupCardDictionary } = await import('./dictionary.ts')
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockImplementation(async () => new Response('', { status }))

    await expect(lookupCardDictionary(options)).rejects.toThrow(/unavailable.*try again/i)
    expect(fetchMock).toHaveBeenCalledTimes(5)
    expect(vi.getTimerCount()).toBe(0)

    fetchMock.mockResolvedValueOnce(entry())
    await expect(lookupCardDictionary(options)).resolves.toMatchObject({ queryWord: 'hola' })
    expect(fetchMock).toHaveBeenCalledTimes(6)
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each(['request', 'body'] as const)('bounds a stalled %s and allows the same lookup to retry', async (stage) => {
    const { lookupCardDictionary } = await import('./dictionary.ts')
    const never = new Promise<Response>(() => {})
    const stalledBody = new Response(new ReadableStream({ start() {} }))
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockImplementationOnce(() => stage === 'request' ? never : Promise.resolve(stalledBody))
      .mockResolvedValueOnce(entry())
    const pending = lookupCardDictionary(options)
    const rejection = expect(pending).rejects.toThrow(/timed out.*try again/i)

    await vi.advanceTimersByTimeAsync(10_000)
    await rejection

    const signal = fetchMock.mock.calls[0]?.[1]?.signal
    expect(signal?.aborted).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
    await expect(lookupCardDictionary(options)).resolves.toMatchObject({ queryWord: 'hola' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('shares one deadline across providers', async () => {
    const { lookupCardDictionary } = await import('./dictionary.ts')
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockImplementationOnce(() => new Promise((resolve) => {
        setTimeout(() => resolve(new Response('', { status: 503 })), 6_000)
      }))
      .mockImplementationOnce(() => new Promise(() => {}))
    const rejection = expect(lookupCardDictionary(options)).rejects.toThrow(/timed out/i)

    await vi.advanceTimersByTimeAsync(6_000)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(4_000)
    await rejection

    expect(vi.getTimerCount()).toBe(0)
  })
})
