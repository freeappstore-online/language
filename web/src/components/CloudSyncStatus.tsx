import { useSyncExternalStore } from 'react'
import { flushCloudReports, getCloudSyncState, subscribeCloudSync } from '../services/cloudOutbox.ts'
import { settingsPanelFrame } from './settingsPanelFrame.ts'

export function CloudSyncStatus() {
  const sync = useSyncExternalStore(subscribeCloudSync, getCloudSyncState)
  return <section aria-labelledby="cloud-sync-title" className={`space-y-2 ${settingsPanelFrame}`}>
    <h2 id="cloud-sync-title" className="text-sm font-bold text-[var(--ink)]">Cloud reports</h2>
    <p className="text-sm text-[var(--muted)]" role="status" aria-live="polite">{sync.syncing ? 'Sending saved reports…' : sync.pending ? `${sync.pending} reports waiting to send.` : 'No reports waiting to send.'}</p>
    {sync.error && <p className="text-sm text-[var(--error)]">{sync.error}</p>}
    {sync.localOnly > 0 && <p className="text-sm text-[var(--error)]">{sync.queueError} {sync.localOnly} turns could not be queued in this session. Their local progress is kept.</p>}
    <p className="text-xs leading-5 text-[var(--muted)]">Learning progress is saved on this device. Reports retry after reconnecting or reopening the app; they do not synchronize progress between devices.</p>
    {(sync.pending > 0 || sync.error) && <button type="button" disabled={sync.syncing} onClick={() => { void flushCloudReports() }} className="rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-semibold text-[var(--ink)] disabled:opacity-50">Try sending reports</button>}
  </section>
}
