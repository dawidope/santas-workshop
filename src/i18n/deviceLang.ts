import { normalizeCode } from '../../shared/codes.ts'
import type { Lang } from '../../shared/types.ts'

/**
 * The language of a device before it is in a workshop (start page, demo cover, loading and error screens).
 * Inside a workshop the workshop's own `settings.lang` rules every screen.
 */
export const LANG_KEY = 'sw:lang'

/** What this device chose, or null when it never chose: then it is English, as for every judge. */
export function readStoredLang(storage: Storage): Lang | null {
  try {
    const v = storage.getItem(LANG_KEY)
    return v === 'pl' || v === 'en' ? v : null
  } catch {
    return null
  }
}

/** English is the default, so choosing it forgets the choice, and a Polish browser is offered "Polski?" again. */
export function writeStoredLang(storage: Storage, lang: Lang): void {
  try {
    if (lang === 'en') storage.removeItem(LANG_KEY)
    else storage.setItem(LANG_KEY, lang)
  } catch { /* the choice lasts for this page only */ }
}

/** The start page offers Polish to a browser set to Polish, until the device has chosen. */
export function offerPolish(browserLang: string | undefined, stored: Lang | null): boolean {
  return stored === null && /^pl(-|_|$)/i.test(browserLang ?? '')
}

/** Workshops this device has just opened, and the language each should start in once it is connected. */
const fresh = new Map<string, Lang>()

export function startInLang(code: string, lang: Lang): void {
  const c = normalizeCode(code)
  if (c && lang !== 'en') fresh.set(c, lang)
}

export function freshLang(code: string): Lang | null {
  return fresh.get(code) ?? null
}

export function forgetFresh(code: string): void {
  fresh.delete(code)
}

/**
 * The language a workshop's screens are drawn in. A workshop this device has just opened in another language
 * (`fresh`) is drawn in it from the first frame, before the server has been told and has answered; without
 * that the new Polish workshop flashed English. With no workshop state at all ("this workshop is full",
 * still connecting) the device's own choice speaks, else English.
 */
export function screenLang(o: { workshop: Lang | null; fresh: Lang | null; device: Lang | null }): Lang {
  return o.fresh ?? o.workshop ?? o.device ?? 'en'
}

/** The language is sent at most this often: once, and once more after a reconnect that came before it was applied. */
export const FRESH_SENDS_MAX = 2

export type FreshStep = 'none' | 'wait' | 'send' | 'confirm' | 'giveUp'

/**
 * What to do about a freshly opened workshop's language. `server` is `settings.lang` from the state (null before
 * the first one), `sentHere` whether it was already sent on this connection, `sends` how often in all.
 * Only the server state confirms it; until then the marker is kept.
 */
export function freshStep(o: { fresh: Lang | null; server: Lang | null; connected: boolean; sentHere: boolean; sends: number }): FreshStep {
  if (o.fresh === null) return 'none'
  if (o.server === null) return 'wait'
  if (o.server === o.fresh) return 'confirm'
  if (!o.connected || o.sentHere) return 'wait'
  return o.sends >= FRESH_SENDS_MAX ? 'giveUp' : 'send'
}
