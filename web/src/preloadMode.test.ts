import { expect, it, vi } from 'vitest'
import { loadStatsTab, preloadMode } from './useAppState.ts'

vi.mock('./components/StatsTab.tsx', () => { throw new Error('screen unavailable offline') })

it('contains speculative screen preload failures without hiding the actual screen error', async () => {
  await expect(preloadMode('stats')).resolves.toBeUndefined()
  await expect(loadStatsTab()).rejects.toThrow()
})
