import { useLessonContent } from '../hooks/useLessonContent.ts'
import { LessonLoadError } from './practice/LessonLoadError.tsx'
import { cardTextStyle } from '../services/cardAppearance.ts'
import { WordIllustration } from './practice/WordIllustration.tsx'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { loadLevel } from '../services/vocabulary.ts'
import { createMissingLetterRound } from '../services/missingLetters.ts'
import { loadScores, pickWeightedCard, recordAnswer, loadWordStats, recordWordAnswer, type WordStatsMap } from '../services/scores.ts'
import { speech } from '../services/speech.ts'
import { useCardAudio } from '../hooks/useCardAudio.ts'
import { useVoiceCycle } from '../hooks/useVoiceCycle.ts'
import { useSwipeGesture } from '../hooks/useSwipeGesture.ts'
import { useSpeech } from '../useSpeech.ts'
import { reportCardScore } from '../services/cloud.ts'
import { getAlphabet } from '../data/alphabet.ts'
import { RecognizedSpeech } from './practice/RecognizedSpeech.tsx'
import { SpeechControls } from './practice/SpeechControls.tsx'
import { SkipButton } from './practice/SkipButton.tsx'
import { t } from '../services/i18n.ts'
import type { FlashcardMicMode, PracticeInputMode } from '../services/settings.ts'
import type { FlashCard, FlashCardScore } from '../types.ts'
import type { MissingLetterRound } from '../services/missingLetters.ts'
import type { CardAttemptLimit } from '../services/cardAttempts.ts'
import { useCardAttempts } from '../hooks/useCardAttempts.ts'
import { recordDailyTurn } from '../services/dailyStats.ts'
import { useMastery } from '../hooks/useMastery.ts'
import { masteryScope, type MasteryThreshold } from '../services/mastery.ts'
import { MasteryComplete } from './practice/MasteryComplete.tsx'
import { wordMasteryKey } from '../services/wordMasteryKey.ts'

type SwipeResult = 'correct' | 'wrong' | null

function nextMissingLetterRound({ words, nativeLang, targetLang, wordStats, exclude, prePickedCard, isMastered }: {
  words: FlashCard[]
  nativeLang: string
  targetLang: string
  wordStats: WordStatsMap
  exclude?: FlashCard
  prePickedCard?: FlashCard
  isMastered: (item: string) => boolean
}) {
  const eligible = words.filter(card => !isMastered(wordMasteryKey(card, nativeLang, targetLang)))
  if (!eligible.length) return null
  const pickedCard = prePickedCard && !isMastered(wordMasteryKey(prePickedCard, nativeLang, targetLang)) ? prePickedCard : pickWeightedCard(eligible, wordStats, exclude)
  return createMissingLetterRound({ words, targetLang, exclude, prePickedCard: pickedCard })
}

export function MissingLetterTab({
  showSkipButton = true,
  nativeLang, targetLang, audioEnabled, inputMode, uiLang, level,
  initialItem, micMode = 'auto', speechRate = 0.9,
  correctDelay = 400, wrongDelay = 1100, attemptLimit = 1, masteryThreshold = 2,
}: {
  nativeLang: string
  targetLang: string
  audioEnabled: boolean
  inputMode: PracticeInputMode
  uiLang: string
  level: number
  initialItem?: string
  micMode?: FlashcardMicMode
  speechRate?: number
  correctDelay?: number
  wrongDelay?: number
  showSkipButton?: boolean
  attemptLimit?: CardAttemptLimit
  masteryThreshold?: MasteryThreshold
}) {
  const scope = masteryScope({ exercise: 'spelling', nativeLang, targetLang, inputMode })
  const { isMastered, recordSuccess, resetProgress, resetVersion } = useMastery(scope, masteryThreshold)
  const [storedRound, setRound] = useState<MissingLetterRound | null>(null)
  const scores = useRef<FlashCardScore>(loadScores('spelling'))
  const [wordStats, setWordStats] = useState<WordStatsMap>(loadWordStats)
  const [result, setResult] = useState<SwipeResult>(null)
  const [transitioning, setTransitioning] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const { shouldRetry, resetAttempts } = useCardAttempts(attemptLimit)
  const advanceTimer = useRef<number>(0)
  const wordStatsRef = useRef(wordStats)
  const settledRound = useRef<MissingLetterRound | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const { isSpeaking } = useSpeech()

  useEffect(() => { wordStatsRef.current = wordStats }, [wordStats])

  const selectLoadedRound = useCallback((loadedWords: FlashCard[]) => {
    setResult(null)
    setRetrying(false)
    resetAttempts()
    settledRound.current = null
    setTransitioning(false)
    setRound(nextMissingLetterRound({ isMastered, words: loadedWords, nativeLang, targetLang, wordStats: wordStatsRef.current, prePickedCard: loadedWords.find(card => card.word === initialItem) }))
  }, [initialItem, isMastered, nativeLang, targetLang, resetAttempts])
  const context = JSON.stringify([scope, initialItem, resetVersion, masteryThreshold])
  const lesson = useLessonContent(level, loadLevel, context, selectLoadedRound)
  const words = useMemo(() => lesson.data ?? [], [lesson.data])
  const round = lesson.data ? storedRound : null
  const loaded = !!lesson.data
  useEffect(() => { window.clearTimeout(advanceTimer.current) }, [lesson.key])

  useCardAudio(round?.displayText ?? '', targetLang, inputMode === 'keyboard' && audioEnabled, transitioning, {
    promptId: round?.card.word, rate: speechRate,
  })

  useEffect(() => () => {
    speech.stopSpeaking()
    speech.cancelListening()
    window.clearTimeout(advanceTimer.current)
  }, [])

  const settleRound = useCallback((correct: boolean) => {
    if (!round || words.length === 0 || settledRound.current === round) return
    settledRound.current = round
    const retry = shouldRetry(correct)
    setRetrying(retry)
    setResult(correct ? 'correct' : 'wrong')
    let nextWordStats = wordStatsRef.current
    if (!retry) {
      recordDailyTurn('spelling', correct)
      if (correct) recordSuccess(wordMasteryKey(round.card, nativeLang, targetLang))
      scores.current = recordAnswer(scores.current, correct, 'spelling')
      nextWordStats = recordWordAnswer(wordStatsRef.current, round.card.word, correct)
      wordStatsRef.current = nextWordStats
      setWordStats(nextWordStats)
      void reportCardScore(round.card.word, correct)
    }
    setTransitioning(true)
    window.clearTimeout(advanceTimer.current)
    advanceTimer.current = window.setTimeout(() => {
      if (retry) settledRound.current = null
      else {
        resetAttempts()
        setRound(nextMissingLetterRound({ isMastered, words, nativeLang, targetLang, wordStats: nextWordStats, exclude: round.card }))
      }
      setResult(null)
      setRetrying(false)
      setTransitioning(false)
    }, correct ? correctDelay : wrongDelay)
  }, [correctDelay, isMastered, nativeLang, recordSuccess, resetAttempts, round, shouldRetry, targetLang, words, wrongDelay])

  const handleAnswer = useCallback((side: 'left' | 'right') => {
    if (!round || transitioning || result) return
    const correct = side === round.correctSide
    settleRound(correct)
  }, [result, round, settleRound, transitioning])

  const swipe = useSwipeGesture({
    disabled: !!result || transitioning || inputMode !== 'keyboard',
    onSwipe: handleAnswer,
    onTap: event => { if (!(event.target as HTMLElement).closest('button') && audioEnabled && round) void speech.speakFromGesture(round.displayText, targetLang, speechRate) },
  })
  const { resetDrag, flyOff } = swipe
  useEffect(() => {
    if (result === 'correct' && round) flyOff(round.correctSide)
    else resetDrag()
  }, [flyOff, resetDrag, result, round])

  const letter = round?.missingLetter.toLocaleLowerCase(targetLang)
  const letterName = getAlphabet(targetLang).find(card => card.letter.toLocaleLowerCase(targetLang).split(' ').includes(letter ?? ''))?.pronunciation
  const expectedTarget = [letter, letterName].filter(Boolean).join(' / ')
  const voice = useVoiceCycle({
    round, targetLang, nativeLang: targetLang, audioEnabled, micMode,
    exercise: 'pronunciation', expectedTarget, fastMatch: true, speechRate,
    active: inputMode === 'speak' && !result,
    transitioning, onAnswer: settleRound,
  })

  const chooseCard = useCallback((card?: FlashCard) => {
    if (!words.length) return
    speech.cancelListening()
    speech.stopSpeaking()
    window.clearTimeout(advanceTimer.current)
    setResult(null)
    setRetrying(false)
    resetAttempts()
    setTransitioning(false)
    setRound(nextMissingLetterRound({
      isMastered, words, nativeLang, targetLang, wordStats: wordStatsRef.current,
      prePickedCard: card, exclude: card ? undefined : round?.card,
    }))
  }, [isMastered, nativeLang, resetAttempts, round?.card, targetLang, words])

  const cardVisible = Boolean(round)
  useEffect(() => {
    if (inputMode === 'speak' && cardVisible) cardRef.current?.focus({ preventScroll: true })
  }, [cardVisible, inputMode])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (transitioning || result || !round || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('input, textarea, select, [contenteditable]')) return
      const activationKey = event.key === 'Enter' || event.key === ' '
      if (inputMode === 'speak') {
        if (!activationKey || target?.closest('button, a, [role="button"], [role="dialog"]')) return
        event.preventDefault()
        if (!event.repeat) chooseCard()
        return
      }
      if (event.key === 'ArrowLeft') { event.preventDefault(); handleAnswer('left') }
      if (event.key === 'ArrowRight') { event.preventDefault(); handleAnswer('right') }
      if (event.key === 'ArrowUp' && audioEnabled) { event.preventDefault(); void speech.speakFromGesture(round.leftOption, targetLang, speechRate) }
      if (event.key === 'ArrowDown' && audioEnabled) { event.preventDefault(); void speech.speakFromGesture(round.rightOption, targetLang, speechRate) }
      if (activationKey && target?.closest('button, a, [role="button"], [role="dialog"]')) return
      if (activationKey && audioEnabled) { event.preventDefault(); void speech.speakFromGesture(round.displayText, targetLang, speechRate) }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [audioEnabled, chooseCard, handleAnswer, inputMode, result, round, speechRate, targetLang, transitioning])

  if (lesson.error) return <LessonLoadError onRetry={lesson.retry} />
  if (loaded && !round && words.length > 0) return <MasteryComplete uiLang={uiLang} onReset={resetProgress} />
  if (!round) return <div className="flex flex-1 items-center justify-center text-[var(--muted)]">{t(uiLang, 'loading')}</div>

  const meaning = round.card.translations[nativeLang] ?? round.card.word

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto lg:h-auto">
      <section className="flex flex-1 flex-col p-1 sm:p-3 lg:p-4" style={{ background: 'var(--warm-gradient)' }}>
        <div className="flex h-full flex-col gap-2">
            <div className="flex flex-1 items-center justify-center py-1 sm:py-2">
              <div
                ref={cardRef}
                tabIndex={inputMode === 'speak' ? -1 : undefined}
                aria-keyshortcuts={inputMode === 'speak' ? 'Space Enter' : undefined}
                data-result={result ?? undefined}
                className={`relative flex w-full max-w-[26rem] flex-col items-center justify-center gap-2 rounded-[1.25rem] border p-2 text-center shadow-[var(--shadow-soft)] select-none touch-none sm:gap-3 sm:rounded-[2rem] sm:px-5 sm:py-8 ${
                  result === 'correct' ? 'border-[var(--success)] bg-[var(--mint-soft)]'
                    : result === 'wrong' ? 'border-[var(--error)] bg-[var(--error)]/10 ring-2 ring-[var(--error)] ring-inset'
                      : 'border-[var(--line-strong)]'
                } ${inputMode === 'keyboard' && !result ? 'cursor-grab active:cursor-grabbing' : ''}`}
                style={{
                  background: result ? undefined : 'var(--card-gradient)',
                  transform: inputMode === 'keyboard' ? `translateX(${swipe.dragX}px) rotate(${swipe.dragX * 0.08}deg)` : 'none',
                  transition: transitioning && result === 'correct' ? 'transform 0.35s ease-out, opacity 0.35s ease-out'
                    : result === 'wrong' && inputMode === 'keyboard' ? 'transform 0.19s cubic-bezier(0.28, 1.5, 0.55, 1)' : 'none',
                  opacity: transitioning && result === 'correct' && inputMode === 'keyboard' ? 0 : 1,
                }}
                onPointerDown={inputMode === 'keyboard' ? swipe.handlers.onPointerDown : undefined}
                onPointerMove={inputMode === 'keyboard' ? swipe.handlers.onPointerMove : undefined}
                onPointerUp={inputMode === 'keyboard' ? swipe.handlers.onPointerUp : undefined}
                onPointerCancel={inputMode === 'keyboard' ? swipe.handlers.onPointerCancel : undefined}
                onLostPointerCapture={inputMode === 'keyboard' ? swipe.handlers.onLostPointerCapture : undefined}
                onClickCapture={inputMode === 'keyboard' ? swipe.handlers.onClickCapture : undefined}
              >
                <div className="drop-shadow-sm"><WordIllustration emoji={round.card.emoji} illustration={round.card.illustration} /></div>
                <div className="card-text-answer text-sm font-semibold uppercase tracking-[0.14em] text-[var(--muted)]" style={cardTextStyle('answer', 0.875)}>{meaning}</div>
                <div className="flex max-w-full flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
                  <div className="card-text-prompt display-font min-w-0 max-w-full break-words leading-none text-[var(--ink)]" style={cardTextStyle('prompt', 2.4)}>{round.maskedText}</div>
                  {inputMode === 'speak' && <RecognizedSpeech transcript={voice.transcript} uiLang={uiLang} />}
                </div>
                {inputMode === 'keyboard' ? (
                  <div className="mt-1 grid w-full grid-cols-2 gap-2">
                    <button type="button" className="rounded-full border border-[var(--line)] bg-[var(--glass)] px-3 py-2 text-center transition hover:border-[var(--line-strong)] hover:bg-[var(--glass-hover)]"
                      onClick={() => handleAnswer('left')} disabled={!!result || transitioning}>
                      <span className="card-text-choices break-words font-semibold text-[var(--ink)]" style={cardTextStyle('choices', 0.875)}>← {round.leftOption}</span>
                    </button>
                    <button type="button" className="rounded-full border border-[var(--line)] bg-[var(--glass)] px-3 py-2 text-center transition hover:border-[var(--line-strong)] hover:bg-[var(--glass-hover)]"
                      onClick={() => handleAnswer('right')} disabled={!!result || transitioning}>
                      <span className="card-text-choices break-words font-semibold text-[var(--ink)]" style={cardTextStyle('choices', 0.875)}>{round.rightOption} →</span>
                    </button>
                  </div>
                ) : (
                  <SpeechControls voice={voice} uiLang={uiLang} audioEnabled={audioEnabled} micMode={micMode}
                    isSpeaking={isSpeaking} disabled={!!result || transitioning} listeningLabel={t(uiLang, 'sayMissingLetterNow')} />
                )}
                {result && !retrying && (
                  <div className="card-text-feedback mt-1 break-words font-semibold" style={cardTextStyle('feedback', 0.875)}>
                    {round.maskedText} → {round.displayText}
                  </div>
                )}
              </div>
            </div>
        </div>
      </section>
      {showSkipButton && (
        <div className="flex shrink-0 justify-center pb-2">
          <SkipButton uiLang={uiLang} onClick={() => chooseCard()} disabled={!!result || transitioning || words.length < 2} />
        </div>
      )}
    </div>
  )
}
