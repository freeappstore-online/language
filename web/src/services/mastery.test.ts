import { beforeEach, expect, it, vi } from 'vitest'
import { createMasterySession, loadMastery, loadMasteryScopes, MASTERY_CHANGE_EVENT, masteryScope, masteryWordKey, normalizeMasteryThreshold, recordMasterySuccess, resetMastery } from './mastery.ts'

const options = { exercise: 'words' as const, nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' as const }
beforeEach(() => { localStorage.clear(); vi.restoreAllMocks() })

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
