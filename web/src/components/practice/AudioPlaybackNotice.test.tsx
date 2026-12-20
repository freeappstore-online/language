import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { AudioPlaybackNotice } from './AudioPlaybackNotice.tsx'

const state = vi.hoisted(() => ({ isSpeaking: false, audioError: null as string | null }))
vi.mock('../../useSpeech.ts', () => ({ useSpeech: () => state }))
vi.mock('../../services/speech.ts', () => ({ speech: { retryFromGesture: vi.fn() } }))
beforeEach(() => { state.audioError = null; state.isSpeaking = false })

it('ignores interruptions caused by moving to the next card', () => {
  state.audioError = 'interrupted'
  render(<AudioPlaybackNotice />)
  expect(screen.queryByRole('status')).toBeNull()
})

it('shows one small indicator that stays across cards until audio plays', () => {
  state.audioError = 'start-timeout'
  const { rerender } = render(<AudioPlaybackNotice />)
  expect(screen.getByRole('status')).toHaveTextContent('Audio did not start')
  state.audioError = null // the next card clears the error while it tries again
  rerender(<AudioPlaybackNotice />)
  expect(screen.getByRole('status')).toBeInTheDocument()
  state.isSpeaking = true
  rerender(<AudioPlaybackNotice />)
  expect(screen.queryByRole('status')).toBeNull()
})

it('stays dismissed for the rest of the session', () => {
  state.audioError = 'not-allowed'
  const { unmount } = render(<AudioPlaybackNotice />)
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss audio notice' }))
  expect(screen.queryByRole('status')).toBeNull()
  unmount()
  render(<AudioPlaybackNotice />)
  expect(screen.queryByRole('status')).toBeNull()
})
