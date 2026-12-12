import { afterEach, expect, it, vi } from 'vitest'
import { isSentenceTileOrderCorrect, sentenceTiles, shuffleSentenceTiles } from './sentenceBuilder.ts'

afterEach(() => vi.unstubAllGlobals())

it.each([
  ['Hello, world!', 'en'], ['hello — world', 'en'], ['A : B', 'en'], ['say “hello”, then go.', 'en'],
  ['你好，世界！', 'zh'], ['「私は猫です。」と言った。', 'ja'], ['مرحبًا، يا صديقي!', 'ar'],
])('preserves every non-whitespace character of %s exactly once', (text, lang) => {
  const tiles = sentenceTiles(text, lang)
  expect(tiles.map(tile => tile.text).join('').replace(/\s/gu, '')).toBe(text.replace(/\s/gu, ''))
  expect(new Set(tiles.map(tile => tile.id)).size).toBe(tiles.length)
  expect(isSentenceTileOrderCorrect(tiles, tiles)).toBe(true)
})

it('accepts interchangeable identical word occurrences but rejects reuse or wrong order', () => {
  const tiles = sentenceTiles('go go home.', 'en')
  expect(isSentenceTileOrderCorrect(tiles, [tiles[1], tiles[0], tiles[2]])).toBe(true)
  expect(isSentenceTileOrderCorrect(tiles, [tiles[0], tiles[0], tiles[2]])).toBe(false)
  expect(isSentenceTileOrderCorrect(tiles, [tiles[2], tiles[0], tiles[1]])).toBe(false)
  expect(isSentenceTileOrderCorrect(tiles, tiles.slice(0, 2))).toBe(false)
})

it('shuffles once and avoids an already solved bank where a distinct order exists', () => {
  const tiles = sentenceTiles('go go home.', 'en')
  const shuffled = shuffleSentenceTiles(tiles)
  expect(isSentenceTileOrderCorrect(tiles, shuffled)).toBe(false)
  expect(shuffled.map(tile => tile.id).sort()).toEqual([0, 1, 2])
  expect(tiles.map(tile => tile.text)).toEqual(['go', 'go', 'home.'])
  const identical = [{ id: 0, text: 'go' }, { id: 1, text: 'go' }]
  expect(shuffleSentenceTiles(identical)).toHaveLength(2)
})

it('keeps combining marks and punctuation in fallback tokens and splits unspaced CJK', () => {
  vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined })
  // Simulate actual absence rather than an existing undefined property.
  Reflect.deleteProperty(Intl, 'Segmenter')
  for (const [text, lang] of [['मैं हिंदी पढ़ता हूँ।', 'hi'], ['你好，世界！', 'zh'], ['「猫です。」', 'ja'], ['hello — world', 'en']]) {
    const tiles = sentenceTiles(text, lang)
    expect(tiles.length).toBeGreaterThan(1)
    expect(tiles.map(tile => tile.text).join('').replace(/\s/gu, '')).toBe(text.replace(/\s/gu, ''))
    expect(tiles.some(tile => /^\p{M}/u.test(tile.text))).toBe(false)
  }
})

it('handles single words, whitespace and canonically equivalent forms', () => {
  expect(sentenceTiles('  ', 'en')).toEqual([])
  const one = sentenceTiles('Mírame.', 'es')
  expect(one).toEqual([{ id: 0, text: 'Mírame.' }])
  expect(isSentenceTileOrderCorrect(one, [{ id: 0, text: 'Mi\u0301rame.' }])).toBe(true)
  expect(isSentenceTileOrderCorrect([], [])).toBe(false)
})
