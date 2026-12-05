import { act, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { recordDailyTurn } from '../../services/dailyStats.ts'
import { DailyStatsPanel } from './DailyStatsPanel.tsx'

beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 5, 12)) })
afterEach(() => vi.useRealTimers())

it('shows today, cumulative points, and newest-first daily completed turn counts', () => {
  recordDailyTurn('flashcards', true, new Date(2026, 11, 4, 12))
  recordDailyTurn('spelling', true, new Date(2026, 11, 4, 12))
  recordDailyTurn('cloze', false)
  render(<DailyStatsPanel uiLang="en" />)
  expect(screen.getByText('All exercises and levels · device-local days')).toBeInTheDocument()
  expect(within(screen.getByText('Today').parentElement!).getByText('-1')).toBeInTheDocument()
  expect(within(screen.getByText('Total points').parentElement!).getByText('+1')).toBeInTheDocument()
  const rows = within(screen.getByRole('table', { name: 'Daily scoring history' })).getAllByRole('row')
  expect(rows[1].querySelector('time')).toHaveAttribute('datetime', '2026-12-05')
  expect(rows[1]).toHaveTextContent('0')
  expect(rows[1]).toHaveTextContent('-1')
  expect(rows[2].querySelector('time')).toHaveAttribute('datetime', '2026-12-04')
  expect(rows[2]).toHaveTextContent('+2')
})

it('shows a clear empty history and updates Today at the next local midnight', () => {
  vi.setSystemTime(new Date(2026, 11, 5, 23, 59, 59))
  recordDailyTurn('sentences', true)
  const view = render(<DailyStatsPanel uiLang="en" />)
  expect(within(screen.getByText('Today').parentElement!).getByText('+1')).toBeInTheDocument()
  act(() => vi.advanceTimersByTime(1100))
  expect(within(screen.getByText('Today').parentElement!).getByText('0')).toBeInTheDocument()
  view.unmount()
  localStorage.clear()
  render(<DailyStatsPanel uiLang="en" />)
  expect(screen.getByText(/Complete a card to start your daily history/)).toBeInTheDocument()
  expect(screen.queryByRole('table')).toBeNull()
})
