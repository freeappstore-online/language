import { beforeEach, expect, it, vi } from 'vitest'
import { transliterate } from 'transliteration'

vi.mock('transliteration', () => ({ transliterate: vi.fn((text: string) => `reading:${text}`) }))
beforeEach(() => { vi.resetModules(); vi.clearAllMocks() })

it('skips Latin languages and reuses a reading for unchanged card text', async () => {
  const { getTranslit } = await import('./translit.ts')
  expect(getTranslit('hello', 'en')).toBeNull()
  expect(transliterate).not.toHaveBeenCalled()
  for (let i = 0; i < 20; i++) expect(getTranslit('вода', 'ru')).toBe('reading:вода')
  expect(transliterate).toHaveBeenCalledTimes(1)
  expect(getTranslit('вода', 'uk')).toBe('reading:вода')
  expect(transliterate).toHaveBeenCalledTimes(2)
})

it('preserves exact Unicode input and caches an empty reading', async () => {
  const { getTranslit } = await import('./translit.ts')
  vi.mocked(transliterate).mockReturnValueOnce('')
  expect(getTranslit('', 'ru')).toBe('')
  expect(getTranslit('', 'ru')).toBe('')
  expect(getTranslit('ё', 'ru')).toBe('reading:ё')
  expect(getTranslit('е\u0308', 'ru')).toBe('reading:е\u0308')
  expect(transliterate).toHaveBeenCalledTimes(3)
})

it('evicts old cards while retaining recently reused cards instead of growing forever', async () => {
  const { getTranslit } = await import('./translit.ts')
  for (let i = 0; i < 300; i++) getTranslit(`слово${i}`, 'ru')
  getTranslit('слово299', 'ru')
  expect(transliterate).toHaveBeenCalledTimes(300)
  getTranslit('слово0', 'ru')
  expect(transliterate).toHaveBeenCalledTimes(301)
  getTranslit('слово299', 'ru')
  expect(transliterate).toHaveBeenCalledTimes(301)
})

it('does not retain unusually long input in the card cache', async () => {
  const { getTranslit } = await import('./translit.ts')
  const text = 'я'.repeat(10_000)
  expect(getTranslit(text, 'ru')).toBe(`reading:${text}`)
  expect(getTranslit(text, 'ru')).toBe(`reading:${text}`)
  expect(transliterate).toHaveBeenCalledTimes(2)
})
