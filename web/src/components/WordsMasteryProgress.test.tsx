import { StrictMode } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { FlashcardsTab } from './FlashcardsTab.tsx'
import { speech } from '../services/speech.ts'
import { loadMastery, masteryScope, type MasteryThreshold } from '../services/mastery.ts'
import { wordMasteryKey } from '../services/wordMasteryKey.ts'
import society from '../data/level4.ts'
import shopping from '../data/level9.ts'

vi.mock('../services/speech.ts', () => ({ speech: {
  speak: vi.fn().mockResolvedValue(undefined), speakFromGesture: vi.fn().mockResolvedValue(undefined),
  startListening: vi.fn(), stopListening: vi.fn(), cancelListening: vi.fn(), stopSpeaking: vi.fn(),
  subscribe: () => () => {}, state: { isListening: false, isSpeaking: false, transcript: '', error: null, audioError: null },
} }))
vi.mock('../services/cloud.ts', () => ({ reportCardScore: vi.fn() }))

beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); vi.clearAllMocks() })
afterEach(() => { vi.useRealTimers() })

it.each([
  ...(['keyboard', 'speak'] as const).flatMap(inputMode => ([2, 5] as const).flatMap(goal => [
    { inputMode, goal, item: 'car', words: society, level: 4, target: 'машина' },
    { inputMode, goal, item: 'card', words: shopping, level: 9, target: 'карта' },
  ])),
])('retires actual Russian $target after exactly $goal correct $inputMode turns and reload', async ({ inputMode, goal, item, words, level, target }) => {
  const scope = masteryScope({ exercise: 'words', nativeLang: 'en', targetLang: 'ru', inputMode, variant: inputMode === 'speak' ? 'pronunciation' : '' })
  localStorage.setItem('freelang-mastery-v1', JSON.stringify({ [scope]: Object.fromEntries(words.filter(card => card.word !== item).map(card => [wordMasteryKey(card, 'en', 'ru'), goal])) }))
  const props = { nativeLang: 'en', targetLang: 'ru', audioEnabled: false, inputMode, dictionaryDefaultView: 'dictionary' as const, uiLang: 'en', level, initialItem: item, listenOnly: false, masteryThreshold: goal as MasteryThreshold }
  let view = render(<StrictMode><FlashcardsTab {...props} /></StrictMode>)
  await act(async () => {})
  for(let count = 1; count <= goal; count++) {
    expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent(target)
    expect(view.container.querySelector('[data-mastery-progress]')).toHaveTextContent(`Correct answers: ${count - 1} / ${goal}`)
    act(() => {
      if(inputMode === 'speak') vi.mocked(speech.startListening).mock.lastCall![1](target)
      else fireEvent.click([...view.container.querySelectorAll<HTMLElement>('.card-text-choices')].find(choice => choice.textContent === item)!.closest('button')!)
    })
    expect(loadMastery(scope)[item]).toBe(count)
    expect(view.container.querySelector('[data-mastery-progress]')).toHaveTextContent(`Correct answers: ${count} / ${goal}`)
    await act(async () => { vi.advanceTimersByTime(400) })
    if (count === 1) {
      view.unmount()
      view = render(<StrictMode><FlashcardsTab {...props} /></StrictMode>)
      await act(async () => {})
    }
  }
  expect(screen.getByRole('heading', { name: 'You’ve mastered this deck' })).toBeVisible()
  expect(view.container.querySelector('.card-text-prompt')).toBeNull()
  view.unmount()
  render(<StrictMode><FlashcardsTab {...props} /></StrictMode>)
  await act(async () => {})
  expect(screen.getByRole('heading', { name: 'You’ve mastered this deck' })).toBeVisible()
})

it('shows independent saved Touch and spoken-word progress, with Russian interface copy', async () => {
  const touchScope = masteryScope({ exercise: 'words', nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' })
  localStorage.setItem('freelang-mastery-v1', JSON.stringify({ [touchScope]: { car: 1 } }))
  const props = { nativeLang: 'en', targetLang: 'ru', audioEnabled: false, dictionaryDefaultView: 'dictionary' as const, uiLang: 'ru', level: 4, initialItem: 'car', listenOnly: false, masteryThreshold: 2 as const }
  const view = render(<FlashcardsTab {...props} inputMode="keyboard" />)
  await act(async () => {})
  expect(view.container.querySelector('[data-mastery-progress]')).toHaveTextContent('Правильные ответы: 1 / 2')
  view.rerender(<FlashcardsTab {...props} inputMode="speak" />)
  await act(async () => {})
  expect(view.container.querySelector('[data-mastery-progress]')).toHaveTextContent('Правильные ответы: 0 / 2')
  act(() => vi.mocked(speech.startListening).mock.lastCall![1]('машина'))
  expect(view.container.querySelector('[data-mastery-progress]')).toHaveTextContent('Правильные ответы: 1 / 2')
  view.rerender(<FlashcardsTab {...props} inputMode="speak" speechExercise="meaning" />)
  await act(async () => {})
  expect(view.container.querySelector('[data-mastery-progress]')).toHaveTextContent('Правильные ответы: 0 / 2')
  expect(loadMastery(touchScope)).toEqual({ car: 1 })
})
