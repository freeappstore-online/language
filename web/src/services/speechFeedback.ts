let context: AudioContext | undefined

function feedbackContext(): AudioContext | undefined {
  if (typeof AudioContext === 'undefined') return
  try {
    if (!context || context.state === 'closed') context = new AudioContext()
    return context
  } catch {
    return undefined
  }
}

export function unlockSpeechFeedback() {
  const audio = feedbackContext()
  if (audio && audio.state !== 'running') void audio.resume().catch(() => {})
}

// iOS requires creation/resume during input, before later recognition results.
for (const event of ['pointerup', 'touchend', 'keydown', 'click']) {
  window.addEventListener(event, unlockSpeechFeedback, true)
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && context) unlockSpeechFeedback()
})

export function playSpeechFeedback(correct: boolean): number {
  const audio = feedbackContext()
  if (!audio) return 0
  try {
    if (audio.state !== 'running') void audio.resume().catch(() => {})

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
