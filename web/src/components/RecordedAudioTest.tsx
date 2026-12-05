import { useEffect, useRef, useState } from 'react'
import { speech } from '../services/speech.ts'
import { audioSessionStatus, claimPlaybackSession } from '../services/audioSession.ts'

export function RecordedAudioTest() {
  const player = useRef<HTMLAudioElement>(null)
  const release = useRef<(() => void) | undefined>(undefined)
  const [status, setStatus] = useState('Ready')
  useEffect(() => { const audio = player.current; return () => { if (audio && !audio.paused) audio.pause(); release.current?.() } }, [])
  const playing = () => {
    speech.cancelListening()
    speech.stopSpeaking()
    release.current?.()
    release.current = claimPlaybackSession()
    setStatus('Recorded audio playing — listen for “hello”.')
  }
  return <div className="mt-3 space-y-2 text-sm">
    <p>This recording uses a real audio file, independently of the speech voices.</p>
    <audio ref={player} controls preload="metadata" className="max-w-full" aria-label="Recorded hello audio"
      src="/audio/hello-reference.wav" onPlay={playing}
      onEnded={() => { release.current?.(); setStatus('Recorded audio finished.') }}
      onPause={() => { release.current?.(); setStatus('Recorded audio paused.') }}
      onError={() => { release.current?.(); setStatus(`Recording failed (media error ${player.current?.error?.code ?? 'unknown'}).`) }} />
    <button type="button" className="rounded-lg border border-[var(--line)] px-3 py-2" onClick={() => {
      const audio = player.current
      if (!audio) return
      if (!audio.paused) audio.pause()
      speech.cancelListening()
      speech.stopSpeaking()
      release.current?.()
      release.current = claimPlaybackSession(true)
      audio.currentTime = 0
      audio.muted = false
      audio.volume = 1
      void audio.play().catch(() => { release.current?.(); setStatus('Recording could not start. Use the player Play button.') })
    }}>Reset sound route and play recording</button>
    <p role="status">{status} Audio session: {audioSessionStatus()}.</p>
    <p className="text-xs text-[var(--muted)]">If the recording is audible but the speech tests are silent, the problem is in speech synthesis. If both are silent, check media volume, Silent mode and Bluetooth/AirPlay output.</p>
    <p className="text-xs text-[var(--muted)]">“Hello” recording by Dvortygirl, public domain. <a className="underline" href="https://commons.wikimedia.org/wiki/File:En-us-hello.ogg" target="_blank" rel="noopener">Source and rights</a>.</p>
  </div>
}
