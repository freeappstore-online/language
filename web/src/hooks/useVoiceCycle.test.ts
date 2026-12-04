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

it('accepts a matching interim after 180 ms and ignores late final/error callbacks', async () => {
  const { capture, onAnswer, unmount } = renderFastCapture()
  act(() => capture[2]?.onInterim?.('Б'))
  await act(async () => { await vi.advanceTimersByTimeAsync(179) })
  expect(onAnswer).not.toHaveBeenCalled()
  // Repeated reports of the same candidate do not restart the stability window.
  act(() => capture[2]?.onInterim?.('Б'))
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true)
  expect(speech.cancelListening).toHaveBeenCalledTimes(1)
  act(() => {
    capture[1]('бэ')
    capture[2]?.onError?.('no-speech')
    capture[2]?.onEnd?.()
  })
  await act(async () => { await vi.advanceTimersByTimeAsync(500) })
  expect(onAnswer).toHaveBeenCalledTimes(1)
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  unmount()
})

it.each(['', 'Б window'])('cancels an interim match when it changes to %j', async candidate => {
  const { capture, onAnswer, unmount } = renderFastCapture()
  act(() => capture[2]?.onInterim?.('Б'))
  await act(async () => { await vi.advanceTimersByTimeAsync(100) })
  act(() => capture[2]?.onInterim?.(candidate))
  await act(async () => { await vi.advanceTimersByTimeAsync(180) })
  expect(onAnswer).not.toHaveBeenCalled()
  act(() => capture[2]?.onInterim?.('бэ'))
  await act(async () => { await vi.advanceTimersByTimeAsync(179) })
  expect(onAnswer).not.toHaveBeenCalled()
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true)
  unmount()
})

it('restarts stability for a changed matching candidate and ignores prior capture callbacks', async () => {
  const { capture, onAnswer, unmount } = renderFastCapture()
  act(() => capture[2]?.onEnd?.())
  await act(async () => { await vi.advanceTimersByTimeAsync(250) })
  const current = vi.mocked(speech.startListening).mock.lastCall!
  act(() => current[2]?.onInterim?.('Б'))
  await act(async () => { await vi.advanceTimersByTimeAsync(100) })
  act(() => {
    current[2]?.onInterim?.('бэ')
    capture[1]('late final')
    capture[2]?.onEnd?.()
  })
  await act(async () => { await vi.advanceTimersByTimeAsync(179) })
  expect(onAnswer).not.toHaveBeenCalled()
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true)
  unmount()
})

it('cancels pending interim acceptance on a final result, error, or cleanup', async () => {
  for (const finish of ['final', 'error', 'cleanup']) {
    const { capture, onAnswer, unmount } = renderFastCapture()
    act(() => capture[2]?.onInterim?.('Б'))
    act(() => {
      if (finish === 'final') capture[1]('другой')
      if (finish === 'error') capture[2]?.onError?.('network')
      if (finish === 'cleanup') unmount()
    })
    await act(async () => { await vi.advanceTimersByTimeAsync(180) })
    if (finish === 'final') expect(onAnswer).toHaveBeenCalledExactlyOnceWith(false)
    else expect(onAnswer).not.toHaveBeenCalled()
    if (finish !== 'cleanup') unmount()
    vi.clearAllMocks()
  }
})

it('submits a fully matching interim when capture ends before stability or a final result', async () => {
  const { capture, onAnswer, unmount } = renderFastCapture()
  act(() => capture[2]?.onInterim?.('Б'))
  await act(async () => { await vi.advanceTimersByTimeAsync(80) })
  act(() => capture[2]?.onEnd?.())
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true)
  expect(speech.cancelListening).toHaveBeenCalledTimes(1)
  await act(async () => { await vi.advanceTimersByTimeAsync(500) })
  expect(onAnswer).toHaveBeenCalledTimes(1)
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  unmount()
})

it('submits a matching held interim on release without waiting for final or end', async () => {
  const { capture, onAnswer, result, unmount } = renderFastCapture('hold')
  act(() => capture[2]?.onInterim?.('Б'))
  await act(async () => { await vi.advanceTimersByTimeAsync(500) })
  expect(onAnswer).not.toHaveBeenCalled()
  act(() => result.current.releaseMic())
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(true)
  expect(speech.cancelListening).toHaveBeenCalledTimes(1)
  expect(speech.stopListening).not.toHaveBeenCalled()
  act(() => { capture[1]('бэ'); capture[2]?.onEnd?.() })
  expect(onAnswer).toHaveBeenCalledTimes(1)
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
