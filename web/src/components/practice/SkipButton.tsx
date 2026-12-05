import { SkipForward } from 'lucide-react'
import { t } from '../../services/i18n.ts'

export function SkipButton({ uiLang, onClick, disabled = false }: {
  uiLang: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button type="button"
      className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--glass)] px-3 text-sm font-semibold text-[var(--muted)] hover:bg-[var(--glass-hover)] disabled:cursor-default disabled:opacity-50"
      onPointerDown={event => event.stopPropagation()}
      onClick={onClick} disabled={disabled}>
      <SkipForward className="size-4" aria-hidden="true" />
      <span>{t(uiLang, 'skipCard')}</span>
    </button>
  )
}
