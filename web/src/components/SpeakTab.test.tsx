import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SentencesTab } from './SpeakTab.tsx'
import { speech } from '../services/speech.ts'
import { playSpeechFeedback } from '../services/speechFeedback.ts'
import { loadSentenceStats } from '../services/sentenceStats.ts'
import { dailyTotals, loadDailyStats } from '../services/dailyStats.ts'
import { loadMastery, masteryScope, recordMasterySuccess } from '../services/mastery.ts'

vi.mock('../services/practiceContent.ts', () => ({
  loadPracticeDeck: vi.fn().mockResolvedValue([
    { id: 'dog', emoji: '🐶', text: { ru: 'Я вижу большую собаку.', en: 'I see a big dog.' } },
    { id: 'book', emoji: '📖', text: { ru: 'Ты читаешь новую книгу.', en: 'You read a new book.' } },
  ]),
  filterSentencesByLength: (sentences: unknown[], length: string) => length === 'long' ? sentences : [],
}))
vi.mock('../services/speech.ts', () => ({ speech: {
  speak: vi.fn().mockResolvedValue(undefined),
  speakFromGesture: (...args: [string, string, number?]) => speech.speak(...args), startListening: vi.fn(),
  stopListening: vi.fn(), cancelListening: vi.fn(), stopSpeaking: vi.fn(),
  subscribe: () => () => {}, state: { isListening: false, transcript: '', isSpeaking: false, error: null },
} }))
vi.mock('../services/speechFeedback.ts', () => ({ playSpeechFeedback: vi.fn(() => 140) }))

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.clearAllMocks() })

const props = {
  nativeLang: 'en', targetLang: 'ru', level: 1, levelLabel: 'Level 1',
  uiLang: 'en', lengthFilter: 'long' as const,
  onLengthFilterChange: vi.fn(),
}

it('grades a manual transcript containing constructor without crashing or stalling advancement', async () => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} />)
  await act(async () => {})
  micPointer(screen.getByRole('button', { name: 'Hold to speak' }), 'pointerdown', 1)
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  act(() => capture[1]('constructor вижу'))
  expect(screen.getByText('25%')).toBeInTheDocument()
  expect(loadSentenceStats().dog).toMatchObject({ attempts: 1, lastScore: 25, right: 0, wrong: 1 })
  expect(dailyTotals(loadDailyStats())).toEqual({ correct: 0, failed: 1, points: -1 })
  const scope = masteryScope({ exercise: 'sentences', nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' })
  expect(loadMastery(scope)).toEqual({})
  act(() => capture[1]('Я вижу большую собаку.'))
  expect(loadSentenceStats().dog.attempts).toBe(1)
  await act(async () => vi.advanceTimersByTimeAsync(1100))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты читаешь новую книгу.')
})

it.each([-110, 110])('skips once from the sentence swipe release position (%ipx) without grading a pending recording', async distance => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} />)
  await act(async () => {})
  micPointer(screen.getByRole('button', { name: 'Hold to speak' }), 'pointerdown', 1)
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  const card = view.container.querySelector<HTMLElement>('[data-swipe-card]')!
  card.setPointerCapture = vi.fn()
  fireEvent(card, new MouseEvent('pointerdown', { clientX: 200, bubbles: true }))
  // A fast gesture may release before React renders a pointermove.
  fireEvent(card, new MouseEvent('pointerup', { clientX: 200 + distance, bubbles: true }))
  act(() => capture[1]('Я вижу большую собаку.'))
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты читаешь новую книгу.')
  expect(loadSentenceStats()).toEqual({})
  expect(dailyTotals(loadDailyStats())).toEqual({ correct: 0, failed: 0, points: 0 })
  const scope = masteryScope({ exercise: 'sentences', nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' })
  expect(loadMastery(scope)).toEqual({})
})

it('resets cancelled sentence drags and ignores further events from that gesture', async () => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} />)
  await act(async () => {})
  const card = view.container.querySelector<HTMLElement>('[data-swipe-card]')!
  card.setPointerCapture = vi.fn()
  fireEvent(card, new MouseEvent('pointerdown', { clientX: 200, bubbles: true }))
  fireEvent(card, new MouseEvent('pointermove', { clientX: 310, bubbles: true }))
  expect(card.style.transform).toContain('translateX(110px)')
  fireEvent(card, new MouseEvent('pointercancel', { bubbles: true }))
  expect(card.style.transform).toContain('translateX(0px)')
  fireEvent(card, new MouseEvent('pointermove', { clientX: 350, bubbles: true }))
  fireEvent(card, new MouseEvent('pointerup', { clientX: 350, bubbles: true }))
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(card.style.transform).toContain('translateX(0px)')
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу большую собаку.')
  fireEvent(card, new MouseEvent('pointerdown', { clientX: 200, bubbles: true }))
  fireEvent(card, new MouseEvent('pointerup', { clientX: 90, bubbles: true }))
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты читаешь новую книгу.')
})

it.each([30, 110])('suppresses pronunciation clicks after a %ipx sentence-button drag and preserves later taps', async distance => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled />)
  await act(async () => {})
  const prompt = view.container.querySelector<HTMLButtonElement>('.card-text-prompt')!
  prompt.setPointerCapture = vi.fn()
  vi.mocked(speech.speak).mockClear()
  fireEvent(prompt, new MouseEvent('pointerdown', { clientX: 200, bubbles: true }))
  fireEvent(prompt, new MouseEvent('pointermove', { clientX: 200 + distance, bubbles: true }))
  fireEvent(prompt, new MouseEvent('pointerup', { clientX: 200 + distance, bubbles: true }))
  expect(fireEvent.click(prompt, { detail: 1 })).toBe(false)
  expect(speech.speak).not.toHaveBeenCalled()
  await act(async () => vi.advanceTimersByTimeAsync(300))
  vi.mocked(speech.speak).mockClear()
  const currentPrompt = view.container.querySelector<HTMLButtonElement>('.card-text-prompt')!
  currentPrompt.setPointerCapture = vi.fn()
  fireEvent(currentPrompt, new MouseEvent('pointerdown', { clientX: 200, bubbles: true }))
  fireEvent(currentPrompt, new MouseEvent('pointerup', { clientX: 200, bubbles: true }))
  fireEvent.click(currentPrompt, { detail: 1 })
  expect(speech.speak).toHaveBeenCalledExactlyOnceWith(currentPrompt.textContent, 'ru', 0.9)
})

it('completes the sentence deck after the last scoped success and can resume with a higher goal', async () => {
  const scope = masteryScope({ exercise: 'sentences', nativeLang: 'en', targetLang: 'ru', inputMode: 'speak' })
  recordMasterySuccess(scope, 'book')
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled={false} masteryThreshold={1} />)
  await act(async () => {})
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу большую собаку.')
  act(() => vi.mocked(speech.startListening).mock.lastCall![1]('Я вижу большую собаку.'))
  await act(async () => vi.advanceTimersByTimeAsync(400))
  expect(screen.getByRole('status')).toHaveTextContent('You’ve mastered this deck')
  expect(loadMastery(scope)).toEqual({ book: 1, dog: 1 })
  expect(dailyTotals(loadDailyStats()).correct).toBe(1)
  view.rerender(<SentencesTab {...props} inputMode="speak" audioEnabled={false} masteryThreshold={2} />)
  await act(async () => {})
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу большую собаку.')
})

it('keeps sentence mastery separate by input mode and does not count skips or failed attempts', async () => {
  const scope = masteryScope({ exercise: 'sentences', nativeLang: 'en', targetLang: 'ru', inputMode: 'speak' })
  const touchScope = masteryScope({ exercise: 'sentences', nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' })
  recordMasterySuccess(touchScope, 'dog')
  recordMasterySuccess(touchScope, 'book')
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled={false} masteryThreshold={1} attemptLimit={2} />)
  await act(async () => {})
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(loadMastery(scope)).toEqual({})
  act(() => vi.mocked(speech.startListening).mock.lastCall![1]('wrong'))
  await act(async () => vi.advanceTimersByTimeAsync(1100))
  act(() => vi.mocked(speech.startListening).mock.lastCall![1]('wrong'))
  await act(async () => vi.advanceTimersByTimeAsync(1100))
  expect(loadMastery(scope)).toEqual({})
  view.rerender(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} masteryThreshold={1} />)
  await act(async () => {})
  expect(screen.getByRole('status')).toHaveTextContent('You’ve mastered this deck')
  fireEvent.click(screen.getByRole('button', { name: 'Reset this exercise progress' }))
  await act(async () => {})
  expect(view.container.querySelector('.card-text-prompt')).toBeInTheDocument()
  expect(loadMastery(touchScope)).toEqual({})
})

it.each(['Enter', ' '])('preserves focused sentence button activation for %j without skipping or recording', async key => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled />)
  await act(async () => {})
  const prompt = view.container.querySelector('.card-text-prompt')!
  prompt.closest('button')!.focus()
  expect(fireEvent.keyDown(prompt, { key })).toBe(true)
  expect(speech.startListening).not.toHaveBeenCalled()
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу большую собаку.')
  fireEvent.click(prompt)
  expect(speech.speak).toHaveBeenCalledTimes(2)
  view.unmount()
})

it.each(['Enter', ' '])('allows holding the manual sentence microphone with %j and retains card shortcuts', async key => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} />)
  await act(async () => {})
  const mic = screen.getByRole('button', { name: 'Hold to speak' })
  expect(fireEvent.keyDown(mic, { key })).toBe(false)
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  expect(fireEvent.keyUp(mic, { key })).toBe(false)
  expect(speech.stopListening).toHaveBeenCalledTimes(1)
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу большую собаку.')
  fireEvent.keyDown(view.container.querySelector('.card-text-answer')!, { key: 'Enter' })
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты читаешь новую книгу.')
  view.unmount()
})

it('retries an incomplete automatic sentence and advances once the attempt limit is reached', async () => {
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled={false} attemptLimit={2} wrongDelay={700} />)
  await act(async () => {})
  act(() => vi.mocked(speech.startListening).mock.lastCall![1]('Я вижу'))
  expect(loadSentenceStats()).toEqual({})
  expect(dailyTotals(loadDailyStats()).points).toBe(0)
  await act(async () => vi.advanceTimersByTimeAsync(700))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу большую собаку.')
  expect(view.container.querySelector('[data-result]')).toBeNull()
  expect(speech.startListening).toHaveBeenCalledTimes(2)
  act(() => vi.mocked(speech.startListening).mock.lastCall![1]('Я вижу'))
  await act(async () => vi.advanceTimersByTimeAsync(700))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты читаешь новую книгу.')
  expect(loadSentenceStats().dog).toMatchObject({ attempts: 1, wrong: 1 })
  expect(dailyTotals(loadDailyStats())).toEqual({ correct: 0, failed: 1, points: -1 })
  view.unmount()
})

it('applies retries to manual recording and advances on success even when Skip is hidden', async () => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} attemptLimit={2} wrongDelay={700} showSkipButton={false} />)
  await act(async () => {})
  const mic = screen.getByRole('button', { name: 'Hold to speak' })
  micPointer(mic, 'pointerdown', 1)
  act(() => vi.mocked(speech.startListening).mock.lastCall![1]('Я вижу'))
  expect(loadSentenceStats()).toEqual({})
  expect(mic).toBeDisabled()
  await act(async () => vi.advanceTimersByTimeAsync(700))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу большую собаку.')
  expect(mic).not.toBeDisabled()
  micPointer(mic, 'pointerdown', 1)
  act(() => vi.mocked(speech.startListening).mock.lastCall![1]('Я вижу большую собаку.'))
  expect(loadSentenceStats().dog).toMatchObject({ attempts: 1, right: 1 })
  expect(dailyTotals(loadDailyStats())).toEqual({ correct: 1, failed: 0, points: 1 })
  expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull()
  await act(async () => vi.advanceTimersByTimeAsync(400))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты читаешь новую книгу.')
  view.unmount()
})

it.each(['auto', 'hold'] as const)('uses shared %s capture and completes a correct sentence once', async micMode => {
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled micMode={micMode} correctDelay={400} speechRate={0.7} />)
  await act(async () => {})
  expect(speech.speak).toHaveBeenCalledExactlyOnceWith('Я вижу большую собаку.', 'ru', 0.7)
  if (micMode === 'hold') {
    expect(speech.startListening).not.toHaveBeenCalled()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Hold to speak' }), { key: ' ' })
  }
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  expect(capture[0]).toBe('ru')
  act(() => capture[2]?.onInterim?.('Я вижу'))
  expect(screen.getByLabelText('Recognized speech')).toHaveAttribute('data-matched', 'false')
  expect(playSpeechFeedback).not.toHaveBeenCalled()
  act(() => capture[2]?.onInterim?.('Я вижу большую собаку. extra words'))
  expect(screen.getByLabelText('Recognized speech')).not.toHaveTextContent('extra')
  expect(view.container.querySelector('[data-result="correct"]')).toBeVisible()
  expect(screen.getByText('100%')).toBeInTheDocument()
  expect(playSpeechFeedback).toHaveBeenCalledExactlyOnceWith(true)
  act(() => {
    capture[1]('wrong late text')
    capture[2]?.onError?.('no-speech')
    capture[2]?.onEnd?.()
    vi.advanceTimersByTime(399)
  })
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу большую собаку.')
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты читаешь новую книгу.')
  expect(loadSentenceStats().dog).toMatchObject({ attempts: 1, right: 1, lastScore: 100 })
  view.unmount()
})

it('keeps per-word scoring for an incomplete final sentence', async () => {
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled wrongDelay={900} />)
  await act(async () => {})
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  act(() => capture[1]('Я вижу'))
  expect(screen.getByText('50%')).toBeInTheDocument()
  expect(view.container.querySelector('[data-result="wrong"]')).toBeVisible()
  expect(playSpeechFeedback).toHaveBeenCalledExactlyOnceWith(false)
  expect(loadSentenceStats().dog).toMatchObject({ attempts: 1, wrong: 1, lastScore: 50 })
  view.unmount()
})

it.each(['card', 'prompt', 'speaker'])('restarts capture safely when replaying the sentence from its %s', async target => {
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled />)
  await act(async () => {})
  const previousCapture = vi.mocked(speech.startListening).mock.lastCall!
  const card = view.container.querySelector('[aria-keyshortcuts]')!
  const button = target === 'card' ? card : target === 'prompt'
    ? view.container.querySelector('.card-text-prompt')! : screen.getByRole('button', { name: 'Speaker' })
  vi.mocked(speech.cancelListening).mockClear()
  fireEvent.click(button)
  await act(async () => {})
  expect(speech.cancelListening).toHaveBeenCalled()
  expect(speech.speak).toHaveBeenCalledTimes(2)
  expect(speech.startListening).toHaveBeenCalledTimes(2)
  expect(vi.mocked(speech.cancelListening).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(speech.speak).mock.invocationCallOrder[1])
  expect(card).toHaveFocus()
  act(() => previousCapture[2]?.onInterim?.('Я вижу большую собаку.'))
  expect(loadSentenceStats()).toEqual({})
  expect(playSpeechFeedback).not.toHaveBeenCalled()
  view.unmount()
})

it.each([' ', 'Enter'])('skips an unscored spoken sentence with %j and ignores its old recognition callbacks', async key => {
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled={false} />)
  await act(async () => {})
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  fireEvent.keyDown(view.container.querySelector('[aria-keyshortcuts]')!, { key })
  expect(speech.cancelListening).toHaveBeenCalled()
  act(() => capture[2]?.onInterim?.('Я вижу большую собаку.'))
  await act(async () => { await vi.advanceTimersByTimeAsync(300) })
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты читаешь новую книгу.')
  expect(loadSentenceStats()).toEqual({})
  expect(playSpeechFeedback).not.toHaveBeenCalled()
  view.unmount()
})

it('keeps microphone and other interactive Enter/Space events from skipping the spoken sentence', async () => {
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled={false} micMode="hold" />)
  await act(async () => {})
  fireEvent.keyDown(view.container.querySelector('.card-text-prompt')!, { key: 'Enter' })
  fireEvent.keyDown(screen.getByRole('button', { name: 'Hold to speak' }), { key: ' ' })
  await act(async () => { await vi.advanceTimersByTimeAsync(300) })
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу большую собаку.')
  expect(loadSentenceStats()).toEqual({})
  view.unmount()
})

it('discards a manual recording when Next is selected before its final result', async () => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} />)
  await act(async () => {})
  micPointer(screen.getByRole('button', { name: 'Hold to speak' }), 'pointerdown', 1)
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  expect(capture).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
  expect(speech.cancelListening).toHaveBeenCalled()
  act(() => capture[1]('Я вижу большую собаку.'))
  await act(async () => { await vi.advanceTimersByTimeAsync(300) })
  act(() => capture[1]('Я вижу большую собаку.'))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты читаешь новую книгу.')
  expect(view.container.querySelector('[data-result]')).toBeNull()
  expect(loadSentenceStats()).toEqual({})
  view.unmount()
})

it('keeps weighted Sentences selection valid when the clock moves backward', async () => {
  localStorage.setItem('freelang-sentence-stats', JSON.stringify({ dog: {
    attempts: 1, bestScore: 100, lastScore: 100, totalScore: 100,
    right: 1, wrong: 0, lastSeen: Date.now() + 100 * 86_400_000,
  } }))
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} />)
  await act(async () => {})
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу большую собаку.')
})

function micPointer(mic: HTMLElement, type: string, pointerId: number, button = 0, isPrimary = true) {
  const event = new MouseEvent(type, { bubbles: true, button })
  Object.defineProperties(event, { pointerId: { value: pointerId }, isPrimary: { value: isPrimary } })
  fireEvent(mic, event)
}

it('ignores secondary buttons and nonprimary touches on the manual sentence microphone', async () => {
  render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} />)
  await act(async () => {})
  const mic = screen.getByRole('button', { name: 'Hold to speak' })
  micPointer(mic, 'pointerdown', 1, 2)
  micPointer(mic, 'pointerdown', 2, 0, false)
  expect(speech.startListening).not.toHaveBeenCalled()
})

it('keeps a manual sentence hold active until its own pointer releases', async () => {
  render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} />)
  await act(async () => {})
  const mic = screen.getByRole('button', { name: 'Hold to speak' })
  micPointer(mic, 'pointerdown', 1)
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  micPointer(mic, 'pointerup', 2, 0, false)
  expect(speech.stopListening).not.toHaveBeenCalled()
  micPointer(mic, 'pointerup', 1)
  expect(speech.stopListening).toHaveBeenCalledTimes(1)
})

it('lets assistive clicks toggle manual capture and keeps card shortcut releases owned', async () => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} />)
  await act(async () => {})
  const mic = screen.getByRole('button', { name: 'Hold to speak' })
  fireEvent.click(mic, { detail: 0 })
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  fireEvent.keyUp(view.container.querySelector('.card-text-answer')!, { key: ' ' })
  expect(speech.stopListening).not.toHaveBeenCalled()
  fireEvent.click(mic, { detail: 0 })
  expect(speech.stopListening).toHaveBeenCalledTimes(1)
})

it('owns manual card shortcuts across repeated keys and focus changes', async () => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} />)
  await act(async () => {})
  const prompt = view.container.querySelector('.card-text-answer')!
  expect(fireEvent.keyDown(prompt, { key: 'ArrowDown' })).toBe(false)
  expect(fireEvent.keyDown(prompt, { key: 'ArrowDown', repeat: true })).toBe(false)
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  const mic = screen.getByRole('button', { name: 'Hold to speak' })
  fireEvent.keyUp(mic, { key: ' ' })
  expect(speech.stopListening).not.toHaveBeenCalled()
  fireEvent.keyUp(mic, { key: 'ArrowDown' })
  expect(speech.stopListening).toHaveBeenCalledTimes(1)
  fireEvent.blur(mic)
  expect(speech.stopListening).toHaveBeenCalledTimes(1)
})
