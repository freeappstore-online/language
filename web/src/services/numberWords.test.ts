import { describe, it, expect } from 'vitest'
import { tokensMatch } from './numberWords.ts'

describe('tokensMatch', () => {
  it('matches identical tokens', () => {
    expect(tokensMatch('hello', 'hello')).toBe(true)
  })

  it('matches case-insensitively', () => {
    expect(tokensMatch('Hello', 'hello')).toBe(true)
  })

  it('matches digit to English word', () => {
    expect(tokensMatch('6', 'six')).toBe(true)
    expect(tokensMatch('six', '6')).toBe(true)
  })

  it('matches digit to Spanish word', () => {
    expect(tokensMatch('6', 'seis')).toBe(true)
    expect(tokensMatch('seis', '6')).toBe(true)
  })

  it('matches digit to Russian word', () => {
    expect(tokensMatch('6', 'шесть')).toBe(true)
    expect(tokensMatch('шесть', '6')).toBe(true)
  })

  it('matches digit to French word', () => {
    expect(tokensMatch('5', 'cinq')).toBe(true)
  })

  it('matches digit to German word', () => {
    expect(tokensMatch('3', 'drei')).toBe(true)
  })

  it('does not match unrelated words', () => {
    expect(tokensMatch('six', 'seven')).toBe(false)
    expect(tokensMatch('6', 'seven')).toBe(false)
  })

  it('treats prototype-named speech tokens as ordinary unrelated words', () => {
    expect(tokensMatch('constructor', 'six')).toBe(false)
    expect(tokensMatch('six', 'constructor')).toBe(false)
    expect(tokensMatch('constructor', 'constructor')).toBe(true)
  })

  it('handles multi-digit numbers', () => {
    expect(tokensMatch('10', 'ten')).toBe(true)
    expect(tokensMatch('20', 'twenty')).toBe(true)
    expect(tokensMatch('100', 'hundred')).toBe(true)
  })

  it.each([
    ['5', 'funf'], ['12', 'zwölf'], ['16', 'dieciseis'], ['0', 'cero'], ['0', 'ноль'], ['3', 'uc'],
    ['6', 'sześć'], ['5', 'пять'], ['1000', 'हज़ार'], ['8', '여덟'], ['100', 'honderd'],
  ])('matches the digits %s to the spoken form %s', (digits, word) => {
    expect(tokensMatch(digits, word)).toBe(true)
    expect(tokensMatch(word, digits)).toBe(true)
  })

  it('does not treat the same number in two languages as the same word', () => {
    expect(tokensMatch('six', 'seis')).toBe(false)
  })
})
