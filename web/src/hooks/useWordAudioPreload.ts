import { useEffect, useRef } from 'react'
import { preloadWordSpeech } from '../services/speechPreload.ts'
import type { FlashCard } from '../types.ts'

export function useWordAudioPreload(words: FlashCard[], language: string, enabled: boolean, currentText: string) {
  const preloader = useRef<ReturnType<typeof preloadWordSpeech> | null>(null)

  useEffect(() => {
    if (!enabled) return
    const loading = preloadWordSpeech(words.map(card => card.translations[language] ?? card.word), language)
    preloader.current = loading
    return () => {
      loading.stop()
      preloader.current = null
    }
  }, [words, language, enabled])

  useEffect(() => {
    preloader.current?.prioritize(currentText)
  }, [currentText, words, language, enabled])
}
