import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import level3 from '../data/sentences3.ts'
import { ClozeTab } from './ClozeTab.tsx'
import { loadMastery, masteryScope, recordMasterySuccess } from '../services/mastery.ts'
import { dailyTotals, loadDailyStats } from '../services/dailyStats.ts'
import { loadClozeStats } from '../services/clozeStats.ts'

vi.mock('../services/practiceContent.ts', () => ({ loadPracticeDeck: vi.fn(async () => level3) }))
vi.mock('../services/speech.ts', () => ({ speech: {
  subscribe: () => () => {},
  state: { isListening: false, isSpeaking: false, transcript: '', error: null, audioError: null },
  cancelListening: vi.fn(), stopListening: vi.fn(), stopSpeaking: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
} }))

const props = { nativeLang: 'en', targetLang: 'es', level: 3, uiLang: 'en', inputMode: 'keyboard' as const,
  audioEnabled: false, initialItem: 's3_14', masteryThreshold: 1 as const, correctDelay: 0 }
const scope = masteryScope({ exercise: 'cloze', nativeLang: 'en', targetLang: 'es', inputMode: 'keyboard' })

beforeEach(() => { localStorage.clear(); vi.spyOn(Math, 'random').mockReturnValue(0) })
afterEach(() => vi.restoreAllMocks())

it('opens the selected single-word sentence and records its answer against that sentence', async () => {
  render(<ClozeTab {...props} />)
  expect(await screen.findByText('Look at me')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /Mírame/ }))
  await waitFor(() => expect(loadMastery(scope).mírame).toBe(1))
  expect(loadClozeStats().s3_14).toMatchObject({ attempts: 1, right: 1 })
  expect(dailyTotals(loadDailyStats()).correct).toBe(1)
})

it('does not open a mastered selected sentence while other gaps remain playable', async () => {
  recordMasterySuccess(scope, 'mírame')
  const view = render(<ClozeTab {...props} />)
  await waitFor(() => expect(view.container.querySelector('[data-cloze-gap]')).toBeInTheDocument())
  expect(screen.queryByText('Look at me')).not.toBeInTheDocument()
})
