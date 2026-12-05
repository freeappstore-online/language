import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { WordStatsPanel } from './practice/WordStatsPanel.tsx'
import { SentenceStatsPanel } from './practice/SentenceStatsPanel.tsx'
import { MiniStat } from './practice/MiniStat.tsx'
import { DailyStatsPanel } from './practice/DailyStatsPanel.tsx'
import { loadLevel } from '../services/vocabulary.ts'
import { loadPracticeDeck, filterSentencesByLength, type SentenceLengthFilter } from '../services/practiceContent.ts'
import { loadScores, loadWordStats } from '../services/scores.ts'
import { loadSentenceStats } from '../services/sentenceStats.ts'
import { loadClozeStats, CLOZE_PASS_SCORE } from '../services/clozeStats.ts'
import { LEVEL_LABELS } from '../services/levelMetadata.ts'
import { t, type TranslationKey } from '../services/i18n.ts'
import type { FlashCard, PracticeMode, Sentence } from '../types.ts'

const modes: PracticeMode[] = ['flashcards', 'spelling', 'cloze', 'sentences']
const modeLabels: Record<PracticeMode, TranslationKey> = { flashcards: 'cards', spelling: 'spelling', cloze: 'cloze', sentences: 'sentences' }
const backLabels: Record<PracticeMode, TranslationKey> = { flashcards: 'backToCards', spelling: 'backToSpelling', cloze: 'backToCloze', sentences: 'backToSentences' }

export function StatsTab({ mode, onModeChange, level, levelOptions, onLevelChange, nativeLang, targetLang, uiLang,
  lengthFilter, onLengthFilterChange, onClose, onPracticeItem,
}: {
  mode: PracticeMode
  onModeChange: (mode: PracticeMode) => void
  level: number
  levelOptions: number[]
  onLevelChange: (level: number) => void
  nativeLang: string
  targetLang: string
  uiLang: string
  lengthFilter: SentenceLengthFilter
  onLengthFilterChange: (filter: SentenceLengthFilter) => void
  onClose: () => void
  onPracticeItem: (mode: PracticeMode, id: string) => void
}) {
  const [content, setContent] = useState<{ mode: PracticeMode; level: number; words: FlashCard[]; sentences: Sentence[] } | null>(null)
  const [wordStats] = useState(loadWordStats)
  const [sentenceStats] = useState(loadSentenceStats)
  const [clozeStats] = useState(loadClozeStats)
  const wordMode = mode === 'flashcards' || mode === 'spelling'
  const tt = (key: TranslationKey) => t(uiLang, key)
  const scores = wordMode ? loadScores(mode) : null

  useEffect(() => {
    let cancelled = false
    const loading = wordMode ? loadLevel(level).then(words => ({ words, sentences: [] as Sentence[] }))
      : loadPracticeDeck(level).then(sentences => ({ words: [] as FlashCard[], sentences }))
    void loading.then(value => { if (!cancelled) setContent({ mode, level, ...value }) })
    return () => { cancelled = true }
  }, [level, mode, wordMode])

  const loaded = content?.mode === mode && content.level === level
  const sentences = content ? mode === 'sentences' ? filterSentencesByLength(content.sentences, lengthFilter) : content.sentences : []

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-2 sm:p-4">
      <section className="mx-auto flex max-w-5xl flex-col gap-4 rounded-[1.5rem] border border-[var(--line)] bg-[var(--glass-strong)] p-4 shadow-[var(--shadow-card)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="display-font text-3xl text-[var(--ink)]">{tt('stats')}</h1>
          <button type="button" className="flex items-center gap-2 rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-semibold" onClick={onClose}>
            <ArrowLeft className="size-4" aria-hidden="true" />{tt(backLabels[mode])}
          </button>
        </div>
        <DailyStatsPanel uiLang={uiLang} />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="min-w-0 text-sm font-semibold">{tt('statsMode')}
            <select value={mode} onChange={event => onModeChange(event.target.value as PracticeMode)} className="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--panel-strong)] p-2">
              {modes.map(item => <option key={item} value={item}>{tt(modeLabels[item])}</option>)}
            </select>
          </label>
          <label className="min-w-0 text-sm font-semibold">{tt('statsLevel')}
            <select value={level} onChange={event => onLevelChange(Number(event.target.value))} className="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--panel-strong)] p-2">
              {levelOptions.map(item => <option key={item} value={item}>{item} · {LEVEL_LABELS[item] ?? item}</option>)}
            </select>
          </label>
        </div>
        {mode === 'sentences' && (
          <div className="flex flex-wrap gap-2">
            {(['short', 'long'] as const).map(filter => <button key={filter} type="button" aria-pressed={filter === lengthFilter}
              className="rounded-xl border border-[var(--line)] px-3 py-2 text-sm aria-pressed:bg-[var(--accent-soft)]"
              onClick={() => onLengthFilterChange(filter)}>{tt(filter === 'short' ? 'shortLength' : 'longLength')}</button>)}
          </div>
        )}
        {scores && (
          <div className="grid grid-cols-3 gap-2">
            <MiniStat label={tt('statsAccuracy')} value={`${scores.total ? Math.round(scores.correct / scores.total * 100) : 0}%`} color="var(--success)" detail={`${scores.correct}/${scores.total}`} />
            <MiniStat label={tt('statsStreak')} value={String(scores.streak)} color="var(--accent)" detail="" />
            <MiniStat label={tt('statsBestStreak')} value={String(scores.bestStreak)} color="var(--sky)" detail="" />
          </div>
        )}
        {!loaded ? <div role="status">{tt('loading')}</div> : wordMode ? (
          <WordStatsPanel words={content.words} wordStats={wordStats} targetLang={targetLang} nativeLang={nativeLang}
            onPracticeWord={card => onPracticeItem(mode, card.word)} level={level} levelLabel={LEVEL_LABELS[level] ?? String(level)} />
        ) : (
          <SentenceStatsPanel sentences={sentences} stats={mode === 'cloze' ? clozeStats : sentenceStats} targetLang={targetLang} nativeLang={nativeLang}
            onPracticeSentence={sentence => onPracticeItem(mode, sentence.id)} level={level} levelLabel={LEVEL_LABELS[level] ?? String(level)}
            lengthFilter={mode === 'sentences' ? lengthFilter : undefined} uiLang={uiLang} passScore={mode === 'cloze' ? CLOZE_PASS_SCORE : undefined} />
        )}
      </section>
    </div>
  )
}
