import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { getKnownSharedSpeech, lookupSharedSpeech } from './sharedSpeech.ts'

vi.mock('./sharedSpeech.ts', () => ({ lookupSharedSpeech: vi.fn(), warmSharedSpeechProfiles: vi.fn(), getKnownSharedSpeech: vi.fn().mockReturnValue(null) }))
vi.mock('./speechPreload.ts', () => ({ acquirePreloadedSpeech: vi.fn().mockReturnValue(null) }))

class Utterance {
  text: string
  volume = 1
  onstart?: () => void
  onend?: () => void
  onerror?: (event: { error: string }) => void
  constructor(text: string) { this.text = text }
}

let handlers: Map<string, (event: Event) => void>
let inGesture: boolean
let engineUnlocked: boolean
let accepted: Utterance[]
let originalSynthesis: SpeechSynthesis
let synth: { speak: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn>; getVoices: ReturnType<typeof vi.fn>; paused: boolean; resume: ReturnType<typeof vi.fn> }

function gesture(type = 'touchend') {
  inGesture = true
  handlers.get(type)?.(new Event(type))
  inGesture = false
}

beforeEach(() => {
  vi.resetModules()
  handlers = new Map()
  inGesture = false
  engineUnlocked = false
  accepted = []
  synth = {
    speak: vi.fn((utterance: Utterance) => {
      // Model WebKit's iOS restriction: it drops speech silently, without events.
      if (inGesture) engineUnlocked = true
      if (engineUnlocked) accepted.push(utterance)
    }),
    cancel: vi.fn(), getVoices: vi.fn(() => []), paused: false, resume: vi.fn(),
  }
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5, userActivation: { hasBeenActive: true } })
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  vi.stubGlobal('Audio', class { src = ''; play = vi.fn().mockResolvedValue(undefined); pause = vi.fn() })
  originalSynthesis = window.speechSynthesis
  window.speechSynthesis = synth as unknown as SpeechSynthesis
  vi.spyOn(window, 'addEventListener').mockImplementation((type, handler) => {
    handlers.set(type, handler as (event: Event) => void)
  })
  vi.mocked(lookupSharedSpeech).mockReset().mockResolvedValue(null)
  vi.mocked(getKnownSharedSpeech).mockReset().mockReturnValue(null)
})

afterEach(async () => {
  const { speech } = await import('./speech.ts')
  speech.stopSpeaking()
  window.speechSynthesis = originalSynthesis
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('discovers a real recording on an explicit tap instead of bypassing lookup for synthesis', async () => {
  let resolveLookup!: (clip: { url: string }) => void
  vi.mocked(lookupSharedSpeech).mockImplementationOnce(() => new Promise(resolve => { resolveLookup = resolve }))
  vi.mocked(getKnownSharedSpeech).mockReturnValue(undefined)
  const audio = { src: '', play: vi.fn().mockResolvedValue(undefined), pause: vi.fn(), onended: null as (() => void) | null }
  vi.stubGlobal('Audio', class { constructor() { return audio } })
  const { speech } = await import('./speech.ts')
  inGesture = true
  const done = speech.speakFromGesture('окно', 'ru')
  inGesture = false
  expect(synth.speak).not.toHaveBeenCalled()
  gesture()
  expect(synth.speak).not.toHaveBeenCalled()
  resolveLookup({ url: 'https://api.freeappstore.online/late.m4a' })
  await Promise.resolve()
  expect(audio.src).toBe('https://api.freeappstore.online/late.m4a')
  expect(audio.play).toHaveBeenCalledOnce()
  expect(synth.speak).not.toHaveBeenCalled()
  audio.onended?.()
  await done
})

it('speaks an explicit test synchronously without lookup or an empty primer', async () => {
  const { speech } = await import('./speech.ts')
  inGesture = true
  const done = speech.speakFromGesture('Hello', 'en')
  inGesture = false
  expect(accepted.map(utterance => utterance.text)).toEqual(['Hello'])
  expect(lookupSharedSpeech).not.toHaveBeenCalled()
  accepted[0].onend?.()
  await done
})

it('starts a discovered recording synchronously on a later gesture without requiring a preload', async () => {
  vi.mocked(getKnownSharedSpeech).mockReturnValue({ url: 'https://api.freeappstore.online/known.m4a' })
  const audio = { src: '', play: vi.fn().mockImplementation(() => {
    expect(inGesture).toBe(true)
    return Promise.resolve()
  }), pause: vi.fn(), onended: null as (() => void) | null }
  vi.stubGlobal('Audio', class { constructor() { return audio } })
  const { speech } = await import('./speech.ts')
  inGesture = true
  const done = speech.speakFromGesture('окно', 'ru')
  inGesture = false
  expect(audio.src).toBe('https://api.freeappstore.online/known.m4a')
  expect(audio.play).toHaveBeenCalledOnce()
  expect(lookupSharedSpeech).not.toHaveBeenCalled()
  expect(synth.speak).not.toHaveBeenCalled()
  audio.onended?.()
  await done
})

it('reports silent startup failure without finishing capture and requires explicit retry', async () => {
  vi.useFakeTimers()
  const { speech } = await import('./speech.ts')
  const done = speech.speak('пол', 'ru')
  gesture()
  let finished = false
  void done.then(() => { finished = true })
  await vi.advanceTimersByTimeAsync(3_000)
  expect(speech.state.audioError).toBe('start-timeout')
  expect(finished).toBe(false)
  gesture()
  expect(accepted).toHaveLength(1)
  inGesture = true
  expect(speech.speakFromGesture('пол', 'ru')).toBe(done)
  inGesture = false
  expect(accepted.map(utterance => utterance.text)).toEqual(['пол', 'пол'])
  accepted[1].onstart?.()
  expect(speech.state.audioError).toBeNull()
  accepted[1].onend?.()
  await done
})

it('keeps a missing-voice error visible and a new English test cancels the failed prompt', async () => {
  const { speech } = await import('./speech.ts')
  const failed = speech.speak('Привет', 'ru')
  gesture()
  accepted[0].onerror?.({ error: 'language-unavailable' })
  expect(speech.state.audioError).toBe('language-unavailable')
  gesture()
  expect(accepted).toHaveLength(1)
  inGesture = true
  const english = speech.speakFromGesture('Hello', 'en')
  inGesture = false
  await failed
  expect(accepted.map(utterance => utterance.text)).toEqual(['Привет', 'Hello'])
  expect(speech.state.audioError).toBeNull()
  accepted[1].onend?.()
  await english
})

it('does not revive a cancelled request when lookup completes later', async () => {
  let resolveLookup!: (clip: null) => void
  vi.mocked(lookupSharedSpeech).mockImplementationOnce(() => new Promise(resolve => { resolveLookup = resolve }))
  const { speech } = await import('./speech.ts')
  const done = speech.speak('вода', 'ru')
  speech.stopSpeaking()
  resolveLookup(null)
  await done
  gesture()
  expect(accepted).toHaveLength(0)
})

it('requests playback routing for speech and bounds a started utterance that never ends', async () => {
  vi.useFakeTimers()
  const audio = { type: 'auto' }
  Object.assign(navigator, { audioSession: audio })
  const { speech } = await import('./speech.ts')
  const done = speech.speak('Hello', 'en')
  gesture()
  expect(audio.type).toBe('playback')
  accepted[0].onstart?.()
  let finished = false
  void done.then(() => { finished = true })
  await vi.advanceTimersByTimeAsync(10_000)
  expect(speech.state.audioError).toBe('end-timeout')
  expect(speech.state.isSpeaking).toBe(false)
  expect(audio.type).toBe('auto')
  expect(finished).toBe(false)
})
