import { practiceRecencyWeight } from './practiceRecency.ts'
import type { AttemptStat } from './attemptStats.ts'
import type { Sentence } from '../types.ts'

/** Random choice where an item's chance is proportional to its weight. */
export function pickWeighted<T>(items: readonly T[], weight: (item: T) => number): T {
  const weights = items.map(weight)
  let remaining = Math.random() * weights.reduce((sum, value) => sum + value, 0)
  for (let index = 0; index < items.length; index++) {
    remaining -= weights[index]
    if (remaining <= 0) return items[index]
  }
  return items[items.length - 1]
}

/** Prefer new sentences, then those with low scores or not seen recently. */
export function pickWeightedSentence(pool: Sentence[], stats: Record<string, AttemptStat>, exclude?: Sentence): Sentence {
  const candidates = exclude ? pool.filter(sentence => sentence.id !== exclude.id) : pool
  if (!candidates.length) return pool[0]
  const now = Date.now()
  return pickWeighted(candidates, sentence => {
    const stat = stats[sentence.id]
    if (!stat) return 3
    const average = stat.attempts > 0 ? stat.totalScore / stat.attempts : 50
    return 1 + (100 - average) / 25 + practiceRecencyWeight(stat.lastSeen, now) + (stat.attempts < 2 ? 1 : 0)
  })
}
