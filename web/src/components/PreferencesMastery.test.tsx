import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { PreferencesTab } from './PreferencesTab.tsx'
import { useSettings } from '../hooks.ts'
import { loadSettings } from '../services/settings.ts'

vi.mock('./AudioTestControls.tsx', () => ({ AudioTestControls: () => null }))
beforeEach(() => localStorage.clear())

function Preferences() {
  const { settings, update } = useSettings()
  return <PreferencesTab settings={settings} update={update} onClose={() => {}} />
}

it('offers one to five correct answers and restores the saved mastery goal', () => {
  const view = render(<Preferences />)
  const goal = within(screen.getByRole('group', { name: 'Correct answers to master' }))
  expect(goal.getByRole('button', { name: '2' })).toHaveAttribute('aria-pressed', 'true')
  expect(goal.getAllByRole('button')).toHaveLength(5)
  fireEvent.click(goal.getByRole('button', { name: '5' }))
  expect(loadSettings().masteryThreshold).toBe(5)
  expect(goal.getByRole('button', { name: '5' })).toHaveAttribute('aria-pressed', 'true')
  view.unmount()
  render(<Preferences />)
  expect(within(screen.getByRole('group', { name: 'Correct answers to master' }))
    .getByRole('button', { name: '5' })).toHaveAttribute('aria-pressed', 'true')
})
