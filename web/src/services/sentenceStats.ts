import { loadAttemptStats, recordAttempt, type AttemptStat } from './attemptStats.ts'

export const SENTENCE_PASS_SCORE = 70

const STATS_KEY = 'freelang-sentence-stats'

export type SentenceStat = AttemptStat

export type SentenceStatsMap = Record<string, SentenceStat>

export function loadSentenceStats(): SentenceStatsMap {
  return loadAttemptStats(STATS_KEY)
}

function saveSentenceStats(stats: SentenceStatsMap) {
  try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)) } catch { /* Keep practice running when storage is unavailable. */ }
}

export function recordSentenceAttempt(stats: SentenceStatsMap, id: string, score: number): SentenceStatsMap {
  const next = recordAttempt(stats, id, score, SENTENCE_PASS_SCORE)
  saveSentenceStats(next)
  return next
}
