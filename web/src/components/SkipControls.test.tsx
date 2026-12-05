import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { FlashcardsTab } from './FlashcardsTab.tsx'
import { MissingLetterTab } from './MissingLetterTab.tsx'
import { ClozeTab } from './ClozeTab.tsx'
import { SentencesTab } from './SpeakTab.tsx'
import { AlphabetTab } from './AlphabetTab.tsx'
import { speech } from '../services/speech.ts'
import type { PracticeInputMode } from '../services/settings.ts'

vi.mock('../services/speech.ts', () => ({ speech: {
  speak: vi.fn().mockResolvedValue(undefined),
  speakFromGesture: (...args: [string, string, number?]) => speech.speak(...args), startListening: vi.fn(),
  stopListening: vi.fn(), cancelListening: vi.fn(), stopSpeaking: vi.fn(),
  subscribe: () => () => {}, state: { isListening: false, transcript: '', isSpeaking: false, error: null },
} }))
vi.mock('../services/speechFeedback.ts', () => ({ playSpeechFeedback: vi.fn(() => 140) }))

const sections = ['words', 'spelling', 'cloze', 'sentences', 'alphabet', 'syllables'] as const
type Section = typeof sections[number]
const modes = sections.flatMap(section => (['keyboard', 'speak'] as const).map(inputMode => ({ section, inputMode })))

function practice(section: Section, inputMode: PracticeInputMode, showSkipButton: boolean) {
  const shared = { targetLang: 'ru', uiLang: 'en', audioEnabled: false, inputMode, showSkipButton }
  const cards = { ...shared, nativeLang: 'en', level: 1 }
  switch (section) {
    case 'words': return <FlashcardsTab {...cards} dictionaryDefaultView="dictionary" listenOnly={false} />
    case 'spelling': return <MissingLetterTab {...cards} />
    case 'cloze': return <ClozeTab {...cards} />
    case 'sentences': return <SentencesTab {...cards} lengthFilter="long" onLengthFilterChange={() => {}} />
    case 'alphabet': return <AlphabetTab {...shared} rate={0.9} />
    case 'syllables': return <AlphabetTab {...shared} rate={0.9} deckType="syllables" />
  }
}

beforeEach(() => { localStorage.clear() })
afterEach(() => { vi.clearAllMocks() })

it.each(modes)('shows or hides a single Skip control in $section $inputMode mode', async ({ section, inputMode }) => {
  const view = render(practice(section, inputMode, true))
  await screen.findByRole('button', { name: 'Skip' })
  expect(screen.getAllByRole('button', { name: 'Skip' })).toHaveLength(1)
  expect(screen.queryByRole('button', { name: 'Next card' })).toBeNull()

  view.rerender(practice(section, inputMode, false))
  expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Next card' })).toBeNull()
  view.unmount()
})

it.each(sections)('skips %s without recording an answer and cancels ongoing speech', async section => {
  const view = render(practice(section, 'speak', true))
  const skip = await screen.findByRole('button', { name: 'Skip' })
  await waitFor(() => expect(view.container.querySelector('.card-text-prompt')?.textContent).toBeTruthy())
  const original = view.container.querySelector('.card-text-prompt')!.textContent
  const storedBefore = { ...localStorage }
  vi.mocked(speech.cancelListening).mockClear()
  vi.mocked(speech.stopSpeaking).mockClear()

  fireEvent.click(skip)
  await waitFor(() => expect(view.container.querySelector('.card-text-prompt')?.textContent).not.toBe(original))
  expect(localStorage).toMatchObject(storedBefore)
  expect(Object.keys(localStorage)).toEqual(Object.keys(storedBefore))
  expect(speech.cancelListening).toHaveBeenCalled()
  expect(speech.stopSpeaking).toHaveBeenCalled()
  view.unmount()
})
