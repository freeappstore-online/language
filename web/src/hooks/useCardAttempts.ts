import { useCallback, useRef } from 'react'
import { normalizeCardAttemptLimit, type CardAttemptLimit } from '../services/cardAttempts.ts'

/** Counts submitted answers once; callers reset when selecting or skipping a card. */
export function useCardAttempts(limit: CardAttemptLimit) {
  const used = useRef(0)
  const resetAttempts = useCallback(() => { used.current = 0 }, [])
  const shouldRetry = useCallback((correct: boolean) => {
    used.current++
    return !correct && used.current < normalizeCardAttemptLimit(limit)
  }, [limit])
  return { shouldRetry, resetAttempts }
}
