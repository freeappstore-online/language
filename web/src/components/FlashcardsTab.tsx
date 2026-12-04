import { cardTextStyle } from '../services/cardAppearance.ts'
import { WordStatsPanel } from './practice/WordStatsPanel.tsx'
import { CardDictionary } from './practice/CardDictionary.tsx'
import { RecognizedSpeech } from './practice/RecognizedSpeech.tsx'
import { useCallback, useEffect, useRef } from 'react'
import { SpeechControls } from './practice/SpeechControls.tsx'

import { speech } from '../services/speech.ts'
import { useCardAudio } from '../hooks/useCardAudio.ts'
import { t } from '../services/i18n.ts'
import { useSwipeGesture } from '../hooks/useSwipeGesture.ts'
import { useCardRound } from '../hooks/useCardRound.ts'
import { useVoiceCycle } from '../hooks/useVoiceCycle.ts'
import { useSpeech } from '../useSpeech.ts'
import type { PracticeInputMode, DictionaryViewPreference, FlashcardMicMode, FlashcardSpeechExercise } from '../services/settings.ts'

export function FlashcardsTab({
  nativeLang,
  targetLang,
  audioEnabled,
  inputMode,
  micMode = 'auto',
  speechExercise = 'pronunciation',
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
  micMode?: FlashcardMicMode
  speechExercise?: FlashcardSpeechExercise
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
    active: inputMode === 'speak' && !showStats && !result,
    transitioning,
    onAnswer: handleVoiceAnswer,
  })
  const { isSpeaking } = useSpeech()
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
      if (event.key === 'ArrowUp' && round && audioEnabled) { event.preventDefault(); void speech.speak(round.leftOption, nativeLang, speechRate) }
      if (event.key === 'ArrowDown' && round && audioEnabled) { event.preventDefault(); void speech.speak(round.rightOption, nativeLang, speechRate) }
      if (activationKey && displayText && audioEnabled) { event.preventDefault(); void speech.speak(displayText, targetLang, speechRate) }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [answer, audioEnabled, displayText, inputMode, nativeLang, result, round, showStats, skip, speechRate, targetLang, transitioning])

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
    <div className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto lg:h-auto">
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
              <div className="flex flex-1 shrink-0 items-center justify-center py-2">
                <div
                  ref={cardRef}
                  tabIndex={inputMode === 'speak' ? -1 : undefined}
                  aria-keyshortcuts={inputMode === 'speak' ? 'Space Enter' : undefined}
                  data-result={result ?? undefined}
                  className={`relative flex w-full max-w-[24rem] flex-col items-center justify-center gap-2 rounded-[1.25rem] border px-3 py-4 text-center shadow-[var(--shadow-soft)] select-none touch-none transition-colors duration-200 motion-reduce:transition-none! sm:gap-3 sm:rounded-[2rem] sm:px-5 sm:py-8 ${
                    result === 'correct'
                      ? 'border-[var(--success)] bg-[var(--mint-soft)]'
                      : result === 'wrong'
                        ? 'border-[var(--error)] bg-[var(--error)]/10 ring-2 ring-[var(--error)] ring-inset'
                        : 'border-[var(--line-strong)]'
                  } ${inputMode === 'keyboard' && !result ? 'cursor-grab active:cursor-grabbing' : ''}`}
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
                  <div className="flex max-w-full flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
                    {promptVisible && <div className="card-text-prompt display-font min-w-0 max-w-full break-words leading-none text-[var(--ink)]" style={cardTextStyle('prompt', 2.25)}>{display.text}</div>}
                    {inputMode === 'speak' && <RecognizedSpeech transcript={voice.transcript} uiLang={uiLang} />}
                  </div>
                  {promptVisible ? (
                    <>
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
                    <SpeechControls voice={voice} uiLang={uiLang} audioEnabled={audioEnabled} micMode={micMode}
                      isSpeaking={isSpeaking} disabled={!!result || transitioning}
                      onReplay={() => cardRef.current?.focus({ preventScroll: true })} />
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
