const DAY_MS = 86_400_000

/** A clock rollback makes an answer recent; it must never subtract selection weight. */
export function practiceRecencyWeight(lastSeen: number, now = Date.now()): number {
  if (!Number.isFinite(lastSeen) || !Number.isFinite(now)) return 0
  return Math.min(Math.max((now - lastSeen) / DAY_MS, 0), 2)
}
