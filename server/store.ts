import { getStore } from '@netlify/blobs'
import { isExpired } from '../shared/rules.ts'
import type { Workshop } from '../shared/types.ts'

/**
 * The commands a room applied last (`${deviceId}:${cmdId}`), kept beside its workshop under `dedupe/<code>`, so a
 * command resent after the room left memory is not applied twice. Stamped with the workshop it belongs to
 * (`createdAt`) and the saved state it matches (`version`). Never sent to a screen.
 */
export interface Dedupe { createdAt: number; version: number; cmdIds: string[] }

/** A workshop as the hub loads it: the state, and the commands already in it. */
export interface Snapshot { workshop: Workshop; cmdIds: string[] }

export interface Store {
  /** The workshop blob is the bare Workshop, as every deploy so far reads it. */
  get(code: string): Promise<Workshop | null>
  put(w: Workshop): Promise<void>
  /** Deletes the workshop and its remembered commands. */
  delete(code: string): Promise<void>
  getDedupe(code: string): Promise<Dedupe | null>
  putDedupe(code: string, d: Dedupe): Promise<void>
  getCounter(key: string): Promise<number>
  putCounter(key: string, n: number): Promise<void>
  ping(): Promise<boolean>
}

/** The most commands a room remembers, in memory and in the store. */
export const RECENT_CMDS = 100

export const dedupeKey = (code: string) => `dedupe/${code}`

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** A stored workshop blob: the bare workshop, or (dev data from before) a `{ workshop, cmdIds }` wrapper. */
export function fromBlob(raw: unknown): Workshop | null {
  if (!isRecord(raw)) return null
  return (isRecord(raw.workshop) ? raw.workshop : raw) as unknown as Workshop
}

/** A stored dedupe blob, or null when it is missing or not one. Only string ids, only the last ones. */
export function asDedupe(raw: unknown): Dedupe | null {
  if (!isRecord(raw) || typeof raw.createdAt !== 'number' || typeof raw.version !== 'number' || !Array.isArray(raw.cmdIds)) return null
  const ids = raw.cmdIds.filter((x): x is string => typeof x === 'string')
  return { createdAt: raw.createdAt, version: raw.version, cmdIds: ids.slice(-RECENT_CMDS) }
}

/**
 * The remembered commands to trust for this workshop: none when they belong to another workshop under the same
 * code, or to a state newer than the one saved (they would ack commands whose change was never saved).
 */
export function keysFor(w: Workshop, d: Dedupe | null): string[] {
  if (!d || d.createdAt !== w.createdAt || d.version > w.version) return []
  return d.cmdIds.slice(-RECENT_CMDS)
}

export class MemoryStore implements Store {
  private workshops = new Map<string, Workshop>()
  private dedupe = new Map<string, Dedupe>()
  private counters = new Map<string, number>()
  async get(code: string): Promise<Workshop | null> {
    const w = this.workshops.get(code)
    return w ? structuredClone(w) : null
  }
  async put(w: Workshop): Promise<void> { this.workshops.set(w.code, structuredClone(w)) }
  async delete(code: string): Promise<void> {
    this.workshops.delete(code)
    this.dedupe.delete(code)
  }
  async getDedupe(code: string): Promise<Dedupe | null> {
    const d = this.dedupe.get(code)
    return d ? structuredClone(d) : null
  }
  async putDedupe(code: string, d: Dedupe): Promise<void> { this.dedupe.set(code, structuredClone(d)) }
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
    return fromBlob(await this.ws().get(code, { type: 'json' }))
  }
  async put(w: Workshop): Promise<void> { await this.ws().setJSON(w.code, w) }
  async delete(code: string): Promise<void> {
    await Promise.all([this.ws().delete(code), this.ws().delete(dedupeKey(code))])
  }
  async getDedupe(code: string): Promise<Dedupe | null> {
    return asDedupe(await this.ws().get(dedupeKey(code), { type: 'json' }))
  }
  async putDedupe(code: string, d: Dedupe): Promise<void> { await this.ws().setJSON(dedupeKey(code), d) }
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

/** The workshop, or null when there is none or it has expired (then it is deleted, with its remembered commands). */
export async function loadLive(store: Store, code: string, now: number): Promise<Workshop | null> {
  const w = await store.get(code)
  if (!w) return null
  if (isExpired(w, now)) { await store.delete(code); return null }
  return w
}

/** The workshop and the commands already in it. A dedupe key that is missing or cannot be read is no commands. */
export async function loadSnapshot(store: Store, code: string, now: number): Promise<Snapshot | null> {
  const [w, d] = await Promise.all([
    loadLive(store, code, now),
    store.getDedupe(code).catch((err: unknown) => {
      console.error(`[store] could not read the remembered commands of ${code}`, err)
      return null
    }),
  ])
  return w ? { workshop: w, cmdIds: keysFor(w, d) } : null
}
