import { useCallback, useEffect, useRef } from 'react'

type KeyInput = Pick<KeyboardEvent, 'key' | 'repeat' | 'altKey' | 'ctrlKey' | 'metaKey' | 'preventDefault'>
  & { isComposing?: boolean; nativeEvent?: { isComposing?: boolean } }
type Input = { type: 'pointer'; id: number } | { type: 'key'; key: string } | { type: 'click' }
type Owner = Input & { stop: () => void }
const BUTTON_KEYS = [' ', 'Enter']

/** A hold belongs to the pointer, key, or assistive click that began it. */
export function useHoldToSpeak({ enabled, canStart, onStart, onEnd }: {
  enabled: boolean
  canStart: boolean
  onStart: () => void
  onEnd: () => void
}) {
  const owner = useRef<Owner | null>(null)
  const release = useCallback(() => {
    const current = owner.current
    owner.current = null
    current?.stop()
  }, [])
  const begin = useCallback((input: Input) => {
    if (!enabled || !canStart || owner.current) return
    owner.current = { ...input, stop: onEnd }
    onStart()
  }, [canStart, enabled, onEnd, onStart])

  useEffect(() => {
    if (!enabled) release()
  }, [enabled, release])
  useEffect(() => {
    const hidden = () => { if (document.visibilityState === 'hidden') release() }
    window.addEventListener('blur', release)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      window.removeEventListener('blur', release)
      document.removeEventListener('visibilitychange', hidden)
      release()
    }
  }, [release])

  const onPointerDown = useCallback((event: React.PointerEvent<HTMLElement>) => {
    if ((event.button !== undefined && event.button !== 0) || event.isPrimary === false || !enabled || !canStart || owner.current) return
    event.stopPropagation()
    try { event.currentTarget.setPointerCapture?.(event.pointerId) } catch { /* Capture can be unavailable for synthetic/accessibility input. */ }
    begin({ type: 'pointer', id: event.pointerId ?? 0 })
  }, [begin, canStart, enabled])
  const endPointer = useCallback((event: React.PointerEvent<HTMLElement>) => {
    if (owner.current?.type !== 'pointer' || owner.current.id !== (event.pointerId ?? 0)) return
    event.stopPropagation()
    release()
  }, [release])
  const onPointerUp = useCallback((event: React.PointerEvent<HTMLElement>) => {
    if (event.button === undefined || event.button === 0) endPointer(event)
  }, [endPointer])
  const onKeyDown = useCallback((event: KeyInput, keys = BUTTON_KEYS) => {
    if (!enabled || !keys.includes(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.isComposing || event.nativeEvent?.isComposing) return
    event.preventDefault()
    if (!event.repeat) begin({ type: 'key', key: event.key })
  }, [begin, enabled])
  const onKeyUp = useCallback((event: Pick<KeyInput, 'key' | 'preventDefault'>, keys = BUTTON_KEYS) => {
    const owns = owner.current?.type === 'key' && owner.current.key === event.key
    if (!owns && (!enabled || !keys.includes(event.key))) return
    event.preventDefault()
    if (owns) release()
  }, [enabled, release])
  const onClick = useCallback((event: React.MouseEvent) => {
    if (!enabled || event.detail !== 0) return
    event.stopPropagation()
    if (owner.current?.type === 'click') release()
    else begin({ type: 'click' })
  }, [begin, enabled, release])

  return { onPointerDown, onPointerUp, onPointerCancel: endPointer,
    onLostPointerCapture: endPointer, onBlur: release, onKeyDown, onKeyUp, onClick }
}
