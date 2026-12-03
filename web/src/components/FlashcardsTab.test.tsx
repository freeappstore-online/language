import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

it('enables Speak mode once and waits for the spoken card before starting the microphone', async () => {
  class Utterance {
    onend?: () => void
  }
  const start = vi.fn()
  const stop = vi.fn()
  class Recognition {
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
    const { rerender, unmount } = render(<FlashcardsTab {...props} inputMode="keyboard" />)
    await screen.findAllByText('←')
    rerender(<FlashcardsTab {...props} inputMode="speak" />)
    const status = screen.getByRole('status')
    const replay = screen.getByRole('button', { name: 'Speaker' })
    expect(speak).not.toHaveBeenCalled()
    expect(start).not.toHaveBeenCalled()

    fireEvent.click(replay)
    expect(speak).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ lang: 'ru', rate: 0.7 }))
    expect(start).not.toHaveBeenCalled()

    await act(async () => {
      const [utterance] = speak.mock.calls[0]
      utterance.onend?.(new Event('end') as SpeechSynthesisEvent)
    })
    expect(start).toHaveBeenCalledTimes(1)
    expect(speak).toHaveBeenCalledTimes(1)
    expect(status).toHaveTextContent('Repeat the word')

    fireEvent.click(replay)
    expect(stop).toHaveBeenCalled()
    expect(speak).toHaveBeenCalledTimes(2)
    expect(start).toHaveBeenCalledTimes(1)

    unmount()
    await act(async () => {
      const [utterance] = speak.mock.calls[1]
      utterance.onend?.(new Event('end') as SpeechSynthesisEvent)
    })
    expect(start).toHaveBeenCalledTimes(1)
  } finally {
    vi.unstubAllGlobals()
  }
})
