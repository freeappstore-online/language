import { CARD_FONTS, CARD_TEXT_ROLES, DEFAULT_CARD_APPEARANCE, type CardAppearance, type CardFont } from '../services/cardAppearance.ts'
import { t, type TranslationKey } from '../services/i18n.ts'

const roleLabels: Record<typeof CARD_TEXT_ROLES[number], TranslationKey> = {
  prompt: 'cardPromptText', reading: 'cardReadingText', choices: 'cardChoicesText', answer: 'cardAnswerText', feedback: 'cardFeedbackText',
}

const fontLabels: Record<CardFont, TranslationKey> = {
  default: 'default', sans: 'cardFontSans', serif: 'cardFontSerif', mono: 'cardFontMono',
}

export function CardAppearanceControls({ value, onChange, uiLang }: {
  value: CardAppearance
  onChange: (appearance: CardAppearance) => void
  uiLang: string
}) {
  const tt = (key: TranslationKey) => t(uiLang, key)

  return (
    <div className="grid gap-2.5 sm:gap-3 sm:grid-cols-2">
      {CARD_TEXT_ROLES.map(role => {
        const label = tt(roleLabels[role])
        return (
          <fieldset key={role} className="min-w-0 space-y-1.5 sm:space-y-2 sm:rounded-xl sm:border sm:border-[var(--line)] sm:p-3">
            <legend className="text-sm font-semibold sm:px-1">{label}</legend>
            <select
              className="w-full rounded-lg border border-[var(--line-strong)] bg-[var(--panel-strong)] p-2 text-sm"
              aria-label={`${label} · ${tt('cardFont')}`}
              value={value[role].font}
              onChange={event => onChange({ ...value, [role]: { ...value[role], font: event.target.value as CardFont } })}
            >
              {(Object.keys(CARD_FONTS) as CardFont[]).map(font => <option key={font} value={font}>{tt(fontLabels[font])}</option>)}
            </select>
            <SizeSlider label={`${label} · ${tt('cardSize')}`} value={value[role].size} onChange={size => onChange({ ...value, [role]: { ...value[role], size } })} />
          </fieldset>
        )
      })}
      <div className="sm:rounded-xl sm:border sm:border-[var(--line)] sm:p-3">
        <SizeSlider label={tt('cardImageSize')} value={value.imageSize} onChange={imageSize => onChange({ ...value, imageSize })} />
      </div>
      <button type="button" className="justify-self-start rounded-lg border border-[var(--line-strong)] px-3 py-2 text-sm font-semibold"
        onClick={() => onChange(DEFAULT_CARD_APPEARANCE)}>{tt('resetCardAppearance')}</button>
    </div>
  )
}

function SizeSlider({ label, value, onChange }: { label: string; value: number; onChange: (size: number) => void }) {
  return (
    <label className="block text-sm">
      <span className="flex justify-between gap-2"><span>{label}</span><span aria-hidden="true">{value}%</span></span>
      <input type="range" min={60} max={160} step={5} value={value} aria-valuetext={`${value}%`}
        onChange={event => onChange(event.target.valueAsNumber)} className="mt-1 w-full accent-[var(--accent)]" />
    </label>
  )
}
