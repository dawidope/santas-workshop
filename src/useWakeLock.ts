import { useEffect, useState } from 'react'

/** Keeps the screen awake while `active`, and takes the lock again whenever the page comes back into view. Errors are ignored. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('wakeLock' in navigator) || !navigator.wakeLock) return
    const wakeLock = navigator.wakeLock
    let gone = false
    let sentinel: WakeLockSentinel | null = null
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) return
      try {
        const s = await wakeLock.request('screen')
        if (gone) void s.release().catch(() => {})
        else sentinel = s
      } catch { /* a refused lock just means the screen may sleep */ }
    }
    const onVisible = () => { if (document.visibilityState === 'visible') void acquire() }
    void acquire()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', onVisible)
      void sentinel?.release().catch(() => {})
    }
  }, [active])
}

/** False until the first tap or key press anywhere on the page, then true for good. */
export function useAfterFirstTap(): boolean {
  const [tapped, setTapped] = useState(false)
  useEffect(() => {
    if (tapped) return
    const on = () => setTapped(true)
    const opts = { capture: true, once: true } as const
    window.addEventListener('pointerdown', on, opts)
    window.addEventListener('keydown', on, opts)
    return () => {
      window.removeEventListener('pointerdown', on, { capture: true })
      window.removeEventListener('keydown', on, { capture: true })
    }
  }, [tapped])
  return tapped
}
