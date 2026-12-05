import type { PracticeInputMode } from './settings.ts'

const STORAGE_KEY = 'freelang-mastery-v1'
export const MASTERY_CHANGE_EVENT = 'freelang-mastery-change'
export type MasteryThreshold = 1 | 2 | 3 | 4 | 5
export type MasteryExercise = 'words' | 'spelling' | 'cloze' | 'sentences' | 'alphabet' | 'syllables'
type MasteryCounts = Record<string, number>
type MasteryLedger = Record<string, MasteryCounts>
type SessionSnapshot = { counts: MasteryCounts; persisted: MasteryCounts }
let storageVersion = 0

// Successful same-tab writes and other-tab changes invalidate sessions lazily.
// Selection can then test a whole deck without a storage read for every card.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key === STORAGE_KEY || event.key === null) storageVersion++
  })
}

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

/** Unreadable storage differs from a readable empty/reset ledger. */
function readLedger(): MasteryLedger | undefined {
  let raw: string | null
  try { raw = localStorage.getItem(STORAGE_KEY) } catch { return undefined }
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}')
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
  const ledger = readLedger() ?? {}
  return Object.hasOwn(ledger, scope) ? ledger[scope] : {}
}

/** Read related exercise scopes from one validated storage snapshot. */
export function loadMasteryScopes(scopes: readonly string[]): Record<string, MasteryCounts> {
  const ledger = readLedger() ?? {}
  return Object.fromEntries(scopes.map(scope => [scope, Object.hasOwn(ledger, scope) ? ledger[scope] : {}]))
}

function saveLedger(ledger: MasteryLedger) {
  let saved = false
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ledger))
    storageVersion++
    saved = true
  } catch { /* Keep failed writes in the active session rather than invalidating it. */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(MASTERY_CHANGE_EVENT))
  return saved
}

function sameCounts(first: MasteryCounts, second: MasteryCounts) {
  return Object.keys(first).length === Object.keys(second).length
    && Object.entries(first).every(([item, count]) => Object.hasOwn(second, item) && second[item] === count)
}

function recordSuccess(scope: string, item: string, session?: SessionSnapshot): SessionSnapshot {
  const ledger = readLedger()
  const persisted = ledger ? (Object.hasOwn(ledger, scope) ? ledger[scope] : {}) : session?.persisted ?? {}
  // Storage changes are authoritative even before their event is delivered.
  // Only reuse unsaved session progress while its persisted baseline is unchanged.
  const counts = session && (!ledger || sameCounts(session.persisted, persisted)) ? session.counts : persisted
  const next = { ...counts, [item]: Math.min((Object.hasOwn(counts, item) ? counts[item] : 0) + 1, 5) }
  // Never overwrite other scopes using a ledger we could not read.
  const saved = ledger ? saveLedger({ ...ledger, [scope]: next }) : false
  return { counts: next, persisted: saved ? next : persisted }
}

/** A successful completed turn counts once, independently of attempts or daily scoring. */
export function recordMasterySuccess(scope: string, item: string): MasteryCounts {
  return recordSuccess(scope, item).counts
}

function resetSession(scope: string, session?: SessionSnapshot): SessionSnapshot {
  const ledger = readLedger()
  const previous = ledger ? (Object.hasOwn(ledger, scope) ? ledger[scope] : {}) : session?.persisted ?? {}
  if (ledger) delete ledger[scope]
  const saved = ledger ? saveLedger(ledger) : false
  return { counts: {}, persisted: saved ? {} : previous }
}

export function resetMastery(scope: string) {
  resetSession(scope)
}

/** A scope session keeps selection reads cheap; successful writes merge with persisted progress. */
export function createMasterySession(scope: string, threshold: MasteryThreshold) {
  const initial = loadMastery(scope)
  let snapshot = { counts: initial, persisted: initial }
  let version = storageVersion
  const refresh = () => {
    if (version === storageVersion) return
    const ledger = readLedger()
    if (ledger) {
      const persisted = Object.hasOwn(ledger, scope) ? ledger[scope] : {}
      if (!sameCounts(snapshot.persisted, persisted)) snapshot = { counts: persisted, persisted }
    }
    version = storageVersion
  }
  const getCount = (item: string) => {
    refresh()
    return Object.hasOwn(snapshot.counts, item) ? snapshot.counts[item] : 0
  }
  return {
    getCount,
    isMastered: (item: string) => getCount(item) >= threshold,
    recordSuccess: (item: string) => {
      snapshot = recordSuccess(scope, item, snapshot)
      version = storageVersion
    },
    reset: () => {
      snapshot = resetSession(scope, snapshot)
      version = storageVersion
    },
  }
}
