import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import App from './App.tsx'

vi.mock('./services/cloud.ts', () => ({ reportCardScore: vi.fn() }))
vi.mock('./services/speech.ts', () => ({ speech: {
  subscribe: () => () => {}, state: { isListening: false, isSpeaking: false, transcript: '', error: null, audioError: null },
  cancelListening: vi.fn(), stopListening: vi.fn(), stopSpeaking: vi.fn(), speak: vi.fn().mockResolvedValue(undefined),
} }))

beforeEach(() => { localStorage.clear(); window.history.replaceState(null, '', '/cards') })

it('renders practice after malformed saved preferences instead of failing a render-time lookup', async () => {
  localStorage.setItem('freelang-settings', JSON.stringify({ cardDelay: 'broken', targetLang: null, nativeLang: {}, cardLevel: 'unknown', flashcardAudio: false }))
  const { container } = render(<App />)
  expect(await screen.findByRole('button', { name: 'Preferences' })).toBeInTheDocument()
  expect(await screen.findByText('Correct answers: 0 / 2')).toBeInTheDocument()
  expect(container.querySelector('[data-swipe-card]')).toBeInTheDocument()
})
