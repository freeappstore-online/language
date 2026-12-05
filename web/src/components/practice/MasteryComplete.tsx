import { useContext } from 'react'
import { t } from '../../services/i18n.ts'
import { LEVEL_LABELS } from '../../services/levelMetadata.ts'
import { useCategorySuggestions } from '../../hooks/useCategorySuggestions.ts'
import { CompletionCategoriesContext, type CompletionCategories } from './completionContext.ts'

export function MasteryComplete({ uiLang, onReset }: { uiLang: string; onReset: () => void }) {
  const categories = useContext(CompletionCategoriesContext)
  return <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
    <div className="m-auto w-full max-w-md shrink-0 space-y-4 rounded-3xl border border-[var(--line)] bg-[var(--glass)] p-6 text-center" role="status">
      <h2 className="text-xl font-semibold">{t(uiLang, 'masteryComplete')}</h2>
      <p className="text-[var(--muted)]">{t(uiLang, categories ? 'categoryCompleteDesc' : 'masteryCompleteDesc')}</p>
      {categories && <CategorySuggestions context={categories} uiLang={uiLang} />}
      <button type="button" className="rounded-xl border border-[var(--line)] px-4 py-2 text-sm text-[var(--muted)]" onClick={onReset}>{t(uiLang, 'resetMastery')}</button>
    </div>
  </div>
}

function CategorySuggestions({ context, uiLang }: { context: CompletionCategories; uiLang: string }) {
  const { levels, loading, failed, retry } = useCategorySuggestions(context)
  if (loading) return <p className="text-sm text-[var(--muted)]">{t(uiLang, 'findingCategories')}</p>
  return <div className="space-y-3">
    {levels.length > 0 ? <>
      <h3 className="font-semibold">{t(uiLang, 'continueCategory')}</h3>
      <div className="flex flex-col gap-2">
        {levels.map((level, index) => <button key={level} type="button" data-next-category={level}
          className={`rounded-xl border px-4 py-3 font-semibold ${index === 0 ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-deep)]' : 'border-[var(--line-strong)]'}`}
          onClick={() => context.onChoose(level)}>{index === 0 ? `${t(uiLang, 'nextCategory')}: ` : ''}{level} · {LEVEL_LABELS[level] ?? level}</button>)}
      </div>
    </> : !failed && <p className="text-sm text-[var(--muted)]">{t(uiLang, 'allCategoriesMastered')}</p>}
    {failed && <div className="space-y-2 text-sm"><p>{t(uiLang, 'categorySuggestionsFailed')}</p><button type="button" className="rounded-xl border border-[var(--line)] px-3 py-2" onClick={retry}>{t(uiLang, 'retryCategories')}</button></div>}
  </div>
}
