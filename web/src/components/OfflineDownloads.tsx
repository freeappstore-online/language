import { useEffect, useState, useSyncExternalStore } from 'react'
import { LANGUAGES } from '../types.ts'
import { LEVEL_LABELS, LEVELS } from '../services/levelMetadata.ts'
import { offlineStorageSupported } from '../services/offlineStorage.ts'
import { cancelDownload, downloadAudio, downloadLessons, getDownloadState, getOfflineInventory, removeOfflineAudio, removeOfflineLessons, subscribeDownloads, type OfflineInventory } from '../services/offlineDownloads.ts'

const formatBytes = (bytes: number) => bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
const button = 'rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--glass-hover)] disabled:opacity-50'

export function OfflineDownloads({ targetLang }: { targetLang: string }) {
  const progress = useSyncExternalStore(subscribeDownloads, getDownloadState)
  const [language, setLanguage] = useState(targetLang)
  const [allLevels, setAllLevels] = useState(true)
  const [levels, setLevels] = useState<number[]>([1])
  const [inventory, setInventory] = useState<OfflineInventory | null>(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const supported = offlineStorageSupported()

  useEffect(() => {
    if (!supported || progress.running) return
    let mounted = true
    void getOfflineInventory().then(value => { if (mounted) setInventory(value) })
      .catch(() => { if (mounted) setNotice('Downloads cannot be read. Check that this browser allows website storage.') })
    return () => { mounted = false }
  }, [supported, progress.running])

  async function manage(action: () => Promise<unknown>) {
    setBusy(true)
    setNotice('')
    try { await action(); setInventory(await getOfflineInventory()) }
    catch { setNotice('Storage could not be updated. Try again.') }
    finally { setBusy(false) }
  }
  const disabled = progress.running || busy

  return (
    <section aria-labelledby="offline-title" className="rounded-[1.3rem] border border-[var(--line)] bg-[var(--panel-quiet)] p-4 space-y-4">
      <div>
        <h2 id="offline-title" className="text-sm font-bold text-[var(--ink)]">Offline downloads</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">Save lessons and pronunciation recordings on this device before travelling. Keep the app open while downloading. Downloads remain after closing the app.</p>
      </div>
      {!supported ? <p className="text-sm text-[var(--muted)]">Offline downloads need a browser that supports website storage and an HTTPS connection. Open the app in Safari or another supported browser.</p> : <>
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[var(--ink)]">Lessons and practice screens</h3>
          <p className="text-sm text-[var(--muted)]">All 21 levels, every bundled translation, alphabet, syllables, and illustrations. Audio is downloaded separately.</p>
          <p className="text-sm text-[var(--muted)]">{inventory?.app ? `Saved · ${formatBytes(inventory.app.bytes)} · updated ${new Date(inventory.app.version).toLocaleDateString()}` : inventory?.lessonBytes ? `Incomplete lesson download · ${formatBytes(inventory.lessonBytes)} kept. Start again to continue.` : 'All lessons have not been downloaded yet.'}</p>
          <div className="flex flex-wrap gap-2">
            <button className={button} disabled={disabled} onClick={() => { setNotice(''); void downloadLessons() }}>{inventory?.app ? 'Update all lessons' : 'Download all lessons'}</button>
            {!!inventory?.lessonBytes && <button className={button} disabled={disabled} onClick={() => { void manage(removeOfflineLessons) }}>Remove saved lessons</button>}
          </div>
        </div>
        <div className="space-y-3 border-t border-[var(--line)] pt-4">
          <h3 className="text-sm font-semibold text-[var(--ink)]">Pronunciation audio</h3>
          <p className="text-sm text-[var(--muted)]">Download lessons above first so practice screens also open offline. Choose a language and levels for audio, including words, sentences, and alphabet/syllable prompts. Only published recordings can be saved; some languages and phrases have none yet. Add more selections at any time.</p>
          <label className="block text-sm text-[var(--ink)]">Audio language
            <select className="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--glass-strong)] p-2" value={language} disabled={disabled} onChange={event => setLanguage(event.target.value)}>
              {LANGUAGES.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-[var(--ink)]"><input type="checkbox" checked={allLevels} disabled={disabled} onChange={event => setAllLevels(event.target.checked)} />Audio for all levels</label>
          {!allLevels && <fieldset className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <legend className="mb-2 text-sm text-[var(--muted)]">Choose levels</legend>
            {LEVELS.map(level => <label key={level} className="flex items-center gap-2 text-sm text-[var(--ink)]">
              <input type="checkbox" disabled={disabled} checked={levels.includes(level)} onChange={event => setLevels(selected => event.target.checked ? [...selected, level] : selected.filter(value => value !== level))} />{level}. {LEVEL_LABELS[level]}
            </label>)}
          </fieldset>}
          <button className={button} disabled={disabled || (!allLevels && !levels.length)} onClick={() => { setNotice(''); void downloadAudio(language, allLevels ? LEVELS : levels) }}>Download available audio</button>
          <p className="text-xs leading-5 text-[var(--muted)]">Use Wi-Fi for large downloads. Starting again skips saved recordings and checks for newly published audio. Stopping keeps completed files.</p>
        </div>
        {(progress.message || notice) && <div className="space-y-2" role="status" aria-live="polite">
          <p className={`text-sm ${progress.error ? 'text-red-600 dark:text-red-400' : 'text-[var(--muted)]'}`}>{notice || progress.message}</p>
          {progress.total > 0 && <p className="text-sm text-[var(--muted)]">{progress.done} / {progress.total} {progress.kind === 'audio' ? 'recordings checked' : 'files'}</p>}
          {progress.running && <>
            {progress.total > 0 && <progress aria-label="Download progress" className="w-full" max={progress.total} value={progress.done} />}
            <button className={button} onClick={cancelDownload}>Stop download</button>
          </>}
        </div>}
        <div className="space-y-2 border-t border-[var(--line)] pt-4">
          <h3 className="text-sm font-semibold text-[var(--ink)]">Saved on this device</h3>
          <p className="text-sm text-[var(--muted)]">{inventory ? `${formatBytes(inventory.bytes)} in saved files` : 'Checking storage…'}{inventory?.quota ? ` · ${formatBytes(Math.max(0, inventory.quota - (inventory.usage ?? 0)))} available for this website` : ''}</p>
          {inventory?.audio.length === 0 && <p className="text-sm text-[var(--muted)]">No pronunciation recordings saved.</p>}
          {inventory?.audio.map(item => <div key={item.language} className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--ink)]">
            <span>{LANGUAGES.find(value => value.code === item.language)?.name ?? item.language}: {item.count} recordings · {formatBytes(item.bytes)}</span>
            <button className={button} disabled={disabled} aria-label={`Remove ${LANGUAGES.find(value => value.code === item.language)?.name ?? item.language} audio`} onClick={() => { void manage(() => removeOfflineAudio(item.language)) }}>Remove audio</button>
          </div>)}
          <p className="text-xs leading-5 text-[var(--muted)]">{inventory?.persisted ? 'Persistent storage is enabled. ' : ''}Clearing website data removes downloads and local progress. The browser may remove downloads when storage is low; check here before going offline.</p>
          {navigator.storage?.persist && !inventory?.persisted && <button className={button} disabled={disabled} onClick={() => { void manage(async () => {
            const granted = await navigator.storage.persist()
            setNotice(granted ? 'Persistent storage enabled.' : 'The browser did not grant persistent storage. Downloads are still saved; keep enough free space.')
          }) }}>Request persistent storage</button>}
        </div>
      </>}
      <p className="text-sm leading-6 text-[var(--muted)]">Offline limits: downloaded lessons work with touch and keyboard practice. Speech recognition, dictionary lookups, and cloud features may still need internet. This app does not download speech-recognition models. Device voices may work offline, depending on the installed voices.</p>
    </section>
  )
}
