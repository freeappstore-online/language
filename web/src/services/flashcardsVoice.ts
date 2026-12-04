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
  const spoken = normalizeSpeech(heard).split(' ').filter(Boolean)
  if (!spoken.length || spoken.length > 80) return false
  const patterns = expected.split(/\s*[/;|]\s*/u).flatMap(part => [part, part.replace(/\([^)]*\)/gu, '')])
  return patterns.some(pattern => {
    const words = normalizeSpeech(pattern).split(' ').filter(Boolean)
    if (!words.length) return false
    const visited = new Set<string>()
    const match = (word: number, uttered: number): boolean => {
      if (uttered === spoken.length) return word === words.length
      const key = `${word}:${uttered}`
      if (visited.has(key)) return false
      visited.add(key)
      if (words[word] === spoken[uttered] && match(word + 1, uttered + 1)) return true
      // Allow repeated words or phrases, requiring every expected word in order.
      for (let length = 1; length <= word && uttered + length <= spoken.length; length++) {
        if (words.slice(word - length, word).every((token, index) => token === spoken[uttered + index])
          && match(word, uttered + length)) return true
      }
      return false
    }
    return match(0, 0)
  })
}

export function evaluateVoiceAttempt(expectedTarget: string, heardTarget: string, expectedAnswer: string, heardAnswer: string): VoiceAttemptEvaluation {
  return {
    repeatMatched: isSpeechMatch(expectedTarget, heardTarget),
    answerMatched: isSpeechMatch(expectedAnswer, heardAnswer),
  }
}
