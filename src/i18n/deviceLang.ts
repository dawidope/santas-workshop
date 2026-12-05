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
