import { afterEach, beforeEach, expect, it } from 'vitest'
import { clozeWordKeys, createClozeRound, hasEligibleClozeWord } from './cloze.ts'

const segmenter = Object.getOwnPropertyDescriptor(Intl, 'Segmenter')!

beforeEach(() => { Reflect.deleteProperty(Intl, 'Segmenter') })
afterEach(() => { Object.defineProperty(Intl, 'Segmenter', segmenter) })

it.each([
  { language: 'hi', text: '🧭 मैं खाना खाता हूँ', word: 'खाना', keys: ['मैं', 'खाना', 'खाता', 'हूँ'] },
  { language: 'ar', text: '🧭 أَنَا أَقْرَأُ كِتَابًا.', word: 'أَقْرَأُ', keys: ['أَنَا', 'أَقْرَأُ', 'كِتَابًا'] },
  { language: 'en', text: '🧭 We cafe\u0301 now.', word: 'cafe\u0301', keys: ['we', 'café', 'now'] },
])('keeps full $language words and exact source offsets without Intl.Segmenter', ({ language, text, word, keys }) => {
  const sentence = { id: 'fallback-word', emoji: '', text: { [language]: text } }
  expect(clozeWordKeys([sentence], language)).toEqual(keys)
  expect(hasEligibleClozeWord(sentence, language, candidate => candidate === word)).toBe(true)

  const round = createClozeRound({ sentences: [sentence], targetLang: language, isWordEligible: candidate => candidate === word })
  expect(round).not.toBeNull()
  expect(round!.missingWord).toBe(word)
  expect(round!.gapStart).toBe(text.indexOf(word))
  const prefix = text.slice(0, text.indexOf(word))
  const suffix = text.slice(text.indexOf(word) + word.length)
  expect(round!.maskedText).toBe(prefix + '▢'.repeat(round!.gapLength) + suffix)
  expect(prefix + round!.missingWord + suffix).toBe(text)
})

it('preserves existing apostrophe and hyphen word boundaries in the fallback', () => {
  const sentence = { id: 'fallback-punctuation', emoji: '', text: { en: "Don't re-enter l’eau." } }
  expect(clozeWordKeys([sentence], 'en')).toEqual(["don't", 're-enter', 'l’eau'])
})
