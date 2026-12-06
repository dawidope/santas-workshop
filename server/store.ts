import { getStore } from '@netlify/blobs'
import { isExpired } from '../shared/rules.ts'
import type { Workshop } from '../shared/types.ts'

export interface Store {
  get(code: string): Promise<Workshop | null>
  put(w: Workshop): Promise<void>
  delete(code: string): Promise<void>
  getCounter(key: string): Promise<number>
  putCounter(key: string, n: number): Promise<void>
  ping(): Promise<boolean>
}

export class MemoryStore implements Store {
  private workshops = new Map<string, Workshop>()
  private counters = new Map<string, number>()
  async get(code: string): Promise<Workshop | null> {
    const w = this.workshops.get(code)
    return w ? structuredClone(w) : null
  }
  async put(w: Workshop): Promise<void> { this.workshops.set(w.code, structuredClone(w)) }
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
    return (await this.ws().get(code, { type: 'json' })) as Workshop | null
  }
  async put(w: Workshop): Promise<void> { await this.ws().setJSON(w.code, w) }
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

export async function loadLive(store: Store, code: string, now: number): Promise<Workshop | null> {
  const w = await store.get(code)
  if (!w) return null
  if (isExpired(w, now)) { await store.delete(code); return null }
  return w
}
