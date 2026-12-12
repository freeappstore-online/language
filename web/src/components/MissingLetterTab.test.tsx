import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MissingLetterTab } from './MissingLetterTab.tsx'
import { speech } from '../services/speech.ts'
import { playSpeechFeedback } from '../services/speechFeedback.ts'
import { reportCardScore } from '../services/cloud.ts'
import { dailyTotals, loadDailyStats } from '../services/dailyStats.ts'
import { masteryScope, recordMasterySuccess, loadMastery } from '../services/mastery.ts'
import { loadLevel } from '../services/vocabulary.ts'
import { wordMasteryKey } from '../services/wordMasteryKey.ts'

vi.mock('../services/speech.ts', () => ({ speech: {
  speak: vi.fn().mockResolvedValue(undefined),
  speakFromGesture: (...args: [string, string, number?]) => speech.speak(...args), startListening: vi.fn(),
  stopListening: vi.fn(), cancelListening: vi.fn(), stopSpeaking: vi.fn(),
} }))
vi.mock('../useSpeech.ts', () => ({ useSpeech: () => ({ isSpeaking: false }) }))
vi.mock('../services/speechFeedback.ts', () => ({ playSpeechFeedback: vi.fn(() => 140) }))
vi.mock('../services/cloud.ts', () => ({ reportCardScore: vi.fn().mockResolvedValue(null) }))
vi.mock('../services/vocabulary.ts', async (original) => {
  const actual = await original<typeof import('../services/vocabulary.ts')>()
  const words = [
    { word: 'window', emoji: '🪟', translations: { en: 'window', ru: 'окно' } },
    { word: 'door', emoji: '🚪', translations: { en: 'door', ru: 'дверь' } },
  ]
  return { ...actual, getLoadedWords: () => words, loadLevel: vi.fn().mockResolvedValue(words) }
})

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); vi.useFakeTimers(); vi.spyOn(Math, 'random').mockReturnValue(0) })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

it.each(['Enter', ' '])('preserves native %j activation for touch answer and Skip buttons with audio enabled', async key => {
  const view = render(<MissingLetterTab nativeLang="en" targetLang="ru" audioEnabled inputMode="keyboard" uiLang="en" level={1} />)
  await act(async () => {})
  const choice = view.container.querySelector('.card-text-choices')!.closest('button')!
  const promptCalls = vi.mocked(speech.speak).mock.calls.length
  choice.focus()
  expect(fireEvent.keyDown(choice, { key })).toBe(true)
  expect(speech.speak).toHaveBeenCalledTimes(promptCalls)
  expect(view.container.querySelector('[data-result]')).toBeNull()
  const skip = screen.getByRole('button', { name: 'Skip' })
  expect(fireEvent.keyDown(skip, { key })).toBe(true)
  fireEvent.click(choice)
  expect(view.container.querySelector('[data-result="correct"]')).toBeInTheDocument()
  expect(dailyTotals(loadDailyStats()).points).toBe(1)
  view.unmount()
})

it.each(['auto', 'hold'] as const)('recognizes target-language interim speech and advances once in %s mode', async micMode => {
  const { container, unmount } = render(<MissingLetterTab nativeLang="en" targetLang="ru" audioEnabled inputMode="speak" micMode={micMode}
    uiLang="en" level={1}  correctDelay={400} />)
  await act(async () => { await Promise.resolve() })
  expect(speech.speak).toHaveBeenLastCalledWith('окно', 'ru', 0.9)
  if (micMode === 'hold') {
    expect(speech.startListening).not.toHaveBeenCalled()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Hold to speak' }), { key: ' ' })
  }
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  expect(capture[0]).toBe('ru')
  act(() => {
    capture[2]?.onStart?.()
    capture[2]?.onInterim?.('ОКНО')
  })
  const transcript = screen.getByLabelText('Recognized speech')
  expect(transcript).toHaveAttribute('data-matched', 'false')
  expect(container.querySelector('[aria-keyshortcuts]')).toContainElement(transcript)
  expect(container.querySelector('[data-result]')).toBeNull()
  expect(screen.getByRole('status')).toHaveTextContent('Say the missing letter or its name.')

  act(() => capture[2]?.onInterim?.('К лишние слова'))
  expect(transcript).toHaveTextContent('“к”')
  expect(transcript).not.toHaveTextContent('лишние')
  expect(transcript).toHaveAttribute('data-matched', 'true')
  expect(container.querySelector('[data-result="correct"]')).toHaveStyle({ opacity: '1' })
  expect(playSpeechFeedback).toHaveBeenCalledExactlyOnceWith(true)
  expect(speech.cancelListening).toHaveBeenCalled()

  act(() => {
    capture[1]('неверно')
    capture[2]?.onError?.('network')
    capture[2]?.onEnd?.()
    vi.advanceTimersByTime(399)
  })
  expect(container.querySelector('.card-text-prompt')).toHaveTextContent('о▢но')
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(container.querySelector('.card-text-prompt')).not.toHaveTextContent('о▢но')
  expect(container.querySelector('[data-result]')).toBeNull()
  expect(playSpeechFeedback).toHaveBeenCalledTimes(1)
  unmount()
})

it.each(['auto', 'hold'] as const)('rejects a spoken whole word as a spelling answer in %s mode', async micMode => {
  const { container, unmount } = render(<MissingLetterTab nativeLang="en" targetLang="ru" audioEnabled={false} inputMode="speak" micMode={micMode}
    uiLang="en" level={1}  />)
  await act(async () => { await Promise.resolve() })
  const mic = micMode === 'hold' ? screen.getByRole('button', { name: 'Hold to speak' }) : null
  if (mic) fireEvent.keyDown(mic, { key: ' ' })
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  act(() => capture[1]('окно'))
  if (mic) {
    expect(container.querySelector('[data-result]')).toBeNull()
    fireEvent.keyUp(mic, { key: ' ' })
    act(() => capture[2]?.onEnd?.())
  }
  expect(screen.getByLabelText('Recognized speech')).toHaveAttribute('data-matched', 'false')
  expect(container.querySelector('[data-result="wrong"]')).toBeInTheDocument()
  unmount()
})

it('accepts a missing letter name and leaves a wrong swipe visible with a red frame', async () => {
  const props = { nativeLang: 'en', targetLang: 'ru', audioEnabled: false, uiLang: 'en', level: 1, levelLabel: 'Basics' }
  const { container, rerender, unmount } = render(<MissingLetterTab {...props} inputMode="speak" />)
  await act(async () => { await Promise.resolve() })
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  act(() => capture[2]?.onInterim?.('ка'))
  expect(container.querySelector('[data-result="correct"]')).toBeInTheDocument()
  await act(async () => { await vi.advanceTimersByTimeAsync(400) })
  rerender(<MissingLetterTab {...props} inputMode="keyboard" />)
  await act(async () => {}) // Wait for selection in the new input-mode mastery scope.
  // Math.random=0 places the correct letter on the left.
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  const card = container.querySelector('[data-result="wrong"]')!
  expect(card).toHaveClass('ring-2')
  expect(card).toHaveStyle({ opacity: '1', transform: 'translateX(0px) rotate(0deg)' })
  unmount()
})

it.each(['auto', 'hold'] as const)('retries a wrong letter on the same card before accepting the correction in %s mode', async micMode => {
  const view = render(<MissingLetterTab nativeLang="en" targetLang="ru" audioEnabled={false} inputMode="speak" micMode={micMode}
    uiLang="en" level={1} attemptLimit={2} wrongDelay={700} />)
  await act(async () => {})
  const mic = micMode === 'hold' ? screen.getByRole('button', { name: 'Hold to speak' }) : null
  if (mic) fireEvent.keyDown(mic, { key: ' ' })
  const first = vi.mocked(speech.startListening).mock.lastCall!
  act(() => first[1]('окно'))
  if (mic) {
    fireEvent.keyUp(mic, { key: ' ' })
    act(() => first[2]?.onEnd?.())
  }
  expect(view.container.querySelector('[data-result="wrong"]')).toBeInTheDocument()
  expect(view.container.querySelector('.card-text-feedback:not([aria-label])')).toBeNull()
  expect(reportCardScore).not.toHaveBeenCalled()
  expect(dailyTotals(loadDailyStats()).points).toBe(0)
  await act(async () => vi.advanceTimersByTimeAsync(700))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('о▢но')
  expect(view.container.querySelector('[data-result]')).toBeNull()
  if (mic) fireEvent.keyDown(mic, { key: ' ' })
  const second = vi.mocked(speech.startListening).mock.lastCall!
  expect(second).not.toBe(first)
  act(() => second[2]?.onInterim?.('к'))
  expect(view.container.querySelector('[data-result="correct"]')).toBeInTheDocument()
  expect(reportCardScore).toHaveBeenCalledExactlyOnceWith('window', true)
  expect(dailyTotals(loadDailyStats())).toEqual({ correct: 1, failed: 0, points: 1 })
  await act(async () => vi.advanceTimersByTimeAsync(400))
  expect(view.container.querySelector('.card-text-prompt')).not.toHaveTextContent('о▢но')
  view.unmount()
})


it('retires the final unmastered Spelling word, resets this exercise, and resumes at a higher goal', async () => {
  const scope = masteryScope({ exercise: 'spelling', nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' })
  recordMasterySuccess(scope, 'window')
  recordMasterySuccess(scope, 'door')
  recordMasterySuccess(scope, 'door')
  const props = { nativeLang: 'en', targetLang: 'ru', audioEnabled: false, inputMode: 'keyboard' as const, uiLang: 'en', level: 1 }
  const view = render(<MissingLetterTab {...props} masteryThreshold={2} />)
  await act(async () => {})
  expect(view.container.querySelector('.card-text-answer')).toHaveTextContent('window')
  fireEvent.click(view.container.querySelector('.card-text-choices')!.closest('button')!)
  await act(async () => vi.advanceTimersByTimeAsync(400))
  expect(screen.getByRole('status')).toHaveTextContent('mastered this deck')
  expect(loadMastery(scope)).toEqual({ window: 2, door: 2 })
  view.rerender(<MissingLetterTab {...props} masteryThreshold={3} />)
  await act(async () => {})
  expect(view.container.querySelector('.card-text-choices')).toBeInTheDocument()
  view.rerender(<MissingLetterTab {...props} masteryThreshold={2} />)
  await act(async () => {})
  fireEvent.click(screen.getByRole('button', { name: 'Reset this exercise progress' }))
  await act(async () => {})
  expect(view.container.querySelector('.card-text-choices')).toBeInTheDocument()
  expect(loadMastery(scope)).toEqual({})
  view.unmount()
})

it('keeps distinct Spelling forms eligible without changing score-reporting identifiers', async () => {
  const flame = { word: 'fire', emoji: '', translations: { en: 'fire', ru: 'огонь' } }
  const dismiss = { word: 'fire', emoji: '', translations: { en: 'fire', ru: 'увольнять' } }
  vi.mocked(loadLevel).mockResolvedValueOnce([flame, dismiss])
  const scope = masteryScope({ exercise: 'spelling', nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' })
  recordMasterySuccess(scope, 'fire')
  recordMasterySuccess(scope, wordMasteryKey(flame, 'en', 'ru'))
  const view = render(<MissingLetterTab nativeLang="en" targetLang="ru" audioEnabled={false}
    inputMode="keyboard" uiLang="en" level={1} masteryThreshold={1} />)
  await act(async () => {})
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('у▢ольнять')
  fireEvent.click(view.container.querySelector('.card-text-choices')!.closest('button')!)
  await act(async () => vi.advanceTimersByTimeAsync(400))
  expect(screen.getByRole('status')).toHaveTextContent('mastered this deck')
  expect(loadMastery(scope)[wordMasteryKey(dismiss, 'en', 'ru')]).toBe(1)
  expect(loadMastery(scope).fire).toBe(1)
  expect(reportCardScore).toHaveBeenLastCalledWith('fire', true)
  view.unmount()
})
