import { useEffect, useState } from 'react'

/**
 * Keeps the screen awake while `active`. The lock is asked for at once; a browser that refuses it
 * without a tap is asked again at the next tap or key press. The lock is taken again whenever the
 * page comes back into view. Errors are ignored.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('wakeLock' in navigator) || !navigator.wakeLock) return
    const wakeLock = navigator.wakeLock
    let gone = false
    let sentinel: WakeLockSentinel | null = null
    const retry = () => { void acquire() }
    const tapOpts = { capture: true, once: true } as const
    const acquire = async () => {
      if (gone || document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) return
      try {
        const s = await wakeLock.request('screen')
        if (gone) void s.release().catch(() => {})
        else sentinel = s
      } catch {
        // Refused, often for want of a tap: try once more at the first one. A refused lock just means the screen may sleep.
        if (gone) return
        window.addEventListener('pointerdown', retry, tapOpts)
        window.addEventListener('keydown', retry, tapOpts)
      }
    }
    const onVisible = () => { if (document.visibilityState === 'visible') void acquire() }
    void acquire()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pointerdown', retry, { capture: true })
      window.removeEventListener('keydown', retry, { capture: true })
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
