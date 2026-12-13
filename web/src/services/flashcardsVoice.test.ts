import { describe, expect, it } from 'vitest'
import { evaluateVoiceAttempt, findMatchingSpeechPrefix, isSpeechMatch, normalizeSpeech } from './flashcardsVoice.ts'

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

  it.each([
    ['окно', 'ОКНО banana', 'окно'],
    ['ice cream', 'ice cream blah', 'ice cream'],
    ['ice cream', 'ice ice cream blah', 'ice ice cream'],
    ['hello there / hi', 'hi anything', 'hi'],
    ['hello there / hello', 'hello there blah', 'hello'],
    ['cat', 'caterpillar', null],
    ['cat', 'not a cat', null],
    ['ice cream', 'ice', null],
    ['ice cream', 'ice blah cream', null],
    ['окно', 'window окно', null],
    ['', 'word', null],
  ])('finds the first complete prefix for %s in %s', (expected, heard, prefix) => {
    expect(findMatchingSpeechPrefix(expected, heard)).toBe(prefix)
  })

  it('ignores a long suffix after a complete prefix without relaxing strict matches', () => {
    const heard = `окно ${'banana '.repeat(100)}`
    expect(findMatchingSpeechPrefix('окно', heard)).toBe('окно')
    expect(isSpeechMatch('окно', heard)).toBe(false)
  })
})

it.each([['zero', '0'], ['cien', '100'], ['tausend', '1000'], ['Warte fünf Minuten', 'warte 5 Minuten']])('accepts digits for %s', (expected, heard) => {
  expect(isSpeechMatch(expected, heard)).toBe(true)
  expect(findMatchingSpeechPrefix(expected, `${heard} extra`)).not.toBeNull()
})

it('still rejects the wrong digits', () => {
  expect(isSpeechMatch('zero', '10')).toBe(false)
})
