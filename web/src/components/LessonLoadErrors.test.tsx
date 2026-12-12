import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { FlashcardsTab } from './FlashcardsTab.tsx'
import { MissingLetterTab } from './MissingLetterTab.tsx'
import { ClozeTab } from './ClozeTab.tsx'
import { SentencesTab } from './SpeakTab.tsx'
import { StatsTab } from './StatsTab.tsx'
import { loadLevel } from '../services/vocabulary.ts'
import { loadPracticeDeck } from '../services/practiceContent.ts'

vi.mock('../services/vocabulary.ts', async importOriginal => ({
  ...await importOriginal<typeof import('../services/vocabulary.ts')>(), loadLevel: vi.fn(),
}))
vi.mock('../services/practiceContent.ts', async importOriginal => ({
  ...await importOriginal<typeof import('../services/practiceContent.ts')>(), loadPracticeDeck: vi.fn(),
}))
vi.mock('../services/speech.ts', () => ({ speech: {
  speak: vi.fn(), speakFromGesture: vi.fn(), stopSpeaking: vi.fn(), cancelListening: vi.fn(), stopListening: vi.fn(),
  subscribe: () => () => {}, state: { isListening: false, transcript: '', isSpeaking: false, error: null },
} }))
const base = { nativeLang: 'en', targetLang: 'ru', uiLang: 'en', level: 21, inputMode: 'keyboard' as const, audioEnabled: false }
beforeEach(() => {
  localStorage.clear()
  vi.mocked(loadLevel).mockReset().mockRejectedValue(new Error('offline'))
  vi.mocked(loadPracticeDeck).mockReset().mockRejectedValue(new Error('offline'))
})

it.each([
  ['Words', () => <FlashcardsTab {...base} dictionaryDefaultView="dictionary" listenOnly={false} />],
  ['Spelling', () => <MissingLetterTab {...base} />],
  ['Missing word', () => <ClozeTab {...base} />],
  ['Sentences', () => <SentencesTab {...base} lengthFilter="long" onLengthFilterChange={() => {}} />],
  ['Stats', () => <StatsTab {...base} mode="flashcards" onModeChange={() => {}} levelOptions={[1, 21]} onLevelChange={() => {}} lengthFilter="long" onLengthFilterChange={() => {}} onClose={() => {}} onPracticeItem={() => {}} />],
])('%s explains unavailable lessons and offers retry and reload instead of indefinite loading', async (_name, element) => {
  render(element())
  expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded')
  expect(screen.getByRole('button', { name: 'Reload app' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  const loader = _name === 'Missing word' || _name === 'Sentences' ? loadPracticeDeck : loadLevel
  expect(loader).toHaveBeenCalledTimes(2)
  expect(localStorage.getItem('freelang-daily-stats')).toBeNull()
})
