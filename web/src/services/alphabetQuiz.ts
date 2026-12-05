import type { AlphabetCard } from '../data/alphabet.ts'

export interface AlphabetQuizRound {
  leftOption: string
  rightOption: string
  correctSide: 'left' | 'right'
}

const key = (reading: string) => reading.normalize('NFC').trim().toLowerCase()

/** Preserve accents and letter-name distinctions; choose only genuinely different labels. */
export function createAlphabetQuiz(card: AlphabetCard, deck: readonly AlphabetCard[], random = Math.random): AlphabetQuizRound | null {
  const answer = card.reading.trim()
  const alternatives = [...new Set(deck.map(item => item.reading.trim()))]
    .filter(reading => key(reading) !== key(answer))
  if (!answer || !alternatives.length) return null
  // Я / а is a useful contrast: the added initial glide is the point of this card.
  const wrong = card.letter === 'Я' && alternatives.includes('a')
    ? 'a' : alternatives[Math.min(alternatives.length - 1, Math.floor(random() * alternatives.length))]
  const correctSide = random() < 0.5 ? 'left' : 'right'
  return {
    correctSide,
    leftOption: correctSide === 'left' ? answer : wrong,
    rightOption: correctSide === 'right' ? answer : wrong,
  }
}
