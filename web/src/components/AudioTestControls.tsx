import { useEffect, useRef } from 'react'
import { speech } from '../services/speech.ts'
import { useSpeech } from '../useSpeech.ts'
import { audioFailureMessage } from '../services/audioMessages.ts'
import { RecordedAudioTest } from './RecordedAudioTest.tsx'

const samples: Record<string, string> = {
  en: 'Hello', ru: 'Привет', uk: 'Привіт', es: 'Hola', fr: 'Bonjour', de: 'Hallo', it: 'Ciao', pt: 'Olá',
  ja: 'こんにちは', ko: '안녕하세요', zh: '你好', ar: 'مرحبا', hi: 'नमस्ते', tr: 'Merhaba', nl: 'Hallo', pl: 'Cześć',
}

export function AudioTestControls({ targetLang }: { targetLang: string }) {
  const { audioError, isSpeaking } = useSpeech()
  const cancelTest = useRef<(() => void) | undefined>(undefined)
  useEffect(() => () => cancelTest.current?.(), [])
  const testAudio = (text: string, lang: string) => {
    cancelTest.current = speech.speakFromGestureWithCancel(text, lang).cancel
  }
  const appleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return <div className="mt-4 space-y-2 border-t border-[var(--line)] pt-3">
    {appleMobile && <p className="text-sm text-[var(--muted)]"><strong>iPhone and iPad:</strong> Silent mode may mute browser voices. Turn Silent mode off if pronunciation is silent. Recorded audio can behave differently.</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm" onClick={() => testAudio('Hello', 'en')}>Test English audio</button>
      <button type="button" className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm" onClick={() => testAudio(samples[targetLang] ?? 'Hello', targetLang)}>Test learning-language audio</button>
    </div>
    <p role="status" className="text-sm text-[var(--muted)]">{audioError ? audioFailureMessage(audioError) : isSpeaking ? 'Playing audio…' : 'Tap a test to check pronunciation independently of card playback.'}</p>
    <RecordedAudioTest />
  </div>
}
