import type { PracticeInputMode } from './settings.ts'

const STORAGE_KEY = 'freelang-mastery-v1'
export const MASTERY_CHANGE_EVENT = 'freelang-mastery-change'
export type MasteryThreshold = 1 | 2 | 3 | 4 | 5
export type MasteryExercise = 'words' | 'spelling' | 'cloze' | 'sentences' | 'alphabet' | 'syllables'
type MasteryCounts = Record<string, number>
type MasteryLedger = Record<string, MasteryCounts>

export function normalizeMasteryThreshold(value: unknown): MasteryThreshold {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5 ? value : 2
}

export function masteryScope({ exercise, nativeLang, targetLang, inputMode, variant = '' }: {
  exercise: MasteryExercise
  nativeLang: string
  targetLang: string
  inputMode: PracticeInputMode
  variant?: string
}) {
  return JSON.stringify([exercise, nativeLang, targetLang, inputMode, variant])
}

export function masteryWordKey(word: string) {
  return word.normalize('NFC').trim().toLowerCase()
}

function loadLedger(): MasteryLedger {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return Object.fromEntries(Object.entries(parsed).flatMap(([scope, raw]) => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return []
      const counts: MasteryCounts = Object.fromEntries(Object.entries(raw).filter((entry): entry is [string, number] => {
        const [item, count] = entry
        return Boolean(item) && typeof count === 'number' && Number.isSafeInteger(count) && count > 0 && count <= 5
      }))
      return [[scope, counts]]
    }))
  } catch { return {} }
}

export function loadMastery(scope: string): MasteryCounts {
  const ledger = loadLedger()
  return Object.hasOwn(ledger, scope) ? ledger[scope] : {}
}

/** Read related exercise scopes from one validated storage snapshot. */
export function loadMasteryScopes(scopes: readonly string[]): Record<string, MasteryCounts> {
  const ledger = loadLedger()
  return Object.fromEntries(scopes.map(scope => [scope, Object.hasOwn(ledger, scope) ? ledger[scope] : {}]))
}

function saveLedger(ledger: MasteryLedger) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(ledger)) } catch { /* Practice remains usable when storage is unavailable. */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(MASTERY_CHANGE_EVENT))
}

/** A successful completed turn counts once, independently of attempts or daily scoring. */
export function recordMasterySuccess(scope: string, item: string, knownCounts: MasteryCounts = {}): MasteryCounts {
  const ledger = loadLedger()
  const counts = Object.hasOwn(ledger, scope) ? ledger[scope] : {}
  const previous = Math.max(Object.hasOwn(counts, item) ? counts[item] : 0, Object.hasOwn(knownCounts, item) ? knownCounts[item] : 0)
  const next = { ...knownCounts, ...counts, [item]: Math.min(previous + 1, 5) }
  saveLedger({ ...ledger, [scope]: next })
  return next
}

export function resetMastery(scope: string) {
  const ledger = loadLedger()
  delete ledger[scope]
  saveLedger(ledger)
}

/** A scope session keeps selection reads cheap; successful writes merge with persisted progress. */
export function createMasterySession(scope: string, threshold: MasteryThreshold) {
  let counts = loadMastery(scope)
  return {
    isMastered: (item: string) => (Object.hasOwn(counts, item) ? counts[item] : 0) >= threshold,
    recordSuccess: (item: string) => { counts = recordMasterySuccess(scope, item, counts) },
    reset: () => { resetMastery(scope); counts = {} },
  }
}
