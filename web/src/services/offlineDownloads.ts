import { notifyOfflineChanges, withOfflineMutation } from './offlineStorageChanges.ts'
import { getAlphabet } from '../data/alphabet.ts'
import { getSyllables } from '../data/syllables.ts'
import { loadLevel } from './vocabulary.ts'
import { loadPracticeDeck } from './practiceContent.ts'
import { LEVELS } from './levelMetadata.ts'
import { APP_INFO_PATH, OFFLINE_APP_CACHE, OFFLINE_AUDIO_CACHE, audioLanguage, downloadedSpeech, offlineStorageSupported, saveDownloadedSpeech, removeDownloadedAudio } from './offlineStorage.ts'

const AUTO_OFF_KEY = 'freelang-offline-auto-off'
const API = 'https://api.freeappstore.online/v1/generation/speech'
export type DownloadState = { running: boolean; kind: 'lessons' | 'audio' | null; done: number; total: number; saved: number; unavailable: number; message: string; error: boolean }
const idle: DownloadState = { running: false, kind: null, done: 0, total: 0, saved: 0, unavailable: 0, message: '', error: false }
let state = idle
let controller: AbortController | undefined
const listeners = new Set<() => void>()
export const getDownloadState = () => state
export const subscribeDownloads = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
function update(patch: Partial<DownloadState>) { state = { ...state, ...patch }; listeners.forEach(listener => listener()) }

async function request(url: string, signal: AbortSignal, init?: RequestInit) {
  signal.throwIfAborted()
  const timeout = new AbortController()
  const abort = () => timeout.abort(signal.reason)
  signal.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(() => timeout.abort(new Error('The connection timed out. Try again.')), 30_000)
  try {
    const response = await fetch(url, { ...init, signal: timeout.signal })
    if (!response.ok || response.status === 206) throw new Error(`Download failed (${response.status}). Try again while connected.`)
    // Consume the response under the same timeout, including stalled media downloads.
    const blob = await response.blob()
    signal.throwIfAborted()
    return new Response(blob, { status: response.status, headers: response.headers })
  } finally { clearTimeout(timer); signal.removeEventListener('abort', abort) }
}

async function run(kind: 'lessons' | 'audio', action: (signal: AbortSignal, locked: boolean) => Promise<void>, quiet = false) {
  if (state.running) return
  controller = new AbortController()
  const signal = controller.signal
  update({ ...idle, running: true, kind, message: 'Preparing download…' })
  try { await withOfflineMutation(locked => action(signal, locked)) }
  catch (error) {
    if (quiet && !signal.aborted) { update(idle); return }
    const quota = error instanceof DOMException && error.name === 'QuotaExceededError'
    update({ error: !signal.aborted, message: signal.aborted
      ? 'Download stopped. Saved files are kept; start again to continue.'
      : quota ? 'Device storage is full. Remove downloads or free space, then try again.'
      : error instanceof Error ? error.message : 'Download failed. Check your connection and try again.' })
  } finally { controller = undefined; update({ running: false }); notifyOfflineChanges() }
}
export const cancelDownload = () => controller?.abort()

function lessonAssetValid(path: string, response: Response) {
  const contentType = response.headers.get('content-type') ?? ''
  return response.status === 200 && (!path.endsWith('.js') || /(?:java|ecma)script/i.test(contentType))
    && (!path.endsWith('.css') || contentType.toLowerCase().includes('text/css'))
}

type AppPack = { version: string; cacheName: string; assets: string[]; bytes: number; previousCacheName?: string }
async function readAppPack(): Promise<AppPack | null> {
  const response = await (await caches.open(OFFLINE_APP_CACHE)).match(APP_INFO_PATH)
  if (!response) return null
  try {
    const pack = await response.json()
    return pack && typeof pack.version === 'string' && pack.cacheName === `${OFFLINE_APP_CACHE}-${pack.version}`
      && Array.isArray(pack.assets) && pack.assets.includes('/')
      && pack.assets.every((path: unknown) => typeof path === 'string' && path.startsWith('/') && !path.startsWith('//'))
      && (pack.previousCacheName === undefined || (typeof pack.previousCacheName === 'string' && pack.previousCacheName.startsWith(`${OFFLINE_APP_CACHE}-`)))
      && typeof pack.bytes === 'number' && Number.isFinite(pack.bytes) && pack.bytes >= 0 ? pack : null
  } catch { return null }
}
/** Save every level in the background, unless the user removed saved lessons or asked the browser to save data. */
export async function autoDownloadLessons() {
  const build = document.querySelector<HTMLMetaElement>('meta[name="offline-build"]')?.content
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
  if (!build || !offlineStorageSupported() || navigator.onLine === false || connection?.saveData || localStorage.getItem(AUTO_OFF_KEY)) return
  if ((await readAppPack())?.version === build) return
  // On a first visit the service worker takes control shortly after the page loads.
  if (!navigator.serviceWorker.controller) await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }))
  await downloadLessons(true)
}

export async function downloadLessons(quiet = false) {
  if (!quiet) try { localStorage.removeItem(AUTO_OFF_KEY) } catch { /* The download itself does not need this preference. */ }
  return run('lessons', async (signal, locked) => {
    if (!navigator.serviceWorker?.controller) throw new Error('Offline setup is still starting. Reload the app while online, then try again.')
    const manifest = await (await request('/offline-manifest.json', signal, { cache: 'no-store' })).json() as { version: string; assets: string[] }
    if (typeof manifest.version !== 'string' || !Array.isArray(manifest.assets) || !manifest.assets.includes('/')
      || manifest.assets.some(path => typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//'))) throw new Error('Offline lessons are unavailable in this build. Reload while online and try again.')
    const cacheName = `${OFFLINE_APP_CACHE}-${manifest.version}`
    const cache = await caches.open(cacheName)
    let bytes = 0
    update({ total: manifest.assets.length, message: 'Downloading every lesson, translation, illustration, and practice screen…' })
    const save = async (path: string) => {
      signal.throwIfAborted()
      let response = await cache.match(path)
      if (response && !lessonAssetValid(path, response)) { await cache.delete(path); response = undefined }
      // Hashed files never change, so reuse copies kept by the previous pack or ordinary browsing.
      if (!response && path.startsWith('/assets/')) {
        const kept = await caches.match(path)
        if (kept && lessonAssetValid(path, kept)) { await cache.put(path, kept.clone()); response = kept }
      }
      if (!response) {
        response = await request(path, signal, { cache: 'reload' })
        if (!lessonAssetValid(path, response)) throw new Error('The server returned an invalid lesson file. Reload while online and try again.')
        if (path === '/' && !(await response.clone().text()).includes(`content="${manifest.version}"`)) throw new Error('The app was updated during download. Reload while online and try again.')
        await cache.put(path, response.clone())
      }
      const { size } = await response.blob()
      bytes += size
      update({ done: state.done + 1 })
    }
    const queue = [...manifest.assets]
    const worker = async () => {
      // A failed file stops the other workers after their current file.
      while (queue.length) try { await save(queue.shift()!) } catch (error) { queue.length = 0; throw error }
    }
    const results = await Promise.allSettled(Array.from({ length: 8 }, worker))
    const failed = results.find(result => result.status === 'rejected')
    if (failed?.status === 'rejected') throw failed.reason
    signal.throwIfAborted()
    const previous = await readAppPack()
    const previousCacheName = previous?.cacheName === cacheName ? previous.previousCacheName : previous?.cacheName
    const pack: AppPack = { ...manifest, cacheName, bytes, ...(previousCacheName ? { previousCacheName } : {}) }
    // Publish only a complete pack. Interrupted upgrades leave the previous pack usable.
    await (await caches.open(OFFLINE_APP_CACHE)).put(APP_INFO_PATH, new Response(JSON.stringify(pack)))
    // Under the shared lock no other tab can be staging a pack. Keep the last
    // complete build too, so a currently open older screen can still load assets.
    // Without Web Locks do not guess which cache another tab is writing.
    if (locked) for (const key of await caches.keys()) {
      if (key.startsWith(`${OFFLINE_APP_CACHE}-`) && key !== cacheName && key !== previousCacheName) await caches.delete(key)
    }
    update({ message: 'All lessons saved for offline use. Audio is a separate download.' })
  }, quiet)
}

export async function collectAudioTexts(language: string, levels: number[]) {
  const texts = new Set<string>()
  for (const level of levels) {
    const [words, sentences] = await Promise.all([loadLevel(level), loadPracticeDeck(level)])
    words.forEach(card => { if (card.translations[language]) texts.add(card.translations[language].normalize('NFC').trim()) })
    sentences.forEach(sentence => { if (sentence.text[language]) texts.add(sentence.text[language].normalize('NFC').trim()) })
  }
  // Alphabet and syllable prompts are small and included with every audio selection.
  for (const card of [...getAlphabet(language), ...getSyllables(language)]) texts.add(card.pronunciation.normalize('NFC').trim())
  return [...texts].filter(text => text && text.length <= 500 && !/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(text))
}

export async function downloadAudio(language: string, levels = LEVELS) {
  return run('audio', async signal => {
    if (!navigator.serviceWorker?.controller) throw new Error('Offline setup is still starting. Reload the app while online, then try again.')
    const texts = await collectAudioTexts(language, levels)
    signal.throwIfAborted()
    update({ total: texts.length, message: 'Checking published recordings. Missing recordings are not generated.' })
    const remaining: string[] = []
    for (const text of texts) {
      signal.throwIfAborted()
      if (await downloadedSpeech(text, language)) update({ saved: state.saved + 1, done: state.done + 1 })
      else remaining.push(text)
    }
    if (remaining.length) {
      const raw = await (await request(`${API}/profiles`, signal)).json() as { profiles?: { id: string; language: string }[] }
      if (!Array.isArray(raw.profiles)) throw new Error('The audio catalog returned an invalid profile list. Try again.')
      const profile = raw.profiles.find(item => item.language?.toLowerCase() === language.toLowerCase())
        ?? raw.profiles.find(item => audioLanguage(item.language ?? '') === audioLanguage(language))
      if (!profile?.id) {
        update({ done: texts.length, unavailable: remaining.length, message: `No published voice is available for this language. ${state.saved} previously saved recordings kept; ${remaining.length} unavailable.` })
        return
      }
      for (let at = 0; at < remaining.length; at += 20) {
        signal.throwIfAborted()
        const batch = remaining.slice(at, at + 20)
        const raw = await (await request(`${API}/lookup`, signal, { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ clips: batch.map(text => ({ text, profileId: profile.id })) }),
        })).json() as { clips?: { state: string; url?: string; durationMs?: number }[] }
        if (!Array.isArray(raw.clips) || raw.clips.length !== batch.length || raw.clips.some(clip => !['ready', 'pending', 'missing', 'unavailable'].includes(clip.state))) throw new Error('The audio catalog returned incomplete results. Saved recordings are kept; try again.')
        // Two bounded workers; no generation endpoints and no automatic all-language downloads.
        const queue = batch.map((text, index) => ({ text, clip: raw.clips![index] }))
        const worker = async () => {
          while (queue.length) {
            signal.throwIfAborted()
            const { text, clip } = queue.shift()!
            if (clip.state !== 'ready') update({ unavailable: state.unavailable + 1 })
            else {
              const url = new URL(clip.url ?? '', API)
              if (url.origin !== new URL(API).origin || !url.pathname.startsWith('/v1/generation/speech/') || !clip.url) throw new Error('The audio catalog returned an invalid recording URL.')
              const response = await request(url.href, signal)
              const blob = await response.blob()
              if (!blob.size || !blob.type.startsWith('audio/')) throw new Error('A recording was empty or invalid. Saved recordings are kept; try again.')
              signal.throwIfAborted()
              await saveDownloadedSpeech(text, language, blob, clip.durationMs)
              update({ saved: state.saved + 1 })
            }
            update({ done: state.done + 1, message: `${state.saved} recordings saved · ${state.unavailable} not published yet` })
          }
        }
        const results = await Promise.allSettled([worker(), worker()])
        const failed = results.find(result => result.status === 'rejected')
        if (failed?.status === 'rejected') throw failed.reason
      }
    }
    update({ message: `${state.saved} recordings saved for this selection. ${state.unavailable} unavailable or not published yet. Start again later to check for more.` })
  })
}

export type OfflineInventory = { app: AppPack | null; lessonBytes: number; audio: { language: string; count: number; bytes: number }[]; bytes: number; usage?: number; quota?: number; persisted: boolean }
export async function getOfflineInventory(): Promise<OfflineInventory> {
  let app = await readAppPack()
  let lessonBytes = 0
  for (const name of await caches.keys()) {
    if (!name.startsWith(`${OFFLINE_APP_CACHE}-`)) continue
    const packCache = await caches.open(name)
    const requests = await packCache.keys()
    if (app?.cacheName === name) {
      const paths = new Set(requests.map(request => new URL(request.url).pathname))
      if (app.assets.some(path => !paths.has(path))) app = null
    }
    for (const request of requests) {
      const response = await packCache.match(request)
      if (response) {
        if (app?.cacheName === name && !lessonAssetValid(new URL(request.url).pathname, response)) app = null
        lessonBytes += (await response.blob()).size
      }
    }
  }
  if (app && !(await caches.has(app.cacheName))) app = null
  const cache = await caches.open(OFFLINE_AUDIO_CACHE)
  const languages = new Map<string, { language: string; count: number; bytes: number }>()
  for (const request of await cache.keys()) {
    const language = new URL(request.url).searchParams.get('lang')
    if (!language) continue
    const response = await cache.match(request)
    if (!response) continue
    const entry = languages.get(language) ?? { language, count: 0, bytes: 0 }
    entry.count++
    entry.bytes += Number(response.headers.get('content-length')) || (await response.blob()).size
    languages.set(language, entry)
  }
  const estimate = await navigator.storage?.estimate?.().catch(() => ({})) ?? {}
  const persisted = await navigator.storage?.persisted?.().catch(() => false) ?? false
  const audio = [...languages.values()]
  return { app, lessonBytes, audio, bytes: lessonBytes + audio.reduce((sum, entry) => sum + entry.bytes, 0), ...estimate, persisted }
}

export async function removeOfflineLessons() {
  if (state.running) throw new Error('Wait for the current download to finish or stop it before removing files.')
  try { localStorage.setItem(AUTO_OFF_KEY, '1') } catch { /* Removal still works without saved preferences. */ }
  await withOfflineMutation(async () => {
    for (const key of await caches.keys()) if (key === OFFLINE_APP_CACHE || key.startsWith(`${OFFLINE_APP_CACHE}-`)) await caches.delete(key)
  })
  notifyOfflineChanges()
}
export async function removeOfflineAudio(language: string) {
  if (state.running) throw new Error('Wait for the current download to finish or stop it before removing files.')
  await withOfflineMutation(async () => { await removeDownloadedAudio(language) })
  notifyOfflineChanges()
}
