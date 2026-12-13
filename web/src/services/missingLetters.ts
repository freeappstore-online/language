import type { FlashCard } from '../types.ts'
import { getCardDisplay } from './vocabulary.ts'
import { scriptOf } from './script.ts'

export interface MissingLetterRound {
  card: FlashCard
  displayText: string
  maskedText: string
  missingLetter: string
  correctSide: 'left' | 'right'
  leftOption: string
  rightOption: string
}

function segmentWord(text: string) {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    return Array.from(segmenter.segment(text), (part) => part.segment)
  }
  return Array.from(text)
}

function isGuessableSegment(segment: string) {
  return /[\p{L}\p{N}]/u.test(segment)
}

function uniqueSegments(segments: string[]) {
  const seen = new Set<string>()
  return segments.filter((segment) => {
    if (!segment) return false
    if (seen.has(segment)) return false
    seen.add(segment)
    return true
  })
}

function getGuessableSegments(text: string) {
  return segmentWord(text).filter(isGuessableSegment)
}

function isSuitableCard(card: FlashCard, targetLang: string) {
  const displayText = getCardDisplay(card, targetLang).text
  return getGuessableSegments(displayText).length > 0
}

function pickCard(words: FlashCard[], targetLang: string, prePickedCard?: FlashCard, exclude?: FlashCard) {
  const suitableWords = words.filter((card) => card.word !== exclude?.word && isSuitableCard(card, targetLang))
  if (prePickedCard && isSuitableCard(prePickedCard, targetLang)) return prePickedCard
  if (suitableWords.length === 0) return words[0]
  return suitableWords[Math.floor(Math.random() * suitableWords.length)]
}

function pickMaskIndex(segments: string[]) {
  const guessableIndices = segments
    .map((segment, index) => ({ segment, index }))
    .filter(({ segment }) => isGuessableSegment(segment))
    .map(({ index }) => index)

  const preferred = guessableIndices.filter((index) => index > 0 && index < segments.length - 1)
  const pool = preferred.length > 0 ? preferred : guessableIndices
  return pool[Math.floor(Math.random() * pool.length)] ?? 0
}

function pickDistractor(targetSegments: string[], allSegments: string[], correctSegment: string) {
  // The same letter in another case is not a spelling choice.
  const isDistractor = (segment: string) => isGuessableSegment(segment) && segment.toLowerCase() !== correctSegment.toLowerCase()
  const sameWordCandidates = uniqueSegments(targetSegments.filter(isDistractor))
  if (sameWordCandidates.length > 0) {
    return sameWordCandidates[Math.floor(Math.random() * sameWordCandidates.length)]
  }

  const targetBucket = scriptOf(correctSegment)
  const poolCandidates = uniqueSegments(allSegments.filter(isDistractor))
  const sameBucketCandidates = poolCandidates.filter((segment) => scriptOf(segment) === targetBucket)
  const fallbackPool = sameBucketCandidates.length > 0 ? sameBucketCandidates : poolCandidates
  return fallbackPool[Math.floor(Math.random() * fallbackPool.length)] ?? '?'
}

export function createMissingLetterRound({
  words,
  targetLang,
  exclude,
  prePickedCard,
}: {
  words: FlashCard[]
  targetLang: string
  exclude?: FlashCard
  prePickedCard?: FlashCard
}): MissingLetterRound {
  if (words.length === 0) {
    return {
      card: { word: '', emoji: '', translations: {} },
      displayText: '',
      maskedText: '',
      missingLetter: '',
      correctSide: 'left',
      leftOption: '',
      rightOption: '',
    }
  }

  const card = pickCard(words, targetLang, prePickedCard, exclude)
  const displayText = getCardDisplay(card, targetLang).text
  const targetSegments = segmentWord(displayText)
  const maskIndex = pickMaskIndex(targetSegments)
  const missingLetter = targetSegments[maskIndex] ?? ''
  const allSegments = words.flatMap((entry) => segmentWord(getCardDisplay(entry, targetLang).text))
  const distractor = pickDistractor(targetSegments, allSegments, missingLetter)
  const maskedSegments = [...targetSegments]
  maskedSegments[maskIndex] = '▢'
  const correctSide = Math.random() < 0.5 ? 'left' : 'right'

  return {
    card,
    displayText,
    maskedText: maskedSegments.join(''),
    missingLetter,
    correctSide,
    leftOption: correctSide === 'left' ? missingLetter : distractor,
    rightOption: correctSide === 'right' ? missingLetter : distractor,
  }
}
