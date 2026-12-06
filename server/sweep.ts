import { DEDUPE_PREFIX, loadLive } from './store.ts'
import type { Store } from './store.ts'

/** How often a running instance sweeps the store for workshops that have expired. */
export const SWEEP_EVERY_MS = 6 * 3_600_000

/** What a sweep deleted: workshops that had expired (or vanished), and lists of remembered commands left without one. */
export interface SweepResult { workshops: number; lists: number }

/**
 * Deletes every expired workshop (a demo 2 h, a family workshop 7 d after its last change) with its remembered
 * commands, and every `dedupe/<code>` list without a live workshop, so children's names do not wait in the store for
 * someone to look the code up. Each workshop is read through the tolerant loader (`loadLive`), never as a raw blob.
 * A workshop held in memory here (`inMemory`) is live, whatever its blob says, and is not read. One that cannot be
 * read is left, with its list, for the next sweep.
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
      if (!(await loadLive(store, code, now))) workshops += 1
    } catch (err) {
      console.error(`[sweep] could not check ${code}`, err)
    }
  }
  // Lists without a workshop. An expired workshop's list went with it (`loadLive`); if that delete failed, the list
  // has no workshop by the next sweep. Deleting a list only ever forgets: a resend is applied again, never lost.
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
 * Runs `run` at once and then every `everyMs`, one sweep at a time. A sweep that fails is logged and the next one
 * still runs. Returns a function that stops it.
 */
export function startSweeping(run: () => Promise<SweepResult>, everyMs = SWEEP_EVERY_MS): () => void {
  let running = false
  const once = async () => {
    if (running) return
    running = true
    try {
      const r = await run()
      if (r.workshops > 0 || r.lists > 0) console.log(`[sweep] deleted ${r.workshops} expired workshops and ${r.lists} command lists`)
    } catch (err) {
      console.error('[sweep] could not sweep the workshops', err)
    } finally {
      running = false
    }
  }
  void once()
  const timer = setInterval(() => void once(), everyMs)
  return () => clearInterval(timer)
}
