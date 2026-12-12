import { vi } from 'vitest'

export function memoryCaches() {
  const buckets = new Map<string, Cache>()
  const urlFor = (input: RequestInfo | URL) => new URL(input instanceof Request ? input.url : String(input), 'http://localhost').href
  return {
    open: vi.fn(async (name: string) => {
      if (!buckets.has(name)) {
        const entries = new Map<string, Response>()
        buckets.set(name, {
          match: vi.fn(async (input: RequestInfo | URL) => entries.get(urlFor(input))?.clone()),
          put: vi.fn(async (input: RequestInfo | URL, response: Response) => { entries.set(urlFor(input), response.clone()) }),
          keys: vi.fn(async () => [...entries.keys()].map(url => new Request(url))),
          delete: vi.fn(async (input: RequestInfo | URL) => entries.delete(urlFor(input))),
        } as unknown as Cache)
      }
      return buckets.get(name)!
    }),
    keys: vi.fn(async () => [...buckets.keys()]),
    delete: vi.fn(async (name: string) => buckets.delete(name)),
    has: vi.fn(async (name: string) => buckets.has(name)),
    match: vi.fn(async (input: RequestInfo | URL) => {
      for (const cache of buckets.values()) { const response = await cache.match(input); if (response) return response }
      return undefined
    }),
  }
}
