let context: AudioContext | undefined

export function playSpeechFeedback(correct: boolean): number {
  if (typeof AudioContext === 'undefined') return 0
  try {
    const audio = context ??= new AudioContext()
    if (audio.state !== 'running') {
      void audio.resume().catch(() => {})
      return 0
    }

    const start = audio.currentTime
    const duration = 0.14
    const tone = audio.createOscillator()
    const gain = audio.createGain()
    tone.frequency.setValueAtTime(correct ? 520 : 330, start)
    tone.frequency.setValueAtTime(correct ? 740 : 220, start + 0.065)
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(0.12, start + 0.012)
    gain.gain.linearRampToValueAtTime(0, start + duration)
    tone.connect(gain).connect(audio.destination)
    tone.onended = () => { tone.disconnect(); gain.disconnect() }
    tone.start(start)
    tone.stop(start + duration)
    return duration * 1000
  } catch {
    return 0
  }
}
