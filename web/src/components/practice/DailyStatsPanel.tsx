import { useEffect, useState } from 'react'
import { dailyTotals, loadDailyStats, localDayKey } from '../../services/dailyStats.ts'
import { t, type TranslationKey } from '../../services/i18n.ts'
import { MiniStat } from './MiniStat.tsx'

const points = (value: number) => value > 0 ? `+${value}` : String(value)

export function DailyStatsPanel({ uiLang }: { uiLang: string }) {
  const [stats] = useState(loadDailyStats)
  const [today, setToday] = useState(() => localDayKey())
  const tt = (key: TranslationKey) => t(uiLang, key)
  const todays = dailyTotals(stats, today)
  const total = dailyTotals(stats)
  const days = Object.keys(stats).sort().reverse()

  useEffect(() => {
    const now = new Date()
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    const timer = window.setTimeout(() => setToday(localDayKey()), midnight.getTime() - now.getTime() + 50)
    return () => window.clearTimeout(timer)
  }, [today])

  const formatDay = (day: string) => {
    const [year, month, date] = day.split('-').map(Number)
    return new Intl.DateTimeFormat(uiLang, { dateStyle: 'medium' }).format(new Date(year, month - 1, date, 12))
  }

  return (
    <section aria-labelledby="daily-points-heading" className="min-w-0 space-y-3 rounded-xl border border-[var(--line)] p-3">
      <div>
        <h2 id="daily-points-heading" className="font-semibold text-[var(--ink)]">{tt('dailyPoints')}</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">{tt('dailyPointsScope')}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <MiniStat label={tt('todayPoints')} value={points(todays.points)} color={todays.points < 0 ? 'var(--error)' : 'var(--success)'} detail={formatDay(today)} />
        <MiniStat label={tt('totalPoints')} value={points(total.points)} color={total.points < 0 ? 'var(--error)' : 'var(--accent)'} detail={`${total.correct} − ${total.failed}`} />
      </div>
      <p className="text-xs leading-relaxed text-[var(--muted)]">{tt('dailyPointsRule')}</p>
      {days.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs" aria-label={tt('dailyHistory')}>
            <thead className="text-[var(--muted)]">
              <tr>
                <th scope="col" className="py-2 pr-2">{tt('dailyDate')}</th>
                <th scope="col" className="px-1 py-2 text-right">{tt('correctTurns')}</th>
                <th scope="col" className="px-1 py-2 text-right">{tt('failedTurns')}</th>
                <th scope="col" className="py-2 pl-1 text-right">{tt('dailyPoints')}</th>
              </tr>
            </thead>
            <tbody>
              {days.map(day => {
                const totals = dailyTotals(stats, day)
                return (
                  <tr key={day} className="border-t border-[var(--line)]">
                    <th scope="row" className="py-2 pr-2 font-medium"><time dateTime={day}>{formatDay(day)}</time></th>
                    <td className="px-1 py-2 text-right tabular-nums text-[var(--success)]">{totals.correct}</td>
                    <td className="px-1 py-2 text-right tabular-nums text-[var(--error)]">{totals.failed}</td>
                    <td className="py-2 pl-1 text-right font-bold tabular-nums" style={{ color: totals.points < 0 ? 'var(--error)' : 'var(--success)' }}>{points(totals.points)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="text-sm text-[var(--muted)]">{tt('noDailyStats')}</p>}
    </section>
  )
}
