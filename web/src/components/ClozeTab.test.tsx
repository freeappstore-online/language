import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { speech } from '../services/speech.ts'
import { playSpeechFeedback } from '../services/speechFeedback.ts'
import { loadClozeStats } from '../services/clozeStats.ts'
import { loadPracticeDeck } from '../services/practiceContent.ts'
import { ClozeTab } from './ClozeTab.tsx'
import { dailyTotals, loadDailyStats } from '../services/dailyStats.ts'
import { loadMastery, masteryScope, masteryWordKey, recordMasterySuccess } from '../services/mastery.ts'

vi.mock('../services/practiceContent.ts', () => ({
  loadPracticeDeck: vi.fn().mockResolvedValue([
    { id: 'cats', emoji: '🐱', text: { ru: 'Я вижу кота.', en: 'I see a cat.' } },
    { id: 'dogs', emoji: '🐶', text: { ru: 'Ты любишь собак.', en: 'You love dogs.' } },
  ]),
}))
vi.mock('../services/speech.ts', () => ({ speech: {
  speak: vi.fn().mockResolvedValue(undefined),
  speakFromGesture: (...args: [string, string, number?]) => speech.speak(...args),
  startListening: vi.fn(), stopListening: vi.fn(), cancelListening: vi.fn(), stopSpeaking: vi.fn(),
  subscribe: () => () => {},
  state: { isListening: false, transcript: '', isSpeaking: false, error: null },
} }))
vi.mock('../services/speechFeedback.ts', () => ({ playSpeechFeedback: vi.fn(() => 140) }))

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const props = {
  nativeLang: 'en', targetLang: 'ru', level: 1, levelLabel: 'Level 1',
  uiLang: 'en',
}

it('retires the last eligible word across sentences and resets only Cloze mastery', async () => {
  const scope = masteryScope({ exercise: 'cloze', nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' })
  for (const word of ['Я', 'кота', 'Ты', 'любишь', 'собак']) recordMasterySuccess(scope, masteryWordKey(word))
  const spokenScope = masteryScope({ exercise: 'cloze', nativeLang: 'en', targetLang: 'ru', inputMode: 'speak' })
  recordMasterySuccess(spokenScope, 'вижу')
  const view = render(<ClozeTab {...props} inputMode="keyboard" audioEnabled={false} masteryThreshold={1} />)
  await act(async () => {})
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я ▢▢▢▢ кота.')
  fireEvent.click(screen.getByRole('button', { name: /вижу/ }))
  await act(async () => vi.advanceTimersByTimeAsync(400))
  expect(screen.getByRole('status')).toHaveTextContent('You’ve mastered this deck')
  expect(loadMastery(scope).вижу).toBe(1)
  expect(dailyTotals(loadDailyStats()).correct).toBe(1)
  fireEvent.click(screen.getByRole('button', { name: 'Reset this exercise progress' }))
  await act(async () => {})
  expect(view.container.querySelector('.card-text-prompt')).toBeInTheDocument()
  expect(loadMastery(scope)).toEqual({})
  expect(loadMastery(spokenScope).вижу).toBe(1)
  expect(dailyTotals(loadDailyStats()).correct).toBe(1)
})

it('resumes Cloze gaps when the mastery threshold is raised', async () => {
  const scope = masteryScope({ exercise: 'cloze', nativeLang: 'en', targetLang: 'ru', inputMode: 'speak' })
  for (const word of ['Я', 'вижу', 'кота', 'Ты', 'любишь', 'собак']) {
    recordMasterySuccess(scope, masteryWordKey(word))
    recordMasterySuccess(scope, masteryWordKey(word))
  }
  const view = render(<ClozeTab {...props} inputMode="speak" audioEnabled={false} masteryThreshold={2} />)
  await act(async () => {})
  expect(screen.getByRole('status')).toHaveTextContent('You’ve mastered this deck')
  expect(speech.startListening).not.toHaveBeenCalled()
  view.rerender(<ClozeTab {...props} inputMode="speak" audioEnabled={false} masteryThreshold={3} />)
  await act(async () => {})
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я ▢▢▢▢ кота.')
  expect(speech.startListening).toHaveBeenCalledTimes(1)
})

it('keeps the same gap for a retry and reveals the solution only when attempts are exhausted', async () => {
  const view = render(<ClozeTab {...props} inputMode="speak" audioEnabled={false} attemptLimit={2} wrongDelay={700} />)
  await act(async () => {})
  const first = vi.mocked(speech.startListening).mock.lastCall!
  act(() => first[1]('неверно'))
  expect(view.container.querySelector('[data-result="wrong"]')).toBeInTheDocument()
  expect(view.container.querySelector('.card-text-feedback')).toBeNull()
  expect(loadClozeStats()).toEqual({})
  expect(dailyTotals(loadDailyStats()).points).toBe(0)
  await act(async () => vi.advanceTimersByTimeAsync(700))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я ▢▢▢▢ кота.')
  expect(speech.startListening).toHaveBeenCalledTimes(2)
  const second = vi.mocked(speech.startListening).mock.lastCall!
  act(() => { second[1]('ошибка'); second[1]('duplicate') })
  expect(view.container.querySelector('.card-text-feedback')).toHaveTextContent('вижу')
  await act(async () => vi.advanceTimersByTimeAsync(700))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты ▢▢▢▢▢▢ собак.')
  expect(loadClozeStats().cats).toMatchObject({ attempts: 1, wrong: 1 })
  expect(dailyTotals(loadDailyStats())).toEqual({ correct: 0, failed: 1, points: -1 })
})

it.each(['auto', 'hold'] as const)('grades the first correct missing-word prefix in %s capture and advances once', async micMode => {
  const view = render(<ClozeTab {...props} inputMode="speak" audioEnabled micMode={micMode} speechRate={0.7} correctDelay={400} />)
  await act(async () => {})
  expect(speech.speak).toHaveBeenCalledExactlyOnceWith('Я вижу кота.', 'ru', 0.7)
  const emptyGap = view.container.querySelector('[data-cloze-gap]')!
  expect(emptyGap).toHaveAttribute('data-gap-length', '4')
  expect(emptyGap).toHaveTextContent(/^▢▢▢▢$/)
  const mic = micMode === 'hold' ? screen.getByRole('button', { name: 'Hold to speak' }) : null
  if (mic) {
    expect(speech.startListening).not.toHaveBeenCalled()
    fireEvent.keyDown(mic, { key: ' ' })
  }
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  expect(capture[0]).toBe('ru')
  act(() => {
    capture[2]?.onStart?.()
    capture[2]?.onInterim?.('неверно')
  })
  const gap = screen.getByLabelText('Recognized speech')
  expect(gap).toHaveAttribute('data-matched', 'false')
  expect(gap).toHaveAttribute('data-cloze-gap')
  expect(view.container.querySelector('.card-text-prompt')).toContainElement(gap)
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я неверно кота.')
  expect(playSpeechFeedback).not.toHaveBeenCalled()

  act(() => capture[2]?.onInterim?.('ВИЖУ extra words'))
  expect(screen.getByLabelText('Recognized speech')).toHaveTextContent(/^вижу$/)
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу кота.')
  expect(screen.getByLabelText('Recognized speech')).toHaveAttribute('data-matched', 'true')
  expect(view.container.querySelector('[data-result="correct"]')).toHaveStyle({ opacity: '1' })
  expect(playSpeechFeedback).toHaveBeenCalledExactlyOnceWith(true)
  expect(speech.cancelListening).toHaveBeenCalled()
  if (mic) fireEvent.keyUp(mic, { key: ' ' })
  act(() => {
    capture[1]('wrong late final')
    capture[2]?.onError?.('no-speech')
    capture[2]?.onEnd?.()
    vi.advanceTimersByTime(399)
  })
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу кота.')
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты ▢▢▢▢▢▢ собак.')
  expect(view.container.querySelector('[data-result]')).toBeNull()
  expect(loadClozeStats().cats).toMatchObject({ attempts: 1, right: 1, wrong: 0 })
  expect(playSpeechFeedback).toHaveBeenCalledTimes(1)
})

it('shows a wrong final answer and uses the configured wrong-answer delay', async () => {
  const view = render(<ClozeTab {...props} inputMode="speak" wrongDelay={1100} />)
  await act(async () => {})
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  act(() => capture[1]('неверно'))
  expect(playSpeechFeedback).toHaveBeenCalledExactlyOnceWith(false)
  expect(screen.getByLabelText('Recognized speech')).toHaveAttribute('data-matched', 'false')
  const card = view.container.querySelector('[data-result="wrong"]')!
  expect(card).toHaveStyle({ opacity: '1' })
  expect(card).toHaveClass('ring-[var(--error)]')
  act(() => { vi.advanceTimersByTime(1099) })
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я неверно кота.')
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты ▢▢▢▢▢▢ собак.')
  expect(loadClozeStats().cats).toMatchObject({ attempts: 1, right: 0, wrong: 1 })
})

it('keeps long interim recognition inside the gap without adding quotation marks', async () => {
  const view = render(<ClozeTab {...props} inputMode="speak" audioEnabled={false} />)
  await act(async () => {})
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  const heard = 'неправильно'.repeat(30)
  act(() => capture[2]?.onInterim?.(heard))
  const gap = screen.getByLabelText('Recognized speech')
  expect(gap).toHaveTextContent(new RegExp(`^${heard}$`))
  expect(gap).toHaveClass('max-w-full', '[overflow-wrap:anywhere]')
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent(`Я ${heard} кота.`)
  expect(view.container.querySelector('[data-result]')).toBeNull()
})

it('keeps the inline gap in the correct place for right-to-left sentences', async () => {
  vi.mocked(loadPracticeDeck).mockResolvedValueOnce([
    { id: 'reading', emoji: '📖', text: { ar: 'أنا أقرأ كتابا.', en: 'I read a book.' } },
  ])
  const view = render(<ClozeTab {...props} targetLang="ar" inputMode="speak" audioEnabled={false} />)
  await act(async () => {})
  const prompt = view.container.querySelector('.card-text-prompt')!
  expect(prompt).toHaveAttribute('dir', 'auto')
  expect(prompt).toHaveAttribute('lang', 'ar')
  expect(prompt).toHaveTextContent('أنا ▢▢▢▢ كتابا.')
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  act(() => capture[2]?.onInterim?.('أقرأ'))
  expect(prompt).toHaveTextContent('أنا أقرأ كتابا.')
  expect(screen.getByLabelText('Recognized speech')).toHaveAttribute('lang', 'ar')
})

it('captures while muted and skips without grading when Space is pressed on the card', async () => {
  const view = render(<ClozeTab {...props} inputMode="speak" audioEnabled={false} />)
  await act(async () => {})
  expect(speech.speak).not.toHaveBeenCalled()
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  const oldCapture = vi.mocked(speech.startListening).mock.lastCall!
  fireEvent.keyDown(view.container.querySelector('[aria-keyshortcuts]')!, { key: ' ' })
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты ▢▢▢▢▢▢ собак.')
  act(() => oldCapture[2]?.onInterim?.('вижу'))
  expect(playSpeechFeedback).not.toHaveBeenCalled()
  expect(loadClozeStats()).toEqual({})
  const current = vi.mocked(speech.startListening).mock.lastCall!
  act(() => current[2]?.onInterim?.('любишь'))
  expect(view.container.querySelector('[data-result="correct"]')).not.toBeNull()
  expect(playSpeechFeedback).not.toHaveBeenCalled()
  expect(loadClozeStats().dogs).toMatchObject({ attempts: 1, right: 1 })
})

it('bounces a wrong swipe back with a red frame instead of hiding the card', async () => {
  vi.stubGlobal('PointerEvent', MouseEvent)
  const view = render(<ClozeTab {...props} inputMode="keyboard" audioEnabled={false} />)
  await act(async () => {})
  const card = view.container.querySelector('.card-text-prompt')!.parentElement!.parentElement!
  Object.assign(card, { setPointerCapture: vi.fn() })
  fireEvent.pointerDown(card, { clientX: 100 })
  fireEvent.pointerMove(card, { clientX: 250 })
  expect(card).toHaveStyle({ transform: 'translateX(150px) rotate(7.5deg)' })
  fireEvent.pointerUp(card, { clientX: 250 })
  expect(card).toHaveAttribute('data-result', 'wrong')
  expect(card).toHaveStyle({ transform: 'translateX(0px) rotate(0deg)', opacity: '1' })
  expect(card).toHaveClass('ring-[var(--error)]')
  expect(loadClozeStats().cats).toMatchObject({ attempts: 1, wrong: 1 })
})

it('keeps weighted Cloze selection valid when the clock moves backward', async () => {
  localStorage.setItem('freelang-cloze-stats', JSON.stringify({ cats: {
    attempts: 1, bestScore: 100, lastScore: 100, totalScore: 100,
    right: 1, wrong: 0, lastSeen: Date.now() + 100 * 86_400_000,
  } }))
  const view = render(<ClozeTab {...props} inputMode="keyboard" audioEnabled={false} />)
  await act(async () => {})
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я ▢▢▢▢ кота.')
})
