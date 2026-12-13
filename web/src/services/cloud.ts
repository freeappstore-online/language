import { queueCloudReport, reportCloudQueueFailure } from './cloudOutbox.ts'

const API = 'https://freelang-api.serge-the-dev.workers.dev'

function getDeviceId(): string {
  let id = localStorage.getItem('freelang-device-id')
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem('freelang-device-id', id)
  }
  return id
}

async function post(path: string, body: Record<string, unknown>) {
  try {
    const res = await fetch(`${API}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: getDeviceId(), ...body }),
    })
    return res.ok ? await res.json() : null
  } catch { return null }
}

// Register device on first use
export async function registerDevice(displayName: string, nativeLang: string, targetLang: string) {
  return post('/api/user', { displayName, nativeLang, targetLang })
}

// Report a card answer
export async function reportCardScore(word: string, correct: boolean) {
  try { return await queueCloudReport(getDeviceId(), { kind: 'card', word, correct }) }
  catch { reportCloudQueueFailure(); return false }
}

// Report a sentence attempt
export async function reportSentenceScore(sentenceId: string, score: number) {
  try { return await queueCloudReport(getDeviceId(), { kind: 'sentence', sentenceId, score }) }
  catch { reportCloudQueueFailure(); return false }
}
