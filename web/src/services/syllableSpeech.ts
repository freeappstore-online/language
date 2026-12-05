/** Match the beginning of the first Russian word, without conflating е/ё or Cyrillic/Latin. */
export function findSyllableSpeechPrefix(syllable: string, heard: string): string | null {
  const normalize = (text: string) => text.normalize('NFKC').toLowerCase().normalize('NFC').replace(/[\u0300\u0301]/gu, '')
  const target = normalize(syllable).trim()
  if (!/^[а-яё]+$/u.test(target)) return null
  const input = normalize(heard).trim().replace(/^[\p{P}\p{S}\s]+/u, '')
  const firstWord = input.match(/^[\p{L}\p{M}\p{N}]+/u)?.[0]
  return firstWord && /^[а-яё]+$/u.test(firstWord) && firstWord.startsWith(target) ? firstWord : null
}
