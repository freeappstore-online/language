import { loadAttemptStats, recordAttempt, type AttemptStat } from './attemptStats.ts'

export const CLOZE_PASS_SCORE = 70

const STATS_KEY = 'freelang-cloze-stats'

export type ClozeStat = AttemptStat

export type ClozeStatsMap = Record<string, ClozeStat>

export function loadClozeStats(): ClozeStatsMap {
  return loadAttemptStats(STATS_KEY)
}

function saveClozeStats(stats: ClozeStatsMap) {
  try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)) } catch { /* Keep practice running when storage is unavailable. */ }
}

export function recordClozeAttempt(stats: ClozeStatsMap, id: string, score: number): ClozeStatsMap {
  const next = recordAttempt(stats, id, score, CLOZE_PASS_SCORE)
  saveClozeStats(next)
  return next
}
