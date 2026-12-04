import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Mic, MicOff, RotateCw, Volume2 } from 'lucide-react'
import { getAlphabet } from '../data/alphabet.ts'
import { getSyllables } from '../data/syllables.ts'
import { useCardAudio } from '../hooks/useCardAudio.ts'
import { cardTextStyle } from '../services/cardAppearance.ts'
import { t } from '../services/i18n.ts'
import { speech } from '../services/speech.ts'
import { useSpeech } from '../useSpeech.ts'
import { useVoiceCycle } from '../hooks/useVoiceCycle.ts'
import type { FlashcardMicMode, PracticeInputMode } from '../services/settings.ts'
import type { FlashCardRound } from '../types.ts'

const control = 'relative grid size-11 place-items-center rounded-full border border-[var(--line-strong)] bg-[var(--glass)] text-[var(--ink)] hover:bg-[var(--glass-hover)]'

export function AlphabetTab({ targetLang, uiLang, audioEnabled, rate, inputMode = 'keyboard', micMode = 'auto', deckType = 'alphabet', correctDelay = 400 }: {
  targetLang: string
  uiLang: string
  audioEnabled: boolean
  rate: number
  inputMode?: PracticeInputMode
  micMode?: FlashcardMicMode
  deckType?: 'alphabet' | 'syllables'
  correctDelay?: number
}) {
  const deck = deckType === 'syllables' ? getSyllables(targetLang) : getAlphabet(targetLang)
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [result, setResult] = useState<boolean | null>(null)
  const advanceTimer = useRef<number | undefined>(undefined)
  const card = deck[index]
  const { isSpeaking } = useSpeech()

  const round = useMemo<FlashCardRound>(() => ({
    card: { word: card.letter, emoji: '', translations: { [targetLang]: card.pronunciation } },
    correctSide: 'left', leftOption: card.pronunciation, rightOption: '',
  }), [card, targetLang])

  useCardAudio(card.pronunciation, targetLang, audioEnabled && inputMode === 'keyboard', false, { promptId: card.letter, rate })
  useEffect(() => () => {
    window.clearTimeout(advanceTimer.current)
    speech.cancelListening()
    speech.stopSpeaking()
  }, [])

  const move = useCallback((direction: number) => {
    window.clearTimeout(advanceTimer.current)
    speech.cancelListening()
    speech.stopSpeaking()
    setRevealed(false)
    setResult(null)
    setIndex(current => (current + direction + deck.length) % deck.length)
  }, [deck.length])

  const voice = useVoiceCycle({
    round, targetLang, nativeLang: targetLang, audioEnabled, micMode,
    exercise: 'pronunciation', speechRate: rate,
    expectedTarget: [card.pronunciation, ...card.letter.split(' ')].join(' / '),
    fastMatch: true,
    active: inputMode === 'speak' && result === null,
    transitioning: false,
    onAnswer: correct => {
      setResult(correct)
      window.clearTimeout(advanceTimer.current)
      advanceTimer.current = window.setTimeout(() => {
        if (correct) move(1)
        else setResult(null)
      }, correct ? correctDelay : 600)
    },
  })
  const micReady = voice.status === 'ready-repeat'
  const micLive = voice.status === 'listening-repeat'
  const micRetry = voice.status === 'blocked' || voice.status === 'failed'
  const micUnavailable = micRetry || voice.status === 'unsupported'
  const holdToSpeak = micMode === 'hold' && result === null

  return (
    <section
      className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3 sm:p-6"
      style={{ background: 'var(--warm-gradient)' }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        move(event.key === 'ArrowLeft' ? -1 : 1)
      }}
    >
      <div className="m-auto flex w-full max-w-sm flex-col items-center gap-4">
        <div className="flex w-full items-baseline justify-between gap-3 text-sm text-[var(--muted)]">
          <h2 className="font-semibold">{t(uiLang, deckType)}</h2>
          <span className="tabular-nums">{index + 1} / {deck.length}</span>
        </div>
        <button
          type="button"
          className="grid min-h-44 w-full place-items-center gap-2 rounded-[1.5rem] border border-[var(--line-strong)] px-4 py-6 shadow-[var(--shadow-soft)] data-[result=correct]:border-[var(--success)] data-[result=correct]:bg-[var(--mint-soft)] data-[result=wrong]:border-[var(--error)] data-[result=wrong]:ring-2 data-[result=wrong]:ring-[var(--error)] data-[result=wrong]:ring-inset"
          style={result === true ? undefined : { background: 'var(--card-gradient)' }}
          data-result={result === null ? undefined : result ? 'correct' : 'wrong'}
          onClick={() => setRevealed(value => !value)}
          aria-label={`${t(uiLang, 'flipCard')}: ${card.letter}`}
          aria-pressed={revealed}
        >
          <span className="card-text-prompt leading-none text-[var(--ink)]" lang={targetLang} dir="auto" style={cardTextStyle('prompt', 4)}>{card.letter}</span>
          {revealed
            ? <span className="card-text-reading break-words text-[var(--muted)]" dir="auto" style={cardTextStyle('reading', 1.25)} aria-live="polite">{card.reading}</span>
            : <RotateCw className="size-4 text-[var(--muted)]" aria-hidden="true" />}
        </button>
        <div className="flex items-center gap-4">
          <button type="button" className={control} onClick={() => move(-1)} aria-label={t(uiLang, 'previousCard')}>
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`${control} data-[playing=true]:border-[var(--sky)] data-[playing=true]:bg-[var(--sky-soft)] data-[playing=true]:text-[var(--sky-deep)]`}
            data-playing={isSpeaking}
            disabled={result !== null}
            onClick={() => {
              if (inputMode === 'speak') voice.replay()
              else void speech.speak(card.pronunciation, targetLang, rate)
            }}
            aria-label={t(uiLang, 'speaker')}
          >
            {isSpeaking && <span className="pulse-ring pointer-events-none absolute inset-0 rounded-full border border-current motion-reduce:hidden" aria-hidden="true" />}
            <Volume2 className="size-5" aria-hidden="true" />
          </button>
          {inputMode === 'speak' && (
            <button
              type="button"
              className={`${control} data-[ready=true]:border-[var(--mint)] data-[ready=true]:text-[var(--mint-deep)] data-[live=true]:border-[var(--mint)] data-[live=true]:bg-[var(--mint-soft)] data-[live=true]:text-[var(--mint-deep)] data-[unavailable=true]:text-[var(--error)]`}
              data-ready={micReady}
              data-live={micLive}
              data-unavailable={micUnavailable}
              data-language={targetLang}
              aria-label={t(uiLang, micRetry ? 'restartCard' : 'holdToSpeak')}
              aria-hidden={!micRetry && !holdToSpeak}
              disabled={!micRetry && !holdToSpeak}
              onPointerDown={event => {
                if (!micReady || event.button !== 0 || !event.isPrimary) return
                event.currentTarget.setPointerCapture?.(event.pointerId)
                voice.pressMic()
              }}
              onPointerUp={voice.releaseMic}
              onPointerCancel={voice.releaseMic}
              onLostPointerCapture={voice.releaseMic}
              onBlur={voice.releaseMic}
              onKeyDown={event => {
                if (!holdToSpeak || micRetry || (event.key !== ' ' && event.key !== 'Enter')) return
                event.preventDefault()
                if (!event.repeat) voice.pressMic()
              }}
              onKeyUp={event => {
                if (!holdToSpeak || micRetry || (event.key !== ' ' && event.key !== 'Enter')) return
                event.preventDefault()
                voice.releaseMic()
              }}
              onClick={event => {
                if (micRetry) voice.replay()
                else if (holdToSpeak && event.detail === 0) {
                  if (micReady) voice.pressMic()
                  else voice.releaseMic()
                }
              }}
            >
              {micLive && <span className="pulse-ring pointer-events-none absolute inset-0 rounded-full border border-current motion-reduce:hidden" aria-hidden="true" />}
              {micUnavailable ? <MicOff className="size-5" /> : <Mic className="size-5" />}
              <span className="absolute -bottom-2 rounded bg-[var(--paper)] px-1 text-[0.55rem] font-bold uppercase leading-tight text-[var(--ink)]">{targetLang}</span>
            </button>
          )}
          <button type="button" className={control} onClick={() => move(1)} aria-label={t(uiLang, 'nextCard')}>
            <ChevronRight className="size-5" aria-hidden="true" />
          </button>
        </div>
        {inputMode === 'speak' && voice.transcript?.text && (
          <blockquote className="card-text-feedback max-w-full break-words rounded-xl bg-[var(--glass)] px-3 py-1 text-[var(--ink)]"
            style={cardTextStyle('feedback', 0.875)} lang={targetLang} dir="auto" aria-label={t(uiLang, 'recognizedSpeech')}>
            {voice.transcript.text}
          </blockquote>
        )}
      </div>
    </section>
  )
}
