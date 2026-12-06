import { getStore } from '@netlify/blobs'
import { isExpired } from '../shared/rules.ts'
import type { Workshop } from '../shared/types.ts'

/**
 * What the store keeps of one workshop: the state every screen sees, and the server's own memory of the
 * commands it applied last (`${deviceId}:${cmdId}`), so a command resent after the room left memory is not
 * applied twice. `cmdIds` never leaves the server: only `workshop` is broadcast.
 */
export interface Snapshot { workshop: Workshop; cmdIds: string[] }

export interface Store {
  get(code: string): Promise<Workshop | null>
  load(code: string): Promise<Snapshot | null>
  /** One write for both, so the remembered commands always match the saved state. */
  put(w: Workshop, cmdIds?: readonly string[]): Promise<void>
  delete(code: string): Promise<void>
  getCounter(key: string): Promise<number>
  putCounter(key: string, n: number): Promise<void>
  ping(): Promise<boolean>
}

/** The most commands a room remembers, in memory and in the store. */
export const RECENT_CMDS = 50

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** A stored blob: `{ workshop, cmdIds }`, or a bare workshop as saved before the commands were kept. */
export function fromBlob(raw: unknown): Snapshot | null {
  if (!isRecord(raw)) return null
  if (!isRecord(raw.workshop)) return { workshop: raw as unknown as Workshop, cmdIds: [] }
  const ids = Array.isArray(raw.cmdIds) ? raw.cmdIds.filter((x): x is string => typeof x === 'string') : []
  return { workshop: raw.workshop as unknown as Workshop, cmdIds: ids.slice(-RECENT_CMDS) }
}

export class MemoryStore implements Store {
  private workshops = new Map<string, Snapshot>()
  private counters = new Map<string, number>()
  async get(code: string): Promise<Workshop | null> {
    return (await this.load(code))?.workshop ?? null
  }
  async load(code: string): Promise<Snapshot | null> {
    const s = this.workshops.get(code)
    return s ? structuredClone(s) : null
  }
  async put(w: Workshop, cmdIds: readonly string[] = []): Promise<void> {
    this.workshops.set(w.code, structuredClone({ workshop: w, cmdIds: [...cmdIds] }))
  }
  async delete(code: string): Promise<void> { this.workshops.delete(code) }
  async getCounter(key: string): Promise<number> { return this.counters.get(key) ?? 0 }
  async putCounter(key: string, n: number): Promise<void> { this.counters.set(key, n) }
  async ping(): Promise<boolean> { return true }
}

type Blobs = ReturnType<typeof getStore>

export class BlobsStore implements Store {
  private workshops: Blobs | null = null
  private counters: Blobs | null = null
  // getStore needs a Netlify request context, so stores are created on first use, never at import time.
  private ws(): Blobs { return (this.workshops ??= getStore({ name: 'workshops', consistency: 'strong' })) }
  private cs(): Blobs { return (this.counters ??= getStore({ name: 'counters', consistency: 'strong' })) }
  async get(code: string): Promise<Workshop | null> {
    return (await this.load(code))?.workshop ?? null
  }
  async load(code: string): Promise<Snapshot | null> {
    return fromBlob(await this.ws().get(code, { type: 'json' }))
  }
  async put(w: Workshop, cmdIds: readonly string[] = []): Promise<void> {
    await this.ws().setJSON(w.code, { workshop: w, cmdIds })
  }
  async delete(code: string): Promise<void> { await this.ws().delete(code) }
  async getCounter(key: string): Promise<number> {
    const v = (await this.cs().get(key, { type: 'text' })) as string | null
    const n = v === null ? 0 : Number(v)
    return Number.isFinite(n) ? n : 0
  }
  async putCounter(key: string, n: number): Promise<void> { await this.cs().set(key, String(n)) }
  /** A read that reaches Blobs, whatever it finds (the key need not exist). Throws when Blobs cannot be reached. */
  async ping(): Promise<boolean> {
    await this.cs().get('health/ping', { type: 'text' })
    return true
  }
}

/** The workshop and its remembered commands, or null when there is none or it has expired (and is then deleted). */
export async function loadSnapshot(store: Store, code: string, now: number): Promise<Snapshot | null> {
  const s = await store.load(code)
  if (!s) return null
  if (isExpired(s.workshop, now)) { await store.delete(code); return null }
  return s
}

export async function loadLive(store: Store, code: string, now: number): Promise<Workshop | null> {
  return (await loadSnapshot(store, code, now))?.workshop ?? null
}
