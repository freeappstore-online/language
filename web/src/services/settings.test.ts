import { beforeEach, describe, expect, it } from 'vitest'
import { loadSettings, saveSettings } from './settings.ts'
import { DEFAULT_CARD_APPEARANCE } from './cardAppearance.ts'

describe('settings service', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('returns defaults when storage is empty', () => {
    expect(loadSettings()).toEqual({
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
      cardAttemptLimit: 1,
      masteryThreshold: 2,
      showSkipButton: true,
    })
  })

  it('migrates the legacy lango key and fontSize setting', () => {
    localStorage.setItem('lango-settings', JSON.stringify({
      nativeLang: 'fr',
      targetLang: 'de',
      fontSize: 'large',
      flashcardAudio: false,
    }))

    const settings = loadSettings()

    expect(settings).toMatchObject({
      interfaceLang: 'en',
      nativeLang: 'fr',
      targetLang: 'de',
      labelSize: 'large',
      contentSize: 'large',
      flashcardAudio: false,
      flashcardListenFirst: false,
      flashcardInputMode: 'keyboard',
      sentenceInputMode: 'keyboard',
      dictionaryDefaultView: 'dictionary',
    })
    expect('fontSize' in settings).toBe(false)
  })

  it('migrates the headphones toggle and lets the shared setting override it', () => {
    localStorage.setItem('freelang-listen-only', '1')
    expect(loadSettings().flashcardListenFirst).toBe(true)
    localStorage.setItem('freelang-settings', JSON.stringify({ theme: 'dark' }))
    expect(loadSettings().flashcardListenFirst).toBe(true)
    saveSettings({ ...loadSettings(), flashcardListenFirst: false })
    expect(loadSettings().flashcardListenFirst).toBe(false)
  })

  it('reveals words when a legacy headphones preference was left on with audio muted', () => {
    localStorage.setItem('freelang-listen-only', '1')
    localStorage.setItem('freelang-settings', JSON.stringify({ flashcardAudio: false }))
    expect(loadSettings().flashcardListenFirst).toBe(false)
  })

  it('saves settings under the current storage key', () => {
    const next = {
      interfaceLang: 'ru' as const,
      nativeLang: 'it',
      targetLang: 'ja',
      theme: 'dark' as const,
      labelSize: 'small' as const,
      contentSize: 'xlarge' as const,
      motion: 'reduced' as const,
      surface: 'bold' as const,
      flashcardAudio: true,
      flashcardListenFirst: true,
      flashcardInputMode: 'speak' as const,
      flashcardMicMode: 'hold' as const,
      flashcardSpeechExercise: 'meaning' as const,
      sentenceInputMode: 'speak' as const,
      dictionaryDefaultView: 'translation' as const,
      cardLevel: 7,
      flashcardDeck: 'alphabet' as const,
      cardAppearance: { ...DEFAULT_CARD_APPEARANCE, prompt: { size: 130, font: 'mono' as const }, imageSize: 80 },
      speechSpeed: 'fast' as const,
      cardDelay: 'long' as const,
      cardAttemptLimit: 3 as const,
      masteryThreshold: 5 as const,
      showSkipButton: false,
    }

    saveSettings(next)

    expect(JSON.parse(localStorage.getItem('freelang-settings') ?? 'null')).toEqual(next)
    expect(loadSettings()).toEqual(next)
  })

  it('migrates the old two-answer exercise without changing a separately selected exercise', () => {
    localStorage.setItem('freelang-settings', JSON.stringify({ flashcardSpeechExercise: 'repeat-and-meaning' }))
    expect(loadSettings().flashcardSpeechExercise).toBe('pronunciation')
    localStorage.setItem('freelang-settings', JSON.stringify({ flashcardSpeechExercise: 'meaning' }))
    expect(loadSettings().flashcardSpeechExercise).toBe('meaning')
  })

  it('persists one skip-button preference and defaults older settings to visible', () => {
    localStorage.setItem('freelang-settings', JSON.stringify({ theme: 'dark' }))
    expect(loadSettings().showSkipButton).toBe(true)
    saveSettings({ ...loadSettings(), showSkipButton: false })
    expect(loadSettings().showSkipButton).toBe(false)
    localStorage.setItem('freelang-settings', JSON.stringify({ showSkipButton: 'false' }))
    expect(loadSettings().showSkipButton).toBe(true)
  })

  it('preserves existing choice appearance when migrating the shared answer style', () => {
    localStorage.setItem('freelang-settings', JSON.stringify({
      cardAppearance: { answer: { font: 'serif', size: 145 } },
    }))
    const settings = loadSettings()
    expect(settings.cardAppearance.choices).toEqual({ font: 'serif', size: 145 })
    expect(settings.cardAppearance.choices).not.toBe(settings.cardAppearance.answer)

    saveSettings({
      ...settings,
      cardAppearance: { ...settings.cardAppearance, choices: { font: 'mono', size: 160 } },
    })
    expect(loadSettings().cardAppearance).toMatchObject({
      choices: { font: 'mono', size: 160 },
      answer: { font: 'serif', size: 145 },
      prompt: { font: 'default', size: 100 },
    })
  })

  it('persists the attempt limit and rejects invalid stored limits', () => {
    saveSettings({ ...loadSettings(), cardAttemptLimit: 2 })
    expect(loadSettings().cardAttemptLimit).toBe(2)
    for (const cardAttemptLimit of [0, 4, -1, '3', null]) {
      localStorage.setItem('freelang-settings', JSON.stringify({ cardAttemptLimit }))
      expect(loadSettings().cardAttemptLimit).toBe(1)
    }
  })

  it('defaults old settings to two correct answers and persists goals from one to five', () => {
    localStorage.setItem('freelang-settings', JSON.stringify({ theme: 'dark' }))
    expect(loadSettings().masteryThreshold).toBe(2)
    for (const masteryThreshold of [1, 2, 3, 4, 5] as const) {
      saveSettings({ ...loadSettings(), masteryThreshold })
      expect(loadSettings().masteryThreshold).toBe(masteryThreshold)
    }
    for (const masteryThreshold of [0, 6, -1, 2.5, '3', null]) {
      localStorage.setItem('freelang-settings', JSON.stringify({ masteryThreshold }))
      expect(loadSettings().masteryThreshold).toBe(2)
    }
  })
})
