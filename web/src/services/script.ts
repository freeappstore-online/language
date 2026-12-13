const SCRIPTS: [string, number, number][] = [
  ['digit', 0x0030, 0x0039], ['latin', 0x0041, 0x024f], ['latin', 0x1e00, 0x1eff], ['greek', 0x0370, 0x03ff],
  ['cyrillic', 0x0400, 0x052f], ['hebrew', 0x0590, 0x05ff], ['arabic', 0x0600, 0x06ff], ['devanagari', 0x0900, 0x097f],
  ['hiragana', 0x3040, 0x309f], ['katakana', 0x30a0, 0x30ff], ['han', 0x4e00, 0x9fff], ['hangul', 0xac00, 0xd7af],
]

/** Writing system of the first character, used to offer wrong choices that look plausible. */
export function scriptOf(text: string): string {
  const code = text.codePointAt(0) ?? -1
  return SCRIPTS.find(([, first, last]) => code >= first && code <= last)?.[0] ?? 'other'
}
