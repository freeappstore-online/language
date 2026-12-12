import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { playSpeechFeedback } from '../services/speechFeedback.ts'
import * as vocabulary from '../services/vocabulary.ts'

vi.mock('../services/sharedSpeech.ts', () => ({
  lookupSharedSpeech: vi.fn().mockResolvedValue(null), warmSharedSpeechProfiles: vi.fn(), getKnownSharedSpeech: vi.fn().mockReturnValue(null),
}))
beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
})

it('explains unavailable choices without claiming mastery and keeps Speak mode available', async () => {
  const onlyCard = { word: 'water', emoji: '💧', translations: { en: 'water', ru: 'вода' } }
  const load = vi.spyOn(vocabulary, 'loadLevel').mockResolvedValue([onlyCard])
  try {
    const { FlashcardsTab } = await import('./FlashcardsTab.tsx')
    const props = {
      nativeLang: 'en', targetLang: 'ru', audioEnabled: false,
      dictionaryDefaultView: 'dictionary' as const, uiLang: 'en',
      level: 1, listenOnly: false,
    }
    const view = render(<FlashcardsTab {...props} inputMode="keyboard" />)
    expect(await screen.findByRole('status')).toHaveTextContent('No distinct answer choices are available')
    expect(screen.queryByText('You’ve mastered this deck')).toBeNull()
    expect(view.container.querySelector('.card-text-choices')).toBeNull()
    view.rerender(<FlashcardsTab {...props} inputMode="speak" />)
    await screen.findByRole('button', { name: 'Open meaning' })
    expect(view.container.querySelector('.card-text-prompt')).toHaveTextContent('вода')
    expect(view.container.querySelector('[data-word-translation]')).toHaveTextContent('water')
  } finally { load.mockRestore() }
})

vi.mock('../services/speechFeedback.ts', () => ({ playSpeechFeedback: vi.fn(() => 140) }))

it.each([
  { word: 'floor', level: 2, emoji: '🟫', illustrated: true },
  { word: 'water', level: 1, emoji: '💧', illustrated: false },
])('hides the $word picture in swipe mode and retains it in Speak mode', async ({ word, level, emoji, illustrated }) => {
  const { FlashcardsTab } = await import('./FlashcardsTab.tsx')
  const props = {
    nativeLang: 'en', targetLang: 'ru', audioEnabled: false,
    dictionaryDefaultView: 'dictionary' as const, uiLang: 'en',
    level, initialItem: word, listenOnly: false,
  }
  const { container, rerender } = render(<FlashcardsTab {...props} inputMode="keyboard" />)
  const dictionary = await screen.findByRole('button', { name: 'Open meaning' })
  expect(dictionary.querySelector('img')).toBeNull()
  expect(dictionary).not.toHaveTextContent(emoji)
  expect(container.querySelector('.card-text-prompt')).toBeVisible()

  rerender(<FlashcardsTab {...props} inputMode="keyboard" listenOnly />)
  expect(container.querySelector('.card-text-prompt')).toBeNull()
  expect(dictionary.querySelector('img')).toBeNull()
  expect(dictionary).not.toHaveTextContent(emoji)

  rerender(<FlashcardsTab {...props} inputMode="speak" />)
  const spokenDictionary = await screen.findByRole('button', { name: 'Open meaning' })
  if (illustrated) expect(spokenDictionary.querySelector('img')).toHaveAttribute('data-illustration', 'floor-surface')
  else expect(spokenDictionary).toHaveTextContent(emoji)
})

it('shows live speech cues and skips unscored cards in Speak mode', async () => {
  class Utterance {
    text: string
    onstart?: () => void
    onend?: () => void
    constructor(text: string) { this.text = text }
  }
  const start = vi.fn<() => void>()
  const stop = vi.fn()
  class Recognition {
    onstart?: () => void
    onend?: () => void
    start = start
    stop = stop
    abort = stop
  }
  const speak = vi.mocked(window.speechSynthesis.speak)
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  vi.stubGlobal('SpeechRecognition', Recognition)

  try {
    const { FlashcardsTab } = await import('./FlashcardsTab.tsx')
    const props = {
      nativeLang: 'en', targetLang: 'ru', audioEnabled: true,
      dictionaryDefaultView: 'dictionary' as const, uiLang: 'en',
      level: 1, levelLabel: 'Level 1', listenOnly: false,

      speechRate: 0.7,
    }
    const { container, rerender, unmount } = render(<FlashcardsTab {...props} inputMode="keyboard" />)
    await screen.findAllByText('←')
    await act(async () => { rerender(<FlashcardsTab {...props} inputMode="speak" />) })
    const status = screen.getByRole('status')
    const replay = screen.getByRole('button', { name: 'Speaker' })
    const mic = container.querySelector('[data-live]')
    expect(speak).not.toHaveBeenCalled()
    expect(start).not.toHaveBeenCalled()
    expect(status).toHaveClass('sr-only')
    expect(replay).toHaveAttribute('data-playing', 'false')

    fireEvent.click(replay)
    await waitFor(() => expect(speak).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ lang: 'ru-RU', rate: 0.7 })))
    expect(start).not.toHaveBeenCalled()
    expect(mic).toHaveAttribute('data-live', 'false')

    const [first] = speak.mock.calls[0]
    act(() => { first.onstart?.(new Event('start') as SpeechSynthesisEvent) })
    expect(replay).toHaveAttribute('data-playing', 'true')
    await act(async () => {
      first.onend?.(new Event('end') as SpeechSynthesisEvent)
    })
    expect(start).toHaveBeenCalledTimes(1)
    expect(speak).toHaveBeenCalledTimes(1)
    expect(replay).toHaveAttribute('data-playing', 'false')
    expect(mic).toHaveAttribute('data-live', 'false')

    act(() => { (start.mock.contexts[0] as Recognition).onstart?.() })
    expect(mic).toHaveAttribute('data-live', 'true')
    expect(status).toHaveTextContent('Repeat the word')

    act(() => { (start.mock.contexts[0] as Recognition).onend?.() })
    expect(mic).toHaveAttribute('data-live', 'false')
    await waitFor(() => expect(start).toHaveBeenCalledTimes(2))
    act(() => { (start.mock.contexts[1] as Recognition).onstart?.() })
    expect(mic).toHaveAttribute('data-live', 'true')

    act(() => replay.focus())
    fireEvent.click(replay, { detail: 1 })
    expect(stop).toHaveBeenCalled()
    await waitFor(() => expect(speak).toHaveBeenCalledTimes(2))
    expect(start).toHaveBeenCalledTimes(2)
    expect(mic).toHaveAttribute('data-live', 'false')

    const card = document.activeElement!
    expect(card).toHaveAttribute('aria-keyshortcuts', 'Space Enter')
    fireEvent.keyDown(card, { key: ' ' })
    await waitFor(() => expect(speak).toHaveBeenCalledTimes(3))
    fireEvent.keyDown(card, { key: 'Enter' })
    await waitFor(() => expect(speak).toHaveBeenCalledTimes(4))
    expect(speak.mock.calls[2][0].text).not.toEqual(speak.mock.calls[1][0].text)
    expect(speak.mock.calls[3][0].text).not.toEqual(speak.mock.calls[2][0].text)
    const { loadScores } = await import('../services/scores.ts')
    expect(loadScores().total).toBe(0)

    start.mockImplementationOnce(() => { throw new DOMException('Microphone denied', 'NotAllowedError') })
    await act(async () => {
      const [utterance] = speak.mock.calls[3]
      utterance.onend?.(new Event('end') as SpeechSynthesisEvent)
    })
    expect(start).toHaveBeenCalledTimes(3)
    expect(mic).toHaveAttribute('data-unavailable', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Restart this word' }))
    await waitFor(() => expect(speak).toHaveBeenCalledTimes(5))

    unmount()
    await act(async () => {
      const [utterance] = speak.mock.calls[4]
      utterance.onend?.(new Event('end') as SpeechSynthesisEvent)
    })
    expect(start).toHaveBeenCalledTimes(3)
  } finally {
    vi.unstubAllGlobals()
  }
})

it.each([
  { exercise: 'meaning', mode: 'hold', language: 'en-US', correct: false },
  { exercise: 'pronunciation', mode: 'auto', language: 'ru-RU', correct: true },
] as const)('recognizes and scores $exercise with $mode capture', async ({ exercise, mode, language, correct }) => {
  class Utterance {
    onend?: () => void
  }
  const start = vi.fn<() => void>()
  const stop = vi.fn<() => void>()
  class Recognition {
    lang = ''
    onstart?: () => void
    onend?: () => void
    onresult?: (event: { results: { 0: { transcript: string }; isFinal: boolean }[] }) => void
    start = start
    stop = stop
    abort = stop
  }
  const speak = vi.mocked(window.speechSynthesis.speak)
  speak.mockClear()
  vi.mocked(playSpeechFeedback).mockClear()
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
  vi.stubGlobal('SpeechRecognition', Recognition)

  try {
    const { FlashcardsTab } = await import('./FlashcardsTab.tsx')
    const { container, unmount } = render(<FlashcardsTab
      nativeLang="en" targetLang="ru" uiLang="en" level={1}
      dictionaryDefaultView="dictionary" audioEnabled inputMode="speak" micMode={mode}
      speechExercise={exercise} listenOnly={false}
    />)
    const replay = await screen.findByRole('button', { name: 'Speaker' })
    if (!speak.mock.calls.length) fireEvent.click(replay)
    await waitFor(() => expect(speak).toHaveBeenCalled())
    await act(async () => { speak.mock.lastCall?.[0].onend?.(new Event('end') as SpeechSynthesisEvent) })

    const mic = mode === 'hold' ? screen.getByRole('button', { name: 'Hold to speak' }) : null
    if (mic) {
      expect(start).not.toHaveBeenCalled()
      expect(mic).toHaveAttribute('data-ready', 'true')
      fireEvent.keyDown(mic, { key: ' ' })
    }
    await waitFor(() => expect(start).toHaveBeenCalledTimes(1))
    const recognition = start.mock.contexts[0] as Recognition
    expect(recognition.lang).toBe(language)
    act(() => {
      recognition.onstart?.()
      recognition.onresult?.({ results: [{ 0: { transcript: 'partial speech' }, isFinal: false }] })
    })
    const transcript = screen.getByLabelText('Recognized speech')
    expect(transcript).toHaveTextContent('partial speech')
    expect(transcript).toHaveAttribute('data-matched', 'false')
    expect(container.querySelector('[aria-keyshortcuts]')).toContainElement(transcript)
    expect(transcript.parentElement).toContainElement(container.querySelector('.card-text-reading'))
    expect(transcript.parentElement).not.toContainElement(container.querySelector('.card-text-prompt'))

    const heard = correct ? container.querySelector('.card-text-prompt')!.textContent! : 'deliberately incorrect answer'
    act(() => { recognition.onresult?.({ results: [{ 0: { transcript: heard }, isFinal: true }] }) })
    expect(transcript).toHaveTextContent(heard)
    expect(transcript).toHaveAttribute('data-matched', String(correct))
    if (mic) {
      expect(playSpeechFeedback).not.toHaveBeenCalled()
      fireEvent.keyUp(mic, { key: ' ' })
      expect(stop).toHaveBeenCalledTimes(1)
      act(() => recognition.onend?.())
    }
    expect(playSpeechFeedback).toHaveBeenCalledExactlyOnceWith(correct)
    expect(container.querySelector('[data-result]')).toHaveAttribute('data-result', correct ? 'correct' : 'wrong')
    if (correct) {
      expect(container.querySelector('[data-result="correct"]')).toHaveStyle({ opacity: '1' })
      await waitFor(() => expect(container.querySelector('.card-text-prompt')!.textContent).not.toBe(heard))
      expect(container.querySelector('[data-result]')).toBeNull()
    }
    unmount()
  } finally {
    vi.unstubAllGlobals()
  }
})

it.each([
  { targetLang: 'en', listenOnly: false },
  { targetLang: 'ru', listenOnly: true },
])('keeps recognized speech visible without a reading for $targetLang, listen first $listenOnly', async ({ targetLang, listenOnly }) => {
  const start = vi.fn<() => void>()
  class Recognition {
    onstart?: () => void
    onresult?: (event: { results: { 0: { transcript: string }; isFinal: boolean }[] }) => void
    start = start
    stop = vi.fn()
    abort = vi.fn()
  }
  vi.stubGlobal('SpeechRecognition', Recognition)

  try {
    const { FlashcardsTab } = await import('./FlashcardsTab.tsx')
    const { container, unmount } = render(<FlashcardsTab
      nativeLang="en" targetLang={targetLang} uiLang="en" level={1}
      dictionaryDefaultView="dictionary" audioEnabled={false} inputMode="speak"
      listenOnly={listenOnly}
    />)
    await waitFor(() => expect(start).toHaveBeenCalledTimes(1))
    const recognition = start.mock.contexts[0] as Recognition
    act(() => {
      recognition.onstart?.()
      recognition.onresult?.({ results: [{ 0: { transcript: 'partial speech' }, isFinal: false }] })
    })

    const transcript = screen.getByLabelText('Recognized speech')
    expect(transcript).toBeVisible()
    expect(transcript).toHaveTextContent('partial speech')
    expect(container.querySelector('.card-text-reading')).toBeNull()
    expect(transcript.parentElement?.querySelector('.card-text-prompt')).toBeNull()
    if (listenOnly) {
      expect(container.querySelector('.card-text-prompt')).toBeNull()
      expect(screen.getByText('Listen first')).toBeVisible()
    }
    unmount()
  } finally {
    vi.unstubAllGlobals()
  }
})

it.each(['freelang-flashcard-scores', 'freelang-word-stats'])(
  'advances a correctly spoken word when saving %s fails',
  async (blockedKey) => {
    class Utterance {
      onend?: () => void
    }
    const start = vi.fn<() => void>()
    const stop = vi.fn<() => void>()
    class Recognition {
      onstart?: () => void
      onend?: () => void
      onerror?: (event: { error: string }) => void
      onresult?: (event: { results: { 0: { transcript: string }; isFinal: boolean }[] }) => void
      start = start
      stop = stop
      abort = stop
    }
    const speak = vi.mocked(window.speechSynthesis.speak)
    speak.mockClear()
    vi.mocked(playSpeechFeedback).mockClear()
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
    vi.stubGlobal('SpeechRecognition', Recognition)
    let save: ReturnType<typeof vi.spyOn> | undefined

    try {
      const { FlashcardsTab } = await import('./FlashcardsTab.tsx')
      const { container, unmount } = render(<FlashcardsTab
        nativeLang="en" targetLang="ru" uiLang="en" level={1}
        dictionaryDefaultView="dictionary" audioEnabled inputMode="speak" micMode="auto"
        correctDelay={400}
        listenOnly={false}
      />)
      const replay = await screen.findByRole('button', { name: 'Speaker' })
      if (!speak.mock.calls.length) fireEvent.click(replay)
      await waitFor(() => expect(speak).toHaveBeenCalled())
      await act(async () => { speak.mock.lastCall?.[0].onend?.(new Event('end') as SpeechSynthesisEvent) })
      await waitFor(() => expect(start).toHaveBeenCalledTimes(1))
      const recognition = start.mock.contexts[0] as Recognition
      const firstWord = container.querySelector('.card-text-prompt')!.textContent!
      const setItem = Storage.prototype.setItem
      save = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
        if (key === blockedKey) throw new DOMException('Storage is full', 'QuotaExceededError')
        setItem.call(this, key, value)
      })
      vi.useFakeTimers()

      expect(() => act(() => {
        recognition.onstart?.()
        recognition.onresult?.({ results: [{ 0: { transcript: `${firstWord} extra words` }, isFinal: false }] })
      })).not.toThrow()
      expect(save).toHaveBeenCalledWith(blockedKey, expect.any(String))
      expect(playSpeechFeedback).toHaveBeenCalledExactlyOnceWith(true)
      expect(container.querySelector('[data-result="correct"]')).toBeVisible()

      act(() => { vi.advanceTimersByTime(399) })
      expect(container.querySelector('.card-text-prompt')).toHaveTextContent(firstWord)
      act(() => { vi.advanceTimersByTime(1) })
      const nextWord = container.querySelector('.card-text-prompt')!.textContent!
      expect(nextWord).not.toBe(firstWord)
      expect(container.querySelector('[data-result]')).toBeNull()

      act(() => {
        recognition.onresult?.({ results: [{ 0: { transcript: 'wrong late result' }, isFinal: true }] })
        recognition.onerror?.({ error: 'no-speech' })
        recognition.onend?.()
        vi.advanceTimersByTime(1100)
      })
      expect(playSpeechFeedback).toHaveBeenCalledExactlyOnceWith(true)
      expect(container.querySelector('.card-text-prompt')).toHaveTextContent(nextWord)
      expect(container.querySelector('[data-result]')).toBeNull()
      unmount()
    } finally {
      save?.mockRestore()
      vi.useRealTimers()
      vi.unstubAllGlobals()
    }
  },
)


it('keeps touch answers inside the swipe surface and grades a drag only once', async () => {
  localStorage.clear()
  const { FlashcardsTab } = await import('./FlashcardsTab.tsx')
  const { dailyTotals, loadDailyStats } = await import('../services/dailyStats.ts')
  const { container } = render(<FlashcardsTab
    nativeLang="en" targetLang="ru" audioEnabled={false} inputMode="keyboard"
    dictionaryDefaultView="dictionary" uiLang="en" level={1} initialItem="water"
    listenOnly={false} correctDelay={10000} wrongDelay={10000}
  />)
  await screen.findByText('вода')
  const card = container.querySelector<HTMLElement>('[data-swipe-card]')!
  const choices = [...card.querySelectorAll('.card-text-choices')]
  expect(choices).toHaveLength(2)
  const correct = choices.find(choice => choice.textContent === 'water')!
  const side = choices.indexOf(correct) === 0 ? -1 : 1
  card.setPointerCapture = vi.fn()
  fireEvent(card, new MouseEvent('pointerdown', { clientX: 200, bubbles: true }))
  fireEvent(card, new MouseEvent('pointermove', { clientX: 200 + side * 110, bubbles: true }))
  fireEvent(card, new MouseEvent('pointerup', { clientX: 200 + side * 110, bubbles: true }))
  fireEvent.click(correct.closest('button')!)
  expect(card).toHaveAttribute('data-result', 'correct')
  expect(dailyTotals(loadDailyStats())).toEqual({ correct: 1, failed: 0, points: 1 })
})

it('keeps touch choice taps separate from card audio', async () => {
  localStorage.clear()
  const { FlashcardsTab } = await import('./FlashcardsTab.tsx')
  const { speech } = await import('../services/speech.ts')
  const replay = vi.spyOn(speech, 'speakFromGesture').mockResolvedValue(undefined)
  const { container } = render(<FlashcardsTab
    nativeLang="en" targetLang="ru" audioEnabled inputMode="keyboard"
    dictionaryDefaultView="dictionary" uiLang="en" level={1} initialItem="water"
    listenOnly={false} correctDelay={10000} wrongDelay={10000}
  />)
  await screen.findByText('вода')
  const card = container.querySelector<HTMLElement>('[data-swipe-card]')!
  const correct = [...card.querySelectorAll('.card-text-choices')].find(choice => choice.textContent === 'water')!.closest('button')!
  const capture = vi.fn()
  correct.setPointerCapture = capture
  fireEvent(correct, new MouseEvent('pointerdown', { clientX: 200, bubbles: true }))
  fireEvent(correct, new MouseEvent('pointerup', { clientX: 200, bubbles: true }))
  expect(capture).toHaveBeenCalledTimes(1)
  expect(fireEvent.keyDown(correct, { key: 'Enter' })).toBe(true)
  fireEvent.click(correct)
  expect(card).toHaveAttribute('data-result', 'correct')
  expect(replay).not.toHaveBeenCalled()
  replay.mockRestore()
})
