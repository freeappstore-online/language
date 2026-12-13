import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/fraunces/opsz.css'
import '@fontsource-variable/manrope/index.css'
import './index.css'
import App from './App.tsx'
import { registerDevice } from './services/cloud.ts'
import { startCloudSync } from './services/cloudOutbox.ts'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Keep background network work off the critical path.
const warmBackgroundServices = () => {
  startCloudSync()
  void registerDevice('Learner', 'en', 'es')
  saveLessonsForOffline()
  window.addEventListener('online', saveLessonsForOffline)
}

// Best effort: Preferences shows the saved status and offers a manual retry.
const saveLessonsForOffline = () => {
  void import('./services/offlineDownloads.ts').then(downloads => downloads.autoDownloadLessons()).catch(() => {})
}

const requestIdle = 'requestIdleCallback' in window
  ? (window as Window & typeof globalThis & {
      requestIdleCallback: (callback: IdleRequestCallback, options?: IdleRequestOptions) => number
    }).requestIdleCallback
  : null

if (requestIdle) {
  requestIdle(() => warmBackgroundServices(), { timeout: 2000 })
} else {
  setTimeout(warmBackgroundServices, 1000)
}
