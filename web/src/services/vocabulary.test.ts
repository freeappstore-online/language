import { afterEach, expect, it, vi } from 'vitest'
import { getFlashCardRound } from './vocabulary.ts'
import level1 from '../data/level1.ts'
import level3 from '../data/level3.ts'
import type { FlashCard, FlashCardRound } from '../types.ts'

afterEach(() => vi.restoreAllMocks())

function wrongAnswer(round: FlashCardRound) {
  return round.correctSide === 'left' ? round.rightOption : round.leftOption
}

it.each([
  { level: level1, language: 'ko', correct: 'snow', ambiguous: 'eye', distinct: 'water' },
  { level: level3, language: 'es', correct: 'sleep', ambiguous: 'dream', distinct: 'love' },
  { level: level3, language: 'es', correct: 'morning', ambiguous: 'tomorrow', distinct: 'love' },
])('rejects identical answers and valid homograph translations ($language: $correct/$ambiguous)', ({ level, language, correct, ambiguous, distinct }) => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const pool = [correct, ambiguous, distinct].map(word => level.find(card => card.word === word)!)
  expect(pool.every(Boolean)).toBe(true)
  for (const [nativeLang, targetLang] of [[language, 'en'], ['en', language]]) {
    const round = getFlashCardRound(nativeLang, targetLang, pool, undefined, pool[0])!
    expect(round.card).toBe(pool[0])
    expect(wrongAnswer(round)).toBe(pool[2].translations[nativeLang])
  }
})

it('excludes a valid answer even when another card with a different prompt shares it', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const pool: FlashCard[] = [
    { word: 'river bank', emoji: '', translations: { en: 'river bank', es: 'banco' } },
    { word: 'financial bank', emoji: '', translations: { en: 'financial bank', es: 'banco' } },
    { word: 'different prompt', emoji: '', translations: { en: 'financial bank', es: 'entidad financiera' } },
    { word: 'water', emoji: '', translations: { en: 'water', es: 'agua' } },
  ]
  const round = getFlashCardRound('en', 'es', pool, undefined, pool[0])!
  expect(wrongAnswer(round)).toBe('water')
})

it('recognizes canonical Unicode equivalents and collapsed visible whitespace', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const pool: FlashCard[] = [
    { word: 'one', emoji: '', translations: { en: 'café au lait', fr: 'one' } },
    { word: 'two', emoji: '', translations: { en: ' cafe\u0301  au lait ', fr: 'two' } },
    { word: 'three', emoji: '', translations: { en: 'tea', fr: 'three' } },
  ]
  expect(wrongAnswer(getFlashCardRound('en', 'fr', pool, undefined, pool[0])!)).toBe('tea')
})

it.each([
  ['Polish', 'polish'],
  ['a', 'á'],
  ['a', 'а'],
])('preserves meaningful answer distinctions between %s and %s', (correct, wrong) => {
  const pool: FlashCard[] = [
    { word: 'one', emoji: '', translations: { en: correct, ru: 'один' } },
    { word: 'two', emoji: '', translations: { en: wrong, ru: 'два' } },
  ]
  expect(wrongAnswer(getFlashCardRound('en', 'ru', pool, undefined, pool[0])!)).toBe(wrong)
})

it('returns no choice round for empty, single-card, or entirely ambiguous pools', () => {
  const snow = level1.find(card => card.word === 'snow')!
  const eye = level1.find(card => card.word === 'eye')!
  expect(getFlashCardRound('en', 'ko', [])).toBeNull()
  expect(getFlashCardRound('en', 'ko', [snow])).toBeNull()
  expect(getFlashCardRound('en', 'ko', [snow, eye])).toBeNull()
  expect(getFlashCardRound('ko', 'en', [snow, eye])).toBeNull()
})

it('keeps every published card playable in both English language directions', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const levels = import.meta.glob<FlashCard[]>('../data/level*.ts', { eager: true, import: 'default' })
  for (const words of Object.values(levels)) {
    for (const card of words) {
      for (const language of Object.keys(card.translations)) {
        expect(getFlashCardRound('en', language, words, undefined, card), `${card.word}: en/${language}`).not.toBeNull()
        expect(getFlashCardRound(language, 'en', words, undefined, card), `${card.word}: ${language}/en`).not.toBeNull()
      }
    }
  }
}, 20_000)
