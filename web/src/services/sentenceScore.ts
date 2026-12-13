import { isSpeechMatch, normalizeSpeech } from './flashcardsVoice.ts'
import { tokensMatch } from './numberWords.ts'

export interface WordResult { expected: string; got: string; ok: boolean }

/** Align heard words with the sentence, so one missing or extra word does not fail the words after it. */
export function scoreSentence(sentence: string, attempt: string): { score: number; words: WordResult[] } {
  const expected = normalizeSpeech(sentence).split(' ').filter(Boolean)
  if (isSpeechMatch(sentence, attempt)) return { score: 100, words: expected.map(word => ({ expected: word, got: word, ok: true })) }
  const heard = normalizeSpeech(attempt).split(' ').filter(Boolean)

  // common[i][j] is the most words matched, in order, from expected[i] and heard[j] onwards.
  const common = Array.from({ length: expected.length + 1 }, () => new Array<number>(heard.length + 1).fill(0))
  for (let i = expected.length - 1; i >= 0; i--) for (let j = heard.length - 1; j >= 0; j--) {
    common[i][j] = tokensMatch(expected[i], heard[j]) ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1])
  }

  const words: WordResult[] = []
  let misheard: string[] = []
  let gap = 0
  const closeGap = () => {
    // Show what was heard in place of the words missed since the previous match.
    for (let index = gap; index < words.length; index++) words[index].got = misheard[index - gap] ?? ''
    misheard = []
  }
  let i = 0, j = 0
  while (i < expected.length) {
    if (j < heard.length && tokensMatch(expected[i], heard[j])) {
      closeGap()
      words.push({ expected: expected[i++], got: heard[j++], ok: true })
      gap = words.length
    } else if (j < heard.length && common[i][j + 1] >= common[i + 1][j]) misheard.push(heard[j++])
    else words.push({ expected: expected[i++], got: '', ok: false })
  }
  misheard.push(...heard.slice(j))
  closeGap()

  const length = Math.max(expected.length, heard.length)
  return { score: expected.length ? Math.round(common[0][0] / length * 100) : 0, words }
}
