import { normalizeSettings, type Settings } from './settings.ts'
import { normalizeScores, normalizeWordStat, type WordStatsMap } from './scores.ts'
import { normalizeAttemptStat, type AttemptStat } from './attemptStats.ts'
import { dailyTotals, normalizeDailyStats, type DailyStats } from './dailyStats.ts'
import { statRecord } from './statValues.ts'
import type { FlashCardScore } from '../types.ts'

export const MAX_BACKUP_BYTES = 5 * 1024 * 1024
const FORMAT = 'freelang-progress'
const storageKeys = {
  settings: 'freelang-settings',
  mastery: 'freelang-mastery-v1',
  daily: 'freelang-daily-stats',
  flashcards: 'freelang-flashcard-scores',
  spelling: 'freelang-spelling-scores',
  words: 'freelang-word-stats',
  cloze: 'freelang-cloze-stats',
  sentences: 'freelang-sentence-stats',
} as const
type MasteryLedger = Record<string, Record<string, number>>
type BackupData = {
  settings: Settings
  mastery: MasteryLedger
  daily: DailyStats
  flashcards: FlashCardScore
  spelling: FlashCardScore
  words: WordStatsMap
  cloze: Record<string, AttemptStat>
  sentences: Record<string, AttemptStat>
}
export type ProgressBackup = { format: typeof FORMAT; version: 1; createdAt: string; data: BackupData }

function normalizeMap<T>(value: unknown, normalize: (entry: unknown) => T): Record<string, T> {
  return Object.fromEntries(Object.entries(statRecord(value) ?? {}).flatMap(([key, entry]) =>
    statRecord(entry) ? [[key, normalize(entry)]] : [],
  ))
}

function normalizeMastery(value: unknown): MasteryLedger {
  return normalizeMap(value, entry => Object.fromEntries(Object.entries(statRecord(entry) ?? {}).filter(([item, count]) =>
    item && typeof count === 'number' && Number.isSafeInteger(count) && count > 0 && count <= 5,
  ))) as MasteryLedger
}

/** Compare JSON values independent of property order, rejecting unknown or missing fields. */
function sameValue(first: unknown, second: unknown): boolean {
  if (first === second) return true
  const a = statRecord(first)
  const b = statRecord(second)
  if (!a || !b) return false
  return Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([key, value]) =>
    Object.hasOwn(b, key) && sameValue(value, b[key]),
  )
}

function normalizeData(data: Record<string, unknown>): BackupData {
  return {
    settings: normalizeSettings(data.settings),
    mastery: normalizeMastery(data.mastery),
    daily: normalizeDailyStats(data.daily),
    flashcards: normalizeScores(data.flashcards),
    spelling: normalizeScores(data.spelling),
    words: normalizeMap(data.words, normalizeWordStat),
    cloze: normalizeMap(data.cloze, normalizeAttemptStat),
    sentences: normalizeMap(data.sentences, normalizeAttemptStat),
  }
}

function checkSize(text: string) {
  if (new TextEncoder().encode(text).byteLength > MAX_BACKUP_BYTES) throw new Error('Backup files must be 5 MB or smaller.')
}

export function parseProgressBackup(text: string): ProgressBackup {
  checkSize(text)
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch { throw new Error('This file is not valid JSON. Nothing was changed.') }
  const backup = statRecord(parsed)
  if (!backup || backup.format !== FORMAT) throw new Error('Choose a Language progress backup. Nothing was changed.')
  if (backup.version !== 1) throw new Error('This backup version is not supported. Nothing was changed.')
  if (typeof backup.createdAt !== 'string' || !Number.isFinite(Date.parse(backup.createdAt))) {
    throw new Error('The backup date is invalid. Nothing was changed.')
  }
  const rawData = statRecord(backup.data)
  if (!rawData) throw new Error('The backup is missing its progress data. Nothing was changed.')
  const data = normalizeData(rawData)
  const canonical: ProgressBackup = { format: FORMAT, version: 1, createdAt: backup.createdAt, data }
  if (!sameValue(parsed, canonical)) throw new Error('The backup contains missing or invalid settings or progress. Nothing was changed.')
  return canonical
}

/** Export active settings, including session-only edits, with normalized saved progress. */
export function createProgressBackup(settings: Settings): ProgressBackup {
  const raw: Record<string, unknown> = { settings }
  try {
    for (const [name, key] of Object.entries(storageKeys)) {
      if (name === 'settings') continue
      const text = localStorage.getItem(key) ?? (name === 'flashcards' ? localStorage.getItem('lango-flashcard-scores') : null)
      raw[name] = text ? JSON.parse(text) : {}
    }
  } catch {
    throw new Error('Saved progress could not be read. No backup was created and nothing was changed.')
  }
  const backup: ProgressBackup = { format: FORMAT, version: 1, createdAt: new Date().toISOString(), data: normalizeData(raw) }
  // Keep exports inside the same supported size and schema as imports.
  return parseProgressBackup(JSON.stringify(backup))
}

export function serializeProgressBackup(backup: ProgressBackup) {
  const text = JSON.stringify(backup, null, 2)
  checkSize(text)
  return text
}

/** localStorage has no multi-key transaction; roll back every touched key on failure. */
export function restoreProgressBackup(backup: ProgressBackup) {
  const validated = parseProgressBackup(JSON.stringify(backup))
  const before = new Map<string, string | null>()
  try {
    for (const key of Object.values(storageKeys)) before.set(key, localStorage.getItem(key))
  } catch {
    throw new Error('Storage cannot be read. Nothing was changed.')
  }
  const touched: string[] = []
  try {
    for (const [name, key] of Object.entries(storageKeys)) {
      localStorage.setItem(key, JSON.stringify(validated.data[name as keyof BackupData]))
      touched.push(key)
    }
  } catch {
    let restored = true
    // Free space occupied by partial replacement before restoring larger previous values.
    for (const key of touched) {
      try { localStorage.removeItem(key) } catch { restored = false }
    }
    for (const key of touched) {
      const previous = before.get(key)
      if (previous !== null && previous !== undefined) {
        try { localStorage.setItem(key, previous) } catch { restored = false }
      }
    }
    throw new Error(restored
      ? 'Restore failed. Your previous saved progress was restored. Check available storage and try again.'
      : 'Restore failed and some previous data could not be restored. Keep your backup and restore it after fixing storage access.')
  }
}

export function backupSummary(backup: ProgressBackup) {
  const { data } = backup
  return {
    masteredItems: Object.values(data.mastery).reduce((total, scope) => total + Object.keys(scope).length, 0),
    dailyTurns: dailyTotals(data.daily).correct + dailyTotals(data.daily).failed,
    days: Object.keys(data.daily).length,
    words: Object.keys(data.words).length,
    cloze: Object.keys(data.cloze).length,
    sentences: Object.keys(data.sentences).length,
  }
}
