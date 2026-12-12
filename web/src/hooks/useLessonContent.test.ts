import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useLessonContent } from './useLessonContent.ts'

it('hides previous content while changing lessons and ignores a superseded load', async () => {
  let finishSecond!: (value: string[]) => void
  const load = vi.fn((level: number) => level === 2
    ? new Promise<string[]>(resolve => { finishSecond = resolve }) : Promise.resolve([String(level)]))
  const { result, rerender } = renderHook(({ level }) => useLessonContent(level, load), { initialProps: { level: 1 } })
  await act(async () => {})
  expect(result.current.data).toEqual(['1'])
  rerender({ level: 2 })
  expect(result.current.data).toBeNull()
  await act(async () => {})
  rerender({ level: 3 })
  await act(async () => {})
  expect(result.current.data).toEqual(['3'])
  await act(async () => { finishSecond(['2']) })
  expect(result.current.data).toEqual(['3'])
})

it('handles rejected chunks and retries without exposing stale data', async () => {
  const load = vi.fn<(level: number) => Promise<string[]>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(['recovered'])
  const { result } = renderHook(() => useLessonContent(21, load))
  await act(async () => {})
  expect(result.current.error).toBe(true)
  expect(result.current.data).toBeNull()
  act(() => result.current.retry())
  expect(result.current.error).toBe(false)
  await act(async () => {})
  expect(result.current.data).toEqual(['recovered'])
  expect(load).toHaveBeenCalledTimes(2)
})
