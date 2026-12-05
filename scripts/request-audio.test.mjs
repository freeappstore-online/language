import { test } from 'node:test'
import assert from 'node:assert/strict'
import { API, loadCuratedLibrary, requestAudioLibrary, selectSpeechInputs } from './request-audio.mjs'

const profiles = [{ id: 'zh-profile', language: 'zh-CN' }]
const env = {
  GITHUB_REF: 'refs/heads/main', GITHUB_REPOSITORY: 'freeappstore-online/language',
  ACTIONS_ID_TOKEN_REQUEST_URL: 'https://actions.example/token?request=1',
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'request-token',
}

function fixture({ budgetAt = Infinity, rateLimit = false } = {}) {
  const calls = []
  const writes = []
  const library = {
    content: [
      ...Array.from({ length: 305 }, (_, index) => ({ language: 'zh', text: `词${index}` })),
      { language: 'ru', text: 'окно' },
    ],
    counts: { wordCards: 306, distinctWords: 306, sentenceCards: 0, languages: 2 },
  }
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, ...init })
    const body = init.body ? JSON.parse(init.body) : null
    if (url === `${API}/v1/generation/speech/profiles`) return Response.json({ profiles })
    if (url === `${API}/v1/generation/speech/lookup`) {
      assert.equal(init.headers.Authorization, undefined)
      assert.ok(body.clips.length <= 100)
      return Response.json({ clips: body.clips.map(clip => ({
        clipId: `clip-${clip.text}`,
        state: clip.text === '词0' ? 'ready' : clip.text === '词1' ? 'pending' : clip.text === '词2' ? 'unavailable' : 'missing',
      })) })
    }
    if (url.startsWith('https://actions.example/token')) {
      assert.equal(new URL(url).searchParams.get('audience'), API)
      return Response.json({ value: 'oidc-token' })
    }
    if (url === `${API}/v1/apps/language/generation/speech/requests`) {
      assert.equal(init.headers.Authorization, 'Bearer oidc-token')
      assert.ok(body.clips.length <= 100)
      writes.push(body.clips)
      if (writes.length === budgetAt) return Response.json({ error: rateLimit ? 'speech request rate exceeded' : 'daily speech generation budget exceeded' }, { status: 429 })
      return Response.json({ clips: body.clips.map(clip => ({ clipId: `clip-${clip.text}`, state: 'pending' })) })
    }
    assert.fail(`Unexpected request ${url}`)
  }
  return { fetchImpl, calls, writes, readLibrary: async () => library }
}

test('canonicalizes NFC, preserves case and punctuation, deduplicates only within the matching language profile', () => {
  const selection = selectSpeechInputs([
    { language: 'zh', text: '  你好  ' }, { language: 'zh-Hans', text: '你好' },
    { language: 'zh', text: '你好？' }, { language: 'zh', text: 'e\u0301' }, { language: 'zh', text: 'é' },
    { language: 'en', text: 'Hello' }, { language: 'en', text: 'hello' },
    { language: 'en', text: 'a  b' }, { language: 'en', text: 'a b' },
    { language: 'ru', text: 'окно' }, { language: 'zh', text: 'a\nb' }, { language: 'zh', text: 'x'.repeat(501) },
  ], [...profiles, { id: 'another-zh', language: 'zh' }, { id: 'en-profile', language: 'en-US' }])
  assert.deepEqual(selection.clips, [
    { profileId: 'zh-profile', text: '你好' }, { profileId: 'zh-profile', text: '你好？' }, { profileId: 'zh-profile', text: 'é' },
    { profileId: 'en-profile', text: 'Hello' }, { profileId: 'en-profile', text: 'hello' },
    { profileId: 'en-profile', text: 'a  b' }, { profileId: 'en-profile', text: 'a b' },
  ])
  assert.equal(selection.unsupported, 1)
  assert.equal(selection.invalid, 2)
})

test('loads actual public word/sentence decks and alphabet/syllable pronunciations', async () => {
  const library = await loadCuratedLibrary()
  assert.deepEqual(library.counts, { wordCards: 1002, distinctWords: 837, sentenceCards: 420, languages: 16 })
  assert.ok(library.content.some(item => item.language === 'zh' && item.text === '水'))
  assert.ok(library.content.some(item => item.language === 'ru' && item.text === 'бэ'))
  assert.ok(library.content.some(item => item.language === 'ru' && item.text === 'мама'))
  assert.ok(library.content.some(item => item.language === 'ru' && item.text === 'менять'))
  assert.ok(library.content.some(item => item.language === 'en' && item.text === 'The cat is sleeping'))
})

test('associates existing clips and requests at most 250 supported misses in batches of 100', async () => {
  const f = fixture()
  const result = await requestAudioLibrary({ ...f, env })
  assert.equal(result.associatedExisting, 2)
  assert.equal(result.requestedMissing, 250)
  assert.equal(result.deferredMissing, 52)
  assert.equal(result.unavailable, 1)
  assert.equal(result.unsupportedEntries, 1)
  assert.deepEqual(f.writes.map(clips => clips.length), [2, 100, 100, 50])
  assert.ok(f.writes.flat().every(clip => clip.profileId === 'zh-profile' && clip.text !== 'окно'))
  assert.equal(f.calls.filter(call => call.url.startsWith('https://actions.example/')).length, 1)
})

test('dry run only reads profiles and catalog states without authenticating or queueing', async () => {
  const f = fixture()
  const result = await requestAudioLibrary({ ...f, dryRun: true, env: {} })
  assert.equal(result.plannedNewRequests, 250)
  assert.equal(result.requestedMissing, 0)
  assert.equal(f.writes.length, 0)
  assert.ok(f.calls.every(call => call.url.endsWith('/profiles') || call.url.endsWith('/lookup')))
})

test('a daily budget rejection reports only successful requests and defers the rest', async () => {
  const f = fixture({ budgetAt: 3 })
  const result = await requestAudioLibrary({ ...f, env })
  assert.equal(result.budgetReached, true)
  assert.equal(result.rateLimited, false)
  assert.equal(result.requestedMissing, 100)
  assert.equal(result.deferredMissing, 202)
  assert.equal(f.writes.length, 3)
})

test('rate limits also stop mutation attempts and preserve deferred counts', async () => {
  const f = fixture({ budgetAt: 1, rateLimit: true })
  const result = await requestAudioLibrary({ ...f, env })
  assert.equal(result.rateLimited, true)
  assert.equal(result.requestedMissing, 0)
  assert.equal(result.deferredExisting, 2)
  assert.equal(result.deferredMissing, 302)
})

test('unsupported catalogs never request a token or generation for another language', async () => {
  const f = fixture()
  const result = await requestAudioLibrary({ ...f, env: {}, readLibrary: async () => ({ content: [{ language: 'ru', text: 'окно' }], counts: {} }) })
  assert.equal(result.distinctSupportedClips, 0)
  assert.equal(result.unsupportedEntries, 1)
  assert.equal(f.writes.length, 0)
  assert.equal(f.calls.length, 1)
})

test('queueing refuses a non-main repository context before requesting credentials', async () => {
  const f = fixture()
  await assert.rejects(requestAudioLibrary({ ...f, env: { ...env, GITHUB_REF: 'refs/heads/other' } }), /must run from main/)
  assert.ok(f.calls.every(call => !call.url.includes('/requests') && !call.url.startsWith('https://actions.example/')))
})
