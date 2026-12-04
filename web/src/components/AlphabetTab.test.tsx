import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AlphabetTab } from './AlphabetTab.tsx'
import { speech } from '../services/speech.ts'
import { playSpeechFeedback } from '../services/speechFeedback.ts'

vi.mock('../services/speech.ts', () => ({ speech: {
  speak: vi.fn().mockResolvedValue(undefined), startListening: vi.fn(),
  stopListening: vi.fn(), cancelListening: vi.fn(), stopSpeaking: vi.fn(),
} }))
vi.mock('../useSpeech.ts', () => ({ useSpeech: () => ({ isSpeaking: false }) }))
vi.mock('../services/speechFeedback.ts', () => ({ playSpeechFeedback: vi.fn(() => 140) }))

afterEach(() => { vi.useRealTimers(); vi.clearAllMocks() })

it('retries a wrong Russian letter and advances after a correct letter name', async () => {
  vi.useFakeTimers()
  const { container, unmount } = render(<AlphabetTab targetLang="ru" uiLang="en" audioEnabled rate={0.9} inputMode="speak" correctDelay={600} />)
  await act(async () => { await Promise.resolve() })
  fireEvent.click(screen.getByRole('button', { name: 'Next card' }))
  await act(async () => { await Promise.resolve() })
  expect(screen.getByRole('button', { name: 'Flip card: Б' })).toBeInTheDocument()
  const listen = vi.mocked(speech.startListening)
  expect(listen.mock.lastCall?.[0]).toBe('ru')
  act(() => listen.mock.lastCall?.[1]('window'))
  expect(container.querySelector('[data-result="wrong"]')).toBeInTheDocument()
  expect(playSpeechFeedback).toHaveBeenLastCalledWith(false)
  await act(async () => { await vi.advanceTimersByTimeAsync(600) })
  expect(screen.getByRole('button', { name: 'Flip card: Б' })).toBeInTheDocument()
  act(() => listen.mock.lastCall?.[1]('БЭ бэ'))
  expect(container.querySelector('[data-result="correct"]')).toBeInTheDocument()
  expect(playSpeechFeedback).toHaveBeenLastCalledWith(true)
  await act(async () => { await vi.advanceTimersByTimeAsync(599) })
  expect(screen.getByRole('button', { name: 'Flip card: Б' })).toBeInTheDocument()
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(screen.getByRole('button', { name: 'Flip card: В' })).toBeInTheDocument()
  unmount()
})

it('accepts a held glyph without waiting for release and cancels pending advancement on navigation', async () => {
  vi.useFakeTimers()
  const { container, unmount } = render(<AlphabetTab targetLang="ru" uiLang="en" audioEnabled={false} rate={0.9} inputMode="speak" micMode="hold" />)
  const listen = vi.mocked(speech.startListening)
  const mic = screen.getByRole('button', { name: 'Hold to speak' })
  expect(listen).not.toHaveBeenCalled()
  fireEvent.keyDown(mic, { key: ' ' })
  expect(listen.mock.lastCall?.[0]).toBe('ru')
  act(() => {
    listen.mock.lastCall?.[2]?.onStart?.()
    listen.mock.lastCall?.[2]?.onInterim?.('а')
    listen.mock.lastCall?.[1]('А')
  })
  expect(screen.getByLabelText('Recognized speech')).toHaveTextContent('а')
  expect(screen.getByRole('button', { name: 'Flip card: А' })).toContainElement(screen.getByLabelText('Recognized speech'))
  expect(screen.getByLabelText('Recognized speech')).toHaveAttribute('data-matched', 'true')
  expect(container.querySelector('[data-result="correct"]')).toBeInTheDocument()
  fireEvent.keyUp(mic, { key: ' ' })
  act(() => listen.mock.lastCall?.[2]?.onEnd?.())
  expect(container.querySelector('[data-result="correct"]')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Next card' }))
  await act(async () => { await vi.advanceTimersByTimeAsync(600) })
  expect(screen.getByRole('button', { name: 'Flip card: Б' })).toBeInTheDocument()
  unmount()
  await act(async () => { await vi.runAllTimersAsync() })
  expect(speech.cancelListening).toHaveBeenCalled()
})
