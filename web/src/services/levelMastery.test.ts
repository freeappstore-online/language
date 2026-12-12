import { beforeEach, expect, it } from 'vitest'
import { buildLevelInventory, computeLevelCompletion, readLevelMasteryProgress, type LevelInventory } from './levelMastery.ts'
import { masteryScope } from './mastery.ts'
import { wordMasteryKey } from './wordMasteryKey.ts'
import actionSentences from '../data/sentences3.ts'

const context = { nativeLang: 'en', targetLang: 'ru', masteryThreshold: 2 as const }
const inventory: LevelInventory = { words: ['water', 'sun'], spelling: ['water', 'sun'], cloze: ['вода', 'солнце'], sentences: ['s1', 's2'] }
beforeEach(() => localStorage.clear())

function save(entries: Array<{ exercise: 'words' | 'spelling' | 'cloze' | 'sentences'; inputMode: 'keyboard' | 'speak'; variant?: string; counts: Record<string, number> }>) {
  localStorage.setItem('freelang-mastery-v1', JSON.stringify(Object.fromEntries(entries.map(({ counts, ...options }) => [masteryScope({ ...context, ...options }), counts]))))
}

it('averages four skill families, exposes independent subtracks, and gives no partial success credit', () => {
  save([
    { exercise: 'words', inputMode: 'keyboard', counts: { water: 2, sun: 2 } },
    { exercise: 'words', inputMode: 'speak', variant: 'pronunciation', counts: { water: 2 } },
    { exercise: 'words', inputMode: 'speak', variant: 'meaning', counts: { water: 1 } },
    { exercise: 'spelling', inputMode: 'keyboard', counts: { water: 2, sun: 2 } },
    { exercise: 'spelling', inputMode: 'speak', counts: { water: 2, sun: 2 } },
    { exercise: 'cloze', inputMode: 'speak', counts: { вода: 2, солнце: 2 } },
    { exercise: 'sentences', inputMode: 'keyboard', counts: { s1: 2 } },
    { exercise: 'sentences', inputMode: 'speak', counts: { s2: 2 } },
  ])
  const result = computeLevelCompletion(inventory, context, readLevelMasteryProgress(context))
  expect(result.percent).toBe(75)
  expect(result.families.map(family => [family.id, family.percent])).toEqual([['words', 50], ['spelling', 100], ['cloze', 50], ['sentences', 100]])
  expect(result.families[0].tracks.map(track => track.mastered)).toEqual([2, 1, 0])
  expect(computeLevelCompletion(inventory, { ...context, nativeLang: 'ar' }, readLevelMasteryProgress({ ...context, nativeLang: 'ar' })).percent).toBe(0)
  expect(computeLevelCompletion(inventory, { ...context, targetLang: 'uk' }, readLevelMasteryProgress({ ...context, targetLang: 'uk' })).percent).toBe(0)
  const higher = { ...context, masteryThreshold: 3 as const }
  expect(computeLevelCompletion(inventory, higher, readLevelMasteryProgress(higher)).percent).toBe(0)
})

it('counts short phrases and long sentences once and never pools partial successes between speech paths', () => {
  save([
    { exercise: 'sentences', inputMode: 'keyboard', counts: { s1: 2, s2: 1 } },
    { exercise: 'sentences', inputMode: 'speak', counts: { s1: 2, s2: 1 } },
  ])
  const result = computeLevelCompletion({ words: [], spelling: [], cloze: [], sentences: ['s1', 's2'] }, context, readLevelMasteryProgress(context))
  expect(result.percent).toBe(50)
  expect(result.families).toHaveLength(1)
  expect(result.families[0].tracks[0]).toMatchObject({ mastered: 1, total: 2 })
})

it('builds denominators from unique source items and only trainable spelling and Cloze content', () => {
  const result = buildLevelInventory([
    { word: 'water', emoji: '', translations: { ru: 'Вода' } },
    { word: 'water', emoji: '', translations: { ru: 'Вода' } },
    { word: 'symbol', emoji: '', translations: { ru: '…' } },
  ], [
    { id: 'short', emoji: '', text: { en: 'Drink water', ru: 'Пей воду' } },
    { id: 'long', emoji: '', text: { en: 'I would like some water', ru: 'Я хочу пить воду' } },
    { id: 'long', emoji: '', text: { en: 'I would like some water', ru: 'Я хочу пить воду' } },
    { id: 'single', emoji: '', text: { en: 'Hello', ru: 'Здравствуйте' } },
  ], 'ru')
  expect(result.words).toEqual(['water', 'symbol'])
  expect(result.spelling).toEqual(['water'])
  expect(result.cloze.sort()).toEqual(['воду', 'здравствуйте', 'пей', 'пить', 'хочу', 'я'])
  expect(result.sentences).toEqual(['short', 'long', 'single'])
})

it('shows zero for untouched available work and no completion percentage for an empty level', () => {
  const progress = readLevelMasteryProgress(context)
  expect(computeLevelCompletion(inventory, context, progress).percent).toBe(0)
  expect(computeLevelCompletion({ words: [], spelling: [], cloze: [], sentences: [] }, context, progress)).toEqual({ percent: null, ratio: null, families: [] })
})

it('does not report Cloze complete while a playable single-word gap remains', () => {
  const spanish = { ...context, targetLang: 'es' }
  const generated = buildLevelInventory([], actionSentences, 'es')
  const gapsOnly = { ...generated, sentences: [] }
  const otherMastery = Object.fromEntries(generated.cloze.filter(word => word !== 'mírame').map(word => [word, 2]))
  const scopes = (counts: Record<string, number>) => Object.fromEntries((['keyboard', 'speak'] as const).map(inputMode => [
    masteryScope({ ...spanish, exercise: 'cloze', inputMode }), counts,
  ]))
  localStorage.setItem('freelang-mastery-v1', JSON.stringify(scopes(otherMastery)))
  const unfinished = computeLevelCompletion(gapsOnly, spanish, readLevelMasteryProgress(spanish))
  expect(unfinished.percent).toBeLessThan(100)
  expect(unfinished.families[0].tracks.every(track => track.mastered === track.total - 1)).toBe(true)
  localStorage.setItem('freelang-mastery-v1', JSON.stringify(scopes({ ...otherMastery, mírame: 2 })))
  expect(computeLevelCompletion(gapsOnly, spanish, readLevelMasteryProgress(spanish)).percent).toBe(100)
})

it('reserves 100 percent for fully closed items even when an unfinished ratio would round up', () => {
  const items = Array.from({ length: 300 }, (_, index) => `s${index}`)
  save([{ exercise: 'sentences', inputMode: 'speak', counts: Object.fromEntries(items.slice(1).map(item => [item, 2])) }])
  const tinyGap = { words: [], spelling: [], cloze: [], sentences: items }
  expect(computeLevelCompletion(tinyGap, context, readLevelMasteryProgress(context)).percent).toBe(99)
  save([{ exercise: 'sentences', inputMode: 'speak', counts: Object.fromEntries(items.map(item => [item, 2])) }])
  expect(computeLevelCompletion(tinyGap, context, readLevelMasteryProgress(context)).percent).toBe(100)
})

it('does not credit another level for different forms sharing an English word', () => {
  const flame = { word: 'fire', emoji: '', translations: { en: 'fire', ru: 'огонь' } }
  const dismiss = { word: 'fire', emoji: '', translations: { en: 'fire', ru: 'увольнять' } }
  save([
    { exercise: 'words', inputMode: 'keyboard', counts: { fire: 5, [wordMasteryKey(flame, 'en', 'ru')]: 2 } },
    { exercise: 'spelling', inputMode: 'speak', counts: { fire: 5, [wordMasteryKey(flame, 'en', 'ru')]: 2 } },
  ])
  const progress = readLevelMasteryProgress(context)
  const taught = computeLevelCompletion(buildLevelInventory([flame], [], 'ru', 'en'), context, progress)
  const untaught = computeLevelCompletion(buildLevelInventory([dismiss], [], 'ru', 'en'), context, progress)
  expect(taught.families[0].tracks[0].mastered).toBe(1)
  expect(taught.families[1].tracks[1].mastered).toBe(1)
  expect(untaught.percent).toBe(0)
  expect(buildLevelInventory([flame], [], 'en', 'ru').words).toEqual([wordMasteryKey(flame, 'ru', 'en')])
})
