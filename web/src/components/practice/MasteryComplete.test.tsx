import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MasteryComplete } from './MasteryComplete.tsx'
import { CompletionCategoriesContext, type CompletionCategories } from './completionContext.ts'
import { loadCategoryItems } from '../../services/categorySuggestions.ts'
import { masteryScope, recordMasterySuccess } from '../../services/mastery.ts'

vi.mock('../../services/categorySuggestions.ts', async importOriginal => ({
  ...await importOriginal<typeof import('../../services/categorySuggestions.ts')>(),
  loadCategoryItems: vi.fn(),
}))
const practice = { exercise: 'words' as const, nativeLang: 'en', targetLang: 'ru', inputMode: 'keyboard' as const, speechExercise: 'pronunciation' as const, masteryThreshold: 2 as const, lengthFilter: 'long' as const }
const context: CompletionCategories = { currentLevel: 1, levels: [1, 2, 3, 4, 5], practice, onChoose: vi.fn() }
const reset = vi.fn()
beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  vi.mocked(loadCategoryItems).mockImplementation(async level => level === 2 ? ['water'] : level === 3 ? [] : ['cat'])
})
const renderComplete = (value: CompletionCategories | null = context) => render(<CompletionCategoriesContext value={value}><MasteryComplete uiLang="en" onReset={reset} /></CompletionCategoriesContext>)

it('offers next available category and alternatives without resetting progress or automatically navigating', async () => {
  const scope = masteryScope(practice)
  recordMasterySuccess(scope, 'water')
  recordMasterySuccess(scope, 'water')
  const before = localStorage.getItem('freelang-mastery-v1')
  const view = renderComplete()
  expect(screen.getByText(/Finding categories/)).toBeVisible()
  const next = await screen.findByRole('button', { name: 'Next category: 4 · Society' })
  expect(screen.getByRole('button', { name: '5 · Nature' })).toBeVisible()
  expect(view.container.querySelector('[data-next-category="2"]')).toBeNull()
  expect(view.container.querySelector('[data-next-category="3"]')).toBeNull()
  expect(context.onChoose).not.toHaveBeenCalled()
  expect(reset).not.toHaveBeenCalled()
  fireEvent.click(next)
  expect(context.onChoose).toHaveBeenCalledExactlyOnceWith(4)
  expect(localStorage.getItem('freelang-mastery-v1')).toBe(before)
})

it('rechecks goal changes and keeps the final/all-complete state distinct from failed lookups', async () => {
  const scope = masteryScope(practice)
  for (const word of ['water', 'cat']) { recordMasterySuccess(scope, word); recordMasterySuccess(scope, word) }
  const view = renderComplete({ ...context, currentLevel: 5 })
  expect(await screen.findByText(/mastered all available categories/)).toBeVisible()
  expect(view.container.querySelector('[data-next-category]')).toBeNull()
  view.rerender(<CompletionCategoriesContext value={{ ...context, currentLevel: 5, practice: { ...practice, masteryThreshold: 3 } }}><MasteryComplete uiLang="en" onReset={reset} /></CompletionCategoriesContext>)
  expect(await screen.findByRole('button', { name: 'Next category: 1 · Basics' })).toBeVisible()
})

it('shows partial successful suggestions and retry guidance for failed categories', async () => {
  vi.mocked(loadCategoryItems).mockImplementation(async level => {
    if (level === 2) throw new Error('offline')
    return ['cat']
  })
  renderComplete()
  expect(await screen.findByText(/Some categories could not be checked/)).toBeVisible()
  expect(screen.queryByText(/mastered all available categories/)).toBeNull()
  expect(screen.getByRole('button', { name: 'Next category: 3 · Actions' })).toBeVisible()
  vi.mocked(loadCategoryItems).mockResolvedValue(['cat'])
  fireEvent.click(screen.getByRole('button', { name: 'Check categories again' }))
  expect(await screen.findByRole('button', { name: 'Next category: 2 · Daily Life' })).toBeVisible()
})

it('ignores stale suggestion results after the active context changes', async () => {
  let resolve!: (value: string[]) => void
  vi.mocked(loadCategoryItems).mockImplementation(() => new Promise(done => { resolve = done }))
  const view = renderComplete({ ...context, levels: [1, 2] })
  await waitFor(() => expect(loadCategoryItems).toHaveBeenCalled())
  view.rerender(<CompletionCategoriesContext value={null}><MasteryComplete uiLang="en" onReset={reset} /></CompletionCategoriesContext>)
  await act(async () => { resolve(['cat']) })
  expect(view.container.querySelector('[data-next-category]')).toBeNull()
  expect(context.onChoose).not.toHaveBeenCalled()
})

it('does not start category loading after completion unmounts during policy discovery', async () => {
  const view = renderComplete()
  view.unmount()
  await act(async () => {})
  expect(loadCategoryItems).not.toHaveBeenCalled()
})

it('keeps language-wide Alphabet/Syllables completion reset-only without loading themed categories', () => {
  renderComplete(null)
  expect(loadCategoryItems).not.toHaveBeenCalled()
  expect(screen.queryByText(/Continue in another category/)).toBeNull()
})

it('reads one mastery snapshot for the entire category scan', async () => {
  const read = vi.spyOn(Storage.prototype, 'getItem')
  try {
    renderComplete()
    await screen.findByRole('button', { name: 'Next category: 2 · Daily Life' })
    expect(read).toHaveBeenCalledExactlyOnceWith('freelang-mastery-v1')
  } finally { read.mockRestore() }
})
