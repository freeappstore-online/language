import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { LevelSelector } from './LevelSelector.tsx'
import { loadLevelInventory } from '../services/levelMastery.ts'
import { masteryScope, recordMasterySuccess, resetMastery } from '../services/mastery.ts'
import { wordMasteryKey } from '../services/wordMasteryKey.ts'

vi.mock('../services/levelMastery.ts', async importOriginal => ({
  ...await importOriginal<typeof import('../services/levelMastery.ts')>(),
  loadLevelInventory: vi.fn(),
}))

const inventory = { words: ['water'], spelling: ['water'], cloze: ['вода'], sentences: ['s1'] }
const context = { nativeLang: 'en', targetLang: 'ru', masteryThreshold: 2 as const }
const props = {
  currentLevel: 1, levels: [1, 2], deck: 'words' as const,
  alphabetAvailable: false, syllablesAvailable: false, uiLang: 'en', context,
  onLevelChange: vi.fn(), onDeckChange: vi.fn(),
}

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  vi.mocked(loadLevelInventory).mockResolvedValue(inventory)
})

it('loads inventories only after opening, shows percentages, and keeps a skill breakdown', async () => {
  render(<LevelSelector {...props} />)
  expect(loadLevelInventory).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '1 · Basics' }))
  const menu = screen.getByRole('dialog', { name: 'Level practice completion' })
  const level = await within(menu).findByRole('button', { name: '1 · Basics, 0%' })
  expect(level).toHaveAttribute('data-level-completion', '0')
  expect(within(menu).getByRole('button', { name: '2 · Daily Life, 0%' })).toBeInTheDocument()
  expect(loadLevelInventory).toHaveBeenCalledTimes(2)
  expect(loadLevelInventory).toHaveBeenCalledWith(1, 'ru', 'en')
  fireEvent.click(screen.getByText('Basics · Skill breakdown'))
  expect(within(menu).getByText('Say the word')).toBeVisible()
  expect(within(menu).getByText('Say the translation')).toBeVisible()
})

it('refreshes completion on successful turns and resets without restarting the selector', async () => {
  render(<LevelSelector {...props} />)
  fireEvent.click(screen.getByRole('button', { name: '1 · Basics' }))
  const menu = screen.getByRole('dialog')
  await within(menu).findByRole('button', { name: '1 · Basics, 0%' })
  const scope = masteryScope({ ...context, exercise: 'words', inputMode: 'keyboard' })
  act(() => recordMasterySuccess(scope, 'water'))
  expect(within(menu).getByRole('button', { name: '1 · Basics, 0%' })).toBeInTheDocument()
  act(() => recordMasterySuccess(scope, 'water'))
  await within(menu).findByRole('button', { name: '1 · Basics, 8%' })
  act(() => resetMastery(scope))
  await within(menu).findByRole('button', { name: '1 · Basics, 0%' })
  expect(loadLevelInventory).toHaveBeenCalledTimes(2)
})

it('recomputes for changed goals and languages without mixing saved progress', async () => {
  recordMasterySuccess(masteryScope({ ...context, exercise: 'words', inputMode: 'keyboard' }), 'water')
  const view = render(<LevelSelector {...props} />)
  fireEvent.click(screen.getByRole('button', { name: '1 · Basics' }))
  const menu = screen.getByRole('dialog')
  await within(menu).findByRole('button', { name: '1 · Basics, 0%' })
  view.rerender(<LevelSelector {...props} context={{ ...context, masteryThreshold: 1 }} />)
  await within(menu).findByRole('button', { name: '1 · Basics, 8%' })
  view.rerender(<LevelSelector {...props} context={{ ...context, nativeLang: 'ar', masteryThreshold: 1 }} />)
  await within(menu).findByRole('button', { name: '1 · Basics, 0%' })
})

it('loads pair-specific form inventories again when the native language changes', async () => {
  const card = { word: 'fire', emoji: '', translations: { en: 'fire', ru: 'огонь', ar: 'نار' } }
  for (const nativeLang of ['en', 'ar']) {
    const scope = masteryScope({ exercise: 'words', nativeLang, targetLang: 'ru', inputMode: 'keyboard' })
    recordMasterySuccess(scope, wordMasteryKey(card, nativeLang, 'ru'))
    recordMasterySuccess(scope, wordMasteryKey(card, nativeLang, 'ru'))
  }
  vi.mocked(loadLevelInventory).mockImplementation(async (_level, targetLang, nativeLang) => ({
    words: [wordMasteryKey(card, nativeLang ?? 'en', targetLang)], spelling: [], cloze: [], sentences: [],
  }))
  const view = render(<LevelSelector {...props} levels={[1]} />)
  fireEvent.click(screen.getByRole('button', { name: '1 · Basics' }))
  const menu = screen.getByRole('dialog')
  await within(menu).findByRole('button', { name: '1 · Basics, 33%' })
  view.rerender(<LevelSelector {...props} levels={[1]} context={{ ...context, nativeLang: 'ar' }} />)
  await waitFor(() => expect(loadLevelInventory).toHaveBeenCalledWith(1, 'ru', 'ar'))
  await within(menu).findByRole('button', { name: '1 · Basics, 33%' })
})

it('keeps menu keys away from practice shortcuts, selects a level, and restores trigger focus', async () => {
  render(<LevelSelector {...props} />)
  const shortcut = vi.fn()
  window.addEventListener('keydown', shortcut)
  window.addEventListener('keyup', shortcut)
  try {
    const trigger = screen.getByRole('button', { name: '1 · Basics' })
    trigger.focus()
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    const menu = screen.getByRole('dialog')
    const first = await within(menu).findByRole('button', { name: '1 · Basics, 0%' })
    expect(first).toHaveFocus()
    fireEvent.keyDown(first, { key: 'ArrowDown' })
    const second = within(menu).getByRole('button', { name: '2 · Daily Life, 0%' })
    expect(second).toHaveFocus()
    fireEvent.keyDown(second, { key: 'Enter' })
    fireEvent.keyUp(second, { key: 'Enter' })
    expect(shortcut).not.toHaveBeenCalled()
    fireEvent.click(second)
    expect(props.onLevelChange).toHaveBeenCalledWith(2)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(trigger).toHaveFocus()
    fireEvent.click(trigger)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(trigger).toHaveFocus()
    expect(props.onLevelChange).toHaveBeenCalledTimes(1)
  } finally {
    window.removeEventListener('keydown', shortcut)
    window.removeEventListener('keyup', shortcut)
  }
})

it('shows unavailable rather than zero after a failed inventory load and retries on reopening', async () => {
  vi.mocked(loadLevelInventory).mockRejectedValueOnce(new Error('offline'))
  render(<LevelSelector {...props} />)
  const trigger = screen.getByRole('button', { name: '1 · Basics' })
  fireEvent.click(trigger)
  await screen.findByRole('button', { name: '1 · Basics, Progress unavailable' })
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
  fireEvent.click(trigger)
  await screen.findByRole('button', { name: '1 · Basics, 0%' })
  await waitFor(() => expect(screen.queryByText('Progress unavailable')).toBeNull())
})
