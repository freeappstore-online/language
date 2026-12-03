import { useEffect } from 'react'
import { speech } from '../services/speech.ts'

/**
 * Speaks the given word whenever it changes (new card appeared).
 * Only speaks when enabled and not mid-transition.
 */
export function useCardAudio(
  word: string,
  lang: string,
  enabled: boolean,
  transitioning: boolean,
  { promptId, rate = 0.9 }: { promptId?: string; rate?: number } = {},
) {
  useEffect(() => {
    if (!enabled || transitioning || !word) return
    void speech.speak(word, lang, rate)
    return () => speech.stopSpeaking()
  }, [enabled, word, lang, transitioning, promptId, rate])
}
