import { lookupSharedSpeech, warmSharedSpeechProfiles } from './sharedSpeech.ts'
import { acquirePreloadedSpeech } from './speechPreload.ts'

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

const MEDIA_SILENCE = 'data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA=='

class SpeechService {
  private listeners: Listener[] = []
  private recognition: SpeechRecognition | null = null
  private synthesis = window.speechSynthesis
  private needsSpeechGesture = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  private unlocked = !this.needsSpeechGesture && (navigator.userActivation?.hasBeenActive ?? false)
  private speechPrimed = false
  private pendingSpeech: (() => void) | null = null
  private media: HTMLAudioElement | null = null
  private mediaPrimed = false
  private mediaPriming = false
  private mediaOwner: (() => void) | null = null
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
    warmSharedSpeechProfiles()

    const events = ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']
    const unlock = (event: Event) => {
      if (!this.needsSpeechGesture && navigator.userActivation?.hasBeenActive === false) return
      if (event.type === 'pointerdown' && (event as PointerEvent).pointerType !== 'mouse') return

      this.unlocked = true
      if (this.synthesis?.paused) this.synthesis.resume()
      this.primeSpeech()
      this.primeMedia()
      const start = this.pendingSpeech
      this.pendingSpeech = null
      start?.()
    }
    events.forEach(type => window.addEventListener(type, unlock, true))
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.synthesis?.paused) this.synthesis.resume()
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

  private mediaElement() {
    if (!this.media && typeof Audio !== 'undefined') {
      try { this.media = new Audio() } catch { /* Device speech remains available. */ }
    }
    return this.media
  }

  private primeSpeech() {
    if (!this.needsSpeechGesture || this.speechPrimed || !this.synthesis || typeof SpeechSynthesisUtterance === 'undefined') return
    // iOS silently discards speech until speak() itself runs within a gesture.
    // Priming HTMLAudio or a sticky hasBeenActive flag does not unlock synthesis.
    try {
      const utterance = new SpeechSynthesisUtterance('')
      utterance.volume = 0
      this.synthesis.speak(utterance)
      this.speechPrimed = true
    } catch { /* A later gesture can retry. */ }
  }

  private canStartPlayback() {
    return this.unlocked || (!this.needsSpeechGesture && navigator.userActivation?.hasBeenActive)
  }

  private primeMedia() {
    if (this.mediaPrimed || this.mediaPriming || this.mediaOwner || this.state.isListening) return
    const audio = this.mediaElement()
    if (!audio) return
    this.mediaPriming = true
    audio.src = MEDIA_SILENCE
    try {
      void Promise.resolve(audio.play()).then(() => {
        this.mediaPrimed = true
      }).catch(() => {
        // A later gesture can retry; a real clip may have replaced the silence.
      }).finally(() => { this.mediaPriming = false })
    } catch { this.mediaPriming = false }
  }

  speak(text: string, lang: string, rate = 0.9): Promise<void> {
    const current = this.playback
    if (current?.text === text && current.lang === lang && current.rate === rate) return current.done
    this.stopSpeaking()
    const cached = acquirePreloadedSpeech(text, lang)

    let resolvePlayback!: () => void
    let attempt = 0
    let mediaTimer: number | undefined
    const clearMediaTimer = () => { window.clearTimeout(mediaTimer); mediaTimer = undefined }
    const done = new Promise<void>((resolve) => { resolvePlayback = resolve })
    const active = () => this.playback?.finish === finish
    const finish = () => {
      if (!active()) return
      clearMediaTimer()
      if (this.mediaOwner === finish) {
        this.mediaOwner = null
        if (this.media) {
          this.media.onplaying = this.media.onended = this.media.onerror = null
          this.media.pause()
        }
      }
      cached?.release()
      this.playback = null
      this.pendingSpeech = null
      if (this.state.isSpeaking) this.updateState({ isSpeaking: false })
      resolvePlayback()
    }
    this.playback = { text, lang, rate, done, finish }

    const startBrowser = () => {
      if (!active()) return
      const synthesis = this.synthesis
      if (!synthesis || typeof SpeechSynthesisUtterance === 'undefined') { finish(); return }
      const token = ++attempt
      try {
        if (synthesis.paused) synthesis.resume()
        const utterance = new SpeechSynthesisUtterance(text)
        utterance.lang = lang
        utterance.rate = rate
        const match = synthesis.getVoices().find(v => v.lang.toLowerCase().startsWith(lang.toLowerCase()))
        if (match) utterance.voice = match
        const live = () => active() && token === attempt
        utterance.onstart = () => { if (live()) this.updateState({ isSpeaking: true }) }
        utterance.onend = () => { if (live()) finish() }
        utterance.onerror = event => {
          if (!live()) return
          if (event.error === 'not-allowed') {
            ++attempt
            this.unlocked = false
            this.speechPrimed = false
            this.updateState({ isSpeaking: false })
            this.pendingSpeech = startBrowser
          } else finish()
        }
        synthesis.speak(utterance)
      } catch { finish() }
    }

    const startMedia = (url: string, durationMs?: number) => {
      if (!active()) return
      const audio = this.mediaElement()
      if (!audio) { startBrowser(); return }
      const token = ++attempt
      const live = () => active() && token === attempt
      clearMediaTimer()
      this.mediaOwner = finish
      const fallback = () => {
        if (!live()) return
        ++attempt
        clearMediaTimer()
        audio.onplaying = audio.onended = audio.onerror = null
        audio.pause()
        this.mediaOwner = null
        this.updateState({ isSpeaking: false })
        startBrowser()
      }
      audio.onplaying = () => {
        if (!live()) return
        this.mediaPrimed = true
        clearMediaTimer()
        const length = durationMs ?? (Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 : 0)
        mediaTimer = window.setTimeout(fallback, Math.max(20_000, length / audio.playbackRate + 5_000))
        this.updateState({ isSpeaking: true })
      }
      audio.onended = () => { if (live()) finish() }
      audio.onerror = fallback
      audio.src = url
      audio.preservesPitch = true
      // The app's default device speech rate is 0.9; catalogue audio is generated at normal speed.
      audio.defaultPlaybackRate = audio.playbackRate = Math.max(0.25, Math.min(4, rate / 0.9))
      // A stalled source must not leave the card waiting forever before microphone capture.
      mediaTimer = window.setTimeout(fallback, 5_000)
      try {
        void Promise.resolve(audio.play()).catch((cause: unknown) => {
          if (!live()) return
          if (cause instanceof DOMException && cause.name === 'NotAllowedError') {
            ++attempt
            clearMediaTimer()
            this.unlocked = false
            this.mediaPrimed = false
            this.updateState({ isSpeaking: false })
            this.pendingSpeech = () => startMedia(url, durationMs)
          } else fallback()
        })
      } catch { fallback() }
    }

    // Ready deck recordings avoid network discovery and downloads on the playback path.
    void (cached ? Promise.resolve(cached.clip) : lookupSharedSpeech(text, lang)).then(clip => {
      if (!active()) return
      const start = clip ? () => startMedia(clip.url, clip.durationMs) : startBrowser
      if (this.canStartPlayback()) start()
      else this.pendingSpeech = start
    }).catch(() => {
      if (!active()) return
      if (this.canStartPlayback()) startBrowser()
      else this.pendingSpeech = startBrowser
    })
    return done
  }

  stopSpeaking() {
    this.playback?.finish()
    if (this.synthesis?.speaking || this.synthesis?.pending) this.synthesis.cancel()
  }
}

export const speech = new SpeechService()
