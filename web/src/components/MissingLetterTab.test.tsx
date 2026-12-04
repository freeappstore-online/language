import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MissingLetterTab } from './MissingLetterTab.tsx'
import { speech } from '../services/speech.ts'
import { playSpeechFeedback } from '../services/speechFeedback.ts'

vi.mock('../services/speech.ts', () => ({ speech: {
  speak: vi.fn().mockResolvedValue(undefined), startListening: vi.fn(),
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

it.each(['auto', 'hold'] as const)('recognizes target-language interim speech and advances once in %s mode', async micMode => {
  const { container, unmount } = render(<MissingLetterTab nativeLang="en" targetLang="ru" audioEnabled inputMode="speak" micMode={micMode}
    uiLang="en" level={1} levelLabel="Basics" showStats={false} onShowStatsChange={vi.fn()} correctDelay={400} />)
  await act(async () => { await Promise.resolve() })
  if (micMode === 'hold') {
    expect(speech.startListening).not.toHaveBeenCalled()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Hold to speak' }), { key: ' ' })
  }
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  expect(capture[0]).toBe('ru')
  act(() => {
    capture[2]?.onStart?.()
    capture[2]?.onInterim?.('неверно')
  })
  const transcript = screen.getByLabelText('Recognized speech')
  expect(transcript).toHaveAttribute('data-matched', 'false')
  expect(container.querySelector('[aria-keyshortcuts]')).toContainElement(transcript)
  expect(container.querySelector('[data-result]')).toBeNull()

  act(() => capture[2]?.onInterim?.('ОКНО лишние слова'))
  expect(transcript).toHaveTextContent('окно')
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

it('accepts a missing letter name and leaves a wrong swipe visible with a red frame', async () => {
  const props = { nativeLang: 'en', targetLang: 'ru', audioEnabled: false, uiLang: 'en', level: 1, levelLabel: 'Basics', showStats: false, onShowStatsChange: vi.fn() }
  const { container, rerender, unmount } = render(<MissingLetterTab {...props} inputMode="speak" />)
  await act(async () => { await Promise.resolve() })
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  act(() => capture[2]?.onInterim?.('ка'))
  expect(container.querySelector('[data-result="correct"]')).toBeInTheDocument()
  await act(async () => { await vi.advanceTimersByTimeAsync(400) })
  rerender(<MissingLetterTab {...props} inputMode="keyboard" />)
  // Math.random=0 places the correct letter on the left.
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  const card = container.querySelector('[data-result="wrong"]')!
  expect(card).toHaveClass('ring-2')
  expect(card).toHaveStyle({ opacity: '1', transform: 'translateX(0px) rotate(0deg)' })
  unmount()
})
