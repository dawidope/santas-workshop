import { DEDUPE_PREFIX, loadOrExpire } from './store.ts'
import type { Store } from './store.ts'

/** How often the whole site sweeps the store for workshops that have expired. */
export const SWEEP_EVERY_MS = 6 * 3_600_000
/** How soon an instance tries again after a sweep that failed. */
export const SWEEP_RETRY_MS = 15 * 60_000
/** In the counters store: when the last sweep that finished started, on any instance (ms since the epoch). */
export const SWEEP_LAST_KEY = 'sweep/last'

/** What a sweep deleted: expired workshops, and lists of remembered commands left without a workshop. */
export interface SweepResult { workshops: number; lists: number }

/**
 * Deletes every expired workshop (a demo 2 h, a family workshop 7 d after its last change) with its remembered
 * commands, and every `dedupe/<code>` list without a workshop, so children's names do not wait in the store for
 * someone to look the code up. Each workshop is read through the tolerant loader (`loadOrExpire`), never as a raw
 * blob. A workshop held in memory here (`inMemory`) is live, whatever its blob says, and is not read. One that cannot
 * be read is left, with its list, for the next sweep. Only what this sweep actually deleted is counted.
 */
export async function sweep(store: Store, now: number, inMemory: (code: string) => boolean = () => false): Promise<SweepResult> {
  const codes: string[] = []
  const lists: string[] = []
  for (const key of await store.list()) {
    if (key.startsWith(DEDUPE_PREFIX)) lists.push(key.slice(DEDUPE_PREFIX.length))
    else codes.push(key)
  }
  let workshops = 0
  for (const code of codes) {
    if (inMemory(code)) continue
    try {
      if ((await loadOrExpire(store, code, now)).deleted) workshops += 1
    } catch (err) {
      console.error(`[sweep] could not check ${code}`, err)
    }
  }
  // Lists without a workshop. An expired workshop's list went with it; if that delete failed, the list has no
  // workshop by the next sweep. Deleting a list only ever forgets: a resend is applied again, never lost.
  const listed = new Set(codes)
  let removed = 0
  for (const code of lists) {
    if (listed.has(code) || inMemory(code)) continue
    try {
      await store.deleteDedupe(code)
      removed += 1
    } catch (err) {
      console.error(`[sweep] could not delete the remembered commands of ${code}`, err)
    }
  }
  return { workshops, lists: removed }
}

/**
 * One sweep for the whole site every 6 hours, however many instances start: null (skipped, after one small read)
 * when any instance finished a sweep less than 6 hours ago. The time is written only after a sweep that finished.
 */
export async function sweepIfDue(store: Store, now: number, inMemory?: (code: string) => boolean): Promise<SweepResult | null> {
  const last = await store.getCounter(SWEEP_LAST_KEY)
  if (last <= now && now - last < SWEEP_EVERY_MS) return null
  const result = await sweep(store, now, inMemory)
  await store.putCounter(SWEEP_LAST_KEY, now)
  return result
}

type Timer = ReturnType<typeof setTimeout>

/**
 * Runs the sweep on one instance: at start, then 6 hours after one that worked (or was skipped because another
 * instance swept lately), 15 minutes after one that failed. Never two at once. Blobs may have no credentials outside
 * a request, so the first request also sweeps once, inside it, if no sweep has worked on this instance yet.
 */
export class Sweeper {
  private run: () => Promise<SweepResult | null>
  private everyMs: number
  private retryMs: number
  private running: Promise<boolean> | null = null
  private timer: Timer | null = null
  private stopped = false
  private worked = false
  private asked = false

  constructor(run: () => Promise<SweepResult | null>, opts: { everyMs?: number; retryMs?: number } = {}) {
    this.run = run
    this.everyMs = opts.everyMs ?? SWEEP_EVERY_MS
    this.retryMs = opts.retryMs ?? SWEEP_RETRY_MS
  }

  start(): void {
    void this.sweepNow()
  }

  stop(): void {
    this.stopped = true
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  /**
   * For the request being handled: a sweep inside it, after any sweep already running, if none has worked on this
   * instance yet. At most once per instance. The promise never rejects; hand it to the request's `waitUntil`.
   * Null when there is nothing to do.
   */
  fromRequest(): Promise<void> | null {
    if (this.worked || this.asked || this.stopped) return null
    this.asked = true
    return (this.running ?? Promise.resolve(false))
      .then(async (ok) => { if (!ok && !this.worked) await this.sweepNow() })
      .catch((err: unknown) => { console.error('[sweep] the request sweep failed', err) })
  }

  // The sweep running now, or a new one. Resolves whether it worked; never rejects. Schedules the next one.
  private sweepNow(): Promise<boolean> {
    if (this.running) return this.running
    // A run that throws at once is a failed run too, not an exception here.
    const job = new Promise<SweepResult | null>((resolve) => resolve(this.run())).then(
      (r) => {
        if (r && (r.workshops > 0 || r.lists > 0)) console.log(`[sweep] deleted ${r.workshops} expired workshops and ${r.lists} command lists`)
        return true
      },
      (err: unknown) => {
        console.error('[sweep] could not sweep the workshops', err)
        return false
      },
    )
    this.running = job.then((ok) => {
      this.running = null
      if (ok) this.worked = true
      this.schedule(ok ? this.everyMs : this.retryMs)
      return ok
    })
    return this.running
  }

  private schedule(ms: number): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (this.stopped) return
    this.timer = setTimeout(() => {
      this.timer = null
      void this.sweepNow()
    }, ms)
  }
}
