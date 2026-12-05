import { transliterate } from 'transliteration'

// Languages that use non-Latin scripts
const NON_LATIN = new Set(['ja', 'ko', 'zh', 'ru', 'uk', 'ar', 'hi'])
const CACHE_LIMIT = 256
const MAX_CACHED_TEXT_LENGTH = 1024
const readings = new Map<string, string>()

export function getTranslit(text: string, lang: string): string | null {
  if (!NON_LATIN.has(lang)) return null
  // Cards rerender while dragging and receiving speech results. The reading is
  // unchanged; keep a small in-memory LRU rather than repeat transliteration.
  if (text.length > MAX_CACHED_TEXT_LENGTH) return transliterate(text)
  const key = `${lang}\0${text}`
  const cached = readings.get(key)
  if (cached !== undefined) {
    readings.delete(key)
    readings.set(key, cached)
    return cached
  }
  const reading = transliterate(text)
  readings.set(key, reading)
  if (readings.size > CACHE_LIMIT) readings.delete(readings.keys().next().value!)
  return reading
}
