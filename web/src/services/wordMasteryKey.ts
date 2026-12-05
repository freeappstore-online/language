import type { FlashCard } from '../types.ts'
import wordMasteryFormLanguages from '../data/wordMasteryForms.ts'

const form = (text: string) => text.normalize('NFC').trim()

/** Offline inventory generation; importing a card must not load every level. */
export function deriveWordMasteryFormLanguages(cards: readonly FlashCard[]): Record<string, string[]> {
  const groups = new Map<string, FlashCard[]>()
  for (const card of cards) {
    const group = groups.get(card.word) ?? []
    group.push(card)
    groups.set(card.word, group)
  }
  return Object.fromEntries([...groups].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).flatMap(([word, group]) => {
    const languages = [...new Set(group.flatMap(card => Object.keys(card.translations)))].sort()
      .filter(language => new Set(group.map(card => form(card.translations[language] ?? word))).size > 1)
    return languages.length ? [[word, languages]] : []
  }))
}

/** Distinct learned forms cannot retire one another merely by sharing an English key. */
export function wordMasteryKey(card: FlashCard, nativeLang: string, targetLang: string): string {
  const varyingLanguages = Object.hasOwn(wordMasteryFormLanguages, card.word) ? wordMasteryFormLanguages[card.word] : undefined
  if (!varyingLanguages?.some(language => language === nativeLang || language === targetLang)) return card.word
  // Existing English-only counts cannot identify which ambiguous form was learned.
  // Keep them untouched, but only read/write this precise pair of displayed forms.
  return `forms:${JSON.stringify([
    card.word,
    form(card.translations[nativeLang] ?? card.word),
    form(card.translations[targetLang] ?? card.word),
  ])}`
}
