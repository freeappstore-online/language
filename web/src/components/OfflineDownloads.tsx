import { useId, useState, useSyncExternalStore } from 'react'
import { LANGUAGES } from '../types.ts'
import { LEVEL_LABELS, LEVELS } from '../services/levelMetadata.ts'
import { offlineStorageSupported } from '../services/offlineStorage.ts'
import { cancelDownload, downloadAudio, downloadLessons, getDownloadState, removeOfflineAudio, removeOfflineLessons, subscribeDownloads } from '../services/offlineDownloads.ts'
import { useOfflineInventory } from '../hooks/useOfflineInventory.ts'
import { settingsPanelFrame } from './settingsPanelFrame.ts'

const formatBytes = (bytes: number) => bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
const button = 'rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--glass-hover)] disabled:opacity-50'

export function OfflineDownloads({ targetLang }: { targetLang: string }) {
  const progress = useSyncExternalStore(subscribeDownloads, getDownloadState)
  const [language, setLanguage] = useState(targetLang)
  const [allLevels, setAllLevels] = useState(true)
  const [levels, setLevels] = useState<number[]>([1])
  const supported = offlineStorageSupported()
  const { inventory, inventoryError, notice, noticeError, busy, manage, clearNotice } = useOfflineInventory(supported, progress.running)
  const languageId = useId()
  const disabled = progress.running || busy

  return (
    <section aria-labelledby="offline-title" aria-busy={busy || progress.running} className={`space-y-3 sm:space-y-4 ${settingsPanelFrame}`}>
      <div>
        <h2 id="offline-title" className="text-sm font-bold text-[var(--ink)]">Offline downloads</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">Lessons save automatically after you open the app online. Add pronunciation recordings before travelling, and keep the app open while downloading. Downloads remain after closing the app.</p>
      </div>
      {!supported ? <p className="text-sm text-[var(--muted)]">Offline downloads need a browser that supports website storage and an HTTPS connection. Open the app in Safari or another supported browser.</p> : <>
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-[var(--ink)]">Lessons and practice screens</h3>
          <p className="text-sm text-[var(--muted)]">All 21 levels, every bundled translation, alphabet, syllables, and illustrations. New app versions are saved automatically; removing saved lessons turns this off until you download them again.</p>
          <p className="text-sm text-[var(--muted)]">{inventoryError ? 'Saved lesson status is unavailable. Check storage access and try again.' : inventory?.app ? `Saved · ${formatBytes(inventory.app.bytes)} · updated ${new Date(inventory.app.version).toLocaleDateString()}` : inventory?.lessonBytes ? `Incomplete lesson download · ${formatBytes(inventory.lessonBytes)} kept. Start again to continue.` : inventory ? 'All lessons have not been downloaded yet.' : 'Checking saved lessons…'}</p>
          <div className="flex flex-wrap gap-2">
            <button className={button} disabled={disabled} onClick={() => { clearNotice(); void downloadLessons() }}>{inventory?.app ? 'Update all lessons' : 'Download all lessons'}</button>
            {!!inventory?.lessonBytes && <button className={button} disabled={disabled} onClick={() => { void manage(async () => { await removeOfflineLessons(); return 'Saved lesson files removed and automatic saving turned off. Learning progress is kept.' }) }}>Remove saved lessons</button>}
          </div>
        </div>
        <div className="space-y-3 border-t border-[var(--line)] pt-4">
          <h3 className="text-sm font-semibold text-[var(--ink)]">Pronunciation audio</h3>
          <p className="text-sm text-[var(--muted)]">Recordings for words you practise are kept automatically. To save more, choose a language and levels for audio, including words, sentences, and alphabet/syllable prompts. Only published recordings can be saved; some languages and phrases have none yet. Add more selections at any time.</p>
          <div>
            <label htmlFor={languageId} className="block text-sm text-[var(--ink)]">Audio language</label>
            <select id={languageId} className="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--glass-strong)] p-2" value={language} disabled={disabled} onChange={event => setLanguage(event.target.value)}>
              {LANGUAGES.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm text-[var(--ink)]"><input type="checkbox" checked={allLevels} disabled={disabled} onChange={event => setAllLevels(event.target.checked)} />Audio for all levels</label>
          {!allLevels && <fieldset className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <legend className="mb-2 text-sm text-[var(--muted)]">Choose levels</legend>
            {LEVELS.map(level => <label key={level} className="flex items-center gap-2 text-sm text-[var(--ink)]">
              <input type="checkbox" disabled={disabled} checked={levels.includes(level)} onChange={event => setLevels(selected => event.target.checked ? [...selected, level] : selected.filter(value => value !== level))} />{level}. {LEVEL_LABELS[level]}
            </label>)}
          </fieldset>}
          <button className={button} disabled={disabled || (!allLevels && !levels.length)} onClick={() => { clearNotice(); void downloadAudio(language, allLevels ? LEVELS : levels) }}>Download available audio</button>
          <p className="text-xs leading-5 text-[var(--muted)]">Use Wi-Fi for large downloads. Starting again skips saved recordings and checks for newly published audio. Stopping keeps completed files.</p>
        </div>
        {(progress.message || notice) && <div className="space-y-2" role="status" aria-live="polite">
          <p className={`text-sm ${(notice ? noticeError : progress.error) ? 'text-red-600 dark:text-red-400' : 'text-[var(--muted)]'}`}>{notice || progress.message}</p>
          {!notice && progress.total > 0 && <p className="text-sm text-[var(--muted)]">{progress.done} / {progress.total} {progress.kind === 'audio' ? 'recordings checked' : 'files'}</p>}
          {progress.running && <>
            {!notice && progress.total > 0 && <progress aria-label="Download progress" className="w-full" max={progress.total} value={progress.done} />}
            <button className={button} onClick={cancelDownload}>Stop download</button>
          </>}
        </div>}
        <div className="space-y-2 border-t border-[var(--line)] pt-4">
          <h3 className="text-sm font-semibold text-[var(--ink)]">Saved on this device</h3>
          <p className="text-sm text-[var(--muted)]">{inventory ? `${formatBytes(inventory.bytes)} in saved files` : inventoryError ? 'Saved files cannot be checked.' : 'Checking storage…'}{inventory?.quota ? ` · ${formatBytes(Math.max(0, inventory.quota - (inventory.usage ?? 0)))} available for this website` : ''}</p>
          {inventory?.audio.length === 0 && <p className="text-sm text-[var(--muted)]">No pronunciation recordings saved.</p>}
          {inventory?.audio.map(item => <div key={item.language} className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--ink)]">
            <span>{LANGUAGES.find(value => value.code === item.language)?.name ?? item.language}: {item.count} recordings · {formatBytes(item.bytes)}</span>
            <button className={button} disabled={disabled} aria-label={`Remove ${LANGUAGES.find(value => value.code === item.language)?.name ?? item.language} audio`} onClick={() => { void manage(async () => { await removeOfflineAudio(item.language); return `${LANGUAGES.find(value => value.code === item.language)?.name ?? item.language} audio removed. Learning progress is kept.` }) }}>Remove audio</button>
          </div>)}
          <p className="text-xs leading-5 text-[var(--muted)]">{inventory?.persisted ? 'Persistent storage is enabled. ' : ''}Clearing website data removes downloads and local progress. The browser may remove downloads when storage is low; check here before going offline.</p>
          {navigator.storage?.persist && !inventory?.persisted && <button className={button} disabled={disabled} onClick={() => { void manage(async () => {
            const granted = await navigator.storage.persist()
            return granted ? 'Persistent storage enabled.' : 'The browser did not grant persistent storage. Downloads are still saved; keep enough free space.'
          }) }}>Request persistent storage</button>}
        </div>
      </>}
      <p className="text-sm leading-6 text-[var(--muted)]">Offline limits: downloaded lessons work with touch and keyboard practice, and dictionary words you have already looked up stay available. Speech recognition, new dictionary lookups, and cloud features may still need internet. This app does not download speech-recognition models. Device voices may work offline, depending on the installed voices.</p>
    </section>
  )
}
