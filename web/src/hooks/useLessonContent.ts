import { useCallback, useEffect, useState } from 'react'

type Result<T> = { key: string; data: T | null; error: boolean }

/** Failed or superseded chunk requests never expose the previous lesson as current. */
export function useLessonContent<T>(level: number, load: (level: number) => Promise<T>, family = 'lesson', onLoaded?: (data: T) => void) {
  const [attempt, setAttempt] = useState(0)
  const key = JSON.stringify([family, level, attempt])
  const [result, setResult] = useState<Result<T> | null>(null)
  const retry = useCallback(() => setAttempt(value => value + 1), [])

  useEffect(() => {
    let cancelled = false
    void Promise.resolve().then(() => load(level)).then(data => {
      if (cancelled) return
      onLoaded?.(data)
      setResult({ key, data, error: false })
    }).catch(() => { if (!cancelled) setResult({ key, data: null, error: true }) })
    return () => { cancelled = true }
  }, [key, level, load, onLoaded])

  return { key, data: result?.key === key ? result.data : null, error: result?.key === key && result.error, retry }
}
