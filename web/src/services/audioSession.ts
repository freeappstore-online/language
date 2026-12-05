type Session = { type: string; readonly state?: string }
let owner: symbol | undefined

function session(): Session | undefined {
  return (navigator as Navigator & { audioSession?: Session }).audioSession
}

/** Playback is primary app audio, not an ambient sound governed by the ringer. */
export function claimPlaybackSession(recover = false) {
  const lease = Symbol('audio playback')
  owner = lease
  try {
    const audio = session()
    if (audio) {
      // A different value forces WebKit to resend a stale native category.
      if (recover) audio.type = 'auto'
      audio.type = 'playback'
    }
  } catch { /* Experimental API: ordinary playback remains available. */ }
  return () => {
    if (owner !== lease) return
    owner = undefined
    try { const audio = session(); if (audio?.type === 'playback') audio.type = 'auto' } catch { /* Optional API. */ }
  }
}

export function prepareCaptureSession() {
  owner = undefined
  try { const audio = session(); if (audio) audio.type = 'auto' } catch { /* Optional API. */ }
}

export function audioSessionStatus() {
  const audio = session()
  return audio ? `${audio.type} / ${audio.state ?? 'unknown'}` : 'not exposed by this browser'
}
