import { beforeEach, expect, it, vi } from 'vitest'
import { createMasterySession, loadMastery, loadMasteryScopes, MASTERY_CHANGE_EVENT, masteryScope, masteryWordKey, normalizeMasteryThreshold, recordMasterySuccess, resetMastery } from './mastery.ts'

const options = { exercise: 'words' as const, nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' as const }
beforeEach(() => { localStorage.clear(); vi.restoreAllMocks() })

it('exposes scoped success counts without rereading storage on each card render', () => {
  const session = createMasterySession(masteryScope(options), 2)
  const read = vi.spyOn(Storage.prototype, 'getItem')
  expect(session.getCount('water')).toBe(0)
  session.recordSuccess('water')
  const readsAfterSuccess = read.mock.calls.length
  for (let index = 0; index < 30; index++) {
    expect(session.getCount('water')).toBe(1)
    expect(session.getCount('cat')).toBe(0)
  }
  expect(read).toHaveBeenCalledTimes(readsAfterSuccess)
  session.reset()
  expect(session.getCount('water')).toBe(0)
})

it('reads multiple validated scopes once and notifies progress views on success and reset', () => {
  const scope = masteryScope(options)
  const other = masteryScope({ ...options, exercise: 'spelling' })
  recordMasterySuccess(scope, 'water')
  const read = vi.spyOn(Storage.prototype, 'getItem')
  expect(loadMasteryScopes([scope, other])).toEqual({ [scope]: { water: 1 }, [other]: {} })
  expect(read).toHaveBeenCalledTimes(1)
  const refresh = vi.fn()
  window.addEventListener(MASTERY_CHANGE_EVENT, refresh)
  try {
    recordMasterySuccess(scope, 'water')
    resetMastery(scope)
    expect(refresh).toHaveBeenCalledTimes(2)
  } finally { window.removeEventListener(MASTERY_CHANGE_EVENT, refresh) }
})

it('defaults old or invalid settings to two and accepts goals one through five', () => {
  for (const value of [undefined, null, 0, 6, -1, 2.5, '3', NaN]) expect(normalizeMasteryThreshold(value)).toBe(2)
  for (const value of [1, 2, 3, 4, 5]) expect(normalizeMasteryThreshold(value)).toBe(value)
})

it('persists cumulative correct turns and keeps every exercise, input, language, and speech variant separate', () => {
  const scope = masteryScope(options)
  recordMasterySuccess(scope, 'water')
  recordMasterySuccess(scope, 'water')
  expect(loadMastery(scope)).toEqual({ water: 2 })
  for (const patch of [{ exercise: 'spelling' as const }, { inputMode: 'speak' as const }, { nativeLang: 'ar' }, { targetLang: 'uk' }, { variant: 'meaning' }]) {
    expect(loadMastery(masteryScope({ ...options, ...patch }))).toEqual({})
  }
  const session = createMasterySession(scope, 2)
  expect(session.isMastered('water')).toBe(true)
  expect(createMasterySession(scope, 3).isMastered('water')).toBe(false)
  for (let index = 0; index < 8; index++) recordMasterySuccess(scope, 'water')
  expect(loadMastery(scope).water).toBe(5)
})

it('resets only the active scope, preserves daily stats, and normalizes Cloze word identities', () => {
  const scope = masteryScope(options)
  const other = masteryScope({ ...options, inputMode: 'speak' })
  recordMasterySuccess(scope, 'water')
  recordMasterySuccess(other, 'water')
  localStorage.setItem('freelang-daily-stats', 'preserved')
  resetMastery(scope)
  expect(loadMastery(scope)).toEqual({})
  expect(loadMastery(other)).toEqual({ water: 1 })
  expect(localStorage.getItem('freelang-daily-stats')).toBe('preserved')
  expect(masteryWordKey(' Е\u0308ж ')).toBe('ёж')
})

it('ignores malformed storage and invalid counts while preserving valid card progress', () => {
  const scope = masteryScope(options)
  localStorage.setItem('freelang-mastery-v1', '{')
  expect(loadMastery(scope)).toEqual({})
  localStorage.setItem('freelang-mastery-v1', JSON.stringify({ [scope]: { valid: 2, negative: -1, fraction: 1.5, tooLarge: 6, string: '2', empty: null }, other: [] }))
  expect(loadMastery(scope)).toEqual({ valid: 2 })
})

it('keeps session mastery usable if local storage writes are blocked', () => {
  const session = createMasterySession(masteryScope(options), 2)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
  session.recordSuccess('water')
  session.recordSuccess('water')
  expect(session.isMastered('water')).toBe(true)
  session.reset()
  expect(session.isMastered('water')).toBe(false)
})

it('retains existing and new session progress when storage becomes unreadable', () => {
  const scope = masteryScope(options)
  recordMasterySuccess(scope, 'water')
  recordMasterySuccess(scope, 'water')
  const session = createMasterySession(scope, 2)
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })

  session.recordSuccess('dog')
  session.recordSuccess('dog')

  expect(session.isMastered('water')).toBe(true)
  expect(session.isMastered('dog')).toBe(true)
  session.reset()
  expect(session.isMastered('water')).toBe(false)
  expect(session.isMastered('dog')).toBe(false)
})

it('does not overwrite unreadable scopes when writes remain available', () => {
  const scope = masteryScope(options)
  const other = masteryScope({ ...options, exercise: 'spelling' })
  recordMasterySuccess(scope, 'water')
  recordMasterySuccess(other, 'cat')
  const session = createMasterySession(scope, 2)
  const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
  session.recordSuccess('water')
  read.mockRestore()
  session.recordSuccess('dog')

  expect(loadMastery(scope)).toEqual({ water: 2, dog: 1 })
  expect(loadMastery(other)).toEqual({ cat: 1 })
})

it('does not restore reset cards when another open session records a success', () => {
  const scope = masteryScope(options)
  recordMasterySuccess(scope, 'water')
  recordMasterySuccess(scope, 'water')
  recordMasterySuccess(scope, 'cat')
  const stale = createMasterySession(scope, 2)
  const resetting = createMasterySession(scope, 2)

  resetting.reset()
  stale.recordSuccess('dog')

  expect(loadMastery(scope)).toEqual({ dog: 1 })
  expect(stale.isMastered('water')).toBe(false)
})

it('respects a persisted reset before its cross-tab storage event is delivered', () => {
  const scope = masteryScope(options)
  recordMasterySuccess(scope, 'water')
  recordMasterySuccess(scope, 'water')
  const session = createMasterySession(scope, 2)
  // Another tab updates storage before this tab receives the queued event.
  localStorage.setItem('freelang-mastery-v1', '{}')
  session.recordSuccess('dog')

  expect(loadMastery(scope)).toEqual({ dog: 1 })
  expect(session.isMastered('water')).toBe(false)
})

it('persists pending in-memory successes when blocked writes recover', () => {
  const scope = masteryScope(options)
  recordMasterySuccess(scope, 'water')
  const session = createMasterySession(scope, 2)
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
  session.recordSuccess('water')
  expect(session.isMastered('water')).toBe(true)
  write.mockRestore()
  // An unrelated successful write must not erase this scope's pending success.
  recordMasterySuccess(masteryScope({ ...options, exercise: 'spelling' }), 'cat')
  session.recordSuccess('water')

  expect(loadMastery(scope)).toEqual({ water: 3 })
})

it('keeps an in-memory reset authoritative while storage writes are blocked', () => {
  const scope = masteryScope(options)
  recordMasterySuccess(scope, 'water')
  recordMasterySuccess(scope, 'water')
  const session = createMasterySession(scope, 2)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
  session.reset()
  session.recordSuccess('dog')

  expect(session.isMastered('water')).toBe(false)
})

it('uses progress recorded by another open session for subsequent selection', () => {
  const scope = masteryScope(options)
  const first = createMasterySession(scope, 2)
  const second = createMasterySession(scope, 2)
  first.recordSuccess('water')
  second.recordSuccess('water')

  expect(first.isMastered('water')).toBe(true)
  expect(second.isMastered('water')).toBe(true)
})

it('refreshes once after another tab changes or clears the mastery ledger', () => {
  const scope = masteryScope(options)
  recordMasterySuccess(scope, 'water')
  recordMasterySuccess(scope, 'water')
  const session = createMasterySession(scope, 2)
  localStorage.removeItem('freelang-mastery-v1')
  window.dispatchEvent(new StorageEvent('storage', { key: 'freelang-mastery-v1' }))
  const read = vi.spyOn(Storage.prototype, 'getItem')

  expect(session.isMastered('water')).toBe(false)
  expect(session.isMastered('cat')).toBe(false)
  expect(read).toHaveBeenCalledTimes(1)

  localStorage.setItem('freelang-mastery-v1', JSON.stringify({ [scope]: { cat: 2 } }))
  window.dispatchEvent(new StorageEvent('storage', { key: null }))
  expect(session.isMastered('cat')).toBe(true)
  expect(read).toHaveBeenCalledTimes(2)
})
