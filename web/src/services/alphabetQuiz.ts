import type { AlphabetCard } from '../data/alphabet.ts'

export interface AlphabetQuizRound {
  leftOption: string
  rightOption: string
  correctSide: 'left' | 'right'
}

const key = (reading: string) => reading.normalize('NFC').trim().toLowerCase()

function quizRound(answer: string, wrong: string, random: () => number): AlphabetQuizRound {
  const correctSide = random() < 0.5 ? 'left' : 'right'
  return {
    correctSide,
    leftOption: correctSide === 'left' ? answer : wrong,
    rightOption: correctSide === 'right' ? answer : wrong,
  }
}

/** Preserve accents and letter-name distinctions; choose only genuinely different labels. */
export function createAlphabetQuiz(card: AlphabetCard, deck: readonly AlphabetCard[], random = Math.random): AlphabetQuizRound | null {
  const answer = card.reading.trim()
  const alternatives = [...new Set(deck.map(item => item.reading.trim()))]
    .filter(reading => key(reading) !== key(answer))
  if (!answer || !alternatives.length) return null
  // Я / а is a useful contrast: the added initial glide is the point of this card.
  const wrong = card.letter === 'Я' && alternatives.includes('a')
    ? 'a' : alternatives[Math.min(alternatives.length - 1, Math.floor(random() * alternatives.length))]
  return quizRound(answer, wrong, random)
}

const vowelContrasts: Record<string, string> = { а: 'я', я: 'а', о: 'ё', ё: 'о', у: 'ю', ю: 'у', ы: 'и', и: 'ы' }
const consonantContrasts: Record<string, string> = { ж: 'ш', ш: 'ж', ч: 'щ', щ: 'ч' }

function readingDistance(first: string, second: string) {
  const a = Array.from(key(first)), b = Array.from(key(second))
  let previous = b.map((_, index) => index + 1)
  previous.unshift(0)
  for (let row = 0; row < a.length; row++) {
    const current = [row + 1]
    for (let column = 0; column < b.length; column++) {
      current.push(Math.min(current[column] + 1, previous[column + 1] + 1, previous[column] + Number(a[row] !== b[column])))
    }
    previous = current
  }
  return previous[b.length]
}

/** Use real neighboring syllable readings, rather than unrelated easy eliminations. */
export function createSyllableQuiz(card: AlphabetCard, deck: readonly AlphabetCard[], random = Math.random): AlphabetQuizRound | null {
  const answer = card.reading.trim()
  const alternatives = [...new Map(deck
    .filter(item => item.reading.trim() && key(item.reading) !== key(answer))
    .map(item => [key(item.reading), item])).values()]
  if (!answer || !alternatives.length) return null

  const letters = Array.from(key(card.letter))
  const onset = letters.slice(0, -1).join('')
  const vowel = letters.at(-1) ?? ''
  // Russian hard/soft and ы/и contrasts preserve the consonant. The isolated
  // ж/ш and ч/щ rows instead contrast their consonants with the same vowel.
  const pairedLetter = vowelContrasts[vowel] ? onset + vowelContrasts[vowel] : null
  const pairedConsonant = consonantContrasts[onset] ? consonantContrasts[onset] + vowel : null
  let candidates = alternatives.filter(item => key(item.letter) === pairedLetter)
  if (!candidates.length) candidates = alternatives.filter(item => key(item.letter) === pairedConsonant)
  if (!candidates.length) {
    const sameOnset = alternatives.filter(item => Array.from(key(item.letter)).slice(0, -1).join('') === onset)
    const nearby = sameOnset.length ? sameOnset : alternatives
    const distances = nearby.map(item => readingDistance(answer, item.reading))
    const closest = Math.min(...distances)
    candidates = nearby.filter((_, index) => distances[index] === closest)
  }
  const wrong = candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))].reading.trim()
  return quizRound(answer, wrong, random)
}
