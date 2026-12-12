export function statRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

export function statCount(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0
}

export function nextStatCount(value: number): number {
  return Math.min(Number.MAX_SAFE_INTEGER, value + 1)
}

export function statScore(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : 0
}

/** Read legacy maps without coercing values or rewriting unrelated saved progress. */
export function loadStatMap<T>(key: string, normalize: (entry: Record<string, unknown>) => T): Record<string, T> {
  try {
    const values = statRecord(JSON.parse(localStorage.getItem(key) ?? 'null'))
    return Object.fromEntries(Object.entries(values ?? {}).flatMap(([id, value]) => {
      const entry = statRecord(value)
      return entry ? [[id, normalize(entry)]] : []
    }))
  } catch { return {} }
}
