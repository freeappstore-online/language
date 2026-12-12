import { BarChart3, EyeOff, Layers3, MessageSquare, Mic, Settings2, Type, Volume2, VolumeX } from 'lucide-react'
import { FlashcardModeSwitch } from '../components/FlashcardModeSwitch.tsx'
import { TabContent } from '../components/TabContent.tsx'
import { LanguagePicker } from '../components/LanguagePicker.tsx'
import { AudioPlaybackNotice } from '../components/practice/AudioPlaybackNotice.tsx'
import { LevelSelector } from '../components/LevelSelector.tsx'
import { preloadMode } from '../useAppState.ts'
import { t } from '../services/i18n.ts'
import type { useAppState } from '../useAppState.ts'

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
        <div className="hidden min-w-0 gap-2 sm:flex sm:flex-wrap">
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

        {isPracticeMode && (
          <div className="shrink-0 [&>div]:rounded-xl [&>div]:p-0.5 [&_button]:h-9 [&_button]:min-w-9 [&_button]:rounded-lg">
          <FlashcardModeSwitch
            value={activeInputMode}
            uiLang={settings.interfaceLang}
            onChange={(nextMode) => {
              if (isWordPracticeMode) update({ flashcardInputMode: nextMode })
              else update({ sentenceInputMode: nextMode })
            }}
            compact
          />
          </div>
        )}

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

        {isPracticeMode && !characterDeckActive && (
          <button type="button" className={`${iconControl} text-[var(--muted)]`}
            aria-label={tt('stats')} title={tt('stats')} onClick={openStats}
            onMouseEnter={() => preloadMode('stats')} onFocus={() => preloadMode('stats')}>
            <BarChart3 className="size-4" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          className={`${iconControl} text-[var(--muted)]`}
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
      <nav className="relative z-10 shrink-0 border-t border-[var(--line)] bg-[var(--dock)] px-2 pb-[calc(env(safe-area-inset-bottom)+0.25rem)] pt-1">
        <div className="mx-auto grid max-w-2xl grid-cols-4 gap-1">
          {modes.map((m) => (
            <button
              type="button"
              key={m}
              className={`relative flex min-w-0 flex-col items-center gap-1 rounded-xl px-1 py-2 text-center ${
                mode === m ? 'bg-[var(--ink)] text-[var(--paper)] shadow-[var(--shadow-card)]' : 'text-[var(--muted)]'
              }`}
              aria-current={mode === m ? 'page' : undefined}
              onClick={() => { navigate(m) }}
              onTouchStart={() => preloadMode(m)}
              onMouseEnter={() => preloadMode(m)}
              onFocus={() => preloadMode(m)}
            >
              <TabIcon name={m} />
              <span className="max-w-full truncate text-xs font-semibold">{tt(({ flashcards: 'cards', spelling: 'spelling', cloze: 'cloze', sentences: 'sentences' } as const)[m])}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}

function TabIcon({ name }: { name: string }) {
  switch (name) {
    case 'flashcards': return <Layers3 className="h-5 w-5" strokeWidth={1.7} />
    case 'spelling': return <Type className="h-5 w-5" strokeWidth={1.7} />
    case 'cloze': return <MessageSquare className="h-5 w-5" strokeWidth={1.7} />
    case 'sentences': return <Mic className="h-5 w-5" strokeWidth={1.7} />
    default: return null
  }
}
