import { useCallback, useEffect, useRef, useState } from 'react'

/** How long a button waits for the workshop to show what it asked for before it can be pressed again. */
export const PENDING_MS = 4000

export type Pending = 'idle' | 'waiting' | 'done' | 'retry'

/**
 * Where a one-tap command stands. `sentAt` is when the button was pressed (null: not yet), `confirmed` whether
 * the workshop's state shows the result. An answer that is overdue (the command was refused, or lost on the way)
 * frees the button again; nothing is sent a second time on its own.
 */
export function pendingState(sentAt: number | null, confirmed: boolean, now: number): Pending {
  if (confirmed) return 'done'
  if (sentAt === null) return 'idle'
  return now - sentAt < PENDING_MS ? 'waiting' : 'retry'
}

/**
 * For a button that sends one command and then waits for the state. `begin()` is true when the press counts
 * (false for a second tap while the first is still waiting); the returned state re-draws by itself when the
 * wait runs out.
 */
export function usePending(confirmed: boolean): { state: Pending; begin: () => boolean } {
  const [sentAt, setSentAt] = useState<number | null>(null)
  // The ref closes the gap before React has drawn the disabled button.
  const sent = useRef<number | null>(null)
  const [, redraw] = useState(0)
  useEffect(() => {
    if (sentAt === null || confirmed) return
    const left = sentAt + PENDING_MS - Date.now()
    if (left <= 0) return
    // A little late rather than a little early: an early wake-up would still read "waiting" and never look again.
    const timer = setTimeout(() => redraw((x) => x + 1), left + 30)
    return () => clearTimeout(timer)
  }, [sentAt, confirmed])
  const begin = useCallback(() => {
    const now = Date.now()
    if (pendingState(sent.current, false, now) === 'waiting') return false
    sent.current = now
    setSentAt(now)
    return true
  }, [])
  return { state: pendingState(sentAt, confirmed, Date.now()), begin }
}
