import { Suspense, lazy } from 'react'
import { loadFlashcardsTab, loadMissingLetterTab, loadClozeTab, loadSentencesTab, loadPreferencesTab, loadStatsTab } from '../useAppState.ts'
import { SPEECH_SPEED_VALUES, CARD_DELAY_VALUES, type Settings } from '../services/settings.ts'
import type { SentenceLengthFilter } from '../services/practiceContent.ts'
import type { Mode, PracticeMode } from '../types.ts'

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
}

export function TabContent({
  mode, settings, update, currentLevel, listenOnly, alphabetActive, syllablesActive,
  statsMode, changeStatsMode, levelOptions, selectedItem, practiceItem, onCloseStats, sentenceLengthFilter, handleSentenceLengthFilterChange,
  prefsWrapper, onClosePreferences,
}: TabContentProps) {
  const deckKey = `${currentLevel}:${settings.nativeLang}:${settings.targetLang}:${selectedItem ?? ""}`
  const content = (() => {
    switch (mode) {
      case 'flashcards':
        if (alphabetActive || syllablesActive) {
          return <AlphabetTab key={`${settings.flashcardDeck}:${settings.targetLang}:${settings.flashcardInputMode}`} targetLang={settings.targetLang} uiLang={settings.interfaceLang}
            deckType={syllablesActive ? 'syllables' : 'alphabet'}
            attemptLimit={settings.cardAttemptLimit}
            audioEnabled={settings.flashcardAudio} rate={SPEECH_SPEED_VALUES[settings.speechSpeed]}
            correctDelay={CARD_DELAY_VALUES[settings.cardDelay].correct}
            wrongDelay={CARD_DELAY_VALUES[settings.cardDelay].wrong}
            showSkipButton={settings.showSkipButton}
            inputMode={settings.flashcardInputMode} micMode={settings.flashcardMicMode} />
        }
        return (
          <FlashcardsTab
            key={deckKey}
            nativeLang={settings.nativeLang} targetLang={settings.targetLang}
            audioEnabled={settings.flashcardAudio} inputMode={settings.flashcardInputMode}
            micMode={settings.flashcardMicMode}
            speechExercise={settings.flashcardSpeechExercise}
            attemptLimit={settings.cardAttemptLimit}
            showSkipButton={settings.showSkipButton}
            dictionaryDefaultView={settings.dictionaryDefaultView} uiLang={settings.interfaceLang}
            level={currentLevel} listenOnly={listenOnly}
            initialItem={selectedItem}
            speechRate={SPEECH_SPEED_VALUES[settings.speechSpeed]}
            correctDelay={CARD_DELAY_VALUES[settings.cardDelay].correct}
            wrongDelay={CARD_DELAY_VALUES[settings.cardDelay].wrong}
          />
        )
      case 'spelling':
        return (
          <MissingLetterTab
            key={deckKey}
            nativeLang={settings.nativeLang} targetLang={settings.targetLang}
            audioEnabled={settings.flashcardAudio} inputMode={settings.flashcardInputMode}
            micMode={settings.flashcardMicMode} speechRate={SPEECH_SPEED_VALUES[settings.speechSpeed]}
            correctDelay={CARD_DELAY_VALUES[settings.cardDelay].correct} wrongDelay={CARD_DELAY_VALUES[settings.cardDelay].wrong}
            uiLang={settings.interfaceLang} level={currentLevel}
            attemptLimit={settings.cardAttemptLimit}
            showSkipButton={settings.showSkipButton}
            initialItem={selectedItem}
          />
        )
      case 'cloze':
        return (
          <ClozeTab
            key={deckKey}
            nativeLang={settings.nativeLang} targetLang={settings.targetLang}
            level={currentLevel}
            inputMode={settings.sentenceInputMode} uiLang={settings.interfaceLang}
            attemptLimit={settings.cardAttemptLimit}
            showSkipButton={settings.showSkipButton}
            audioEnabled={settings.flashcardAudio} micMode={settings.flashcardMicMode} speechRate={SPEECH_SPEED_VALUES[settings.speechSpeed]}
            correctDelay={CARD_DELAY_VALUES[settings.cardDelay].correct} wrongDelay={CARD_DELAY_VALUES[settings.cardDelay].wrong}
            initialItem={selectedItem}
          />
        )
      case 'sentences':
        return (
          <SentencesTab
            key={`${deckKey}:${sentenceLengthFilter}`}
            nativeLang={settings.nativeLang} targetLang={settings.targetLang}
            level={currentLevel}
            lengthFilter={sentenceLengthFilter} inputMode={settings.sentenceInputMode}
            attemptLimit={settings.cardAttemptLimit}
            showSkipButton={settings.showSkipButton}
            audioEnabled={settings.flashcardAudio} micMode={settings.flashcardMicMode} speechRate={SPEECH_SPEED_VALUES[settings.speechSpeed]}
            correctDelay={CARD_DELAY_VALUES[settings.cardDelay].correct} wrongDelay={CARD_DELAY_VALUES[settings.cardDelay].wrong}
            uiLang={settings.interfaceLang} initialItem={selectedItem}
            onLengthFilterChange={handleSentenceLengthFilterChange}
          />
        )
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
    <Suspense fallback={<div className="flex flex-1 items-center justify-center text-sm text-[var(--muted)]">Loading...</div>}>
      {content}
    </Suspense>
  )
}
