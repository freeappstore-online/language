import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { isSpeechMatch } from '../services/flashcardsVoice.ts'
import { speech } from '../services/speech.ts'
import { playSpeechFeedback } from '../services/speechFeedback.ts'
import { getCardDisplay } from '../services/vocabulary.ts'
import type { FlashcardMicMode, FlashcardSpeechExercise } from '../services/settings.ts'
import type { FlashCardRound } from '../types.ts'

type ListeningStage = 'listening-repeat' | 'listening-answer'
type SpeakStatus = 'idle' | 'prompting' | 'waiting' | 'retry-repeat' | 'ready-repeat' | 'ready-answer' | ListeningStage | 'blocked' | 'unsupported' | 'failed'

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
  onAnswer: (correct: boolean) => void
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
  onAnswer,
}: UseVoiceCycleOptions) {
  const [status, setStatus] = useState<SpeakStatus>('idle')
  const [restart, setRestart] = useState(0)
  const [transcript, setTranscript] = useState<{ round: FlashCardRound; lang: string; text: string } | null>(null)
  const micControls = useRef<{ start: () => void; stop: () => void } | null>(null)
  const submitAnswer = useEffectEvent(onAnswer)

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
        if (micMode === 'hold') { retry(); return }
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
        const settle = () => {
          if (settled || cancelled) return false
          settled = true
          stopOnRelease = null
          return true
        }
        const submit = (text: string) => {
          if (!settle()) return
          setStatus('waiting')
          if (micMode === 'auto') speech.stopListening()
          onResult(text)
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
        }
        setStatus('waiting')
        speech.startListening(lang, (text) => {
          if (cancelled || settled || !text) return
          finalText = text
          setTranscript({ round, lang, text })
          if (micMode === 'auto') submit(text)
        }, {
          continuous: micMode === 'hold',
          onInterim: (text) => { if (!cancelled && !settled && text.trim()) setTranscript({ round, lang, text: text.trim() }) },
          onStart: () => { if (!cancelled && !settled) setStatus(stage) },
          onEnd: () => {
            if (cancelled || settled) return
            ended = true
            if (held) setStatus('waiting')
            else finishCapture()
          },
          onError: (error) => { if (settle()) handleRecognitionError(error, retry) },
        })
      }

      if (micMode === 'hold') {
        startOnPress = capture
        setStatus(stage === 'listening-repeat' ? 'ready-repeat' : 'ready-answer')
      } else {
        capture()
      }
    }

    const grade = (correct: boolean) => {
      if (audioEnabled) playSpeechFeedback(correct)
      submitAnswer(correct)
    }

    const startAnswerListening = () => {
      listen(nativeLang, 'listening-answer', text => grade(isSpeechMatch(answerText, text)), startAnswerListening)
    }

    const startRepeatListening = () => {
      listen(targetLang, 'listening-repeat', heardTarget => {
        const correct = isSpeechMatch(expectedTarget ?? displayText, heardTarget)
        if (exercise === 'pronunciation') { grade(correct); return }
        const toneDuration = audioEnabled ? playSpeechFeedback(correct) : 0
        setStatus(correct ? 'waiting' : 'retry-repeat')
        speakTimer = window.setTimeout(correct ? startAnswerListening : startRepeatListening, Math.max(700, toneDuration + 80))
      }, startRepeatListening)
    }

    const runSpeakCycle = async () => {
      setTranscript(null)
      if (audioEnabled) {
        setStatus('prompting')
        await speech.speak(displayText, targetLang, speechRate)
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
  }, [active, audioEnabled, exercise, expectedTarget, micMode, nativeLang, restart, round, speechRate, targetLang, transitioning])

  return {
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
