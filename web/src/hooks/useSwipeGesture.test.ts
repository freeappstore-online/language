import { describe, it, expect, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useSwipeGesture } from './useSwipeGesture.ts'

function makePointerEvent(clientX: number, pointerId = 1, options: { button?: number; isPrimary?: boolean } = {}) {
  return {
    clientX,
    pointerId,
    button: 0,
    isPrimary: true,
    ...options,
    target: { setPointerCapture: vi.fn() },
  } as unknown as React.PointerEvent
}

describe('useSwipeGesture', () => {
  it('starts with dragX at 0', () => {
    const onSwipe = vi.fn()
    const { result } = renderHook(() => useSwipeGesture({ onSwipe }))
    expect(result.current.dragX).toBe(0)
  })

  it('tracks drag movement', () => {
    const onSwipe = vi.fn()
    const { result } = renderHook(() => useSwipeGesture({ onSwipe }))

    act(() => result.current.handlers.onPointerDown(makePointerEvent(100)))
    act(() => result.current.handlers.onPointerMove(makePointerEvent(150)))
    expect(result.current.dragX).toBe(50)
  })

  it('calls onSwipe("right") when threshold exceeded', () => {
    const onSwipe = vi.fn()
    const { result } = renderHook(() => useSwipeGesture({ onSwipe, threshold: 80 }))

    act(() => result.current.handlers.onPointerDown(makePointerEvent(100)))
    act(() => result.current.handlers.onPointerMove(makePointerEvent(200)))
    act(() => result.current.handlers.onPointerUp(makePointerEvent(200)))
    expect(onSwipe).toHaveBeenCalledWith('right')
  })

  it('calls onSwipe("left") when threshold exceeded negatively', () => {
    const onSwipe = vi.fn()
    const { result } = renderHook(() => useSwipeGesture({ onSwipe, threshold: 80 }))

    act(() => result.current.handlers.onPointerDown(makePointerEvent(200)))
    act(() => result.current.handlers.onPointerMove(makePointerEvent(100)))
    act(() => result.current.handlers.onPointerUp(makePointerEvent(100)))
    expect(onSwipe).toHaveBeenCalledWith('left')
  })

  it('resets dragX and calls onTap for small movements', () => {
    const onSwipe = vi.fn()
    const onTap = vi.fn()
    const { result } = renderHook(() => useSwipeGesture({ onSwipe, onTap }))

    act(() => result.current.handlers.onPointerDown(makePointerEvent(100)))
    act(() => result.current.handlers.onPointerUp(makePointerEvent(105)))
    expect(onSwipe).not.toHaveBeenCalled()
    expect(onTap).toHaveBeenCalled()
    expect(result.current.dragX).toBe(0)
  })

  it('does not respond when disabled', () => {
    const onSwipe = vi.fn()
    const { result } = renderHook(() => useSwipeGesture({ onSwipe, disabled: true }))

    act(() => result.current.handlers.onPointerDown(makePointerEvent(100)))
    act(() => result.current.handlers.onPointerMove(makePointerEvent(300)))
    expect(result.current.dragX).toBe(0)
  })

  it('flyOff sets dragX to +-420', () => {
    const onSwipe = vi.fn()
    const { result } = renderHook(() => useSwipeGesture({ onSwipe }))

    act(() => result.current.flyOff('right'))
    expect(result.current.dragX).toBe(420)

    act(() => result.current.flyOff('left'))
    expect(result.current.dragX).toBe(-420)
  })

  it('resetDrag sets dragX to 0', () => {
    const onSwipe = vi.fn()
    const { result } = renderHook(() => useSwipeGesture({ onSwipe }))

    act(() => result.current.flyOff('right'))
    expect(result.current.dragX).toBe(420)

    act(() => result.current.resetDrag())
    expect(result.current.dragX).toBe(0)
  })

  it.each([30, 110])('suppresses the answer click after a %ipx drag but preserves the next tap', (distance) => {
    const onSwipe = vi.fn()
    const { result } = renderHook(() => useSwipeGesture({ onSwipe }))
    act(() => result.current.handlers.onPointerDown(makePointerEvent(100)))
    act(() => result.current.handlers.onPointerUp(makePointerEvent(100 + distance)))
    const click = { detail: 1, preventDefault: vi.fn(), stopPropagation: vi.fn() } as unknown as React.MouseEvent
    act(() => result.current.handlers.onClickCapture(click))
    expect(click.preventDefault).toHaveBeenCalledTimes(1)
    expect(click.stopPropagation).toHaveBeenCalledTimes(1)
    expect(onSwipe).toHaveBeenCalledTimes(distance > 80 ? 1 : 0)

    act(() => result.current.handlers.onPointerDown(makePointerEvent(100)))
    act(() => result.current.handlers.onPointerUp(makePointerEvent(100)))
    const tap = { preventDefault: vi.fn(), stopPropagation: vi.fn() } as unknown as React.MouseEvent
    act(() => result.current.handlers.onClickCapture(tap))
    expect(tap.preventDefault).not.toHaveBeenCalled()
  })

  it('cancels a pointer drag without grading, replaying, or blocking a later answer', () => {
    const onSwipe = vi.fn()
    const onTap = vi.fn()
    const { result } = renderHook(() => useSwipeGesture({ onSwipe, onTap }))
    act(() => result.current.handlers.onPointerDown(makePointerEvent(100)))
    act(() => result.current.handlers.onPointerMove(makePointerEvent(250)))
    act(() => result.current.handlers.onPointerCancel())
    act(() => result.current.handlers.onPointerUp(makePointerEvent(250)))
    expect(result.current.dragX).toBe(0)
    expect(onSwipe).not.toHaveBeenCalled()
    expect(onTap).not.toHaveBeenCalled()
    const click = { detail: 0, preventDefault: vi.fn() } as unknown as React.MouseEvent
    act(() => result.current.handlers.onClickCapture(click))
    expect(click.preventDefault).not.toHaveBeenCalled()
  })


  it('preserves keyboard answer activation if a disabled swiped button emitted no click', () => {
    const { result } = renderHook(() => useSwipeGesture({ onSwipe: vi.fn() }))
    act(() => result.current.handlers.onPointerDown(makePointerEvent(100)))
    act(() => result.current.handlers.onPointerUp(makePointerEvent(210)))
    const keyboardClick = { detail: 0, preventDefault: vi.fn(), stopPropagation: vi.fn() } as unknown as React.MouseEvent
    act(() => result.current.handlers.onClickCapture(keyboardClick))
    expect(keyboardClick.preventDefault).not.toHaveBeenCalled()
    expect(keyboardClick.stopPropagation).not.toHaveBeenCalled()
  })

})


it.each([{ button: 2 }, { isPrimary: false }])('ignores a non-answer pointer start %j', options => {
  const onSwipe = vi.fn()
  const onTap = vi.fn()
  const { result } = renderHook(() => useSwipeGesture({ onSwipe, onTap }))
  act(() => result.current.handlers.onPointerDown(makePointerEvent(100, 2, options)))
  act(() => result.current.handlers.onPointerMove(makePointerEvent(250, 2, options)))
  act(() => result.current.handlers.onPointerUp(makePointerEvent(250, 2, options)))
  expect(onSwipe).not.toHaveBeenCalled()
  expect(onTap).not.toHaveBeenCalled()
  expect(result.current.dragX).toBe(0)
})

it('keeps the first pointer owner when another finger touches or releases the card', () => {
  const onSwipe = vi.fn()
  const { result } = renderHook(() => useSwipeGesture({ onSwipe }))
  act(() => result.current.handlers.onPointerDown(makePointerEvent(200, 1)))
  act(() => result.current.handlers.onPointerDown(makePointerEvent(500, 2)))
  act(() => result.current.handlers.onPointerMove(makePointerEvent(650, 2)))
  act(() => result.current.handlers.onPointerUp(makePointerEvent(650, 2)))
  expect(onSwipe).not.toHaveBeenCalled()
  expect(result.current.dragX).toBe(0)
  act(() => result.current.handlers.onPointerUp(makePointerEvent(90, 1)))
  expect(onSwipe).toHaveBeenCalledExactlyOnceWith('left')
})

it('does not grade a gesture that became disabled and was later enabled again', () => {
  const onSwipe = vi.fn()
  const onTap = vi.fn()
  const { result, rerender } = renderHook(({ disabled }) => useSwipeGesture({ disabled, onSwipe, onTap }), { initialProps: { disabled: false } })
  act(() => result.current.handlers.onPointerDown(makePointerEvent(100)))
  act(() => result.current.handlers.onPointerMove(makePointerEvent(250)))
  rerender({ disabled: true })
  expect(result.current.dragX).toBe(0)
  rerender({ disabled: false })
  act(() => result.current.handlers.onPointerUp(makePointerEvent(250)))
  expect(onSwipe).not.toHaveBeenCalled()
  expect(onTap).not.toHaveBeenCalled()
})

it('ends the pending gesture when its card resets instead of grading the new round', () => {
  const onSwipe = vi.fn()
  const { result } = renderHook(() => useSwipeGesture({ onSwipe }))
  act(() => result.current.handlers.onPointerDown(makePointerEvent(100)))
  act(() => result.current.handlers.onPointerMove(makePointerEvent(250)))
  act(() => result.current.resetDrag())
  act(() => result.current.handlers.onPointerUp(makePointerEvent(250)))
  expect(onSwipe).not.toHaveBeenCalled()
  expect(result.current.dragX).toBe(0)
})

it('ignores cancellation and capture loss for another pointer', () => {
  const onSwipe = vi.fn()
  const { result } = renderHook(() => useSwipeGesture({ onSwipe }))
  act(() => result.current.handlers.onPointerDown(makePointerEvent(100, 1)))
  act(() => result.current.handlers.onPointerMove(makePointerEvent(200, 1)))
  act(() => result.current.handlers.onPointerCancel(makePointerEvent(200, 2)))
  act(() => result.current.handlers.onLostPointerCapture(makePointerEvent(200, 2)))
  expect(result.current.dragX).toBe(100)
  act(() => result.current.handlers.onPointerUp(makePointerEvent(210, 1)))
  expect(onSwipe).toHaveBeenCalledExactlyOnceWith('right')
})

it('keeps the completed swipe animation and suppresses its click after capture releases', () => {
  let flyOff: (side: 'left' | 'right') => void = vi.fn()
  const { result, rerender } = renderHook(({ disabled }) => useSwipeGesture({ disabled, onSwipe: side => flyOff(side) }), { initialProps: { disabled: false } })
  flyOff = result.current.flyOff
  act(() => result.current.handlers.onPointerDown(makePointerEvent(100)))
  act(() => result.current.handlers.onPointerUp(makePointerEvent(210)))
  rerender({ disabled: true })
  act(() => result.current.handlers.onLostPointerCapture(makePointerEvent(210)))
  expect(result.current.dragX).toBe(420)
  const click = { detail: 1, preventDefault: vi.fn(), stopPropagation: vi.fn() } as unknown as React.MouseEvent
  act(() => result.current.handlers.onClickCapture(click))
  expect(click.preventDefault).toHaveBeenCalledOnce()
})

it('cancels a failed capture without throwing or grading and accepts the next gesture', () => {
  const onSwipe = vi.fn()
  const { result } = renderHook(() => useSwipeGesture({ onSwipe }))
  const failed = makePointerEvent(100)
  vi.mocked((failed.target as Element).setPointerCapture).mockImplementation(() => { throw new DOMException('pointer gone', 'NotFoundError') })
  expect(() => act(() => result.current.handlers.onPointerDown(failed))).not.toThrow()
  act(() => result.current.handlers.onPointerUp(makePointerEvent(210)))
  expect(onSwipe).not.toHaveBeenCalled()
  act(() => result.current.handlers.onPointerDown(makePointerEvent(100)))
  act(() => result.current.handlers.onPointerUp(makePointerEvent(210)))
  expect(onSwipe).toHaveBeenCalledExactlyOnceWith('right')
})
