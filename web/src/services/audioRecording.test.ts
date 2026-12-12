import { expect, it, vi } from 'vitest'
import { readAudioRecording } from './audioRecording.ts'

it('accepts complete audio without a declared length and preserves its media type', async () => {
  const clip = await readAudioRecording(new Response('recording', { headers: { 'content-type': 'Audio/MP4; codecs=mp4a.40.2' } }), 100)
  expect(clip?.type).toBe('audio/mp4; codecs=mp4a.40.2')
  expect(await clip?.text()).toBe('recording')
})

it.each(['gzip', 'br', 'GZIP'])('measures decoded bytes instead of %s transfer length', async encoding => {
  const clip = await readAudioRecording(new Response('decoded recording', { headers: {
    'content-type': 'audio/mp4', 'content-encoding': encoding, 'content-length': '100',
  } }), 20)
  expect(await clip?.text()).toBe('decoded recording')
})

it('rejects an explicitly empty recording instead of treating zero length as unknown', async () => {
  expect(await readAudioRecording(new Response('', { headers: { 'content-type': 'audio/mp4', 'content-length': '0' } }), 20)).toBeNull()
  expect(await readAudioRecording(new Response('recording', { headers: { 'content-type': 'audio/mp4', 'content-length': '0' } }), 20)).toBeNull()
})

it('cancels invalid media before reading and oversized streams at the actual byte limit', async () => {
  const invalidCancel = vi.fn()
  const invalid = new Response(new ReadableStream({ cancel: invalidCancel }), { headers: { 'content-type': 'text/html' } })
  expect(await readAudioRecording(invalid, 10)).toBeNull()
  expect(invalidCancel).toHaveBeenCalledOnce()

  const oversizedCancel = vi.fn()
  const oversized = new Response(new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(11)) }, cancel: oversizedCancel,
  }), { headers: { 'content-type': 'audio/mp4', 'content-encoding': 'gzip', 'content-length': '1' } })
  expect(await readAudioRecording(oversized, 10)).toBeNull()
  expect(oversizedCancel).toHaveBeenCalledOnce()
  expect(oversized.body?.locked).toBe(false)
})

it('releases a failed stream so the caller can fall back without retaining a clip', async () => {
  const response = new Response(new ReadableStream({ start(controller) { controller.error(new Error('connection lost')) } }), { headers: { 'content-type': 'audio/mp4' } })
  await expect(readAudioRecording(response, 10)).rejects.toThrow('connection lost')
  expect(response.body?.locked).toBe(false)
})
