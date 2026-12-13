import { useId } from 'react'
import { ChevronDown } from 'lucide-react'
import { usePickerMenu } from '../hooks/usePickerMenu.ts'
import { t, UI_LANGUAGES, type UiLocale } from '../services/i18n.ts'

export function InterfaceLanguagePicker({
  value,
  onChange,
}: {
  value: UiLocale
  onChange: (locale: UiLocale) => void
}) {
  const { open, close, triggerProps, menuProps } = usePickerMenu()
  const menuId = useId()
  const active = UI_LANGUAGES.find((language) => language.code === value) ?? UI_LANGUAGES[0]

  return (
    <div className="relative min-w-0 max-w-full">
      <button
        type="button"
        {...triggerProps}
        aria-label={`${t(value, 'interfaceLanguage')}: ${active.name}`}
        aria-controls={open ? menuId : undefined}
        className="flex min-w-0 max-w-full items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--glass)] px-3 py-2 text-left text-[var(--ink)] shadow-[var(--shadow-card)] hover:bg-[var(--glass-hover)]"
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
          <div className="fixed inset-0 z-40" onClick={close} />
          <div
            id={menuId}
            {...menuProps}
            aria-label={t(value, 'interfaceLanguage')}
            className="absolute left-0 top-full z-50 mt-2 max-h-[min(20rem,60dvh)] w-[min(20rem,calc(100vw-4rem))] overflow-y-auto rounded-[1rem] border border-[var(--line-strong)] bg-[var(--panel-strong)] p-1 shadow-[var(--shadow-soft)] backdrop-blur-xl"
          >
            {UI_LANGUAGES.map((language) => {
              const selected = language.code === active.code
              return (
                <button
                  key={language.code}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  tabIndex={-1}
                  className={`flex w-full items-center gap-2 rounded-[0.75rem] px-3 py-2 text-left text-sm ${
                    selected
                      ? 'bg-[var(--accent-gradient)] font-semibold text-[var(--ink)]'
                      : 'text-[var(--muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)]'
                  }`}
                  onClick={() => {
                    onChange(language.code as UiLocale)
                    close()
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
