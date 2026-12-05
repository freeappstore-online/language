import { useEffect, useState } from 'react'
import type { CompletionCategories } from '../components/practice/completionContext.ts'
import { MASTERY_CHANGE_EVENT } from '../services/mastery.ts'

interface Result { key: string; levels: number[]; loading: boolean; failed: boolean }

/** Mounted only after a deck is completed; at most two category loads run at once. */
export function useCategorySuggestions(context: CompletionCategories) {
  const { practice, currentLevel } = context
  const levelsKey = context.levels.join(',')
  const { exercise, nativeLang, targetLang, inputMode, speechExercise, masteryThreshold, lengthFilter } = practice
  const key = JSON.stringify([levelsKey, currentLevel, exercise, nativeLang, targetLang, inputMode, speechExercise, masteryThreshold, lengthFilter])
  const [result, setResult] = useState<Result>({ key: '', levels: [], loading: true, failed: false })
  const [revision, setRevision] = useState(0)
  const requestKey = `${key}:${revision}`

  useEffect(() => {
    const refresh = () => setRevision(value => value + 1)
    window.addEventListener(MASTERY_CHANGE_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => { window.removeEventListener(MASTERY_CHANGE_EVENT, refresh); window.removeEventListener('storage', refresh) }
  }, [])

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      try {
        // Keep vocabulary/transliteration outside the app shell's startup graph.
        const { loadCategoryItems, nextCategoryOrder, readCategoryProgress, remainingCategoryItems } = await import('../services/categorySuggestions.ts')
        if (cancelled) return
        const context = { exercise, nativeLang, targetLang, inputMode, speechExercise, masteryThreshold, lengthFilter }
        const order = nextCategoryOrder(levelsKey.split(',').map(Number), currentLevel)
        const counts = readCategoryProgress(context)
        const queue = [...order]
        const available = new Set<number>()
        let failed = false
        const worker = async () => {
          while (!cancelled && queue.length) {
            const level = queue.shift()!
            try {
              const items = await loadCategoryItems(level, context)
              if (items.length && remainingCategoryItems(items, counts, masteryThreshold)) available.add(level)
            } catch { failed = true }
          }
        }
        await Promise.all([worker(), worker()])
        if (!cancelled) setResult({ key: requestKey, levels: order.filter(level => available.has(level)).slice(0, 3), loading: false, failed })
      } catch {
        if (!cancelled) setResult({ key: requestKey, levels: [], loading: false, failed: true })
      }
    }
    void run()
    return () => { cancelled = true }
  }, [currentLevel, exercise, inputMode, lengthFilter, levelsKey, masteryThreshold, nativeLang, requestKey, speechExercise, targetLang])

  return { ...(result.key === requestKey ? result : { levels: [], loading: true, failed: false }), retry: () => setRevision(value => value + 1) }
}
