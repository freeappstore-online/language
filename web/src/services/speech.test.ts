import { expect, it, vi } from 'vitest'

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

it('retries blocked speech on the next gesture and resumes paused speech after reopening', async () => {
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
    expect(speak).toHaveBeenCalledTimes(1)
    const first = speak.mock.calls[0][0] as unknown as Utterance
    first.onerror?.({ error: 'not-allowed' })
    await Promise.resolve()
    expect(finished).toBe(false)

    Object.assign(synthesis, { paused: true })
    window.dispatchEvent(new Event('touchend'))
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
