import type { CSSProperties, ReactNode } from 'react'
import { X } from 'lucide-react'
import { InterfaceLanguagePicker } from './InterfaceLanguagePicker.tsx'
import { LanguagePicker } from './LanguagePicker.tsx'
import { CardAppearanceControls } from './CardAppearanceControls.tsx'
import { AudioTestControls } from './AudioTestControls.tsx'
import { OfflineDownloads } from './OfflineDownloads.tsx'
import { CloudSyncStatus } from './CloudSyncStatus.tsx'
import { ProgressBackup } from './ProgressBackup.tsx'
import { settingsPanelFrame } from './settingsPanelFrame.ts'
import { t } from '../services/i18n.ts'
import { requiresExplicitSpeechStart } from '../services/speechRecognitionPolicy.ts'
import type { Settings, ThemePreference, FontSizePreference, MotionPreference, SurfacePreference, PracticeInputMode, DictionaryViewPreference } from '../services/settings.ts'

export function PreferencesTab({
  settings,
  update,
  onClose,
}: {
  settings: Settings
  update: (patch: Partial<Settings>) => void
  onClose: () => void
}) {
  const tt = (key: Parameters<typeof t>[1]) => t(settings.interfaceLang, key)
  const explicitMicStart = requiresExplicitSpeechStart()

  return (
    <div className="space-y-2 sm:space-y-4">
      <section className="px-1 sm:rounded-[1.5rem] sm:border sm:border-[var(--line)] sm:bg-[var(--glass-strong)] sm:p-5 sm:shadow-[var(--shadow-card)]">
        <div className="space-y-2 sm:space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="display-font text-2xl leading-none text-[var(--ink)] sm:text-3xl">{tt('preferences')}</h1>
            <button type="button" className="grid size-9 shrink-0 place-items-center rounded-full border border-[var(--line)] text-[var(--ink)] hover:bg-[var(--glass-hover)] sm:size-10"
              aria-label={tt('closePreferences')} onClick={onClose}><X className="size-5" /></button>
          </div>

          <div className="grid gap-0 sm:gap-4 lg:grid-cols-2">
            <div className="lg:col-span-2"><OfflineDownloads targetLang={settings.targetLang} /></div>
            <div className="lg:col-span-2"><ProgressBackup settings={settings} /></div>
            <div className="lg:col-span-2"><CloudSyncStatus /></div>
            <div className="lg:col-span-2">
              <SettingsPanel title={tt('languageDefaults')} description={tt('languageDefaultsDesc')}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <LanguagePicker label={tt('learnLanguage')} help={tt('learnLanguageHelp')} value={settings.targetLang} onChange={(code) => update({ targetLang: code })} />
                  <LanguagePicker label={tt('answerLanguage')} help={tt('answerLanguageHelp')} value={settings.nativeLang} onChange={(code) => update({ nativeLang: code })} />
                </div>
                <div className="mt-3">
                  <InterfaceLanguagePicker value={settings.interfaceLang} onChange={(interfaceLang) => update({ interfaceLang })} />
                </div>
              </SettingsPanel>
            </div>
            <div className="lg:col-span-2">
              <SettingsPanel title={tt('cardAppearance')} description={tt('cardAppearanceDesc')}>
                <CardAppearanceControls value={settings.cardAppearance} uiLang={settings.interfaceLang}
                  onChange={cardAppearance => update({ cardAppearance })} />
              </SettingsPanel>
            </div>
            <SettingsPanel title={tt('theme')} description={tt('themeDesc')}>
              <ChoiceGrid<ThemePreference>
                value={settings.theme}
                onChange={(theme) => update({ theme })}
                options={[
                  { value: 'system', label: tt('system'), detail: tt('matchDeviceAppearance') },
                  { value: 'light', label: tt('light'), detail: tt('warmPaperStudio') },
                  { value: 'dark', label: tt('dark'), detail: tt('lowGlareNightMode') },
                ]}
              />
            </SettingsPanel>

            <SettingsPanel title={tt('labelSize')} description={tt('labelSizeDesc')}>
              <ChoiceGrid<FontSizePreference>
                value={settings.labelSize}
                onChange={(labelSize) => update({ labelSize })}
                options={[
                  { value: 'small', label: tt('small'), detail: tt('compactUi') },
                  { value: 'medium', label: tt('medium'), detail: tt('default') },
                  { value: 'large', label: tt('large'), detail: tt('biggerLabels') },
                  { value: 'xlarge', label: tt('xl'), detail: tt('maximum') },
                ]}
              />
            </SettingsPanel>

            <SettingsPanel title={tt('contentSize')} description={tt('contentSizeDesc')}>
              <ChoiceGrid<FontSizePreference>
                value={settings.contentSize}
                onChange={(contentSize) => update({ contentSize })}
                options={[
                  { value: 'small', label: tt('small'), detail: tt('moreFitsOnScreen') },
                  { value: 'medium', label: tt('medium'), detail: tt('default') },
                  { value: 'large', label: tt('large'), detail: tt('easierToRead') },
                  { value: 'xlarge', label: tt('xl'), detail: tt('maximumComfort') },
                ]}
              />
            </SettingsPanel>

            <SettingsPanel title={tt('motion')} description={tt('motionDesc')}>
              <ChoiceGrid<MotionPreference>
                value={settings.motion}
                onChange={(motion) => update({ motion })}
                options={[
                  { value: 'full', label: tt('full'), detail: tt('standardMotionFeedback') },
                  { value: 'reduced', label: tt('reduced'), detail: tt('lessAnimationPulse') },
                ]}
              />
            </SettingsPanel>

            <SettingsPanel title={tt('surfaceStyle')} description={tt('surfaceStyleDesc')}>
              <ChoiceGrid<SurfacePreference>
                value={settings.surface}
                onChange={(surface) => update({ surface })}
                options={[
                  { value: 'soft', label: tt('soft'), detail: tt('gentlerLayers') },
                  { value: 'bold', label: tt('bold'), detail: tt('strongerPanelSeparation') },
                ]}
              />
            </SettingsPanel>

            <SettingsPanel title={tt('listenFirst')} description={tt('listenFirstDesc')}>
              <ChoiceGrid<'on' | 'off'>
                value={settings.flashcardListenFirst ? 'on' : 'off'}
                onChange={(value) => update({ flashcardListenFirst: value === 'on', ...(value === 'on' ? { flashcardAudio: true } : {}) })}
                options={[
                  { value: 'on', label: tt('on'), detail: tt('hideWordUntilAnswer') },
                  { value: 'off', label: tt('off'), detail: tt('showWordImmediately') },
                ]}
              />
            </SettingsPanel>

            <SettingsPanel title={tt('flashcardAudio')} description={tt('flashcardAudioDesc')}>
              <ChoiceGrid<'on' | 'off'>
                value={settings.flashcardAudio ? 'on' : 'off'}
                onChange={(flashcardAudio) => update({ flashcardAudio: flashcardAudio === 'on', ...(flashcardAudio === 'off' ? { flashcardListenFirst: false } : {}) })}
                options={[
                  { value: 'on', label: tt('on'), detail: tt('speakCardsImmediately') },
                  { value: 'off', label: tt('off'), detail: tt('keepCardsSilent') },
                ]}
              />
            </SettingsPanel>

            <SettingsPanel title={tt('speechSpeed')} description={tt('speechSpeedDesc')}>
              <AudioTestControls targetLang={settings.targetLang} />
              <ChoiceGrid<Settings['speechSpeed']>
                value={settings.speechSpeed}
                onChange={(speechSpeed) => update({ speechSpeed })}
                options={[
                  { value: 'slow', label: tt('slow'), detail: '0.7x' },
                  { value: 'normal', label: tt('normal'), detail: '0.9x' },
                  { value: 'fast', label: tt('fast'), detail: '1.1x' },
                ]}
              />
            </SettingsPanel>

            <SettingsPanel title={tt('cardAttemptLimit')} description={tt('cardAttemptLimitDesc')}>
              <ChoiceGrid<'1' | '2' | '3'>
                value={String(settings.cardAttemptLimit) as '1' | '2' | '3'}
                onChange={value => update({ cardAttemptLimit: Number(value) as Settings['cardAttemptLimit'] })}
                options={[
                  { value: '1', label: tt('oneAttempt'), detail: '' },
                  { value: '2', label: tt('twoAttempts'), detail: '' },
                  { value: '3', label: tt('threeAttempts'), detail: '' },
                ]}
              />
            </SettingsPanel>

            <SettingsPanel title={tt('masteryThreshold')} description={tt('masteryThresholdDesc')}>
              <ChoiceGrid<'1' | '2' | '3' | '4' | '5'>
                value={String(settings.masteryThreshold) as '1' | '2' | '3' | '4' | '5'}
                onChange={value => update({ masteryThreshold: Number(value) as Settings['masteryThreshold'] })}
                options={(['1', '2', '3', '4', '5'] as const).map(value => ({ value, label: value, detail: '' }))}
              />
            </SettingsPanel>

            <SettingsPanel title={tt('cardDelay')} description={tt('cardDelayDesc')}>
              <ChoiceGrid<Settings['cardDelay']>
                value={settings.cardDelay}
                onChange={(cardDelay) => update({ cardDelay })}
                options={[
                  { value: 'none', label: tt('fast'), detail: '0.2s' },
                  { value: 'short', label: tt('short'), detail: '0.4s' },
                  { value: 'medium', label: tt('medium'), detail: '0.7s' },
                  { value: 'long', label: tt('long'), detail: '1.2s' },
                ]}
              />
            </SettingsPanel>

            <SettingsPanel title={tt('showSkipButton')} description={tt('showSkipButtonDesc')}>
              <ChoiceGrid<'on' | 'off'>
                value={settings.showSkipButton ? 'on' : 'off'}
                onChange={value => update({ showSkipButton: value === 'on' })}
                options={[
                  { value: 'on', label: tt('on'), detail: tt('showSkipButtonOn') },
                  { value: 'off', label: tt('off'), detail: tt('showSkipButtonOff') },
                ]}
              />
            </SettingsPanel>

            <SettingsPanel title={tt('cardMode')} description={tt('cardModeDesc')}>
              <ChoiceGrid<PracticeInputMode>
                value={settings.flashcardInputMode}
                onChange={(flashcardInputMode) => update({ flashcardInputMode })}
                options={[
                  { value: 'keyboard', label: tt('touch'), detail: tt('swipeTapArrowKeys') },
                  { value: 'speak', label: tt('speak'), detail: tt('repeatAnswerAutoAdvance') },
                ]}
              />
            </SettingsPanel>

            <SettingsPanel title={tt('flashcardSpeechExercise')} description={tt('flashcardSpeechExerciseDesc')}>
              <ChoiceGrid<Settings['flashcardSpeechExercise']>
                value={settings.flashcardSpeechExercise}
                onChange={(flashcardSpeechExercise) => update({ flashcardSpeechExercise })}
                options={[
                  { value: 'meaning', label: tt('meaningExercise'), detail: tt('meaningExerciseDetail') },
                  { value: 'pronunciation', label: tt('pronunciationExercise'), detail: tt('pronunciationExerciseDetail') },
                ]}
              />
            </SettingsPanel>

            <SettingsPanel title={tt('flashcardMicrophone')} description={tt('flashcardMicrophoneDesc')}>
              <ChoiceGrid<Settings['flashcardMicMode']>
                value={settings.flashcardMicMode}
                onChange={(flashcardMicMode) => update({ flashcardMicMode })}
                options={[
                  { value: 'auto', label: tt('auto'), detail: tt(explicitMicStart ? 'autoCaptureTapDetail' : 'autoCaptureDetail') },
                  { value: 'hold', label: tt('holdToSpeak'), detail: tt('holdToSpeakDetail') },
                ]}
              />
            </SettingsPanel>

            <SettingsPanel title={tt('sentenceMode')} description={tt('sentenceModeDesc')}>
              <ChoiceGrid<PracticeInputMode>
                value={settings.sentenceInputMode}
                onChange={(sentenceInputMode) => update({ sentenceInputMode })}
                options={[
                  { value: 'keyboard', label: tt('touch'), detail: tt('tapNextHoldRecord') },
                  { value: 'speak', label: tt('speak'), detail: tt('promptListenScoreMoveOn') },
                ]}
              />
            </SettingsPanel>

            <SettingsPanel title={tt('dictionaryView')} description={tt('dictionaryViewDesc')}>
              <ChoiceGrid<DictionaryViewPreference>
                value={settings.dictionaryDefaultView}
                onChange={(dictionaryDefaultView) => update({ dictionaryDefaultView })}
                options={[
                  { value: 'dictionary', label: tt('definitionView'), detail: tt('showDefinitionsExamples') },
                  { value: 'thesaurus', label: tt('thesaurusView'), detail: tt('showSynonymsRelatedWords') },
                  { value: 'translation', label: tt('translationView'), detail: tt('showTranslationsFirst') },
                ]}
              />
            </SettingsPanel>
          </div>
        </div>
      </section>

      <div className="pt-4 text-center">
        <a href="/illustrations.html" target="_blank" rel="noopener" className="mb-2 block text-xs text-[var(--muted)] underline">
          {tt('illustrationCredits')}
        </a>
        <a href="https://freeappstore.online" target="_blank" rel="noopener" className="text-[0.7rem] font-medium text-[var(--muted)] hover:text-[var(--ink)] transition-colors">
          Part of FreeAppStore — free forever
        </a>
      </div>
    </div>
  )
}

function SettingsPanel({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <div role="group" aria-label={title} className={settingsPanelFrame}>
      <div className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[var(--muted)]">{title}</div>
      <div className="mt-1 text-xs leading-5 text-[var(--muted)] sm:mt-2 sm:text-sm sm:leading-6">{description}</div>
      <div className="mt-2 sm:mt-4">{children}</div>
    </div>
  )
}

function ChoiceGrid<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T
  onChange: (value: T) => void
  options: Array<{ value: T; label: string; detail: string }>
}) {
  // Phones: one compact segmented row; long option descriptions show from sm up.
  return (
    <div className="grid gap-1 rounded-xl border border-[var(--line)] bg-[var(--glass)] p-0.5 sm:gap-2 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 grid-cols-[repeat(var(--choice-cols),minmax(0,1fr))] sm:grid-cols-2"
      style={{ '--choice-cols': options.length } as CSSProperties}>
      {options.map((option) => {
        const active = option.value === value
        const shortDetail = option.detail.length > 0 && option.detail.length <= 6
        return (
          <button
            type="button"
            aria-pressed={active}
            key={option.value}
            className={`min-w-0 rounded-lg px-1.5 py-1.5 text-center sm:rounded-[1.1rem] sm:border sm:px-4 sm:py-3 sm:text-left ${
              active
                ? 'shadow-[var(--shadow-card)] sm:border-[var(--accent-soft)]'
                : 'hover:bg-[var(--glass-hover)] sm:border-[var(--line)] sm:bg-[var(--glass)]'
            }`}
            style={active ? { background: 'var(--accent-gradient)' } : undefined}
            onClick={() => onChange(option.value)}
          >
            <div className="truncate text-sm font-semibold text-[var(--ink)]">{option.label}</div>
            {option.detail && <div className={`${shortDetail ? 'text-[0.68rem] leading-4 sm:mt-1 sm:text-xs sm:leading-5' : 'hidden sm:mt-1 sm:block sm:text-xs sm:leading-5'} text-[var(--muted)]`}>{option.detail}</div>}
          </button>
        )
      })}
    </div>
  )
}
