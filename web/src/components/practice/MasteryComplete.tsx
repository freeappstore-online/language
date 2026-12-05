import { t } from '../../services/i18n.ts'

export function MasteryComplete({ uiLang, onReset }: { uiLang: string; onReset: () => void }) {
  return <div className="flex flex-1 items-center justify-center p-4">
    <div className="max-w-md space-y-4 rounded-3xl border border-[var(--line)] bg-[var(--glass)] p-6 text-center" role="status">
      <h2 className="text-xl font-semibold">{t(uiLang, 'masteryComplete')}</h2>
      <p className="text-[var(--muted)]">{t(uiLang, 'masteryCompleteDesc')}</p>
      <button type="button" className="rounded-xl border border-[var(--line-strong)] px-4 py-3 font-semibold" onClick={onReset}>{t(uiLang, 'resetMastery')}</button>
    </div>
  </div>
}
