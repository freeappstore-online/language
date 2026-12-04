import { describe, expect, it } from 'vitest'
import { evaluateVoiceAttempt, isSpeechMatch, normalizeSpeech } from './flashcardsVoice.ts'

describe('flashcards voice helpers', () => {
  it('normalizes case, punctuation, and accents', () => {
    expect(normalizeSpeech(' Héllo,   World! ')).toBe('hello world')
  })

  it('matches equivalent spoken phrases', () => {
    expect(isSpeechMatch('Privet!', 'privet')).toBe(true)
    expect(isSpeechMatch('ice cream', 'ice   cream')).toBe(true)
  })

  it('evaluates repeat and answer separately', () => {
    expect(evaluateVoiceAttempt('привет', 'привет', 'hello', 'yellow')).toEqual({
      repeatMatched: true,
      answerMatched: false,
    })
  })

  it.each([
    ['окно', 'ОКНО, окно!', true],
    ['ice cream', 'ice ice cream ice cream', true],
    ['open the window', 'open the window open the window', true],
    ['hello / hi', 'HI', true],
    ['run (verb)', 'run', true],
    ["don't", 'don’t', true],
    ['ёлка', 'елка', true],
    ['окно', 'window', false],
    ['окно', 'okno', false],
    ['cat', 'not a cat', false],
    ['cat', 'caterpillar', false],
    ['ice cream', 'cream ice', false],
    ['open the window', 'open window', false],
    ['very very good', 'very good', false],
    ['й', 'и', false],
    ['की', 'क', false],
    ['', '', false],
  ])('matches %s against %s as %s', (expected, heard, matched) => {
    expect(isSpeechMatch(expected, heard)).toBe(matched)
  })
})
