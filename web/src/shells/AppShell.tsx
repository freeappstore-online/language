import { useEffect, useRef, useState } from 'react'
import { BarChart3, EyeOff, Layers3, MessageSquare, Mic, Settings2, Type, Volume2, VolumeX } from 'lucide-react'
import { FlashcardModeSwitch } from '../components/FlashcardModeSwitch.tsx'
import { TabContent } from '../components/TabContent.tsx'
import { LanguagePicker } from '../components/LanguagePicker.tsx'
import { AudioPlaybackNotice } from '../components/practice/AudioPlaybackNotice.tsx'
import { LevelSelector } from '../components/LevelSelector.tsx'
import { preloadMode } from '../useAppState.ts'
import { t } from '../services/i18n.ts'
import type { useAppState } from '../useAppState.ts'
import type { PracticeInputMode } from '../services/settings.ts'

type AppState = ReturnType<typeof useAppState>
const iconControl = 'flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--glass)] hover:bg-[var(--glass-hover)]'
const modes = ['flashcards', 'spelling', 'cloze', 'sentences'] as const

export function AppShell({ state }: { state: AppState }) {
  const {
    mode, settings, settingsSaveFailed, update, navigate, openStats, closeStats, statsMode, changeStatsMode, selectedItem, practiceItem, practiceCategory, closePreferences,
    listenOnly, toggleListenOnly, sentenceLengthFilter,
    handleSentenceLengthFilterChange, isPracticeMode, isWordPracticeMode,
    currentLevel, levelOptions, activeInputMode, alphabetAvailable, alphabetActive, syllablesAvailable, syllablesActive, characterDeckActive,
  } = state

  const tt = (key: Parameters<typeof t>[1]) => t(settings.interfaceLang, key)
  const changeInputMode = (nextMode: PracticeInputMode) => {
    if (isWordPracticeMode) update({ flashcardInputMode: nextMode })
    else update({ sentenceInputMode: nextMode })
  }
  const showStats = isPracticeMode && !characterDeckActive
  const tabLabel = (m: typeof modes[number]) => tt(({ flashcards: 'cards', spelling: 'spelling', cloze: 'cloze', sentences: 'sentences' } as const)[m])


  return (
    <div className="relative mx-auto flex h-full min-h-0 w-full max-w-[1540px] flex-col">
      {/* Background */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-[-18%] top-[-8%] h-72 w-72 rounded-full bg-[var(--accent-soft)]/35 blur-3xl" />
        <div className="absolute right-[-14%] top-[18%] h-72 w-72 rounded-full bg-[var(--sky-soft)]/30 blur-3xl" />
        <div className="absolute bottom-[-10%] left-[10%] h-80 w-80 rounded-full bg-[var(--mint-soft)]/25 blur-3xl" />
      </div>

      {/* Header */}
      {isPracticeMode && (
      <header className="relative z-20 flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--line)] bg-[var(--dock)] p-2 sm:px-4">
        <div className="short-landscape-hide hidden min-w-0 gap-2 sm:flex sm:flex-wrap">
          <div className="min-w-0 [&>div>button]:w-full sm:[&>div>button]:w-auto">
            <LanguagePicker compact label={tt('learnLanguage')} help={tt('learnLanguageHelp')} value={settings.targetLang} onChange={(code) => update({ targetLang: code })} />
          </div>
          <div className="min-w-0 [&>div>button]:w-full [&_.absolute]:left-auto [&_.absolute]:right-0 sm:[&>div>button]:w-auto sm:[&_.absolute]:left-0 sm:[&_.absolute]:right-auto">
            <LanguagePicker compact label={tt('answerLanguage')} help={tt('answerLanguageHelp')} value={settings.nativeLang} onChange={(code) => update({ nativeLang: code })} />
          </div>
        </div>

        <div className="ml-auto flex w-full min-w-0 max-w-full items-center justify-end gap-1.5 sm:w-auto">

        <LevelSelector currentLevel={currentLevel} levels={levelOptions}
          deck={syllablesActive ? 'syllables' : alphabetActive ? 'alphabet' : 'words'}
          alphabetAvailable={alphabetAvailable} syllablesAvailable={syllablesAvailable} uiLang={settings.interfaceLang}
          context={{ nativeLang: settings.nativeLang, targetLang: settings.targetLang, masteryThreshold: settings.masteryThreshold }}
          onLevelChange={practiceCategory}
          onDeckChange={flashcardDeck => update({ flashcardDeck })} />

        {isPracticeMode && (<>
          <div className="shrink-0 sm:hidden">
            <FlashcardModeSwitch toggle value={activeInputMode} uiLang={settings.interfaceLang} onChange={changeInputMode} />
          </div>
          <div className="hidden shrink-0 sm:block [&>div]:rounded-xl [&>div]:p-0.5 [&_button]:h-9 [&_button]:min-w-9 [&_button]:rounded-lg">
          <FlashcardModeSwitch
            value={activeInputMode}
            uiLang={settings.interfaceLang}
            onChange={changeInputMode}
            compact
          />
          </div>
        </>)}

        {isPracticeMode && (
          <button
            type="button"
            className={`${iconControl} ${settings.flashcardAudio ? 'text-[var(--accent)]' : 'text-[var(--muted)]'}`}
            aria-label={tt('flashcardAudio')}
            title={tt('flashcardAudio')}
            aria-pressed={settings.flashcardAudio}
            onClick={() => update({ flashcardAudio: !settings.flashcardAudio, ...(settings.flashcardAudio ? { flashcardListenFirst: false } : {}) })}
          >
            {settings.flashcardAudio ? <Volume2 className="h-4 w-4" strokeWidth={2} /> : <VolumeX className="h-4 w-4" strokeWidth={2} />}
          </button>
        )}

        {mode === 'flashcards' && !characterDeckActive && (
          <button
            type="button"
            className={`flex size-9 shrink-0 items-center justify-center rounded-xl border hover:bg-[var(--glass-hover)] ${listenOnly ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-deep)]' : 'border-[var(--line)] bg-[var(--glass)] text-[var(--muted)]'}`}
            aria-label={tt('listenFirst')}
            title={tt('listenFirstDesc')}
            aria-pressed={listenOnly}
            onClick={toggleListenOnly}
          >
            <EyeOff className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          </button>
        )}

        {/* Phones: Stats and Preferences share one button to leave room for the level selector. */}
        <div className="shrink-0 sm:hidden">
          <StatsPreferencesMenu showStats={showStats} statsLabel={tt('stats')} preferencesLabel={tt('preferences')}
            onStats={openStats} onPreferences={() => navigate('preferences')} />
        </div>

        {showStats && (
          <button type="button" className={`${iconControl} hidden text-[var(--muted)] sm:flex`}
            aria-label={tt('stats')} title={tt('stats')} onClick={openStats}
            onMouseEnter={() => preloadMode('stats')} onFocus={() => preloadMode('stats')}>
            <BarChart3 className="size-4" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          className={`${iconControl} hidden text-[var(--muted)] sm:flex`}
          aria-label={t(settings.interfaceLang, 'preferences')}
          title={t(settings.interfaceLang, 'preferences')}
          onClick={() => {
            navigate('preferences')
          }}
        >
          <Settings2 className="h-4 w-4" strokeWidth={2} />
        </button>
        </div>
      </header>
      )}

      {settingsSaveFailed && <p role="status" className="relative z-10 shrink-0 border-b border-[var(--line)] bg-[var(--panel-quiet)] px-4 py-2 text-sm text-[var(--muted)]">
        Your settings apply for this session. This browser could not save them, so they may reset when you reopen the app.
      </p>}
      <AudioPlaybackNotice />
      {/* Content — fills space between header and dock */}
      <main className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
        <TabContent
          mode={mode} settings={settings} update={update}
          currentLevel={currentLevel}
          listenOnly={listenOnly} statsMode={statsMode} changeStatsMode={changeStatsMode} levelOptions={levelOptions}
          selectedItem={selectedItem} practiceItem={practiceItem} onCloseStats={closeStats}
          onCategoryChange={practiceCategory}
          alphabetActive={alphabetActive} syllablesActive={syllablesActive}
          sentenceLengthFilter={sentenceLengthFilter}
          onClosePreferences={closePreferences}
          handleSentenceLengthFilterChange={handleSentenceLengthFilterChange}
          prefsWrapper="overflow-y-auto p-2 sm:p-4"
        />
      </main>

      {/* Bottom dock — practice modes only */}
      <nav className="dock relative z-10 shrink-0 border-t border-[var(--line)] bg-[var(--dock)] px-1.5 pb-[max(0.25rem,calc(env(safe-area-inset-bottom)-0.5rem))] pt-1">
        <div className="mx-auto grid max-w-2xl grid-cols-4 gap-1">
          {modes.map((m) => (
            <button
              type="button"
              key={m}
              aria-label={tabLabel(m)}
              className={`dock-tab relative flex h-9 min-w-0 flex-row items-center justify-center gap-1.5 rounded-lg px-1 text-center sm:h-10 ${
                mode === m ? 'bg-[var(--ink)] text-[var(--paper)] shadow-[var(--shadow-card)]' : 'text-[var(--muted)]'
              }`}
              aria-current={mode === m ? 'page' : undefined}
              onClick={() => { navigate(m) }}
              onTouchStart={() => preloadMode(m)}
              onMouseEnter={() => preloadMode(m)}
              onFocus={() => preloadMode(m)}
            >
              <TabIcon name={m} />
              <span className="dock-label min-w-0 truncate text-xs font-semibold" aria-hidden="true">{tabLabel(m)}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}

function TabIcon({ name }: { name: string }) {
  switch (name) {
    case 'flashcards': return <Layers3 className="size-4 shrink-0" strokeWidth={1.8} />
    case 'spelling': return <Type className="size-4 shrink-0" strokeWidth={1.8} />
    case 'cloze': return <MessageSquare className="size-4 shrink-0" strokeWidth={1.8} />
    case 'sentences': return <Mic className="size-4 shrink-0" strokeWidth={1.8} />
    default: return null
  }
}

/** One header button for Stats and Preferences. Without stats it opens Preferences directly. */
function StatsPreferencesMenu({ showStats, statsLabel, preferencesLabel, onStats, onPreferences }: {
  showStats: boolean
  statsLabel: string
  preferencesLabel: string
  onStats: () => void
  onPreferences: () => void
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const close = () => { setOpen(false); trigger.current?.focus({ preventScroll: true }) }
  useEffect(() => { if (open) menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true }) }, [open])
  const label = showStats ? `${statsLabel} · ${preferencesLabel}` : preferencesLabel
  const item = 'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-[var(--ink)] hover:bg-[var(--glass-hover)] focus:bg-[var(--glass-hover)] focus:outline-none'
  return <div className="relative">
    <button ref={trigger} type="button" className={`${iconControl} text-[var(--muted)]`} aria-label={label} title={label}
      {...(showStats ? { 'aria-haspopup': 'menu' as const, 'aria-expanded': open } : {})}
      onClick={() => { if (showStats) setOpen(value => !value); else onPreferences() }}
      onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape' && open) { event.preventDefault(); close() } }}>
      <Settings2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
    </button>
    {open && <>
      <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
      <div role="menu" aria-label={label}
        className="absolute right-0 top-full z-50 mt-1 w-44 rounded-xl border border-[var(--line-strong)] bg-[var(--panel-strong)] p-1 shadow-[var(--shadow-soft)] backdrop-blur-xl"
        ref={menu}
        onKeyDown={event => {
          event.stopPropagation()
          if (event.key === 'Escape' || event.key === 'Tab') { if (event.key === 'Escape') event.preventDefault(); close(); return }
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
          event.preventDefault()
          const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')]
          const index = items.indexOf(document.activeElement as HTMLElement)
          items[(index + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus()
        }}>
        <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onStats() }}
          onMouseEnter={() => preloadMode('stats')}>
          <BarChart3 className="size-4" aria-hidden="true" />{statsLabel}
        </button>
        <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onPreferences() }}>
          <Settings2 className="size-4" aria-hidden="true" />{preferencesLabel}
        </button>
      </div>
    </>}
  </div>
}
