import { useCallback, useLayoutEffect, useRef, type KeyboardEvent } from 'react'

const controls = 'button, a[href], input, select, textarea, [tabindex], [contenteditable="true"]'

function dialogControls(dialog: HTMLElement) {
  return [...dialog.querySelectorAll<HTMLElement>(controls)].filter(control => {
    if (control.tabIndex < 0 || control.matches(':disabled') || control.closest('[hidden], [inert], [aria-hidden="true"]')) return false
    const style = getComputedStyle(control)
    return style.display !== 'none' && style.visibility !== 'hidden' && style.visibility !== 'collapse'
  })
}

/** Contain modal focus without moving it when asynchronous content changes. */
export function useDialogFocus() {
  const dialog = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const container = dialog.current
    if (!container) return
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
    let lastFocused: HTMLElement | null = null
    const focusInside = () => {
      const target = lastFocused?.isConnected && container.contains(lastFocused)
        ? lastFocused : dialogControls(container)[0] ?? container
      target.focus({ preventScroll: true })
    }
    const containFocus = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement && container.contains(event.target)) lastFocused = event.target
      else focusInside()
    }
    document.addEventListener('focusin', containFocus)
    // Removing a focused result can leave focus on body without a focusin event.
    const updates = new MutationObserver(() => {
      if (!container.contains(document.activeElement)) focusInside()
    })
    updates.observe(container, { childList: true, subtree: true })
    focusInside()
    return () => {
      updates.disconnect()
      document.removeEventListener('focusin', containFocus)
      if (trigger?.isConnected && !trigger.matches(':disabled')) trigger.focus({ preventScroll: true })
    }
  }, [])

  const onKeyDown = useCallback((event: KeyboardEvent) => {
    if (event.key !== 'Tab' || !dialog.current) return
    const container = dialog.current
    const options = dialogControls(container)
    const first = options[0] ?? container
    const last = options.at(-1) ?? container
    const current = document.activeElement
    if (!options.length || current === container || (event.shiftKey ? current === first : current === last) || !container.contains(current)) {
      event.preventDefault()
      const target = event.shiftKey ? last : first
      target.focus({ preventScroll: true })
    }
  }, [])

  return { ref: dialog, onKeyDown }
}
