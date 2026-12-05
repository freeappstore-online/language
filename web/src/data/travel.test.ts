import { expect, it } from 'vitest'
import words from './level21.ts'
import sentences from './sentences21.ts'
import { LANGUAGES } from '../types.ts'
import { LEVEL_LABELS, LEVELS, loadLevel } from '../services/vocabulary.ts'
import { countEnglishWords, filterSentencesByLength, loadPracticeDeck, MAX_SENTENCE_LEVEL } from '../services/practiceContent.ts'
import { createClozeRound } from '../services/cloze.ts'

it('loads Travel as a real category with both short phrases and longer sentences', async () => {
  expect(LEVELS).toContain(21)
  expect(LEVEL_LABELS[21]).toBe('Travel')
  expect(MAX_SENTENCE_LEVEL).toBeGreaterThanOrEqual(21)
  expect(await loadLevel(21)).toEqual(words)
  expect(await loadPracticeDeck(21)).toEqual(sentences)
  expect(words).toHaveLength(16)
  expect(filterSentencesByLength(sentences, 'short')).toHaveLength(12)
  expect(filterSentencesByLength(sentences, 'long')).toHaveLength(8)
  expect(sentences.slice(0, 12).every(sentence => countEnglishWords(sentence.text.en) <= 3)).toBe(true)
})

it('supplies every language without blank text, duplicate word meanings, or reused sentence IDs', () => {
  expect(new Set(words.map(word => word.word)).size).toBe(words.length)
  expect(new Set(sentences.map(sentence => sentence.id)).size).toBe(sentences.length)
  for (const { code } of LANGUAGES) {
    const meanings = words.map(word => word.translations[code])
    expect(meanings.every(text => typeof text === 'string' && text.trim().length > 0), code).toBe(true)
    expect(new Set(meanings.map(text => text.normalize('NFC').toLocaleLowerCase())).size, code).toBe(words.length)
    expect(sentences.every(sentence => sentence.text[code]?.trim().length > 0), code).toBe(true)
  }
})

it('adds new word identities rather than duplicating vocabulary from the existing categories', async () => {
  const existing = (await Promise.all(LEVELS.filter(level => level !== 21).map(loadLevel))).flat()
  const keys = new Set(existing.map(card => card.word))
  for (const card of words) expect(keys.has(card.word), card.word).toBe(false)
})

it('builds valid missing-word gaps and distinct distractors in every Travel language', () => {
  for (const { code } of LANGUAGES) {
    const round = createClozeRound({ sentences, targetLang: code })
    expect(round.fullText.slice(round.gapStart, round.gapStart + round.missingWord.length), code).toBe(round.missingWord)
    expect(round.gapLength, code).toBeGreaterThan(0)
    expect(round.leftOption, code).not.toBe(round.rightOption)
    expect(round.leftOption, code).not.toBe('?')
    expect(round.rightOption, code).not.toBe('?')
  }
})
