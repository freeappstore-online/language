import type { UiLocale } from './i18n.ts'
import { CARD_FONTS, CARD_TEXT_ROLES, DEFAULT_CARD_APPEARANCE, type CardAppearance, type CardFont } from './cardAppearance.ts'
import { normalizeCardAttemptLimit, type CardAttemptLimit } from './cardAttempts.ts'
import { normalizeMasteryThreshold, type MasteryThreshold } from './mastery.ts'
import { LANGUAGES } from '../types.ts'
import { LEVELS } from './levelMetadata.ts'

const STORAGE_KEY = 'freelang-settings'

export type ThemePreference = 'system' | 'light' | 'dark'
export type FontSizePreference = 'small' | 'medium' | 'large' | 'xlarge'
export type MotionPreference = 'full' | 'reduced'
export type SurfacePreference = 'soft' | 'bold'
export type PracticeInputMode = 'keyboard' | 'speak'
export type FlashcardMicMode = 'auto' | 'hold'
export type FlashcardSpeechExercise = 'meaning' | 'pronunciation'
export type DictionaryViewPreference = 'dictionary' | 'thesaurus' | 'translation'
export type SpeechSpeedPreference = 'slow' | 'normal' | 'fast'
export type CardDelayPreference = 'none' | 'short' | 'medium' | 'long'

export const SPEECH_SPEED_VALUES: Record<SpeechSpeedPreference, number> = {
  slow: 0.7,
  normal: 0.9,
  fast: 1.1,
}

export const CARD_DELAY_VALUES: Record<CardDelayPreference, { correct: number; wrong: number }> = {
  none: { correct: 200, wrong: 500 },
  short: { correct: 400, wrong: 1100 },
  medium: { correct: 700, wrong: 1600 },
  long: { correct: 1200, wrong: 2200 },
}

export interface Settings {
  interfaceLang: UiLocale
  nativeLang: string
  targetLang: string
  theme: ThemePreference
  labelSize: FontSizePreference
  contentSize: FontSizePreference
  motion: MotionPreference
  surface: SurfacePreference
  flashcardAudio: boolean
  flashcardListenFirst: boolean
  flashcardInputMode: PracticeInputMode
  flashcardMicMode: FlashcardMicMode
  flashcardSpeechExercise: FlashcardSpeechExercise
  sentenceInputMode: PracticeInputMode
  dictionaryDefaultView: DictionaryViewPreference
  cardLevel: number
  flashcardDeck: 'words' | 'alphabet' | 'syllables'
  cardAppearance: CardAppearance
  speechSpeed: SpeechSpeedPreference
  cardDelay: CardDelayPreference
  showSkipButton: boolean
  cardAttemptLimit: CardAttemptLimit
  masteryThreshold: MasteryThreshold
}

const defaults: Settings = {
  interfaceLang: 'en',
  nativeLang: 'en',
  targetLang: 'es',
  theme: 'system',
  labelSize: 'medium',
  contentSize: 'medium',
  motion: 'full',
  surface: 'soft',
  flashcardAudio: true,
  flashcardListenFirst: false,
  flashcardInputMode: 'keyboard',
  flashcardMicMode: 'auto',
  flashcardSpeechExercise: 'pronunciation',
  sentenceInputMode: 'keyboard',
  dictionaryDefaultView: 'dictionary',
  cardLevel: 1,
  flashcardDeck: 'words',
  cardAppearance: DEFAULT_CARD_APPEARANCE,
  speechSpeed: 'normal',
  cardDelay: 'short',
  showSkipButton: true,
  cardAttemptLimit: 1,
  masteryThreshold: 2,
}

const languageCodes = LANGUAGES.map(language => language.code)
const fontSizes = ['small', 'medium', 'large', 'xlarge'] as const
const cardFonts = Object.keys(CARD_FONTS) as CardFont[]

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {}
}

function choice<T extends string>(value: unknown, allowed: readonly string[], fallback: T): T {
  return typeof value === 'string' && allowed.includes(value) ? value as T : fallback
}

function boolean(value: unknown, fallback: boolean) {
  return typeof value === 'boolean' ? value : fallback
}

function appearanceSize(value: unknown, fallback: number) {
  // Match the controls' supported range; do not coerce strings into styles.
  return typeof value === 'number' && Number.isFinite(value) && value >= 60 && value <= 160 ? value : fallback
}

function normalizeAppearance(value: unknown): CardAppearance {
  const stored = record(value)
  const normalized = { imageSize: appearanceSize(stored.imageSize, DEFAULT_CARD_APPEARANCE.imageSize) } as CardAppearance
  for (const role of CARD_TEXT_ROLES) {
    const style = record(stored[role])
    normalized[role] = {
      font: choice(style.font, cardFonts, DEFAULT_CARD_APPEARANCE[role].font),
      size: appearanceSize(style.size, DEFAULT_CARD_APPEARANCE[role].size),
    }
  }
  // Choices previously shared the answer style. Copy after validating it.
  if (!stored.choices || typeof stored.choices !== 'object' || Array.isArray(stored.choices)) {
    normalized.choices = { ...normalized.answer }
  }
  return normalized
}

export function normalizeSettings(value: unknown, legacyListenFirst = false): Settings {
  const stored = record(value)
  const legacySize = !stored.labelSize ? choice(stored.fontSize, fontSizes, defaults.labelSize) : defaults.labelSize
  const audio = boolean(stored.flashcardAudio, defaults.flashcardAudio)
  return {
    interfaceLang: choice(stored.interfaceLang, languageCodes, defaults.interfaceLang),
    nativeLang: choice(stored.nativeLang, languageCodes, defaults.nativeLang),
    targetLang: choice(stored.targetLang, languageCodes, defaults.targetLang),
    theme: choice(stored.theme, ['system', 'light', 'dark'], defaults.theme),
    labelSize: choice(stored.labelSize, fontSizes, legacySize),
    contentSize: choice(stored.contentSize, fontSizes, legacySize),
    motion: choice(stored.motion, ['full', 'reduced'], defaults.motion),
    surface: choice(stored.surface, ['soft', 'bold'], defaults.surface),
    flashcardAudio: audio,
    flashcardListenFirst: audio && boolean(stored.flashcardListenFirst, legacyListenFirst),
    flashcardInputMode: choice(stored.flashcardInputMode, ['keyboard', 'speak'], defaults.flashcardInputMode),
    flashcardMicMode: choice(stored.flashcardMicMode, ['auto', 'hold'], defaults.flashcardMicMode),
    // The legacy two-answer exercise maps to the current default pronunciation mode.
    flashcardSpeechExercise: choice(stored.flashcardSpeechExercise, ['meaning', 'pronunciation'], defaults.flashcardSpeechExercise),
    sentenceInputMode: choice(stored.sentenceInputMode, ['keyboard', 'speak'], defaults.sentenceInputMode),
    dictionaryDefaultView: choice(stored.dictionaryDefaultView, ['dictionary', 'thesaurus', 'translation'], defaults.dictionaryDefaultView),
    cardLevel: typeof stored.cardLevel === 'number' && LEVELS.includes(stored.cardLevel) ? stored.cardLevel : defaults.cardLevel,
    flashcardDeck: choice(stored.flashcardDeck, ['words', 'alphabet', 'syllables'], defaults.flashcardDeck),
    cardAppearance: normalizeAppearance(stored.cardAppearance),
    speechSpeed: choice(stored.speechSpeed, ['slow', 'normal', 'fast'], defaults.speechSpeed),
    cardDelay: choice(stored.cardDelay, ['none', 'short', 'medium', 'long'], defaults.cardDelay),
    showSkipButton: boolean(stored.showSkipButton, defaults.showSkipButton),
    cardAttemptLimit: normalizeCardAttemptLimit(stored.cardAttemptLimit),
    masteryThreshold: normalizeMasteryThreshold(stored.masteryThreshold),
  }
}

export function loadSettings(): Settings {
  let legacyListenFirst = false
  try {
    legacyListenFirst = localStorage.getItem('freelang-listen-only') === '1'
    const raw = localStorage.getItem(STORAGE_KEY)
      ?? localStorage.getItem('lango-settings')
    return normalizeSettings(raw ? JSON.parse(raw) : undefined, legacyListenFirst)
  } catch {
    return normalizeSettings(undefined, legacyListenFirst)
  }
}

export function saveSettings(settings: Settings): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    return true
  } catch {
    // Keep the selected settings usable in memory when website storage is full or blocked.
    return false
  }
}
