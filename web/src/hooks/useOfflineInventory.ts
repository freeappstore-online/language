import { useCallback, useEffect, useRef, useState } from 'react'
import { subscribeOfflineChanges } from '../services/offlineStorageChanges.ts'
import { getOfflineInventory, type OfflineInventory } from '../services/offlineDownloads.ts'

const readError = 'Downloads cannot be read. Check that this browser allows website storage.'

/** Keep storage reads and management actions in one ordered lifecycle. */
export function useOfflineInventory(supported: boolean, downloading: boolean) {
  const [inventory, setInventory] = useState<OfflineInventory | null>(null)
  const [inventoryError, setInventoryError] = useState(false)
  const [notice, setNotice] = useState('')
  const [noticeError, setNoticeError] = useState(false)
  const [busy, setBusy] = useState(false)
  const mounted = useRef(false)
  const request = useRef(0)
  const managing = useRef(false)

  const invalidateReads = useCallback(() => { request.current++ }, [])

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; invalidateReads() }
  }, [invalidateReads])

  const showNotice = useCallback((message: string, error = false) => {
    if (!mounted.current) return
    setNotice(message)
    setNoticeError(error)
  }, [])
  const clearNotice = useCallback(() => showNotice(''), [showNotice])

  const refresh = useCallback(async () => {
    const id = ++request.current
    const current = () => mounted.current && id === request.current
    try {
      const next = await getOfflineInventory()
      if (!current()) return false
      setInventory(next)
      setInventoryError(false)
      return true
    } catch {
      if (!current()) return false
      setInventory(null)
      setInventoryError(true)
      showNotice(readError, true)
      return false
    }
  }, [showNotice])

  useEffect(() => {
    if (!supported || downloading) return
    let active = true
    void Promise.resolve().then(() => { if (active) return refresh() })
    const check = (event?: Event) => {
      if (managing.current) return
      // A local mutation already owns the download/action result. Refresh its
      // inventory without replacing a meaningful success, failure, or conflict.
      const local = event instanceof CustomEvent && event.detail === 'local'
      void refresh().then(updated => { if (updated && !local) showNotice('Saved files refreshed.') })
    }
    const visible = () => { if (document.visibilityState === 'visible') check() }
    window.addEventListener('focus', check)
    const unsubscribe = subscribeOfflineChanges(check)
    document.addEventListener('visibilitychange', visible)
    return () => {
      active = false
      invalidateReads()
      window.removeEventListener('focus', check)
      unsubscribe()
      document.removeEventListener('visibilitychange', visible)
    }
  }, [downloading, invalidateReads, refresh, showNotice, supported])

  const manage = useCallback(async (action: () => Promise<string | void>) => {
    if (managing.current) return
    managing.current = true
    request.current++
    setBusy(true)
    showNotice('')
    try {
      const message = await action()
      if (!mounted.current) return
      if (await refresh()) showNotice(message ?? 'Saved files updated.')
    } catch {
      request.current++
      if (mounted.current) {
        setInventory(null)
        setInventoryError(true)
        showNotice('Storage could not be updated. Try again.', true)
      }
    } finally {
      managing.current = false
      if (mounted.current) setBusy(false)
    }
  }, [refresh, showNotice])

  return { inventory, inventoryError, notice, noticeError, busy, manage, clearNotice }
}
