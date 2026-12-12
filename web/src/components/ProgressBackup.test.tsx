import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ProgressBackup } from './ProgressBackup.tsx'
import { createProgressBackup, MAX_BACKUP_BYTES, serializeProgressBackup } from '../services/progressBackup.ts'
import { loadSettings } from '../services/settings.ts'

beforeEach(() => localStorage.clear())
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })
function file(text: string, name = 'language-progress.json') {
  const value = new File([text], name, { type: 'application/json' })
  Object.defineProperty(value, 'text', { configurable: true, value: async () => text })
  return value
}
function choose(value: File) {
  fireEvent.change(screen.getByLabelText('Choose a backup to restore'), { target: { files: [value] } })
}

it('previews without writing, cancels without loss, then restores and reloads only on explicit confirmation', async () => {
  const settings = loadSettings()
  const backup = createProgressBackup({ ...settings, targetLang: 'ru' })
  localStorage.setItem('freelang-settings', JSON.stringify({ ...settings, targetLang: 'fr' }))
  const reload = vi.fn()
  render(<ProgressBackup settings={settings} onReload={reload} />)
  const text = serializeProgressBackup(backup)
  choose(file(text))
  await screen.findByText('language-progress.json')
  expect(JSON.parse(localStorage.getItem('freelang-settings')!).targetLang).toBe('fr')
  expect(reload).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Cancel restore' }))
  expect(screen.queryByText('language-progress.json')).not.toBeInTheDocument()
  choose(file(text))
  await screen.findByText('language-progress.json')
  fireEvent.click(screen.getByRole('button', { name: 'Replace local progress and reload' }))
  expect(JSON.parse(localStorage.getItem('freelang-settings')!).targetLang).toBe('ru')
  expect(reload).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('button', { name: 'Reload app' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Export progress' })).toBeDisabled()
})

it('rejects invalid and oversized files without presenting a restore action', async () => {
  render(<ProgressBackup settings={loadSettings()} />)
  choose(file('{bad'))
  expect(await screen.findByRole('alert')).toHaveTextContent('not valid JSON')
  expect(screen.queryByRole('button', { name: 'Replace local progress and reload' })).not.toBeInTheDocument()
  const oversized = file('unused')
  Object.defineProperty(oversized, 'size', { value: MAX_BACKUP_BYTES + 1 })
  const text = vi.spyOn(oversized, 'text')
  choose(oversized)
  expect(screen.getByRole('alert')).toHaveTextContent('5 MB')
  expect(text).not.toHaveBeenCalled()
})

it('shows storage failure and never reloads after a failed replacement', async () => {
  const settings = loadSettings()
  const text = serializeProgressBackup(createProgressBackup(settings))
  const reload = vi.fn()
  render(<ProgressBackup settings={settings} onReload={reload} />)
  choose(file(text))
  await screen.findByText('language-progress.json')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
  fireEvent.click(screen.getByRole('button', { name: 'Replace local progress and reload' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Restore failed')
  expect(reload).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Replace local progress and reload' })).toBeEnabled()
})

it('exports the active settings to a named JSON download', () => {
  const settings = { ...loadSettings(), targetLang: 'ru' }
  const objectUrl = vi.fn(() => 'blob:backup')
  const NativeURL = URL
  vi.stubGlobal('URL', class extends NativeURL { static createObjectURL = objectUrl; static revokeObjectURL = vi.fn() })
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    expect(this.download).toMatch(/^language-progress-\d{4}-\d{2}-\d{2}\.json$/)
    expect(this.href).toBe('blob:backup')
  })
  render(<ProgressBackup settings={settings} />)
  fireEvent.click(screen.getByRole('button', { name: 'Export progress' }))
  expect(click).toHaveBeenCalledTimes(1)
  expect(objectUrl).toHaveBeenCalledWith(expect.any(Blob))
  expect(screen.getByRole('status')).toHaveTextContent('Backup file prepared')
})

it('ignores a file result that completes after the component unmounts', async () => {
  const settings = loadSettings()
  const backup = serializeProgressBackup(createProgressBackup(settings))
  let finish!: (text: string) => void
  const delayed = file('')
  Object.defineProperty(delayed, 'text', { value: () => new Promise<string>(resolve => { finish = resolve }) })
  const view = render(<ProgressBackup settings={settings} />)
  choose(delayed)
  expect(screen.getByRole('status')).toHaveTextContent('Checking backup')
  view.unmount()
  finish(backup)
  await waitFor(() => expect(screen.queryByText('language-progress.json')).not.toBeInTheDocument())
})
