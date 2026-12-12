import { lazy, Suspense } from 'react'
import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { LessonLoadBoundary } from './LessonLoadBoundary.tsx'

it('contains a rejected screen chunk and recovers when navigating to another screen', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const FailedScreen = lazy(() => Promise.reject(new Error('Failed to fetch dynamically imported module')))
  try {
    const view = render(<LessonLoadBoundary key="cards"><Suspense fallback="Loading"><FailedScreen /></Suspense></LessonLoadBoundary>)
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded')
    expect(screen.getByRole('button', { name: 'Reload app' })).toBeInTheDocument()
    view.rerender(<LessonLoadBoundary key="preferences"><div>Preferences available</div></LessonLoadBoundary>)
    expect(screen.getByText('Preferences available')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  } finally { error.mockRestore() }
})
