import { Suspense, lazy } from 'react'
import { loadFlashcardsTab, loadMissingLetterTab, loadClozeTab, loadSentencesTab, loadPreferencesTab } from '../useAppState.ts'
import { SPEECH_SPEED_VALUES, CARD_DELAY_VALUES, type Settings } from '../services/settings.ts'
import type { SentenceLengthFilter } from '../services/practiceContent.ts'
import type { Mode } from '../types.ts'

const FlashcardsTab = lazy(async () => ({ default: (await loadFlashcardsTab()).FlashcardsTab }))
const AlphabetTab = lazy(async () => ({ default: (await import('./AlphabetTab.tsx')).AlphabetTab }))
const MissingLetterTab = lazy(async () => ({ default: (await loadMissingLetterTab()).MissingLetterTab }))
const ClozeTab = lazy(async () => ({ default: (await loadClozeTab()).ClozeTab }))
const SentencesTab = lazy(async () => ({ default: (await loadSentencesTab()).SentencesTab }))
const PreferencesTab = lazy(async () => ({ default: (await loadPreferencesTab()).PreferencesTab }))

interface TabContentProps {
  mode: Mode
  settings: Settings
  update: (patch: Partial<Settings>) => void
  currentLevel: number
  currentLevelLabel: string
  listenOnly: boolean
  alphabetActive: boolean
  syllablesActive: boolean
  showStats: boolean
  setShowStats: (v: boolean) => void
  sentenceLengthFilter: SentenceLengthFilter
  handleSentenceLengthFilterChange: (f: SentenceLengthFilter) => void
  prefsWrapper?: string
  onClosePreferences: () => void
}

export function TabContent({
  mode, settings, update, currentLevel, currentLevelLabel, listenOnly, alphabetActive, syllablesActive,
  showStats, setShowStats, sentenceLengthFilter, handleSentenceLengthFilterChange,
  prefsWrapper, onClosePreferences,
}: TabContentProps) {
  const deckKey = `${currentLevel}:${settings.nativeLang}:${settings.targetLang}`
  const content = (() => {
    switch (mode) {
      case 'flashcards':
        if (alphabetActive || syllablesActive) {
          return <AlphabetTab key={`${settings.flashcardDeck}:${settings.targetLang}:${settings.flashcardInputMode}`} targetLang={settings.targetLang} uiLang={settings.interfaceLang}
            deckType={syllablesActive ? 'syllables' : 'alphabet'}
            audioEnabled={settings.flashcardAudio} rate={SPEECH_SPEED_VALUES[settings.speechSpeed]}
            correctDelay={CARD_DELAY_VALUES[settings.cardDelay].correct}
            wrongDelay={CARD_DELAY_VALUES[settings.cardDelay].wrong}
            inputMode={settings.flashcardInputMode} micMode={settings.flashcardMicMode} />
        }
        return (
          <FlashcardsTab
            key={deckKey}
            nativeLang={settings.nativeLang} targetLang={settings.targetLang}
            audioEnabled={settings.flashcardAudio} inputMode={settings.flashcardInputMode}
            micMode={settings.flashcardMicMode}
            speechExercise={settings.flashcardSpeechExercise}
            dictionaryDefaultView={settings.dictionaryDefaultView} uiLang={settings.interfaceLang}
            level={currentLevel} levelLabel={currentLevelLabel} listenOnly={listenOnly}
            showStats={showStats} onShowStatsChange={setShowStats}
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
            uiLang={settings.interfaceLang} level={currentLevel} levelLabel={currentLevelLabel}
            showStats={showStats} onShowStatsChange={setShowStats}
          />
        )
      case 'cloze':
        return (
          <ClozeTab
            key={deckKey}
            nativeLang={settings.nativeLang} targetLang={settings.targetLang}
            level={currentLevel} levelLabel={currentLevelLabel}
            inputMode={settings.sentenceInputMode} uiLang={settings.interfaceLang}
            audioEnabled={settings.flashcardAudio} micMode={settings.flashcardMicMode} speechRate={SPEECH_SPEED_VALUES[settings.speechSpeed]}
            correctDelay={CARD_DELAY_VALUES[settings.cardDelay].correct} wrongDelay={CARD_DELAY_VALUES[settings.cardDelay].wrong}
            showStats={showStats} onShowStatsChange={setShowStats}
          />
        )
      case 'sentences':
        return (
          <SentencesTab
            key={`${deckKey}:${sentenceLengthFilter}`}
            nativeLang={settings.nativeLang} targetLang={settings.targetLang}
            level={currentLevel} levelLabel={currentLevelLabel}
            lengthFilter={sentenceLengthFilter} inputMode={settings.sentenceInputMode}
            audioEnabled={settings.flashcardAudio} micMode={settings.flashcardMicMode} speechRate={SPEECH_SPEED_VALUES[settings.speechSpeed]}
            correctDelay={CARD_DELAY_VALUES[settings.cardDelay].correct} wrongDelay={CARD_DELAY_VALUES[settings.cardDelay].wrong}
            uiLang={settings.interfaceLang} showStats={showStats}
            onShowStatsChange={setShowStats}
            onLengthFilterChange={handleSentenceLengthFilterChange}
          />
        )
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
