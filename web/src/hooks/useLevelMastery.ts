import { useEffect, useMemo, useState } from 'react'
import { MASTERY_CHANGE_EVENT } from '../services/mastery.ts'
import { computeLevelCompletion, loadLevelInventory, readLevelMasteryProgress, type LevelInventory, type LevelMasteryContext } from '../services/levelMastery.ts'

export function useLevelMastery(levels: readonly number[], currentLevel: number, open: boolean, context: LevelMasteryContext) {
  const { nativeLang, targetLang, masteryThreshold } = context
  const [content, setContent] = useState<Record<string, LevelInventory>>({})
  const [errors, setErrors] = useState<Record<string, boolean>>({})
  const [version, setVersion] = useState(0)
  const levelsKey = levels.join(',')

  useEffect(() => {
    const refresh = () => setVersion(value => value + 1)
    window.addEventListener(MASTERY_CHANGE_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(MASTERY_CHANGE_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    const queue = [currentLevel, ...levelsKey.split(',').map(Number).filter(level => level !== currentLevel)]
    const worker = async () => {
      while (!cancelled && queue.length) {
        const level = queue.shift()!
        const key = JSON.stringify([level, nativeLang, targetLang])
        try {
          const inventory = await loadLevelInventory(level, targetLang, nativeLang)
          if (!cancelled) {
            setContent(previous => previous[key] === inventory ? previous : { ...previous, [key]: inventory })
            setErrors(previous => {
              if (!previous[key]) return previous
              const next = { ...previous }
              delete next[key]
              return next
            })
          }
        } catch {
          if (!cancelled) setErrors(previous => ({ ...previous, [key]: true }))
        }
      }
    }
    void Promise.all([worker(), worker()])
    return () => { cancelled = true }
  }, [currentLevel, levelsKey, nativeLang, open, targetLang])

  // Storage is external state: menu opening and change notifications invalidate
  // this snapshot even when the scope is unchanged. Inventory arrivals do not.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const progress = useMemo(() => readLevelMasteryProgress({ nativeLang, targetLang, masteryThreshold }), [masteryThreshold, nativeLang, open, targetLang, version])
  const summaries = useMemo(() => {
    const options = { nativeLang, targetLang, masteryThreshold }
    return Object.fromEntries(levelsKey.split(',').map(Number).flatMap(level => {
      const inventory = content[JSON.stringify([level, nativeLang, targetLang])]
      return inventory ? [[level, computeLevelCompletion(inventory, options, progress)]] : []
    }))
  }, [content, levelsKey, masteryThreshold, nativeLang, progress, targetLang])

  return { summaries, errors: Object.fromEntries(levels.map(level => [level, errors[JSON.stringify([level, nativeLang, targetLang])] ?? false])) }
}
