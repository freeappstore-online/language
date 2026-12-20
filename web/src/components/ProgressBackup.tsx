import { useEffect, useId, useRef, useState } from 'react'
import type { Settings } from '../services/settings.ts'
import { backupSummary, createProgressBackup, MAX_BACKUP_BYTES, parseProgressBackup, restoreProgressBackup, serializeProgressBackup, type ProgressBackup as Backup } from '../services/progressBackup.ts'
import { settingsPanelFrame } from './settingsPanelFrame.ts'

const button = 'rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--glass-hover)] disabled:opacity-50'
const reloadApp = () => window.location.reload()

export function ProgressBackup({ settings, onReload = reloadApp }: { settings: Settings; onReload?: () => void }) {
  const inputId = useId()
  const [preview, setPreview] = useState<{ name: string; backup: Backup } | null>(null)
  const [loading, setLoading] = useState(false)
  const [restored, setRestored] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)
  const epoch = useRef(0)
  useEffect(() => () => { epoch.current++ }, [])

  const showError = (cause: unknown) => {
    setError(true)
    setMessage(cause instanceof Error ? cause.message : 'The backup could not be processed. Nothing was changed.')
  }

  function download() {
    setError(false)
    setMessage('')
    try {
      const backup = createProgressBackup(settings)
      const url = URL.createObjectURL(new Blob([serializeProgressBackup(backup)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `language-progress-${backup.createdAt.slice(0, 10)}.json`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setMessage('Backup file prepared. Keep the downloaded JSON file somewhere safe.')
    } catch (cause) { showError(cause) }
  }

  async function choose(file?: File) {
    const current = ++epoch.current
    setPreview(null)
    setError(false)
    setMessage('')
    setLoading(false)
    if (!file) return
    if (file.size > MAX_BACKUP_BYTES) { showError(new Error('Backup files must be 5 MB or smaller.')); return }
    setLoading(true)
    try {
      const backup = parseProgressBackup(await file.text())
      if (current === epoch.current) setPreview({ name: file.name, backup })
    } catch (cause) {
      if (current === epoch.current) showError(cause)
    } finally {
      if (current === epoch.current) setLoading(false)
    }
  }

  function restore() {
    if (!preview || restored) return
    setError(false)
    setMessage('')
    try {
      restoreProgressBackup(preview.backup)
    } catch (cause) { showError(cause); return }
    setRestored(true)
    setPreview(null)
    setMessage('Progress restored. Reload the app to apply your settings and learning history.')
    try { onReload() } catch { setMessage('Progress restored. Use Reload app to apply your settings and learning history.') }
  }

  const summary = preview ? backupSummary(preview.backup) : null
  return <section aria-labelledby={`${inputId}-title`} className={`space-y-3 ${settingsPanelFrame}`}>
    <div>
      <h2 id={`${inputId}-title`} className="text-sm font-bold text-[var(--ink)]">Progress backup</h2>
      <p className="mt-2 text-sm leading-6 text-[var(--muted)]">Save your settings, mastery, daily history, and practice statistics to a JSON file. Export includes your current settings, even if they could not be saved on this device.</p>
      <p className="mt-2 text-xs leading-5 text-[var(--muted)]">Downloaded lessons and recordings, device identity, and pending cloud reports are excluded. Restoring a backup does not upload its history to the cloud.</p>
    </div>
    <button type="button" className={button} disabled={loading || restored} onClick={download}>Export progress</button>
    <div>
      <label htmlFor={inputId} className="block text-sm font-semibold text-[var(--ink)]">Choose a backup to restore</label>
      <input id={inputId} type="file" accept="application/json,.json" disabled={loading || restored}
        className="mt-2 block w-full min-w-0 text-sm text-[var(--muted)]"
        onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; void choose(file) }} />
      <p className="mt-1 text-xs text-[var(--muted)]">Maximum file size: 5 MB. Choosing a file only opens a preview.</p>
    </div>
    {loading && <p role="status" className="text-sm text-[var(--muted)]">Checking backup…</p>}
    {preview && summary && <div className="space-y-3 rounded-xl border border-[var(--line)] p-3 text-sm text-[var(--ink)]" aria-label="Backup preview">
      <p className="break-all font-semibold">{preview.name}</p>
      <p>Created {new Date(preview.backup.createdAt).toLocaleString()}</p>
      <p>{summary.masteredItems} learned item records · {summary.dailyTurns} completed turns over {summary.days} days</p>
      <p>{summary.words} word records · {summary.cloze} missing-word records · {summary.sentences} sentence records</p>
      <p>This replaces all saved settings, mastery, daily history, and practice statistics on this device with this backup. It does not merge histories. Close other tabs of this app before restoring.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={restore}>Replace local progress and reload</button>
        <button type="button" className={button} onClick={() => setPreview(null)}>Cancel restore</button>
      </div>
    </div>}
    {message && <p role={error ? 'alert' : 'status'} className={`text-sm leading-6 ${error ? 'text-red-600 dark:text-red-400' : 'text-[var(--muted)]'}`}>{message}</p>}
    {restored && <button type="button" className={button} onClick={onReload}>Reload app</button>}
  </section>
}
