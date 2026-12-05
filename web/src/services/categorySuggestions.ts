import type { FlashCard, Sentence } from '../types.ts'
import { clozeWordKeys } from './cloze.ts'
import { loadMastery, masteryScope, type MasteryThreshold } from './mastery.ts'
import { filterSentencesByLength, loadPracticeDeck, type SentenceLengthFilter } from './practiceContent.ts'
import { loadLevel, getFlashCardRound } from './vocabulary.ts'
import { wordMasteryKey } from './wordMasteryKey.ts'
import type { FlashcardSpeechExercise, PracticeInputMode } from './settings.ts'

export interface CategoryPractice {
  exercise: 'words' | 'spelling' | 'cloze' | 'sentences'
  nativeLang: string
  targetLang: string
  inputMode: PracticeInputMode
  speechExercise: FlashcardSpeechExercise
  masteryThreshold: MasteryThreshold
  lengthFilter: SentenceLengthFilter
}

export function categoryScope(context: CategoryPractice) {
  return masteryScope({ ...context, variant: context.exercise === 'words' && context.inputMode === 'speak' ? context.speechExercise : '' })
}

/** Match the active exercise's eligible items, not combined level percentages. */
export function categoryItems(words: FlashCard[], sentences: Sentence[], context: CategoryPractice): string[] {
  const { exercise, nativeLang, targetLang, inputMode, lengthFilter } = context
  if (exercise === 'cloze') return clozeWordKeys(sentences, targetLang)
  if (exercise === 'sentences') return filterSentencesByLength(sentences, lengthFilter)
    .filter(sentence => /[\p{L}\p{N}]/u.test(sentence.text[targetLang] ?? sentence.text.en ?? '')).map(sentence => sentence.id)
  const eligible = exercise === 'spelling'
    ? words.filter(card => /[\p{L}\p{N}]/u.test(card.translations[targetLang] ?? card.word))
    : inputMode === 'keyboard' ? words.filter(card => getFlashCardRound(nativeLang, targetLang, words, undefined, card) !== null) : words
  return [...new Set(eligible.map(card => wordMasteryKey(card, nativeLang, targetLang)))]
}

export function remainingCategoryItems(items: readonly string[], counts: Record<string, number>, threshold: MasteryThreshold) {
  return items.filter(item => !Object.hasOwn(counts, item) || counts[item] < threshold).length
}

export function nextCategoryOrder(levels: readonly number[], currentLevel: number) {
  const sorted = [...new Set(levels)].sort((a, b) => a - b)
  return [...sorted.filter(level => level > currentLevel), ...sorted.filter(level => level < currentLevel)]
}

export async function loadCategoryItems(level: number, context: CategoryPractice) {
  const wordMode = context.exercise === 'words' || context.exercise === 'spelling'
  return wordMode ? categoryItems(await loadLevel(level), [], context) : categoryItems([], await loadPracticeDeck(level), context)
}

export function readCategoryProgress(context: CategoryPractice) {
  return loadMastery(categoryScope(context))
}
