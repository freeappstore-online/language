import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useApplySettings, useSettings } from './hooks.ts'
import { loadSettings } from './services/settings.ts'

let media: { matches: boolean; addEventListener: ReturnType<typeof vi.fn>; removeEventListener: ReturnType<typeof vi.fn> }

beforeEach(() => {
  localStorage.clear()
  media = { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }
  vi.spyOn(window, 'matchMedia').mockReturnValue(media as unknown as MediaQueryList)
  document.head.insertAdjacentHTML('beforeend', '<meta name="theme-color" media="(prefers-color-scheme: light)" content="#f7f7f7"><meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0a0a0a">')
})

afterEach(() => {
  document.querySelectorAll('meta[name="theme-color"]').forEach(meta => meta.remove())
  vi.restoreAllMocks()
})

const themeColors = () => [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map(meta => meta.content)

it('keeps both system theme hints in sync with an explicit app theme override', () => {
  const settings = loadSettings()
  const { rerender } = renderHook(({ theme }) => useApplySettings({ ...settings, theme }), { initialProps: { theme: 'dark' as 'dark' | 'light' } })
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(themeColors()).toEqual(['#0a0a0a', '#0a0a0a'])

  rerender({ theme: 'light' })
  expect(document.documentElement.style.colorScheme).toBe('light')
  expect(themeColors()).toEqual(['#f7f7f7', '#f7f7f7'])
})

it('updates the page and both native color hints when the device theme changes', () => {
  renderHook(() => useApplySettings({ ...loadSettings(), theme: 'system' }))
  expect(themeColors()).toEqual(['#f7f7f7', '#f7f7f7'])
  act(() => {
    media.matches = true
    media.addEventListener.mock.calls[0][1]()
  })
  expect(document.documentElement.style.colorScheme).toBe('dark')
  expect(themeColors()).toEqual(['#0a0a0a', '#0a0a0a'])
})

it.each(['QuotaExceededError', 'SecurityError'])('keeps session preferences usable after %s and recovers persistence', errorName => {
  const { result } = renderHook(() => {
    const state = useSettings()
    useApplySettings(state.settings)
    return state
  })
  const writer = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Storage is unavailable', errorName)
  })

  act(() => result.current.update({ theme: 'dark' }))
  expect(result.current.settings.theme).toBe('dark')
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(result.current.settingsSaveFailed).toBe(true)
  expect(localStorage.getItem('freelang-settings')).toBeNull()

  act(() => result.current.update({ targetLang: 'ru' }))
  expect(result.current.settings).toMatchObject({ theme: 'dark', targetLang: 'ru' })

  writer.mockRestore()
  act(() => result.current.update({ nativeLang: 'uk' }))
  expect(result.current.settingsSaveFailed).toBe(false)
  expect(loadSettings()).toMatchObject({ theme: 'dark', targetLang: 'ru', nativeLang: 'uk' })
})
