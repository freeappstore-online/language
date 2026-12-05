import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { speech } from '../services/speech.ts'
import { useVoiceCycle } from './useVoiceCycle.ts'
import { playSpeechFeedback } from '../services/speechFeedback.ts'
import { requiresExplicitSpeechStart } from '../services/speechRecognitionPolicy.ts'
import type { FlashCardRound } from '../types.ts'
import { findSyllableSpeechPrefix } from '../services/syllableSpeech.ts'

vi.mock('../services/speech.ts', () => ({ speech: {
  speak: vi.fn().mockResolvedValue(undefined),
  startListening: vi.fn(), stopListening: vi.fn(), cancelListening: vi.fn(), stopSpeaking: vi.fn(),
} }))
vi.mock('../services/speechFeedback.ts', () => ({ playSpeechFeedback: vi.fn(() => 140) }))
vi.mock('../services/speechRecognitionPolicy.ts', () => ({ requiresExplicitSpeechStart: vi.fn(() => false) }))

afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); vi.mocked(requiresExplicitSpeechStart).mockReturnValue(false) })

it.each(['auto', 'hold', 'tap'] as const)('uses syllable prefix grading for interim/final feedback in %s capture', async mode => {
  const round: FlashCardRound = {
    card: { word: 'ме', emoji: '', translations: { ru: 'менять' } },
    correctSide: 'left', leftOption: 'менять', rightOption: '',
  }
  const matchPronunciation = (heard: string) => findSyllableSpeechPrefix('ме', heard)
  const onAnswer = vi.fn()
  vi.mocked(requiresExplicitSpeechStart).mockReturnValue(mode === 'tap')
  const { result, unmount } = renderHook(() => useVoiceCycle({
    round, targetLang: 'ru', nativeLang: 'ru', audioEnabled: false, micMode: mode === 'hold' ? 'hold' : 'auto',
    exercise: 'pronunciation', speechRate: 0.9, active: true, transitioning: false,
    expectedTarget: 'ме', matchPronunciation, fastMatch: true, onAnswer,
  }))
  if (mode !== 'auto') act(() => result.current.pressMic())
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  act(() => capture[2]?.onInterim?.('не'))
  expect(result.current.transcript).toMatchObject({ text: 'не', matches: false })
  expect(onAnswer).not.toHaveBeenCalled()
  act(() => capture[2]?.onInterim?.('МЕНЯ зовут'))
  expect(result.current.transcript).toMatchObject({ text: 'меня', matches: true })
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true, 'меня')
  act(() => { capture[1]('поменять'); capture[2]?.onEnd?.(); result.current.releaseMic() })
  expect(onAnswer).toHaveBeenCalledTimes(1)
  unmount()
})

it('uses a custom pronunciation matcher for final results without enabling interim grading', () => {
  const round: FlashCardRound = {
    card: { word: 'ме', emoji: '', translations: { ru: 'менять' } },
    correctSide: 'left', leftOption: 'менять', rightOption: '',
  }
  const matchPronunciation = (heard: string) => findSyllableSpeechPrefix('ме', heard)
  const onAnswer = vi.fn()
  const { result, unmount } = renderHook(() => useVoiceCycle({
    round, targetLang: 'ru', nativeLang: 'ru', audioEnabled: false, micMode: 'auto',
    exercise: 'pronunciation', speechRate: 0.9, active: true, transitioning: false,
    matchPronunciation, onAnswer,
  }))
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  act(() => capture[2]?.onInterim?.('меня'))
  expect(result.current.transcript?.matches).toBe(true)
  expect(onAnswer).not.toHaveBeenCalled()
  act(() => capture[1]('меня'))
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true, 'меня')
  unmount()
})

it('grades target pronunciation without waiting for a source-language meaning', async () => {
  vi.useFakeTimers()
  const round: FlashCardRound = {
    card: { word: 'window', emoji: '🪟', translations: { ru: 'окно', en: 'window' } },
    correctSide: 'left', leftOption: 'window', rightOption: 'door',
  }
  const onAnswer = vi.fn()
  const { unmount } = renderHook(() => useVoiceCycle({
    round, targetLang: 'ru', nativeLang: 'en', audioEnabled: false, micMode: 'auto',
    exercise: 'pronunciation', speechRate: 0.9, active: true, transitioning: false, onAnswer,
  }))
  const listen = vi.mocked(speech.startListening)
  expect(listen.mock.calls[0][0]).toBe('ru')
  act(() => listen.mock.calls[0][1]('Окно окно'))
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true, 'Окно окно')
  await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
  expect(listen).toHaveBeenCalledTimes(1)
  unmount()
  act(() => listen.mock.calls[0][1]('late callback'))
  expect(onAnswer).toHaveBeenCalledTimes(1)
})

function renderFastCapture(micMode: 'auto' | 'hold' = 'auto', fastMatch = true) {
  vi.useFakeTimers()
  const round: FlashCardRound = {
    card: { word: 'Б', emoji: '', translations: { ru: 'бэ' } },
    correctSide: 'left', leftOption: 'бэ', rightOption: '',
  }
  const onAnswer = vi.fn()
  const hook = renderHook(() => useVoiceCycle({
    round, targetLang: 'ru', nativeLang: 'ru', audioEnabled: false, micMode,
    exercise: 'pronunciation', expectedTarget: 'бэ / Б', fastMatch,
    speechRate: 0.9, active: true, transitioning: false, onAnswer,
  }))
  if (micMode === 'hold') act(() => hook.result.current.pressMic())
  const listen = vi.mocked(speech.startListening)
  const capture = listen.mock.lastCall!
  return { ...hook, onAnswer, capture }
}

it.each(['interim', 'final'])('accepts the first correct prefix from %s immediately and ignores trailing callbacks', async source => {
  const { capture, onAnswer, result, unmount } = renderFastCapture()
  act(() => {
    if (source === 'interim') capture[2]?.onInterim?.('Б window')
    else capture[1]('Б window')
  })
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true, 'б')
  expect(result.current.transcript).toMatchObject({ text: 'б', matches: true })
  expect(speech.cancelListening).toHaveBeenCalledTimes(1)
  act(() => {
    capture[2]?.onInterim?.('неверно')
    capture[1]('')
    capture[2]?.onError?.('no-speech')
    capture[2]?.onError?.('network')
    capture[2]?.onEnd?.()
  })
  await act(async () => { await vi.advanceTimersByTimeAsync(500) })
  expect(onAnswer).toHaveBeenCalledTimes(1)
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  expect(result.current.transcript).toMatchObject({ text: 'б', matches: true })
  unmount()
})

it('grades a held correct prefix immediately without requiring microphone release', async () => {
  const { capture, onAnswer, result, unmount } = renderFastCapture('hold')
  act(() => capture[2]?.onInterim?.('бэ banana'))
  expect(speech.cancelListening).toHaveBeenCalledTimes(1)
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true, 'бэ')
  expect(result.current.transcript).toMatchObject({ text: 'бэ', matches: true })
  act(() => {
    capture[2]?.onInterim?.('неверно')
    capture[1]('неверно')
    capture[2]?.onError?.('network')
    capture[2]?.onEnd?.()
    result.current.releaseMic()
    result.current.releaseMic()
  })
  await act(async () => { await vi.advanceTimersByTimeAsync(500) })
  expect(onAnswer).toHaveBeenCalledTimes(1)
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  expect(speech.stopListening).not.toHaveBeenCalled()
  unmount()
})

it('ignores completed captures and cleanup callbacks before the first match', async () => {
  const { capture, onAnswer, unmount } = renderFastCapture()
  act(() => capture[2]?.onEnd?.())
  await act(async () => { await vi.advanceTimersByTimeAsync(250) })
  const current = vi.mocked(speech.startListening).mock.lastCall!
  act(() => capture[2]?.onInterim?.('Б'))
  expect(onAnswer).not.toHaveBeenCalled()
  act(() => current[2]?.onInterim?.('бэ'))
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true, 'бэ')
  unmount()
  act(() => current[2]?.onInterim?.('Б'))
  expect(onAnswer).toHaveBeenCalledTimes(1)
})

it('keeps nonmatching interim ungraded and clears withdrawn text', () => {
  const { capture, onAnswer, result, unmount } = renderFastCapture()
  act(() => capture[2]?.onInterim?.('другой'))
  expect(result.current.transcript?.matches).toBe(false)
  expect(onAnswer).not.toHaveBeenCalled()
  act(() => capture[2]?.onInterim?.(''))
  expect(result.current.transcript).toBeNull()
  act(() => { capture[1](''); capture[2]?.onInterim?.('незавершённый') })
  expect(onAnswer).not.toHaveBeenCalled()
  act(() => capture[1]('другой'))
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(false, 'другой')
  unmount()
})

it('keeps final-result behavior for a wrong held interim and when fast matching is off', async () => {
  const held = renderFastCapture('hold')
  act(() => held.capture[2]?.onInterim?.('другой'))
  act(() => held.result.current.releaseMic())
  expect(held.onAnswer).not.toHaveBeenCalled()
  expect(speech.stopListening).toHaveBeenCalledTimes(1)
  act(() => { held.capture[1]('другой'); held.capture[2]?.onEnd?.() })
  expect(held.onAnswer).toHaveBeenCalledExactlyOnceWith(false, 'другой')
  held.unmount()
  vi.clearAllMocks()

  const regular = renderFastCapture('auto', false)
  act(() => regular.capture[2]?.onInterim?.('Б'))
  await act(async () => { await vi.advanceTimersByTimeAsync(500) })
  expect(regular.onAnswer).not.toHaveBeenCalled()
  act(() => regular.capture[1]('бэ'))
  expect(regular.onAnswer).toHaveBeenCalledExactlyOnceWith(true, 'бэ')
  regular.unmount()
})

it.each([
  { exercise: 'pronunciation', expected: 'окно', lang: 'ru', micMode: 'auto' },
  { exercise: 'pronunciation', expected: 'окно', lang: 'ru', micMode: 'hold' },
  { exercise: 'meaning', expected: 'window', lang: 'en', micMode: 'auto' },
  { exercise: 'meaning', expected: 'window', lang: 'en', micMode: 'hold' },
] as const)('submits $exercise in $micMode mode on the first correct prefix', async ({ exercise, expected, lang, micMode }) => {
  vi.useFakeTimers()
  const round: FlashCardRound = {
    card: { word: 'window', emoji: '🪟', translations: { ru: 'окно', en: 'window' } },
    correctSide: 'left', leftOption: 'window', rightOption: 'door',
  }
  const onAnswer = vi.fn()
  const { result, unmount } = renderHook(() => useVoiceCycle({
    round, targetLang: 'ru', nativeLang: 'en', audioEnabled: false, micMode,
    exercise, fastMatch: true, speechRate: 0.9, active: true, transitioning: false, onAnswer,
  }))
  if (micMode === 'hold') act(() => result.current.pressMic())
  const listen = vi.mocked(speech.startListening)
  const capture = listen.mock.lastCall!
  expect(capture[0]).toBe(lang)
  act(() => capture[2]?.onInterim?.(`${expected.toUpperCase()} banana`))
  expect(result.current.transcript).toMatchObject({ lang, text: expected, matches: true })
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true, expected)
  act(() => {
    capture[1]('wrong late words')
    capture[2]?.onEnd?.()
    result.current.releaseMic()
  })
  await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
  expect(onAnswer).toHaveBeenCalledTimes(1)
  expect(listen).toHaveBeenCalledTimes(1)
  unmount()
})

it('speaks a separate prompt and lets the caller provide scored feedback', async () => {
  const round: FlashCardRound = {
    card: { word: 'cats', emoji: '🐱', translations: { ru: 'вижу' } },
    correctSide: 'left', leftOption: 'вижу', rightOption: 'люблю',
  }
  const onAnswer = vi.fn()
  const { unmount } = renderHook(() => useVoiceCycle({
    round, targetLang: 'ru', nativeLang: 'en', audioEnabled: true, micMode: 'auto',
    exercise: 'pronunciation', speechRate: 0.7, active: true, transitioning: false,
    promptText: 'Я вижу кота.', expectedTarget: 'вижу', fastMatch: true,
    feedbackEnabled: false, onAnswer,
  }))
  await act(async () => {})
  expect(speech.speak).toHaveBeenCalledExactlyOnceWith('Я вижу кота.', 'ru', 0.7)
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  act(() => capture[2]?.onInterim?.('ВИЖУ extra words'))
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true, 'вижу')
  expect(playSpeechFeedback).not.toHaveBeenCalled()
  unmount()
})

it('waits for an explicit mic start on each iOS Chrome card while preserving automatic grading', async () => {
  vi.mocked(requiresExplicitSpeechStart).mockReturnValue(true)
  const first: FlashCardRound = { card: { word: 'window', emoji: '🪟', translations: { ru: 'окно' } }, correctSide: 'left', leftOption: 'window', rightOption: 'door' }
  const second: FlashCardRound = { ...first, card: { word: 'door', emoji: '🚪', translations: { ru: 'дверь' } } }
  const onAnswer = vi.fn()
  const { result, rerender, unmount } = renderHook(({ round }) => useVoiceCycle({
    round, targetLang: 'ru', nativeLang: 'en', audioEnabled: true, micMode: 'auto', exercise: 'pronunciation',
    speechRate: 0.9, active: true, transitioning: false, onAnswer,
  }), { initialProps: { round: first } })
  await act(async () => {})
  expect(speech.speak).toHaveBeenCalledWith('окно', 'ru', 0.9)
  expect(result.current).toMatchObject({ tapToStart: true, status: 'ready-repeat' })
  expect(speech.startListening).not.toHaveBeenCalled()
  act(() => result.current.pressMic())
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  expect(capture[2]?.continuous).toBe(false)
  act(() => capture[1]('окно'))
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true, 'окно')
  rerender({ round: second })
  await act(async () => {})
  expect(result.current.status).toBe('ready-repeat')
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  act(() => result.current.pressMic())
  expect(speech.startListening).toHaveBeenCalledTimes(2)
  expect(vi.mocked(speech.startListening).mock.lastCall![0]).toBe('ru')
  unmount()
})

it('does not automatically reopen iOS Chrome capture after silence, end, or permission denial', async () => {
  vi.mocked(requiresExplicitSpeechStart).mockReturnValue(true)
  const { capture, result, unmount } = renderFastCapture()
  // Explicit-start mode does not create a capture until the user presses the mic.
  expect(capture).toBeUndefined()
  act(() => result.current.pressMic())
  const first = vi.mocked(speech.startListening).mock.lastCall!
  act(() => first[2]?.onError?.('no-speech'))
  await act(async () => vi.advanceTimersByTimeAsync(5_000))
  expect(result.current.status).toBe('ready-repeat')
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  act(() => result.current.pressMic())
  const second = vi.mocked(speech.startListening).mock.lastCall!
  act(() => second[2]?.onEnd?.())
  await act(async () => vi.advanceTimersByTimeAsync(5_000))
  expect(result.current.status).toBe('ready-repeat')
  expect(speech.startListening).toHaveBeenCalledTimes(2)
  act(() => result.current.pressMic())
  const third = vi.mocked(speech.startListening).mock.lastCall!
  act(() => third[2]?.onError?.('not-allowed'))
  await act(async () => vi.advanceTimersByTimeAsync(5_000))
  expect(result.current.status).toBe('blocked')
  expect(speech.startListening).toHaveBeenCalledTimes(3)
  unmount()
})
