export interface VoiceAttemptEvaluation {
  repeatMatched: boolean
  answerMatched: boolean
}

export function normalizeSpeech(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    // Preserve meaningful marks in Cyrillic, Hindi and other non-Latin scripts.
    .replace(/\p{Script=Latin}\p{M}*/gu, letter => letter.normalize('NFD').replace(/\p{M}/gu, ''))
    .replace(/ё/g, 'е')
    .replace(/['’ʼ]/gu, '')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function isSpeechMatch(expected: string, heard: string): boolean {
  return matchingSpeech(expected, heard, false) !== null
}

export function findMatchingSpeechPrefix(expected: string, heard: string): string | null {
  return matchingSpeech(expected, heard, true)
}

function matchingSpeech(expected: string, heard: string, prefix: boolean): string | null {
  const tokens = normalizeSpeech(heard).split(' ').filter(Boolean)
  if (!tokens.length || (!prefix && tokens.length > 80)) return null
  const spoken = tokens.slice(0, 80)
  const patterns = expected.split(/\s*[/;|]\s*/u).flatMap(part => [part, part.replace(/\([^)]*\)/gu, '')])
  let firstEnd: number | null = null
  for (const pattern of patterns) {
    const words = normalizeSpeech(pattern).split(' ').filter(Boolean)
    if (!words.length) continue
    const visited = new Set<string>()
    const match = (word: number, uttered: number): number | null => {
      if (word === words.length && (prefix || uttered === spoken.length)) return uttered
      if (uttered === spoken.length) return null
      const key = `${word}:${uttered}`
      if (visited.has(key)) return null
      visited.add(key)
      if (words[word] === spoken[uttered]) {
        const end = match(word + 1, uttered + 1)
        if (end !== null) return end
      }
      // Allow repeated words or phrases, requiring every expected word in order.
      for (let length = 1; length <= word && uttered + length <= spoken.length; length++) {
        if (words.slice(word - length, word).every((token, index) => token === spoken[uttered + index])) {
          const end = match(word, uttered + length)
          if (end !== null) return end
        }
      }
      return null
    }
    const end = match(0, 0)
    if (end !== null && (firstEnd === null || end < firstEnd)) firstEnd = end
  }
  return firstEnd === null ? null : spoken.slice(0, firstEnd).join(' ')
}

export function evaluateVoiceAttempt(expectedTarget: string, heardTarget: string, expectedAnswer: string, heardAnswer: string): VoiceAttemptEvaluation {
  return {
    repeatMatched: isSpeechMatch(expectedTarget, heardTarget),
    answerMatched: isSpeechMatch(expectedAnswer, heardAnswer),
  }
}
