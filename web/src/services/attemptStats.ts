import { loadStatMap, nextStatCount, statCount, statRecord, statScore } from './statValues.ts'

/** Sentences and Cloze retain separate ledgers with the same attempt schema. */
export interface AttemptStat {
  attempts: number
  bestScore: number
  lastScore: number
  totalScore: number
  lastSeen: number
  right: number
  wrong: number
}

export function normalizeAttemptStat(value: unknown): AttemptStat {
  const input = statRecord(value) ?? {}
  const attempts = statCount(input.attempts)
  const right = Math.min(attempts, statCount(input.right))
  const wrong = Math.min(attempts - right, statCount(input.wrong))
  const total = input.totalScore
  return {
    attempts,
    bestScore: attempts ? statScore(input.bestScore) : 0,
    lastScore: attempts ? statScore(input.lastScore) : 0,
    totalScore: typeof total === 'number' && Number.isFinite(total) && total >= 0 && total <= attempts * 100 ? total : 0,
    lastSeen: statCount(input.lastSeen),
    right,
    wrong,
  }
}

export const loadAttemptStats = (key: string) => loadStatMap(key, normalizeAttemptStat)

export function recordAttempt(stats: Record<string, AttemptStat>, id: string, score: number, passScore: number): Record<string, AttemptStat> {
  const prev = normalizeAttemptStat(Object.hasOwn(stats, id) ? stats[id] : undefined)
  const nextScore = statScore(score)
  const correct = nextScore >= passScore
  const attempts = nextStatCount(prev.attempts)
  return {
    ...stats,
    [id]: {
      attempts,
      bestScore: Math.max(prev.bestScore, nextScore),
      lastScore: nextScore,
      totalScore: Math.min(attempts * 100, prev.totalScore + nextScore),
      lastSeen: Date.now(),
      right: correct ? Math.min(attempts - prev.wrong, nextStatCount(prev.right)) : prev.right,
      wrong: correct ? prev.wrong : Math.min(attempts - prev.right, nextStatCount(prev.wrong)),
    },
  }
}
