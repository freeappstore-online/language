import { subscribeOfflineChanges } from './offlineStorageChanges.ts'

// Explicit downloads live outside the service worker's disposable runtime cache.
export const OFFLINE_APP_CACHE = 'freelang-offline-app-v1'
export const OFFLINE_AUDIO_CACHE = 'freelang-offline-audio-v1'
export const APP_INFO_PATH = '/__offline__/app-info'
const AUDIO_PATH = '/__offline__/speech'
export type DownloadedClip = { url: string; durationMs?: number }
const known = new Map<string, DownloadedClip>()
let generation = 0
let invalidation = 0
function invalidateKnown() { ++generation; ++invalidation; known.clear() }
function refreshKnown() { invalidateKnown(); void refreshDownloadedSpeech().catch(() => {}) }
subscribeOfflineChanges(event => { if (!(event instanceof CustomEvent) || event.detail !== 'local') refreshKnown() })
window.addEventListener('focus', refreshKnown)
window.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshKnown() })

export const audioLanguage = (language: string) => language.toLowerCase().split('-')[0]
export function audioKey(text: string, language: string) {
  return `${AUDIO_PATH}?${new URLSearchParams({ lang: audioLanguage(language), text: text.normalize('NFC').trim() })}`
}
export const offlineStorageSupported = () => typeof caches !== 'undefined' && typeof navigator.serviceWorker !== 'undefined'

function clipFromResponse(url: string, response: Response): DownloadedClip {
  const duration = Number(response.headers.get('x-duration-ms'))
  return { url, ...(Number.isFinite(duration) && duration > 0 ? { durationMs: duration } : {}) }
}

export function knownDownloadedSpeech(text: string, language: string) {
  return known.get(audioKey(text, language))
}

export async function downloadedSpeech(text: string, language: string): Promise<DownloadedClip | null> {
  if (typeof caches === 'undefined') return null
  const key = audioKey(text, language)
  try {
    const cache = await caches.open(OFFLINE_AUDIO_CACHE)
    for (let attempt = 0; attempt < 2; ++attempt) {
      const revision = generation
      const cleared = invalidation
      const response = await cache.match(key)
      // A removal or external mutation can invalidate a pending read. A save
      // of another clip cannot invalidate this still-present semantic URL.
      if (cleared !== invalidation || (!response && revision !== generation)) continue
      if (!response) { known.delete(key); return null }
      const clip = clipFromResponse(key, response)
      known.set(key, clip)
      return clip
    }
    return null
  } catch { known.delete(key); return null }
}

export async function saveDownloadedSpeech(text: string, language: string, blob: Blob, durationMs?: number) {
  const key = audioKey(text, language)
  const response = new Response(blob, { headers: {
    'content-type': blob.type || 'audio/mp4', 'content-length': String(blob.size),
    ...(typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs > 0 ? { 'x-duration-ms': String(durationMs) } : {}),
  } })
  await (await caches.open(OFFLINE_AUDIO_CACHE)).put(key, response)
  ++generation
  known.set(key, clipFromResponse(key, response))
}

export async function refreshDownloadedSpeech() {
  if (typeof caches === 'undefined') return
  const revision = ++generation
  const cache = await caches.open(OFFLINE_AUDIO_CACHE)
  const refreshed = new Map<string, DownloadedClip>()
  for (const request of await cache.keys()) {
    const url = new URL(request.url)
    if (url.pathname !== AUDIO_PATH) continue
    const response = await cache.match(request)
    if (response) refreshed.set(url.pathname + url.search, clipFromResponse(url.pathname + url.search, response))
  }
  if (generation !== revision) return
  known.clear()
  for (const [key, clip] of refreshed) known.set(key, clip)
}

export async function removeDownloadedAudio(language?: string) {
  invalidateKnown()
  const cache = await caches.open(OFFLINE_AUDIO_CACHE)
  for (const request of await cache.keys()) {
    if (!language || new URL(request.url).searchParams.get('lang') === audioLanguage(language)) await cache.delete(request)
  }
  await refreshDownloadedSpeech()
}
