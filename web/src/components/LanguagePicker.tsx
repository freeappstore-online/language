import { ChevronDown } from 'lucide-react'
import { usePickerMenu } from '../hooks/usePickerMenu.ts'
import { LANGUAGES } from '../types.ts'

export function LanguagePicker({
  value,
  onChange,
  label,
  compact,
  help,
}: {
  value: string
  onChange: (code: string) => void
  label: string
  compact?: boolean
  help?: string
}) {
  const { open, close, triggerProps, menuProps } = usePickerMenu()
  const current = LANGUAGES.find((lang) => lang.code === value)

  return (
    <div className={`relative ${open ? 'z-50' : ''}`}>
      {compact ? (
        <button
          type="button"
          {...triggerProps}
          className="flex flex-col items-start gap-0.5 rounded-xl border border-[var(--line)] bg-[var(--glass)] px-2 py-1 hover:bg-[var(--glass-hover)]"
          aria-label={`${label}: ${current?.name ?? value}`}
          title={help}
        >
          <span className="text-[0.55rem] font-bold uppercase tracking-[0.08em] text-[var(--muted)]">{label}</span>
          <span className="flex items-center gap-1">
            <span className="text-base">{current?.flag}</span>
            <span className="max-w-[4.5rem] truncate text-xs font-semibold text-[var(--ink)]">{current?.name}</span>
            <ChevronDown className={`h-3 w-3 shrink-0 text-[var(--muted)] transition-transform ${open ? 'rotate-180' : ''}`} strokeWidth={2.2} />
          </span>
        </button>
      ) : (
        <button
          type="button"
          {...triggerProps}
          className="flex w-full items-center justify-between gap-3 rounded-[1.25rem] border border-[var(--line)] bg-[var(--glass)] px-4 py-3 text-left shadow-[var(--shadow-card)] hover:border-[var(--line-strong)] hover:bg-[var(--glass-hover)]"
          aria-label={`${label}: ${current?.name ?? value}`}
          title={help}
        >
          <div className="min-w-0">
            <div className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[var(--muted)]">{label}</div>
            <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
              <span className="text-base">{current?.flag}</span>
              <span className="truncate">{current?.name}</span>
            </div>
          </div>
          <ChevronDown className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform ${open ? 'rotate-180' : ''}`} strokeWidth={2.2} />
        </button>
      )}

      {!compact && help && <p className="mt-1 px-1 text-xs leading-5 text-[var(--muted)]">{help}</p>}

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={close} />
          <div {...menuProps} aria-label={label} className={`absolute left-0 top-full z-50 mt-2 max-h-72 overflow-y-auto rounded-[1.25rem] border border-[var(--line-strong)] bg-[var(--panel-strong)] p-2 shadow-[var(--shadow-soft)] backdrop-blur-xl ${compact ? 'w-64 max-w-[calc(100vw-1rem)]' : 'right-0 min-w-56 max-w-[calc(100vw-1rem)]'}`}>
            {LANGUAGES.map((lang) => {
              const active = lang.code === value
              return (
                <button
                  key={lang.code}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  tabIndex={-1}
                  className={`flex w-full items-center gap-3 rounded-[1rem] px-3 py-3 text-sm ${
                    active
                      ? 'text-[var(--ink)]'
                      : 'text-[var(--muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)]'
                  }`}
                  style={active ? { background: 'var(--accent-gradient)' } : undefined}
                  onClick={() => {
                    onChange(lang.code)
                    close()
                  }}
                >
                  <span className="text-base">{lang.flag}</span>
                  <span className="flex-1 text-left font-medium">{lang.name}</span>
                  {active && <span className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[var(--accent-deep)]">Active</span>}
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
