import { lookupSharedSpeech, type SharedSpeechClip } from './sharedSpeech.ts'

const MAX_CLIPS = 64
const MAX_BYTES = 8 * 1024 * 1024
const MAX_CLIP_BYTES = 512 * 1024
const DOWNLOAD_TIMEOUT_MS = 15_000
const recordings = new Map<string, SharedSpeechClip & { bytes: number; users: number }>()
let totalBytes = 0

const keyFor = (text: string, language: string) => JSON.stringify([language.toLowerCase(), text.normalize('NFC').trim()])

function trimRecordings() {
  while (recordings.size > MAX_CLIPS || totalBytes > MAX_BYTES) {
    const oldest = [...recordings].find(([, clip]) => !clip.users)
    if (!oldest) break
    const [key, clip] = oldest
    URL.revokeObjectURL(clip.url)
    totalBytes -= clip.bytes
    recordings.delete(key)
  }
}

async function readRecording(response: Response): Promise<Blob | null> {
  if (!response.body) return null
  const reader = response.body.getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let bytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > MAX_CLIP_BYTES) {
        await reader.cancel()
        return null
      }
      chunks.push(new Uint8Array(value))
    }
  } finally { reader.releaseLock() }
  return bytes ? new Blob(chunks, { type: response.headers.get('content-type') ?? 'audio/mp4' }) : null
}

/** Ready recordings bypass both network discovery and media downloads during playback. */
export function getPreloadedSpeech(text: string, language: string): SharedSpeechClip | null {
  const key = keyFor(text, language)
  const clip = recordings.get(key)
  if (!clip) return null
  recordings.delete(key)
  recordings.set(key, clip)
  return clip
}

/** Keep a recording alive until playback (including a blocked autoplay retry) finishes. */
export function acquirePreloadedSpeech(text: string, language: string) {
  const clip = getPreloadedSpeech(text, language)
  if (!clip) return null
  const entry = recordings.get(keyFor(text, language))!
  entry.users++
  let released = false
  return {
    clip,
    release() {
      if (released) return
      released = true
      entry.users--
      trimRecordings()
    },
  }
}

/** Preload only publisher-curated words in the active deck, with two bounded downloads. */
export function preloadWordSpeech(texts: string[], language: string) {
  const queue = [...new Set(texts.map(text => text.normalize('NFC').trim()).filter(Boolean))]
  const attempted = new Set<string>()
  const controller = new AbortController()

  const download = async (text: string) => {
    const key = keyFor(text, language)
    if (recordings.has(key) || typeof URL.createObjectURL !== 'function') return
    const clip = await lookupSharedSpeech(text, language)
    if (!clip || controller.signal.aborted) return
    const timeout = new AbortController()
    const abort = () => timeout.abort()
    controller.signal.addEventListener('abort', abort, { once: true })
    const timer = window.setTimeout(abort, DOWNLOAD_TIMEOUT_MS)
    try {
      const response = await fetch(clip.url, { signal: timeout.signal, priority: 'low' })
      if (!response.ok || Number(response.headers.get('content-length')) > MAX_CLIP_BYTES) {
        await response.body?.cancel()
        return
      }
      const blob = await readRecording(response)
      if (controller.signal.aborted || !blob || recordings.has(key)) return
      recordings.set(key, { ...clip, url: URL.createObjectURL(blob), bytes: blob.size, users: 0 })
      totalBytes += blob.size
      trimRecordings()
    } finally {
      window.clearTimeout(timer)
      controller.signal.removeEventListener('abort', abort)
    }
  }

  const work = async () => {
    while (!controller.signal.aborted && queue.length) {
      const text = queue.shift()!
      if (attempted.has(text)) continue
      attempted.add(text)
      try { await download(text) } catch { /* Playback can still use device speech. */ }
    }
  }
  // Let the caller prioritize the currently displayed card before workers start.
  const done = Promise.resolve().then(() => Promise.all([work(), work()]))
  return {
    done,
    prioritize(text: string) {
      const canonical = text.normalize('NFC').trim()
      if (!canonical || attempted.has(canonical)) return
      const index = queue.indexOf(canonical)
      if (index >= 0) queue.splice(index, 1)
      queue.unshift(canonical)
    },
    stop: () => controller.abort(),
  }
}
