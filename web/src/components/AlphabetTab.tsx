import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, RotateCw, Volume2 } from 'lucide-react'
import { getAlphabet } from '../data/alphabet.ts'
import { getSyllables } from '../data/syllables.ts'
import { useCardAudio } from '../hooks/useCardAudio.ts'
import { useCardAttempts } from '../hooks/useCardAttempts.ts'
import { useSwipeGesture } from '../hooks/useSwipeGesture.ts'
import { cardTextStyle } from '../services/cardAppearance.ts'
import { t } from '../services/i18n.ts'
import { speech } from '../services/speech.ts'
import { useSpeech } from '../useSpeech.ts'
import { useVoiceCycle } from '../hooks/useVoiceCycle.ts'
import { SpeechControls } from './practice/SpeechControls.tsx'
import { RecognizedSpeech } from './practice/RecognizedSpeech.tsx'
import { SkipButton } from './practice/SkipButton.tsx'
import { findSyllableSpeechPrefix } from '../services/syllableSpeech.ts'
import { createAlphabetQuiz, createSyllableQuiz } from '../services/alphabetQuiz.ts'
import { recordDailyTurn } from '../services/dailyStats.ts'
import { playSpeechFeedback } from '../services/speechFeedback.ts'
import { useMastery } from '../hooks/useMastery.ts'
import { masteryScope, type MasteryThreshold } from '../services/mastery.ts'
import { MasteryComplete } from './practice/MasteryComplete.tsx'
import type { CardAttemptLimit } from '../services/cardAttempts.ts'
import type { FlashcardMicMode, PracticeInputMode } from '../services/settings.ts'
import type { FlashCardRound } from '../types.ts'

const control = 'relative grid size-11 place-items-center rounded-full border border-[var(--line-strong)] bg-[var(--glass)] text-[var(--ink)] hover:bg-[var(--glass-hover)]'

interface AlphabetTabProps {
  targetLang: string
  nativeLang?: string
  masteryThreshold?: MasteryThreshold
  uiLang: string
  audioEnabled: boolean
  rate: number
  inputMode?: PracticeInputMode
  micMode?: FlashcardMicMode
  deckType?: 'alphabet' | 'syllables'
  correctDelay?: number
  wrongDelay?: number
  showSkipButton?: boolean
  attemptLimit?: CardAttemptLimit
}

export function AlphabetTab(props: AlphabetTabProps) {
  const identity = JSON.stringify([props.deckType, props.nativeLang, props.targetLang, props.inputMode, props.masteryThreshold])
  return <AlphabetPractice key={identity} {...props} />
}

function AlphabetPractice({ targetLang, nativeLang = targetLang, uiLang, audioEnabled, rate, inputMode = 'keyboard', micMode = 'auto', deckType = 'alphabet', correctDelay = 400, wrongDelay = 600, showSkipButton = true, attemptLimit = 1, masteryThreshold = 2 }: AlphabetTabProps) {
  const deck = deckType === 'syllables' ? getSyllables(targetLang) : getAlphabet(targetLang)
  const scope = masteryScope({ exercise: deckType, nativeLang, targetLang, inputMode })
  const { isMastered, recordSuccess, resetProgress } = useMastery(scope, masteryThreshold)
  const [index, setIndex] = useState(() => Math.max(0, deck.findIndex(card => !isMastered(card.letter))))
  const [completed, setCompleted] = useState(() => deck.every(card => isMastered(card.letter)))
  const [revealed, setRevealed] = useState(false)
  const [result, setResult] = useState<boolean | null>(null)
  const [retrying, setRetrying] = useState(false)
  const [selectedSide, setSelectedSide] = useState<'left' | 'right' | null>(null)
  const settled = useRef(false)
  const { shouldRetry, resetAttempts } = useCardAttempts(attemptLimit)
  const advanceTimer = useRef<number | undefined>(undefined)
  const card = deck[index]
  const { isSpeaking } = useSpeech()
  const quiz = useMemo(() => deckType === 'syllables' ? createSyllableQuiz(card, deck) : createAlphabetQuiz(card, deck), [card, deck, deckType])
  const swipe = useSwipeGesture({
    disabled: inputMode !== 'keyboard' || result !== null,
    onSwipe: side => answer(side),
    onTap: event => { if (!(event.target as HTMLElement).closest('button') && audioEnabled) void speech.speakFromGesture(card.pronunciation, targetLang, rate) },
  })
  const { resetDrag } = swipe
  const matchPronunciation = useMemo(() => deckType === 'syllables'
    ? (heard: string) => findSyllableSpeechPrefix(card.letter, heard) : undefined, [card.letter, deckType])

  const round = useMemo<FlashCardRound>(() => ({
    card: { word: card.letter, emoji: '', translations: { [targetLang]: card.pronunciation } },
    correctSide: 'left', leftOption: card.pronunciation, rightOption: '',
  }), [card, targetLang])

  useCardAudio(card.pronunciation, targetLang, audioEnabled && inputMode === 'keyboard' && !completed, result !== null, { promptId: card.letter, rate })
  useEffect(() => () => {
    window.clearTimeout(advanceTimer.current)
    speech.cancelListening()
    speech.stopSpeaking()
  }, [])

  const move = useCallback((direction: number) => {
    window.clearTimeout(advanceTimer.current)
    speech.cancelListening()
    speech.stopSpeaking()
    setRevealed(false)
    setResult(null)
    setRetrying(false)
    setSelectedSide(null)
    settled.current = false
    resetAttempts()
    resetDrag()
    const eligible = deck.map((card, candidate) => ({ card, candidate })).filter(({ card }) => !isMastered(card.letter))
    setCompleted(eligible.length === 0)
    if (eligible.length) setIndex(current => {
      for (let offset = 1; offset <= deck.length; offset++) {
        const candidate = (current + direction * offset + deck.length * 2) % deck.length
        if (eligible.some(entry => entry.candidate === candidate)) return candidate
      }
      return current
    })
  }, [deck, isMastered, resetAttempts, resetDrag])


  const settleAnswer = useCallback((correct: boolean) => {
    if (settled.current) return
    settled.current = true
    const retry = shouldRetry(correct)
    setRetrying(retry)
    setResult(correct)
    if (!retry) {
      recordDailyTurn(deckType, correct)
      if (correct) recordSuccess(card.letter)
    }
    if (inputMode === 'keyboard' && audioEnabled) playSpeechFeedback(correct)
    resetDrag()
    window.clearTimeout(advanceTimer.current)
    advanceTimer.current = window.setTimeout(() => {
      if (retry) {
        settled.current = false
        setResult(null)
        setRetrying(false)
        setSelectedSide(null)
      } else move(1)
    }, correct ? correctDelay : wrongDelay)
  }, [audioEnabled, card.letter, correctDelay, deckType, inputMode, move, recordSuccess, resetDrag, shouldRetry, wrongDelay])

  function answer(side: 'left' | 'right') {
    if (!quiz || settled.current || result !== null) return
    setSelectedSide(side)
    settleAnswer(side === quiz.correctSide)
  }

  const voice = useVoiceCycle({
    round, targetLang, nativeLang: targetLang, audioEnabled, micMode,
    exercise: 'pronunciation', speechRate: rate,
    expectedTarget: [card.pronunciation, ...card.letter.split(' ')].join(' / '),
    fastMatch: true,
    matchPronunciation,
    active: inputMode === 'speak' && result === null && !completed,
    transitioning: false,
    onAnswer: settleAnswer,
  })

  const spokenSyllable = inputMode === 'speak' && deckType === 'syllables'
  const canFlip = inputMode === 'speak' && !spokenSyllable
  const CardSurface = canFlip ? 'button' : 'div'

  if (completed) return <MasteryComplete uiLang={uiLang} onReset={() => { resetProgress(); move(1) }} />

  return (
    <section
      className="flex min-h-0 flex-1 flex-col overflow-y-auto p-1 sm:p-6"
      style={{ background: 'var(--warm-gradient)' }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        if ((event.target as HTMLElement).closest('input, select, textarea, a')) return
        event.preventDefault()
        if (inputMode === 'keyboard') answer(event.key === 'ArrowLeft' ? 'left' : 'right')
        else move(event.key === 'ArrowLeft' ? -1 : 1)
      }}
    >
      <div className="m-auto flex w-full max-w-sm flex-col items-center gap-2">
        <CardSurface
          type={canFlip ? 'button' : undefined}
          role={!canFlip ? 'group' : undefined}
          tabIndex={inputMode === 'keyboard' ? 0 : undefined}
          className={`flex w-full flex-col items-center justify-center gap-2 rounded-[1.5rem] border border-[var(--line-strong)] p-2 shadow-[var(--shadow-soft)] sm:px-4 sm:py-6 data-[result=correct]:border-[var(--success)] data-[result=correct]:bg-[var(--mint-soft)] data-[result=wrong]:border-[var(--error)] data-[result=wrong]:ring-2 data-[result=wrong]:ring-[var(--error)] data-[result=wrong]:ring-inset ${inputMode === 'keyboard' ? 'min-h-[min(22rem,45dvh)] cursor-grab active:cursor-grabbing' : 'min-h-44'}`}
          style={{ background: result === true ? undefined : 'var(--card-gradient)', transform: inputMode === 'keyboard' ? `translateX(${swipe.dragX}px)` : undefined, touchAction: inputMode === 'keyboard' ? 'none' : undefined }}
          data-swipe-card
          data-result={result === null ? undefined : result ? 'correct' : 'wrong'}
          onPointerDown={inputMode === 'keyboard' ? swipe.handlers.onPointerDown : undefined}
          onPointerMove={inputMode === 'keyboard' ? swipe.handlers.onPointerMove : undefined}
          onPointerUp={inputMode === 'keyboard' ? swipe.handlers.onPointerUp : undefined}
          onPointerCancel={inputMode === 'keyboard' ? swipe.handlers.onPointerCancel : undefined}
          onLostPointerCapture={inputMode === 'keyboard' ? swipe.handlers.onLostPointerCapture : undefined}
          onClickCapture={inputMode === 'keyboard' ? swipe.handlers.onClickCapture : undefined}
          onClick={() => {
            if (canFlip) setRevealed(value => !value)
          }}
          aria-label={`${t(uiLang, canFlip ? 'flipCard' : deckType)}: ${card.letter}${card.exampleWord ? ` · ${card.exampleWord}` : ''}`}
          aria-pressed={canFlip ? revealed : undefined}
        >
          <span className="flex w-full min-w-0 flex-1 flex-col items-center justify-center gap-2">
            <span className="flex max-w-full flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
              <span className="card-text-prompt min-w-0 max-w-full break-words leading-none text-[var(--ink)]" lang={targetLang} dir="auto" style={cardTextStyle('prompt', 4)}>{card.letter}</span>
              {canFlip && <RecognizedSpeech transcript={voice.transcript} uiLang={uiLang} />}
            </span>
            {spokenSyllable && (
              <span className="flex max-w-full flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
                <span data-syllable-reading className="card-text-reading min-w-0 max-w-full break-words text-[var(--muted)]"
                  lang={`${targetLang}-Latn`} dir="auto" style={cardTextStyle('reading', 1.25)}>{card.reading}</span>
                <RecognizedSpeech transcript={voice.transcript} uiLang={uiLang} />
              </span>
            )}
            {card.exampleWord && (
              <span className="card-text-reading max-w-full break-words text-[var(--muted)]" lang={targetLang} dir="auto" style={cardTextStyle('reading', 1.5)}>
                <mark className="rounded bg-[var(--accent-soft)] px-0.5 font-bold text-[var(--accent-deep)]">{card.letter.toLocaleUpperCase(targetLang)}</mark>{card.exampleWord.slice(card.letter.length)}
              </span>
            )}
            {!spokenSyllable && ((inputMode === 'speak' ? revealed : result !== null && !retrying)
              ? <span className="card-text-reading break-words text-[var(--muted)]" dir="auto" style={cardTextStyle('reading', 1.25)} aria-live="polite">{card.reading}</span>
              : inputMode === 'speak' ? <RotateCw className="size-4 text-[var(--muted)]" aria-hidden="true" /> : null)}
          </span>
          {inputMode === 'keyboard' && quiz && (
            <div className="mt-auto w-full space-y-2 pt-2">
              <p className="text-center text-sm text-[var(--muted)]">{t(uiLang, 'chooseTranscription')}</p>
              <span role="status" className="sr-only">{result === null ? '' : t(uiLang, result ? 'correctTurns' : 'failedTurns')}</span>
              <div className="grid grid-cols-2 gap-2">
                {(['left', 'right'] as const).map(side => (
                  <button key={side} type="button" disabled={result !== null}
                    aria-keyshortcuts={side === 'left' ? 'ArrowLeft' : 'ArrowRight'}
                    data-correct={result !== null && !retrying ? side === quiz.correctSide : undefined}
                    data-wrong={result === false && selectedSide === side}
                    className="min-w-0 break-words rounded-xl border border-[var(--line)] bg-[var(--glass)] px-3 py-3 text-center font-semibold hover:bg-[var(--glass-hover)] data-[correct=true]:border-[var(--success)] data-[correct=true]:text-[var(--success)] data-[wrong=true]:border-[var(--error)] data-[wrong=true]:text-[var(--error)]"
                    onClick={() => answer(side)}>
                    <span aria-hidden="true" className="block text-xs">{side === 'left' ? '←' : '→'}</span>
                    <span className="card-text-choices" style={cardTextStyle('choices', 1)}>{side === 'left' ? quiz.leftOption : quiz.rightOption}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </CardSurface>
        {card.exampleWord && inputMode === 'speak' && <p className="max-w-sm text-center text-sm text-[var(--muted)]">{t(uiLang, 'syllableWordHelp')}</p>}
        <div className="flex items-center gap-4">
          <button type="button" className={control} onClick={() => move(-1)} aria-label={t(uiLang, 'previousCard')}>
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          {inputMode === 'speak' ? (
            <SpeechControls voice={voice} uiLang={uiLang} audioEnabled={audioEnabled} micMode={micMode}
              isSpeaking={isSpeaking} disabled={result !== null} />
          ) : audioEnabled && (
            <button type="button" className={`${control} data-[playing=true]:border-[var(--sky)] data-[playing=true]:text-[var(--sky-deep)]`}
              data-playing={isSpeaking} onClick={() => { void speech.speakFromGesture(card.pronunciation, targetLang, rate) }} aria-label={t(uiLang, 'speaker')}>
              <Volume2 className="size-5" aria-hidden="true" />
            </button>
          )}
          {showSkipButton && <SkipButton uiLang={uiLang} onClick={() => move(1)} />}
        </div>
      </div>
    </section>
  )
}
