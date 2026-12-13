import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

/** Keyboard and focus behaviour shared by the language pickers. Keys never reach practice shortcuts. */
export function usePickerMenu() {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const close = () => { setOpen(false); trigger.current?.focus({ preventScroll: true }) }

  useEffect(() => {
    if (open) (menu.current?.querySelector<HTMLElement>('[aria-checked="true"]') ?? menu.current?.querySelector<HTMLElement>('[role="menuitemradio"]'))?.focus()
  }, [open])

  return {
    open,
    close,
    triggerProps: {
      ref: trigger,
      'aria-haspopup': 'menu' as const,
      'aria-expanded': open,
      onClick: () => setOpen(value => !value),
      onKeyDown: (event: KeyboardEvent) => {
        event.stopPropagation()
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setOpen(true) }
        if (event.key === 'Escape' && open) { event.preventDefault(); close() }
      },
    },
    menuProps: {
      ref: menu,
      role: 'menu',
      onKeyDown: (event: KeyboardEvent) => {
        event.stopPropagation()
        if (event.key === 'Escape') { event.preventDefault(); close(); return }
        // Return focus first, so Tab continues from the trigger rather than the removed menu.
        if (event.key === 'Tab') { close(); return }
        const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])]
        const current = items.indexOf(document.activeElement as HTMLElement)
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
          : event.key === 'ArrowDown' ? (current + 1) % items.length
            : event.key === 'ArrowUp' ? (current <= 0 ? items.length : current) - 1 : -1
        if (next < 0) return
        event.preventDefault()
        items[next]?.focus()
      },
    },
  }
}
