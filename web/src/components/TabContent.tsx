import { Suspense, lazy } from 'react'
import { LessonLoadBoundary } from './practice/LessonLoadBoundary.tsx'
import { loadFlashcardsTab, loadMissingLetterTab, loadClozeTab, loadSentencesTab, loadPreferencesTab, loadStatsTab } from '../useAppState.ts'
import { SPEECH_SPEED_VALUES, CARD_DELAY_VALUES, type Settings } from '../services/settings.ts'
import type { SentenceLengthFilter } from '../services/practiceContent.ts'
import type { Mode, PracticeMode } from '../types.ts'
import { CompletionCategoriesContext, type CompletionCategories } from './practice/completionContext.ts'

const FlashcardsTab = lazy(async () => ({ default: (await loadFlashcardsTab()).FlashcardsTab }))
const AlphabetTab = lazy(async () => ({ default: (await import('./AlphabetTab.tsx')).AlphabetTab }))
const MissingLetterTab = lazy(async () => ({ default: (await loadMissingLetterTab()).MissingLetterTab }))
const ClozeTab = lazy(async () => ({ default: (await loadClozeTab()).ClozeTab }))
const SentencesTab = lazy(async () => ({ default: (await loadSentencesTab()).SentencesTab }))
const PreferencesTab = lazy(async () => ({ default: (await loadPreferencesTab()).PreferencesTab }))
const StatsTab = lazy(async () => ({ default: (await loadStatsTab()).StatsTab }))

interface TabContentProps {
  mode: Mode
  settings: Settings
  update: (patch: Partial<Settings>) => void
  currentLevel: number
  listenOnly: boolean
  alphabetActive: boolean
  syllablesActive: boolean
  statsMode: PracticeMode
  changeStatsMode: (mode: PracticeMode) => void
  levelOptions: number[]
  selectedItem?: string
  practiceItem: (mode: PracticeMode, id: string) => void
  onCloseStats: () => void
  sentenceLengthFilter: SentenceLengthFilter
  handleSentenceLengthFilterChange: (f: SentenceLengthFilter) => void
  prefsWrapper?: string
  onClosePreferences: () => void
  onCategoryChange: (level: number) => void
}

export function TabContent({
  mode, settings, update, currentLevel, listenOnly, alphabetActive, syllablesActive,
  statsMode, changeStatsMode, levelOptions, selectedItem, practiceItem, onCloseStats, sentenceLengthFilter, handleSentenceLengthFilterChange,
  prefsWrapper, onClosePreferences, onCategoryChange,
}: TabContentProps) {
  const deckKey = `${currentLevel}:${settings.nativeLang}:${settings.targetLang}:${selectedItem ?? ""}:${settings.masteryThreshold}`
  const categories: CompletionCategories | null = mode === 'preferences' || mode === 'stats' || (mode === 'flashcards' && (alphabetActive || syllablesActive)) ? null : {
    currentLevel, levels: levelOptions, onChoose: onCategoryChange,
    practice: {
      exercise: mode === 'flashcards' ? 'words' : mode,
      nativeLang: settings.nativeLang, targetLang: settings.targetLang,
      inputMode: mode === 'flashcards' || mode === 'spelling' ? settings.flashcardInputMode : settings.sentenceInputMode,
      speechExercise: settings.flashcardSpeechExercise, masteryThreshold: settings.masteryThreshold,
      lengthFilter: sentenceLengthFilter,
    },
  }
  const practice = {
    nativeLang: settings.nativeLang, targetLang: settings.targetLang, uiLang: settings.interfaceLang,
    audioEnabled: settings.flashcardAudio, micMode: settings.flashcardMicMode,
    correctDelay: CARD_DELAY_VALUES[settings.cardDelay].correct, wrongDelay: CARD_DELAY_VALUES[settings.cardDelay].wrong,
    masteryThreshold: settings.masteryThreshold, attemptLimit: settings.cardAttemptLimit, showSkipButton: settings.showSkipButton,
  }
  // Themed decks also depend on the level, a chosen item and the speech speed.
  const deck = { ...practice, level: currentLevel, initialItem: selectedItem, speechRate: SPEECH_SPEED_VALUES[settings.speechSpeed] }
  const content = (() => {
    switch (mode) {
      case 'flashcards':
        if (alphabetActive || syllablesActive) {
          return <AlphabetTab key={`${settings.flashcardDeck}:${settings.targetLang}:${settings.flashcardInputMode}`} {...practice}
            deckType={syllablesActive ? 'syllables' : 'alphabet'}
            rate={SPEECH_SPEED_VALUES[settings.speechSpeed]} inputMode={settings.flashcardInputMode} />
        }
        return <FlashcardsTab key={`${deckKey}:${settings.flashcardInputMode}:${settings.flashcardSpeechExercise}`} {...deck}
          inputMode={settings.flashcardInputMode} speechExercise={settings.flashcardSpeechExercise}
          dictionaryDefaultView={settings.dictionaryDefaultView} listenOnly={listenOnly} />
      case 'spelling':
        return <MissingLetterTab key={`${deckKey}:${settings.flashcardInputMode}`} {...deck} inputMode={settings.flashcardInputMode} />
      case 'cloze':
        return <ClozeTab key={`${deckKey}:${settings.sentenceInputMode}`} {...deck} inputMode={settings.sentenceInputMode} />
      case 'sentences':
        return <SentencesTab key={`${deckKey}:${sentenceLengthFilter}:${settings.sentenceInputMode}`} {...deck} inputMode={settings.sentenceInputMode}
          lengthFilter={sentenceLengthFilter} onLengthFilterChange={handleSentenceLengthFilterChange} />
      case 'stats':
        return <StatsTab mode={statsMode} onModeChange={changeStatsMode} level={currentLevel} levelOptions={levelOptions}
          onLevelChange={cardLevel => update({ cardLevel })} nativeLang={settings.nativeLang} targetLang={settings.targetLang}
          uiLang={settings.interfaceLang} lengthFilter={sentenceLengthFilter} onLengthFilterChange={handleSentenceLengthFilterChange}
          onClose={onCloseStats} onPracticeItem={practiceItem} />
      case 'preferences':
        return (
          <div className={prefsWrapper}>
            <PreferencesTab settings={settings} update={update} onClose={onClosePreferences} />
          </div>
        )
    }
  })()

  return (
    <LessonLoadBoundary key={mode}>
      <Suspense fallback={<div className="flex flex-1 items-center justify-center text-sm text-[var(--muted)]">Loading...</div>}>
        <CompletionCategoriesContext value={categories}>{content}</CompletionCategoriesContext>
      </Suspense>
    </LessonLoadBoundary>
  )
}
