import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { speech } from '../services/speech.ts'
import { useVoiceCycle } from './useVoiceCycle.ts'
import type { FlashCardRound } from '../types.ts'

vi.mock('../services/speech.ts', () => ({ speech: {
  speak: vi.fn().mockResolvedValue(undefined),
  startListening: vi.fn(), stopListening: vi.fn(), cancelListening: vi.fn(), stopSpeaking: vi.fn(),
} }))

afterEach(() => { vi.useRealTimers(); vi.clearAllMocks() })

it('retries Russian until matched, then switches only the meaning step to English', async () => {
  vi.useFakeTimers()
  const round: FlashCardRound = {
    card: { word: 'window', emoji: '🪟', translations: { ru: 'окно', en: 'window' } },
    correctSide: 'left', leftOption: 'window', rightOption: 'door',
  }
  const onAnswer = vi.fn()
  const { result, unmount } = renderHook(() => useVoiceCycle({
    round, targetLang: 'ru', nativeLang: 'en', audioEnabled: false, micMode: 'auto',
    exercise: 'repeat-and-meaning', speechRate: 0.9, active: true, transitioning: false, onAnswer,
  }))
  const listen = vi.mocked(speech.startListening)
  expect(listen.mock.calls[0][0]).toBe('ru')
  act(() => listen.mock.calls[0][1]('window'))
  await act(async () => { await vi.advanceTimersByTimeAsync(700) })
  expect(listen.mock.calls[1][0]).toBe('ru')
  expect(onAnswer).not.toHaveBeenCalled()

  act(() => listen.mock.calls[1][1]('Окно окно'))
  await act(async () => { await vi.advanceTimersByTimeAsync(700) })
  expect(listen.mock.calls[2][0]).toBe('en')
  act(() => listen.mock.calls[2][2]?.onStart?.())
  expect(result.current.recognitionLang).toBe('en')
  act(() => listen.mock.calls[2][1]('WINDOW window'))
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true)

  unmount()
  expect(speech.cancelListening).toHaveBeenCalled()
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
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true)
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

it('latches a held correct prefix, stops capture, and grades only on release', async () => {
  const { capture, onAnswer, result, unmount } = renderFastCapture('hold')
  act(() => capture[2]?.onInterim?.('бэ banana'))
  expect(speech.cancelListening).toHaveBeenCalledTimes(1)
  expect(onAnswer).not.toHaveBeenCalled()
  act(() => {
    capture[2]?.onInterim?.('неверно')
    capture[1]('неверно')
    capture[2]?.onError?.('network')
    capture[2]?.onEnd?.()
  })
  await act(async () => { await vi.advanceTimersByTimeAsync(500) })
  expect(onAnswer).not.toHaveBeenCalled()
  expect(result.current.transcript).toMatchObject({ text: 'бэ', matches: true })
  act(() => { result.current.releaseMic(); result.current.releaseMic() })
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true)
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
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true)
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
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(false)
  unmount()
})

it('keeps final-result behavior for a wrong held interim and when fast matching is off', async () => {
  const held = renderFastCapture('hold')
  act(() => held.capture[2]?.onInterim?.('другой'))
  act(() => held.result.current.releaseMic())
  expect(held.onAnswer).not.toHaveBeenCalled()
  expect(speech.stopListening).toHaveBeenCalledTimes(1)
  act(() => { held.capture[1]('другой'); held.capture[2]?.onEnd?.() })
  expect(held.onAnswer).toHaveBeenCalledExactlyOnceWith(false)
  held.unmount()
  vi.clearAllMocks()

  const regular = renderFastCapture('auto', false)
  act(() => regular.capture[2]?.onInterim?.('Б'))
  await act(async () => { await vi.advanceTimersByTimeAsync(500) })
  expect(regular.onAnswer).not.toHaveBeenCalled()
  act(() => regular.capture[1]('бэ'))
  expect(regular.onAnswer).toHaveBeenCalledExactlyOnceWith(true)
  regular.unmount()
})

it.each([
  { exercise: 'pronunciation', expected: 'окно', lang: 'ru' },
  { exercise: 'meaning', expected: 'window', lang: 'en' },
] as const)('accepts matching $exercise words before any final result', ({ exercise, expected, lang }) => {
  vi.useFakeTimers()
  const round: FlashCardRound = {
    card: { word: 'window', emoji: '🪟', translations: { ru: 'окно', en: 'window' } },
    correctSide: 'left', leftOption: 'window', rightOption: 'door',
  }
  const onAnswer = vi.fn()
  const { result, unmount } = renderHook(() => useVoiceCycle({
    round, targetLang: 'ru', nativeLang: 'en', audioEnabled: false, micMode: 'auto',
    exercise, fastMatch: true, speechRate: 0.9, active: true, transitioning: false, onAnswer,
  }))
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  expect(capture[0]).toBe(lang)
  act(() => capture[2]?.onInterim?.(`${expected.toUpperCase()} banana`))
  expect(result.current.transcript).toMatchObject({ lang, text: expected, matches: true })
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true)
  unmount()
})

it('matches each combined step independently and switches language only after the target prefix', async () => {
  vi.useFakeTimers()
  const round: FlashCardRound = {
    card: { word: 'ice cream', emoji: '', translations: { ru: 'мороженое', en: 'ice cream' } },
    correctSide: 'left', leftOption: 'ice cream', rightOption: 'door',
  }
  const onAnswer = vi.fn()
  const { unmount } = renderHook(() => useVoiceCycle({
    round, targetLang: 'ru', nativeLang: 'en', audioEnabled: false, micMode: 'auto',
    exercise: 'repeat-and-meaning', fastMatch: true, speechRate: 0.9, active: true, transitioning: false, onAnswer,
  }))
  const listen = vi.mocked(speech.startListening)
  act(() => listen.mock.lastCall![2]?.onInterim?.('мороженое неверно'))
  expect(onAnswer).not.toHaveBeenCalled()
  await act(async () => { await vi.advanceTimersByTimeAsync(700) })
  const meaning = listen.mock.lastCall!
  expect(meaning[0]).toBe('en')
  act(() => meaning[2]?.onInterim?.('ice'))
  expect(onAnswer).not.toHaveBeenCalled()
  act(() => meaning[2]?.onInterim?.('ice cream blah'))
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true)
  unmount()
})
