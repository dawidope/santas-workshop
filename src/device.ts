import type { Role } from '../shared/types.ts'

export interface Seat { role: Role | null; personId: string | null }

function newId(): string {
  const c = globalThis.crypto
  return typeof c?.randomUUID === 'function' ? c.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)
}

let memoryId: string | null = null

/** `?device=` wins (demo frames) and is never persisted; otherwise a stored or freshly made id. */
export function getDeviceId(search: string, storage: Storage): string {
  const forced = new URLSearchParams(search).get('device')
  if (forced) return forced
  let id: string | null = null
  try { id = storage.getItem('sw:device') } catch { /* private mode */ }
  if (!id) {
    id = memoryId ??= newId()
    try { storage.setItem('sw:device', id) } catch { /* keep the in-memory id */ }
  }
  return id
}

/** Storage may throw (private mode, blocked cookies, full quota): a seat that cannot be saved is simply forgotten. */
export function rememberSeat(storage: Storage, deviceId: string, code: string, seat: Seat): void {
  try {
    storage.setItem(`sw:seat:${deviceId}:${code}`, JSON.stringify(seat))
    storage.setItem(`sw:last:${deviceId}`, code)
  } catch { /* nothing to remember with */ }
}

export function recallSeat(storage: Storage, deviceId: string, code: string): Seat | null {
  try {
    const raw = storage.getItem(`sw:seat:${deviceId}:${code}`)
    if (!raw) return null
    const s = JSON.parse(raw)
    return { role: s.role ?? null, personId: s.personId ?? null }
  } catch {
    return null
  }
}

export function lastWorkshop(storage: Storage, deviceId: string): string | null {
  try {
    return storage.getItem(`sw:last:${deviceId}`)
  } catch {
    return null
  }
}

const memory = new Map<string, string>()
const memoryStorage: Storage = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => void memory.set(k, String(v)),
  removeItem: (k) => void memory.delete(k),
  clear: () => memory.clear(),
  key: (i) => [...memory.keys()][i] ?? null,
  get length() { return memory.size },
}

/** localStorage, or a per-tab stand-in where even touching it throws (blocked site data). */
export function deviceStorage(): Storage {
  try {
    return window.localStorage ?? memoryStorage
  } catch {
    return memoryStorage
  }
}
