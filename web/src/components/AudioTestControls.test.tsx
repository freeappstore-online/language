import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AudioTestControls } from './AudioTestControls.tsx'
import { AudioPlaybackNotice } from './practice/AudioPlaybackNotice.tsx'
import { speech } from '../services/speech.ts'

const state = vi.hoisted(() => ({ isSpeaking: false, audioError: null as string | null }))
vi.mock('../useSpeech.ts', () => ({ useSpeech: () => state }))
vi.mock('../services/speech.ts', () => {
  const speakFromGesture = vi.fn()
  return { speech: {
    speakFromGesture,
    speakFromGestureWithCancel: (...args: unknown[]) => ({ done: speakFromGesture(...args), cancel: vi.fn() }),
    retryFromGesture: vi.fn(), cancelListening: vi.fn(), stopSpeaking: vi.fn(),
  } }
})
beforeEach(() => {
  state.audioError = null
  vi.clearAllMocks()
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllGlobals() })

it.each([
  ['iPhone', 'iPhone', 5, true],
  ['Mozilla/5.0 (iPad)', 'iPad', 5, true],
  ['Mozilla/5.0 (Macintosh)', 'MacIntel', 5, true],
  ['Mozilla/5.0 (Macintosh)', 'MacIntel', 0, false],
  ['Mozilla/5.0 (Linux; Android)', 'Linux', 5, false],
])('shows Silent mode guidance only on iPhone/iPad (%s, %s, touch=%s)', (userAgent, platform, maxTouchPoints, visible) => {
  vi.stubGlobal('navigator', { userAgent, platform, maxTouchPoints })
  render(<AudioTestControls targetLang="ru" />)
  const hint = screen.queryByText(/Silent mode may mute browser voices/)
  if (visible) {
    expect(hint).toHaveTextContent('Turn Silent mode off if pronunciation is silent.')
    expect(hint).toHaveTextContent('Recorded audio can behave differently.')
  } else expect(hint).toBeNull()
})

it('offers independent synchronous English and learning-language speech tests', () => {
  render(<AudioTestControls targetLang="ru" />)
  fireEvent.click(screen.getByRole('button', { name: 'Test English audio' }))
  expect(speech.speakFromGesture).toHaveBeenLastCalledWith('Hello', 'en')
  fireEvent.click(screen.getByRole('button', { name: 'Test learning-language audio' }))
  expect(speech.speakFromGesture).toHaveBeenLastCalledWith('Привет', 'ru')
})

it('shows missing voice guidance and retries only through an explicit audio button', () => {
  state.audioError = 'language-unavailable'
  render(<AudioPlaybackNotice />)
  expect(screen.getByRole('status')).toHaveTextContent('Install its voice')
  expect(speech.retryFromGesture).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Retry audio' }))
  expect(speech.retryFromGesture).toHaveBeenCalledTimes(1)
})

it('offers a native recorded-word player and route reset without synthesis', () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const { container, unmount } = render(<AudioTestControls targetLang="ru" />)
  const player = container.querySelector('audio')!
  expect(player).toHaveAttribute('controls')
  expect(player).toHaveAttribute('src', '/audio/hello-reference.wav')
  fireEvent.click(screen.getByRole('button', { name: 'Reset sound route and play recording' }))
  expect(play).toHaveBeenCalledTimes(1)
  expect(speech.speakFromGesture).not.toHaveBeenCalled()
  fireEvent.play(player)
  expect(screen.getByText(/Recorded audio playing/)).toBeVisible()
  fireEvent.ended(player)
  expect(screen.getByText(/Recorded audio finished/)).toBeVisible()
  unmount()
  play.mockRestore(); pause.mockRestore()
})
