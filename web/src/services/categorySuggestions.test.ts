import { beforeEach, expect, it } from 'vitest'
import { categoryItems, categoryScope, nextCategoryOrder, readCategoryProgress, remainingCategoryItems, type CategoryPractice } from './categorySuggestions.ts'
import { recordMasterySuccess } from './mastery.ts'
import type { FlashCard, Sentence } from '../types.ts'
import actionSentences from '../data/sentences3.ts'

const context: CategoryPractice = { exercise: 'words', nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard', speechExercise: 'pronunciation', masteryThreshold: 2, lengthFilter: 'long' }
const words: FlashCard[] = [
  { word: 'water', emoji: '', translations: { en: 'water', ru: 'вода' } },
  { word: 'cat', emoji: '', translations: { en: 'cat', ru: 'кот' } },
]
const sentences: Sentence[] = [
  { id: 'short', emoji: '', text: { en: 'Good morning', ru: 'Доброе утро' } },
  { id: 'long', emoji: '', text: { en: 'I see the water', ru: 'Я вижу воду' } },
]
beforeEach(() => localStorage.clear())

it('suggests later categories first and wraps from the final category without repeating the current one', () => {
  expect(nextCategoryOrder([4, 1, 2, 3, 2], 2)).toEqual([3, 4, 1])
  expect(nextCategoryOrder([1, 2, 3], 3)).toEqual([1, 2])
})

it('counts remaining items using the current goal and exact practice scope', () => {
  const scope = categoryScope(context)
  recordMasterySuccess(scope, 'water')
  recordMasterySuccess(scope, 'water')
  const counts = readCategoryProgress(context)
  expect(remainingCategoryItems(['water', 'cat'], counts, 2)).toBe(1)
  expect(remainingCategoryItems(['water'], counts, 3)).toBe(1)
  for (const change of [{ inputMode: 'speak' as const }, { exercise: 'spelling' as const }, { targetLang: 'uk' }, { nativeLang: 'es' }]) {
    expect(readCategoryProgress({ ...context, ...change })).toEqual({})
  }
  const pronunciation = { ...context, inputMode: 'speak' as const }
  recordMasterySuccess(categoryScope(pronunciation), 'water')
  expect(readCategoryProgress({ ...pronunciation, speechExercise: 'meaning' })).toEqual({})
})

it('does not recommend a Touch Words deck with no playable distractors but allows Speak', () => {
  expect(categoryItems([words[0]], [], context)).toEqual([])
  expect(categoryItems([words[0]], [], { ...context, inputMode: 'speak' })).toEqual(['water'])
  expect(categoryItems(words, [], context)).toEqual(['water', 'cat'])
})

it('uses only the selected sentence length and Cloze gap identities', () => {
  expect(categoryItems([], sentences, { ...context, exercise: 'sentences', lengthFilter: 'short' })).toEqual(['short'])
  expect(categoryItems([], sentences, { ...context, exercise: 'sentences' })).toEqual(['long'])
  const gaps = categoryItems([], sentences, { ...context, exercise: 'cloze' })
  expect(gaps).toContain('воду')
  expect(gaps).not.toContain('long')
})

it('keeps a category available when its remaining Cloze gap is a single-word translation', () => {
  const practice = { ...context, exercise: 'cloze' as const, targetLang: 'es' }
  const gaps = categoryItems([], actionSentences, practice)
  const otherMastery = Object.fromEntries(gaps.filter(word => word !== 'mírame').map(word => [word, 2]))
  localStorage.setItem('freelang-mastery-v1', JSON.stringify({ [categoryScope(practice)]: otherMastery }))
  expect(remainingCategoryItems(gaps, readCategoryProgress(practice), 2)).toBe(1)
})
