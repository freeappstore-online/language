import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { lookupSharedSpeech } from './sharedSpeech.ts'
import { acquirePreloadedSpeech } from './speechPreload.ts'

vi.mock('./sharedSpeech.ts', () => ({ lookupSharedSpeech: vi.fn().mockResolvedValue(null), warmSharedSpeechProfiles: vi.fn(), getKnownSharedSpeech: vi.fn().mockReturnValue(null) }))
vi.mock('./speechPreload.ts', () => ({ acquirePreloadedSpeech: vi.fn().mockReturnValue(null) }))

class FakeAudio {
  static instances: FakeAudio[] = []
  src = ''
  playbackRate = 1
  defaultPlaybackRate = 1
  preservesPitch = false
  onplaying: (() => void) | null = null
  onended: (() => void) | null = null
  onerror: (() => void) | null = null
  play = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
  pause = vi.fn()
  constructor() { FakeAudio.instances.push(this) }
}

class FakeUtterance {
  text: string
  lang = ''
  voice: SpeechSynthesisVoice | null = null
  onstart?: () => void
  onend?: () => void
  onerror?: (event: { error: string }) => void
  constructor(text: string) { this.text = text }
}

beforeEach(() => {
  vi.stubGlobal('Audio', FakeAudio)
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance)
  vi.mocked(lookupSharedSpeech).mockReset().mockResolvedValue(null)
  vi.mocked(acquirePreloadedSpeech).mockReset().mockReturnValue(null)
  vi.mocked(window.speechSynthesis.speak).mockClear()
})
afterEach(async () => {
  const { speech } = await import('./speech.ts')
  speech.stopSpeaking()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('applies the requested regional voice and keeps the full utterance locale', async () => {
  const getVoices = vi.mocked(window.speechSynthesis.getVoices)
  const australian: SpeechSynthesisVoice = { name: 'Karen', lang: 'en-AU', localService: true, default: true, voiceURI: 'Karen' }
  const american: SpeechSynthesisVoice = { name: 'Samantha', lang: 'en-US', localService: true, default: true, voiceURI: 'Samantha' }
  getVoices.mockReturnValue([australian, american])
  try {
    const { speech } = await import('./speech.ts')
    const done = speech.speakFromGesture('Hello', 'en')
    const utterance = vi.mocked(window.speechSynthesis.speak).mock.calls[0][0] as unknown as FakeUtterance
    expect(utterance.lang).toBe('en-US')
    expect(utterance.voice).toBe(american)
    utterance.onend?.()
    await done
  } finally {
    getVoices.mockReturnValue([])
  }
})

it('waits for a complete final phrase and reports withdrawn interim results', async () => {
  const start = vi.fn<() => void>()
  class Recognition {
    lang = ''
    onresult?: (event: { results: { 0: { transcript: string }; isFinal: boolean }[] }) => void
    start = start
    abort = vi.fn()
  }
  vi.stubGlobal('SpeechRecognition', Recognition)
  const { speech } = await import('./speech.ts')
  try {
    const final = vi.fn()
    const interim = vi.fn()
    speech.startListening('ru', final, { onInterim: interim })
    const recognition = start.mock.contexts[0] as Recognition
    expect(recognition.lang).toBe('ru-RU')
    recognition.onresult?.({ results: [
      { 0: { transcript: 'Доброе' }, isFinal: true },
      { 0: { transcript: 'утро' }, isFinal: false },
    ] })
    expect(final).not.toHaveBeenCalled()
    expect(interim).toHaveBeenLastCalledWith('Доброе утро')
    recognition.onresult?.({ results: [
      { 0: { transcript: 'Доброе' }, isFinal: true },
      { 0: { transcript: 'утро' }, isFinal: true },
    ] })
    expect(final).toHaveBeenCalledExactlyOnceWith('Доброе утро')
    recognition.onresult?.({ results: [] })
    expect(interim).toHaveBeenLastCalledWith('')
  } finally {
    speech.cancelListening()
    vi.unstubAllGlobals()
  }
})

it('retries failed speech explicitly and resumes paused speech after reopening', async () => {
  const synthesis = window.speechSynthesis
  const speak = vi.mocked(synthesis.speak)
  speak.mockClear()
  const resume = vi.fn()
  Object.assign(synthesis, { paused: false, resume })
  class Utterance {
    text: string
    onerror?: (event: { error: string }) => void
    onend?: () => void
    constructor(text: string) { this.text = text }
  }
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  const { speech } = await import('./speech.ts')
  try {
    // The user already touched the app, but Safari can still reject playback
    // initiated later by an effect or a background/resume cycle.
    window.dispatchEvent(new Event('click'))
    let finished = false
    const playback = speech.speak('окно', 'ru').then(() => { finished = true })
    await Promise.resolve()
    expect(speak).toHaveBeenCalledTimes(1)
    const first = speak.mock.calls[0][0] as unknown as Utterance
    first.onerror?.({ error: 'not-allowed' })
    await Promise.resolve()
    expect(finished).toBe(false)

    Object.assign(synthesis, { paused: true })
    window.dispatchEvent(new Event('touchend'))
    speech.retryFromGesture()
    expect(resume).toHaveBeenCalled()
    expect(speak).toHaveBeenCalledTimes(2)
    const retried = speak.mock.calls[1][0] as unknown as Utterance
    expect(retried.text).toBe('окно')
    retried.onend?.()
    await playback
    expect(finished).toBe(true)

    resume.mockClear()
    document.dispatchEvent(new Event('visibilitychange'))
    expect(resume).toHaveBeenCalledOnce()
  } finally {
    speech.stopSpeaking()
    Object.assign(synthesis, { paused: false })
    vi.unstubAllGlobals()
  }
})


it('plays preloaded audio without lookup and releases it only when playback finishes', async () => {
  const release = vi.fn()
  vi.mocked(acquirePreloadedSpeech).mockReturnValue({ clip: { url: 'blob:preloaded-recording', durationMs: 1000 }, release })
  const { speech } = await import('./speech.ts')
  window.dispatchEvent(new Event('click'))
  const playback = speech.speak('你好', 'zh')
  await Promise.resolve()
  const audio = FakeAudio.instances.at(-1)!
  expect(audio.src).toBe('blob:preloaded-recording')
  expect(lookupSharedSpeech).not.toHaveBeenCalled()
  expect(release).not.toHaveBeenCalled()
  audio.onplaying?.()
  expect(release).not.toHaveBeenCalled()
  audio.onended?.()
  await playback
  expect(release).toHaveBeenCalledTimes(1)
})

it('releases preloaded audio if the card is cancelled before playback starts', async () => {
  const release = vi.fn()
  vi.mocked(acquirePreloadedSpeech).mockReturnValue({ clip: { url: 'blob:cancelled-recording' }, release })
  const { speech } = await import('./speech.ts')
  const playback = speech.speak('你好', 'zh')
  speech.stopSpeaking()
  await playback
  expect(release).toHaveBeenCalledTimes(1)
})

it('plays ready shared audio at the selected speed and resolves only after playback ends', async () => {
  vi.mocked(lookupSharedSpeech).mockResolvedValue({ url: 'https://api.freeappstore.online/v1/generation/speech/id/audio/take.m4a' })
  const { speech } = await import('./speech.ts')
  window.dispatchEvent(new Event('click'))
  let finished = false
  const playing = speech.speak('你好', 'zh', 0.9)
  expect(speech.speak('你好', 'zh', 0.9)).toBe(playing)
  const playback = playing.then(() => { finished = true })
  await Promise.resolve()
  const audio = FakeAudio.instances.at(-1)!
  expect(audio.src).toContain('/speech/id/audio/take.m4a')
  expect(audio.playbackRate).toBe(1)
  expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  audio.onplaying?.()
  expect(speech.state.isSpeaking).toBe(true)
  expect(finished).toBe(false)
  audio.onended?.()
  await playback
  expect(finished).toBe(true)
  expect(speech.state.isSpeaking).toBe(false)

  const slowed = speech.speak('你好', 'zh', 0.45)
  await Promise.resolve()
  expect(FakeAudio.instances.at(-1)).toBe(audio)
  expect(audio.playbackRate).toBe(0.5)
  audio.onended?.()
  await slowed
})

it('falls back once to device speech when a shared recording fails', async () => {
  vi.mocked(lookupSharedSpeech).mockResolvedValue({ url: 'https://api.freeappstore.online/v1/generation/speech/id/audio/take.m4a' })
  const { speech } = await import('./speech.ts')
  window.dispatchEvent(new Event('click'))
  const playback = speech.speak('窗户', 'zh')
  await Promise.resolve()
  const audio = FakeAudio.instances.at(-1)!
  const failed = audio.onerror!
  failed()
  failed()
  const speak = vi.mocked(window.speechSynthesis.speak)
  expect(speak).toHaveBeenCalledTimes(1)
  expect(speak.mock.calls[0][0].text).toBe('窗户')
  ;(speak.mock.calls[0][0] as unknown as FakeUtterance).onend?.()
  await playback
})

it('cancels pending lookups and playing clips without late callbacks restarting or finishing another word', async () => {
  let resolveLookup!: (value: { url: string } | null) => void
  vi.mocked(lookupSharedSpeech).mockImplementationOnce(() => new Promise(resolve => { resolveLookup = resolve }))
  const { speech } = await import('./speech.ts')
  window.dispatchEvent(new Event('click'))
  const cancelled = speech.speak('你好', 'zh')
  speech.stopSpeaking()
  await cancelled
  resolveLookup({ url: 'https://api.freeappstore.online/v1/generation/speech/old/audio/take.m4a' })
  await Promise.resolve()
  expect(FakeAudio.instances.at(-1)!.src).not.toContain('/old/')

  vi.mocked(lookupSharedSpeech).mockResolvedValue({ url: 'https://api.freeappstore.online/v1/generation/speech/new/audio/take.m4a' })
  const first = speech.speak('您好', 'zh')
  await Promise.resolve()
  const audio = FakeAudio.instances.at(-1)!
  const lateEnd = audio.onended!
  const lateError = audio.onerror!
  speech.stopSpeaking()
  await first
  let finished = false
  const next = speech.speak('再见', 'zh').then(() => { finished = true })
  await Promise.resolve()
  lateEnd()
  lateError()
  await Promise.resolve()
  expect(finished).toBe(false)
  expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  audio.onended?.()
  await next
})

it('retries gesture-blocked recorded playback without finishing the word early', async () => {
  vi.useFakeTimers()
  vi.mocked(lookupSharedSpeech).mockResolvedValue({ url: 'https://api.freeappstore.online/v1/generation/speech/blocked/audio/take.m4a' })
  const { speech } = await import('./speech.ts')
  window.dispatchEvent(new Event('click'))
  await Promise.resolve()
  const audio = FakeAudio.instances.at(-1)!
  audio.play.mockRejectedValueOnce(new DOMException('gesture required', 'NotAllowedError'))
  let finished = false
  const playback = speech.speak('你好', 'zh').then(() => { finished = true })
  await Promise.resolve()
  await Promise.resolve()
  expect(finished).toBe(false)
  expect(speech.state.audioError).toBe('not-allowed')
  await vi.advanceTimersByTimeAsync(30_000)
  expect(finished).toBe(false)
  expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  const playsBeforeGesture = audio.play.mock.calls.length
  window.dispatchEvent(new Event('touchend'))
  expect(audio.play).toHaveBeenCalledTimes(playsBeforeGesture)
  speech.retryFromGesture()
  audio.onplaying?.()
  expect(speech.state.isSpeaking).toBe(true)
  audio.onended?.()
  await playback
  expect(finished).toBe(true)
  expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
})


it('falls back to device speech if a ready recording never starts', async () => {
  vi.useFakeTimers()
  vi.mocked(lookupSharedSpeech).mockResolvedValue({ url: 'https://api.freeappstore.online/v1/generation/speech/stalled/audio/take.m4a' })
  const { speech } = await import('./speech.ts')
  window.dispatchEvent(new Event('click'))
  const audio = FakeAudio.instances.at(-1)!
  audio.play.mockImplementationOnce(() => new Promise(() => {}))
  let finished = false
  const playback = speech.speak('你好', 'zh').then(() => { finished = true })
  await Promise.resolve()
  const latePlaying = audio.onplaying!
  const lateEnd = audio.onended!
  await vi.advanceTimersByTimeAsync(4_999)
  expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  const speak = vi.mocked(window.speechSynthesis.speak)
  expect(speak).toHaveBeenCalledTimes(1)
  latePlaying()
  lateEnd()
  expect(speech.state.isSpeaking).toBe(false)
  expect(finished).toBe(false)
  ;(speak.mock.calls[0][0] as unknown as FakeUtterance).onend?.()
  await playback
})

it('allows the recording duration at the chosen speed before recovering from a missing end event', async () => {
  vi.useFakeTimers()
  vi.mocked(lookupSharedSpeech).mockResolvedValue({
    url: 'https://api.freeappstore.online/v1/generation/speech/long/audio/take.m4a', durationMs: 30_000,
  })
  const { speech } = await import('./speech.ts')
  window.dispatchEvent(new Event('click'))
  const playback = speech.speak('你好', 'zh', 0.45)
  await Promise.resolve()
  const audio = FakeAudio.instances.at(-1)!
  audio.onplaying?.()
  await vi.advanceTimersByTimeAsync(64_999)
  expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  const speak = vi.mocked(window.speechSynthesis.speak)
  expect(speak).toHaveBeenCalledTimes(1)
  ;(speak.mock.calls[0][0] as unknown as FakeUtterance).onend?.()
  await playback
})

it.each([false, true])('clears recorded media recovery timers on cancellation (playing=%s)', async playing => {
  vi.useFakeTimers()
  vi.mocked(lookupSharedSpeech).mockResolvedValue({ url: 'https://api.freeappstore.online/v1/generation/speech/cancelled/audio/take.m4a' })
  const { speech } = await import('./speech.ts')
  window.dispatchEvent(new Event('click'))
  const playback = speech.speak('你好', 'zh')
  await Promise.resolve()
  const audio = FakeAudio.instances.at(-1)!
  if (playing) audio.onplaying?.()
  expect(vi.getTimerCount()).toBe(1)
  speech.stopSpeaking()
  await playback
  expect(vi.getTimerCount()).toBe(0)
  await vi.advanceTimersByTimeAsync(30_000)
  expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
})
