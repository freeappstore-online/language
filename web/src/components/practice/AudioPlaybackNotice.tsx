import { audioFailureMessage } from '../../services/audioMessages.ts'
import { speech } from '../../services/speech.ts'
import { useSpeech } from '../../useSpeech.ts'


export function AudioPlaybackNotice() {
  const { audioError } = useSpeech()
  if (!audioError) return null
  return <div role="alert" className="relative z-20 flex shrink-0 flex-wrap items-center justify-center gap-2 border-b border-[var(--line)] bg-[var(--dock)] px-3 py-2 text-center text-sm">
    <span>{audioFailureMessage(audioError)}</span>
    {audioError !== 'unsupported' && <button type="button" className="rounded-lg border border-[var(--line)] px-3 py-1 font-semibold" onClick={() => speech.retryFromGesture()}>Retry audio</button>}
  </div>
}
