export const OFFLINE_CHANGE_EVENT = 'freelang-offline-storage-change'
const CHANNEL_NAME = 'freelang-offline-storage'
let channel: BroadcastChannel | undefined
let localMutation = false

function changesChannel() {
  if (!channel && typeof window.BroadcastChannel === 'function') {
    try {
      channel = new window.BroadcastChannel(CHANNEL_NAME)
      channel.addEventListener('message', () => window.dispatchEvent(new Event(OFFLINE_CHANGE_EVENT)))
    } catch { /* Optional in private/restricted browsing; focus refresh still works. */ }
  }
  return channel
}

export function subscribeOfflineChanges(listener: (event: Event) => void) {
  changesChannel()
  window.addEventListener(OFFLINE_CHANGE_EVENT, listener)
  return () => window.removeEventListener(OFFLINE_CHANGE_EVENT, listener)
}

export function notifyOfflineChanges() {
  try { window.dispatchEvent(new CustomEvent(OFFLINE_CHANGE_EVENT, { detail: 'local' })) } catch { /* The document may have closed while a write finished. */ }
  try { changesChannel()?.postMessage(null) } catch { /* Notification failure must not fail a completed mutation. */ }
}

// A conflicting tab must not queue an invisible download or removal behind the
// active operation. Web Locks release automatically when the owning tab closes.
export async function withOfflineMutation<T>(action: (locked: boolean) => Promise<T>): Promise<T> {
  if (!navigator.locks?.request) {
    if (localMutation) throw new Error('Downloads are already being managed. Wait for the current operation to finish.')
    localMutation = true
    try { return await action(false) } finally { localMutation = false }
  }
  return navigator.locks.request('freelang-offline-mutation', { ifAvailable: true }, lock => {
    if (!lock) throw new Error('Downloads are being managed in another tab. Wait for it to finish and try again.')
    return action(true)
  })
}
