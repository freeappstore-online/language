import { afterEach, expect, it, vi } from 'vitest'
import { recordClozeAttempt } from './clozeStats.ts'
import { recordSentenceAttempt } from './sentenceStats.ts'

afterEach(() => vi.restoreAllMocks())

it.each([
  { mode: 'missing word', record: recordClozeAttempt },
  { mode: 'sentences', record: recordSentenceAttempt },
])('continues grading $mode when device storage is full', ({ record }) => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Full', 'QuotaExceededError') })
  const first = record({}, 'sentence', 100)
  const next = record(first, 'sentence', 0)
  expect(next.sentence).toMatchObject({ attempts: 2, right: 1, wrong: 1, lastScore: 0, totalScore: 100 })
})
