import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useLevelMastery } from '../hooks/useLevelMastery.ts'
import { LEVEL_LABELS } from '../services/levelMetadata.ts'
import { t, type TranslationKey } from '../services/i18n.ts'
import type { LevelFamily, LevelMasteryContext, LevelTrack } from '../services/levelMastery.ts'

const familyLabels: Record<LevelFamily, TranslationKey> = { words: 'cards', spelling: 'spelling', cloze: 'cloze', sentences: 'sentences' }

export function LevelSelector({ currentLevel, levels, deck, alphabetAvailable, syllablesAvailable, uiLang, context, onLevelChange, onDeckChange }: {
  currentLevel: number
  levels: readonly number[]
  deck: 'words' | 'alphabet' | 'syllables'
  alphabetAvailable: boolean
  syllablesAvailable: boolean
  uiLang: string
  context: LevelMasteryContext
  onLevelChange: (level: number) => void
  onDeckChange: (deck: 'alphabet' | 'syllables') => void
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const { summaries, errors } = useLevelMastery(levels, currentLevel, open, context)
  const tt = (key: TranslationKey) => t(uiLang, key)
  const label = deck === 'words' ? `${currentLevel} · ${LEVEL_LABELS[currentLevel] ?? currentLevel}` : tt(deck)
  const current = summaries[currentLevel]
  const percent = (value: number) => new Intl.NumberFormat(uiLang, { style: 'percent', maximumFractionDigits: 0 }).format(value / 100)
  const close = () => { setOpen(false); trigger.current?.focus({ preventScroll: true }) }
  const trackLabel = (id: LevelTrack) => {
    if (id === 'wordRecognition') return tt('touch')
    if (id === 'wordPronunciation') return tt('pronunciationExercise')
    if (id === 'wordMeaning') return tt('meaningExercise')
    return tt(id.endsWith('Touch') ? 'touch' : 'speak')
  }

  useEffect(() => {
    if (open) (menu.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]') ?? menu.current?.querySelector<HTMLButtonElement>('button'))?.focus({ preventScroll: true })
  }, [open])

  return <div className="min-w-0 flex-1 sm:flex-none">
    <button ref={trigger} type="button"
      className="flex h-9 w-full max-w-44 items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--glass)] px-2 text-xs font-bold text-[var(--muted)] hover:bg-[var(--glass-hover)]"
      aria-label={label} title={label} aria-expanded={open} aria-haspopup="dialog"
      onClick={() => setOpen(value => !value)}
      onKeyDown={event => {
        event.stopPropagation()
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setOpen(true) }
        if (event.key === 'Escape') { event.preventDefault(); close() }
      }} onKeyUp={event => event.stopPropagation()}>
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      {deck === 'words' && current?.percent != null && <span className="shrink-0 tabular-nums" aria-label={tt('levelPracticeCompletion')}>{percent(current.percent)}</span>}
      <ChevronDown className={`size-3 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} strokeWidth={2.5} />
    </button>
    {open && <>
      <div className="fixed inset-0 z-40" onClick={close} />
      <div ref={menu} role="dialog" aria-label={tt('levelPracticeCompletion')}
        className="absolute left-2 top-full z-50 mt-1 max-h-[min(32rem,calc(100dvh-5rem))] w-72 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-[var(--line-strong)] bg-[var(--panel-strong)] p-1 shadow-[var(--shadow-soft)] backdrop-blur-xl sm:left-auto sm:right-4"
        onKeyDown={event => {
          // Practice shortcuts must never grade or skip a card while choosing a level.
          event.stopPropagation()
          if (event.key === 'Escape') { event.preventDefault(); close(); return }
          const choices = [...(menu.current?.querySelectorAll<HTMLButtonElement>('[data-level-option]') ?? [])]
          const focused = choices.indexOf(document.activeElement as HTMLButtonElement)
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            const next = focused < 0 ? 0 : (focused + (event.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length
            choices[next]?.focus()
          }
          if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); choices[event.key === 'Home' ? 0 : choices.length - 1]?.focus() }
          if (event.key === 'Tab') {
            const controls = [...(menu.current?.querySelectorAll<HTMLElement>('button, summary') ?? [])]
            const first = controls[0], last = controls[controls.length - 1]
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
            if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
          }
        }} onKeyUp={event => event.stopPropagation()}>
        <div className="space-y-1 border-b border-[var(--line)] px-3 py-2">
          <h2 className="text-xs font-bold">{tt('levelPracticeCompletion')}</h2>
          <p className="text-xs leading-relaxed text-[var(--muted)]">{tt('levelPracticeCompletionDesc')}</p>
          {deck === 'words' && current && <details className="pt-1 text-xs">
            <summary className="cursor-pointer font-semibold">{LEVEL_LABELS[currentLevel]} · {tt('levelProgressBreakdown')}</summary>
            <ul className="space-y-2 py-2">
              {current.families.map(family => <li key={family.id}>
                <div className="flex justify-between gap-2 font-semibold"><span>{tt(familyLabels[family.id])}</span><span>{percent(family.percent)}</span></div>
                <ul className="pl-2 text-[var(--muted)]">{family.tracks.map(track => <li key={track.id} className="flex justify-between gap-2">
                  <span>{trackLabel(track.id)}</span><span className="shrink-0 tabular-nums">{track.mastered}/{track.total} · {percent(track.percent)}</span>
                </li>)}</ul>
              </li>)}
            </ul>
          </details>}
        </div>
        {([['alphabet', alphabetAvailable], ['syllables', syllablesAvailable]] as const).map(([item, available]) => available && <button key={item} type="button" data-level-option aria-pressed={deck === item}
          className="w-full rounded-[0.75rem] px-3 py-2 text-left text-sm font-semibold hover:bg-[var(--glass-hover)] aria-pressed:bg-[var(--accent-soft)]"
          onClick={() => { onDeckChange(item); close() }}>{tt(item)}</button>)}
        {levels.map(level => {
          const completion = summaries[level]?.percent
          const detail = errors[level] ? tt('levelProgressUnavailable') : tt('loading')
          return <button type="button" key={level} data-level-option data-level-completion={completion ?? undefined}
            aria-label={`${level} · ${LEVEL_LABELS[level] ?? level}, ${completion == null ? detail : percent(completion)}`}
            aria-pressed={deck === 'words' && level === currentLevel}
            className="flex w-full items-center gap-2 rounded-[0.75rem] px-3 py-2 text-left text-sm text-[var(--muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] aria-pressed:bg-[var(--accent-soft)] aria-pressed:font-semibold aria-pressed:text-[var(--ink)]"
            onClick={() => { onLevelChange(level); close() }}>
            <span className="font-bold">{level}</span><span className="min-w-0 flex-1">{LEVEL_LABELS[level] ?? level}</span>
            <span className="shrink-0 tabular-nums" title={completion == null ? detail : tt('levelPracticeCompletion')}>{completion == null ? <><span aria-hidden="true">{errors[level] ? '—' : '…'}</span><span className="sr-only">{detail}</span></> : percent(completion)}</span>
          </button>
        })}
      </div>
    </>}
  </div>
}
