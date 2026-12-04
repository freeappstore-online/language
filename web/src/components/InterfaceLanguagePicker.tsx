import { useId, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { t, UI_LANGUAGES, type UiLocale } from '../services/i18n.ts'

export function InterfaceLanguagePicker({
  value,
  onChange,
}: {
  value: UiLocale
  onChange: (locale: UiLocale) => void
}) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const active = UI_LANGUAGES.find((language) => language.code === value) ?? UI_LANGUAGES[0]

  return (
    <div className="relative min-w-0 max-w-full">
      <button
        ref={trigger}
        type="button"
        aria-label={`${t(value, 'interfaceLanguage')}: ${active.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className="flex min-w-0 max-w-full items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--glass)] px-3 py-2 text-left text-[var(--ink)] shadow-[var(--shadow-card)] hover:bg-[var(--glass-hover)]"
        onClick={() => setOpen(!open)}
      >
        <span className="shrink-0 text-lg">{active.flag}</span>
        <span className="min-w-0">
          <span className="block text-[0.6rem] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">{t(value, 'interfaceLanguage')}</span>
          <span className="block break-words text-sm font-semibold">{active.name}</span>
        </span>
        <ChevronDown className={`h-3 w-3 shrink-0 text-[var(--muted)] transition-transform ${open ? 'rotate-180' : ''}`} strokeWidth={2.2} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            id={menuId}
            role="menu"
            aria-label={t(value, 'interfaceLanguage')}
            className="absolute left-0 top-full z-50 mt-2 max-h-[min(20rem,60dvh)] w-[min(20rem,calc(100vw-4rem))] overflow-y-auto rounded-[1rem] border border-[var(--line-strong)] bg-[var(--panel-strong)] p-1 shadow-[var(--shadow-soft)] backdrop-blur-xl"
            onKeyDown={event => {
              if (event.key === 'Escape') {
                event.preventDefault()
                setOpen(false)
                trigger.current?.focus()
                return
              }
              const direction = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
              if (!direction && event.key !== 'Home' && event.key !== 'End') return
              event.preventDefault()
              const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')]
              const current = items.findIndex(item => item === document.activeElement)
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (current + direction + items.length) % items.length
              items[next]?.focus()
            }}
          >
            {UI_LANGUAGES.map((language) => {
              const selected = language.code === active.code
              return (
                <button
                  key={language.code}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  autoFocus={selected}
                  className={`flex w-full items-center gap-2 rounded-[0.75rem] px-3 py-2 text-left text-sm ${
                    selected
                      ? 'bg-[var(--accent-gradient)] font-semibold text-[var(--ink)]'
                      : 'text-[var(--muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)]'
                  }`}
                  onClick={() => {
                    onChange(language.code as UiLocale)
                    setOpen(false)
                    trigger.current?.focus()
                  }}
                >
                  <span className="shrink-0">{language.flag}</span>
                  <span className="w-7 shrink-0 text-xs font-bold uppercase tracking-[0.12em]">{language.code}</span>
                  <span className="min-w-0 flex-1 break-words">{language.name}</span>
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
