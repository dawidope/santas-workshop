import { useEffect, useState } from 'react'

/** The part of `navigator.wakeLock` this needs. */
interface WakeLockLike {
  request(type: 'screen'): Promise<{ readonly released: boolean; release(): Promise<void> }>
}

/**
 * Holds one screen wake lock. `acquire()` may be called as often as anything happens (the page shows again,
 * a tap): it asks only when the page is visible, no lock is held and no request is on its way. Without that
 * last check a `visibilitychange` during a pending request started a second one, and the first lock to
 * arrive was overwritten and never released.
 * `release()` lets go for good; a lock that arrives afterwards is released at once.
 */
export function wakeLocker(wakeLock: WakeLockLike, visible: () => boolean, onRefused: () => void) {
  let gone = false
  let acquiring = false
  let sentinel: { readonly released: boolean; release(): Promise<void> } | null = null
  const acquire = async (): Promise<void> => {
    if (gone || acquiring || !visible() || (sentinel && !sentinel.released)) return
    acquiring = true
    try {
      const s = await wakeLock.request('screen')
      if (gone) void s.release().catch(() => {})
      else sentinel = s
    } catch {
      // Refused, often for want of a tap. A refused lock just means the screen may sleep.
      if (!gone) onRefused()
    } finally {
      acquiring = false
    }
  }
  const release = () => {
    gone = true
    void sentinel?.release().catch(() => {})
    sentinel = null
  }
  return { acquire, release }
}

/**
 * Keeps the screen awake while `active`. The lock is asked for at once; a browser that refuses it
 * without a tap is asked again at the next tap or key press. The lock is taken again whenever the
 * page comes back into view. Errors are ignored.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !('wakeLock' in navigator) || !navigator.wakeLock) return
    const retry = () => { void locker.acquire() }
    const tapOpts = { capture: true, once: true } as const
    const locker = wakeLocker(navigator.wakeLock, () => document.visibilityState === 'visible', () => {
      // Try once more at the first tap or key press.
      window.addEventListener('pointerdown', retry, tapOpts)
      window.addEventListener('keydown', retry, tapOpts)
    })
    const onVisible = () => { if (document.visibilityState === 'visible') void locker.acquire() }
    void locker.acquire()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      locker.release()
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pointerdown', retry, { capture: true })
      window.removeEventListener('keydown', retry, { capture: true })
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
