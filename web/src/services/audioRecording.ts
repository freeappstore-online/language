/** Read a complete media response without retaining invalid or oversized bodies. */
export async function readAudioRecording(response: Response, maxBytes: number): Promise<Blob | null> {
  const type = response.headers.get('content-type')?.trim().toLowerCase() ?? ''
  // Content-Length describes transfer bytes when Fetch has decoded gzip/br.
  const encoding = response.headers.get('content-encoding')?.trim().toLowerCase()
  const lengthHeader = response.headers.get('content-length')?.trim()
  const encoded = encoding !== undefined && encoding !== 'identity'
  const length = !encoded && lengthHeader !== undefined && /^\d+$/.test(lengthHeader) ? Number(lengthHeader) : undefined
  if (response.status !== 200 || !/^audio\/[^\s;/]+(?:\s*;|$)/.test(type)
    || response.headers.has('content-range') || (length !== undefined && length > maxBytes)) {
    await response.body?.cancel()
    return null
  }
  if (!response.body) return null

  const reader = response.body.getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let bytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxBytes) {
        await reader.cancel()
        return null
      }
      chunks.push(new Uint8Array(value))
    }
  } finally { reader.releaseLock() }
  if (!bytes || (length !== undefined && length !== bytes)) return null
  return new Blob(chunks, { type })
}
