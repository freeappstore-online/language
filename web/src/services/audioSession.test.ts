import { afterEach, expect, it, vi } from 'vitest'
import { claimPlaybackSession, prepareCaptureSession } from './audioSession.ts'

afterEach(() => { prepareCaptureSession(); vi.unstubAllGlobals() })

it('keeps the newest playback owner active when older callbacks finish', () => {
  const audio = { type: 'auto' }
  vi.stubGlobal('navigator', { audioSession: audio })
  const first = claimPlaybackSession()
  const second = claimPlaybackSession()
  first()
  expect(audio.type).toBe('playback')
  second()
  expect(audio.type).toBe('auto')
})

it('re-applies a category on explicit recovery and releases it before capture', () => {
  const changes: string[] = []
  const audio = { get type() { return changes.at(-1) ?? 'playback' }, set type(value: string) { changes.push(value) } }
  vi.stubGlobal('navigator', { audioSession: audio })
  const release = claimPlaybackSession(true)
  expect(changes).toEqual(['auto', 'playback'])
  prepareCaptureSession()
  expect(audio.type).toBe('auto')
  const current = claimPlaybackSession()
  release()
  expect(audio.type).toBe('playback')
  current()
})

it('does not break browsers where AudioSession is missing or rejects writes', () => {
  vi.stubGlobal('navigator', {})
  expect(() => claimPlaybackSession()()).not.toThrow()
  vi.stubGlobal('navigator', { audioSession: { get type() { return 'auto' }, set type(_value: string) { throw new Error('unsupported') } } })
  expect(() => claimPlaybackSession(true)()).not.toThrow()
  expect(() => prepareCaptureSession()).not.toThrow()
})
