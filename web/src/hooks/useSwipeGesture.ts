import { useState, useCallback, useRef, useEffect } from 'react'

export interface SwipeHandlers {
  onPointerDown: (e: React.PointerEvent) => void
  onPointerMove: (e: React.PointerEvent) => void
  onPointerUp: (e: React.PointerEvent) => void
  onPointerCancel: (e?: React.PointerEvent) => void
  onLostPointerCapture: (e: React.PointerEvent) => void
  onClickCapture: (e: React.MouseEvent) => void
}

interface UseSwipeGestureOptions {
  threshold?: number
  disabled?: boolean
  onSwipe: (side: 'left' | 'right') => void
  onTap?: (event: React.PointerEvent) => void
}

type ActivePointer = { id: number; startX: number; target: Element }

export function useSwipeGesture({
  threshold = 80,
  disabled = false,
  onSwipe,
  onTap,
}: UseSwipeGestureOptions) {
  const [dragX, setDragX] = useState(0)
  const pointer = useRef<ActivePointer | null>(null)
  const suppressClick = useRef(false)

  const clearPointer = useCallback((cancelled = false) => {
    const active = pointer.current
    if (!active) return false
    // Clear ownership before releasing capture: lostpointercapture may dispatch
    // synchronously, and cannot cancel an already completed swipe animation.
    pointer.current = null
    if (cancelled) suppressClick.current = true
    try {
      if (active.target.hasPointerCapture?.(active.id)) active.target.releasePointerCapture?.(active.id)
    } catch { /* The surface or pointer may already have gone away. */ }
    return true
  }, [])

  const resetDrag = useCallback(() => {
    clearPointer(true)
    setDragX(0)
  }, [clearPointer])

  // Availability changes and unmounts end the old gesture; re-enabling the
  // surface must not revive a pointer started for a previous round.
  useEffect(() => () => {
    if (clearPointer(true)) setDragX(0)
  }, [disabled, clearPointer])

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    if (disabled || pointer.current || e.button !== 0 || e.isPrimary === false) return
    suppressClick.current = false
    const target = e.target as Element
    pointer.current = { id: e.pointerId, startX: e.clientX, target }
    try {
      // Capture the actual target so an inside answer button keeps native taps.
      target.setPointerCapture?.(e.pointerId)
    } catch { resetDrag() }
  }, [disabled, resetDrag])

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const active = pointer.current
    if (!active || active.id !== e.pointerId) return
    if (disabled) { resetDrag(); return }
    setDragX(e.clientX - active.startX)
  }, [disabled, resetDrag])

  const onPointerUp = useCallback((e: React.PointerEvent) => {
    const active = pointer.current
    if (!active || active.id !== e.pointerId || e.button !== 0) return
    if (disabled) { resetDrag(); return }
    const currentDragX = e.clientX - active.startX
    const moved = Math.abs(currentDragX)
    clearPointer()
    suppressClick.current = moved >= 10

    if (currentDragX < -threshold) {
      onSwipe('left')
    } else if (currentDragX > threshold) {
      onSwipe('right')
    } else {
      setDragX(0)
      if (moved < 10) onTap?.(e)
    }
  }, [disabled, resetDrag, clearPointer, threshold, onSwipe, onTap])

  const onPointerCancel = useCallback((e?: React.PointerEvent) => {
    if (!pointer.current || (e && pointer.current.id !== e.pointerId)) return
    resetDrag()
  }, [resetDrag])

  // A drag or cancelled capture must never activate an answer button too.
  const onClickCapture = useCallback((event: React.MouseEvent) => {
    if (!suppressClick.current) return
    suppressClick.current = false
    if (event.detail === 0) return
    event.preventDefault()
    event.stopPropagation()
  }, [])

  const flyOff = useCallback((side: 'left' | 'right') => setDragX(side === 'left' ? -420 : 420), [])

  return { dragX, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onLostPointerCapture: onPointerCancel, onClickCapture }, resetDrag, flyOff }
}
