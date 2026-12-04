import { useEffect, useEffectEvent, useState } from 'react'
import { speech } from '../services/speech.ts'
import { getCardDisplay } from '../services/vocabulary.ts'
import type { FlashCardRound } from '../types.ts'

type ListeningStage = 'listening-repeat' | 'listening-answer'
type SpeakStatus = 'idle' | 'prompting' | 'waiting' | ListeningStage | 'blocked' | 'unsupported' | 'failed'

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
      if (error === 'not-allowed' || error === 'service-not-allowed') {
        setStatus('blocked')
        return
      }
      if (error === 'Speech recognition not supported') {
        setStatus('unsupported')
        return
      }
      if (error === 'no-speech') {
        setStatus('waiting')
        speakTimer = window.setTimeout(retry, 250)
        return
      }
      setStatus('failed')
    }

    const listen = (lang: string, stage: ListeningStage, onResult: (text: string) => void, retry: () => void) => {
      if (cancelled) return
      let settled = false
      const settle = () => {
        if (settled || cancelled) return false
        settled = true
        return true
      }
      setStatus('waiting')
      speech.startListening(lang, (text) => {
        if (!settle()) return
        setStatus('waiting')
        onResult(text)
      }, {
        onStart: () => { if (!cancelled && !settled) setStatus(stage) },
        onEnd: () => { if (settle()) handleRecognitionError('no-speech', retry) },
        onError: (error) => { if (settle()) handleRecognitionError(error, retry) },
      })
    }

    const startAnswerListening = (heardTarget: string) => {
      listen(nativeLang, 'listening-answer', heardAnswer => submitAnswer(heardTarget, heardAnswer), () => startAnswerListening(heardTarget))
    }

    const startRepeatListening = () => {
      listen(targetLang, 'listening-repeat', heardTarget => {
        speakTimer = window.setTimeout(() => startAnswerListening(heardTarget), 160)
      }, startRepeatListening)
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
