import { useState, type ComponentProps } from 'react'
import { createPortal } from 'react-dom'
import { BookOpen } from 'lucide-react'
import { DictionarySheet } from './DictionarySheet.tsx'
import type { DictionaryLookupResult } from '../../services/dictionary.ts'
import { WordIllustration } from './WordIllustration.tsx'
import type { WordIllustrationId } from '../../services/wordIllustrations.ts'
import { t } from '../../services/i18n.ts'

type Props = Omit<ComponentProps<typeof DictionarySheet>, 'status' | 'data' | 'error' | 'onClose'> & {
  englishWord: string
  emoji: string
  illustration?: WordIllustrationId
  showIllustration?: boolean
}

type Lookup =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; data: DictionaryLookupResult | null }
  | { status: 'error'; message: string }

export function CardDictionary(props: Props) {
  // A new prompt owns a new session, including any pending lookup and open sheet.
  const lookupKey = JSON.stringify([props.englishWord, props.displayText, props.targetLang])
  return <DictionaryLookupSession key={lookupKey} {...props} />
}

function DictionaryLookupSession({ englishWord, emoji, illustration, showIllustration = true, ...sheet }: Props) {
  const [open, setOpen] = useState(false)
  const [lookup, setLookup] = useState<Lookup>({ status: 'idle' })

  async function openDictionary() {
    if (!sheet.displayText) return
    setOpen(true)
    if (lookup.status === 'loading' || lookup.status === 'ready') return

    setLookup({ status: 'loading' })
    try {
      const { lookupCardDictionary } = await import('../../services/dictionary.ts')
      const data = await lookupCardDictionary({ englishWord, targetWord: sheet.displayText, targetLang: sheet.targetLang })
      setLookup({ status: 'ready', data })
    } catch (error) {
      setLookup({ status: 'error', message: error instanceof Error ? error.message : 'Dictionary lookup failed.' })
    }
  }

  return (
    <>
      <button
        type="button"
        className={showIllustration ? 'drop-shadow-sm' : 'grid size-9 place-items-center rounded-full border border-[var(--line)] text-[var(--muted)] hover:bg-[var(--glass-hover)]'}
        aria-label={t(sheet.uiLang, 'openDictionary')}
        onClick={(event) => { event.stopPropagation(); void openDictionary() }}
      >
        {showIllustration ? <WordIllustration emoji={emoji} illustration={illustration} /> : <BookOpen className="size-5" aria-hidden="true" />}
      </button>
      {open && createPortal(
        <DictionarySheet
          {...sheet}
          status={lookup.status}
          data={lookup.status === 'ready' ? lookup.data : null}
          error={lookup.status === 'error' ? lookup.message : null}
          onClose={() => setOpen(false)}
        />,
        document.body,
      )}
    </>
  )
}
