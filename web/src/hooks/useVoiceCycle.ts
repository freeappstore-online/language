import { useEffect, useEffectEvent, useState } from 'react'
import { speech } from '../services/speech.ts'
import { getCardDisplay } from '../services/vocabulary.ts'
import type { FlashCardRound } from '../types.ts'

type SpeakStatus = 'idle' | 'prompting' | 'listening-repeat' | 'listening-answer' | 'blocked' | 'unsupported'

interface UseVoiceCycleOptions {
  round: FlashCardRound | null
  targetLang: string
  nativeLang: string
  audioEnabled: boolean
  speechRate: number
  active: boolean // true when speak mode is on and not showing stats
  transitioning: boolean
  onAnswer: (heardTarget: string, heardAnswer: string) => void
}

export function useVoiceCycle({
  round,
  targetLang,
  nativeLang,
  audioEnabled,
  speechRate,
  active,
  transitioning,
  onAnswer,
}: UseVoiceCycleOptions) {
  const [status, setStatus] = useState<SpeakStatus>('idle')
  const [restart, setRestart] = useState(0)
  const submitAnswer = useEffectEvent(onAnswer)

  useEffect(() => {
    if (!active || !round || transitioning) return

    let cancelled = false
    let speakTimer: number | undefined
    const displayText = getCardDisplay(round.card, targetLang).text

    const handleRecognitionError = (error: string, retry: () => void) => {
      if (cancelled) return
      if (error === 'not-allowed' || error === 'service-not-allowed') {
        setStatus('blocked')
        return
      }
      if (error === 'Speech recognition not supported') {
        setStatus('unsupported')
        return
      }
      if (error === 'no-speech') {
        speakTimer = window.setTimeout(retry, 250)
      }
    }

    const startAnswerListening = (heardTarget: string) => {
      if (cancelled) return
      setStatus('listening-answer')
      speech.startListening(nativeLang, (heardAnswer) => {
        if (cancelled) return
        submitAnswer(heardTarget, heardAnswer)
      }, {
        onError: (error) => handleRecognitionError(error, () => startAnswerListening(heardTarget)),
      })
    }

    const startRepeatListening = () => {
      if (cancelled) return
      setStatus('listening-repeat')
      speech.startListening(targetLang, (heardTarget) => {
        if (cancelled) return
        speakTimer = window.setTimeout(() => startAnswerListening(heardTarget), 160)
      }, {
        onError: (error) => handleRecognitionError(error, startRepeatListening),
      })
    }

    const runSpeakCycle = async () => {
      if (audioEnabled) {
        setStatus('prompting')
        await speech.speak(displayText, targetLang, speechRate)
        if (cancelled) return
      }
      startRepeatListening()
    }

    void runSpeakCycle()

    return () => {
      cancelled = true
      window.clearTimeout(speakTimer)
      speech.stopListening()
      speech.stopSpeaking()
    }
  }, [active, audioEnabled, nativeLang, restart, round, speechRate, targetLang, transitioning])

  return {
    status: active && !transitioning ? status : 'idle',
    replay: () => {
      if (active && !transitioning && status !== 'prompting') setRestart(count => count + 1)
    },
  }
}
