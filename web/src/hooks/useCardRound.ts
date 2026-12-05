import { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { getFlashCardRound, getCardDisplay, loadLevel, getLoadedWords } from '../services/vocabulary.ts'
import { loadScores, recordAnswer, loadWordStats, recordWordAnswer, pickWeightedCard, type WordStatsMap } from '../services/scores.ts'
import { reportCardScore } from '../services/cloud.ts'
import type { FlashCard, FlashCardRound } from '../types.ts'
import { useCardAttempts } from './useCardAttempts.ts'
import type { CardAttemptLimit } from '../services/cardAttempts.ts'
import { recordDailyTurn } from '../services/dailyStats.ts'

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
  onTransitionStart?: (correct: boolean, side: 'left' | 'right') => void
}

export function useCardRound({ initialItem, level, nativeLang, targetLang, correctDelay = 400, wrongDelay = 1100, attemptLimit = 1, onTransitionStart }: UseCardRoundOptions) {
  const [words, setWords] = useState<FlashCard[]>(getLoadedWords(level))
  const [round, setRound] = useState<FlashCardRound | null>(null)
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

  // Load words when level changes
  useEffect(() => {
    let cancelled = false
    advanceTimers.current.forEach(t => window.clearTimeout(t))
    loadLevel(level).then((w) => {
      if (cancelled) return
      setWords(w)
      const card = w.find(card => card.word === initialItem) ?? pickWeightedCard(w, wordStatsRef.current)
      setRound(getFlashCardRound(nativeLang, targetLang, w, undefined, card))
      setResult(null)
      setRetrying(false)
      settled.current = false
      resetAttempts()
      setTransitioning(false)
    })
    return () => { cancelled = true }
  }, [initialItem, level, nativeLang, targetLang, resetAttempts])

  // Cleanup all timers on unmount
  useEffect(() => () => {
    advanceTimers.current.forEach(t => window.clearTimeout(t))
    window.clearTimeout(feedbackTimer.current)
  }, [])

  const advanceToNext = useCallback((excludeCard?: FlashCard, statsOverride?: WordStatsMap) => {
    const stats = statsOverride ?? wordStatsRef.current
    const nextCard = pickWeightedCard(words, stats, excludeCard)
    setResult(null)
    setRetrying(false)
    settled.current = false
    resetAttempts()
    setRound(getFlashCardRound(nativeLang, targetLang, words, excludeCard, nextCard))
    setTransitioning(false)
  }, [nativeLang, targetLang, words, resetAttempts])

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
  }, [advanceToNext, correctDelay, onTransitionStart, result, round, shouldRetry, targetLang, transitioning, words, wrongDelay])

  const focusCard = useCallback((card: FlashCard) => {
    advanceTimers.current.forEach(t => window.clearTimeout(t))
    advanceTimers.current = []
    window.clearTimeout(feedbackTimer.current)
    setResult(null)
    setRetrying(false)
    settled.current = false
    resetAttempts()
    setFeedback(null)
    setTransitioning(false)
    setRound(getFlashCardRound(nativeLang, targetLang, words, undefined, card))
  }, [nativeLang, targetLang, words, resetAttempts])

  const display = useMemo(() => round ? getCardDisplay(round.card, targetLang) : null, [round, targetLang])
  const correctAnswer = round ? (round.card.translations[nativeLang] ?? round.card.word) : ''

  return {
    words,
    round,
    result,
    transitioning,
    retrying,
    feedback,
    wordStats,
    display,
    correctAnswer,
    answer,
    skip,
    focusCard,
  }
}
