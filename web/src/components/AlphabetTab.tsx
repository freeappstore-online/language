import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, RotateCw, Volume2 } from 'lucide-react'
import { getAlphabet } from '../data/alphabet.ts'
import { useCardAudio } from '../hooks/useCardAudio.ts'
import { cardTextStyle } from '../services/cardAppearance.ts'
import { t } from '../services/i18n.ts'
import { speech } from '../services/speech.ts'
import { useSpeech } from '../useSpeech.ts'

const control = 'relative grid size-11 place-items-center rounded-full border border-[var(--line-strong)] bg-[var(--glass)] text-[var(--ink)] hover:bg-[var(--glass-hover)]'

export function AlphabetTab({ targetLang, uiLang, audioEnabled, rate }: {
  targetLang: string
  uiLang: string
  audioEnabled: boolean
  rate: number
}) {
  const deck = getAlphabet(targetLang)
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const card = deck[index]
  const { isSpeaking } = useSpeech()

  useCardAudio(card.pronunciation, targetLang, audioEnabled, false, { promptId: card.letter, rate })
  useEffect(() => () => speech.stopSpeaking(), [])

  function move(direction: number) {
    speech.stopSpeaking()
    setRevealed(false)
    setIndex(current => (current + direction + deck.length) % deck.length)
  }

  return (
    <section
      className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3 sm:p-6"
      style={{ background: 'var(--warm-gradient)' }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        move(event.key === 'ArrowLeft' ? -1 : 1)
      }}
    >
      <div className="m-auto flex w-full max-w-sm flex-col items-center gap-4">
        <div className="flex w-full items-baseline justify-between gap-3 text-sm text-[var(--muted)]">
          <h2 className="font-semibold">{t(uiLang, 'alphabet')}</h2>
          <span className="tabular-nums">{index + 1} / {deck.length}</span>
        </div>
        <button
          type="button"
          className="grid min-h-44 w-full place-items-center gap-2 rounded-[1.5rem] border border-[var(--line-strong)] px-4 py-6 shadow-[var(--shadow-soft)]"
          style={{ background: 'var(--card-gradient)' }}
          onClick={() => setRevealed(value => !value)}
          aria-label={`${t(uiLang, 'flipCard')}: ${card.letter}`}
          aria-pressed={revealed}
        >
          <span className="card-text-prompt leading-none text-[var(--ink)]" lang={targetLang} dir="auto" style={cardTextStyle('prompt', 4)}>{card.letter}</span>
          {revealed
            ? <span className="card-text-reading break-words text-[var(--muted)]" dir="auto" style={cardTextStyle('reading', 1.25)} aria-live="polite">{card.reading}</span>
            : <RotateCw className="size-4 text-[var(--muted)]" aria-hidden="true" />}
        </button>
        <div className="flex items-center gap-4">
          <button type="button" className={control} onClick={() => move(-1)} aria-label={t(uiLang, 'previousCard')}>
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`${control} data-[playing=true]:border-[var(--sky)] data-[playing=true]:bg-[var(--sky-soft)] data-[playing=true]:text-[var(--sky-deep)]`}
            data-playing={isSpeaking}
            onClick={() => { void speech.speak(card.pronunciation, targetLang, rate) }}
            aria-label={t(uiLang, 'speaker')}
          >
            {isSpeaking && <span className="pulse-ring pointer-events-none absolute inset-0 rounded-full border border-current motion-reduce:hidden" aria-hidden="true" />}
            <Volume2 className="size-5" aria-hidden="true" />
          </button>
          <button type="button" className={control} onClick={() => move(1)} aria-label={t(uiLang, 'nextCard')}>
            <ChevronRight className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  )
}
