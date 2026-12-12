const API = 'https://freelang-api.serge-the-dev.workers.dev/api/progress-events'
export const CLOUD_OUTBOX_PREFIX = 'freelang-cloud-outbox-v1:'
const LIMIT = 1000
const REQUEST_TIMEOUT = 10_000

type Report = { kind: 'card'; word: string; correct: boolean } | { kind: 'sentence'; sentenceId: string; score: number }
type Event = Report & { eventId: string; deviceId: string; createdAt: number; version: 1 }
type State = { pending: number; syncing: boolean; error: string | null; localOnly: number; queueError: string | null }
let state: State = { pending: 0, syncing: false, error: null, localOnly: 0, queueError: null }
const listeners = new Set<() => void>()
let running: Promise<void> | undefined
let retryTimer: ReturnType<typeof setTimeout> | undefined
let failures = 0
let users = 0

export const getCloudSyncState = () => state
export const subscribeCloudSync = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
function update(patch: Partial<State>) { state = { ...state, ...patch }; listeners.forEach(listener => listener()) }

export function reportCloudQueueFailure(message = 'A cloud report could not be saved for retry.') {
  update({ localOnly: state.localOnly + 1, queueError: message })
}

function readEvents(): Event[] {
  const keys: string[] = []
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index)
    if (key?.startsWith(CLOUD_OUTBOX_PREFIX)) keys.push(key)
  }
  const events: Event[] = []
  for (const key of keys) {
    // Another tab may have acknowledged an event after the key snapshot.
    const raw = localStorage.getItem(key)
    if (raw === null) continue
    const event = JSON.parse(raw) as Event
    if (!validEvent(event) || key !== CLOUD_OUTBOX_PREFIX + event.eventId) {
      throw new Error('A saved cloud report cannot be read. Local learning progress is kept.')
    }
    events.push(event)
  }
  return events.sort((a, b) => a.createdAt - b.createdAt || a.eventId.localeCompare(b.eventId))
}

function validEvent(value: unknown): value is Event {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const e = value as Record<string, unknown>
  const text = (v: unknown, max: number): v is string => typeof v === 'string' && !!v.trim() && v.length <= max
  return e.version === 1 && text(e.eventId, 100) && text(e.deviceId, 100)
    && typeof e.createdAt === 'number' && Number.isFinite(e.createdAt)
    && ((e.kind === 'card' && text(e.word, 500) && typeof e.correct === 'boolean')
      || (e.kind === 'sentence' && text(e.sentenceId, 200) && typeof e.score === 'number'
        && Number.isInteger(e.score) && e.score >= 0 && e.score <= 100))
}

async function locked<T>(name: string, work: () => T | Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request(name, work) : work()
}

function refresh() {
  try { update({ pending: readEvents().length }) }
  catch { update({ error: 'Cloud reports cannot be checked in this browser storage. Local learning progress is kept.' }) }
}

function scheduleRetry() {
  if (!users || retryTimer || navigator.onLine === false) return
  retryTimer = setTimeout(() => {
    retryTimer = undefined
    void flushCloudReports()
  }, Math.min(300_000, 5_000 * 2 ** Math.min(failures, 6)))
}

async function send(event: Event) {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new Error('Cloud reporting timed out. Saved reports will retry.'))
    }, REQUEST_TIMEOUT)
  })
  const request = async () => {
    const response = await fetch(API, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event), signal: controller.signal,
    })
    if (!response.ok) throw new Error(`Cloud reports are waiting for the service (${response.status}).`)
    const result = await response.json() as { ok?: unknown; eventId?: unknown }
    if (result?.ok !== true || result.eventId !== event.eventId) throw new Error('The cloud service did not confirm this report. It will retry.')
  }
  try { await Promise.race([request(), deadline]) }
  finally { clearTimeout(timer) }
}

/** Immutable keys avoid lost appends/removals across tabs; server IDs deduplicate fallback concurrent sends. */
export async function queueCloudReport(deviceId: string, report: Report): Promise<boolean> {
  const event: Event = { ...report, deviceId, eventId: crypto.randomUUID(), createdAt: Date.now(), version: 1 }
  if (!validEvent(event)) { reportCloudQueueFailure('This cloud report could not be queued.'); return false }
  try {
    await locked('freelang-cloud-outbox-write', () => {
      if (readEvents().length >= LIMIT) throw new Error('Cloud report storage is full (1,000 pending). This turn is only saved locally; reconnect to send pending reports.')
      localStorage.setItem(CLOUD_OUTBOX_PREFIX + event.eventId, JSON.stringify(event))
    })
    refresh()
    void flushCloudReports()
    return true
  } catch (error) {
    reportCloudQueueFailure(error instanceof Error && error.message.includes('1,000') ? error.message
      : 'Cloud reporting could not save this turn for retry.')
    return false
  }
}

export function flushCloudReports(): Promise<void> {
  if (running) return running
  if (navigator.onLine === false) { refresh(); return Promise.resolve() }
  clearTimeout(retryTimer)
  retryTimer = undefined
  const flush = async () => {
    await locked('freelang-cloud-outbox-flush', async () => {
      update({ syncing: true })
      try {
        // Read again after each acknowledgement so enqueues during delivery are retained.
        for (let count = 0; count < LIMIT; count++) {
          const events = readEvents()
          update({ pending: events.length })
          if (!events.length) break
          const event = events[0]
          await send(event)
          localStorage.removeItem(CLOUD_OUTBOX_PREFIX + event.eventId)
        }
        failures = 0
        update({ error: null })
      } catch (error) {
        failures++
        update({ error: error instanceof Error ? error.message : 'Cloud reports are waiting for a connection.' })
        scheduleRetry()
      } finally { refresh(); update({ syncing: false }) }
    })
  }
  running = flush().catch(() => {
    update({ syncing: false, error: 'Cloud reports could not be sent. Local learning progress is kept.' })
    scheduleRetry()
  }).finally(() => {
    running = undefined
    // An enqueue can share the finishing promise after its final empty read.
    if (state.pending > 0) scheduleRetry()
  })
  return running
}

/** Mount once with the app; cleanup cancels scheduled retries, never stored reports. */
export function startCloudSync() {
  users++
  refresh()
  const online = () => { failures = 0; void flushCloudReports() }
  const storage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(CLOUD_OUTBOX_PREFIX)) { refresh(); void flushCloudReports() }
  }
  window.addEventListener('online', online)
  window.addEventListener('storage', storage)
  void flushCloudReports()
  return () => {
    users--
    window.removeEventListener('online', online)
    window.removeEventListener('storage', storage)
    if (!users) { clearTimeout(retryTimer); retryTimer = undefined }
  }
}
