import { expect, it, vi } from 'vitest'

it('schedules the first feedback tone while its audio context resumes', async () => {
  let finishResume!: () => void
  const resume = vi.fn(() => new Promise<void>(resolve => { finishResume = resolve }))
  const gain = {
    gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    connect: vi.fn(),
    disconnect: vi.fn(),
  }
  const tone = {
    frequency: { setValueAtTime: vi.fn() },
    connect: vi.fn(() => gain),
    disconnect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    onended: null,
  }
  class FakeAudioContext {
    state = 'suspended'
    currentTime = 2
    destination = {}
    resume = resume
    createOscillator = () => tone
    createGain = () => gain
  }
  vi.stubGlobal('AudioContext', FakeAudioContext)

  try {
    const { playSpeechFeedback } = await import('./speechFeedback.ts')
    expect(playSpeechFeedback(true)).toBe(140)
    expect(resume).toHaveBeenCalledOnce()
    expect(tone.start).toHaveBeenCalledExactlyOnceWith(2)
    expect(tone.stop).toHaveBeenCalledExactlyOnceWith(2.14)
    expect(tone.frequency.setValueAtTime.mock.calls).toEqual([[520, 2], [740, 2.065]])

    finishResume()
    await Promise.resolve()
    expect(tone.start).toHaveBeenCalledOnce()
  } finally {
    vi.unstubAllGlobals()
  }
})
