import { cardTextStyle } from '../../services/cardAppearance.ts'
import { t } from '../../services/i18n.ts'

export function RecognizedSpeech({ transcript, uiLang }: {
  transcript: { text: string; lang: string; matches: boolean } | null
  uiLang: string
}) {
  if (!transcript?.text) return null
  return (
    <span
      className={`card-text-feedback min-w-0 break-words ${transcript.matches ? 'text-[var(--success)]' : 'text-[var(--error)]'}`}
      style={cardTextStyle('feedback', 1.25)}
      lang={transcript.lang}
      dir="auto"
      aria-label={t(uiLang, 'recognizedSpeech')}
      data-matched={transcript.matches}
    >
      “{transcript.text}”
    </span>
  )
}
