import { claimPlaybackSession, prepareCaptureSession } from './audioSession.ts'
import { getKnownSharedSpeech, lookupSharedSpeech, warmSharedSpeechProfiles } from './sharedSpeech.ts'
import { acquirePreloadedSpeech } from './speechPreload.ts'
import { selectSpeechVoice } from './speechVoices.ts'

export type SpeechState = {
  isListening: boolean
  transcript: string
  isSpeaking: boolean
  error: string | null
  audioError: string | null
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
  private handlingGesture = false
  private pendingSpeech: (() => void) | null = null
  private failedSpeech: (() => void) | null = null
  private media: HTMLAudioElement | null = null
  private mediaPrimed = false
  private mediaPriming = false
  private mediaOwner: (() => void) | null = null
  private playbackRequest = 0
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
    audioError: null,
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
      if (!this.needsSpeechGesture) this.primeMedia()
      this.startPendingFromGesture()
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
    prepareCaptureSession()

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

  private startPendingFromGesture() {
    const start = this.pendingSpeech
    this.pendingSpeech = null
    this.runFromGesture(start)
  }

  private runFromGesture(start: (() => void) | null) {
    if (!start) return
    this.handlingGesture = true
    try { start() } finally { this.handlingGesture = false }
  }

  /** Failed playback retries only from an explicit audio action. */
  retryFromGesture() {
    const start = this.failedSpeech ?? this.pendingSpeech
    this.failedSpeech = this.pendingSpeech = null
    this.runFromGesture(start)
  }

  speakFromGesture(text: string, lang: string, rate = 0.9) {
    this.cancelListening()
    const current = this.playback
    if (this.failedSpeech && current?.text === text && current.lang === lang && current.rate === rate) {
      ++this.playbackRequest
      this.retryFromGesture()
      return current.done
    }
    this.handlingGesture = true
    try { return this.speak(text, lang, rate) } finally { this.handlingGesture = false }
  }

  /** Screen-owned playback may be cancelled without stopping a newer request. */
  speakFromGestureWithCancel(text: string, lang: string, rate = 0.9) {
    const done = this.speakFromGesture(text, lang, rate)
    const request = this.playbackRequest
    return {
      done,
      cancel: () => {
        if (request === this.playbackRequest && this.playback?.done === done) this.stopSpeaking()
      },
    }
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
    // Even a deduplicated request transfers ownership to its newest caller.
    ++this.playbackRequest
    const current = this.playback
    if (current?.text === text && current.lang === lang && current.rate === rate) return current.done
    this.stopSpeaking()
    this.updateState({ audioError: null })
    const cached = acquirePreloadedSpeech(text, lang)

    let resolvePlayback!: () => void
    let attempt = 0
    let mediaTimer: number | undefined
    let browserTimer: number | undefined
    let releaseSession: (() => void) | undefined
    const clearMediaTimer = () => { window.clearTimeout(mediaTimer); mediaTimer = undefined }
    const done = new Promise<void>((resolve) => { resolvePlayback = resolve })
    const active = () => this.playback?.finish === finish
    const finish = () => {
      if (!active()) return
      clearMediaTimer()
      window.clearTimeout(browserTimer)
      if (this.mediaOwner === finish) {
        this.mediaOwner = null
        if (this.media) {
          this.media.onplaying = this.media.onended = this.media.onerror = null
          this.media.pause()
        }
      }
      releaseSession?.()
      cached?.release()
      this.playback = null
      this.pendingSpeech = this.failedSpeech = null
      if (this.state.isSpeaking) this.updateState({ isSpeaking: false })
      resolvePlayback()
    }
    this.playback = { text, lang, rate, done, finish }

    const startBrowser = () => {
      if (!active()) return
      const synthesis = this.synthesis
      if (!synthesis || typeof SpeechSynthesisUtterance === 'undefined') { this.updateState({ audioError: 'unsupported' }); return }
      const token = ++attempt
      window.clearTimeout(browserTimer)
      this.updateState({ audioError: null })
      const failed = (error: string) => {
        if (!active() || token !== attempt) return
        ++attempt
        window.clearTimeout(browserTimer)
        if (synthesis.speaking || synthesis.pending) synthesis.cancel()
        releaseSession?.()
        this.pendingSpeech = null
        this.failedSpeech = startBrowser
        this.updateState({ isSpeaking: false, audioError: error })
      }
      try {
        if (synthesis.paused) synthesis.resume()
        const utterance = new SpeechSynthesisUtterance(text)
        utterance.lang = recognitionLocales[lang] ?? lang
        utterance.rate = rate
        const match = selectSpeechVoice(synthesis.getVoices(), utterance.lang)
        if (match) utterance.voice = match
        const live = () => active() && token === attempt
        utterance.onstart = () => { if (live()) {
          window.clearTimeout(browserTimer)
          browserTimer = window.setTimeout(() => failed('end-timeout'), Math.max(10_000, text.length * 180 / rate + 5_000))
          this.updateState({ isSpeaking: true, audioError: null })
        } }
        utterance.onend = () => { if (live()) finish() }
        utterance.onerror = event => { if (live()) failed(event.error) }
        // A silent WebKit rejection emits no event. Keep the prompt pending for
        // an explicit gesture retry instead of starting microphone capture.
        browserTimer = window.setTimeout(() => failed('start-timeout'), 3_000)
        releaseSession = claimPlaybackSession(this.handlingGesture)
        synthesis.speak(utterance)
      } catch { failed('start-failed') }
    }

    const startMedia = (url: string, durationMs?: number) => {
      if (!active()) return
      const audio = this.mediaElement()
      if (!audio) { startBrowser(); return }
      const token = ++attempt
      const live = () => active() && token === attempt
      clearMediaTimer()
      this.updateState({ audioError: null })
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
      releaseSession = claimPlaybackSession(this.handlingGesture)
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
            releaseSession?.()
            this.updateState({ isSpeaking: false, audioError: 'not-allowed' })
            this.failedSpeech = () => startMedia(url, durationMs)
          } else fallback()
        })
      } catch { fallback() }
    }

    // A tap must not bypass an available recording merely because it was not
    // downloaded by the Words preloader. Known clips still start in the gesture;
    // unknown clips are discovered before considering browser synthesis.
    const known = cached?.clip ?? getKnownSharedSpeech(text, lang)
    const direct = known ? () => startMedia(known.url, known.durationMs) : known === null ? startBrowser : null
    if (this.handlingGesture && direct) { direct(); return done }
    if (this.needsSpeechGesture) this.pendingSpeech = direct
    // Ready deck recordings avoid network discovery and downloads on the playback path.
    void (cached ? Promise.resolve(cached.clip) : lookupSharedSpeech(text, lang)).then(clip => {
      if (!active() || attempt > 0) return
      const start = clip ? () => startMedia(clip.url, clip.durationMs) : startBrowser
      if (this.canStartPlayback()) { this.pendingSpeech = null; start() }
      else this.pendingSpeech = start
    }).catch(() => {
      if (!active() || attempt > 0) return
      if (this.canStartPlayback()) { this.pendingSpeech = null; startBrowser() }
      else this.pendingSpeech = startBrowser
    })
    return done
  }

  stopSpeaking() {
    this.playback?.finish()
    if (this.synthesis?.speaking || this.synthesis?.pending) this.synthesis.cancel()
    if (this.state.audioError) this.updateState({ audioError: null })
  }
}

export const speech = new SpeechService()
