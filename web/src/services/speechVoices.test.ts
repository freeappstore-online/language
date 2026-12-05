import { expect, it } from 'vitest'
import { selectSpeechVoice } from './speechVoices.ts'

const voice = (name: string, lang: string, localService = true): SpeechSynthesisVoice => ({
  name, lang, localService, default: false, voiceURI: name,
})

it('selects the requested dialect even when another local dialect appears first', () => {
  const australian = voice('Karen', 'en-AU')
  const british = voice('Daniel', 'en-GB')
  const american = voice('Samantha', 'en-US')
  expect(selectSpeechVoice([australian, british, american], 'en-US')).toBe(american)
})

it('prefers a local voice within the exact locale', () => {
  const other = voice('Other dialect', 'pt-PT')
  const remote = voice('Remote Brazil', 'pt-BR', false)
  const local = voice('Local Brazil', 'pt-BR')
  expect(selectSpeechVoice([other, remote, local], 'pt-BR')).toBe(local)
})

it('prefers an exact remote voice to a local voice of another dialect', () => {
  const other = voice('Local Spain', 'es-ES')
  const exact = voice('Remote Mexico', 'es-MX', false)
  expect(selectSpeechVoice([other, exact], 'es-MX')).toBe(exact)
})

it('normalizes locale case and underscore separators', () => {
  const other = voice('Other dialect', 'en-GB')
  const exact = voice('American', 'EN_us')
  expect(selectSpeechVoice([other, exact], 'en-US')).toBe(exact)
  expect(selectSpeechVoice([other, exact], 'EN_us')).toBe(exact)
})

it('retains local-first same-language fallback when the exact locale is absent', () => {
  const remote = voice('Remote French', 'fr-FR', false)
  const local = voice('Local French', 'fr-CA')
  expect(selectSpeechVoice([remote, local], 'fr-BE')).toBe(local)
  expect(selectSpeechVoice([remote], 'fr-BE')).toBe(remote)
})

it('leaves selection to the browser when no voice matches the language', () => {
  expect(selectSpeechVoice([voice('English', 'en-US')], 'ru-RU')).toBeUndefined()
  expect(selectSpeechVoice([], 'ru-RU')).toBeUndefined()
})
