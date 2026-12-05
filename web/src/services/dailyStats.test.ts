import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { dailyTotals, loadDailyStats, localDayKey, recordDailyTurn } from './dailyStats.ts'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

it('records completed turns across exercises and derives positive or negative points', () => {
  const date = new Date(2026, 11, 5, 14)
  recordDailyTurn('flashcards', true, date)
  recordDailyTurn('spelling', true, date)
  recordDailyTurn('cloze', false, date)
  recordDailyTurn('sentences', false, date)
  recordDailyTurn('sentences', false, date)
  expect(loadDailyStats()).toEqual({ '2026-12-05': {
    flashcards: { correct: 1, failed: 0 }, spelling: { correct: 1, failed: 0 },
    cloze: { correct: 0, failed: 1 }, sentences: { correct: 0, failed: 2 },
  } })
  expect(dailyTotals(loadDailyStats())).toEqual({ correct: 2, failed: 3, points: -1 })
})

it('retains separately scoped alphabet and syllable points without adding word statistics', () => {
  recordDailyTurn('alphabet', true)
  recordDailyTurn('syllables', false)
  expect(dailyTotals(loadDailyStats())).toEqual({ correct: 1, failed: 1, points: 0 })
  expect(localStorage.getItem('freelang-word-stats')).toBeNull()
  expect(Object.values(loadDailyStats())[0]).toEqual({ alphabet: { correct: 1, failed: 0 }, syllables: { correct: 0, failed: 1 } })
})

it('separates local days at midnight and retains prior-day history', () => {
  const before = new Date(2026, 11, 5, 23, 59, 59, 999)
  const after = new Date(2026, 11, 6, 0, 0, 0)
  expect(localDayKey(before)).toBe('2026-12-05')
  expect(localDayKey(after)).toBe('2026-12-06')
  recordDailyTurn('flashcards', true, before)
  recordDailyTurn('flashcards', false, after)
  expect(dailyTotals(loadDailyStats(), '2026-12-05').points).toBe(1)
  expect(dailyTotals(loadDailyStats(), '2026-12-06').points).toBe(-1)
  expect(dailyTotals(loadDailyStats()).points).toBe(0)
  expect(dailyTotals(loadDailyStats(), '2026-12-07')).toEqual({ correct: 0, failed: 0, points: 0 })
})

it('uses calendar days through daylight-saving changes and year boundaries', () => {
  const dates = [new Date(2026, 9, 4, 0, 10), new Date(2026, 9, 4, 23, 50), new Date(2027, 0, 1, 0, 1)]
  dates.forEach(date => recordDailyTurn('cloze', true, date))
  expect(Object.keys(loadDailyStats())).toEqual(['2026-10-04', '2027-01-01'])
  expect(dailyTotals(loadDailyStats(), '2026-10-04').correct).toBe(2)
})

it('starts daily history fresh rather than inventing dates for existing aggregate scores', () => {
  localStorage.setItem('freelang-flashcard-scores', JSON.stringify({ correct: 99, total: 100 }))
  localStorage.setItem('freelang-word-stats', JSON.stringify({ cat: { correct: 99, wrong: 1 } }))
  expect(loadDailyStats()).toEqual({})
  expect(dailyTotals(loadDailyStats())).toEqual({ correct: 0, failed: 0, points: 0 })
})

it('ignores malformed daily entries and invalid counters without losing valid history', () => {
  localStorage.setItem('freelang-daily-stats', JSON.stringify({
    '2026-02-30': { flashcards: { correct: 3, failed: 1 } },
    '2026-12-05': { flashcards: { correct: 2, failed: -1 }, spelling: { correct: 0.5, failed: 1 }, unknown: { correct: 900 } },
    invalid: { flashcards: { correct: 2 } },
    '2026-12-06': null,
  }))
  expect(loadDailyStats()).toEqual({ '2026-12-05': { flashcards: { correct: 2, failed: 0 }, spelling: { correct: 0, failed: 1 } } })
})

it('does not interrupt grading when browser storage is blocked', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
  expect(dailyTotals(recordDailyTurn('flashcards', true))).toEqual({ correct: 1, failed: 0, points: 1 })
})
