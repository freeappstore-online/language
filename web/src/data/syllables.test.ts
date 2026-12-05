import { expect, it } from 'vitest'
import { getSyllables } from './syllables.ts'

it('provides unique beginner Russian syllables with readings and speech text', () => {
  const cards = getSyllables('ru')
  expect(cards.length).toBeGreaterThanOrEqual(40)
  expect(cards.length).toBeLessThanOrEqual(70)
  expect(new Set(cards.map(card => card.letter)).size).toBe(cards.length)
  for (const card of cards) {
    expect(card.letter).toMatch(/^[мнлрстжшчщ][аоуыиеяёю]$/u)
    expect(card.letter).not.toMatch(/^(жы|шы|чы|щы|чя|щя)$/u)
    expect(card.exampleWord).toMatch(/^[а-яё]+$/u)
    expect(card.exampleWord?.startsWith(card.letter)).toBe(true)
    expect(card.pronunciation).toBe(card.exampleWord)
    expect(card.reading.trim()).not.toBe('')
  }
  expect(cards.map(card => card.letter)).toEqual(expect.arrayContaining(['ма', 'ми', 'мё', 'мю', 'жи', 'ши', 'ча', 'ща', 'чу', 'щу']))
  expect(cards.find(card => card.letter === 'ме')?.exampleWord).toBe('менять')
})

it('returns no deck for unsupported languages or object-property names', () => {
  expect(getSyllables('en')).toEqual([])
  expect(getSyllables('zh')).toEqual([])
  expect(getSyllables('__proto__')).toEqual([])
})
