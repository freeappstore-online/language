import { describe, expect, it, vi } from 'vitest'
import { clozeWordKeys, createClozeRound, hasEligibleClozeWord } from './cloze.ts'
import type { Sentence } from '../types.ts'
import actionSentences from '../data/sentences3.ts'

const sentences: Sentence[] = [
  { id: '1', emoji: '🍎', text: { en: 'I eat an apple', es: 'Yo como una manzana', ja: '私はりんごを食べる' } },
  { id: '2', emoji: '☕', text: { en: 'She drinks coffee', es: 'Ella bebe cafe', ja: '彼女はコーヒーを飲む' } },
  { id: '3', emoji: '📚', text: { en: 'We read books', es: 'Nosotros leemos libros', ja: '私たちは本を読む' } },
]

describe('cloze rounds', () => {
  it('masks only eligible words while retaining the whole deck for distractors', () => {
    const round = createClozeRound({ sentences, targetLang: 'es', prePickedSentence: sentences[0], isWordEligible: word => word === 'manzana' })
    expect(round?.sentence.id).toBe('1')
    expect(round?.missingWord).toBe('manzana')
    expect(round?.maskedText).toBe('Yo como una ▢▢▢▢▢▢▢')
    expect([round?.leftOption, round?.rightOption]).not.toContain('?')
    expect(hasEligibleClozeWord(sentences[0], 'es', word => word === 'manzana')).toBe(true)
  })

  it('never revives mastered gaps through a preferred or excluded sentence fallback', () => {
    const options = { sentences, targetLang: 'es', prePickedSentence: sentences[0], exclude: sentences[1] }
    const round = createClozeRound({ ...options, isWordEligible: word => word === 'cafe' })
    expect(round?.sentence.id).toBe('2')
    expect(round?.missingWord).toBe('cafe')
    expect(createClozeRound({ ...options, isWordEligible: () => false })).toBeNull()
    expect(hasEligibleClozeWord(sentences[0], 'es', () => false)).toBe(false)
  })

  it('keeps a single-word translation eligible instead of incorrectly treating it as mastered', () => {
    const sentence = { id: 'thanks', emoji: '', text: { en: 'Thank you', zh: '谢谢' } }
    expect(hasEligibleClozeWord(sentence, 'zh', () => true)).toBe(true)
    const round = createClozeRound({ sentences: [sentence], targetLang: 'zh', isWordEligible: () => true })
    expect(round?.missingWord).toBe('谢谢')
  })

  it('includes a playable single-word translation from the bundled deck in its gap inventory', () => {
    const sentence = actionSentences.find(item => item.id === 's3_14')!
    expect(sentence.text.es).toBe('Mírame')
    expect(hasEligibleClozeWord(sentence, 'es', () => true)).toBe(true)
    const round = createClozeRound({
      sentences: actionSentences, targetLang: 'es', prePickedSentence: sentence,
      isWordEligible: word => word === 'Mírame',
    })
    expect(round?.missingWord).toBe('Mírame')
    expect(clozeWordKeys(actionSentences, 'es')).toContain('mírame')
  })

  it('creates a masked sentence with a distractor from outside the active sentence', () => {
    const randomSpy = vi.spyOn(Math, 'random')
    randomSpy
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.8)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.2)

    const round = createClozeRound({
      sentences,
      targetLang: 'es',
      prePickedSentence: sentences[0],
    })

    expect(round.fullText).toBe('Yo como una manzana')
    expect(round.maskedText).toContain('▢'.repeat(round.gapLength))
    expect(round.gapLength).toBe(round.missingWord.length)
    expect([round.leftOption, round.rightOption]).toContain(round.missingWord)
    expect(round.maskedText.includes(round.missingWord)).toBe(false)
    const distractor = round.leftOption === round.missingWord ? round.rightOption : round.leftOption
    expect(['Yo', 'como', 'una', 'manzana']).not.toContain(distractor)

    randomSpy.mockRestore()
  })

  it('supports segmented non-latin sentences', () => {
    const randomSpy = vi.spyOn(Math, 'random')
    randomSpy
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.8)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.8)

    const round = createClozeRound({
      sentences,
      targetLang: 'ja',
      prePickedSentence: sentences[0],
    })

    expect(round.fullText).toBe('私はりんごを食べる')
    expect(round.maskedText).toContain('▢'.repeat(round.gapLength))
    expect(round.missingWord.length).toBeGreaterThan(0)

    randomSpy.mockRestore()
  })

  it.each([
    { text: 'cat cat cat.', word: 'cat', start: 4, length: 3, masked: 'cat ▢▢▢ cat.' },
    { text: 'I see, cats!', word: 'see', start: 2, length: 3, masked: 'I ▢▢▢, cats!' },
    { text: 'We cafe\u0301 now.', word: 'cafe\u0301', start: 3, length: 4, masked: 'We ▢▢▢▢ now.' },
    { text: 'मैं खाना खाता हूँ', word: 'खाना', start: 4, length: 2, masked: 'मैं ▢▢ खाता हूँ' },
    { text: 'أنا أقرأ كتابا.', word: 'أقرأ', start: 4, length: 4, masked: 'أنا ▢▢▢▢ كتابا.' },
  ])('preserves the exact gap location and grapheme length in $text', ({ text, word, start, length, masked }) => {
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0)
    try {
      const sentence: Sentence = { id: 'word-gap', emoji: '', text: { en: text } }
      const round = createClozeRound({ sentences: [sentence], targetLang: 'en' })
      expect(round).toMatchObject({ missingWord: word, gapStart: start, gapLength: length, maskedText: masked })
      expect(round.fullText.slice(0, round.gapStart) + round.missingWord + round.fullText.slice(round.gapStart + word.length)).toBe(text)
    } finally { randomSpy.mockRestore() }
  })
})
