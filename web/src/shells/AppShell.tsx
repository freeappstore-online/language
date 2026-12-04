import { useState } from 'react'
import { BarChart3, ChevronDown, Headphones, Layers3, MessageSquare, Mic, Settings2, Type, Volume2, VolumeX } from 'lucide-react'
import { FlashcardModeSwitch } from '../components/FlashcardModeSwitch.tsx'
import { TabContent } from '../components/TabContent.tsx'
import { LanguagePicker } from '../components/LanguagePicker.tsx'
import { LEVEL_LABELS } from '../services/levelMetadata.ts'
import { preloadMode } from '../useAppState.ts'
import { t } from '../services/i18n.ts'
import type { useAppState } from '../useAppState.ts'

type AppState = ReturnType<typeof useAppState>
const iconControl = 'flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--glass)] hover:bg-[var(--glass-hover)]'
const modes = ['flashcards', 'spelling', 'cloze', 'sentences'] as const

export function AppShell({ state }: { state: AppState }) {
  const {
    mode, settings, update, navigate, showStats, setShowStats, closePreferences,
    listenOnly, toggleListenOnly, liveScores, sentenceLengthFilter,
    handleSentenceLengthFilterChange, isPracticeMode, isWordPracticeMode,
    currentLevel, levelOptions, activeInputMode, alphabetAvailable, alphabetActive, syllablesAvailable, syllablesActive, characterDeckActive,
  } = state

  const [levelOpen, setLevelOpen] = useState(false)
  const currentLevelLabel = LEVEL_LABELS[currentLevel] ?? `Level ${currentLevel}`
  const alphabetLabel = t(settings.interfaceLang, 'alphabet')
  const tt = (key: Parameters<typeof t>[1]) => t(settings.interfaceLang, key)
  const deckLabel = syllablesActive ? tt('syllables') : alphabetActive ? alphabetLabel : `${currentLevel} · ${currentLevelLabel}`


  return (
    <div className="relative mx-auto flex h-full min-h-0 w-full max-w-[1540px] flex-col">
      {/* Background */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-[-18%] top-[-8%] h-72 w-72 rounded-full bg-[var(--accent-soft)]/35 blur-3xl" />
        <div className="absolute right-[-14%] top-[18%] h-72 w-72 rounded-full bg-[var(--sky-soft)]/30 blur-3xl" />
        <div className="absolute bottom-[-10%] left-[10%] h-80 w-80 rounded-full bg-[var(--mint-soft)]/25 blur-3xl" />
      </div>

      {/* Header */}
      <header className="relative z-20 flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--line)] bg-[var(--dock)] p-2 sm:px-4">
        <div className="grid w-full min-w-0 grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <div className="min-w-0 [&>div>button]:w-full sm:[&>div>button]:w-auto">
            <LanguagePicker compact label={tt('learnLanguage')} help={tt('learnLanguageHelp')} value={settings.targetLang} onChange={(code) => update({ targetLang: code })} />
          </div>
          <div className="min-w-0 [&>div>button]:w-full [&_.absolute]:left-auto [&_.absolute]:right-0 sm:[&>div>button]:w-auto sm:[&_.absolute]:left-0 sm:[&_.absolute]:right-auto">
            <LanguagePicker compact label={tt('answerLanguage')} help={tt('answerLanguageHelp')} value={settings.nativeLang} onChange={(code) => update({ nativeLang: code })} />
          </div>
        </div>

        <div className="ml-auto flex w-full min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5 sm:w-auto">

        {isPracticeMode && (
          <div>
            <button
              type="button"
              className="flex h-9 max-w-44 items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--glass)] px-2 text-xs font-bold text-[var(--muted)] hover:bg-[var(--glass-hover)]"
              aria-label={deckLabel}
              title={deckLabel}
              onClick={() => setLevelOpen(!levelOpen)}
              aria-expanded={levelOpen}
            >
              <span className="truncate">{deckLabel}</span>
              <ChevronDown className={`size-3 shrink-0 transition-transform ${levelOpen ? 'rotate-180' : ''}`} strokeWidth={2.5} />
            </button>
            {levelOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setLevelOpen(false)} />
                <div className="absolute left-2 top-full z-50 mt-1 max-h-72 w-56 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-[var(--line-strong)] bg-[var(--panel-strong)] p-1 shadow-[var(--shadow-soft)] backdrop-blur-xl sm:left-auto sm:right-4">
                  {alphabetAvailable && (
                    <button type="button" aria-pressed={alphabetActive}
                      className="w-full rounded-[0.75rem] px-3 py-2 text-left text-sm font-semibold hover:bg-[var(--glass-hover)] aria-pressed:bg-[var(--accent-soft)]"
                      onClick={() => { update({ flashcardDeck: 'alphabet' }); setShowStats(false); setLevelOpen(false) }}>
                      {alphabetLabel}
                    </button>
                  )}
                  {syllablesAvailable && (
                    <button type="button" aria-pressed={syllablesActive}
                      className="w-full rounded-[0.75rem] px-3 py-2 text-left text-sm font-semibold hover:bg-[var(--glass-hover)] aria-pressed:bg-[var(--accent-soft)]"
                      onClick={() => { update({ flashcardDeck: 'syllables' }); setShowStats(false); setLevelOpen(false) }}>
                      {t(settings.interfaceLang, 'syllables')}
                    </button>
                  )}
                  {levelOptions.map((l) => (
                    <button
                      type="button"
                      key={l}
                      aria-pressed={!characterDeckActive && l === currentLevel}
                      className={`flex w-full items-center gap-2 rounded-[0.75rem] px-3 py-2 text-left text-sm ${
                        !characterDeckActive && l === currentLevel
                          ? 'bg-[var(--accent-gradient)] font-semibold text-[var(--ink)]'
                          : 'text-[var(--muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)]'
                      }`}
                      onClick={() => { update(mode === 'flashcards' ? { cardLevel: l, flashcardDeck: 'words' } : { cardLevel: l }); setLevelOpen(false) }}
                    >
                      <span className="font-bold">{l}</span>
                      <span>{LEVEL_LABELS[l]}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {isPracticeMode && (
          <div className="[&>div]:rounded-xl [&>div]:p-0.5 [&_button]:h-9 [&_button]:min-w-9 [&_button]:rounded-lg">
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

        {isWordPracticeMode && (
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
            className={`flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-bold hover:bg-[var(--glass-hover)] ${listenOnly ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-deep)]' : 'border-[var(--line)] bg-[var(--glass)] text-[var(--muted)]'}`}
            aria-label={tt('listenFirst')}
            title={tt('listenFirstDesc')}
            aria-pressed={listenOnly}
            onClick={toggleListenOnly}
          >
            <Headphones className="h-4 w-4" strokeWidth={2} />
            <span className="hidden sm:inline">{tt('listenFirst')}</span>
          </button>
        )}

        {isPracticeMode && !characterDeckActive && (
          <button
            type="button"
            className="flex h-9 items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--glass)] px-2 text-xs font-bold hover:bg-[var(--glass-hover)] aria-pressed:border-[var(--sky)]"
            aria-label={isWordPracticeMode ? `${tt('stats')}: ${liveScores.correct} / ${liveScores.total - liveScores.correct}` : tt('stats')}
            title={tt('stats')}
            aria-pressed={showStats}
            onClick={() => setShowStats(!showStats)}
          >
            {isWordPracticeMode ? (
              <>
                <span className="text-[var(--success)]">{liveScores.correct}</span>
                <span className="text-[var(--muted)]">/</span>
                <span className="text-[var(--error)]">{liveScores.total - liveScores.correct}</span>
              </>
            ) : <BarChart3 className="size-4 text-[var(--muted)]" aria-hidden="true" />}
          </button>
        )}

        <button
          type="button"
          className={`${iconControl} ${mode === 'preferences' ? 'text-[var(--accent)]' : 'text-[var(--muted)]'}`}
          aria-label={t(settings.interfaceLang, 'preferences')}
          title={t(settings.interfaceLang, 'preferences')}
          aria-pressed={mode === 'preferences'}
          onClick={() => {
            if (mode === 'preferences') closePreferences()
            else { navigate('preferences'); setShowStats(false) }
          }}
        >
          <Settings2 className="h-4 w-4" strokeWidth={2} />
        </button>
        </div>
      </header>

      {/* Content — fills space between header and dock */}
      <main className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
        <TabContent
          mode={mode} settings={settings} update={update}
          currentLevel={currentLevel} currentLevelLabel={currentLevelLabel}
          listenOnly={listenOnly} showStats={showStats} setShowStats={setShowStats}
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
              onClick={() => { navigate(m); setShowStats(false) }}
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
