import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SentencesTab } from './SpeakTab.tsx'
import { speech } from '../services/speech.ts'
import { playSpeechFeedback } from '../services/speechFeedback.ts'
import { loadSentenceStats } from '../services/sentenceStats.ts'
import { dailyTotals, loadDailyStats } from '../services/dailyStats.ts'
import { loadMastery, masteryScope, recordMasterySuccess } from '../services/mastery.ts'

vi.mock('../services/practiceContent.ts', () => ({
  loadPracticeDeck: vi.fn().mockResolvedValue([
    { id: 'dog', emoji: '🐶', text: { ru: 'Я вижу большую собаку.', en: 'I see a big dog.' } },
    { id: 'book', emoji: '📖', text: { ru: 'Ты читаешь новую книгу.', en: 'You read a new book.' } },
  ]),
  filterSentencesByLength: (sentences: unknown[], length: string) => length === 'long' ? sentences : [],
}))
vi.mock('../services/speech.ts', () => ({ speech: {
  speak: vi.fn().mockResolvedValue(undefined),
  speakFromGesture: (...args: [string, string, number?]) => speech.speak(...args), startListening: vi.fn(),
  stopListening: vi.fn(), cancelListening: vi.fn(), stopSpeaking: vi.fn(),
  subscribe: () => () => {}, state: { isListening: false, transcript: '', isSpeaking: false, error: null },
} }))
vi.mock('../services/speechFeedback.ts', () => ({ playSpeechFeedback: vi.fn(() => 140) }))
vi.mock('../services/cloud.ts', () => ({ reportSentenceScore: vi.fn().mockResolvedValue(null) }))

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.clearAllMocks() })

const props = {
  nativeLang: 'en', targetLang: 'ru', level: 1, levelLabel: 'Level 1',
  uiLang: 'en', lengthFilter: 'long' as const,
  onLengthFilterChange: vi.fn(),
}

function addTiles(words: string[]) {
  for (const word of words) fireEvent.click(within(screen.getByRole('group', { name: 'Available words' })).getByRole('button', { name: `Add word: ${word}` }))
}

const dogWords = ['Я', 'вижу', 'большую', 'собаку.']

it('builds a touch sentence without microphone, target reveal, transliteration or automatic audio', async () => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled />)
  await act(async () => {})
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('I see a big dog.')
  expect(screen.queryByText('Я вижу большую собаку.')).not.toBeInTheDocument()
  expect(view.container.querySelector('.card-text-reading')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Hold to speak' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Speaker' })).toBeNull()
  expect(speech.startListening).not.toHaveBeenCalled()
  expect(speech.speak).not.toHaveBeenCalled()
  const check = screen.getByRole('button', { name: 'Check' })
  expect(check).toBeDisabled()
  addTiles(['Я', 'вижу'])
  expect(check).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Remove word 1: Я' }))
  expect(within(screen.getByRole('group', { name: 'Your sentence' })).getAllByRole('button')).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
  expect(within(screen.getByRole('group', { name: 'Your sentence' })).queryAllByRole('button')).toHaveLength(0)
  addTiles(dogWords)
  expect(check).toBeEnabled()
  expect(check).toHaveFocus()
  fireEvent.click(check)
  fireEvent.click(check)
  expect(screen.getByRole('status')).toHaveTextContent('Correct sentence.')
  expect(screen.getByRole('button', { name: 'Я вижу большую собаку.' })).toBeInTheDocument()
  expect(loadSentenceStats().dog).toMatchObject({ attempts: 1, right: 1, lastScore: 100 })
  expect(dailyTotals(loadDailyStats())).toEqual({ correct: 1, failed: 0, points: 1 })
  expect(speech.startListening).not.toHaveBeenCalled()
  expect(speech.speak).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Speaker' }))
  expect(speech.speak).toHaveBeenCalledExactlyOnceWith('Я вижу большую собаку.', 'ru', 0.9)
  await act(async () => vi.advanceTimersByTimeAsync(400))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('You read a new book.')
  expect(within(screen.getByRole('group', { name: 'Your sentence' })).queryAllByRole('button')).toHaveLength(0)
})

it('uses exact full order for touch rather than the spoken partial-match threshold', async () => {
  render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} />)
  await act(async () => {})
  addTiles(['вижу', 'Я', 'большую', 'собаку.'])
  fireEvent.click(screen.getByRole('button', { name: 'Check' }))
  expect(screen.getByRole('status')).toHaveTextContent('Correct order shown above.')
  expect(loadSentenceStats().dog).toMatchObject({ attempts: 1, wrong: 1, lastScore: 0 })
  expect(dailyTotals(loadDailyStats())).toEqual({ correct: 0, failed: 1, points: -1 })
  const scope = masteryScope({ exercise: 'sentences', nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' })
  expect(loadMastery(scope)).toEqual({})
})

it('retries touch without revealing the answer and records only terminal success with Skip hidden', async () => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} attemptLimit={2} wrongDelay={700} showSkipButton={false} />)
  await act(async () => {})
  addTiles([...dogWords].reverse())
  fireEvent.click(screen.getByRole('button', { name: 'Check' }))
  expect(screen.getByRole('status')).toHaveTextContent('Try another order.')
  expect(screen.queryByText('Я вижу большую собаку.')).not.toBeInTheDocument()
  expect(view.container.querySelector('.card-text-reading')).toBeNull()
  expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled()
  expect(loadSentenceStats()).toEqual({})
  expect(dailyTotals(loadDailyStats()).points).toBe(0)
  await act(async () => vi.advanceTimersByTimeAsync(700))
  expect(within(screen.getByRole('group', { name: 'Your sentence' })).queryAllByRole('button')).toHaveLength(0)
  expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled()
  addTiles(dogWords)
  fireEvent.click(screen.getByRole('button', { name: 'Check' }))
  expect(loadSentenceStats().dog).toMatchObject({ attempts: 1, right: 1, lastScore: 100 })
  expect(dailyTotals(loadDailyStats())).toEqual({ correct: 1, failed: 0, points: 1 })
  expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull()
})

it.each([1, 2, 3] as const)('records one exhausted touch turn after %i wrong checks', async attemptLimit => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} attemptLimit={attemptLimit} wrongDelay={700} />)
  await act(async () => {})
  for (let attempt = 1; attempt <= attemptLimit; attempt++) {
    addTiles([...dogWords].reverse())
    fireEvent.click(screen.getByRole('button', { name: 'Check' }))
    if (attempt < attemptLimit) {
      expect(loadSentenceStats()).toEqual({})
      expect(screen.queryByText('Я вижу большую собаку.')).not.toBeInTheDocument()
    }
    await act(async () => vi.advanceTimersByTimeAsync(700))
  }
  expect(loadSentenceStats().dog).toMatchObject({ attempts: 1, wrong: 1, lastScore: 0 })
  expect(dailyTotals(loadDailyStats())).toEqual({ correct: 0, failed: 1, points: -1 })
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('You read a new book.')
})

it('retires touch sentences in their own scope and supports resetting the completed deck', async () => {
  const scope = masteryScope({ exercise: 'sentences', nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' })
  recordMasterySuccess(scope, 'book')
  render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} masteryThreshold={1} />)
  await act(async () => {})
  addTiles(dogWords)
  fireEvent.click(screen.getByRole('button', { name: 'Check' }))
  await act(async () => vi.advanceTimersByTimeAsync(400))
  expect(screen.getByRole('status')).toHaveTextContent('You’ve mastered this deck')
  expect(loadMastery(scope)).toEqual({ book: 1, dog: 1 })
  fireEvent.click(screen.getByRole('button', { name: 'Reset this exercise progress' }))
  await act(async () => {})
  expect(screen.getByRole('group', { name: 'Available words' })).toBeInTheDocument()
  expect(loadMastery(scope)).toEqual({})
})

it('keeps focused tile keyboard activation and ArrowDown from invoking sentence shortcuts', async () => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled />)
  await act(async () => {})
  const tile = screen.getByRole('button', { name: 'Add word: Я' })
  tile.focus()
  for (const key of ['Enter', ' ', 'ArrowRight']) expect(fireEvent.keyDown(tile, { key })).toBe(true)
  fireEvent.click(tile)
  expect(screen.getByRole('button', { name: 'Remove word 1: Я' })).toBeInTheDocument()
  fireEvent.keyDown(view.container.querySelector('.card-text-prompt')!, { key: 'ArrowDown' })
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('I see a big dog.')
  expect(speech.startListening).not.toHaveBeenCalled()
})

it.each([-110, 110])('skips a partially built sentence from its body swipe (%ipx) without scoring', async distance => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} />)
  await act(async () => {})
  addTiles(['Я'])
  const card = view.container.querySelector<HTMLElement>('[data-swipe-card]')!
  card.setPointerCapture = vi.fn()
  fireEvent(card, new MouseEvent('pointerdown', { clientX: 200, bubbles: true }))
  fireEvent(card, new MouseEvent('pointerup', { clientX: 200 + distance, bubbles: true }))
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('You read a new book.')
  expect(within(screen.getByRole('group', { name: 'Your sentence' })).queryAllByRole('button')).toHaveLength(0)
  expect(loadSentenceStats()).toEqual({})
  expect(dailyTotals(loadDailyStats()).points).toBe(0)
})

it('resets cancelled body drags and does not swipe when a tile is pressed', async () => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} />)
  await act(async () => {})
  const card = view.container.querySelector<HTMLElement>('[data-swipe-card]')!
  card.setPointerCapture = vi.fn()
  fireEvent(card, new MouseEvent('pointerdown', { clientX: 200, bubbles: true }))
  fireEvent(card, new MouseEvent('pointermove', { clientX: 310, bubbles: true }))
  fireEvent(card, new MouseEvent('pointercancel', { bubbles: true }))
  fireEvent(card, new MouseEvent('pointerup', { clientX: 350, bubbles: true }))
  expect(card.style.transform).toContain('translateX(0px)')
  const tile = screen.getByRole('button', { name: 'Add word: Я' })
  fireEvent(tile, new MouseEvent('pointerdown', { clientX: 200, bubbles: true }))
  fireEvent(tile, new MouseEvent('pointerup', { clientX: 350, bubbles: true }))
  fireEvent.click(tile)
  expect(screen.getByRole('button', { name: 'Remove word 1: Я' })).toBeInTheDocument()
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('I see a big dog.')
})

it('resets selected tiles on Skip and mounted context changes, cancelling old feedback timers', async () => {
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} initialItem="book" />)
  await act(async () => {})
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('You read a new book.')
  fireEvent.click(screen.getByRole('button', { name: 'Add word: Ты' }))
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('I see a big dog.')
  expect(loadSentenceStats()).toEqual({})
  addTiles(dogWords)
  fireEvent.click(screen.getByRole('button', { name: 'Check' }))
  view.rerender(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} initialItem="dog" level={2} />)
  await act(async () => {})
  await act(async () => vi.advanceTimersByTimeAsync(1100))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('I see a big dog.')
  expect(screen.queryByText('Я вижу большую собаку.')).not.toBeInTheDocument()
  expect(within(screen.getByRole('group', { name: 'Your sentence' })).queryAllByRole('button')).toHaveLength(0)
})

it('grades a spoken transcript containing constructor without crashing or stalling advancement', async () => {
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled={false} />)
  await act(async () => {})
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  act(() => capture[1]('constructor вижу'))
  expect(screen.getByText('25%')).toBeInTheDocument()
  expect(loadSentenceStats().dog).toMatchObject({ attempts: 1, lastScore: 25, right: 0, wrong: 1 })
  expect(dailyTotals(loadDailyStats())).toEqual({ correct: 0, failed: 1, points: -1 })
  const scope = masteryScope({ exercise: 'sentences', nativeLang: 'en', targetLang: 'ru', inputMode: 'speak' })
  expect(loadMastery(scope)).toEqual({})
  act(() => capture[1]('Я вижу большую собаку.'))
  expect(loadSentenceStats().dog.attempts).toBe(1)
  await act(async () => vi.advanceTimersByTimeAsync(1100))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты читаешь новую книгу.')
})


it('completes the sentence deck after the last scoped success and can resume with a higher goal', async () => {
  const scope = masteryScope({ exercise: 'sentences', nativeLang: 'en', targetLang: 'ru', inputMode: 'speak' })
  recordMasterySuccess(scope, 'book')
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled={false} masteryThreshold={1} />)
  await act(async () => {})
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу большую собаку.')
  act(() => vi.mocked(speech.startListening).mock.lastCall![1]('Я вижу большую собаку.'))
  await act(async () => vi.advanceTimersByTimeAsync(400))
  expect(screen.getByRole('status')).toHaveTextContent('You’ve mastered this deck')
  expect(loadMastery(scope)).toEqual({ book: 1, dog: 1 })
  expect(dailyTotals(loadDailyStats()).correct).toBe(1)
  view.rerender(<SentencesTab {...props} inputMode="speak" audioEnabled={false} masteryThreshold={2} />)
  await act(async () => {})
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу большую собаку.')
})

it('keeps sentence mastery separate by input mode and does not count skips or failed attempts', async () => {
  const scope = masteryScope({ exercise: 'sentences', nativeLang: 'en', targetLang: 'ru', inputMode: 'speak' })
  const touchScope = masteryScope({ exercise: 'sentences', nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' })
  recordMasterySuccess(touchScope, 'dog')
  recordMasterySuccess(touchScope, 'book')
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled={false} masteryThreshold={1} attemptLimit={2} />)
  await act(async () => {})
  fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
  await act(async () => vi.advanceTimersByTimeAsync(300))
  expect(loadMastery(scope)).toEqual({})
  act(() => vi.mocked(speech.startListening).mock.lastCall![1]('wrong'))
  await act(async () => vi.advanceTimersByTimeAsync(1100))
  act(() => vi.mocked(speech.startListening).mock.lastCall![1]('wrong'))
  await act(async () => vi.advanceTimersByTimeAsync(1100))
  expect(loadMastery(scope)).toEqual({})
  view.rerender(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} masteryThreshold={1} />)
  await act(async () => {})
  expect(screen.getByRole('status')).toHaveTextContent('You’ve mastered this deck')
  fireEvent.click(screen.getByRole('button', { name: 'Reset this exercise progress' }))
  await act(async () => {})
  expect(view.container.querySelector('.card-text-prompt')).toBeInTheDocument()
  expect(loadMastery(touchScope)).toEqual({})
})

it('retries an incomplete automatic sentence and advances once the attempt limit is reached', async () => {
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled={false} attemptLimit={2} wrongDelay={700} />)
  await act(async () => {})
  act(() => vi.mocked(speech.startListening).mock.lastCall![1]('Я вижу'))
  expect(loadSentenceStats()).toEqual({})
  expect(dailyTotals(loadDailyStats()).points).toBe(0)
  await act(async () => vi.advanceTimersByTimeAsync(700))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу большую собаку.')
  expect(view.container.querySelector('[data-result]')).toBeNull()
  expect(speech.startListening).toHaveBeenCalledTimes(2)
  act(() => vi.mocked(speech.startListening).mock.lastCall![1]('Я вижу'))
  await act(async () => vi.advanceTimersByTimeAsync(700))
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты читаешь новую книгу.')
  expect(loadSentenceStats().dog).toMatchObject({ attempts: 1, wrong: 1 })
  expect(dailyTotals(loadDailyStats())).toEqual({ correct: 0, failed: 1, points: -1 })
  view.unmount()
})

it.each(['auto', 'hold'] as const)('uses shared %s capture and completes a correct sentence once', async micMode => {
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled micMode={micMode} correctDelay={400} speechRate={0.7} />)
  await act(async () => {})
  expect(speech.speak).toHaveBeenCalledExactlyOnceWith('Я вижу большую собаку.', 'ru', 0.7)
  if (micMode === 'hold') {
    expect(speech.startListening).not.toHaveBeenCalled()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Hold to speak' }), { key: ' ' })
  }
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  expect(capture[0]).toBe('ru')
  act(() => capture[2]?.onInterim?.('Я вижу'))
  expect(screen.getByLabelText('Recognized speech')).toHaveAttribute('data-matched', 'false')
  expect(playSpeechFeedback).not.toHaveBeenCalled()
  act(() => capture[2]?.onInterim?.('Я вижу большую собаку. extra words'))
  expect(screen.getByLabelText('Recognized speech')).not.toHaveTextContent('extra')
  expect(view.container.querySelector('[data-result="correct"]')).toBeVisible()
  expect(screen.getByText('100%')).toBeInTheDocument()
  expect(playSpeechFeedback).toHaveBeenCalledExactlyOnceWith(true)
  act(() => {
    capture[1]('wrong late text')
    capture[2]?.onError?.('no-speech')
    capture[2]?.onEnd?.()
    vi.advanceTimersByTime(399)
  })
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу большую собаку.')
  await act(async () => { await vi.advanceTimersByTimeAsync(1) })
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты читаешь новую книгу.')
  expect(loadSentenceStats().dog).toMatchObject({ attempts: 1, right: 1, lastScore: 100 })
  view.unmount()
})

it('keeps per-word scoring for an incomplete final sentence', async () => {
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled wrongDelay={900} />)
  await act(async () => {})
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  act(() => capture[1]('Я вижу'))
  expect(screen.getByText('50%')).toBeInTheDocument()
  expect(view.container.querySelector('[data-result="wrong"]')).toBeVisible()
  expect(playSpeechFeedback).toHaveBeenCalledExactlyOnceWith(false)
  expect(loadSentenceStats().dog).toMatchObject({ attempts: 1, wrong: 1, lastScore: 50 })
  view.unmount()
})

it.each(['card', 'prompt', 'speaker'])('restarts capture safely when replaying the sentence from its %s', async target => {
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled />)
  await act(async () => {})
  const previousCapture = vi.mocked(speech.startListening).mock.lastCall!
  const card = view.container.querySelector('[aria-keyshortcuts]')!
  const button = target === 'card' ? card : target === 'prompt'
    ? view.container.querySelector('.card-text-prompt')! : screen.getByRole('button', { name: 'Speaker' })
  vi.mocked(speech.cancelListening).mockClear()
  fireEvent.click(button)
  await act(async () => {})
  expect(speech.cancelListening).toHaveBeenCalled()
  expect(speech.speak).toHaveBeenCalledTimes(2)
  expect(speech.startListening).toHaveBeenCalledTimes(2)
  expect(vi.mocked(speech.cancelListening).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(speech.speak).mock.invocationCallOrder[1])
  expect(card).toHaveFocus()
  act(() => previousCapture[2]?.onInterim?.('Я вижу большую собаку.'))
  expect(loadSentenceStats()).toEqual({})
  expect(playSpeechFeedback).not.toHaveBeenCalled()
  view.unmount()
})

it.each([' ', 'Enter'])('skips an unscored spoken sentence with %j and ignores its old recognition callbacks', async key => {
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled={false} />)
  await act(async () => {})
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  fireEvent.keyDown(view.container.querySelector('[aria-keyshortcuts]')!, { key })
  expect(speech.cancelListening).toHaveBeenCalled()
  act(() => capture[2]?.onInterim?.('Я вижу большую собаку.'))
  await act(async () => { await vi.advanceTimersByTimeAsync(300) })
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Ты читаешь новую книгу.')
  expect(loadSentenceStats()).toEqual({})
  expect(playSpeechFeedback).not.toHaveBeenCalled()
  view.unmount()
})

it('keeps microphone and other interactive Enter/Space events from skipping the spoken sentence', async () => {
  const view = render(<SentencesTab {...props} inputMode="speak" audioEnabled={false} micMode="hold" />)
  await act(async () => {})
  fireEvent.keyDown(view.container.querySelector('.card-text-prompt')!, { key: 'Enter' })
  fireEvent.keyDown(screen.getByRole('button', { name: 'Hold to speak' }), { key: ' ' })
  await act(async () => { await vi.advanceTimersByTimeAsync(300) })
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('Я вижу большую собаку.')
  expect(loadSentenceStats()).toEqual({})
  view.unmount()
})

it('keeps weighted Sentences selection valid when the clock moves backward', async () => {
  localStorage.setItem('freelang-sentence-stats', JSON.stringify({ dog: {
    attempts: 1, bestScore: 100, lastScore: 100, totalScore: 100,
    right: 1, wrong: 0, lastSeen: Date.now() + 100 * 86_400_000,
  } }))
  const view = render(<SentencesTab {...props} inputMode="keyboard" audioEnabled={false} />)
  await act(async () => {})
  expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('I see a big dog.')
})
