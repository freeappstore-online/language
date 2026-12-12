import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useCardRound } from './useCardRound.ts'
import { loadScores, type WordStatsMap } from '../services/scores.ts'
import type { FlashCard, FlashCardScore } from '../types.ts'
import { reportCardScore } from '../services/cloud.ts'
import { dailyTotals, loadDailyStats } from '../services/dailyStats.ts'
import { masteryScope, recordMasterySuccess, loadMastery } from '../services/mastery.ts'
import { getFlashCardRound, loadLevel } from '../services/vocabulary.ts'
import { wordMasteryKey } from '../services/wordMasteryKey.ts'

vi.mock('../services/vocabulary.ts', () => ({
  getLoadedWords: () => [],
  loadLevel: vi.fn().mockResolvedValue([
    { word: 'cat', emoji: '🐱', translations: { en: 'cat', ru: 'кот' }, translit: {} },
    { word: 'dog', emoji: '🐶', translations: { en: 'dog', ru: 'собака' }, translit: {} },
    { word: 'bird', emoji: '🐦', translations: { en: 'bird', ru: 'птица' }, translit: {} },
  ]),
  getCardDisplay: (card: FlashCard, lang: string) => ({
    text: card.translations[lang] ?? card.word,
    emoji: card.emoji,
    translit: null,
  }),
  getFlashCardRound: vi.fn((native: string, _target: string, _words: FlashCard[], _exclude: FlashCard | undefined, card: FlashCard) => ({
    card,
    correctSide: 'left' as const,
    leftOption: card.translations[native] ?? card.word,
    rightOption: 'wrong',
  })),
}))

vi.mock('../services/scores.ts', () => ({
  loadScores: vi.fn(() => ({ correct: 0, total: 0 })),
  recordAnswer: (prev: FlashCardScore) => prev,
  loadWordStats: () => ({}),
  recordWordAnswer: (prev: WordStatsMap) => prev,
  pickWeightedCard: (_words: FlashCard[], _stats: WordStatsMap, exclude?: FlashCard) => {
    return _words.find(w => w.word !== exclude?.word) ?? _words[0]
  },
}))

vi.mock('../services/cloud.ts', () => ({
  reportCardScore: vi.fn(),
}))

describe('useCardRound', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    localStorage.removeItem('freelang-daily-stats')
    localStorage.removeItem('freelang-mastery-v1')
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('loads stored scores once and reuses prompt display data until the card or language changes', async () => {
    const { result, rerender } = renderHook(({ targetLang }) => useCardRound({
      level: 1, nativeLang: 'en', targetLang,
    }), { initialProps: { targetLang: 'ru' } })
    await act(async () => { await vi.runAllTimersAsync() })
    const display = result.current.display
    rerender({ targetLang: 'ru' })
    expect(result.current.display).toBe(display)
    expect(loadScores).toHaveBeenCalledTimes(1)
    rerender({ targetLang: 'en' })
    await act(async () => { await vi.runAllTimersAsync() })
    expect(result.current.display).not.toBe(display)
    expect(result.current.display?.text).toBe('cat')
    expect(loadScores).toHaveBeenCalledTimes(1)
  })

  it('loads words and sets initial round', async () => {
    const { result } = renderHook(() => useCardRound({
      level: 1,
      nativeLang: 'en',
      targetLang: 'ru',
    }))

    // Initially no round
    expect(result.current.round).toBeNull()

    // After async load
    await act(async () => { await vi.runAllTimersAsync() })
    expect(result.current.round).not.toBeNull()
    expect(result.current.words.length).toBe(3)
  })

  it('keeps unavailable choices separate from mastery completion and permits speech without choices', async () => {
    vi.mocked(getFlashCardRound).mockReturnValueOnce(null)
    const view = renderHook(({ inputMode }: { inputMode: 'keyboard' | 'speak' }) => useCardRound({
      level: 1, nativeLang: 'en', targetLang: 'ru', inputMode,
    }), { initialProps: { inputMode: 'keyboard' } })
    await act(async () => {})
    expect(view.result.current.round).toBeNull()
    expect(view.result.current.completed).toBe(false)
    expect(view.result.current.choicesUnavailable).toBe(true)
    expect(view.result.current.answer('left')).toBe(false)
    expect(reportCardScore).not.toHaveBeenCalled()
    view.rerender({ inputMode: 'speak' })
    await act(async () => {})
    expect(view.result.current.round?.card.word).toBe('cat')
    expect(view.result.current.choicesUnavailable).toBe(false)
    expect(view.result.current.completed).toBe(false)
    act(() => { view.result.current.answer('left') })
    expect(reportCardScore).toHaveBeenCalledExactlyOnceWith('cat', true)
    expect(dailyTotals(loadDailyStats())).toEqual({ correct: 1, failed: 0, points: 1 })
  })

  it('answer returns correct boolean and sets result', async () => {
    const { result } = renderHook(() => useCardRound({
      level: 1,
      nativeLang: 'en',
      targetLang: 'ru',
    }))

    await act(async () => { await vi.runAllTimersAsync() })

    // Answer correctly (correctSide is 'left' in our mock)
    let wasCorrect: boolean | undefined
    act(() => { wasCorrect = result.current.answer('left') })
    expect(wasCorrect).toBe(true)
    expect(result.current.result).toBe('correct')
  })

  it('correct answer transitions and advances after 400ms', async () => {
    const { result } = renderHook(() => useCardRound({
      level: 1,
      nativeLang: 'en',
      targetLang: 'ru',
    }))

    await act(async () => { await vi.runAllTimersAsync() })
    const firstCard = result.current.round!.card.word

    act(() => { result.current.answer('left') })
    expect(result.current.transitioning).toBe(true)

    // After 400ms, should advance to new card
    act(() => { vi.advanceTimersByTime(400) })
    expect(result.current.transitioning).toBe(false)
    expect(result.current.result).toBeNull()
    expect(result.current.round!.card.word).not.toBe(firstCard)
  })

  it('wrong answer stays, then transitions at 800ms and advances at 1100ms', async () => {
    const { result } = renderHook(() => useCardRound({
      level: 1,
      nativeLang: 'en',
      targetLang: 'ru',
    }))

    await act(async () => { await vi.runAllTimersAsync() })
    const firstCard = result.current.round!.card.word

    // Answer wrong (correctSide is 'left', so 'right' is wrong)
    act(() => { result.current.answer('right') })
    expect(result.current.result).toBe('wrong')
    expect(result.current.transitioning).toBe(false)

    // At 800ms, starts transitioning
    act(() => { vi.advanceTimersByTime(800) })
    expect(result.current.transitioning).toBe(true)

    // At 1100ms, advances
    act(() => { vi.advanceTimersByTime(300) })
    expect(result.current.transitioning).toBe(false)
    expect(result.current.result).toBeNull()
    expect(result.current.round!.card.word).not.toBe(firstCard)
  })

  it('blocks double-answering while result is set', async () => {
    const { result } = renderHook(() => useCardRound({
      level: 1,
      nativeLang: 'en',
      targetLang: 'ru',
    }))

    await act(async () => { await vi.runAllTimersAsync() })

    act(() => { result.current.answer('left') })
    // Try answering again while result is set
    const secondAnswer = result.current.answer('right')
    expect(secondAnswer).toBe(false)
  })

  it('sets feedback with correct answer text', async () => {
    const { result } = renderHook(() => useCardRound({
      level: 1,
      nativeLang: 'en',
      targetLang: 'ru',
    }))

    await act(async () => { await vi.runAllTimersAsync() })

    act(() => { result.current.answer('left') })
    expect(result.current.feedback).not.toBeNull()
    expect(result.current.feedback!.correct).toBe(true)
    expect(result.current.feedback!.correctAnswer).toBeTruthy()
  })

  it('clears feedback after 3500ms', async () => {
    const { result } = renderHook(() => useCardRound({
      level: 1,
      nativeLang: 'en',
      targetLang: 'ru',
    }))

    await act(async () => { await vi.runAllTimersAsync() })

    act(() => { result.current.answer('left') })
    expect(result.current.feedback).not.toBeNull()

    act(() => { vi.advanceTimersByTime(3500) })
    expect(result.current.feedback).toBeNull()
  })

  it('cleans up timers on unmount (no state updates after unmount)', async () => {
    const { result, unmount } = renderHook(() => useCardRound({
      level: 1,
      nativeLang: 'en',
      targetLang: 'ru',
    }))

    await act(async () => { await vi.runAllTimersAsync() })

    // Answer triggers timers
    act(() => { result.current.answer('left') })

    // Unmount before timers fire
    unmount()

    // Advance past all timers — should not throw
    act(() => { vi.advanceTimersByTime(5000) })
  })

  it('calls onTransitionStart callback', async () => {
    const onTransitionStart = vi.fn()
    const { result } = renderHook(() => useCardRound({
      level: 1,
      nativeLang: 'en',
      targetLang: 'ru',
      onTransitionStart,
    }))

    await act(async () => { await vi.runAllTimersAsync() })

    act(() => { result.current.answer('left') })
    expect(onTransitionStart).toHaveBeenCalledWith(true, 'left')
  })

  it('keeps the focused card when an earlier answer was scheduled to advance', async () => {
    const { result } = renderHook(() => useCardRound({ level: 1, nativeLang: 'en', targetLang: 'ru' }))
    await act(async () => { await vi.runAllTimersAsync() })

    act(() => { result.current.answer('right') })
    const selected = result.current.words[2]
    act(() => { result.current.focusCard(selected) })
    act(() => { vi.advanceTimersByTime(1100) })

    expect(result.current.round?.card).toBe(selected)
    expect(result.current.transitioning).toBe(false)
  })

  it('retries without revealing the answer, then advances on a correct answer', async () => {
    const { result } = renderHook(() => useCardRound({ level: 1, nativeLang: 'en', targetLang: 'ru', attemptLimit: 3 }))
    await act(async () => {})
    const first = result.current.round
    act(() => { result.current.answer('right'); result.current.answer('right') })
    expect(reportCardScore).not.toHaveBeenCalled()
    expect(dailyTotals(loadDailyStats()).points).toBe(0)
    expect(result.current.retrying).toBe(true)
    expect(result.current.feedback).toBeNull()
    act(() => vi.advanceTimersByTime(1100))
    expect(result.current.round).toBe(first)
    expect(result.current.result).toBeNull()
    act(() => { result.current.answer('left'); result.current.answer('left') })
    act(() => vi.advanceTimersByTime(400))
    expect(result.current.round).not.toBe(first)
    expect(reportCardScore).toHaveBeenCalledTimes(1)
    expect(dailyTotals(loadDailyStats())).toEqual({ correct: 1, failed: 0, points: 1 })
  })

  it('advances only after exhausting the limit and resets the limit when skipping', async () => {
    const { result } = renderHook(() => useCardRound({ level: 1, nativeLang: 'en', targetLang: 'ru', attemptLimit: 2 }))
    await act(async () => {})
    const first = result.current.round
    act(() => { result.current.answer('right') })
    act(() => vi.advanceTimersByTime(1100))
    expect(result.current.round).toBe(first)
    act(() => { result.current.answer('right') })
    expect(result.current.retrying).toBe(false)
    expect(dailyTotals(loadDailyStats())).toEqual({ correct: 0, failed: 1, points: -1 })
    expect(result.current.feedback?.correctAnswer).toBeTruthy()
    act(() => vi.advanceTimersByTime(1100))
    expect(result.current.round).not.toBe(first)
    act(() => { result.current.answer('right') })
    act(() => vi.advanceTimersByTime(1100))
    const beforeSkip = result.current.round
    act(() => { result.current.skip() })
    const afterSkip = result.current.round
    expect(afterSkip).not.toBe(beforeSkip)
    act(() => { result.current.answer('right') })
    act(() => vi.advanceTimersByTime(1100))
    expect(result.current.round).toBe(afterSkip)
    expect(result.current.result).toBeNull()
    expect(dailyTotals(loadDailyStats())).toEqual({ correct: 0, failed: 1, points: -1 })
  })

  it('resets a pending retry when a stats-selected item changes', async () => {
    const { result, rerender } = renderHook(({ initialItem }) => useCardRound({ initialItem, level: 1, nativeLang: 'en', targetLang: 'ru', attemptLimit: 2 }), {
      initialProps: { initialItem: 'cat' },
    })
    await act(async () => {})
    act(() => { result.current.answer('right') })
    rerender({ initialItem: 'dog' })
    await act(async () => {})
    const selected = result.current.round
    expect(selected?.card.word).toBe('dog')
    act(() => { result.current.answer('right') })
    expect(result.current.retrying).toBe(true)
    act(() => vi.advanceTimersByTime(1100))
    expect(result.current.round).toBe(selected)
    expect(result.current.result).toBeNull()
    expect(dailyTotals(loadDailyStats()).points).toBe(0)
  })
})

it('retires mastered Words, completes the deck, resumes for a raised goal, and resets only this scope', async () => {
  vi.useFakeTimers()
  localStorage.clear()
  const scope = masteryScope({ exercise: 'words', nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' })
  for (const word of ['cat', 'dog', 'bird']) recordMasterySuccess(scope, word)
  const view = renderHook(({ goal }: { goal: 1 | 2 }) => useCardRound({ level: 1, nativeLang: 'en', targetLang: 'ru', masteryThreshold: goal }), { initialProps: { goal: 1 } })
  await act(async () => {})
  expect(view.result.current.completed).toBe(true)
  expect(view.result.current.round).toBeNull()
  view.rerender({ goal: 2 })
  await act(async () => {})
  expect(view.result.current.completed).toBe(false)
  expect(view.result.current.round?.card.word).toBe('cat')
  act(() => view.result.current.answer('left'))
  act(() => vi.advanceTimersByTime(400))
  expect(view.result.current.round?.card.word).toBe('dog')
  expect(loadMastery(scope).cat).toBe(2)
  act(() => view.result.current.answer('left'))
  act(() => vi.advanceTimersByTime(400))
  act(() => view.result.current.answer('left'))
  act(() => vi.advanceTimersByTime(400))
  expect(view.result.current.completed).toBe(true)
  act(() => view.result.current.resetMastery())
  await act(async () => {})
  expect(view.result.current.round?.card.word).toBe('cat')
  expect(loadMastery(scope)).toEqual({})
  view.unmount()
  vi.useRealTimers()
})

it('does not count wrong attempts or skips and discards pending feedback when speech scope changes', async () => {
  vi.useFakeTimers()
  localStorage.clear()
  const view = renderHook(({ inputMode }: { inputMode: 'keyboard' | 'speak' }) => useCardRound({ level: 1, nativeLang: 'en', targetLang: 'ru', inputMode, attemptLimit: 2, masteryThreshold: 1 }), { initialProps: { inputMode: 'keyboard' } })
  await act(async () => {})
  act(() => view.result.current.answer('right'))
  act(() => vi.advanceTimersByTime(1100))
  act(() => view.result.current.skip())
  const touchScope = masteryScope({ exercise: 'words', nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' })
  expect(loadMastery(touchScope)).toEqual({})
  const answered = view.result.current.round!.card.word
  act(() => view.result.current.answer('left'))
  view.rerender({ inputMode: 'speak' })
  await act(async () => {})
  const spoken = view.result.current.round
  act(() => vi.advanceTimersByTime(400))
  expect(view.result.current.round).toBe(spoken)
  expect(loadMastery(touchScope)[answered]).toBe(1)
  const speakScope = masteryScope({ exercise: 'words', nativeLang: 'en', targetLang: 'ru', inputMode: 'speak', variant: 'pronunciation' })
  expect(loadMastery(speakScope)).toEqual({})
  view.unmount()
  vi.useRealTimers()
})

it('does not retire an untaught Words form sharing the English key and reports the existing backend ID', async () => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  localStorage.clear()
  const flame: FlashCard = { word: 'fire', emoji: '', translations: { en: 'fire', ru: 'огонь' } }
  const dismiss: FlashCard = { word: 'fire', emoji: '', translations: { en: 'fire', ru: 'увольнять' } }
  vi.mocked(loadLevel).mockResolvedValueOnce([flame, dismiss])
  const scope = masteryScope({ exercise: 'words', nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' })
  recordMasterySuccess(scope, 'fire')
  recordMasterySuccess(scope, wordMasteryKey(flame, 'en', 'ru'))
  const view = renderHook(() => useCardRound({ level: 1, nativeLang: 'en', targetLang: 'ru', masteryThreshold: 1 }))
  await act(async () => {})
  expect(view.result.current.display?.text).toBe('увольнять')
  act(() => view.result.current.answer('left'))
  act(() => vi.advanceTimersByTime(400))
  expect(view.result.current.completed).toBe(true)
  expect(loadMastery(scope)[wordMasteryKey(dismiss, 'en', 'ru')]).toBe(1)
  expect(loadMastery(scope).fire).toBe(1)
  expect(reportCardScore).toHaveBeenLastCalledWith('fire', true)
  view.unmount()
  vi.useRealTimers()
})


it('does not grade the previous lesson while a new chunk is pending or failed and can retry', async () => {
  localStorage.clear()
  vi.clearAllMocks()
  const cards = [
    { word: 'cat', emoji: '🐱', translations: { en: 'cat', ru: 'кот' } },
    { word: 'dog', emoji: '🐶', translations: { en: 'dog', ru: 'собака' } },
  ]
  let fail!: (reason: Error) => void
  vi.mocked(loadLevel).mockResolvedValueOnce(cards).mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject }))
  const { result, rerender } = renderHook(({ level }) => useCardRound({ level, nativeLang: 'en', targetLang: 'ru' }), { initialProps: { level: 1 } })
  await act(async () => {})
  expect(result.current.round).not.toBeNull()
  rerender({ level: 2 })
  expect(result.current.round).toBeNull()
  act(() => { expect(result.current.answer('left')).toBe(false) })
  expect(reportCardScore).not.toHaveBeenCalled()
  await act(async () => {})
  await act(async () => { fail(new Error('offline')) })
  expect(result.current.loadError).toBe(true)
  expect(result.current.completed).toBe(false)
  expect(result.current.choicesUnavailable).toBe(false)
  expect(result.current.round).toBeNull()
  vi.mocked(loadLevel).mockResolvedValueOnce(cards)
  act(() => result.current.retryLoad())
  await act(async () => {})
  expect(result.current.loadError).toBe(false)
  expect(result.current.round).not.toBeNull()
})
