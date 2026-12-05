import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { StatsTab } from './StatsTab.tsx'

vi.mock('../services/vocabulary.ts', () => ({ loadLevel: vi.fn().mockResolvedValue([
  { word: 'cat', emoji: '🐈', translations: { en: 'cat', es: 'gato' } },
]) }))
vi.mock('../services/practiceContent.ts', () => ({
  loadPracticeDeck: vi.fn().mockResolvedValue([
    { id: 'short', emoji: '🐈', text: { en: 'A cat', es: 'Un gato' } },
    { id: 'long', emoji: '🐕', text: { en: 'I can see a dog', es: 'Yo veo un perro' } },
  ]),
  filterSentencesByLength: (sentences: { id: string }[], length: string) => sentences.filter(sentence => sentence.id === length),
}))
const props = {
  onModeChange: vi.fn(), level: 1, levelOptions: [1, 2], onLevelChange: vi.fn(),
  nativeLang: 'en', targetLang: 'es', uiLang: 'en', lengthFilter: 'short' as const,
  onLengthFilterChange: vi.fn(), onClose: vi.fn(), onPracticeItem: vi.fn(),
}
beforeEach(() => { localStorage.clear(); vi.clearAllMocks() })

it('shows Spelling scores on the dedicated page and practices the selected word', async () => {
  localStorage.setItem('freelang-spelling-scores', JSON.stringify({ correct: 3, total: 4, streak: 2, bestStreak: 3 }))
  localStorage.setItem('freelang-flashcard-scores', JSON.stringify({ correct: 9, total: 10, streak: 9, bestStreak: 9 }))
  render(<StatsTab {...props} mode="spelling" />)
  const word = await screen.findByRole('button', { name: /gato cat/ })
  expect(screen.getByText('75%')).toBeInTheDocument()
  expect(screen.getByText('3/4')).toBeInTheDocument()
  expect(screen.queryByText('90%')).toBeNull()
  fireEvent.click(word)
  expect(props.onPracticeItem).toHaveBeenCalledWith('spelling', 'cat')
  fireEvent.click(screen.getByRole('button', { name: 'Back to Spelling' }))
  expect(props.onClose).toHaveBeenCalledOnce()
  fireEvent.change(screen.getByLabelText('Exercise'), { target: { value: 'cloze' } })
  expect(props.onModeChange).toHaveBeenCalledWith('cloze')
  fireEvent.change(screen.getByLabelText('Level'), { target: { value: '2' } })
  expect(props.onLevelChange).toHaveBeenCalledWith(2)
})

it('keeps Cloze statistics separate and shows all its sentences', async () => {
  localStorage.setItem('freelang-cloze-stats', JSON.stringify({ short: { attempts: 1, totalScore: 100, right: 1, wrong: 0, bestScore: 100 } }))
  render(<StatsTab {...props} mode="cloze" />)
  const sentence = await screen.findByRole('button', { name: /Un gato A cat/ })
  expect(screen.getByRole('button', { name: /Yo veo un perro/ })).toBeInTheDocument()
  expect(sentence).toHaveTextContent('100%')
  fireEvent.click(sentence)
  expect(props.onPracticeItem).toHaveBeenCalledWith('cloze', 'short')
})

it('filters Sentences stats by length and preserves selected sentence identity', async () => {
  render(<StatsTab {...props} mode="sentences" />)
  const sentence = await screen.findByRole('button', { name: /Un gato A cat/ })
  expect(screen.queryByRole('button', { name: /Yo veo un perro/ })).toBeNull()
  fireEvent.click(sentence)
  expect(props.onPracticeItem).toHaveBeenCalledWith('sentences', 'short')
  fireEvent.click(screen.getByRole('button', { name: 'Long' }))
  expect(props.onLengthFilterChange).toHaveBeenCalledWith('long')
})
