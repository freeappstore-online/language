export function LessonLoadError({ onRetry }: { onRetry?: () => void }) {
  return <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 p-4 text-center text-sm text-[var(--muted)]">
    <p>This content could not be loaded. Connect to the internet, then try again. Download lessons in Preferences before going offline.</p>
    {onRetry && <p>If trying again fails, reload the app while connected.</p>}
    <div className="flex flex-wrap justify-center gap-2">
      {onRetry && <button type="button" className="rounded-xl border border-[var(--line)] px-3 py-2 font-semibold text-[var(--ink)]" onClick={onRetry}>Try again</button>}
      <button type="button" className="rounded-xl border border-[var(--line)] px-3 py-2 font-semibold text-[var(--ink)]" onClick={() => window.location.reload()}>Reload app</button>
    </div>
  </div>
}
