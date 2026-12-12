import { beforeEach, expect, it } from 'vitest'
import { loadScores, loadWordStats, recordAnswer, recordWordAnswer } from './scores.ts'
import { loadSentenceStats, recordSentenceAttempt } from './sentenceStats.ts'
import { loadClozeStats, recordClozeAttempt } from './clozeStats.ts'

beforeEach(() => localStorage.clear())

it.each(['null', '[]', '"old data"', 'false'])('ignores non-record stored statistics (%s)', raw => {
  for (const key of ['freelang-flashcard-scores', 'freelang-word-stats', 'freelang-sentence-stats', 'freelang-cloze-stats']) localStorage.setItem(key, raw)
  expect(loadScores()).toEqual({ correct: 0, total: 0, streak: 0, bestStreak: 0 })
  expect(loadWordStats()).toEqual({})
  expect(loadSentenceStats()).toEqual({})
  expect(loadClozeStats()).toEqual({})
})

it('preserves valid word entries and counters without accepting coercible or invalid numbers', () => {
  localStorage.setItem('freelang-word-stats', JSON.stringify({
    good: { correct: 4, wrong: 2, lastSeen: 123 },
    partial: { correct: 2, wrong: '3', lastSeen: -10 },
    invalid: { correct: -1, wrong: 1.5, lastSeen: 1e100 },
    empty: null, array: [1, 2], text: 'bad',
  }))
  expect(loadWordStats()).toEqual({
    good: { correct: 4, wrong: 2, lastSeen: 123 },
    partial: { correct: 2, wrong: 0, lastSeen: 0 },
    invalid: { correct: 0, wrong: 0, lastSeen: 0 },
  })
  const next = recordWordAnswer(loadWordStats(), 'partial', false)
  expect(next.partial).toEqual({ correct: 2, wrong: 1, lastSeen: expect.any(Number) })
})

it('recovers malformed session scores and retains separate legacy and spelling records', () => {
  localStorage.setItem('freelang-flashcard-scores', JSON.stringify({ correct: '2', total: 4, streak: -1, bestStreak: 3.2 }))
  localStorage.setItem('freelang-spelling-scores', JSON.stringify({ correct: 2, total: 3, streak: 1, bestStreak: 2 }))
  expect(recordAnswer(loadScores(), true)).toEqual({ correct: 1, total: 5, streak: 1, bestStreak: 1 })
  expect(loadScores('spelling')).toEqual({ correct: 2, total: 3, streak: 1, bestStreak: 2 })
  localStorage.removeItem('freelang-flashcard-scores')
  localStorage.setItem('lango-flashcard-scores', JSON.stringify({ correct: 3, total: 4, streak: 1, bestStreak: 2 }))
  expect(loadScores()).toEqual({ correct: 3, total: 4, streak: 1, bestStreak: 2 })
})

it('keeps score totals and streaks consistent and counters safe at the numeric limit', () => {
  localStorage.setItem('freelang-flashcard-scores', JSON.stringify({ correct: 8, total: 2, streak: 12, bestStreak: 1 }))
  expect(loadScores()).toEqual({ correct: 8, total: 8, streak: 8, bestStreak: 8 })
  localStorage.setItem('freelang-flashcard-scores', '{"correct":1e400,"total":2,"streak":null,"bestStreak":0}')
  expect(recordAnswer(loadScores(), false)).toEqual({ correct: 0, total: 3, streak: 0, bestStreak: 0 })
  const max = Number.MAX_SAFE_INTEGER
  expect(recordAnswer({ correct: max, total: max, streak: max, bestStreak: max }, true)).toEqual({ correct: max, total: max, streak: max, bestStreak: max })
})

it.each([
  ['freelang-sentence-stats', loadSentenceStats, recordSentenceAttempt],
  ['freelang-cloze-stats', loadClozeStats, recordClozeAttempt],
] as const)('normalizes %s while retaining valid legacy history and safe subsequent grading', (key, load, record) => {
  localStorage.setItem(key, JSON.stringify({
    old: { attempts: 3, bestScore: 90, lastScore: 60, totalScore: 210, lastSeen: 123 },
    partial: { attempts: '3', bestScore: -1, lastScore: 120, totalScore: '210', lastSeen: -1, right: false, wrong: 0.5 },
    empty: null, array: [],
  }))
  const normalized = load()
  expect(normalized.old).toEqual({ attempts: 3, bestScore: 90, lastScore: 60, totalScore: 210, lastSeen: 123, right: 0, wrong: 0 })
  expect(normalized.partial).toEqual({ attempts: 0, bestScore: 0, lastScore: 0, totalScore: 0, lastSeen: 0, right: 0, wrong: 0 })
  expect(normalized).not.toHaveProperty('empty')
  expect(normalized).not.toHaveProperty('array')
  const next = record(normalized, 'partial', 80)
  expect(next.partial).toMatchObject({ attempts: 1, bestScore: 80, lastScore: 80, totalScore: 80, right: 1, wrong: 0 })
  expect(next.old).toEqual(normalized.old)
})

it.each([loadSentenceStats, loadClozeStats])('keeps attempt totals and percentages within their possible bounds', load => {
  for (const key of ['freelang-sentence-stats', 'freelang-cloze-stats']) localStorage.setItem(key, JSON.stringify({
    item: { attempts: 2, right: 6, wrong: 6, totalScore: 300, bestScore: 101, lastScore: -1, lastSeen: 123 },
  }))
  expect(load().item).toEqual({ attempts: 2, right: 2, wrong: 0, totalScore: 0, bestScore: 0, lastScore: 0, lastSeen: 123 })
})

it.each([recordSentenceAttempt, recordClozeAttempt])('does not turn an invalid incoming score into a successful attempt', record => {
  for (const score of [Number.NaN, Number.POSITIVE_INFINITY, -1, 101]) {
    expect(record({}, 'item', score).item).toMatchObject({ attempts: 1, right: 0, wrong: 1, totalScore: 0, lastScore: 0, bestScore: 0 })
  }
})

it('does not rewrite unrelated progress or malformed source data during reads', () => {
  localStorage.setItem('freelang-word-stats', 'null')
  localStorage.setItem('freelang-mastery-v1', 'mastery preserved')
  localStorage.setItem('freelang-daily-stats', 'daily preserved')
  loadWordStats()
  expect(localStorage.getItem('freelang-word-stats')).toBe('null')
  expect(localStorage.getItem('freelang-mastery-v1')).toBe('mastery preserved')
  expect(localStorage.getItem('freelang-daily-stats')).toBe('daily preserved')
})
