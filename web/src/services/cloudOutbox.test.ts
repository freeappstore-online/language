import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const prefix = 'freelang-cloud-outbox-v1:'
const card = { kind: 'card' as const, word: 'water', correct: true }
function saved(id = 'saved', extra = {}) {
  return { ...card, eventId: id, deviceId: 'original-device', createdAt: 1, version: 1, ...extra }
}
const events = () => Object.keys(localStorage).filter(key => key.startsWith(prefix))
const ack = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
function acknowledgeFetch() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (_, init) => {
    const event = JSON.parse(String(init?.body))
    return ack({ ok: true, eventId: event.eventId })
  })
}

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  localStorage.clear()
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
})
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers() })

it('persists an offline report with one stable ID and flushes on reconnect', async () => {
  const outbox = await import('./cloudOutbox.ts')
  const fetch = acknowledgeFetch()
  const stop = outbox.startCloudSync()
  expect(await outbox.queueCloudReport('device', card)).toBe(true)
  expect(events()).toHaveLength(1)
  const original = JSON.parse(localStorage.getItem(events()[0])!)
  expect(outbox.getCloudSyncState().pending).toBe(1)
  expect(fetch).not.toHaveBeenCalled()
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  window.dispatchEvent(new Event('online'))
  await outbox.flushCloudReports()
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual(original)
  expect(events()).toHaveLength(0)
  expect(outbox.getCloudSyncState()).toMatchObject({ pending: 0, syncing: false, error: null })
  stop()
  await vi.advanceTimersByTimeAsync(0) // Drain jsdom's queued storage notifications.
  expect(vi.getTimerCount()).toBe(0)
})

it('retries the same ID after a lost response instead of making a new report', async () => {
  const outbox = await import('./cloudOutbox.ts')
  await outbox.queueCloudReport('device', card)
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Response lost'))
  await outbox.flushCloudReports()
  expect(events()).toHaveLength(1)
  const event = JSON.parse(localStorage.getItem(events()[0])!)
  fetch.mockResolvedValueOnce(ack({ ok: true, eventId: event.eventId }))
  await outbox.flushCloudReports()
  expect(events()).toHaveLength(0)
  expect(fetch.mock.calls.map(call => JSON.parse(String(call[1]?.body)).eventId)).toEqual([event.eventId, event.eventId])
})

it.each(['request', 'body'] as const)('bounds a stalled %s and keeps its ID for retry', async stage => {
  const outbox = await import('./cloudOutbox.ts')
  await outbox.queueCloudReport('device', card)
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementationOnce(() => stage === 'request'
    ? new Promise(() => {}) : Promise.resolve(new Response(new ReadableStream({ start() {} }))))
  const pending = outbox.flushCloudReports()
  await vi.advanceTimersByTimeAsync(10_000)
  await pending
  expect(events()).toHaveLength(1)
  expect(fetch.mock.calls[0][1]?.signal?.aborted).toBe(true)
  expect(outbox.getCloudSyncState().error).toMatch(/timed out/i)
  expect(vi.getTimerCount()).toBe(0)
})

it.each([404, 503])('keeps reports after HTTP %s without using a legacy increment endpoint', async status => {
  const outbox = await import('./cloudOutbox.ts')
  localStorage.setItem(prefix + 'saved', JSON.stringify(saved()))
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status }))
  await outbox.flushCloudReports()
  expect(events()).toHaveLength(1)
  expect(String(fetch.mock.calls[0][0])).toMatch(/\/api\/progress-events$/)
})

it('requires acknowledgement of the exact event before deleting it', async () => {
  const outbox = await import('./cloudOutbox.ts')
  localStorage.setItem(prefix + 'saved', JSON.stringify(saved()))
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(ack({ ok: true, eventId: 'another-event' }))
  await outbox.flushCloudReports()
  expect(events()).toHaveLength(1)
  expect(outbox.getCloudSyncState().error).toMatch(/did not confirm/i)
})

it('flushes persisted reports on startup with the original device identity and coalesces concurrent flushes', async () => {
  localStorage.setItem(prefix + 'saved', JSON.stringify(saved()))
  localStorage.setItem('freelang-device-id', 'different-current-device')
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const fetch = acknowledgeFetch()
  const outbox = await import('./cloudOutbox.ts')
  const stop = outbox.startCloudSync()
  const first = outbox.flushCloudReports()
  expect(outbox.flushCloudReports()).toBe(first)
  await first
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body)).deviceId).toBe('original-device')
  stop()
})

it('retains independently appended reports and tolerates another tab deleting an acknowledged event', async () => {
  const outbox = await import('./cloudOutbox.ts')
  localStorage.setItem(prefix + 'saved', JSON.stringify(saved()))
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_, init) => {
    const event = JSON.parse(String(init?.body))
    if (event.eventId === 'saved') {
      localStorage.setItem(prefix + 'new-tab', JSON.stringify(saved('new-tab', { createdAt: 2 })))
      localStorage.removeItem(prefix + 'saved')
    }
    return ack({ ok: true, eventId: event.eventId })
  })
  await outbox.flushCloudReports()
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(events()).toHaveLength(0)
})

it('sends an event queued after the final empty read when the previous flush is still completing', async () => {
  const outbox = await import('./cloudOutbox.ts')
  await outbox.queueCloudReport('device', card)
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const fetch = acknowledgeFetch()
  let queued: Promise<boolean> | undefined
  let wasSyncing = false
  const unsubscribe = outbox.subscribeCloudSync(() => {
    const state = outbox.getCloudSyncState()
    if (state.syncing) wasSyncing = true
    else if (wasSyncing && !queued) {
      // A completed flush has already read an empty queue, but its promise still owns running.
      queued = outbox.queueCloudReport('device', { ...card, word: 'late report' })
    }
  })
  const stop = outbox.startCloudSync()
  await outbox.flushCloudReports()
  await queued
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(events()).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(5_000)
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(events()).toHaveLength(0)
  unsubscribe()
  stop()
})

it('uses separate append and flush Web Locks when the browser supports them', async () => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'locks')
  const request = vi.fn(async (_name: string, work: () => unknown) => work())
  Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } })
  try {
    const outbox = await import('./cloudOutbox.ts')
    await outbox.queueCloudReport('device', card)
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    acknowledgeFetch()
    await outbox.flushCloudReports()
    expect(request.mock.calls.map(call => call[0])).toEqual(['freelang-cloud-outbox-write', 'freelang-cloud-outbox-flush'])
    expect(events()).toHaveLength(0)
  } finally {
    if (original) Object.defineProperty(navigator, 'locks', original)
    else Reflect.deleteProperty(navigator, 'locks')
  }
})

it('retries transient failures with a bounded delay and cancels retry timers on app cleanup', async () => {
  const outbox = await import('./cloudOutbox.ts')
  await outbox.queueCloudReport('device', card)
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('', { status: 503 }))
  const stop = outbox.startCloudSync()
  await outbox.flushCloudReports()
  const event = JSON.parse(localStorage.getItem(events()[0])!)
  fetch.mockResolvedValueOnce(ack({ ok: true, eventId: event.eventId }))
  await vi.advanceTimersByTimeAsync(9_999)
  expect(fetch).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1)
  await outbox.flushCloudReports()
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(events()).toHaveLength(0)
  stop()
  await vi.advanceTimersByTimeAsync(1)
  expect(vi.getTimerCount()).toBe(0)
})

it('keeps invalid saved records without sending or discarding them', async () => {
  localStorage.setItem(prefix + 'broken', '{bad JSON')
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const fetch = acknowledgeFetch()
  const outbox = await import('./cloudOutbox.ts')
  await outbox.flushCloudReports()
  expect(fetch).not.toHaveBeenCalled()
  expect(localStorage.getItem(prefix + 'broken')).toBe('{bad JSON')
  expect(outbox.getCloudSyncState().error).toBeTruthy()
})

it('reports queue bounds and storage failures without changing local progress or dropping older reports', async () => {
  const outbox = await import('./cloudOutbox.ts')
  localStorage.setItem('freelang-scores', '{"total":42}')
  for (let i = 0; i < 1000; i++) localStorage.setItem(prefix + i, JSON.stringify(saved(String(i))))
  expect(await outbox.queueCloudReport('device', card)).toBe(false)
  expect(events()).toHaveLength(1000)
  expect(outbox.getCloudSyncState()).toMatchObject({ localOnly: 1, queueError: expect.stringContaining('1,000') })
  localStorage.clear()
  localStorage.setItem('freelang-scores', '{"total":42}')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Quota') })
  expect(await outbox.queueCloudReport('device', card)).toBe(false)
  expect(outbox.getCloudSyncState().localOnly).toBe(2)
  expect(localStorage.getItem('freelang-scores')).toBe('{"total":42}')
})

it('shows a local-only notice if blocked device identity prevents queueing', async () => {
  const cloud = await import('./cloud.ts')
  const outbox = await import('./cloudOutbox.ts')
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Storage denied') })
  expect(await cloud.reportSentenceScore('s1_01', 50)).toBe(false)
  expect(outbox.getCloudSyncState().localOnly).toBe(1)
})
