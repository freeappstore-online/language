export interface SentenceTile {
  id: number
  text: string
}

/** Keep punctuation with its neighbouring word; source order stays authoritative. */
export function sentenceTiles(text: string, language: string): SentenceTile[] {
  const words = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? [...new Intl.Segmenter(language, { granularity: 'word' }).segment(text)]
      .filter(part => part.isWordLike).map(part => ({ index: part.index, text: part.segment }))
    : [...text.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’\p{Join_Control}-]*/gu)]
      .flatMap(part => /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{M}]+$/u.test(part[0])
        ? [...part[0].matchAll(/\P{M}\p{M}*/gu)].map(unit => ({ index: part.index + unit.index, text: unit[0] }))
        : [{ index: part.index, text: part[0] }])
  if (!words.length) return text.trim() ? [{ id: 0, text: text.trim() }] : []
  return words.map((word, index) => {
    const previous = words[index - 1]
    const next = words[index + 1]
    const before = text.slice(previous ? previous.index + previous.text.length : 0, word.index)
    const after = text.slice(word.index + word.text.length, next?.index ?? text.length)
    // With whitespace, punctuation before the next word belongs to that word.
    // With no whitespace, attach it to the preceding word (including CJK stops).
    const prefix = previous ? (/\s/u.test(before) ? before.slice(before.search(/\s/u)).trim() : '') : before.trim()
    const suffix = next && /\s/u.test(after) ? after.slice(0, after.search(/\s/u)) : after.trim()
    return { id: index, text: `${prefix}${word.text}${suffix}` }
  })
}

export function shuffleSentenceTiles(tiles: readonly SentenceTile[]): SentenceTile[] {
  const shuffled = [...tiles]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  // Never supply an already solved multiword exercise, even with unlucky RNG.
  if (shuffled.length > 1 && shuffled.every((tile, i) => tile.text === tiles[i].text)) {
    const different = shuffled.findIndex(tile => tile.text !== shuffled[0].text)
    if (different > 0) [shuffled[0], shuffled[different]] = [shuffled[different], shuffled[0]]
  }
  return shuffled
}

export function isSentenceTileOrderCorrect(expected: readonly SentenceTile[], selected: readonly SentenceTile[]) {
  return expected.length > 0 && selected.length === expected.length
    && new Set(selected.map(tile => tile.id)).size === expected.length
    && selected.every((tile, index) => tile.text.normalize('NFC') === expected[index].text.normalize('NFC'))
}
