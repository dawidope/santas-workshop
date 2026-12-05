import type { WorldView } from '../../shared/protocol.ts'
import type { Lang } from '../../shared/types.ts'
import { t } from '../i18n/t.ts'

/** How long a takeoff somewhere in the world stays news. */
export const TAKEOFF_NEWS_MS = 120_000

export type WorldItem =
  | { kind: 'packed' | 'open'; text: string }
  | { kind: 'takeoff'; text: string; country: string; at: number }

/** "Mexico" for "MX", in the workshop's language; a code nobody can name stays a code. */
export function countryName(lang: Lang, code: string): string {
  try {
    return new Intl.DisplayNames([lang], { type: 'region' }).of(code.toUpperCase()) ?? code
  } catch {
    return code
  }
}

/** What the world bar has to say, in order. `now` is the server's clock, like `recent[].at`. */
export function worldItems(world: WorldView, lang: Lang, now: number): WorldItem[] {
  const items: WorldItem[] = [{ kind: 'packed', text: t(lang, 'board.worldPacked', { n: world.packedToday }) }]
  if (world.open !== null) items.push({ kind: 'open', text: t(lang, world.countries === 1 ? 'board.worldOpenOne' : 'board.worldOpen', { n: world.open, m: world.countries ?? 0 }) })
  // Newest first: only the latest takeoff is news, an older one never comes back.
  const latest = world.recent[0]
  if (latest && now - latest.at < TAKEOFF_NEWS_MS) {
    items.push({ kind: 'takeoff', text: t(lang, 'board.tookOff', { country: countryName(lang, latest.country) }), country: latest.country, at: latest.at })
  }
  return items
}

export function worldLines(world: WorldView, lang: Lang, now: number): string[] {
  return worldItems(world, lang, now).map((i) => i.text)
}
