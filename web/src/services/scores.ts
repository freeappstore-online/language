import type { FlashCardScore } from '../types.ts'
import { loadStatMap, nextStatCount, statCount, statRecord } from './statValues.ts'

const SCORES_KEY = 'freelang-flashcard-scores'
const SPELLING_SCORES_KEY = 'freelang-spelling-scores'
const WORD_STATS_KEY = 'freelang-word-stats'
type ScoreScope = 'flashcards' | 'spelling'

// --- Session scores (streak, accuracy) ---

function getScoresKey(scope: ScoreScope) {
  return scope === 'spelling' ? SPELLING_SCORES_KEY : SCORES_KEY
}

export function loadScores(scope: ScoreScope = 'flashcards'): FlashCardScore {
  try {
    const raw = localStorage.getItem(getScoresKey(scope))
      ?? (scope === 'flashcards' ? localStorage.getItem('lango-flashcard-scores') : null)
    if (raw) return normalizeScores(JSON.parse(raw))
  } catch { /* ignore */ }
  return { correct: 0, total: 0, streak: 0, bestStreak: 0 }
}

function normalizeScores(value: unknown): FlashCardScore {
  const input = statRecord(value) ?? {}
  const correct = statCount(input.correct)
  const total = Math.max(correct, statCount(input.total))
  const streak = Math.min(correct, statCount(input.streak))
  const bestStreak = Math.max(streak, Math.min(correct, statCount(input.bestStreak)))
  return { correct, total, streak, bestStreak }
}

function saveScores(scores: FlashCardScore, scope: ScoreScope) {
  try {
    localStorage.setItem(getScoresKey(scope), JSON.stringify(scores))
  } catch { /* Continue practice with in-memory scores if storage is full or blocked. */ }
}

export function recordAnswer(scores: FlashCardScore, correct: boolean, scope: ScoreScope = 'flashcards'): FlashCardScore {
  const previous = normalizeScores(scores)
  const streak = correct ? nextStatCount(previous.streak) : 0
  const bestStreak = Math.max(previous.bestStreak, streak)
  const next = {
    correct: correct ? nextStatCount(previous.correct) : previous.correct,
    total: nextStatCount(previous.total),
    streak,
    bestStreak,
  }
  saveScores(next, scope)
  return next
}

// --- Per-word stats ---

export interface WordStat {
  correct: number
  wrong: number
  lastSeen: number // timestamp
}

export type WordStatsMap = Record<string, WordStat>

export function loadWordStats(): WordStatsMap {
  return loadStatMap(WORD_STATS_KEY, normalizeWordStat)
}

function normalizeWordStat(value: unknown): WordStat {
  const input = statRecord(value) ?? {}
  return { correct: statCount(input.correct), wrong: statCount(input.wrong), lastSeen: statCount(input.lastSeen) }
}

function saveWordStats(stats: WordStatsMap) {
  try {
    localStorage.setItem(WORD_STATS_KEY, JSON.stringify(stats))
  } catch { /* Persistence must not interrupt grading or card advancement. */ }
}

export function recordWordAnswer(stats: WordStatsMap, word: string, correct: boolean): WordStatsMap {
  const prev = normalizeWordStat(Object.hasOwn(stats, word) ? stats[word] : undefined)
  const next = {
    ...stats,
    [word]: {
      correct: correct ? nextStatCount(prev.correct) : prev.correct,
      wrong: correct ? prev.wrong : nextStatCount(prev.wrong),
      lastSeen: Date.now(),
    },
  }
  saveWordStats(next)
  return next
}

// --- Smart card selection ---
// Words with more wrong answers and less recently seen get higher weight

export function pickWeightedCard<T extends { word: string }>(
  pool: T[],
  stats: WordStatsMap,
  exclude?: T,
): T {
  const filtered = exclude ? pool.filter(c => c.word !== exclude.word) : pool
  if (filtered.length === 0) return pool[0]

  const now = Date.now()
  const weights = filtered.map((card) => {
    const s = Object.hasOwn(stats, card.word) ? stats[card.word] : undefined
    if (!s) return 3 // never seen = high priority

    const total = s.correct + s.wrong
    const errorRate = total > 0 ? s.wrong / total : 0.5
    const hoursSince = (now - s.lastSeen) / (1000 * 60 * 60)
    const timeFactor = Math.min(hoursSince / 24, 2) // caps at 2x after 48h

    // Higher weight for: more errors, longer since last seen, fewer attempts
    return 1 + errorRate * 3 + timeFactor + (total < 3 ? 1 : 0)
  })

  const totalWeight = weights.reduce((a, b) => a + b, 0)
  let r = Math.random() * totalWeight
  for (let i = 0; i < filtered.length; i++) {
    r -= weights[i]
    if (r <= 0) return filtered[i]
  }
  return filtered[filtered.length - 1]
}
