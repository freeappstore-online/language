import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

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
      showStats: false, onShowStatsChange: vi.fn(),
      speechRate: 0.7,
    }
    const { container, rerender, unmount } = render(<FlashcardsTab {...props} inputMode="keyboard" />)
    await screen.findAllByText('←')
    rerender(<FlashcardsTab {...props} inputMode="speak" />)
    const status = screen.getByRole('status')
    const replay = screen.getByRole('button', { name: 'Speaker' })
    const mic = container.querySelector('[data-live]')
    expect(speak).not.toHaveBeenCalled()
    expect(start).not.toHaveBeenCalled()
    expect(status).toHaveClass('sr-only')
    expect(replay).toHaveAttribute('data-playing', 'false')

    fireEvent.click(replay)
    expect(speak).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ lang: 'ru', rate: 0.7 }))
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
    expect(speak).toHaveBeenCalledTimes(2)
    expect(start).toHaveBeenCalledTimes(2)
    expect(mic).toHaveAttribute('data-live', 'false')

    const card = document.activeElement!
    expect(card).toHaveAttribute('aria-keyshortcuts', 'Space Enter')
    fireEvent.keyDown(card, { key: ' ' })
    expect(speak).toHaveBeenCalledTimes(3)
    fireEvent.keyDown(card, { key: 'Enter' })
    expect(speak).toHaveBeenCalledTimes(4)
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
    expect(speak).toHaveBeenCalledTimes(5)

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
