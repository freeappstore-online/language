import { beforeEach, expect, it } from 'vitest'
import type { FlashCard } from '../types.ts'
import manifest from '../data/wordMasteryForms.ts'
import { deriveWordMasteryFormLanguages, wordMasteryKey } from './wordMasteryKey.ts'
import { createMasterySession, masteryScope, recordMasterySuccess } from './mastery.ts'

const levels = import.meta.glob('../data/level*.ts', { eager: true }) as Record<string, { default: FlashCard[] }>
const cards = Object.values(levels).flatMap(level => level.default)
const fire = cards.filter(card => card.word === 'fire')
const flame = fire.find(card => card.translations.ru === 'огонь')!
const dismiss = fire.find(card => card.translations.ru === 'увольнять')!

beforeEach(() => localStorage.clear())

it('keeps generated form metadata synchronized with all curated levels', () => {
  expect(deriveWordMasteryFormLanguages(cards)).toEqual(manifest)
  expect(manifest.fire).toContain('ru')
})

it('distinguishes learned target and native forms while sharing identical forms', () => {
  expect(wordMasteryKey(flame, 'en', 'ru')).not.toBe(wordMasteryKey(dismiss, 'en', 'ru'))
  expect(wordMasteryKey(flame, 'ru', 'en')).not.toBe(wordMasteryKey(dismiss, 'ru', 'en'))
  const iron = cards.filter(card => card.word === 'iron')
  expect(new Set(iron.map(card => wordMasteryKey(card, 'en', 'ru'))).size).toBe(2)
  const light = cards.filter(card => card.word === 'light')
  expect(new Set(light.map(card => wordMasteryKey(card, 'en', 'ru'))).size).toBe(2)
  const floor = cards.filter(card => card.word === 'floor')
  expect(floor.length).toBeGreaterThan(1)
  expect(new Set(floor.map(card => wordMasteryKey(card, 'en', 'ru')))).toEqual(new Set(['floor']))
  expect(wordMasteryKey(cards.find(card => card.word === 'water')!, 'en', 'ru')).toBe('water')
})

it('normalizes canonical Unicode and outer whitespace without folding distinct letters or case', () => {
  const withForm = (text: string) => ({ ...flame, translations: { ...flame.translations, ru: text } })
  expect(wordMasteryKey(withForm(' е\u0308ж '), 'en', 'ru')).toBe(wordMasteryKey(withForm('ёж'), 'en', 'ru'))
  expect(wordMasteryKey(withForm('е'), 'en', 'ru')).not.toBe(wordMasteryKey(withForm('ё'), 'en', 'ru'))
  expect(wordMasteryKey(withForm('a'), 'en', 'ru')).not.toBe(wordMasteryKey(withForm('а'), 'en', 'ru'))
  expect(wordMasteryKey(withForm('Огонь'), 'en', 'ru')).not.toBe(wordMasteryKey(withForm('огонь'), 'en', 'ru'))
})

it('treats unknown words named like object properties as ordinary legacy keys', () => {
  for (const word of ['constructor', 'toString', '__proto__']) {
    expect(wordMasteryKey({ word, emoji: '', translations: {} }, 'en', 'ru')).toBe(word)
  }
})

it.each(['words', 'spelling'] as const)('preserves safe legacy %s progress without assigning ambiguous counts to every form', exercise => {
  const scope = masteryScope({ exercise, nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' })
  recordMasterySuccess(scope, 'water')
  recordMasterySuccess(scope, 'water')
  for (let index = 0; index < 5; index++) recordMasterySuccess(scope, 'fire')
  const session = createMasterySession(scope, 2)
  expect(session.isMastered('water')).toBe(true)
  expect(session.isMastered(wordMasteryKey(flame, 'en', 'ru'))).toBe(false)
  expect(session.isMastered(wordMasteryKey(dismiss, 'en', 'ru'))).toBe(false)
  session.recordSuccess(wordMasteryKey(flame, 'en', 'ru'))
  session.recordSuccess(wordMasteryKey(flame, 'en', 'ru'))
  const reloaded = createMasterySession(scope, 2)
  expect(reloaded.isMastered(wordMasteryKey(flame, 'en', 'ru'))).toBe(true)
  expect(reloaded.isMastered(wordMasteryKey(dismiss, 'en', 'ru'))).toBe(false)
  expect(createMasterySession(scope, 3).isMastered(wordMasteryKey(flame, 'en', 'ru'))).toBe(false)
  expect(createMasterySession(masteryScope({ exercise, nativeLang: 'en', targetLang: 'ru', inputMode: 'speak' }), 2)
    .isMastered(wordMasteryKey(flame, 'en', 'ru'))).toBe(false)
})
