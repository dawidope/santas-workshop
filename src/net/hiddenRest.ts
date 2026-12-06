import type { Role } from '../../shared/types.ts'

/** How long a hidden page keeps its socket. */
export const HIDDEN_REST_MS = 5 * 60_000

/**
 * Whether a screen may let go of its socket while hidden. Not the TV board: on the laptop it may well be a
 * background tab that the family still watches on the TV. A demo frame always may: a frame is hidden only when
 * the whole demo page is.
 */
export function mayRest(role: Role | null, frame: boolean): boolean {
  return frame || role !== 'board'
}

/**
 * A screen inside the demo page: `?frame=1` and a page around it. The fallback opens the board in a tab of its
 * own with the same `?frame=1`; that tab plays every sound and is a TV like any other, so it is not a frame here.
 */
export function embeddedFrame(frameParam: boolean, win: { parent: unknown }): boolean {
  return frameParam && win.parent !== win
}

/**
 * Watches the page's visibility for one socket. Hidden for longer than `ms`, and still allowed to by then:
 * `rest()`. Shown again: `wake()` at once.
 */
export function hiddenRest(o: {
  visible: () => boolean
  mayRest: () => boolean
  rest: () => void
  wake: () => void
  ms?: number
}) {
  let timer: ReturnType<typeof setTimeout> | null = null
  const stop = () => {
    if (timer) clearTimeout(timer)
    timer = null
  }
  const count = () => {
    if (timer) return
    timer = setTimeout(() => {
      timer = null
      if (!o.visible() && o.mayRest()) o.rest()
    }, o.ms ?? HIDDEN_REST_MS)
  }
  return {
    /** A page that opens hidden starts counting at once. */
    start: () => { if (!o.visible()) count() },
    /** For every `visibilitychange`. */
    change: () => {
      if (!o.visible()) return count()
      stop()
      o.wake()
    },
    stop,
  }
}
