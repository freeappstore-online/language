import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { backupSummary, createProgressBackup, MAX_BACKUP_BYTES, parseProgressBackup, restoreProgressBackup, serializeProgressBackup } from './progressBackup.ts'
import { loadSettings } from './settings.ts'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())
const snapshot = () => Object.fromEntries(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)]))

function example() {
  localStorage.setItem('freelang-mastery-v1', JSON.stringify({ '["words","en","ru","keyboard",""]': { water: 2 } }))
  localStorage.setItem('freelang-daily-stats', JSON.stringify({ '2026-12-12': { flashcards: { correct: 2, failed: 1 } } }))
  localStorage.setItem('freelang-word-stats', JSON.stringify({ water: { correct: 2, wrong: 1, lastSeen: 123 } }))
  localStorage.setItem('freelang-cloze-stats', JSON.stringify({ gap: { attempts: 2, bestScore: 100, lastScore: 0, totalScore: 100, lastSeen: 123, right: 1, wrong: 1 } }))
  localStorage.setItem('freelang-sentence-stats', JSON.stringify({ sentence: { attempts: 1, bestScore: 70, lastScore: 70, totalScore: 70, lastSeen: 123, right: 1, wrong: 0 } }))
  localStorage.setItem('freelang-flashcard-scores', JSON.stringify({ correct: 2, total: 3, streak: 0, bestStreak: 2 }))
  localStorage.setItem('freelang-spelling-scores', JSON.stringify({ correct: 1, total: 1, streak: 1, bestStreak: 1 }))
  return createProgressBackup({ ...loadSettings(), targetLang: 'ru', theme: 'dark' })
}

it('round-trips all eight progress/settings datasets while leaving identity, reports, and unrelated keys untouched', () => {
  const backup = parseProgressBackup(serializeProgressBackup(example()))
  localStorage.clear()
  localStorage.setItem('freelang-device-id', 'this-device')
  localStorage.setItem('freelang-cloud-outbox', '["pending"]')
  localStorage.setItem('another-app', 'keep')
  restoreProgressBackup(backup)
  expect(loadSettings()).toMatchObject({ targetLang: 'ru', theme: 'dark' })
  expect(JSON.parse(localStorage.getItem('freelang-mastery-v1')!)).toEqual(backup.data.mastery)
  expect(JSON.parse(localStorage.getItem('freelang-daily-stats')!)).toEqual(backup.data.daily)
  expect(JSON.parse(localStorage.getItem('freelang-word-stats')!)).toEqual(backup.data.words)
  expect(JSON.parse(localStorage.getItem('freelang-cloze-stats')!)).toEqual(backup.data.cloze)
  expect(JSON.parse(localStorage.getItem('freelang-sentence-stats')!)).toEqual(backup.data.sentences)
  expect(JSON.parse(localStorage.getItem('freelang-flashcard-scores')!)).toEqual(backup.data.flashcards)
  expect(JSON.parse(localStorage.getItem('freelang-spelling-scores')!)).toEqual(backup.data.spelling)
  expect(localStorage.getItem('freelang-device-id')).toBe('this-device')
  expect(localStorage.getItem('freelang-cloud-outbox')).toBe('["pending"]')
  expect(localStorage.getItem('another-app')).toBe('keep')
  expect(serializeProgressBackup(backup)).not.toMatch(/this-device|pending|another-app/)
  expect(backupSummary(backup)).toEqual({ masteredItems: 1, dailyTurns: 3, days: 1, words: 1, cloze: 1, sentences: 1 })
})

it('exports active session settings rather than stale saved preferences and retains legacy normalized scores', () => {
  localStorage.setItem('freelang-settings', JSON.stringify({ targetLang: 'fr' }))
  localStorage.setItem('lango-flashcard-scores', JSON.stringify({ correct: 3, total: 4, streak: 1, bestStreak: 2 }))
  const backup = createProgressBackup({ ...loadSettings(), targetLang: 'ru' })
  expect(backup.data.settings.targetLang).toBe('ru')
  expect(backup.data.flashcards).toEqual({ correct: 3, total: 4, streak: 1, bestStreak: 2 })
  expect(JSON.parse(localStorage.getItem('freelang-settings')!).targetLang).toBe('fr')
})

it('keeps valid legacy attempt history and normalizes malformed saved fields without rewriting them during export', () => {
  const raw = '{"valid":{"attempts":2,"bestScore":80,"lastScore":80,"totalScore":160,"lastSeen":123},"broken":null}'
  localStorage.setItem('freelang-sentence-stats', raw)
  const backup = createProgressBackup(loadSettings())
  expect(backup.data.sentences).toEqual({ valid: { attempts: 2, bestScore: 80, lastScore: 80, totalScore: 160, lastSeen: 123, right: 0, wrong: 0 } })
  expect(localStorage.getItem('freelang-sentence-stats')).toBe(raw)
})

it.each([
  ['future version', (value: Record<string, unknown>) => { value.version = 2 }],
  ['missing dataset', (value: Record<string, unknown>) => { delete (value.data as Record<string, unknown>).mastery }],
  ['array dataset', (value: Record<string, unknown>) => { (value.data as Record<string, unknown>).daily = [] }],
  ['invalid settings', (value: Record<string, unknown>) => { ((value.data as Record<string, unknown>).settings as Record<string, unknown>).targetLang = 'invalid' }],
  ['invalid counter', (value: Record<string, unknown>) => { ((value.data as Record<string, unknown>).flashcards as Record<string, unknown>).total = -1 }],
  ['extra dataset', (value: Record<string, unknown>) => { (value.data as Record<string, unknown>).deviceId = 'foreign-device' }],
])('rejects %s before any storage writes', (_, mutate) => {
  const backup = JSON.parse(serializeProgressBackup(example())) as Record<string, unknown>
  mutate(backup)
  const before = snapshot()
  const write = vi.spyOn(Storage.prototype, 'setItem')
  expect(() => parseProgressBackup(JSON.stringify(backup))).toThrow()
  expect(write).not.toHaveBeenCalled()
  expect(snapshot()).toEqual(before)
})

it('rejects corrupt JSON and oversized data', () => {
  expect(() => parseProgressBackup('{')).toThrow(/valid JSON/)
  expect(() => parseProgressBackup(' '.repeat(MAX_BACKUP_BYTES + 1))).toThrow(/5 MB/)
})

it('refuses export rather than silently making an empty backup when saved JSON or storage cannot be read', () => {
  localStorage.setItem('freelang-word-stats', '{broken')
  expect(() => createProgressBackup(loadSettings())).toThrow(/could not be read/)
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
  expect(() => createProgressBackup(loadSettings())).toThrow(/could not be read/)
})

it('revalidates restore input before mutation, including impossible mastery counts', () => {
  const backup = example()
  backup.data.mastery.scope = { water: 6 }
  const before = snapshot()
  expect(() => restoreProgressBackup(backup)).toThrow(/invalid/)
  expect(snapshot()).toEqual(before)
})

it('rolls back partial writes including originally absent keys after a recoverable storage failure', () => {
  const backup = example()
  localStorage.clear()
  localStorage.setItem('freelang-settings', '{"theme":"light"}')
  localStorage.setItem('freelang-daily-stats', '{}')
  localStorage.setItem('freelang-word-stats', '{"older":{"correct":1}}')
  const before = snapshot()
  const setItem = Storage.prototype.setItem
  let fail = true
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key === 'freelang-daily-stats' && fail) { fail = false; throw new Error('quota') }
    setItem.call(this, key, value)
  })
  expect(() => restoreProgressBackup(backup)).toThrow(/previous saved progress was restored/)
  expect(snapshot()).toEqual(before)
})

it('reports a rollback failure explicitly when storage keeps rejecting writes', () => {
  const backup = example()
  localStorage.setItem('freelang-settings', '{}')
  const setItem = Storage.prototype.setItem
  let writes = 0
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (writes++) throw new Error('blocked')
    setItem.call(this, key, value)
  })
  expect(() => restoreProgressBackup(backup)).toThrow(/some previous data could not be restored/)
})

it('does not remove any existing key if the first write is blocked', () => {
  const backup = example()
  localStorage.setItem('freelang-settings', '{"theme":"light"}')
  const before = snapshot()
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
  const remove = vi.spyOn(Storage.prototype, 'removeItem')
  expect(() => restoreProgressBackup(backup)).toThrow(/previous saved progress was restored/)
  expect(remove).not.toHaveBeenCalled()
  expect(snapshot()).toEqual(before)
})
