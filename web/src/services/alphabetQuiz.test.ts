import { expect, it } from 'vitest'
import { createAlphabetQuiz } from './alphabetQuiz.ts'
import { getAlphabet } from '../data/alphabet.ts'
import { getSyllables } from '../data/syllables.ts'
import { LANGUAGES } from '../types.ts'

it('contrasts Russian Я with a and keeps ya as the correct transcription on either side', () => {
  const deck = getAlphabet('ru')
  const card = deck.find(item => item.letter === 'Я')!
  expect(createAlphabetQuiz(card, deck, () => 0)).toEqual({ correctSide: 'left', leftOption: 'ya', rightOption: 'a' })
  expect(createAlphabetQuiz(card, deck, () => 0.9)).toEqual({ correctSide: 'right', leftOption: 'a', rightOption: 'ya' })
})

it('provides two distinct readable choices for every supported alphabet and syllable card', () => {
  for (const { code } of LANGUAGES) {
    for (const deck of [getAlphabet(code), getSyllables(code)]) {
      for (const card of deck) {
        const quiz = createAlphabetQuiz(card, deck, () => 0.5)!
        expect(quiz, `${code}: ${card.letter}`).not.toBeNull()
        expect(quiz.leftOption.normalize('NFC').toLowerCase()).not.toBe(quiz.rightOption.normalize('NFC').toLowerCase())
        expect([quiz.leftOption, quiz.rightOption]).toContain(card.reading)
        if (['ru', 'uk', 'ar', 'ko'].includes(code)) expect(card.reading).not.toMatch(/[\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Hangul}]/u)
      }
    }
  }
})

it('never offers two equivalent labels, or fabricates a distractor for a single-reading deck', () => {
  const card = { letter: 'A', pronunciation: 'a', reading: 'a' }
  expect(createAlphabetQuiz(card, [card, { ...card, letter: 'Á', reading: ' A ' }])).toBeNull()
})
