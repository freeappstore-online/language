import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { AlphabetTab } from './AlphabetTab.tsx'
import { getAlphabet } from '../data/alphabet.ts'
import { getSyllables } from '../data/syllables.ts'
import { loadMastery, masteryScope, recordMasterySuccess } from '../services/mastery.ts'

vi.mock('../services/speech.ts', () => ({ speech: {
  speak: vi.fn().mockResolvedValue(undefined), speakFromGesture: vi.fn().mockResolvedValue(undefined), startListening: vi.fn(),
  stopListening: vi.fn(), cancelListening: vi.fn(), stopSpeaking: vi.fn(),
} }))
vi.mock('../useSpeech.ts', () => ({ useSpeech: () => ({ isSpeaking: false }) }))
vi.mock('../services/speechFeedback.ts', () => ({ playSpeechFeedback: vi.fn(() => 140) }))
beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); vi.spyOn(Math, 'random').mockReturnValue(0) })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

it.each(['alphabet', 'syllables'] as const)('completes and resets %s without retiring its spoken version', async deckType => {
  const scope = masteryScope({ exercise: deckType, nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' })
  const deck = deckType === 'alphabet' ? getAlphabet('ru') : getSyllables('ru')
  for (const card of deck) {
    recordMasterySuccess(scope, card.letter)
    if (card !== deck[0]) recordMasterySuccess(scope, card.letter)
  }
  const props = { targetLang: 'ru', nativeLang: 'en', uiLang: 'en', audioEnabled: false, rate: 0.9, deckType }
  const view = render(<AlphabetTab {...props} masteryThreshold={2} />)
  fireEvent.click(view.container.querySelector('.card-text-choices')!.closest('button')!)
  await act(async () => vi.advanceTimersByTimeAsync(400))
  expect(screen.getByRole('status')).toHaveTextContent('mastered this deck')
  expect(loadMastery(scope)[deck[0].letter]).toBe(2)
  view.rerender(<AlphabetTab {...props} inputMode="speak" masteryThreshold={2} />)
  expect(screen.queryByText('You’ve mastered this deck')).toBeNull()
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent(deck[0].letter)
  view.rerender(<AlphabetTab {...props} masteryThreshold={3} />)
  expect(view.container.querySelector('.card-text-choices')).toBeInTheDocument()
  view.rerender(<AlphabetTab {...props} masteryThreshold={2} />)
  fireEvent.click(screen.getByRole('button', { name: 'Reset this exercise progress' }))
  expect(view.container.querySelector('.card-text-choices')).toBeInTheDocument()
  expect(loadMastery(scope)).toEqual({})
  view.unmount()
})
