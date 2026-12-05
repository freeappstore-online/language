import { useCallback, useMemo, useState } from 'react'
import { createMasterySession, type MasteryThreshold } from '../services/mastery.ts'

/** Successful writes update selection immediately without restarting the active round. */
export function useMastery(scope: string, threshold: MasteryThreshold) {
  const session = useMemo(() => createMasterySession(scope, threshold), [scope, threshold])
  const [resetVersion, setResetVersion] = useState(0)
  const resetProgress = useCallback(() => {
    session.reset()
    setResetVersion(version => version + 1)
  }, [session])
  return { getCount: session.getCount, isMastered: session.isMastered, recordSuccess: session.recordSuccess, resetProgress, resetVersion }
}
