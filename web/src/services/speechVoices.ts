const normalizeLocale = (locale: string) => locale.replaceAll('_', '-').toLowerCase()

/** Prefer the requested dialect, then another voice in the same language. */
export function selectSpeechVoice(voices: readonly SpeechSynthesisVoice[], locale: string): SpeechSynthesisVoice | undefined {
  const requested = normalizeLocale(locale)
  const exact = voices.filter(voice => normalizeLocale(voice.lang) === requested)
  if (exact.length) return exact.find(voice => voice.localService) ?? exact[0]

  const base = requested.split('-')[0]
  const related = voices.filter(voice => normalizeLocale(voice.lang).split('-')[0] === base)
  return related.find(voice => voice.localService) ?? related[0]
}
