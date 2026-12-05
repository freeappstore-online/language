import { expect, it } from 'vitest'
import { getAlphabet } from './alphabet.ts'
import { LANGUAGES } from '../types.ts'

it('has readable and pronounceable cards for every supported alphabet deck', () => {
  for (const { code } of LANGUAGES.filter(language => language.code !== 'zh')) {
    const cards = getAlphabet(code)
    expect(cards.length, code).toBeGreaterThan(20)
    expect(new Set(cards.map(card => card.letter)).size, code).toBe(cards.length)
    for (const card of cards) {
      expect(card.reading, `${code} ${card.letter}`).toBeTruthy()
      expect(card.pronunciation, `${code} ${card.letter}`).toBeTruthy()
    }
  }
  expect(getAlphabet('es').map(card => card.letter).slice(13, 16)).toEqual(['N', 'Ñ', 'O'])
  expect(getAlphabet('ru')).toContainEqual({ letter: 'Ё', pronunciation: 'ё', reading: 'yo' })
  expect(getAlphabet('ru').find(card => card.letter === 'Я')?.reading).toBe('ya')
  expect(getAlphabet('ru').find(card => card.letter === 'Е')?.reading).toBe('ye')
  expect(getAlphabet('ru').find(card => card.letter === 'Э')?.reading).toBe('e')
  expect(getAlphabet('ja')[0]).toEqual({ letter: 'あ ア', pronunciation: 'あ', reading: 'a' })
  expect(getAlphabet('zh')).toEqual([])
})
