import { act, renderHook } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import { useAppState } from './useAppState.ts'
import type { PracticeMode } from './types.ts'

beforeEach(() => { localStorage.clear(); window.history.replaceState(null, '', '/cards') })

it.each([
  ['flashcards', '/cards'], ['spelling', '/spelling'], ['cloze', '/cloze'], ['sentences', '/sentences?length=short'],
] as [PracticeMode, string][])('opens a dedicated stats route from %s and returns to that exercise', (source, path) => {
  window.history.replaceState(null, '', path)
  const { result } = renderHook(useAppState)
  act(() => result.current.openStats())
  expect(result.current.mode).toBe('stats')
  expect(result.current.isPracticeMode).toBe(false)
  expect(result.current.statsMode).toBe(source)
  expect(window.location.pathname).toBe('/stats')
  expect(new URLSearchParams(window.location.search).get('mode')).toBe(source)
  act(() => result.current.closeStats())
  expect(result.current.mode).toBe(source)
  expect(window.location.pathname + window.location.search).toBe(path)
})

it('restores stats source on reload/back and preserves a chosen practice item', () => {
  window.history.replaceState(null, '', '/stats?mode=spelling')
  const { result } = renderHook(useAppState)
  expect(result.current.mode).toBe('stats')
  expect(result.current.statsMode).toBe('spelling')
  act(() => result.current.practiceItem('spelling', 'ice cream'))
  expect(result.current.mode).toBe('spelling')
  expect(result.current.selectedItem).toBe('ice cream')
  expect(new URLSearchParams(window.location.search).get('item')).toBe('ice cream')
  act(() => {
    window.history.replaceState(null, '', '/stats?mode=sentences&length=short')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  expect(result.current.mode).toBe('stats')
  expect(result.current.statsMode).toBe('sentences')
  expect(result.current.sentenceLengthFilter).toBe('short')
  expect(result.current.selectedItem).toBeUndefined()
  act(() => result.current.practiceItem('sentences', 'sentence-1'))
  expect(window.location.pathname).toBe('/sentences')
  expect(new URLSearchParams(window.location.search).get('length')).toBe('short')
  expect(result.current.selectedItem).toBe('sentence-1')
})

it('defaults a direct stats visit to Words and keeps Preferences return out of Stats', () => {
  window.history.replaceState(null, '', '/stats')
  const { result } = renderHook(useAppState)
  expect(result.current.statsMode).toBe('flashcards')
  act(() => result.current.closeStats())
  act(() => result.current.navigate('preferences'))
  act(() => result.current.closePreferences())
  expect(result.current.mode).toBe('flashcards')
})

it.each(['/cards?item=water', '/spelling?item=water', '/cloze?item=sentence-1', '/sentences?length=short&item=sentence-1'])('opens a suggested category without a stale selected item or resetting mastery (%s)', path => {
  window.history.replaceState(null, '', path)
  localStorage.setItem('freelang-mastery-v1', '{"preserved":{"water":2}}')
  const { result } = renderHook(useAppState)
  act(() => result.current.practiceCategory(4))
  expect(result.current.settings.cardLevel).toBe(4)
  expect(result.current.selectedItem).toBeUndefined()
  expect(new URLSearchParams(window.location.search).has('item')).toBe(false)
  expect(localStorage.getItem('freelang-mastery-v1')).toBe('{"preserved":{"water":2}}')
  if (path.startsWith('/sentences')) expect(window.location.search).toBe('?length=short')
})

it('keeps the chosen sentence length when Back opens another screen', () => {
  window.history.replaceState(null, '', '/sentences?length=short')
  const { result } = renderHook(useAppState)
  act(() => {
    window.history.replaceState(null, '', '/cards')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  expect(result.current.mode).toBe('flashcards')
  act(() => result.current.navigate('sentences'))
  expect(window.location.search).toBe('?length=short')
})
