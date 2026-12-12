import { useLessonContent } from './useLessonContent.ts'
import { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { getFlashCardRound, getCardDisplay, loadLevel } from '../services/vocabulary.ts'
import { loadScores, recordAnswer, loadWordStats, recordWordAnswer, pickWeightedCard, type WordStatsMap } from '../services/scores.ts'
import { reportCardScore } from '../services/cloud.ts'
import type { FlashCard, FlashCardRound } from '../types.ts'
import { useCardAttempts } from './useCardAttempts.ts'
import type { CardAttemptLimit } from '../services/cardAttempts.ts'
import { recordDailyTurn } from '../services/dailyStats.ts'
import { useMastery } from './useMastery.ts'
import { masteryScope, type MasteryThreshold } from '../services/mastery.ts'
import type { PracticeInputMode, FlashcardSpeechExercise } from '../services/settings.ts'
import { wordMasteryKey } from '../services/wordMasteryKey.ts'

export type AnswerResult = 'correct' | 'wrong' | null
export interface Feedback { nativeWord: string; correctAnswer: string; correct: boolean }

interface UseCardRoundOptions {
  initialItem?: string
  level: number
  nativeLang: string
  targetLang: string
  correctDelay?: number
  wrongDelay?: number
  attemptLimit?: CardAttemptLimit
  masteryThreshold?: MasteryThreshold
  inputMode?: PracticeInputMode
  speechExercise?: FlashcardSpeechExercise
  onTransitionStart?: (correct: boolean, side: 'left' | 'right') => void
}

export function useCardRound({ initialItem, level, nativeLang, targetLang, correctDelay = 400, wrongDelay = 1100, attemptLimit = 1, masteryThreshold = 2, inputMode = 'keyboard', speechExercise = 'pronunciation', onTransitionStart }: UseCardRoundOptions) {
  const scope = masteryScope({ exercise: 'words', nativeLang, targetLang, inputMode, variant: inputMode === 'speak' ? speechExercise : '' })
  const { getCount, isMastered, recordSuccess, resetProgress, resetVersion } = useMastery(scope, masteryThreshold)
  const [storedRound, setRound] = useState<FlashCardRound | null>(null)
  const [initialScores] = useState(loadScores)
  const scoresRef = useRef(initialScores)
  const [wordStats, setWordStats] = useState<WordStatsMap>(loadWordStats)
  const [result, setResult] = useState<AnswerResult>(null)
  const [transitioning, setTransitioning] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const settled = useRef(false)
  const { shouldRetry, resetAttempts } = useCardAttempts(attemptLimit)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const feedbackTimer = useRef<number>(0)
  const advanceTimers = useRef<number[]>([])
  const wordStatsRef = useRef(wordStats)

  useEffect(() => { wordStatsRef.current = wordStats }, [wordStats])

  const createRound = useCallback((card: FlashCard, pool: FlashCard[]) => {
    // Speech grades the recognized answer directly and needs no distractor.
    if (inputMode === 'speak') return {
      card, correctSide: 'left' as const,
      leftOption: card.translations[nativeLang] ?? card.word, rightOption: '',
    }
    return getFlashCardRound(nativeLang, targetLang, pool, undefined, card)
  }, [inputMode, nativeLang, targetLang])

  const selectLoadedRound = useCallback((w: FlashCard[]) => {
    const eligible = w.filter(card => !isMastered(wordMasteryKey(card, nativeLang, targetLang)))
    const card = eligible.find(card => card.word === initialItem) ?? (eligible.length ? pickWeightedCard(eligible, wordStatsRef.current) : undefined)
    setRound(card ? createRound(card, w) : null)
    setResult(null)
    setRetrying(false)
    settled.current = false
    resetAttempts()
    setTransitioning(false)
    setFeedback(null)
  }, [createRound, initialItem, isMastered, nativeLang, targetLang, resetAttempts])
  const context = JSON.stringify([scope, initialItem, resetVersion, masteryThreshold])
  const lesson = useLessonContent(level, loadLevel, context, selectLoadedRound)
  const words = useMemo(() => lesson.data ?? [], [lesson.data])
  const round = lesson.data ? storedRound : null
  const loaded = !!lesson.data

  useEffect(() => {
    advanceTimers.current.forEach(t => window.clearTimeout(t))
    window.clearTimeout(feedbackTimer.current)
  }, [lesson.key])

  // Cleanup all timers on unmount
  useEffect(() => () => {
    advanceTimers.current.forEach(t => window.clearTimeout(t))
    window.clearTimeout(feedbackTimer.current)
  }, [])

  const advanceToNext = useCallback((excludeCard?: FlashCard, statsOverride?: WordStatsMap) => {
    const stats = statsOverride ?? wordStatsRef.current
    const eligible = words.filter(card => !isMastered(wordMasteryKey(card, nativeLang, targetLang)))
    const nextCard = eligible.length ? pickWeightedCard(eligible, stats, excludeCard) : undefined
    setResult(null)
    setRetrying(false)
    settled.current = false
    resetAttempts()
    setRound(nextCard ? createRound(nextCard, words) : null)
    setTransitioning(false)
  }, [createRound, isMastered, nativeLang, targetLang, words, resetAttempts])

  const skip = useCallback(() => {
    if (result || transitioning || !round || words.length < 2) return
    window.clearTimeout(feedbackTimer.current)
    setFeedback(null)
    advanceToNext(round.card)
  }, [advanceToNext, result, round, transitioning, words.length])

  const answer = useCallback((side: 'left' | 'right') => {
    if (settled.current || result || transitioning || !round || words.length === 0) return false
    settled.current = true
    const correct = side === round.correctSide
    const retry = shouldRetry(correct)
    const correctAnswer = round.correctSide === 'left' ? round.leftOption : round.rightOption
    const cardDisplay = getCardDisplay(round.card, targetLang)
    let nextWordStats = wordStatsRef.current

    setResult(correct ? 'correct' : 'wrong')
    setRetrying(retry)
    setFeedback(retry ? null : { nativeWord: cardDisplay.text, correctAnswer, correct })
    if (!retry) {
      recordDailyTurn('flashcards', correct)
      if (correct) recordSuccess(wordMasteryKey(round.card, nativeLang, targetLang))
      scoresRef.current = recordAnswer(scoresRef.current, correct)
      nextWordStats = recordWordAnswer(wordStatsRef.current, round.card.word, correct)
      wordStatsRef.current = nextWordStats
      setWordStats(nextWordStats)
      void reportCardScore(round.card.word, correct)
    }

    onTransitionStart?.(correct, side)

    advanceTimers.current.forEach(t => window.clearTimeout(t))
    advanceTimers.current = []

    if (correct) {
      setTransitioning(true)
      advanceTimers.current.push(window.setTimeout(() => {
        advanceToNext(round.card, nextWordStats)
      }, correctDelay))
    } else if (retry) {
      advanceTimers.current.push(window.setTimeout(() => {
        settled.current = false
        setResult(null)
        setRetrying(false)
      }, wrongDelay))
    } else {
      const wrongShowDelay = Math.max(wrongDelay - 300, 200)
      advanceTimers.current.push(window.setTimeout(() => setTransitioning(true), wrongShowDelay))
      advanceTimers.current.push(window.setTimeout(() => {
        advanceToNext(round.card, nextWordStats)
      }, wrongDelay))
    }

    window.clearTimeout(feedbackTimer.current)
    feedbackTimer.current = window.setTimeout(() => setFeedback(null), 3500)

    return correct
  }, [advanceToNext, correctDelay, nativeLang, onTransitionStart, recordSuccess, result, round, shouldRetry, targetLang, transitioning, words, wrongDelay])

  const focusCard = useCallback((card: FlashCard) => {
    if (isMastered(wordMasteryKey(card, nativeLang, targetLang))) return
    advanceTimers.current.forEach(t => window.clearTimeout(t))
    advanceTimers.current = []
    window.clearTimeout(feedbackTimer.current)
    setResult(null)
    setRetrying(false)
    settled.current = false
    resetAttempts()
    setFeedback(null)
    setTransitioning(false)
    setRound(createRound(card, words))
  }, [createRound, isMastered, nativeLang, targetLang, words, resetAttempts])

  const display = useMemo(() => round ? getCardDisplay(round.card, targetLang) : null, [round, targetLang])
  const correctAnswer = round ? (round.card.translations[nativeLang] ?? round.card.word) : ''
  const completed = loaded && !round && words.length > 0
    && words.every(card => isMastered(wordMasteryKey(card, nativeLang, targetLang)))

  return {
    words,
    loadError: lesson.error,
    retryLoad: lesson.retry,
    completed,
    choicesUnavailable: loaded && !round && !completed,
    resetMastery: resetProgress,
    round,
    result,
    transitioning,
    retrying,
    feedback,
    wordStats,
    display,
    masteryCount: round ? getCount(wordMasteryKey(round.card, nativeLang, targetLang)) : 0,
    correctAnswer,
    answer,
    skip,
    focusCard,
  }
}
