/** What opening a demo gives: its code, 'rate' when this address has opened too many, or null when it failed. */
export type Made = string | 'rate' | null

/** How long the cover waits for a new demo before it offers "Try again". */
export const DEMO_WAIT_MS = 10_000

/**
 * Opens demos one request at a time. A call while a request is on its way joins it instead of sending another,
 * so neither a fast double click nor "Try again" after a slow answer opens a second demo. The cover stops
 * waiting after `waitMs` ('slow'), but the request itself goes on (until `open` gives up), so a retry still gets
 * the demo it made. A demo that arrives when nobody is waiting any more is kept for the next call.
 */
export function demoOpener(open: () => Promise<Made>, waitMs = DEMO_WAIT_MS): () => Promise<Made | 'slow'> {
  let running: Promise<Made> | null = null
  let late: string | null = null
  return async () => {
    if (late !== null) {
      const code = late
      late = null
      return code
    }
    const req = (running ??= open().finally(() => { running = null }))
    let timer: ReturnType<typeof setTimeout> | undefined
    const slow = new Promise<'slow'>((r) => { timer = setTimeout(() => r('slow'), waitMs) })
    let got: Made | 'slow'
    try {
      got = await Promise.race([req, slow])
    } finally {
      clearTimeout(timer)
    }
    // Gave up waiting: should the demo still come, keep it (only a demo; a failure is asked again).
    if (got === 'slow') void req.then((m) => { if (m !== null && m !== 'rate') late = m })
    // A retry that got the demo itself has used it.
    else if (got === late) late = null
    return got
  }
}
