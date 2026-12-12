import { downloadedSpeech, knownDownloadedSpeech, refreshDownloadedSpeech } from './offlineStorage.ts'

const API = 'https://api.freeappstore.online/v1/generation/speech'
const CACHE_MS = 30_000
const ERROR_CACHE_MS = 5_000
const MAX_CLIPS = 256
const REQUEST_TIMEOUT_MS = 1_500

type Profile = { id: string; language: string }
export type SharedSpeechClip = { url: string; durationMs?: number }
type Cached<T> = { value: T; expires: number }
let profiles: Cached<Profile[]> | undefined
let pendingProfiles: Promise<Profile[]> | undefined
const clips = new Map<string, Cached<SharedSpeechClip | null>>()
const pendingClips = new Map<string, Promise<SharedSpeechClip | null>>()

async function read(path: string, body?: unknown): Promise<unknown> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const response = await fetch(`${API}${path}`, {
      signal: controller.signal,
      ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    })
    if (!response.ok) throw new Error(`Shared speech unavailable (${response.status})`)
    return await response.json()
  } finally {
    window.clearTimeout(timer)
  }
}

function loadProfiles(): Promise<Profile[]> {
  if (profiles && profiles.expires > Date.now()) return Promise.resolve(profiles.value)
  if (pendingProfiles) return pendingProfiles
  pendingProfiles = read('/profiles').then(raw => {
    const values = (raw as { profiles?: unknown } | null)?.profiles
    const available = Array.isArray(values) ? values.filter((value): value is Profile =>
      typeof value?.id === 'string' && typeof value?.language === 'string') : []
    profiles = { value: available, expires: Date.now() + CACHE_MS }
    return available
  }).catch(() => {
    profiles = { value: [], expires: Date.now() + ERROR_CACHE_MS }
    return []
  }).finally(() => { pendingProfiles = undefined })
  return pendingProfiles
}

// Public profile discovery can start while the app loads, before the first word is played.
export function warmSharedSpeechProfiles() {
  void refreshDownloadedSpeech().catch(() => {})
  if (navigator.onLine !== false) void loadProfiles()
}

/** undefined means discovery is still needed; null means no ready recording is known. */
export function getKnownSharedSpeech(text: string, language: string): SharedSpeechClip | null | undefined {
  const downloaded = knownDownloadedSpeech(text, language)
  if (downloaded) return downloaded
  if (!profiles || profiles.expires <= Date.now()) return undefined
  const lang = language.toLowerCase()
  const profile = profiles.value.find(value => value.language.toLowerCase() === lang)
    ?? profiles.value.find(value => value.language.toLowerCase().split('-')[0] === lang.split('-')[0])
  if (!profile) return null
  const cached = clips.get(JSON.stringify([profile.id, text.normalize('NFC').trim()]))
  return cached && cached.expires > Date.now() ? cached.value : undefined
}

/** Public, publisher-curated app content only. Never pass microphone transcripts or user-entered text. */
export async function lookupSharedSpeech(text: string, language: string): Promise<SharedSpeechClip | null> {
  const canonical = text.normalize('NFC').trim()
  if (!canonical || canonical.length > 500 || /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(canonical)) return null
  const downloaded = await downloadedSpeech(canonical, language)
  if (downloaded) return downloaded
  if (navigator.onLine === false) return null
  const lang = language.toLowerCase()
  const base = lang.split('-')[0]
  const available = await loadProfiles()
  const profile = available.find(value => value.language.toLowerCase() === lang)
    ?? available.find(value => value.language.toLowerCase().split('-')[0] === base)
  if (!profile) return null
  const key = JSON.stringify([profile.id, canonical])
  const cached = clips.get(key)
  if (cached && cached.expires > Date.now()) return cached.value
  const pending = pendingClips.get(key)
  if (pending) return pending
  const lookup = read('/lookup', { clips: [{ text: canonical, profileId: profile.id }] }).then(raw => {
    const entry = (raw as { clips?: { state?: unknown; url?: unknown; durationMs?: unknown }[] } | null)?.clips?.[0]
    const url = entry?.state === 'ready' && typeof entry.url === 'string' ? new URL(entry.url, API) : null
    // Only play the platform's HTTPS rendition URLs, including future profile languages.
    const value = url?.origin === new URL(API).origin && url.pathname.startsWith('/v1/generation/speech/')
      ? { url: url.href, ...(typeof entry?.durationMs === 'number' && Number.isFinite(entry.durationMs) && entry.durationMs > 0
        ? { durationMs: entry.durationMs } : {}) } : null
    clips.set(key, { value, expires: Date.now() + CACHE_MS })
    return value
  }).catch(() => {
    clips.set(key, { value: null, expires: Date.now() + ERROR_CACHE_MS })
    return null
  }).finally(() => {
    pendingClips.delete(key)
    while (clips.size > MAX_CLIPS) clips.delete(clips.keys().next().value!)
  })
  pendingClips.set(key, lookup)
  return lookup
}
