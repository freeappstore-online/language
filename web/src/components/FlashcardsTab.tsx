import { cardTextStyle } from '../services/cardAppearance.ts'
import { WordStatsPanel } from './practice/WordStatsPanel.tsx'
import { CardDictionary } from './practice/CardDictionary.tsx'
import { useCallback, useEffect, useRef } from 'react'
import { Languages, Mic, MicOff, Volume2 } from 'lucide-react'

import { speech } from '../services/speech.ts'
import { useCardAudio } from '../hooks/useCardAudio.ts'
import { evaluateVoiceAttempt } from '../services/flashcardsVoice.ts'
import { t } from '../services/i18n.ts'
import { useSwipeGesture } from '../hooks/useSwipeGesture.ts'
import { useCardRound } from '../hooks/useCardRound.ts'
import { useVoiceCycle } from '../hooks/useVoiceCycle.ts'
import { useSpeech } from '../useSpeech.ts'
import type { PracticeInputMode, DictionaryViewPreference } from '../services/settings.ts'

const speechCue = 'relative flex size-11 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--glass)] text-[var(--muted)]'
const speechPulse = 'pulse-ring pointer-events-none absolute inset-0 rounded-full border border-current motion-reduce:hidden'

export function FlashcardsTab({
  nativeLang,
  targetLang,
  audioEnabled,
  inputMode,
  dictionaryDefaultView,
  uiLang,
  level,
  levelLabel,
  listenOnly,
  showStats,
  onShowStatsChange,
  speechRate = 0.9,
  correctDelay = 400,
  wrongDelay = 1100,
}: {
  nativeLang: string
  targetLang: string
  audioEnabled: boolean
  inputMode: PracticeInputMode
  dictionaryDefaultView: DictionaryViewPreference
  uiLang: string
  level: number
  levelLabel: string
  listenOnly: boolean
  showStats: boolean
  onShowStatsChange: (show: boolean) => void
  speechRate?: number
  correctDelay?: number
  wrongDelay?: number
}) {
  // --- Card round lifecycle ---
  const {
    words, round, result, transitioning, feedback, wordStats, display, correctAnswer, answer, skip, focusCard,
  } = useCardRound({
    level,
    nativeLang,
    targetLang,
    correctDelay,
    wrongDelay,
    onTransitionStart: (correct, side) => {
      if (correct) swipe.flyOff(side)
      else swipe.resetDrag()
    },
  })

  const displayText = display?.text ?? ''

  // --- Swipe gesture ---
  const swipe = useSwipeGesture({
    disabled: !!result || transitioning || inputMode !== 'keyboard',
    onSwipe: answer,
    onTap: () => { if (audioEnabled && displayText) void speech.speak(displayText, targetLang, speechRate) },
  })

  const { resetDrag } = swipe
  useEffect(() => {
    if (!transitioning) resetDrag()
  }, [round, transitioning, resetDrag])

  useCardAudio(displayText, targetLang, inputMode === 'keyboard' && audioEnabled && !showStats, transitioning, {
    promptId: round?.card.word,
    rate: speechRate,
  })

  // --- Voice recognition cycle (speak mode) ---
  const handleVoiceAnswer = useCallback((heardTarget: string, heardAnswer: string) => {
    if (transitioning || !round) return
    const evaluation = evaluateVoiceAttempt(displayText, heardTarget, correctAnswer, heardAnswer)
    // Voice answers always use left/right based on correctness for scoring
    answer(evaluation.answerMatched ? round.correctSide : (round.correctSide === 'left' ? 'right' : 'left'))
  }, [answer, correctAnswer, displayText, round, transitioning])

  const voice = useVoiceCycle({
    round,
    targetLang,
    nativeLang,
    audioEnabled,
    speechRate,
    active: inputMode === 'speak' && !showStats && !result,
    transitioning,
    onAnswer: handleVoiceAnswer,
  })
  const { isSpeaking } = useSpeech()
  const playingPrompt = voice.status === 'prompting' && isSpeaking
  const micLive = voice.status === 'listening-repeat' || voice.status === 'listening-answer'
  const micRetry = voice.status === 'blocked' || voice.status === 'failed'
  const micUnavailable = micRetry || voice.status === 'unsupported'
  const cardRef = useRef<HTMLDivElement>(null)
  const cardVisible = Boolean(round) && !showStats

  useEffect(() => {
    if (inputMode === 'speak' && cardVisible) cardRef.current?.focus({ preventScroll: true })
  }, [inputMode, cardVisible])

  // --- Keyboard shortcuts ---
  useEffect(() => {
    if (showStats) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (transitioning || result || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('input, textarea, select, [contenteditable]')) return
      const activationKey = event.key === 'Enter' || event.key === ' '
      if (inputMode === 'speak') {
        if (!activationKey || target?.closest('button, a, [role="button"], [role="dialog"]')) return
        event.preventDefault()
        if (!event.repeat) skip()
        return
      }
      if (event.key === 'ArrowLeft') { event.preventDefault(); answer('left') }
      if (event.key === 'ArrowRight') { event.preventDefault(); answer('right') }
      if (event.key === 'ArrowUp' && round) { event.preventDefault(); void speech.speak(round.leftOption, nativeLang, speechRate) }
      if (event.key === 'ArrowDown' && round) { event.preventDefault(); void speech.speak(round.rightOption, nativeLang, speechRate) }
      if (activationKey && displayText) { event.preventDefault(); void speech.speak(displayText, targetLang, speechRate) }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [answer, displayText, inputMode, nativeLang, result, round, showStats, skip, speechRate, targetLang, transitioning])

  // --- Cleanup ---
  useEffect(() => () => { speech.stopSpeaking(); speech.stopListening() }, [])

  // --- Focus card from stats ---
  const handleFocusCard = useCallback((card: typeof words[0]) => {
    speech.stopListening()
    speech.stopSpeaking()
    focusCard(card)
    onShowStatsChange(false)
  }, [focusCard, onShowStatsChange])

  // --- Render ---
  if (!round || !display) {
    return <div className="flex flex-1 items-center justify-center text-[var(--muted)]">{t(uiLang, 'loading')}</div>
  }

  const promptVisible = !listenOnly || result !== null

  return (
    <div className="flex flex-1 flex-col overflow-hidden lg:h-auto">
      <section
        className="flex flex-1 flex-col p-2 sm:p-3 lg:p-4"
        style={{ background: 'var(--warm-gradient)' }}
      >
        <div className="flex h-full flex-col gap-2">
          {showStats ? (
            <WordStatsPanel
              words={words}
              wordStats={wordStats}
              targetLang={targetLang}
              nativeLang={nativeLang}
              onPracticeWord={handleFocusCard}
              level={level}
              levelLabel={levelLabel}
            />
          ) : (
            <>
              {/* Card */}
              <div className="flex flex-1 items-center justify-center overflow-hidden">
                <div
                  ref={cardRef}
                  tabIndex={inputMode === 'speak' ? -1 : undefined}
                  aria-keyshortcuts={inputMode === 'speak' ? 'Space Enter' : undefined}
                  className={`relative flex w-full max-w-[24rem] flex-col items-center justify-center gap-2 rounded-[1.25rem] border px-3 py-4 text-center shadow-[var(--shadow-soft)] select-none touch-none transition-colors duration-200 sm:gap-3 sm:rounded-[2rem] sm:px-5 sm:py-8 ${
                    result === 'correct'
                      ? 'border-[var(--success)] bg-[var(--mint-soft)]'
                      : result === 'wrong'
                        ? 'border-[var(--error)] bg-[var(--error)]/10'
                        : 'border-[var(--line-strong)]'
                  } ${inputMode === 'keyboard' && !result ? 'cursor-grab active:cursor-grabbing' : ''}`}
                  style={{
                    background: result ? undefined : 'var(--card-gradient)',
                    transform: inputMode === 'keyboard' ? `translateX(${swipe.dragX}px) rotate(${swipe.dragX * 0.08}deg)` : 'none',
                    transition: transitioning ? 'transform 0.35s ease-out, opacity 0.35s ease-out' : 'none',
                    opacity: transitioning ? 0 : 1,
                  }}
                  onPointerDown={inputMode === 'keyboard' && !result && !transitioning ? swipe.handlers.onPointerDown : undefined}
                  onPointerMove={inputMode === 'keyboard' && !result && !transitioning ? swipe.handlers.onPointerMove : undefined}
                  onPointerUp={inputMode === 'keyboard' && !result && !transitioning ? swipe.handlers.onPointerUp : undefined}
                  onClick={inputMode === 'speak' && audioEnabled ? voice.replay : undefined}
                >
                  <CardDictionary
                    key={round.card.word}
                    englishWord={round.card.word}
                    emoji={display.emoji}
                    uiLang={uiLang}
                    displayText={display.text}
                    translit={display.translit}
                    targetLang={targetLang}
                    nativeMeaning={correctAnswer}
                    nativeLang={nativeLang}
                    defaultView={dictionaryDefaultView}
                  />
                  {promptVisible ? (
                    <>
                      <div className="card-text-prompt display-font leading-none text-[var(--ink)]" style={cardTextStyle('prompt', 2.25)}>{display.text}</div>
                      {display.translit && <div className="card-text-reading italic text-[var(--muted)]" style={cardTextStyle('reading', 1.5)}>{display.translit}</div>}
                    </>
                  ) : (
                    <div className="space-y-2">
                      <div className="rounded-full border border-[var(--line)] bg-[var(--glass)] px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent-deep)]">
                        {t(uiLang, 'listenFirst')}
                      </div>
                      <div className="text-sm text-[var(--muted)]">{t(uiLang, 'hiddenUntilAnswer')}</div>
                    </div>
                  )}
                  {inputMode === 'speak' && (
                    <div className="mt-2 flex items-center gap-4">
                      {audioEnabled && (
                        <button
                          type="button"
                          className={`${speechCue} data-[playing=true]:border-[var(--sky)] data-[playing=true]:bg-[var(--sky-soft)] data-[playing=true]:text-[var(--sky-deep)]`}
                          data-playing={playingPrompt}
                          disabled={!!result || transitioning}
                          aria-label={t(uiLang, 'speaker')}
                          onClick={(event) => {
                            event.stopPropagation()
                            voice.replay()
                            if (event.detail > 0) cardRef.current?.focus({ preventScroll: true })
                          }}
                        >
                          {playingPrompt && <span className={speechPulse} aria-hidden="true" />}
                          <Volume2 className="size-5" aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-hidden={!micRetry}
                        aria-label={t(uiLang, 'restartCard')}
                        disabled={!micRetry}
                        className={`${speechCue} data-[live=true]:border-[var(--mint)] data-[live=true]:bg-[var(--mint-soft)] data-[live=true]:text-[var(--mint-deep)] data-[unavailable=true]:text-[var(--error)]`}
                        data-live={micLive}
                        data-unavailable={micUnavailable}
                        onClick={(event) => {
                          event.stopPropagation()
                          voice.replay()
                          cardRef.current?.focus({ preventScroll: true })
                        }}
                      >
                        {micLive && <span className={speechPulse} />}
                        {micUnavailable ? <MicOff className="size-5" /> : <Mic className="size-5" />}
                        {voice.status === 'listening-answer' && (
                          <Languages className="absolute -right-1 -top-1 size-5 rounded-full border border-[var(--mint)] bg-[var(--mint-soft)] p-0.5" />
                        )}
                      </button>
                      <span role="status" className="sr-only">
                        {{
                          idle: '',
                          waiting: '',
                          prompting: playingPrompt ? t(uiLang, 'playingWordPrompt') : '',
                          'listening-repeat': t(uiLang, listenOnly ? 'listenAndRepeat' : 'repeatWord'),
                          'listening-answer': t(uiLang, 'sayMeaning'),
                          blocked: 'Microphone permission is blocked in this browser.',
                          unsupported: 'Speech recognition is not supported in this browser.',
                          failed: 'Speech recognition stopped. Restart this word to try again.',
                        }[voice.status]}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Answer buttons — outside card */}
              {inputMode === 'keyboard' && (
                <div className="mx-auto flex w-full max-w-[24rem] shrink-0 gap-3">
                  <button
                    className={`flex flex-1 flex-col items-center justify-center rounded-[1.5rem] border py-3 transition-all duration-200 ${
                      result
                        ? round.correctSide === 'left'
                          ? 'border-[var(--success)] bg-[var(--success)]/15 text-[var(--success)]'
                          : result === 'wrong'
                            ? 'border-[var(--error)] bg-[var(--error)]/10 text-[var(--error)]'
                            : 'border-[var(--line)] bg-[var(--glass)] text-[var(--muted)]'
                        : 'border-[var(--line-strong)] bg-[var(--glass)] text-[var(--ink)] hover:bg-[var(--glass-hover)]'
                    }`}
                    onClick={() => answer('left')}
                    disabled={!!result || transitioning}
                  >
                    <span className="text-[0.6rem] font-bold uppercase tracking-[0.16em] opacity-80">{'\u2190'}</span>
                    <span className="card-text-answer px-2 font-semibold" style={cardTextStyle('answer', 0.875)}>{round.leftOption}</span>
                  </button>
                  <button
                    className={`flex flex-1 flex-col items-center justify-center rounded-[1.5rem] border py-3 transition-all duration-200 ${
                      result
                        ? round.correctSide === 'right'
                          ? 'border-[var(--success)] bg-[var(--success)]/15 text-[var(--success)]'
                          : result === 'wrong'
                            ? 'border-[var(--error)] bg-[var(--error)]/10 text-[var(--error)]'
                            : 'border-[var(--line)] bg-[var(--glass)] text-[var(--muted)]'
                        : 'border-[var(--line-strong)] bg-[var(--glass)] text-[var(--ink)] hover:bg-[var(--glass-hover)]'
                    }`}
                    onClick={() => answer('right')}
                    disabled={!!result || transitioning}
                  >
                    <span className="text-[0.6rem] font-bold uppercase tracking-[0.16em] opacity-80">{'\u2192'}</span>
                    <span className="card-text-answer px-2 font-semibold" style={cardTextStyle('answer', 0.875)}>{round.rightOption}</span>
                  </button>
                </div>
              )}

              {/* Feedback below card */}
              <div className="shrink-0 text-center text-sm font-semibold" style={{ minHeight: '1.5em' }}>
                {feedback && (
                  <span className="card-text-feedback" style={{ ...cardTextStyle('feedback', 0.875), color: feedback.correct ? 'var(--success)' : 'var(--error)' }}>
                    {feedback.nativeWord} = {feedback.correctAnswer}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      </section>

    </div>
  )
}
