import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { recordProgressEvent } from '../worker/progressEvents.ts'

const schema = readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8')
const migration = readFileSync(new URL('../worker/migrations/0001_progress_events.sql', import.meta.url), 'utf8')
function fixture() {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec('PRAGMA foreign_keys = ON')
  sqlite.exec(schema)
  sqlite.exec(migration) // Reapplying the additive migration is harmless.
  const db = { prepare(query) {
    let values = []
    return {
      bind(...args) { values = args; return this },
      async run() { return sqlite.prepare(query).run(...values) },
      async first() { return sqlite.prepare(query).get(...values) ?? null },
    }
  } }
  return { sqlite, db }
}
const card = { eventId: 'card-1', deviceId: 'device-1', kind: 'card', word: 'water', correct: true }
const sentence = { eventId: 'sentence-1', deviceId: 'device-1', kind: 'sentence', sentenceId: 's1_01', score: 75 }

test('a lost response followed by a duplicate retry counts a card and sentence once', async () => {
  const { sqlite, db } = fixture()
  try {
    for (const event of [card, sentence]) {
      assert.equal((await recordProgressEvent(db, event)).status, 200)
      assert.equal((await recordProgressEvent(db, event)).status, 200)
    }
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM progress_events').get().n, 2)
    assert.equal(sqlite.prepare('SELECT correct FROM word_stats').get().correct, 1)
    assert.equal(sqlite.prepare('SELECT attempts FROM sentence_stats').get().attempts, 1)
    const user = sqlite.prepare('SELECT * FROM users').get()
    assert.equal(user.total_score, 18)
    assert.equal(user.sentences_practiced, 1)
    assert.equal(user.streak, 1)
  } finally { sqlite.close() }
})

test('conflicting event reuse is rejected without changing the original score', async () => {
  const { sqlite, db } = fixture()
  try {
    await recordProgressEvent(db, card)
    assert.equal((await recordProgressEvent(db, { ...card, correct: false })).status, 409)
    assert.equal((await recordProgressEvent(db, { ...card, deviceId: 'other' })).status, 409)
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1)
    assert.equal(sqlite.prepare('SELECT total_score FROM users').get().total_score, 10)
  } finally { sqlite.close() }
})

test('invalid event values cannot create users, receipts, or scores', async () => {
  const { sqlite, db } = fixture()
  try {
    const invalid = [null, [], {}, { ...card, eventId: '' }, { ...card, correct: 'true' },
      { ...card, word: 'x'.repeat(501) }, { ...card, kind: 'unknown' },
      ...[NaN, Infinity, -1, 101, '75', null, 1.5].map(score => ({ ...sentence, score }))]
    for (const event of invalid) assert.equal((await recordProgressEvent(db, event)).status, 400)
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM progress_events').get().n, 0)
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM users').get().n, 0)
  } finally { sqlite.close() }
})

test('a trigger failure rolls back the event receipt and every partial score write', async () => {
  const { sqlite, db } = fixture()
  try {
    sqlite.exec("CREATE TRIGGER fail_score BEFORE UPDATE ON users BEGIN SELECT RAISE(ABORT, 'simulated write failure'); END;")
    await assert.rejects(recordProgressEvent(db, card), /simulated write failure/)
    for (const table of ['progress_events', 'users', 'word_stats']) {
      assert.equal(sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0)
    }
    sqlite.exec('DROP TRIGGER fail_score')
    assert.equal((await recordProgressEvent(db, card)).status, 200)
    assert.equal(sqlite.prepare('SELECT correct FROM word_stats').get().correct, 1)
  } finally { sqlite.close() }
})

test('incorrect cards reset streaks without removing earned points', async () => {
  const { sqlite, db } = fixture()
  try {
    await recordProgressEvent(db, card)
    await recordProgressEvent(db, { ...card, eventId: 'card-2', correct: false })
    const user = sqlite.prepare('SELECT * FROM users').get()
    assert.equal(user.streak, 0)
    assert.equal(user.best_streak, 1)
    assert.equal(user.total_score, 10)
    const word = sqlite.prepare('SELECT * FROM word_stats').get()
    assert.equal(word.correct, 1)
    assert.equal(word.wrong, 1)
  } finally { sqlite.close() }
})
