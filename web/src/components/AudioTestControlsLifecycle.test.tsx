import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { getKnownSharedSpeech, lookupSharedSpeech } from '../services/sharedSpeech.ts'

vi.mock('../services/sharedSpeech.ts', () => ({
  getKnownSharedSpeech: vi.fn().mockReturnValue(null),
  lookupSharedSpeech: vi.fn().mockResolvedValue(null),
  warmSharedSpeechProfiles: vi.fn(),
}))
vi.mock('../services/speechPreload.ts', () => ({ acquirePreloadedSpeech: vi.fn().mockReturnValue(null) }))

class FakeAudio {
  static instances: FakeAudio[] = []
  src = ''
  play = vi.fn().mockResolvedValue(undefined)
  pause = vi.fn()
  constructor() { FakeAudio.instances.push(this) }
}

class FakeUtterance {
  text: string
  onstart?: () => void
  onend?: () => void
  constructor(text: string) { this.text = text }
}

let speech: typeof import('../services/speech.ts')['speech']
let AudioTestControls: typeof import('./AudioTestControls.tsx')['AudioTestControls']

beforeEach(async () => {
  vi.useFakeTimers()
  vi.stubGlobal('Audio', FakeAudio)
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
  FakeAudio.instances = []
  vi.mocked(getKnownSharedSpeech).mockReset().mockReturnValue(null)
  vi.mocked(lookupSharedSpeech).mockReset().mockResolvedValue(null)
  const synthesis = window.speechSynthesis
  Object.assign(synthesis, { speaking: false, pending: false })
  vi.mocked(synthesis.speak).mockReset().mockImplementation(utterance => {
    Object.assign(synthesis, { speaking: true })
    ;(utterance as unknown as FakeUtterance).onstart?.()
  })
  vi.mocked(synthesis.cancel).mockReset().mockImplementation(() => { Object.assign(synthesis, { speaking: false }) })
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  ;({ speech } = await import('../services/speech.ts'))
  ;({ AudioTestControls } = await import('./AudioTestControls.tsx'))
})

afterEach(() => {
  cleanup()
  speech.stopSpeaking()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('cancels an active diagnostic utterance when Preferences unmounts', () => {
  const view = render(<AudioTestControls targetLang="ru" />)
  fireEvent.click(screen.getByRole('button', { name: 'Test English audio' }))
  expect(speech.state.isSpeaking).toBe(true)
  vi.mocked(window.speechSynthesis.cancel).mockClear()
  view.unmount()
  expect(window.speechSynthesis.cancel).toHaveBeenCalledTimes(1)
  expect(speech.state.isSpeaking).toBe(false)
  expect(vi.getTimerCount()).toBe(0)
})

it('cancels a pending diagnostic lookup before it can play on the destination screen', async () => {
  let resolveLookup!: (clip: { url: string }) => void
  vi.mocked(getKnownSharedSpeech).mockReturnValue(undefined)
  vi.mocked(lookupSharedSpeech).mockImplementationOnce(() => new Promise(resolve => { resolveLookup = resolve }))
  const view = render(<AudioTestControls targetLang="ru" />)
  fireEvent.click(screen.getByRole('button', { name: 'Test English audio' }))
  expect(lookupSharedSpeech).toHaveBeenCalledWith('Hello', 'en')
  view.unmount()
  await act(async () => { resolveLookup({ url: 'https://example.test/late/diagnostic.m4a' }) })
  expect(FakeAudio.instances.every(audio => !audio.src.includes('/late/'))).toBe(true)
  expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  expect(speech.state.isSpeaking).toBe(false)
  expect(vi.getTimerCount()).toBe(0)
})

it.each([false, true])('preserves a newer destination prompt during stale diagnostic cleanup (same text=%s)', async sameText => {
  const view = render(<AudioTestControls targetLang="ru" />)
  fireEvent.click(screen.getByRole('button', { name: 'Test English audio' }))
  let finished = false
  let done!: Promise<void>
  await act(async () => {
    done = sameText ? speech.speak('Hello', 'en') : speech.speakFromGesture('Привет', 'ru')
    void done.then(() => { finished = true })
  })
  const current = vi.mocked(window.speechSynthesis.speak).mock.lastCall![0] as unknown as FakeUtterance
  const cancellations = vi.mocked(window.speechSynthesis.cancel).mock.calls.length
  view.unmount()
  await Promise.resolve()
  expect(window.speechSynthesis.cancel).toHaveBeenCalledTimes(cancellations)
  expect(speech.state.isSpeaking).toBe(true)
  expect(finished).toBe(false)
  current.onend?.()
  await done
  expect(finished).toBe(true)
  expect(speech.state.isSpeaking).toBe(false)
})
