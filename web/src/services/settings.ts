import type { UiLocale } from './i18n.ts'
import { CARD_TEXT_ROLES, DEFAULT_CARD_APPEARANCE, type CardAppearance } from './cardAppearance.ts'
import { normalizeCardAttemptLimit, type CardAttemptLimit } from './cardAttempts.ts'
import { normalizeMasteryThreshold, type MasteryThreshold } from './mastery.ts'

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

export function loadSettings(): Settings {
  try {
    const legacyListenFirst = localStorage.getItem('freelang-listen-only') === '1'
    const raw = localStorage.getItem(STORAGE_KEY)
      ?? localStorage.getItem('lango-settings') // migrate old key
    if (raw) {
      const parsed = JSON.parse(raw)
      // Replace the old two-answer default with one correct pronunciation per card.
      if (parsed.flashcardSpeechExercise === 'repeat-and-meaning') {
        parsed.flashcardSpeechExercise = 'pronunciation'
      }
      // migrate old fontSize to new split
      if (parsed.fontSize && !parsed.labelSize) {
        parsed.labelSize = parsed.fontSize
        parsed.contentSize = parsed.fontSize
        delete parsed.fontSize
      }
      const cardAppearance = { ...DEFAULT_CARD_APPEARANCE, ...parsed.cardAppearance }
      for (const role of CARD_TEXT_ROLES) {
        cardAppearance[role] = { ...DEFAULT_CARD_APPEARANCE[role], ...parsed.cardAppearance?.[role] }
      }
      // Choices previously shared the translation style; retain their saved appearance.
      if (!parsed.cardAppearance?.choices) {
        cardAppearance.choices = { ...cardAppearance.answer }
      }
      const settings = { ...defaults, flashcardListenFirst: legacyListenFirst, ...parsed, cardAppearance }
      settings.showSkipButton = typeof parsed.showSkipButton === 'boolean' ? parsed.showSkipButton : defaults.showSkipButton
      settings.cardAttemptLimit = normalizeCardAttemptLimit(settings.cardAttemptLimit)
      settings.masteryThreshold = normalizeMasteryThreshold(settings.masteryThreshold)
      if (!settings.flashcardAudio) settings.flashcardListenFirst = false
      return settings
    }
    return { ...defaults, flashcardListenFirst: legacyListenFirst }
  } catch { /* ignore */ }
  return defaults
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
