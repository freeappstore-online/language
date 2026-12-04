import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { speech } from '../services/speech.ts'
import { playSpeechFeedback } from '../services/speechFeedback.ts'
import { loadClozeStats } from '../services/clozeStats.ts'
import { ClozeTab } from './ClozeTab.tsx'

vi.mock('../services/practiceContent.ts', () => ({
  loadPracticeDeck: vi.fn().mockResolvedValue([
    { id: 'cats', emoji: '🐱', text: { ru: 'Я вижу кота.', en: 'I see a cat.' } },
    { id: 'dogs', emoji: '🐶', text: { ru: 'Ты любишь собак.', en: 'You love dogs.' } },
  ]),
}))
vi.mock('../services/speech.ts', () => ({ speech: {
  speak: vi.fn().mockResolvedValue(undefined),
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
  uiLang: 'en', showStats: false, onShowStatsChange: vi.fn(),
}

it.each(['auto', 'hold'] as const)('grades the first correct missing-word prefix in %s capture and advances once', async micMode => {
  const view = render(<ClozeTab {...props} inputMode="speak" audioEnabled micMode={micMode} speechRate={0.7} correctDelay={400} />)
  await act(async () => {})
  expect(speech.speak).toHaveBeenCalledExactlyOnceWith('Я вижу кота.', 'ru', 0.7)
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
  expect(screen.getByLabelText('Recognized speech')).toHaveAttribute('data-matched', 'false')
  expect(playSpeechFeedback).not.toHaveBeenCalled()

  act(() => capture[2]?.onInterim?.('ВИЖУ extra words'))
  expect(screen.getByLabelText('Recognized speech')).toHaveTextContent('вижу')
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
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я ▢▢▢ кота.')
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты ▢▢▢ собак.')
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
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я ▢▢▢ кота.')
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты ▢▢▢ собак.')
  expect(loadClozeStats().cats).toMatchObject({ attempts: 1, right: 0, wrong: 1 })
})

it('captures while muted and skips without grading when Space is pressed on the card', async () => {
  const view = render(<ClozeTab {...props} inputMode="speak" audioEnabled={false} />)
  await act(async () => {})
  expect(speech.speak).not.toHaveBeenCalled()
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  const oldCapture = vi.mocked(speech.startListening).mock.lastCall!
  fireEvent.keyDown(view.container.querySelector('[aria-keyshortcuts]')!, { key: ' ' })
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты ▢▢▢ собак.')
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
