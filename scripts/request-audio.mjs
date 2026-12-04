/** Queue only this repository's public practice content in the FAS shared speech catalog. */
import { readdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

export const API = 'https://api.freeappstore.online'
const APP = 'language'
const BATCH_SIZE = 100
const MAX_NEW_CLIPS = 250
const USER_AGENT = 'language-audio-library (+https://github.com/freeappstore-online/language)'

function primaryLanguage(language) {
  return typeof language === 'string' ? language.toLowerCase().split('-')[0] : ''
}

function canonicalText(value) {
  if (typeof value !== 'string') return null
  const text = value.normalize('NFC').trim()
  return text && text.length <= 500 && !/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(text) ? text : null
}

/** Unsupported languages are skipped, never rendered using another language's profile. */
export function selectSpeechInputs(content, profiles) {
  const selected = new Map()
  for (const profile of profiles) {
    const language = primaryLanguage(profile.language)
    if (language && typeof profile.id === 'string' && profile.id && !selected.has(language)) selected.set(language, profile.id)
  }
  const distinct = new Map()
  let unsupported = 0
  let invalid = 0
  for (const item of content) {
    const profileId = selected.get(primaryLanguage(item.language))
    if (!profileId) { unsupported += 1; continue }
    const text = canonicalText(item.text)
    if (!text) { invalid += 1; continue }
    distinct.set(JSON.stringify([profileId, text]), { text, profileId })
  }
  return { clips: [...distinct.values()], unsupported, invalid, languages: [...selected.keys()] }
}

/** Read static source data only; no learner transcripts, input, or private material. */
export async function loadCuratedLibrary() {
  const directory = new URL('../web/src/data/', import.meta.url)
  const files = (await readdir(directory)).filter(name => /^(?:level|sentences)\d+\.ts$/.test(name))
    .sort((left, right) => left.startsWith('level') !== right.startsWith('level')
      ? Number(right.startsWith('level')) - Number(left.startsWith('level'))
      : Number(left.match(/\d+/)[0]) - Number(right.match(/\d+/)[0]))
  const content = []
  const words = []
  let sentenceEntries = 0
  const languages = new Set()
  for (const file of files) {
    const { default: entries } = await import(new URL(file, directory).href)
    const isWords = file.startsWith('level')
    if (isWords) words.push(...entries)
    else sentenceEntries += entries.length
    for (const entry of entries) {
      for (const [language, text] of Object.entries(isWords ? entry.translations : entry.text)) {
        languages.add(language)
        content.push({ language, text })
      }
    }
  }
  const [{ getAlphabet }, { getSyllables }] = await Promise.all([
    import(new URL('alphabet.ts', directory).href), import(new URL('syllables.ts', directory).href),
  ])
  for (const language of languages) {
    for (const card of [...getAlphabet(language), ...getSyllables(language)]) content.push({ language, text: card.pronunciation })
  }
  return {
    content,
    counts: { wordCards: words.length, distinctWords: new Set(words.map(card => card.word)).size, sentenceCards: sentenceEntries, languages: languages.size },
  }
}

class ApiError extends Error {
  constructor(status, budget = false) {
    super(`Shared speech API returned HTTP ${status}`)
    this.status = status
    this.budget = budget
  }
}

async function json(fetchImpl, path, { body, token } = {}) {
  const response = await fetchImpl(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      'User-Agent': USER_AGENT,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok) {
    let error
    try { error = (await response.json()).error } catch { /* Do not print server bodies or input text. */ }
    throw new ApiError(response.status, typeof error === 'string' && error.includes('daily speech generation budget'))
  }
  return response.json()
}

async function oidcToken(fetchImpl, env) {
  if (env.GITHUB_REF !== 'refs/heads/main' || env.GITHUB_REPOSITORY !== 'freeappstore-online/language') {
    throw new Error('Queue requests must run from main of freeappstore-online/language.')
  }
  if (!env.ACTIONS_ID_TOKEN_REQUEST_URL || !env.ACTIONS_ID_TOKEN_REQUEST_TOKEN) {
    throw new Error('Missing GitHub Actions OIDC environment; use the Shared audio library workflow.')
  }
  const url = new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL)
  url.searchParams.set('audience', API)
  const response = await fetchImpl(url.href, {
    headers: { Authorization: `Bearer ${env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` },
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok) throw new Error(`GitHub OIDC returned HTTP ${response.status}`)
  const { value } = await response.json()
  if (typeof value !== 'string' || !value) throw new Error('GitHub OIDC returned no token.')
  return value
}

function checkedClips(result, expected) {
  if (!Array.isArray(result.clips) || result.clips.length !== expected || result.clips.some(clip =>
    !['missing', 'pending', 'ready', 'unavailable'].includes(clip.state))) {
    throw new Error('Shared speech API returned an invalid clip batch.')
  }
  return result.clips
}

/** dryRun still reads profiles and catalog states, but never authenticates or queues work. */
export async function requestAudioLibrary({ dryRun = false, fetchImpl = fetch, env = process.env, readLibrary = loadCuratedLibrary } = {}) {
  const [{ profiles }, library] = await Promise.all([
    json(fetchImpl, '/v1/generation/speech/profiles'), readLibrary(),
  ])
  if (!Array.isArray(profiles)) throw new Error('Shared speech API returned no profile list.')
  const selection = selectSpeechInputs(library.content, profiles)
  const states = []
  for (let at = 0; at < selection.clips.length; at += BATCH_SIZE) {
    const clips = selection.clips.slice(at, at + BATCH_SIZE)
    states.push(...checkedClips(await json(fetchImpl, '/v1/generation/speech/lookup', { body: { clips } }), clips.length))
  }
  const missing = []
  const existing = []
  let unavailable = 0
  states.forEach((state, index) => {
    if (state.state === 'missing') missing.push(selection.clips[index])
    else if (state.state === 'ready' || state.state === 'pending') existing.push(selection.clips[index])
    else unavailable += 1
  })
  const summary = {
    dryRun, ...library.counts, profileLanguages: selection.languages,
    distinctSupportedClips: selection.clips.length, unsupportedEntries: selection.unsupported, invalidEntries: selection.invalid,
    ready: states.filter(clip => clip.state === 'ready').length,
    pending: states.filter(clip => clip.state === 'pending').length, unavailable,
    missing: missing.length, plannedNewRequests: Math.min(missing.length, MAX_NEW_CLIPS),
    associatedExisting: 0, requestedMissing: 0, deferredMissing: missing.length,
    deferredExisting: existing.length, budgetReached: false, rateLimited: false,
  }
  if (dryRun || (!existing.length && !missing.length)) return summary
  const token = await oidcToken(fetchImpl, env)
  const request = async (clips, key) => {
    try {
      const result = checkedClips(await json(fetchImpl, `/v1/apps/${APP}/generation/speech/requests`, { body: { clips }, token }), clips.length)
      // A successful request associates the clip even if it was concurrently queued elsewhere.
      if (result.some(clip => clip.state === 'missing')) throw new Error('Requested clips remain missing.')
      summary[key] += clips.length
      return true
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 429) throw error
      summary.budgetReached = error.budget
      summary.rateLimited = !error.budget
      return false
    }
  }
  // Ready/pending clips cost no generation budget; retain this app's references first.
  for (let at = 0; at < existing.length; at += BATCH_SIZE) {
    if (!await request(existing.slice(at, at + BATCH_SIZE), 'associatedExisting')) {
      summary.deferredExisting = existing.length - summary.associatedExisting
      return summary
    }
  }
  summary.deferredExisting = 0
  const selected = missing.slice(0, MAX_NEW_CLIPS)
  for (let at = 0; at < selected.length; at += BATCH_SIZE) {
    if (!await request(selected.slice(at, at + BATCH_SIZE), 'requestedMissing')) break
  }
  summary.deferredMissing = missing.length - summary.requestedMissing
  return summary
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  if (args.some(argument => argument !== '--dry-run')) {
    console.error('Usage: node --experimental-strip-types scripts/request-audio.mjs [--dry-run]')
    process.exitCode = 1
  } else {
    try { console.log(JSON.stringify(await requestAudioLibrary({ dryRun: args.includes('--dry-run') }), null, 2)) }
    catch (error) { console.error(error.message); process.exitCode = 1 }
  }
}
