import { expect, it } from 'vitest'
import { createAlphabetQuiz, createSyllableQuiz } from './alphabetQuiz.ts'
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
  expect(createSyllableQuiz(card, [card, { ...card, letter: 'Á', reading: ' A ' }])).toBeNull()
})

it.each([
  ['ма', 'ma', 'mya'], ['мя', 'mya', 'ma'], ['мо', 'mo', 'myo'], ['мё', 'myo', 'mo'],
  ['му', 'mu', 'myu'], ['мю', 'myu', 'mu'], ['мы', 'my', 'mi'], ['ми', 'mi', 'my'],
  ['жи', 'zhi', 'shi'], ['ши', 'shi', 'zhi'], ['ча', 'cha', 'shcha'], ['щу', 'shchu', 'chu'],
])('gives %s a close real syllable contrast instead of an unrelated reading', (letter, answer, wrong) => {
  const deck = getSyllables('ru')
  const card = deck.find(item => item.letter === letter)!
  expect(createSyllableQuiz(card, deck, () => 0)).toEqual({ correctSide: 'left', leftOption: answer, rightOption: wrong })
  expect(createSyllableQuiz(card, deck, () => 0.99)).toEqual({ correctSide: 'right', leftOption: wrong, rightOption: answer })
})

it('keeps every Russian syllable contrast nearby, distinct, and present in the actual deck', () => {
  const deck = getSyllables('ru')
  const pairedOnsets: Record<string, string> = { ж: 'ш', ш: 'ж', ч: 'щ', щ: 'ч' }
  for (const card of deck) {
    for (const value of [0, 0.4, 0.6, 0.99]) {
      const quiz = createSyllableQuiz(card, deck, () => value)!
      const correct = quiz.correctSide === 'left' ? quiz.leftOption : quiz.rightOption
      const wrong = quiz.correctSide === 'left' ? quiz.rightOption : quiz.leftOption
      expect(correct).toBe(card.reading)
      expect(wrong).not.toBe(correct)
      const neighbor = deck.find(item => item.reading === wrong)!
      expect(neighbor).toBeDefined()
      expect([card.letter[0], pairedOnsets[card.letter[0]]]).toContain(neighbor.letter[0])
    }
  }
})

it('varies equally near same-onset options when no curated pair exists', () => {
  const deck = getSyllables('ru')
  const card = deck.find(item => item.letter === 'ме')!
  expect(createSyllableQuiz(card, deck, () => 0)?.rightOption).toBe('ma')
  expect(createSyllableQuiz(card, deck, () => 0.99)?.leftOption).toBe('mi')
})

it('falls back to the closest real reading when a new deck has no paired syllable', () => {
  const card = { letter: 'ka', pronunciation: 'ka', reading: 'ka' }
  const deck = [card, { ...card, letter: 'ki', reading: 'ki' }, { ...card, letter: 'tu', reading: 'tu' }]
  expect(createSyllableQuiz(card, deck, () => 0)).toEqual({ correctSide: 'left', leftOption: 'ka', rightOption: 'ki' })
})
