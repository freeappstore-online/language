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
