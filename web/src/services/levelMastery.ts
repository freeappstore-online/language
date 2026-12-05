import type { FlashCard, Sentence } from '../types.ts'
import { clozeWordKeys } from './cloze.ts'
import { loadMasteryScopes, masteryScope, type MasteryThreshold } from './mastery.ts'
import { loadPracticeDeck } from './practiceContent.ts'
import { loadLevel } from './vocabulary.ts'
import { wordMasteryKey } from './wordMasteryKey.ts'

export interface LevelMasteryContext {
  nativeLang: string
  targetLang: string
  masteryThreshold: MasteryThreshold
}

export interface LevelInventory {
  words: string[]
  spelling: string[]
  cloze: string[]
  sentences: string[]
}

type SourceTrack = 'wordRecognition' | 'wordPronunciation' | 'wordMeaning' | 'spellingTouch' | 'spellingSpeak' | 'clozeTouch' | 'clozeSpeak' | 'sentencesManual' | 'sentencesSpeak'
export type LevelTrack = Exclude<SourceTrack, 'sentencesManual' | 'sentencesSpeak'> | 'sentenceProduction'
export type LevelFamily = 'words' | 'spelling' | 'cloze' | 'sentences'
type Progress = Record<SourceTrack, Record<string, number>>
export interface TrackCompletion { id: LevelTrack; mastered: number; total: number; ratio: number; percent: number }
export interface FamilyCompletion { id: LevelFamily; ratio: number; percent: number; tracks: TrackCompletion[] }
export interface LevelCompletion { ratio: number | null; percent: number | null; families: FamilyCompletion[] }

const unique = (items: string[]) => [...new Set(items.filter(Boolean))]

export function buildLevelInventory(words: readonly FlashCard[], sentences: readonly Sentence[], targetLang: string, nativeLang = 'en'): LevelInventory {
  return {
    words: unique(words.map(card => wordMasteryKey(card, nativeLang, targetLang))),
    // This is equivalent to the missing-letter generator's guessable-grapheme check.
    spelling: unique(words.filter(card => /[\p{L}\p{N}]/u.test(card.translations[targetLang] ?? card.word)).map(card => wordMasteryKey(card, nativeLang, targetLang))),
    cloze: clozeWordKeys(sentences, targetLang),
    sentences: unique(sentences.filter(sentence => /[\p{L}\p{N}]/u.test(sentence.text[targetLang] ?? sentence.text.en ?? '')).map(sentence => sentence.id)),
  }
}

function sourceScopes({ nativeLang, targetLang }: LevelMasteryContext): Record<SourceTrack, string> {
  const scope = (exercise: 'words' | 'spelling' | 'cloze' | 'sentences', inputMode: 'keyboard' | 'speak', variant = '') => masteryScope({ exercise, inputMode, variant, nativeLang, targetLang })
  return {
    wordRecognition: scope('words', 'keyboard'),
    wordPronunciation: scope('words', 'speak', 'pronunciation'),
    wordMeaning: scope('words', 'speak', 'meaning'),
    spellingTouch: scope('spelling', 'keyboard'),
    spellingSpeak: scope('spelling', 'speak'),
    clozeTouch: scope('cloze', 'keyboard'),
    clozeSpeak: scope('cloze', 'speak'),
    sentencesManual: scope('sentences', 'keyboard'),
    sentencesSpeak: scope('sentences', 'speak'),
  }
}

/** One storage read supplies all levels and skill tracks. */
export function readLevelMasteryProgress(context: LevelMasteryContext): Progress {
  const scopes = sourceScopes(context)
  const snapshot = loadMasteryScopes(Object.values(scopes))
  return Object.fromEntries(Object.entries(scopes).map(([id, scope]) => [id, snapshot[scope]])) as Progress
}

function displayPercent(ratio: number) {
  return ratio === 1 ? 100 : Math.min(99, Math.round(ratio * 100))
}

export function computeLevelCompletion(inventory: LevelInventory, context: LevelMasteryContext, progress: Progress): LevelCompletion {
  const mastered = (source: SourceTrack, item: string) => Object.hasOwn(progress[source], item) && progress[source][item] >= context.masteryThreshold
  const track = (id: LevelTrack, items: string[], sources: SourceTrack[]): TrackCompletion => {
    // Sentence manual and automatic paths both assess speech: either can close an item.
    // Partial successes from different paths are never added together.
    const count = items.filter(item => sources.some(source => mastered(source, item))).length
    const ratio = items.length ? count / items.length : 0
    return { id, mastered: count, total: items.length, ratio, percent: displayPercent(ratio) }
  }
  const groups: Array<[LevelFamily, TrackCompletion[]]> = [
    ['words', [track('wordRecognition', inventory.words, ['wordRecognition']), track('wordPronunciation', inventory.words, ['wordPronunciation']), track('wordMeaning', inventory.words, ['wordMeaning'])]],
    ['spelling', [track('spellingTouch', inventory.spelling, ['spellingTouch']), track('spellingSpeak', inventory.spelling, ['spellingSpeak'])]],
    ['cloze', [track('clozeTouch', inventory.cloze, ['clozeTouch']), track('clozeSpeak', inventory.cloze, ['clozeSpeak'])]],
    ['sentences', [track('sentenceProduction', inventory.sentences, ['sentencesManual', 'sentencesSpeak'])]],
  ]
  const families = groups.filter(([, tracks]) => tracks.some(item => item.total > 0)).map(([id, tracks]) => {
    const ratio = tracks.reduce((sum, item) => sum + item.ratio, 0) / tracks.length
    return { id, tracks, ratio, percent: displayPercent(ratio) }
  })
  const ratio = families.length ? families.reduce((sum, item) => sum + item.ratio, 0) / families.length : null
  return { ratio, percent: ratio === null ? null : displayPercent(ratio), families }
}

const inventories = new Map<string, Promise<LevelInventory>>()

/** Only called after the level selector is opened; module imports retain their normal cache. */
export function loadLevelInventory(level: number, targetLang: string, nativeLang = 'en'): Promise<LevelInventory> {
  const key = JSON.stringify([level, nativeLang, targetLang])
  const cached = inventories.get(key)
  if (cached) return cached
  const loading = Promise.all([loadLevel(level), loadPracticeDeck(level)])
    .then(([words, sentences]) => buildLevelInventory(words, sentences, targetLang, nativeLang))
    .catch(error => { inventories.delete(key); throw error })
  inventories.set(key, loading)
  return loading
}
