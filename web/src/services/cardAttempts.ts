export type CardAttemptLimit = 1 | 2 | 3

export function normalizeCardAttemptLimit(value: unknown): CardAttemptLimit {
  return value === 2 || value === 3 ? value : 1
}
