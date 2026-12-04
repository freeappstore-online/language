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
  const playing = voice.status === 'prompting' && isSpeaking
  const meaning = voice.status === 'ready-answer' || voice.status === 'listening-answer'
  const replay = () => { voice.replay(); onReplay?.() }
  const statusText = unavailable
    ? voice.status === 'blocked' ? 'Microphone permission is blocked in this browser.'
      : voice.status === 'unsupported' ? 'Speech recognition is not supported in this browser.'
        : 'Speech recognition stopped. Restart this word to try again.'
    : playing ? promptLabel ?? t(uiLang, 'playingWordPrompt')
      : ready ? t(uiLang, 'holdToSpeak')
        : live ? listeningLabel ?? t(uiLang, meaning ? 'sayMeaning' : 'repeatWord') : ''

  return (
    <div className="flex items-center justify-center gap-4 py-2">
      {audioEnabled && (
        <button type="button"
          className={`${cue} data-[playing=true]:border-[var(--sky)] data-[playing=true]:bg-[var(--sky-soft)] data-[playing=true]:text-[var(--sky-deep)]`}
          data-playing={playing} disabled={disabled} aria-label={t(uiLang, 'speaker')}
          onClick={event => { event.stopPropagation(); replay() }}>
          {playing && <span className={pulse} aria-hidden="true" />}
          <Volume2 className="size-5" aria-hidden="true" />
        </button>
      )}
      <button type="button"
        className={`${cue} data-[ready=true]:border-[var(--mint)] data-[ready=true]:text-[var(--mint-deep)] data-[live=true]:border-[var(--mint)] data-[live=true]:bg-[var(--mint-soft)] data-[live=true]:text-[var(--mint-deep)] data-[unavailable=true]:text-[var(--error)]`}
        data-ready={ready} data-live={live} data-unavailable={unavailable} data-language={voice.recognitionLang}
        aria-label={t(uiLang, retry ? 'restartCard' : 'holdToSpeak')}
        aria-hidden={!retry && !held} disabled={disabled || (!retry && !held)}
        onPointerDown={event => {
          if (!ready || event.button !== 0 || !event.isPrimary) return
          event.stopPropagation()
          event.currentTarget.setPointerCapture?.(event.pointerId)
          voice.pressMic()
        }}
        onPointerUp={voice.releaseMic} onPointerCancel={voice.releaseMic}
        onLostPointerCapture={voice.releaseMic} onBlur={voice.releaseMic}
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
  )
}
