import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, Volume2 } from 'lucide-react'
import { useVoiceCycle } from '../hooks/useVoiceCycle.ts'
import { useSwipeGesture } from '../hooks/useSwipeGesture.ts'
import { useCardAudio } from '../hooks/useCardAudio.ts'
import { cardTextStyle, cardImageSize } from '../services/cardAppearance.ts'
import { speech } from '../services/speech.ts'
import { useSpeech } from '../useSpeech.ts'
import { t } from '../services/i18n.ts'
import { loadPracticeDeck } from '../services/practiceContent.ts'
import { createClozeRound, type ClozeRound } from '../services/cloze.ts'
import { loadClozeStats, recordClozeAttempt, CLOZE_PASS_SCORE, type ClozeStatsMap } from '../services/clozeStats.ts'
import { SentenceStatsPanel } from './practice/SentenceStatsPanel.tsx'
import { RecognizedSpeech } from './practice/RecognizedSpeech.tsx'
import { SpeechControls } from './practice/SpeechControls.tsx'
import type { FlashcardMicMode, PracticeInputMode } from '../services/settings.ts'
import type { FlashCardRound, Sentence } from '../types.ts'

type SwipeResult = 'correct' | 'wrong' | null

function pickWeightedSentence(pool: Sentence[], stats: ClozeStatsMap, exclude?: Sentence): Sentence {
  const filtered = exclude ? pool.filter((sentence) => sentence.id !== exclude.id) : pool
  if (filtered.length === 0) return pool[0]
  const now = Date.now()
  const weights = filtered.map((sentence) => {
    const stat = stats[sentence.id]
    if (!stat) return 3
    const avgScore = stat.attempts > 0 ? stat.totalScore / stat.attempts : 50
    const hoursSince = (now - stat.lastSeen) / 3600000
    return 1 + (100 - avgScore) / 25 + Math.min(hoursSince / 24, 2) + (stat.attempts < 2 ? 1 : 0)
  })
  const total = weights.reduce((sum, value) => sum + value, 0)
  let random = Math.random() * total
  for (let index = 0; index < filtered.length; index += 1) {
    random -= weights[index]
    if (random <= 0) return filtered[index]
  }
  return filtered[filtered.length - 1]
}


export function ClozeTab({
  nativeLang, targetLang, level, levelLabel, inputMode, uiLang, showStats, onShowStatsChange,
  audioEnabled = true, micMode = 'auto', speechRate = 0.9, correctDelay = 400, wrongDelay = 1100,
}: {
  nativeLang: string
  targetLang: string
  level: number
  levelLabel: string
  inputMode: PracticeInputMode
  uiLang: string
  showStats: boolean
  onShowStatsChange: (show: boolean) => void
  audioEnabled?: boolean
  micMode?: FlashcardMicMode
  speechRate?: number
  correctDelay?: number
  wrongDelay?: number
}) {
  const { isSpeaking } = useSpeech()
  const [sentences, setSentences] = useState<Sentence[]>([])
  const [round, setRound] = useState<ClozeRound | null>(null)
  const [stats, setStats] = useState<ClozeStatsMap>(loadClozeStats)
  const [result, setResult] = useState<SwipeResult>(null)
  const [transitioning, setTransitioning] = useState(false)
  const advanceTimer = useRef<number>(0)
  const statsRef = useRef(stats)
  const settled = useRef(false)
  const cardRef = useRef<HTMLDivElement>(null)

  const selectNextRound = useCallback((exclude?: Sentence, nextStats = statsRef.current, prePickedSentence?: Sentence) => {
    if (sentences.length === 0) return
    window.clearTimeout(advanceTimer.current)
    const pickedSentence = prePickedSentence ?? pickWeightedSentence(sentences, nextStats, exclude)
    setRound(createClozeRound({ sentences, targetLang, exclude, prePickedSentence: pickedSentence }))
    settled.current = false
    setResult(null)
    setTransitioning(false)
  }, [sentences, targetLang])

  useEffect(() => {
    let cancelled = false
    window.clearTimeout(advanceTimer.current)
    loadPracticeDeck(level).then(loadedSentences => {
      if (cancelled) return
      setSentences(loadedSentences)
      const pickedSentence = pickWeightedSentence(loadedSentences, statsRef.current)
      setRound(createClozeRound({ sentences: loadedSentences, targetLang, prePickedSentence: pickedSentence }))
      settled.current = false
      setResult(null)
      setTransitioning(false)
    })
    return () => { cancelled = true }
  }, [level, targetLang])

  const commitAnswer = useCallback((correct: boolean) => {
    if (!round || settled.current) return
    settled.current = true
    const nextStats = recordClozeAttempt(statsRef.current, round.sentence.id, correct ? 100 : 0)
    statsRef.current = nextStats
    setStats(nextStats)
    setResult(correct ? 'correct' : 'wrong')
    setTransitioning(true)
    window.clearTimeout(advanceTimer.current)
    advanceTimer.current = window.setTimeout(() => {
      selectNextRound(round.sentence, nextStats)
    }, correct ? correctDelay : wrongDelay)
  }, [correctDelay, round, selectNextRound, wrongDelay])

  const voiceRound = useMemo<FlashCardRound | null>(() => round ? {
    card: { word: round.sentence.id, emoji: round.sentence.emoji, translations: { [targetLang]: round.missingWord } },
    correctSide: round.correctSide, leftOption: round.leftOption, rightOption: round.rightOption,
  } : null, [round, targetLang])
  const voice = useVoiceCycle({
    round: voiceRound, targetLang, nativeLang, audioEnabled, micMode, exercise: 'pronunciation',
    speechRate, promptText: round?.fullText, expectedTarget: round?.missingWord, fastMatch: true,
    active: inputMode === 'speak' && !showStats && result === null,
    transitioning, onAnswer: commitAnswer,
  })

  const playAudio = useCallback(() => {
    if (!round || !audioEnabled || settled.current) return
    if (inputMode === 'speak') voice.replay()
    else void speech.speak(round.fullText, targetLang, speechRate)
  }, [audioEnabled, inputMode, round, speechRate, targetLang, voice])

  const handleAnswer = useCallback((side: 'left' | 'right') => {
    if (!round || settled.current) return
    commitAnswer(side === round.correctSide)
  }, [commitAnswer, round])
  const swipe = useSwipeGesture({
    disabled: inputMode !== 'keyboard' || transitioning || result !== null || showStats,
    onSwipe: handleAnswer, onTap: playAudio,
  })
  const { resetDrag } = swipe
  useEffect(() => {
    if (!transitioning) resetDrag()
  }, [resetDrag, round, transitioning])
  useCardAudio(round?.fullText ?? '', targetLang, audioEnabled && inputMode === 'keyboard' && !showStats, transitioning, {
    promptId: round?.sentence.id, rate: speechRate,
  })

  const skip = useCallback(() => {
    if (!round || settled.current) return
    speech.cancelListening()
    speech.stopSpeaking()
    selectNextRound(round.sentence)
  }, [round, selectNextRound])
  const focusSentence = useCallback((sentence: Sentence) => {
    speech.cancelListening()
    speech.stopSpeaking()
    selectNextRound(undefined, statsRef.current, sentence)
    onShowStatsChange(false)
  }, [onShowStatsChange, selectNextRound])

  useEffect(() => {
    if (showStats) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (settled.current || !round || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('input, textarea, select, [contenteditable]')) return
      const activation = event.key === 'Enter' || event.key === ' '
      if (inputMode === 'speak') {
        if (!activation || target?.closest('button, a, [role="button"], [role="dialog"]')) return
        event.preventDefault()
        if (!event.repeat) skip()
        return
      }
      if (event.key === 'ArrowLeft') { event.preventDefault(); handleAnswer('left') }
      if (event.key === 'ArrowRight') { event.preventDefault(); handleAnswer('right') }
      if (event.key === 'ArrowUp' && audioEnabled) { event.preventDefault(); void speech.speak(round.leftOption, targetLang, speechRate) }
      if (event.key === 'ArrowDown' && audioEnabled) { event.preventDefault(); void speech.speak(round.rightOption, targetLang, speechRate) }
      if (activation && !target?.closest('button, a')) { event.preventDefault(); playAudio() }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [audioEnabled, handleAnswer, inputMode, playAudio, round, showStats, skip, speechRate, targetLang])

  useEffect(() => {
    if (inputMode === 'speak' && round && !showStats) cardRef.current?.focus({ preventScroll: true })
  }, [inputMode, round, showStats])
  useEffect(() => () => {
    window.clearTimeout(advanceTimer.current)
    speech.stopSpeaking()
    speech.cancelListening()
  }, [])

  if (!round) return <div className="flex flex-1 items-center justify-center text-[var(--muted)]">{t(uiLang, 'loading')}</div>
  const nativeText = round.sentence.text[nativeLang] ?? round.sentence.text.en ?? ''
  const cardDragX = result === 'correct' ? (round.correctSide === 'left' ? -320 : 320) : result === 'wrong' ? 0 : swipe.dragX

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto lg:h-auto">
      {showStats ? (
        <SentenceStatsPanel sentences={sentences} stats={stats} targetLang={targetLang} nativeLang={nativeLang}
          onPracticeSentence={focusSentence} level={level} levelLabel={levelLabel} uiLang={uiLang} passScore={CLOZE_PASS_SCORE} />
      ) : (
        <>
          <div className="flex flex-1 shrink-0 items-center justify-center py-2">
            <div ref={cardRef} tabIndex={inputMode === 'speak' ? -1 : undefined}
              aria-keyshortcuts={inputMode === 'speak' ? 'Space Enter' : undefined} data-result={result ?? undefined}
              className={`relative flex w-full max-w-2xl flex-col items-center gap-2.5 rounded-[1.5rem] border px-4 py-4 text-center shadow-[var(--shadow-soft)] select-none touch-none sm:gap-3 sm:rounded-[2rem] sm:px-6 sm:py-8 ${
                result === 'correct' ? 'border-[var(--success)] bg-[var(--mint-soft)]'
                  : result === 'wrong' ? 'border-[var(--error)] bg-[var(--error)]/10 ring-2 ring-[var(--error)] ring-inset'
                    : 'border-[var(--line-strong)]'
              } ${inputMode === 'keyboard' && !result ? 'cursor-grab active:cursor-grabbing' : ''}`}
              style={{
                background: result ? undefined : 'var(--card-gradient)',
                transform: inputMode === 'keyboard' ? `translateX(${cardDragX}px) rotate(${cardDragX * 0.05}deg)` : 'none',
                transition: transitioning && result === 'correct' && inputMode === 'keyboard'
                  ? 'transform 0.3s ease-out, opacity 0.3s ease-out'
                  : result === 'wrong' && inputMode === 'keyboard' ? 'transform 0.19s cubic-bezier(0.28, 1.5, 0.55, 1)' : 'none',
                opacity: transitioning && result === 'correct' && inputMode === 'keyboard' ? 0 : 1,
              }}
              onPointerDown={swipe.handlers.onPointerDown} onPointerMove={swipe.handlers.onPointerMove} onPointerUp={swipe.handlers.onPointerUp}>
              <div className="drop-shadow-sm" style={{ fontSize: cardImageSize(3) }}>{round.sentence.emoji}</div>
              <div className="flex max-w-full flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
                <button type="button" className="card-text-prompt display-font min-w-0 break-words leading-snug text-[var(--ink)]"
                  style={cardTextStyle('prompt', 1.5)} onPointerDown={event => event.stopPropagation()}
                  onClick={event => { event.stopPropagation(); playAudio() }}>
                  {round.maskedText}
                </button>
                {inputMode === 'speak' && <RecognizedSpeech transcript={voice.transcript} uiLang={uiLang} />}
              </div>
              <div className="card-text-answer text-sm text-[var(--muted)]" style={cardTextStyle('answer', 0.875)}>{nativeText}</div>
              {inputMode === 'keyboard' && (
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  {(['left', 'right'] as const).map(side => (
                    <button key={side} type="button"
                      className="card-text-answer rounded-full border border-[var(--line)] bg-[var(--glass)] px-3 py-2 text-sm font-semibold text-[var(--ink)] transition hover:border-[var(--line-strong)] hover:bg-[var(--glass-hover)]"
                      style={cardTextStyle('answer', 0.875)} onPointerDown={event => event.stopPropagation()}
                      onClick={() => handleAnswer(side)} disabled={transitioning}>
                      {side === 'left' ? `← ${round.leftOption}` : `${round.rightOption} →`}
                    </button>
                  ))}
                </div>
              )}
              {result !== null && (
                <div className="space-y-2">
                  <div className="card-text-feedback font-semibold" style={{ ...cardTextStyle('feedback', 0.875), color: result === 'correct' ? 'var(--success)' : 'var(--error)' }}>{round.missingWord}</div>
                  <div className="card-text-feedback text-[var(--muted)]" style={cardTextStyle('feedback', 0.75)}>{round.fullText}</div>
                </div>
              )}
              {inputMode === 'speak' && (
                <SpeechControls voice={voice} uiLang={uiLang} audioEnabled={audioEnabled} micMode={micMode}
                  isSpeaking={isSpeaking} disabled={transitioning} promptLabel={t(uiLang, 'playingClozePrompt')}
                  listeningLabel={t(uiLang, 'sayMissingWordNow')} />
              )}
            </div>
          </div>
          <div className="flex items-center justify-center gap-3 py-2">
            {inputMode === 'keyboard' && audioEnabled && (
              <button type="button" className="grid size-11 place-items-center rounded-full border border-[var(--line)] bg-[var(--glass)] text-[var(--muted)]"
                onClick={playAudio} disabled={transitioning} aria-label={t(uiLang, 'speaker')}>
                <Volume2 className="size-5" aria-hidden="true" />
              </button>
            )}
            <button type="button" className="grid size-11 place-items-center rounded-full border border-[var(--line)] bg-[var(--glass)] text-[var(--muted)]"
              onClick={skip} disabled={transitioning} aria-label={t(uiLang, 'nextCard')}>
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </div>
  )
}
