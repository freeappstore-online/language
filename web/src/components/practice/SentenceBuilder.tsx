import { useLayoutEffect, useRef, useState } from 'react'
import { cardTextStyle } from '../../services/cardAppearance.ts'
import { t } from '../../services/i18n.ts'
import { sentenceTiles, shuffleSentenceTiles, type SentenceTile } from '../../services/sentenceBuilder.ts'

export function SentenceBuilder({ text, targetLang, uiLang, disabled, feedback, onCheck }: {
  text: string
  targetLang: string
  uiLang: string
  disabled: boolean
  feedback: 'retry' | 'correct' | 'wrong' | null
  onCheck: (tiles: SentenceTile[]) => void
}) {
  const [bank] = useState(() => shuffleSentenceTiles(sentenceTiles(text, targetLang)))
  const [selected, setSelected] = useState<SentenceTile[]>([])
  const bankRef = useRef<HTMLDivElement>(null)
  const checkRef = useRef<HTMLButtonElement>(null)
  const focusAfterChange = useRef<number | 'first' | null>(null)
  const chosen = new Set(selected.map(tile => tile.id))
  const direction = targetLang === 'ar' ? 'rtl' : 'ltr'
  useLayoutEffect(() => {
    const destination = focusAfterChange.current
    if (destination === null) return
    focusAfterChange.current = null
    const target = destination === 'first' ? bankRef.current?.querySelector<HTMLButtonElement>('button')
      : bankRef.current?.querySelector<HTMLButtonElement>(`[data-tile-id="${destination}"]`)
    ;(target ?? checkRef.current)?.focus({ preventScroll: true })
  }, [selected])
  const tileStyle = cardTextStyle('choices', 1)
  const tileClass = 'min-h-11 min-w-11 max-w-full rounded-xl border border-[var(--line-strong)] bg-[var(--glass-strong)] px-3 py-2 break-words text-[var(--ink)] disabled:opacity-50'
  return <div className="w-full space-y-3" data-sentence-builder onPointerDown={event => event.stopPropagation()}>
    <p className="text-sm text-[var(--muted)]">{t(uiLang, 'sentenceBuilderHelp')}</p>
    <div role="group" aria-label={t(uiLang, 'sentenceSelectedWords')} dir={direction} lang={targetLang}
      className="flex min-h-16 flex-wrap items-center gap-2 rounded-xl border border-dashed border-[var(--line-strong)] p-2">
      {selected.map((tile, index) => <button key={tile.id} type="button" className={tileClass} style={tileStyle}
        disabled={disabled} aria-label={`${t(uiLang, 'sentenceRemoveWord')} ${index + 1}: ${tile.text}`}
        onClick={event => {
          if (event.detail === 0) focusAfterChange.current = tile.id
          setSelected(current => current.filter(item => item.id !== tile.id))
        }}><bdi>{tile.text}</bdi></button>)}
      {!selected.length && <span className="px-1 text-sm text-[var(--muted)]">{t(uiLang, 'sentenceSelectedWords')}</span>}
    </div>
    <div ref={bankRef} role="group" aria-label={t(uiLang, 'sentenceAvailableWords')} dir={direction} lang={targetLang} className="flex flex-wrap justify-center gap-2">
      {bank.filter(tile => !chosen.has(tile.id)).map(tile => <button key={tile.id} type="button" className={tileClass} style={tileStyle}
        disabled={disabled} aria-label={`${t(uiLang, 'sentenceAddWord')}: ${tile.text}`} data-tile-id={tile.id}
        onClick={event => {
          if (event.detail === 0) focusAfterChange.current = 'first'
          setSelected(current => current.some(item => item.id === tile.id) ? current : [...current, tile])
        }}><bdi>{tile.text}</bdi></button>)}
    </div>
    <div className="flex flex-wrap justify-center gap-2">
      <button type="button" className={tileClass} disabled={disabled || !selected.length} onClick={event => {
        if (event.detail === 0) focusAfterChange.current = 'first'
        setSelected([])
      }}>{t(uiLang, 'clearAnswer')}</button>
      <button ref={checkRef} type="button" className={`${tileClass} font-semibold`} disabled={disabled || !bank.length || selected.length !== bank.length}
        onClick={() => onCheck(selected)}>{t(uiLang, 'checkAnswer')}</button>
    </div>
    {feedback && <p role="status" className="text-sm font-semibold text-[var(--ink)]">{t(uiLang, feedback === 'retry' ? 'sentenceRetry' : feedback === 'correct' ? 'sentenceCorrect' : 'sentenceWrong')}</p>}
  </div>
}
