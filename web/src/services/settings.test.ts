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
})
