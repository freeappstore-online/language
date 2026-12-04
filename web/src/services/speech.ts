export type SpeechState = {
  isListening: boolean
  transcript: string
  isSpeaking: boolean
  error: string | null
}

type Listener = () => void
type ListenOptions = {
  continuous?: boolean
  interimResults?: boolean
  onStart?: () => void
  onInterim?: (text: string) => void
  onEnd?: () => void
  onError?: (error: string) => void
}

const recognitionLocales: Record<string, string> = {
  en: 'en-US', es: 'es-ES', fr: 'fr-FR', de: 'de-DE', it: 'it-IT',
  pt: 'pt-BR', ja: 'ja-JP', ko: 'ko-KR', zh: 'zh-CN', ru: 'ru-RU',
  ar: 'ar-SA', hi: 'hi-IN', tr: 'tr-TR', nl: 'nl-NL', pl: 'pl-PL', uk: 'uk-UA',
}

class SpeechService {
  private listeners: Listener[] = []
  private recognition: SpeechRecognition | null = null
  private synthesis = window.speechSynthesis
  private unlocked = navigator.userActivation?.hasBeenActive ?? false
  private pendingSpeech: (() => void) | null = null
  private playback: {
    text: string
    lang: string
    rate: number
    done: Promise<void>
    finish: () => void
  } | null = null

  state: SpeechState = {
    isListening: false,
    transcript: '',
    isSpeaking: false,
    error: null,
  }

  constructor() {
    // Ask for voices early so the browser can populate its list before playback.
    this.synthesis?.getVoices()
    if (!this.synthesis) return

    const events = ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']
    const unlock = (event: Event) => {
      if (navigator.userActivation?.hasBeenActive === false) return
      if (event.type === 'pointerdown' && (event as PointerEvent).pointerType !== 'mouse') return

      this.unlocked = true
      if (this.synthesis.paused) this.synthesis.resume()
      const start = this.pendingSpeech
      this.pendingSpeech = null
      start?.()
    }
    events.forEach(type => window.addEventListener(type, unlock, true))
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.synthesis.paused) this.synthesis.resume()
    })
  }

  subscribe = (fn: Listener) => {
    this.listeners.push(fn)
    return () => { this.listeners = this.listeners.filter(l => l !== fn) }
  }

  private updateState(patch: Partial<SpeechState>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach(fn => fn())
  }

  startListening(lang: string, onResult: (text: string) => void, options: ListenOptions = {}) {
    this.cancelListening()

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      const error = 'Speech recognition not supported'
      this.updateState({ error })
      options.onError?.(error)
      return
    }

    const recognition = new SpeechRecognition()
    this.recognition = recognition
    recognition.lang = recognitionLocales[lang] ?? lang
    recognition.interimResults = options.interimResults ?? true
    recognition.continuous = options.continuous ?? false

    recognition.onstart = () => {
      if (this.recognition !== recognition) return
      this.updateState({ isListening: true, transcript: '', error: null })
      options.onStart?.()
    }

    recognition.onresult = (e) => {
      if (this.recognition !== recognition) return
      const final: string[] = []
      const interim: string[] = []
      for (let i = 0; i < e.results.length; i++) {
        const result = e.results[i]
        const text = result[0].transcript.trim()
        if (text) (result.isFinal ? final : interim).push(text)
      }
      const transcript = final.concat(interim).join(' ')
      this.updateState({ transcript })
      // A finalized prefix is incomplete while newer words are still interim.
      if (final.length && !interim.length) onResult(final.join(' '))
      if (interim.length || !final.length) options.onInterim?.(transcript)
    }

    recognition.onerror = (e) => {
      if (this.recognition !== recognition) return
      this.updateState({ isListening: false, error: e.error === 'aborted' ? this.state.error : e.error })
      options.onError?.(e.error)
    }

    recognition.onend = () => {
      if (this.recognition !== recognition) return
      this.recognition = null
      if (this.state.isListening) this.updateState({ isListening: false })
      options.onEnd?.()
    }

    try {
      recognition.start()
    } catch (cause) {
      this.recognition = null
      const error = cause instanceof DOMException && cause.name === 'NotAllowedError' ? 'not-allowed' : 'start-failed'
      this.updateState({ isListening: false, error })
      options.onError?.(error)
    }
  }

  stopListening() {
    if (this.recognition) {
      this.recognition.stop() // stop() delivers final result, abort() discards it
    }
  }

  cancelListening() {
    const recognition = this.recognition
    this.recognition = null
    if (recognition) recognition.abort()
    if (this.state.isListening || this.state.transcript) this.updateState({ isListening: false, transcript: '' })
  }

  speak(text: string, lang: string, rate = 0.9): Promise<void> {
    const synthesis = this.synthesis
    if (!synthesis || typeof SpeechSynthesisUtterance === 'undefined') return Promise.resolve()
    const current = this.playback
    if (current?.text === text && current.lang === lang && current.rate === rate) return current.done
    this.stopSpeaking()

    let resolvePlayback!: () => void
    const done = new Promise<void>((resolve) => { resolvePlayback = resolve })
    const finish = () => {
      if (this.playback?.finish !== finish) return
      this.playback = null
      this.pendingSpeech = null
      if (this.state.isSpeaking) this.updateState({ isSpeaking: false })
      resolvePlayback()
    }
    this.playback = { text, lang, rate, done, finish }

    const start = () => {
      if (synthesis.paused) synthesis.resume()
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = lang
      utterance.rate = rate

      // Let the browser choose a voice if its list is still loading.
      const voices = synthesis.getVoices()
      const match = voices.find(v => v.lang.startsWith(lang))
      if (match) utterance.voice = match

      utterance.onstart = () => {
        if (this.playback?.finish === finish) this.updateState({ isSpeaking: true })
      }
      utterance.onend = finish
      utterance.onerror = event => {
        if (this.playback?.finish !== finish) return
        if (event.error === 'not-allowed') {
          this.unlocked = false
          this.pendingSpeech = start
        } else {
          finish()
        }
      }
      synthesis.speak(utterance)
    }

    if (this.unlocked || navigator.userActivation?.hasBeenActive) start()
    else this.pendingSpeech = start
    return done
  }

  stopSpeaking() {
    this.playback?.finish()
    if (this.synthesis?.speaking || this.synthesis?.pending) this.synthesis.cancel()
  }
}

export const speech = new SpeechService()
