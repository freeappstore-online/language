import { speech } from '../../services/speech.ts'
import { Languages, Mic, MicOff, Volume2 } from 'lucide-react'
import type { useVoiceCycle } from '../../hooks/useVoiceCycle.ts'
import { t } from '../../services/i18n.ts'
import type { FlashcardMicMode } from '../../services/settings.ts'

const cue = 'relative flex size-11 shrink-0 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--glass)] text-[var(--muted)]'
const pulse = 'pulse-ring pointer-events-none absolute inset-0 rounded-full border border-current motion-reduce:hidden'

export function SpeechControls({ voice, uiLang, audioEnabled, micMode, isSpeaking, disabled = false, promptLabel, listeningLabel, onReplay }: {
  voice: ReturnType<typeof useVoiceCycle>
  uiLang: string
  audioEnabled: boolean
  micMode: FlashcardMicMode
  isSpeaking: boolean
  disabled?: boolean
  promptLabel?: string
  listeningLabel?: string
  onReplay?: () => void
}) {
  const ready = voice.status === 'ready-repeat' || voice.status === 'ready-answer'
  const live = voice.status === 'listening-repeat' || voice.status === 'listening-answer'
  const retry = voice.status === 'blocked' || voice.status === 'failed'
  const unavailable = retry || voice.status === 'unsupported'
  const held = micMode === 'hold' && !disabled
  const tapped = voice.tapToStart && !disabled
  const playing = voice.status === 'prompting' && isSpeaking
  const meaning = voice.status === 'ready-answer' || voice.status === 'listening-answer'
  const replay = () => { voice.replay(); onReplay?.() }
  const statusText = unavailable
    ? voice.status === 'blocked' ? 'Microphone permission is blocked in this browser.'
      : voice.status === 'unsupported' ? 'Speech recognition is not supported in this browser.'
        : 'Speech recognition stopped. Restart this word to try again.'
    : playing ? promptLabel ?? t(uiLang, 'playingWordPrompt')
      : ready ? t(uiLang, tapped ? 'tapToSpeak' : 'holdToSpeak')
        : live ? listeningLabel ?? t(uiLang, meaning ? 'sayMeaning' : 'repeatWord') : ''
  const tapHelp = voice.status === 'prompting'
    ? playing ? statusText : t(uiLang, 'tapSpeakerToStart')
    : t(uiLang, 'tapMicrophoneHelp')

  return (
    <div className="flex flex-col items-center justify-center gap-2 py-2">
      <div className="flex items-center justify-center gap-4">
      {audioEnabled && (
        <button type="button"
          className={`${cue} data-[playing=true]:border-[var(--sky)] data-[playing=true]:bg-[var(--sky-soft)] data-[playing=true]:text-[var(--sky-deep)]`}
          data-playing={playing} disabled={disabled} aria-label={t(uiLang, 'speaker')}
          onClick={event => { event.stopPropagation(); if (speech.state?.audioError) speech.retryFromGesture(); else replay() }}>
          {playing && <span className={pulse} aria-hidden="true" />}
          <Volume2 className="size-5" aria-hidden="true" />
        </button>
      )}
      <button type="button"
        className={`${cue} data-[ready=true]:border-[var(--mint)] data-[ready=true]:text-[var(--mint-deep)] data-[live=true]:border-[var(--mint)] data-[live=true]:bg-[var(--mint-soft)] data-[live=true]:text-[var(--mint-deep)] data-[unavailable=true]:text-[var(--error)]`}
        data-ready={ready} data-live={live} data-unavailable={unavailable} data-language={voice.recognitionLang}
        aria-label={t(uiLang, retry ? 'restartCard' : tapped ? live ? 'stopListening' : 'tapToSpeak' : 'holdToSpeak')}
        aria-hidden={!retry && !held && !tapped} disabled={disabled || (!retry && !held && (!tapped || (!ready && !live)))}
        onPointerDown={event => {
          if (!held || !ready || event.button !== 0 || !event.isPrimary) return
          event.stopPropagation()
          event.currentTarget.setPointerCapture?.(event.pointerId)
          voice.pressMic()
        }}
        onPointerUp={held ? voice.releaseMic : undefined} onPointerCancel={held ? voice.releaseMic : undefined}
        onLostPointerCapture={held ? voice.releaseMic : undefined} onBlur={held ? voice.releaseMic : undefined}
        onKeyDown={event => {
          if (!held || retry || (event.key !== ' ' && event.key !== 'Enter')) return
          event.preventDefault()
          if (!event.repeat) voice.pressMic()
        }}
        onKeyUp={event => {
          if (!held || retry || (event.key !== ' ' && event.key !== 'Enter')) return
          event.preventDefault()
          voice.releaseMic()
        }}
        onClick={event => {
          event.stopPropagation()
          if (retry) replay()
          else if (tapped) {
            if (ready) voice.pressMic()
            else if (live) voice.releaseMic()
          }
          else if (held && event.detail === 0) {
            if (ready) voice.pressMic()
            else voice.releaseMic()
          }
        }}>
        {live && <span className={pulse} aria-hidden="true" />}
        {unavailable ? <MicOff className="size-5" aria-hidden="true" /> : <Mic className="size-5" aria-hidden="true" />}
        <span className="absolute -bottom-2 rounded bg-[var(--paper)] px-1 text-[0.55rem] font-bold uppercase leading-tight text-[var(--ink)]">{voice.recognitionLang}</span>
        {meaning && <Languages className="absolute -right-1 -top-1 size-5 rounded-full border border-[var(--mint)] bg-[var(--mint-soft)] p-0.5" aria-hidden="true" />}
      </button>
      <span role="status" className="sr-only">{statusText}</span>
      </div>
      {voice.tapToStart && <p className="max-w-72 text-center text-xs leading-relaxed text-[var(--muted)]">{tapHelp}</p>}
    </div>
  )
}
