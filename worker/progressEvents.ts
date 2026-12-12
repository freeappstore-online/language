interface Statement {
  bind(...values: unknown[]): Statement
  run(): Promise<unknown>
  first<T>(): Promise<T | null>
}

interface Database { prepare(query: string): Statement }

type ProgressEvent = {
  eventId: string
  deviceId: string
} & ({ kind: 'card'; word: string; correct: boolean } | { kind: 'sentence'; sentenceId: string; score: number })

const boundedText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max

function eventFrom(value: unknown): ProgressEvent | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const event = value as Record<string, unknown>
  if (!boundedText(event.eventId, 100) || !boundedText(event.deviceId, 100)) return null
  const identity = { eventId: event.eventId, deviceId: event.deviceId }
  if (event.kind === 'card' && boundedText(event.word, 500) && typeof event.correct === 'boolean') {
    return { ...identity, kind: 'card', word: event.word, correct: event.correct }
  }
  if (event.kind === 'sentence' && boundedText(event.sentenceId, 200)
    && typeof event.score === 'number' && Number.isInteger(event.score) && event.score >= 0 && event.score <= 100) {
    return { ...identity, kind: 'sentence', sentenceId: event.sentenceId, score: event.score }
  }
  return null
}

/** The INSERT and score triggers are one SQLite transaction, including retries. */
export async function recordProgressEvent(db: Database, value: unknown) {
  const event = eventFrom(value)
  if (!event) return { status: 400, body: { error: 'Invalid progress event' } }
  const values = [event.eventId, event.deviceId, event.kind,
    event.kind === 'card' ? event.word : null, event.kind === 'card' ? Number(event.correct) : null,
    event.kind === 'sentence' ? event.sentenceId : null, event.kind === 'sentence' ? event.score : null]
  await db.prepare(`INSERT INTO progress_events (event_id, device_id, kind, word, correct, sentence_id, score)
    VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(event_id) DO NOTHING`).bind(...values).run()
  const saved = await db.prepare(`SELECT event_id, device_id, kind, word, correct, sentence_id, score
    FROM progress_events WHERE event_id = ?`).bind(event.eventId).first<Record<string, unknown>>()
  const fields = ['event_id', 'device_id', 'kind', 'word', 'correct', 'sentence_id', 'score']
  if (!saved || fields.some((field, index) => saved[field] !== values[index])) {
    return { status: 409, body: { error: 'Event ID already belongs to another report' } }
  }
  return { status: 200, body: { ok: true, eventId: event.eventId } }
}
