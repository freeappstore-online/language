import { useState } from 'react'
import { VolumeX, X } from 'lucide-react'
import { audioFailureMessage } from '../../services/audioMessages.ts'
import { speech } from '../../services/speech.ts'
import { useSpeech } from '../../useSpeech.ts'

/** Errors that only mean the next card or the system cut playback short. */
const QUIET_ERRORS = new Set(['interrupted', 'canceled'])
let dismissedThisSession = false

/**
 * One small corner indicator instead of a recurring banner. It does not move
 * the layout, stays put across cards until audio plays, and once dismissed
 * stays hidden for the session. The card's own speaker button also retries.
 */
export function AudioPlaybackNotice() {
  const { audioError, isSpeaking } = useSpeech()
  const [shown, setShown] = useState<string | null>(null)
  const [dismissed, setDismissed] = useState(dismissedThisSession)
  const next = audioError && !QUIET_ERRORS.has(audioError) ? audioError : isSpeaking ? null : shown
  if (next !== shown) setShown(next)
  if (!next || dismissed) return null

  const message = audioFailureMessage(next)
  const missingVoice = next === 'language-unavailable' || next === 'voice-unavailable'
  return <div className="pointer-events-none relative z-30 h-0 shrink-0">
    <div role="status" title={message}
      className="pointer-events-auto absolute right-2 top-2 flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--panel-strong)] py-0.5 pl-2 pr-0.5 text-xs text-[var(--muted)] shadow-[var(--shadow-card)] backdrop-blur-xl">
      <VolumeX className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="sr-only">{message}</span>
      <span aria-hidden="true">{missingVoice ? 'No voice' : next === 'unsupported' ? 'No audio' : 'Audio paused'}</span>
      {next !== 'unsupported' && <button type="button" aria-label="Retry audio"
        className="rounded-full px-2 py-1 font-semibold text-[var(--ink)] hover:bg-[var(--glass-hover)]"
        onClick={() => { setShown(null); speech.retryFromGesture() }}>Retry</button>}
      <button type="button" aria-label="Dismiss audio notice"
        className="grid size-6 place-items-center rounded-full hover:bg-[var(--glass-hover)]"
        onClick={() => { dismissedThisSession = true; setDismissed(true) }}>
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  </div>
}
