import type { PracticeMode } from '../types.ts'

const STORAGE_KEY = 'freelang-daily-stats'
export type DailyPracticeMode = PracticeMode | 'alphabet' | 'syllables'
const MODES: DailyPracticeMode[] = ['flashcards', 'spelling', 'cloze', 'sentences', 'alphabet', 'syllables']

export interface DailyTurnCounts { correct: number; failed: number }
export type DailyStats = Record<string, Partial<Record<DailyPracticeMode, DailyTurnCounts>>>
export interface DailyTotals extends DailyTurnCounts { points: number }

/** Calendar dates follow the learner's device timezone, including across daylight saving. */
export function localDayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function validDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const [year, month, date] = day.split('-').map(Number)
  return year >= 1000 && localDayKey(new Date(year, month - 1, date)) === day
}

const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0

export function loadDailyStats(): DailyStats {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return normalizeDailyStats(parsed)
  } catch { return {} }
}

export function normalizeDailyStats(parsed: unknown): DailyStats {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
  const stats: DailyStats = {}
  for (const [day, raw] of Object.entries(parsed)) {
    if (!validDay(day) || !raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const modes: DailyStats[string] = {}
    for (const mode of MODES) {
      const entry = (raw as Record<string, unknown>)[mode]
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
      const values = entry as Record<string, unknown>
      const counts = { correct: count(values.correct), failed: count(values.failed) }
      if (counts.correct || counts.failed) modes[mode] = counts
    }
    if (Object.keys(modes).length) stats[day] = modes
  }
  return stats
}

/** Call once for a completed turn; intermediate retries and skips never reach this function. */
export function recordDailyTurn(mode: DailyPracticeMode, correct: boolean, date = new Date()): DailyStats {
  const stats = loadDailyStats()
  const day = localDayKey(date)
  const previous = stats[day]?.[mode] ?? { correct: 0, failed: 0 }
  const next = {
    ...stats,
    [day]: {
      ...stats[day],
      [mode]: { correct: previous.correct + Number(correct), failed: previous.failed + Number(!correct) },
    },
  }
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { /* Grading must continue when storage is unavailable. */ }
  return next
}

export function dailyTotals(stats: DailyStats, day?: string): DailyTotals {
  const days = day ? [stats[day]] : Object.values(stats)
  let correct = 0
  let failed = 0
  for (const modes of days) {
    for (const counts of Object.values(modes ?? {})) {
      correct += counts.correct
      failed += counts.failed
    }
  }
  return { correct, failed, points: correct - failed }
}
