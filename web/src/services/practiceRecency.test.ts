import { afterEach, expect, it, vi } from 'vitest'
import { pickWeightedCard } from './scores.ts'
import { practiceRecencyWeight } from './practiceRecency.ts'

afterEach(() => vi.restoreAllMocks())

it('keeps weighted Words selection valid when the clock moves backward', () => {
  const now = 1_700_000_000_000
  vi.spyOn(Date, 'now').mockReturnValue(now)
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const cards = [{ word: 'future-seen' }, { word: 'new' }]
  const stats = { 'future-seen': { correct: 0, wrong: 1, lastSeen: now + 100 * 86_400_000 } }
  expect(pickWeightedCard(cards, stats)).toBe(cards[0])
})


it.each([
  [-100 * 86_400_000, 0],
  [-1, 0],
  [0, 0],
  [6 * 3_600_000, 0.25],
  [86_400_000, 1],
  [2 * 86_400_000, 2],
  [100 * 86_400_000, 2],
])('assigns the bounded recency boost for an age of %ims', (age, expected) => {
  const now = 1_700_000_000_000
  expect(practiceRecencyWeight(now - age, now)).toBe(expected)
})

it('does not turn an unavailable timestamp into a nonfinite selection weight', () => {
  expect(practiceRecencyWeight(Number.NaN)).toBe(0)
  expect(practiceRecencyWeight(Number.POSITIVE_INFINITY)).toBe(0)
  expect(practiceRecencyWeight(0, Number.NaN)).toBe(0)
})
