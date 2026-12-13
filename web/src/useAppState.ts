import { startTransition, useState, useEffect, useCallback, useRef } from 'react'
import { useApplySettings, useSettings } from './hooks.ts'
import { MAX_SENTENCE_LEVEL, type SentenceLengthFilter } from './services/practiceContent.ts'
import { LEVELS } from './services/levelMetadata.ts'
import { getAlphabet } from './data/alphabet.ts'
import { getSyllables } from './data/syllables.ts'
import type { Mode, PracticeMode } from './types.ts'

const PATH_TO_MODE: Record<string, Mode> = {
  '/': 'flashcards',
  '/cards': 'flashcards',
  '/spelling': 'spelling',
  '/missing-letters': 'spelling',
  '/cloze': 'cloze',
  '/phrases': 'sentences',
  '/speak': 'sentences',
  '/sentences': 'sentences',
  '/preferences': 'preferences',
  '/stats': 'stats',
}

const MODE_TO_PATH: Record<Mode, string> = {
  flashcards: '/cards',
  spelling: '/spelling',
  cloze: '/cloze',
  sentences: '/sentences',
  preferences: '/preferences',
  stats: '/stats',
}

function getModeFromPath(): Mode {
  return PATH_TO_MODE[window.location.pathname] ?? 'flashcards'
}

function getStatsModeFromLocation(): PracticeMode {
  const source = new URLSearchParams(window.location.search).get('mode')
  return source === 'spelling' || source === 'cloze' || source === 'sentences' ? source : 'flashcards'
}

function getSelectedItemFromLocation() {
  return new URLSearchParams(window.location.search).get('item') ?? undefined
}

function getSentenceLengthFilterFromLocation(): SentenceLengthFilter {
  const params = new URLSearchParams(window.location.search)
  if (params.get('length') === 'short') return 'short'
  if (window.location.pathname === '/phrases') return 'short'
  return 'long'
}

function getPathForMode(mode: Mode, sentenceLengthFilter: SentenceLengthFilter) {
  if (mode !== 'sentences') return MODE_TO_PATH[mode]
  return sentenceLengthFilter === 'short' ? '/sentences?length=short' : '/sentences'
}

export const loadFlashcardsTab = () => import('./components/FlashcardsTab.tsx')
export const loadMissingLetterTab = () => import('./components/MissingLetterTab.tsx')
export const loadClozeTab = () => import('./components/ClozeTab.tsx')
export const loadSentencesTab = () => import('./components/SpeakTab.tsx')
export const loadPreferencesTab = () => import('./components/PreferencesTab.tsx')
export const loadStatsTab = () => import('./components/StatsTab.tsx')

const tabLoaders: Record<Mode, () => Promise<unknown>> = {
  flashcards: loadFlashcardsTab, spelling: loadMissingLetterTab, cloze: loadClozeTab,
  sentences: loadSentencesTab, preferences: loadPreferencesTab, stats: loadStatsTab,
}

export function preloadMode(mode: Mode): Promise<void> {
  // Hover/focus/touch warming is best effort; the screen boundary owns recovery.
  return tabLoaders[mode]().then(() => undefined, () => undefined)
}

export function useAppState() {
  const [mode, setMode] = useState<Mode>(getModeFromPath)
  const [statsMode, setStatsMode] = useState<PracticeMode>(getStatsModeFromLocation)
  const [selectedItem, setSelectedItem] = useState(getSelectedItemFromLocation)
  const lastPracticeMode = useRef<PracticeMode>(mode === 'preferences' || mode === 'stats' ? getStatsModeFromLocation() : mode)
  useEffect(() => { if (mode !== 'preferences' && mode !== 'stats') lastPracticeMode.current = mode }, [mode])
  const [sentenceLengthFilter, setSentenceLengthFilter] = useState<SentenceLengthFilter>(getSentenceLengthFilterFromLocation)
  const { settings, update, settingsSaveFailed } = useSettings()
  useApplySettings(settings)
  const listenOnly = settings.flashcardListenFirst

  const toggleListenOnly = useCallback(() => {
    update({ flashcardListenFirst: !listenOnly, ...(!listenOnly ? { flashcardAudio: true } : {}) })
  }, [listenOnly, update])

  const navigate = useCallback((m: Mode) => {
    setSelectedItem(undefined)
    startTransition(() => setMode(m))
    window.history.pushState(null, '', getPathForMode(m, sentenceLengthFilter))
  }, [sentenceLengthFilter])
  const closePreferences = useCallback(() => navigate(lastPracticeMode.current), [navigate])

  const practiceCategory = useCallback((level: number) => {
    if (mode === 'preferences' || mode === 'stats' || !LEVELS.includes(level)) return
    setSelectedItem(undefined)
    update({ cardLevel: level, ...(mode === 'flashcards' ? { flashcardDeck: 'words' as const } : {}) })
    window.history.pushState(null, '', getPathForMode(mode, sentenceLengthFilter))
  }, [mode, sentenceLengthFilter, update])

  const openStats = useCallback(() => {
    const source = mode === 'preferences' || mode === 'stats' ? lastPracticeMode.current : mode
    setStatsMode(source)
    setSelectedItem(undefined)
    startTransition(() => setMode('stats'))
    window.history.pushState(null, '', `/stats?${new URLSearchParams({ mode: source, length: sentenceLengthFilter })}`)
  }, [mode, sentenceLengthFilter])

  const changeStatsMode = useCallback((source: PracticeMode) => {
    setStatsMode(source)
    window.history.replaceState(null, '', `/stats?${new URLSearchParams({ mode: source, length: sentenceLengthFilter })}`)
  }, [sentenceLengthFilter])

  const closeStats = useCallback(() => navigate(statsMode), [navigate, statsMode])
  const practiceItem = useCallback((source: PracticeMode, item: string) => {
    if (source === 'flashcards') update({ flashcardDeck: 'words' })
    setSelectedItem(item)
    lastPracticeMode.current = source
    startTransition(() => setMode(source))
    const path = new URL(getPathForMode(source, sentenceLengthFilter), window.location.origin)
    path.searchParams.set('item', item)
    window.history.pushState(null, '', path.pathname + path.search)
  }, [sentenceLengthFilter, update])

  const handleSentenceLengthFilterChange = useCallback((nextFilter: SentenceLengthFilter) => {
    setSentenceLengthFilter(nextFilter)
    if (mode === 'sentences') {
      window.history.replaceState(null, '', getPathForMode('sentences', nextFilter))
    } else if (mode === 'stats') {
      window.history.replaceState(null, '', `/stats?${new URLSearchParams({ mode: statsMode, length: nextFilter })}`)
    }
  }, [mode, statsMode])

  useEffect(() => {
    const onPop = () => {
      const mode = getModeFromPath()
      startTransition(() => setMode(mode))
      // Other screens' URLs do not carry the sentence length.
      if (mode === 'sentences' || mode === 'stats') setSentenceLengthFilter(getSentenceLengthFilterFromLocation())
      setStatsMode(getStatsModeFromLocation())
      setSelectedItem(getSelectedItemFromLocation())
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const isWordPracticeMode = mode === 'flashcards' || mode === 'spelling'
  const isSentencePracticeMode = mode === 'cloze' || mode === 'sentences'
  const isPracticeMode = isWordPracticeMode || isSentencePracticeMode
  const alphabetAvailable = mode === 'flashcards' && getAlphabet(settings.targetLang).length > 0
  const alphabetActive = alphabetAvailable && settings.flashcardDeck === 'alphabet'
  const syllablesAvailable = mode === 'flashcards' && getSyllables(settings.targetLang).length > 0
  const syllablesActive = syllablesAvailable && settings.flashcardDeck === 'syllables'
  const characterDeckActive = alphabetActive || syllablesActive
  const statsSentenceMode = mode === 'stats' && (statsMode === 'cloze' || statsMode === 'sentences')
  const maxLevel = isSentencePracticeMode || statsSentenceMode ? MAX_SENTENCE_LEVEL : LEVELS[LEVELS.length - 1]
  const currentLevel = Math.min(settings.cardLevel, maxLevel)
  const levelOptions = LEVELS.filter((level) => level <= maxLevel)
  const activeInputMode = isWordPracticeMode ? settings.flashcardInputMode : settings.sentenceInputMode

  return {
    mode,
    settings,
    settingsSaveFailed,
    update,
    navigate,
    closePreferences,
    openStats,
    closeStats,
    statsMode,
    changeStatsMode,
    selectedItem,
    practiceItem,
    practiceCategory,
    listenOnly,
    toggleListenOnly,
    sentenceLengthFilter,
    handleSentenceLengthFilterChange,
    isPracticeMode,
    isWordPracticeMode,
    isSentencePracticeMode,
    alphabetAvailable,
    alphabetActive,
    syllablesAvailable,
    syllablesActive,
    characterDeckActive,
    currentLevel,
    levelOptions,
    activeInputMode,
  }
}
