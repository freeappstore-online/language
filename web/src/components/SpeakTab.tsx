import { practiceRecencyWeight } from '../services/practiceRecency.ts'
import { useLessonContent } from '../hooks/useLessonContent.ts'
import { LessonLoadError } from './practice/LessonLoadError.tsx'
import { cardTextStyle, cardImageSize } from '../services/cardAppearance.ts'
import { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { Volume2 } from 'lucide-react'
import { speech } from '../services/speech.ts'
import { useVoiceCycle } from '../hooks/useVoiceCycle.ts'
import { useSwipeGesture } from '../hooks/useSwipeGesture.ts'
import { SpeechControls } from './practice/SpeechControls.tsx'
import { SkipButton } from './practice/SkipButton.tsx'
import { RecognizedSpeech } from './practice/RecognizedSpeech.tsx'
import { playSpeechFeedback } from '../services/speechFeedback.ts'
import { useSpeech } from '../useSpeech.ts'
import { reportSentenceScore } from '../services/cloud.ts'
import { t } from '../services/i18n.ts'
import { filterSentencesByLength, loadPracticeDeck, type SentenceLengthFilter } from '../services/practiceContent.ts'
import { SENTENCE_PASS_SCORE, loadSentenceStats, recordSentenceAttempt, type SentenceStatsMap } from '../services/sentenceStats.ts'
import type { FlashcardMicMode, PracticeInputMode } from '../services/settings.ts'
import { getTranslit } from '../services/translit.ts'
import { tokensMatch } from '../services/numberWords.ts'
import { isSpeechMatch, normalizeSpeech } from '../services/flashcardsVoice.ts'
import type { FlashCardRound, Sentence } from '../types.ts'
import type { CardAttemptLimit } from '../services/cardAttempts.ts'
import { useCardAttempts } from '../hooks/useCardAttempts.ts'
import { recordDailyTurn } from '../services/dailyStats.ts'
import { masteryScope, type MasteryThreshold } from '../services/mastery.ts'
import { useMastery } from '../hooks/useMastery.ts'
import { MasteryComplete } from './practice/MasteryComplete.tsx'
import { SentenceBuilder } from './practice/SentenceBuilder.tsx'
import { isSentenceTileOrderCorrect, sentenceTiles, type SentenceTile } from '../services/sentenceBuilder.ts'

function pickWeightedSentence(pool: Sentence[], stats: SentenceStatsMap, exclude?: Sentence): Sentence {
  const filtered = exclude ? pool.filter(s => s.id !== exclude.id) : pool
  if (filtered.length === 0) return pool[0]
  const now = Date.now()
  const weights = filtered.map(s => {
    const st = stats[s.id]
    if (!st) return 3
    const avgScore = st.attempts > 0 ? st.totalScore / st.attempts : 50
    return 1 + (100 - avgScore) / 25 + practiceRecencyWeight(st.lastSeen, now) + (st.attempts < 2 ? 1 : 0)
  })
  const total = weights.reduce((a, b) => a + b, 0)
  let r = Math.random() * total
  for (let i = 0; i < filtered.length; i++) { r -= weights[i]; if (r <= 0) return filtered[i] }
  return filtered[filtered.length - 1]
}

// --- Scoring ---
interface WordResult { expected: string; got: string; ok: boolean }
interface AttemptResult { score: number; words: WordResult[]; raw: string; terminal?: boolean }

function scoreAttempt(expected: string, attempt: string): AttemptResult {
  const expectedWords = normalizeSpeech(expected).split(' ').filter(Boolean)
  const attemptWords = normalizeSpeech(attempt).split(' ').filter(Boolean)
  const matched = isSpeechMatch(expected, attempt)

  const words = expectedWords.map((w, i) => ({
    expected: w,
    got: i < attemptWords.length ? attemptWords[i] : '',
    ok: matched || (i < attemptWords.length && tokensMatch(attemptWords[i], w)),
  }))

  const correct = words.filter(r => r.ok).length
  return { score: expectedWords.length > 0 ? Math.round((correct / expectedWords.length) * 100) : 0, words, raw: attempt }
}

export function SentencesTab({
  showSkipButton = true,
  nativeLang,
  targetLang,
  level,
  lengthFilter,
  inputMode,
  uiLang,
  initialItem,
  onLengthFilterChange,
  audioEnabled = true, micMode = 'auto', speechRate = 0.9, correctDelay = 400, wrongDelay = 1100, attemptLimit = 1, masteryThreshold = 2,
}: {
  audioEnabled?: boolean
  micMode?: FlashcardMicMode
  speechRate?: number
  correctDelay?: number
  wrongDelay?: number
  showSkipButton?: boolean
  attemptLimit?: CardAttemptLimit
  masteryThreshold?: MasteryThreshold
  nativeLang: string
  targetLang: string
  level: number
  lengthFilter: SentenceLengthFilter
  inputMode: PracticeInputMode
  uiLang: string
  initialItem?: string
  onLengthFilterChange: (filter: SentenceLengthFilter) => void
}) {
  const scope = masteryScope({ exercise: 'sentences', nativeLang, targetLang, inputMode })
  const { isMastered, recordSuccess, resetProgress, resetVersion } = useMastery(scope, masteryThreshold)
  const sp = useSpeech()
  const [storedSentence, setSentence] = useState<Sentence | null>(null)
  const [attempt, setAttempt] = useState<AttemptResult | null>(null)
  const [sentenceStats, setSentenceStats] = useState<SentenceStatsMap>(loadSentenceStats)
  const [transitioning, setTransitioning] = useState(false)
  const { shouldRetry, resetAttempts } = useCardAttempts(attemptLimit)
  const advanceTimer = useRef<number>(0)
  const sentenceStatsRef = useRef(sentenceStats)
  const [touchAttempt, setTouchAttempt] = useState(0)
  const answerPending = useRef(false)
  const cardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    sentenceStatsRef.current = sentenceStats
  }, [sentenceStats])

  const selectLoadedSentence = useCallback((s: Sentence[]) => {
    setSentence(null)
    const nextShort = filterSentencesByLength(s, 'short')
    const nextLong = filterSentencesByLength(s, 'long')
    if (lengthFilter === 'short' && nextShort.length === 0 && nextLong.length > 0) {
      onLengthFilterChange('long')
      return
    }
    if (lengthFilter === 'long' && nextLong.length === 0 && nextShort.length > 0) {
      onLengthFilterChange('short')
      return
    }
    const nextPool = lengthFilter === 'short' ? nextShort : nextLong
    const eligible = nextPool.filter(sentence => !isMastered(sentence.id))
    setSentence(eligible.length > 0 ? eligible.find(sentence => sentence.id === initialItem) ?? pickWeightedSentence(eligible, sentenceStatsRef.current) : null)
    setAttempt(null)
    setTransitioning(false)
    answerPending.current = false
    resetAttempts()
  }, [initialItem, isMastered, lengthFilter, onLengthFilterChange, resetAttempts])
  const context = JSON.stringify([scope, lengthFilter, initialItem, resetVersion, masteryThreshold])
  const lesson = useLessonContent(level, loadPracticeDeck, context, selectLoadedSentence)
  const allSentences = useMemo(() => lesson.data ?? [], [lesson.data])
  const sentence = lesson.data ? storedSentence : null
  const loaded = !!lesson.data
  useEffect(() => {
    window.clearTimeout(advanceTimer.current)
    speech.cancelListening()
    speech.stopSpeaking()
  }, [lesson.key])

  const shortSentences = useMemo(() => filterSentencesByLength(allSentences, 'short'), [allSentences])
  const longSentences = useMemo(() => filterSentencesByLength(allSentences, 'long'), [allSentences])
  const sentences = useMemo(
    () => (lengthFilter === 'short' ? shortSentences : longSentences),
    [lengthFilter, longSentences, shortSentences],
  )

  const targetText = sentence?.text[targetLang] ?? sentence?.text.en ?? ''
  const nativeText = sentence?.text[nativeLang] ?? sentence?.text.en ?? ''

  const playAudio = useCallback(() => {
    if (!targetText || !audioEnabled) return
    speech.cancelListening()
    void speech.speakFromGesture(targetText, targetLang, speechRate)
  }, [audioEnabled, speechRate, targetText, targetLang])

  const selectNextSentence = useCallback((exclude?: Sentence, statsOverride = sentenceStatsRef.current) => {
    if (sentences.length === 0) return
    speech.cancelListening()
    speech.stopSpeaking()
    const eligible = sentences.filter(sentence => !isMastered(sentence.id))
    setSentence(eligible.length ? pickWeightedSentence(eligible, statsOverride, exclude) : null)
    setAttempt(null)
    answerPending.current = false
    resetAttempts()
    setTransitioning(false)
  }, [isMastered, sentences, resetAttempts])

  const commitAttempt = useCallback((currentSentence: Sentence, result: AttemptResult) => {
    if (answerPending.current) return
    answerPending.current = true
    const retry = shouldRetry(result.score >= SENTENCE_PASS_SCORE)
    let nextSentenceStats = sentenceStatsRef.current
    if (!retry) {
      if (result.score >= SENTENCE_PASS_SCORE) recordSuccess(currentSentence.id)
      recordDailyTurn('sentences', result.score >= SENTENCE_PASS_SCORE)
      nextSentenceStats = recordSentenceAttempt(sentenceStatsRef.current, currentSentence.id, result.score)
      sentenceStatsRef.current = nextSentenceStats
      setSentenceStats(nextSentenceStats)
      void reportSentenceScore(currentSentence.id, result.score)
    }
    setAttempt({ ...result, terminal: !retry })

    window.clearTimeout(advanceTimer.current)
    advanceTimer.current = window.setTimeout(() => {
      if (retry) {
        answerPending.current = false
        setAttempt(null)
        setTouchAttempt(version => version + 1)
      } else selectNextSentence(currentSentence, nextSentenceStats)
    }, result.score >= SENTENCE_PASS_SCORE ? correctDelay : wrongDelay)
  }, [correctDelay, recordSuccess, selectNextSentence, shouldRetry, wrongDelay])

  const checkTiles = (selected: SentenceTile[]) => {
    if (!sentence || transitioning || answerPending.current) return
    const expected = sentenceTiles(targetText, targetLang)
    const correct = isSentenceTileOrderCorrect(expected, selected)
    if (audioEnabled) playSpeechFeedback(correct)
    commitAttempt(sentence, { score: correct ? 100 : 0, words: [], raw: selected.map(tile => tile.text).join(' ') })
    cardRef.current?.focus({ preventScroll: true })
  }

  const goNext = useCallback(() => {
    if (transitioning || sentences.length === 0 || attempt) return
    speech.cancelListening()
    speech.stopSpeaking()
    setTransitioning(true)
    window.clearTimeout(advanceTimer.current)
    advanceTimer.current = window.setTimeout(() => {
      selectNextSentence(sentence ?? undefined)
    }, 300)
  }, [attempt, selectNextSentence, sentence, sentences.length, transitioning])

  const swipe = useSwipeGesture({
    disabled: transitioning || !!attempt || inputMode !== 'keyboard',
    onSwipe: goNext,
  })
  const { resetDrag } = swipe
  useEffect(() => {
    if (!transitioning) resetDrag()
  }, [resetDrag, sentence, transitioning])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
      const target = e.target instanceof Element ? e.target : null
      if (target?.closest('input, textarea, select, [contenteditable], button, a, [role="button"], [role="dialog"]')) return
      const skipKey = inputMode === 'speak' ? e.key === ' ' || e.key === 'Enter'
        : e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Enter'
      if (skipKey) { e.preventDefault(); goNext() }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [goNext, inputMode])

  const voiceRound = useMemo<FlashCardRound | null>(() => sentence ? {
    card: { word: sentence.id, emoji: sentence.emoji, translations: { [targetLang]: targetText } },
    correctSide: 'left', leftOption: targetText, rightOption: '',
  } : null, [sentence, targetLang, targetText])

  const voice = useVoiceCycle({
    round: voiceRound, targetLang, nativeLang, audioEnabled, micMode, speechRate,
    exercise: 'pronunciation', expectedTarget: targetText, promptText: targetText,
    fastMatch: true, feedbackEnabled: false,
    active: inputMode === 'speak' && !attempt, transitioning,
    onAnswer: (_correct, text) => {
      if (!sentence) return
      const scored = scoreAttempt(targetText, text)
      if (audioEnabled) playSpeechFeedback(scored.score >= SENTENCE_PASS_SCORE)
      commitAttempt(sentence, scored)
    },
  })

  const replay = () => {
    if (inputMode === 'speak') {
      voice.replay()
      cardRef.current?.focus({ preventScroll: true })
    } else playAudio()
  }

  useEffect(() => {
    if (inputMode === 'speak' && sentence) cardRef.current?.focus({ preventScroll: true })
  }, [inputMode, sentence])

  useEffect(() => () => {
    window.clearTimeout(advanceTimer.current)
    speech.stopSpeaking()
    speech.cancelListening()
  }, [])

  if (lesson.error) return <LessonLoadError onRetry={lesson.retry} />
  if (!sentence && loaded && sentences.length > 0) return <MasteryComplete uiLang={uiLang} onReset={resetProgress} />
  if (!sentence) return <div className="flex flex-1 items-center justify-center text-[var(--muted)]">{t(uiLang, 'loading')}</div>
  const cardDragX = transitioning ? 300 : swipe.dragX
  const revealTarget = inputMode === 'speak' || !!attempt?.terminal

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 lg:h-auto">
        <>
          {/* Card */}
          <div className="flex min-h-0 flex-1 items-start justify-center overflow-y-auto py-2">
            <div ref={cardRef} tabIndex={-1}
              aria-keyshortcuts={inputMode === 'speak' ? 'Space Enter' : undefined}
              data-swipe-card
              data-result={attempt ? attempt.score >= SENTENCE_PASS_SCORE ? 'correct' : 'wrong' : undefined}
              className={`relative my-auto flex w-full max-w-md flex-col items-center gap-2.5 rounded-[1.5rem] border border-[var(--line-strong)] p-2 text-center shadow-[var(--shadow-soft)] select-none touch-pan-y sm:gap-3 sm:rounded-[2rem] sm:px-6 sm:py-8 ${attempt ? attempt.score >= SENTENCE_PASS_SCORE ? 'border-[var(--success)]! bg-[var(--mint-soft)]' : 'border-[var(--error)]! ring-2 ring-[var(--error)] ring-inset' : ''} ${inputMode === 'keyboard' ? 'cursor-grab active:cursor-grabbing' : ''}`}
              style={{
                background: attempt ? undefined : 'var(--card-gradient)',
                transform: inputMode === 'keyboard' ? `translateX(${cardDragX}px) rotate(${cardDragX * 0.05}deg)` : 'none',
                transition: transitioning ? 'transform 0.3s ease-out, opacity 0.3s ease-out' : 'none',
                opacity: transitioning && inputMode === 'keyboard' ? 0 : 1,
              }}
              onPointerDown={inputMode === 'keyboard' ? event => {
                if (!(event.target instanceof Element) || !event.target.closest('button, [data-sentence-builder]')) swipe.handlers.onPointerDown(event)
              } : undefined}
              onPointerMove={inputMode === 'keyboard' ? swipe.handlers.onPointerMove : undefined}
              onPointerUp={inputMode === 'keyboard' ? swipe.handlers.onPointerUp : undefined}
              onPointerCancel={inputMode === 'keyboard' ? swipe.handlers.onPointerCancel : undefined}
              onLostPointerCapture={inputMode === 'keyboard' ? swipe.handlers.onLostPointerCapture : undefined}
              onClickCapture={inputMode === 'keyboard' ? event => {
                if (!(event.target instanceof Element) || !event.target.closest('[data-sentence-builder]')) swipe.handlers.onClickCapture(event)
              } : undefined}
              onClick={inputMode === 'speak' ? replay : undefined}
            >
              <div className="drop-shadow-sm" style={{ fontSize: cardImageSize(3) }}>{sentence.emoji}</div>
              {inputMode === 'keyboard' && <div className="card-text-prompt display-font w-full break-words leading-snug text-[var(--ink)]" dir="auto" lang={nativeLang} style={cardTextStyle('prompt', 1.5)}>{nativeText}</div>}
              {revealTarget && <>
                <div className="flex max-w-full flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
                  <button type="button" dir="auto" lang={targetLang} className={`${inputMode === 'speak' ? 'card-text-prompt' : 'card-text-answer'} display-font min-w-0 break-words leading-snug text-[var(--ink)]`} style={cardTextStyle('prompt', 1.5)} onClick={event => { event.stopPropagation(); replay() }}>{targetText}</button>
                  {inputMode === 'speak' && <RecognizedSpeech transcript={voice.transcript} uiLang={uiLang} />}
                </div>
                {getTranslit(targetText, targetLang) && <div className="card-text-reading italic text-[var(--muted)]" style={cardTextStyle('reading', 1)}>{getTranslit(targetText, targetLang)}</div>}
              </>}
              {inputMode === 'speak' && <div className="card-text-answer text-sm text-[var(--muted)]" dir="auto" lang={nativeLang} style={cardTextStyle('answer', 0.875)}>{nativeText}</div>}
              {inputMode === 'keyboard' && <SentenceBuilder key={JSON.stringify([lesson.key, sentence.id, targetText, touchAttempt])}
                text={targetText} targetLang={targetLang} uiLang={uiLang} disabled={!!attempt || transitioning}
                feedback={attempt ? attempt.terminal ? attempt.score === 100 ? 'correct' : 'wrong' : 'retry' : null}
                onCheck={checkTiles} />}

              {inputMode === 'speak' && (
                <SpeechControls voice={voice} uiLang={uiLang} audioEnabled={audioEnabled} micMode={micMode}
                  isSpeaking={sp.isSpeaking} disabled={!!attempt || transitioning}
                  onReplay={() => cardRef.current?.focus({ preventScroll: true })}
                  promptLabel={t(uiLang, 'hearSentence')} listeningLabel={t(uiLang, 'sayItBack')} />
              )}

              {/* Scored result */}
              {attempt && inputMode === 'speak' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap justify-center gap-1">
                    {attempt.words.map((w, i) => (
                      <div key={i} className="flex flex-col items-center gap-0.5">
                        <span className="card-text-feedback rounded px-1.5 py-0.5 text-sm font-medium" style={{ ...cardTextStyle('feedback', 0.875), color: w.ok ? 'var(--success)' : 'var(--error)', background: w.ok ? 'rgba(45,144,119,0.1)' : 'rgba(199,79,67,0.1)' }}>
                          {w.expected}
                        </span>
                        {!w.ok && w.got && (
                          <span className="card-text-feedback text-[0.6rem] text-[var(--error)]" style={cardTextStyle('feedback', 0.6)}>{w.got}</span>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="card-text-feedback font-semibold" style={{ ...cardTextStyle('feedback', 1), color: attempt.score >= 70 ? 'var(--success)' : attempt.score >= 40 ? 'var(--warning)' : 'var(--error)' }}>{attempt.score}%</div>
                </div>
              )}
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center justify-center gap-3 py-1">
            {inputMode === 'keyboard' && revealTarget && <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--glass)] text-[var(--muted)]" onClick={playAudio} disabled={sp.isSpeaking || !audioEnabled} aria-label={t(uiLang, 'speaker')}>
              <Volume2 className="h-5 w-5" strokeWidth={2} />
            </button>}
            {showSkipButton && <SkipButton uiLang={uiLang} onClick={goNext} disabled={transitioning || !!attempt} />}
          </div>
        </>
    </div>
  )
}

