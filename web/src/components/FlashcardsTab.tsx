import { LessonLoadError } from './practice/LessonLoadError.tsx'
import { cardTextStyle } from '../services/cardAppearance.ts'
import { CardDictionary } from './practice/CardDictionary.tsx'
import { RecognizedSpeech } from './practice/RecognizedSpeech.tsx'
import { useCallback, useEffect, useRef } from 'react'
import { SpeechControls } from './practice/SpeechControls.tsx'
import { SkipButton } from './practice/SkipButton.tsx'
import { MasteryComplete } from './practice/MasteryComplete.tsx'
import type { MasteryThreshold } from '../services/mastery.ts'

import { speech } from '../services/speech.ts'
import { useCardAudio } from '../hooks/useCardAudio.ts'
import { useWordAudioPreload } from '../hooks/useWordAudioPreload.ts'
import { t } from '../services/i18n.ts'
import { useSwipeGesture } from '../hooks/useSwipeGesture.ts'
import { useCardRound } from '../hooks/useCardRound.ts'
import { useVoiceCycle } from '../hooks/useVoiceCycle.ts'
import { useSpeech } from '../useSpeech.ts'
import type { PracticeInputMode, DictionaryViewPreference, FlashcardMicMode, FlashcardSpeechExercise } from '../services/settings.ts'
import type { CardAttemptLimit } from '../services/cardAttempts.ts'

export function FlashcardsTab({
  showSkipButton = true,
  nativeLang,
  targetLang,
  audioEnabled,
  inputMode,
  micMode = 'auto',
  speechExercise = 'pronunciation',
  dictionaryDefaultView,
  uiLang,
  level,
  listenOnly,
  initialItem,
  speechRate = 0.9,
  correctDelay = 400,
  wrongDelay = 1100,
  attemptLimit = 1,
  masteryThreshold = 2,
}: {
  nativeLang: string
  targetLang: string
  audioEnabled: boolean
  inputMode: PracticeInputMode
  micMode?: FlashcardMicMode
  speechExercise?: FlashcardSpeechExercise
  dictionaryDefaultView: DictionaryViewPreference
  uiLang: string
  level: number
  listenOnly: boolean
  initialItem?: string
  speechRate?: number
  correctDelay?: number
  wrongDelay?: number
  showSkipButton?: boolean
  masteryThreshold?: MasteryThreshold
  attemptLimit?: CardAttemptLimit
}) {
  // --- Card round lifecycle ---
  const {
    words, round, loadError, retryLoad, completed, choicesUnavailable, resetMastery, result, transitioning, retrying, feedback, display, masteryCount, correctAnswer, answer, skip,
  } = useCardRound({
    level,
    initialItem,
    nativeLang,
    targetLang,
    correctDelay,
    wrongDelay,
    attemptLimit, masteryThreshold, inputMode, speechExercise,
    onTransitionStart: (correct, side) => {
      if (correct) swipe.flyOff(side)
      else swipe.resetDrag()
    },
  })

  const displayText = display?.text ?? ''
  useWordAudioPreload(words, targetLang, audioEnabled, displayText)

  // --- Swipe gesture ---
  const swipe = useSwipeGesture({
    disabled: !!result || transitioning || inputMode !== 'keyboard',
    onSwipe: answer,
    onTap: event => { if (!(event.target as HTMLElement).closest('button') && audioEnabled && displayText) void speech.speakFromGesture(displayText, targetLang, speechRate) },
  })

  const { resetDrag } = swipe
  useEffect(() => {
    if (!transitioning) resetDrag()
  }, [round, transitioning, resetDrag])

  useCardAudio(displayText, targetLang, inputMode === 'keyboard' && audioEnabled, transitioning, {
    promptId: round?.card.word,
    rate: speechRate,
  })

  // --- Voice recognition cycle (speak mode) ---
  const handleVoiceAnswer = useCallback((correct: boolean) => {
    if (transitioning || !round) return
    answer(correct ? round.correctSide : (round.correctSide === 'left' ? 'right' : 'left'))
  }, [answer, round, transitioning])

  const voice = useVoiceCycle({
    round,
    targetLang,
    nativeLang,
    audioEnabled,
    micMode,
    exercise: speechExercise,
    fastMatch: true,
    speechRate,
    active: inputMode === 'speak' && !result,
    transitioning,
    onAnswer: handleVoiceAnswer,
  })
  const { isSpeaking } = useSpeech()
  const cardRef = useRef<HTMLDivElement>(null)
  const cardVisible = Boolean(round)

  useEffect(() => {
    if (inputMode === 'speak' && cardVisible) cardRef.current?.focus({ preventScroll: true })
  }, [inputMode, cardVisible])

  // --- Keyboard shortcuts ---
  useEffect(() => {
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
      if (event.key === 'ArrowUp' && round && audioEnabled) { event.preventDefault(); void speech.speakFromGesture(round.leftOption, nativeLang, speechRate) }
      if (event.key === 'ArrowDown' && round && audioEnabled) { event.preventDefault(); void speech.speakFromGesture(round.rightOption, nativeLang, speechRate) }
      if (activationKey && target?.closest('button, a, [role="button"], [role="dialog"]')) return
      if (activationKey && displayText && audioEnabled) { event.preventDefault(); void speech.speakFromGesture(displayText, targetLang, speechRate) }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [answer, audioEnabled, displayText, inputMode, nativeLang, result, round, skip, speechRate, targetLang, transitioning])

  // --- Cleanup ---
  useEffect(() => () => { speech.stopSpeaking(); speech.stopListening() }, [])

  // --- Render ---
  if (loadError) return <LessonLoadError onRetry={retryLoad} />
  if (completed) return <MasteryComplete uiLang={uiLang} onReset={resetMastery} />
  if (choicesUnavailable) return <div role="status" className="flex flex-1 items-center justify-center p-4 text-center text-[var(--muted)]">{t(uiLang, 'wordChoicesUnavailable')}</div>
  if (!round || !display) {
    return <div className="flex flex-1 items-center justify-center text-[var(--muted)]">{t(uiLang, 'loading')}</div>
  }

  const promptVisible = !listenOnly || (result !== null && !retrying)

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto lg:h-auto">
      <section
        className="flex flex-1 flex-col p-1 sm:p-3 lg:p-4"
        style={{ background: 'var(--warm-gradient)' }}
      >
        <div className="flex h-full flex-col gap-2">
            <>
              {/* Card */}
              <div className="flex flex-1 shrink-0 items-center justify-center py-1 sm:py-2">
                <div
                  ref={cardRef}
                  tabIndex={inputMode === 'speak' ? -1 : undefined}
                  aria-keyshortcuts={inputMode === 'speak' ? 'Space Enter' : undefined}
                  data-swipe-card
                  data-result={result ?? undefined}
                  className={`relative flex w-full max-w-[24rem] flex-col items-center justify-center gap-2 rounded-[1.25rem] border p-2 text-center shadow-[var(--shadow-soft)] select-none touch-none transition-colors duration-200 motion-reduce:transition-none! sm:gap-3 sm:rounded-[2rem] sm:px-5 sm:py-8 ${
                    result === 'correct'
                      ? 'border-[var(--success)] bg-[var(--mint-soft)]'
                      : result === 'wrong'
                        ? 'border-[var(--error)] bg-[var(--error)]/10 ring-2 ring-[var(--error)] ring-inset'
                        : 'border-[var(--line-strong)]'
                  } ${inputMode === 'keyboard' ? 'min-h-[min(28rem,60dvh)]' : ''} ${inputMode === 'keyboard' && !result ? 'cursor-grab active:cursor-grabbing' : ''}`}
                  style={{
                    background: result ? undefined : 'var(--card-gradient)',
                    transform: inputMode === 'keyboard' ? `translateX(${swipe.dragX}px) rotate(${swipe.dragX * 0.08}deg)` : 'none',
                    transition: transitioning ? 'transform 0.35s ease-out, opacity 0.35s ease-out'
                      : result === 'wrong' && inputMode === 'keyboard' ? 'transform 0.19s cubic-bezier(0.28, 1.5, 0.55, 1)' : 'none',
                    opacity: transitioning && inputMode === 'keyboard' ? 0 : 1,
                  }}
                  onPointerDown={inputMode === 'keyboard' && !result && !transitioning ? swipe.handlers.onPointerDown : undefined}
                  onPointerMove={inputMode === 'keyboard' && !result && !transitioning ? swipe.handlers.onPointerMove : undefined}
                  onPointerUp={inputMode === 'keyboard' && !result && !transitioning ? swipe.handlers.onPointerUp : undefined}
                  onPointerCancel={inputMode === 'keyboard' ? swipe.handlers.onPointerCancel : undefined}
                  onLostPointerCapture={inputMode === 'keyboard' ? swipe.handlers.onLostPointerCapture : undefined}
                  onClickCapture={inputMode === 'keyboard' ? swipe.handlers.onClickCapture : undefined}
                  onClick={inputMode === 'speak' && audioEnabled ? voice.replay : undefined}
                >
                  <div className="flex w-full min-w-0 flex-1 flex-col items-center justify-center gap-2 sm:gap-3">
                    <CardDictionary
                      key={round.card.word}
                      englishWord={round.card.word}
                      emoji={display.emoji}
                      illustration={round.card.illustration}
                      showIllustration={inputMode === 'speak'}
                      uiLang={uiLang}
                      displayText={display.text}
                      translit={display.translit}
                      targetLang={targetLang}
                      nativeMeaning={correctAnswer}
                      nativeLang={nativeLang}
                      defaultView={dictionaryDefaultView}
                    />
                    {promptVisible && <div className="card-text-prompt display-font min-w-0 max-w-full break-words leading-none text-[var(--ink)]" style={cardTextStyle('prompt', 2.25)}>{display.text}</div>}
                    {!promptVisible && (
                      <div className="space-y-2">
                        <div className="rounded-full border border-[var(--line)] bg-[var(--glass)] px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent-deep)]">
                          {t(uiLang, 'listenFirst')}
                        </div>
                        <div className="text-sm text-[var(--muted)]">{t(uiLang, 'hiddenUntilAnswer')}</div>
                      </div>
                    )}
                    {((promptVisible && display.translit) || (inputMode === 'speak' && voice.transcript?.text)) && (
                      <div className="flex max-w-full flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
                        {promptVisible && display.translit && <div className="card-text-reading min-w-0 max-w-full break-words italic text-[var(--muted)]" style={cardTextStyle('reading', 1.5)}>{display.translit}</div>}
                        {inputMode === 'speak' && <RecognizedSpeech transcript={voice.transcript} uiLang={uiLang} />}
                      </div>
                    )}
                    {inputMode === 'speak' && (speechExercise === 'pronunciation' || (result !== null && !retrying)) && (
                      <div data-word-translation lang={nativeLang} dir="auto"
                        className="card-text-answer min-w-0 max-w-full break-words text-[var(--muted)] [overflow-wrap:anywhere]"
                        style={cardTextStyle('answer', 1.25)}>{correctAnswer}</div>
                    )}
                    <p data-mastery-progress aria-live="polite" aria-atomic="true" className="text-xs tabular-nums text-[var(--muted)]">
                      {t(uiLang, 'masteryProgress')}: {masteryCount} / {masteryThreshold}
                    </p>
                    {inputMode === 'speak' && (
                      <SpeechControls voice={voice} uiLang={uiLang} audioEnabled={audioEnabled} micMode={micMode}
                        isSpeaking={isSpeaking} disabled={!!result || transitioning}
                        onReplay={() => cardRef.current?.focus({ preventScroll: true })} />
                    )}
                  </div>
                  {inputMode === 'keyboard' && (
                    <div className="mt-auto grid w-full shrink-0 grid-cols-2 gap-2 pt-2">
                      <button
                        className={`flex min-w-0 flex-1 flex-col items-center justify-center rounded-[1.5rem] border py-3 transition-all duration-200 ${
                          result && (!retrying || round.correctSide !== 'left')
                            ? round.correctSide === 'left'
                              ? 'border-[var(--success)] bg-[var(--success)]/15 text-[var(--success)]'
                              : result === 'wrong'
                                ? 'border-[var(--error)] bg-[var(--error)]/10 text-[var(--error)]'
                                : 'border-[var(--line)] bg-[var(--glass)] text-[var(--muted)]'
                            : 'border-[var(--line-strong)] bg-[var(--glass)] text-[var(--ink)] hover:bg-[var(--glass-hover)]'
                        }`}
                        type="button"
                        onClick={() => answer('left')}
                        disabled={!!result || transitioning}
                      >
                        <span className="text-[0.6rem] font-bold uppercase tracking-[0.16em] opacity-80">{'\u2190'}</span>
                        <span className="card-text-choices max-w-full break-words px-2 font-semibold" style={cardTextStyle('choices', 0.875)}>{round.leftOption}</span>
                      </button>
                      <button
                        className={`flex min-w-0 flex-1 flex-col items-center justify-center rounded-[1.5rem] border py-3 transition-all duration-200 ${
                          result && (!retrying || round.correctSide !== 'right')
                            ? round.correctSide === 'right'
                              ? 'border-[var(--success)] bg-[var(--success)]/15 text-[var(--success)]'
                              : result === 'wrong'
                                ? 'border-[var(--error)] bg-[var(--error)]/10 text-[var(--error)]'
                                : 'border-[var(--line)] bg-[var(--glass)] text-[var(--muted)]'
                            : 'border-[var(--line-strong)] bg-[var(--glass)] text-[var(--ink)] hover:bg-[var(--glass-hover)]'
                        }`}
                        type="button"
                        onClick={() => answer('right')}
                        disabled={!!result || transitioning}
                      >
                        <span className="text-[0.6rem] font-bold uppercase tracking-[0.16em] opacity-80">{'\u2192'}</span>
                        <span className="card-text-choices max-w-full break-words px-2 font-semibold" style={cardTextStyle('choices', 0.875)}>{round.rightOption}</span>
                      </button>
                    </div>
                  )}

                </div>
              </div>

              {showSkipButton && (
                <div className="flex shrink-0 justify-center">
                  <SkipButton uiLang={uiLang} onClick={() => { speech.cancelListening(); speech.stopSpeaking(); skip() }} disabled={!!result || transitioning || words.length < 2} />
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
        </div>
      </section>

    </div>
  )
}
