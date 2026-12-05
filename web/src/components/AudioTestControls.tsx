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
  return <div className="mt-4 space-y-2 border-t border-[var(--line)] pt-3">
    <div className="flex flex-wrap gap-2">
      <button type="button" className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm" onClick={() => { void speech.speakFromGesture('Hello', 'en') }}>Test English audio</button>
      <button type="button" className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm" onClick={() => { void speech.speakFromGesture(samples[targetLang] ?? 'Hello', targetLang) }}>Test learning-language audio</button>
    </div>
    <p role="status" className="text-sm text-[var(--muted)]">{audioError ? audioFailureMessage(audioError) : isSpeaking ? 'Playing audio…' : 'Tap a test to check pronunciation independently of card playback.'}</p>
    <RecordedAudioTest />
  </div>
}
