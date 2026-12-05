import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { findMatchingSpeechPrefix, isSpeechMatch } from '../services/flashcardsVoice.ts'
import { speech } from '../services/speech.ts'
import { playSpeechFeedback } from '../services/speechFeedback.ts'
import { getCardDisplay } from '../services/vocabulary.ts'
import { requiresExplicitSpeechStart } from '../services/speechRecognitionPolicy.ts'
import type { FlashcardMicMode, FlashcardSpeechExercise } from '../services/settings.ts'
import type { FlashCardRound } from '../types.ts'

type ListeningStage = 'listening-repeat' | 'listening-answer'
type SpeakStatus = 'idle' | 'prompting' | 'waiting' | 'ready-repeat' | 'ready-answer' | ListeningStage | 'blocked' | 'unsupported' | 'failed'

interface UseVoiceCycleOptions {
  round: FlashCardRound | null
  targetLang: string
  nativeLang: string
  audioEnabled: boolean
  micMode: FlashcardMicMode
  exercise: FlashcardSpeechExercise
  speechRate: number
  active: boolean // true when speak mode is on and not showing stats
  transitioning: boolean
  expectedTarget?: string
  promptText?: string
  feedbackEnabled?: boolean
  fastMatch?: boolean
  matchPronunciation?: (heard: string) => string | null
  onAnswer: (correct: boolean, text: string) => void
}

export function useVoiceCycle({
  round,
  targetLang,
  nativeLang,
  audioEnabled,
  micMode,
  exercise,
  speechRate,
  active,
  transitioning,
  expectedTarget,
  promptText,
  feedbackEnabled = true,
  fastMatch = false,
  matchPronunciation,
  onAnswer,
}: UseVoiceCycleOptions) {
  const [status, setStatus] = useState<SpeakStatus>('idle')
  const [restart, setRestart] = useState(0)
  const [transcript, setTranscript] = useState<{ round: FlashCardRound; lang: string; text: string; matches: boolean } | null>(null)
  const micControls = useRef<{ start: () => void; stop: () => void } | null>(null)
  const submitAnswer = useEffectEvent(onAnswer)
  const tapToStart = micMode === 'auto' && requiresExplicitSpeechStart()

  useEffect(() => {
    if (!active || !round || transitioning) return

    let cancelled = false
    let speakTimer: number | undefined
    let startOnPress: (() => void) | null = null
    let stopOnRelease: (() => void) | null = null
    const displayText = getCardDisplay(round.card, targetLang).text
    const answerText = round.card.translations[nativeLang] ?? round.card.word
    micControls.current = {
      start: () => startOnPress?.(),
      stop: () => {
        const stop = stopOnRelease
        stopOnRelease = null
        stop?.()
      },
    }

    const handleRecognitionError = (error: string, retry: () => void) => {
      if (error === 'not-allowed' || error === 'service-not-allowed') {
        setStatus('blocked')
        return
      }
      if (error === 'Speech recognition not supported') {
        setStatus('unsupported')
        return
      }
      if (error === 'no-speech') {
        if (micMode === 'hold' || tapToStart) { retry(); return }
        setStatus('waiting')
        speakTimer = window.setTimeout(retry, 250)
        return
      }
      setStatus('failed')
    }

    const listen = (lang: string, stage: ListeningStage, onResult: (text: string) => void, retry: () => void) => {
      if (cancelled) return
      const capture = () => {
        startOnPress = null
        let settled = false
        let held = micMode === 'hold'
        let ended = false
        let finalText = ''
        const expected = stage === 'listening-answer' ? answerText : expectedTarget ?? displayText
        const matches = (text: string) => stage === 'listening-repeat' && matchPronunciation
          ? matchPronunciation(text) !== null : isSpeechMatch(expected, text)
        const settle = () => {
          if (settled || cancelled) return false
          settled = true
          stopOnRelease = null
          return true
        }
        const submit = (text: string, abort = false) => {
          if (!settle()) return
          setStatus('waiting')
          if (abort) speech.cancelListening()
          else if (micMode === 'auto') speech.stopListening()
          onResult(text)
        }
        const acceptPrefix = (text: string) => {
          const prefix = !fastMatch ? null : stage === 'listening-repeat' && matchPronunciation
            ? matchPronunciation(text) : findMatchingSpeechPrefix(expected, text)
          if (prefix === null) return false
          setTranscript({ round, lang, text: prefix, matches: true })
          submit(prefix, true)
          return true
        }
        const finishCapture = () => {
          if (finalText) submit(finalText)
          else if (settle()) handleRecognitionError('no-speech', retry)
        }
        if (held) {
          stopOnRelease = () => {
            held = false
            if (ended) finishCapture()
            else speech.stopListening()
          }
        } else if (tapToStart) {
          stopOnRelease = () => speech.stopListening()
        }
        setStatus('waiting')
        speech.startListening(lang, (text) => {
          if (cancelled || settled) return
          finalText = text.trim()
          if (acceptPrefix(finalText)) return
          setTranscript(finalText ? { round, lang, text: finalText, matches: matches(finalText) } : null)
          if (finalText && micMode === 'auto') submit(finalText)
        }, {
          continuous: micMode === 'hold',
          onInterim: (text) => {
            if (cancelled || settled) return
            const candidate = text.trim()
            if (acceptPrefix(candidate)) return
            setTranscript(candidate ? { round, lang, text: candidate, matches: matches(candidate) } : null)
          },
          onStart: () => { if (!cancelled && !settled) setStatus(stage) },
          onEnd: () => {
            if (cancelled || settled) return
            ended = true
            if (held) setStatus('waiting')
            else finishCapture()
          },
          onError: (error) => {
            if (settle()) {
              handleRecognitionError(error, retry)
            }
          },
        })
      }

      if (micMode === 'hold' || tapToStart) {
        startOnPress = capture
        setStatus(stage === 'listening-repeat' ? 'ready-repeat' : 'ready-answer')
      } else {
        capture()
      }
    }

    const grade = (correct: boolean, text: string) => {
      if (audioEnabled && feedbackEnabled) playSpeechFeedback(correct)
      submitAnswer(correct, text)
    }

    const startAnswerListening = () => {
      listen(nativeLang, 'listening-answer', text => grade(isSpeechMatch(answerText, text), text), startAnswerListening)
    }

    const startRepeatListening = () => {
      listen(targetLang, 'listening-repeat', heardTarget => {
        grade(matchPronunciation ? matchPronunciation(heardTarget) !== null : isSpeechMatch(expectedTarget ?? displayText, heardTarget), heardTarget)
      }, startRepeatListening)
    }

    const runSpeakCycle = async () => {
      setTranscript(null)
      if (audioEnabled) {
        setStatus('prompting')
        await speech.speak(promptText ?? displayText, targetLang, speechRate)
        if (cancelled) return
      }
      if (exercise === 'meaning') startAnswerListening()
      else startRepeatListening()
    }

    void runSpeakCycle()

    return () => {
      cancelled = true
      micControls.current = null
      window.clearTimeout(speakTimer)
      speech.cancelListening()
      speech.stopSpeaking()
    }
  }, [active, audioEnabled, exercise, expectedTarget, fastMatch, feedbackEnabled, matchPronunciation, micMode, nativeLang, promptText, restart, round, speechRate, tapToStart, targetLang, transitioning])

  return {
    tapToStart,
    status: active && !transitioning ? status : 'idle',
    recognitionLang: exercise === 'meaning' || status === 'ready-answer' || status === 'listening-answer' ? nativeLang : targetLang,
    transcript: transcript?.round === round ? transcript : null,
    pressMic: () => micControls.current?.start(),
    releaseMic: () => micControls.current?.stop(),
    replay: () => {
      if (active && !transitioning && status !== 'prompting') setRestart(count => count + 1)
    },
  }
}
