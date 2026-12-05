import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { lookupSharedSpeech } from './sharedSpeech.ts'

vi.mock('./sharedSpeech.ts', () => ({ lookupSharedSpeech: vi.fn(), warmSharedSpeechProfiles: vi.fn() }))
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
})

afterEach(async () => {
  const { speech } = await import('./speech.ts')
  speech.stopSpeaking()
  window.speechSynthesis = originalSynthesis
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('does not confuse an earlier document gesture with an unlocked iOS speech engine', async () => {
  const { speech } = await import('./speech.ts')
  const done = speech.speak('окно', 'ru')
  await Promise.resolve()
  expect(synth.speak).not.toHaveBeenCalled()
  gesture()
  expect(accepted.map(utterance => utterance.text)).toEqual(['', 'окно'])
  expect(accepted[0].volume).toBe(0)
  let finished = false
  void done.then(() => { finished = true })
  accepted[0].onend?.()
  await Promise.resolve()
  expect(finished).toBe(false)
  accepted[1].onstart?.()
  expect(speech.state.isSpeaking).toBe(true)
  accepted[1].onend?.()
  await done
})

it('unlocks synthesis synchronously before a slow shared lookup completes', async () => {
  let resolveLookup!: (clip: null) => void
  vi.mocked(lookupSharedSpeech).mockImplementationOnce(() => new Promise(resolve => { resolveLookup = resolve }))
  const { speech } = await import('./speech.ts')
  const done = speech.speak('дверь', 'ru')
  gesture('click')
  expect(synth.speak).toHaveBeenCalledTimes(1)
  expect(accepted.map(utterance => utterance.text)).toEqual([''])
  accepted[0].onend?.()
  resolveLookup(null)
  await Promise.resolve()
  expect(accepted.map(utterance => utterance.text)).toEqual(['', 'дверь'])
  accepted[1].onend?.()
  await done
  gesture()
  expect(synth.speak).toHaveBeenCalledTimes(2)
})

it('does not depend on a sticky activation flag updating before touchend', async () => {
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)', platform: 'MacIntel', maxTouchPoints: 5, userActivation: { hasBeenActive: false } })
  const { speech } = await import('./speech.ts')
  gesture()
  const done = speech.speak('пол', 'ru')
  await Promise.resolve()
  expect(accepted.map(utterance => utterance.text)).toEqual(['', 'пол'])
  accepted[1].onend?.()
  await done
})

it('re-primes on an explicit not-allowed error and ignores late lookups after cancellation', async () => {
  const { speech } = await import('./speech.ts')
  gesture()
  const done = speech.speak('кот', 'ru')
  await Promise.resolve()
  accepted[1].onerror?.({ error: 'not-allowed' })
  engineUnlocked = false
  gesture()
  expect(accepted.map(utterance => utterance.text)).toEqual(['', 'кот', '', 'кот'])
  accepted[3].onend?.()
  await done
  let resolveLookup!: (clip: null) => void
  vi.mocked(lookupSharedSpeech).mockImplementationOnce(() => new Promise(resolve => { resolveLookup = resolve }))
  const cancelled = speech.speak('вода', 'ru')
  speech.stopSpeaking()
  await cancelled
  resolveLookup(null)
  await Promise.resolve()
  expect(accepted.map(utterance => utterance.text)).not.toContain('вода')
})
