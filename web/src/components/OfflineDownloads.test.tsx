import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { OFFLINE_CHANGE_EVENT } from '../services/offlineStorageChanges.ts'
import { OfflineDownloads } from './OfflineDownloads.tsx'
import { getOfflineInventory, removeOfflineLessons, type DownloadState, type OfflineInventory } from '../services/offlineDownloads.ts'

let progress: DownloadState
const listeners = new Set<() => void>()
vi.mock('../services/offlineStorage.ts', () => ({ offlineStorageSupported: () => true }))
vi.mock('../services/offlineDownloads.ts', () => ({
  getOfflineInventory: vi.fn(), removeOfflineLessons: vi.fn(), removeOfflineAudio: vi.fn(),
  cancelDownload: vi.fn(), downloadAudio: vi.fn(), downloadLessons: vi.fn(),
  getDownloadState: () => progress,
  subscribeDownloads: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
}))
const empty: OfflineInventory = { app: null, lessonBytes: 0, audio: [], bytes: 0, persisted: false }
const saved: OfflineInventory = { ...empty, bytes: 2048, lessonBytes: 2048, app: { version: '2026-12-12T00:00:00.000Z', cacheName: 'pack', assets: ['/'], bytes: 2048 } }
function setRunning(running: boolean) {
  act(() => { progress = { ...progress, running }; listeners.forEach(listener => listener()) })
}
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r }); return { promise, resolve } }
beforeEach(() => {
  vi.resetAllMocks(); listeners.clear()
  progress = { running: false, kind: 'lessons', done: 71, total: 71, saved: 0, unavailable: 0, message: 'All lessons saved for offline use. Audio is a separate download.', error: false }
  vi.mocked(getOfflineInventory).mockResolvedValue(saved)
  vi.mocked(removeOfflineLessons).mockResolvedValue()
})

it('gives the audio language selector an exact accessible label', async () => {
  render(<OfflineDownloads targetLang="ru" />)
  expect(screen.getByLabelText('Audio language', { exact: true })).toHaveValue('ru')
  await screen.findByRole('button', { name: 'Remove saved lessons' })
})

it('refreshes saved status when returning from another tab and clears stale data on read failure', async () => {
  render(<OfflineDownloads targetLang="ru" />)
  await screen.findByRole('button', { name: 'Remove saved lessons' })
  vi.mocked(getOfflineInventory).mockRejectedValueOnce(new Error('storage unavailable'))
  fireEvent.focus(window)
  await waitFor(() => expect(getOfflineInventory).toHaveBeenCalledTimes(2))
  await screen.findByText(/Downloads cannot be read/)
  expect(screen.queryByText(/^Saved ·/)).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Remove saved lessons' })).not.toBeInTheDocument()
})

it('does not restore an old inventory after a later removal finishes', async () => {
  render(<OfflineDownloads targetLang="ru" />)
  await screen.findByRole('button', { name: 'Remove saved lessons' })
  const stale = deferred<OfflineInventory>()
  vi.mocked(getOfflineInventory).mockReturnValueOnce(stale.promise).mockResolvedValueOnce(empty)
  setRunning(true); setRunning(false)
  await waitFor(() => expect(getOfflineInventory).toHaveBeenCalledTimes(2))
  fireEvent.click(screen.getByRole('button', { name: 'Remove saved lessons' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Remove saved lessons' })).not.toBeInTheDocument())
  await act(async () => stale.resolve(saved))
  expect(screen.queryByText(/^Saved ·/)).not.toBeInTheDocument()
})

it('replaces a previous download success with the removal result', async () => {
  render(<OfflineDownloads targetLang="ru" />)
  await screen.findByRole('button', { name: 'Remove saved lessons' })
  vi.mocked(getOfflineInventory).mockResolvedValueOnce(empty)
  fireEvent.click(screen.getByRole('button', { name: 'Remove saved lessons' }))
  await waitFor(() => expect(removeOfflineLessons).toHaveBeenCalledTimes(1))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Remove saved lessons' })).not.toBeInTheDocument())
  expect(screen.getByRole('status')).toHaveTextContent('Saved lesson files removed and automatic saving turned off. Learning progress is kept.')
  expect(screen.getByRole('status')).not.toHaveTextContent('All lessons saved')
  expect(screen.getByRole('status')).not.toHaveTextContent('71 / 71')
})


it('refreshes after another tab changes downloads without reloading the screen', async () => {
  render(<OfflineDownloads targetLang="ru" />)
  await screen.findByRole('button', { name: 'Remove saved lessons' })
  vi.mocked(getOfflineInventory).mockResolvedValueOnce(empty)
  fireEvent(window, new Event(OFFLINE_CHANGE_EVENT))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Remove saved lessons' })).not.toBeInTheDocument())
  expect(screen.getByRole('status')).toHaveTextContent('Saved files refreshed.')
  expect(screen.getByRole('status')).not.toHaveTextContent('All lessons saved')
})

it('does not keep claiming lessons are saved after a failed removal', async () => {
  render(<OfflineDownloads targetLang="ru" />)
  await screen.findByRole('button', { name: 'Remove saved lessons' })
  vi.mocked(removeOfflineLessons).mockRejectedValueOnce(new Error('storage denied'))
  fireEvent.click(screen.getByRole('button', { name: 'Remove saved lessons' }))
  await screen.findByText('Storage could not be updated. Try again.')
  expect(screen.queryByText(/^Saved ·/)).not.toBeInTheDocument()
  expect(screen.getByRole('status')).not.toHaveTextContent('All lessons saved')
})

it.each([
  { error: false, message: 'All lessons saved for offline use. Audio is a separate download.' },
  { error: true, message: 'Downloads are being managed in another tab. Wait for it to finish and try again.' },
])('preserves the local download result while refreshing inventory: $message', async ({ error, message }) => {
  progress = { ...progress, error, message }
  render(<OfflineDownloads targetLang="ru" />)
  await screen.findByRole('button', { name: 'Remove saved lessons' })
  vi.mocked(getOfflineInventory).mockResolvedValueOnce(empty)
  fireEvent(window, new CustomEvent(OFFLINE_CHANGE_EVENT, { detail: 'local' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Remove saved lessons' })).not.toBeInTheDocument())
  expect(screen.getByRole('status')).toHaveTextContent(message)
  expect(screen.getByRole('status')).not.toHaveTextContent('Saved files refreshed.')
})
