import { expect, it } from 'vitest'
import { scoreSentence } from './sentenceScore.ts'

const sentence = 'Я вижу большую собаку.'

it('keeps later words correct after a dropped first word', () => {
  const result = scoreSentence(sentence, 'вижу большую собаку')
  expect(result.score).toBe(75)
  expect(result.words.map(word => word.ok)).toEqual([false, true, true, true])
})

it('shows the misheard word beside the word it replaced', () => {
  expect(scoreSentence(sentence, 'я вижу большую кошку').words.at(-1)).toEqual({ expected: 'собаку', got: 'кошку', ok: false })
})

it('counts inserted words against the score, so a changed meaning cannot pass', () => {
  expect(scoreSentence('I see a cat', 'I do not see a cat').score).toBe(67)
})

it('scores order, empty speech and digits', () => {
  expect(scoreSentence('one two three', 'three two one').score).toBe(33)
  expect(scoreSentence(sentence, '').score).toBe(0)
  expect(scoreSentence('Warte fünf Minuten', 'warte 5 Minuten').score).toBe(100)
  expect(scoreSentence('Warte fünf Minuten', '5 Minuten').score).toBe(67)
})
