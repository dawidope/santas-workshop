/** What opening a demo gives: its code, 'rate' when this address has opened too many, or null when it failed. */
export type Made = string | 'rate' | null

/** How long the cover waits for a new demo before it offers "Try again". */
export const DEMO_WAIT_MS = 10_000

/**
 * Opens demos one request at a time. A call while a request is on its way joins it instead of sending another,
 * so neither a fast double click nor "Try again" after a slow answer opens a second demo. The cover stops
 * waiting after `waitMs` ('slow'), but the request itself goes on (until `open` gives up), so a retry still gets
 * the demo it made.
 */
export function demoOpener(open: () => Promise<Made>, waitMs = DEMO_WAIT_MS): () => Promise<Made | 'slow'> {
  let running: Promise<Made> | null = null
  return async () => {
    const req = (running ??= open().finally(() => { running = null }))
    let timer: ReturnType<typeof setTimeout> | undefined
    const slow = new Promise<'slow'>((r) => { timer = setTimeout(() => r('slow'), waitMs) })
    try {
      return await Promise.race([req, slow])
    } finally {
      clearTimeout(timer)
    }
  }
}
