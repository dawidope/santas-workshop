import { PERSIST_DEBOUNCE_MS } from '../shared/rules.ts'
import type { WorldView } from '../shared/protocol.ts'
import type { Store } from './store.ts'

export interface OpenRoom { country: string | null; showOnMap: boolean }

const KEEP_RECENT = 5

function dayKey(now: number): string {
  return `packed-${new Date(now).toISOString().slice(0, 10)}`
}

export class World {
  private store: Store
  private now: () => number
  private key: string
  private packed = 0
  private recent: { country: string; at: number }[] = []
  private timer: ReturnType<typeof setTimeout> | null = null
  private writing: Promise<void> = Promise.resolve() // counter writes, one after another

  constructor(deps: { store: Store; now: () => number }) {
    this.store = deps.store
    this.now = deps.now
    this.key = dayKey(deps.now())
  }

  async load(): Promise<void> {
    this.key = dayKey(this.now())
    this.packed = await this.store.getCounter(this.key)
  }

  // A new UTC day: the old day's pending count is written under the old key first, then the count starts at 0.
  private roll(): void {
    const k = dayKey(this.now())
    if (k === this.key) return
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
      void this.write()
    }
    this.key = k
    this.packed = 0
  }

  // Writes the count as it is now, under today's key, after any write already on its way. A failure is logged.
  private write(): Promise<void> {
    const key = this.key
    const n = this.packed
    this.writing = this.writing.then(() => this.store.putCounter(key, n)).catch((err: unknown) => {
      console.error(`[world] could not save ${key}`, err)
    })
    return this.writing
  }

  addPacked(n: number): void {
    this.roll()
    this.packed += n
    if (this.timer) return
    this.timer = setTimeout(() => {
      this.timer = null
      void this.write()
    }, PERSIST_DEBOUNCE_MS)
  }

  // Writes a pending (debounced) counter now and waits for every write on its way, for shutdown.
  async flush(): Promise<void> {
    this.roll()
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
      void this.write()
    }
    await this.writing
  }

  recordTakeoff(room: OpenRoom): void {
    if (!room.showOnMap || !room.country) return
    this.recent.unshift({ country: room.country, at: this.now() })
    this.recent.length = Math.min(this.recent.length, KEEP_RECENT)
  }

  view(open: OpenRoom[]): WorldView {
    this.roll()
    const visible = open.filter((r) => r.showOnMap)
    const enough = visible.length >= 2
    return {
      packedToday: this.packed,
      open: enough ? visible.length : null,
      countries: enough ? new Set(visible.map((r) => r.country).filter(Boolean)).size : null,
      recent: this.recent.map((r) => ({ ...r })),
    }
  }
}
