import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useVoiceCycle } from '../../hooks/useVoiceCycle.ts'
import { speech } from '../../services/speech.ts'
import { SpeechControls } from './SpeechControls.tsx'
import { PreferencesTab } from '../PreferencesTab.tsx'
import { loadSettings } from '../../services/settings.ts'
import type { FlashCardRound } from '../../types.ts'

vi.mock('../../services/speechRecognitionPolicy.ts', () => ({ requiresExplicitSpeechStart: () => true }))
vi.mock('../../services/speech.ts', () => ({ speech: {
  speak: vi.fn().mockResolvedValue(undefined), startListening: vi.fn(), stopListening: vi.fn(),
  cancelListening: vi.fn(), stopSpeaking: vi.fn(),
  state: { audioError: null, isSpeaking: false }, subscribe: vi.fn(() => () => {}),
} }))

afterEach(() => { vi.clearAllMocks(); localStorage.clear() })

const round: FlashCardRound = {
  card: { word: 'window', emoji: '🪟', translations: { ru: 'окно' } },
  correctSide: 'left', leftOption: 'window', rightOption: 'door',
}

function Controls({ micMode = 'auto', audioEnabled = false }: { micMode?: 'auto' | 'hold'; audioEnabled?: boolean }) {
  const voice = useVoiceCycle({
    round,
    targetLang: 'ru', nativeLang: 'en', audioEnabled, micMode, exercise: 'pronunciation',
    speechRate: 0.9, active: true, transitioning: false, onAnswer: vi.fn(),
  })
  return <SpeechControls voice={voice} uiLang="en" audioEnabled={audioEnabled} micMode={micMode} isSpeaking={false} />
}

it('points to the enabled speaker while the first prompt is waiting for a gesture', () => {
  vi.mocked(speech.speak).mockImplementationOnce(() => new Promise(() => {}))
  render(<Controls audioEnabled />)
  expect(screen.getByRole('button', { name: 'Speaker' })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Tap to speak' })).toBeDisabled()
  expect(screen.getByText('Tap the speaker to hear the prompt, then tap the mic to answer.')).toBeVisible()
  expect(screen.queryByText(/Tap the mic for each answer/)).toBeNull()
})

it('uses a tap instead of a hold on iOS Chrome and lets the user stop capture', () => {
  render(<Controls />)
  const microphone = screen.getByRole('button', { name: 'Tap to speak' })
  expect(microphone).toBeEnabled()
  expect(speech.startListening).not.toHaveBeenCalled()
  expect(screen.getByText(/Tap the mic for each answer/)).toBeVisible()
  fireEvent.pointerDown(microphone)
  fireEvent.pointerUp(microphone)
  expect(speech.startListening).not.toHaveBeenCalled()
  fireEvent.click(microphone)
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  const capture = vi.mocked(speech.startListening).mock.lastCall!
  act(() => capture[2]?.onStart?.())
  expect(screen.getByRole('button', { name: 'Stop listening' })).toBeEnabled()
  fireEvent.pointerUp(microphone)
  expect(speech.stopListening).not.toHaveBeenCalled()
  fireEvent.click(microphone)
  expect(speech.stopListening).toHaveBeenCalledTimes(1)
  act(() => capture[2]?.onEnd?.())
  expect(screen.getByRole('button', { name: 'Tap to speak' })).toBeEnabled()
  expect(speech.startListening).toHaveBeenCalledTimes(1)
})

it('preserves hold-to-speak when that preference is selected', () => {
  render(<Controls micMode="hold" />)
  const microphone = screen.getByRole('button', { name: 'Hold to speak' })
  expect(screen.queryByText(/Tap the mic for each answer/)).toBeNull()
  expect(speech.startListening).not.toHaveBeenCalled()
  fireEvent.keyDown(microphone, { key: 'Enter' })
  expect(speech.startListening).toHaveBeenCalledTimes(1)
  fireEvent.keyUp(microphone, { key: 'Enter' })
  expect(speech.stopListening).toHaveBeenCalledTimes(1)
})

it('explains the browser-specific Auto behavior without changing the stored preference', () => {
  const settings = loadSettings()
  const update = vi.fn()
  render(<PreferencesTab settings={settings} update={update} onClose={vi.fn()} />)
  const detail = screen.getByText('Tap to start listening; answers are checked automatically.')
  fireEvent.click(detail.closest('button')!)
  expect(update).toHaveBeenCalledWith({ flashcardMicMode: 'auto' })
  expect(settings.flashcardMicMode).toBe('auto')
})
