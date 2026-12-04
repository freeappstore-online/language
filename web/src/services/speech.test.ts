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
