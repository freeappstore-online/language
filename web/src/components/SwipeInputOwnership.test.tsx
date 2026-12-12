import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { FlashcardsTab } from './FlashcardsTab.tsx'
import { dailyTotals, loadDailyStats } from '../services/dailyStats.ts'

vi.mock('../services/cloud.ts', () => ({ reportCardScore: vi.fn() }))
vi.mock('../services/sharedSpeech.ts', () => ({ lookupSharedSpeech: vi.fn().mockResolvedValue(null), warmSharedSpeechProfiles: vi.fn(), getKnownSharedSpeech: vi.fn().mockReturnValue(null) }))
vi.mock('../services/vocabulary.ts', async importOriginal => ({
  ...await importOriginal<typeof import('../services/vocabulary.ts')>(),
  loadLevel: vi.fn().mockResolvedValue([
    { word: 'water', emoji: '💧', translations: { en: 'water', ru: 'вода' } },
    { word: 'cat', emoji: '🐱', translations: { en: 'cat', ru: 'кот' } },
  ]),
}))
beforeEach(() => { localStorage.clear(); vi.spyOn(Math, 'random').mockReturnValue(0); vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined) })

function pointer(type: string, x: number, pointerId = 1, button = 0) {
  return Object.assign(new MouseEvent(type, { clientX: x, button, bubbles: true }), { pointerId, isPrimary: true })
}
async function cardView() {
  const view = render(<FlashcardsTab nativeLang="en" targetLang="ru" uiLang="en" audioEnabled={false}
    dictionaryDefaultView="dictionary" inputMode="keyboard" level={1} initialItem="water" listenOnly={false}
    correctDelay={10000} wrongDelay={10000} />)
  await screen.findByText('вода')
  const card = view.container.querySelector<HTMLElement>('[data-swipe-card]')!
  card.setPointerCapture = vi.fn()
  return { card, view }
}

it('does not grade a right-button drag on the actual Words card', async () => {
  const { card } = await cardView()
  fireEvent(card, pointer('pointerdown', 200, 1, 2))
  fireEvent(card, pointer('pointerup', 80, 1, 2))
  expect(dailyTotals(loadDailyStats()).points).toBe(0)
  expect(card).not.toHaveAttribute('data-result')
  fireEvent(card, pointer('pointerdown', 200))
  fireEvent(card, pointer('pointerup', 80))
  expect(dailyTotals(loadDailyStats()).points).toBe(1)
})

it('does not grade after capture is lost and preserves a later answer tap', async () => {
  const { card } = await cardView()
  fireEvent(card, pointer('pointerdown', 200))
  fireEvent(card, pointer('pointermove', 80))
  fireEvent(card, pointer('lostpointercapture', 80))
  fireEvent(card, pointer('pointerup', 80))
  expect(dailyTotals(loadDailyStats()).points).toBe(0)
  expect(card).toHaveStyle({ transform: 'translateX(0px) rotate(0deg)' })
  const choice = [...card.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes('water'))!
  fireEvent(choice, pointer('pointerdown', 100))
  fireEvent(choice, pointer('pointerup', 100))
  await act(async () => { fireEvent.click(choice, { detail: 1 }) })
  expect(dailyTotals(loadDailyStats()).points).toBe(1)
})
