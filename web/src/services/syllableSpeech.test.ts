import { expect, it } from 'vitest'
import { findSyllableSpeechPrefix } from './syllableSpeech.ts'
import { getSyllables } from '../data/syllables.ts'

it.each(['ме', 'меня', 'менять', 'МЕНЯ!', '«МЕ́ня»', 'меня зовут Анна'])(
  'accepts the target at the beginning of the first word: %s', heard => {
    expect(findSyllableSpeechPrefix('ме', heard)).toBe(heard === 'ме' ? 'ме' : heard === 'менять' ? 'менять' : 'меня')
  },
)

it.each(['не', 'ne', 'мeня', 'меow', 'поменять', 'это меня', 'не меня', '1 меня', 'ме123', ''])(
  'rejects wrong initials, mixed scripts and later/interior matches: %s', heard => {
    expect(findSyllableSpeechPrefix('ме', heard)).toBeNull()
  },
)

it('preserves ё/е and й/и distinctions while accepting canonical Unicode spellings', () => {
  expect(findSyllableSpeechPrefix('мё', 'мёд')).toBe('мёд')
  expect(findSyllableSpeechPrefix('мё', 'ме\u0308д')).toBe('мёд')
  expect(findSyllableSpeechPrefix('мё', 'меня')).toBeNull()
  expect(findSyllableSpeechPrefix('ме', 'мёд')).toBeNull()
  expect(findSyllableSpeechPrefix('ми', 'мй')).toBeNull()
})

it('accepts every curated example only for its own initial syllable', () => {
  const cards = getSyllables('ru')
  for (const card of cards) {
    expect(findSyllableSpeechPrefix(card.letter, card.pronunciation)).toBe(card.pronunciation)
    for (const other of cards.filter(other => other.letter !== card.letter)) {
      expect(findSyllableSpeechPrefix(other.letter, card.pronunciation)).toBeNull()
    }
  }
})
