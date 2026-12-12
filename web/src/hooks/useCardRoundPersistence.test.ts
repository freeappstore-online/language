import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { useCardRound } from './useCardRound.ts'
import { loadScores, loadWordStats } from '../services/scores.ts'

vi.mock('../services/vocabulary.ts', async importOriginal => ({
  ...await importOriginal<typeof import('../services/vocabulary.ts')>(),
  loadLevel: async () => [
    { word: 'cat', emoji: '🐱', translations: { en: 'cat', ru: 'кот' } },
    { word: 'dog', emoji: '🐶', translations: { en: 'dog', ru: 'собака' } },
  ],
}))
vi.mock('../services/cloud.ts', () => ({ reportCardScore: vi.fn() }))
beforeEach(() => localStorage.clear())

it('loads and grades a real round when persisted word statistics and scores contain null', async () => {
  localStorage.setItem('freelang-word-stats', 'null')
  localStorage.setItem('freelang-flashcard-scores', 'null')
  const view = renderHook(() => useCardRound({ level: 1, nativeLang: 'en', targetLang: 'ru' }))
  await waitFor(() => expect(view.result.current.round).not.toBeNull())
  expect(view.result.current.loadError).toBe(false)
  const { card, correctSide } = view.result.current.round!
  act(() => { view.result.current.answer(correctSide) })
  expect(loadScores()).toEqual({ correct: 1, total: 1, streak: 1, bestStreak: 1 })
  expect(loadWordStats()[card.word]).toMatchObject({ correct: 1, wrong: 0 })
  view.unmount()
})
