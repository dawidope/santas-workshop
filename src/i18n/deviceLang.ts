import type { Lang, Workshop } from '../../shared/types.ts'

/**
 * The language of this device: every screen it draws, the start page, the demo and inside a workshop alike.
 * Each device chooses its own; the workshop's `settings.lang` (still in the types and the protocol, and still
 * carried by old workshops) is never read. Kept in `localStorage`, so every tab and frame of this browser shares it.
 */
export const LANG_KEY = 'sw:lang'

/** What each button of the language switch shows. */
export const LANG_CODES: Record<Lang, string> = { pl: 'PL', en: 'EN' }

/**
 * The accessible name of a language button: the code printed on it first, so a voice-control user who says what
 * they see reaches it, then the language as it names itself (`name`, from `t`).
 */
export function langButtonName(lang: Lang, name: string): string {
  return `${LANG_CODES[lang]}, ${name}`
}

/** The browser's own language as one of ours: Polish for a `pl` tag, English for any other. */
export function browserLang(navLang: string | undefined): Lang {
  return /^pl(-|_|$)/i.test(navLang ?? '') ? 'pl' : 'en'
}

/** What this device chose, or null when it never chose. */
export function readStoredLang(storage: Storage): Lang | null {
  try {
    const v = storage.getItem(LANG_KEY)
    return v === 'pl' || v === 'en' ? v : null
  } catch {
    return null
  }
}

/** Remembers the choice, English too: a Polish browser that chose English stays English. */
export function writeStoredLang(storage: Storage, lang: Lang): void {
  try {
    storage.setItem(LANG_KEY, lang)
  } catch { /* the choice lasts for this page only */ }
}

/** The device's language: what it chose, else what its browser speaks. */
export function deviceLangOf(stored: Lang | null, navLang: string | undefined): Lang {
  return stored ?? browserLang(navLang)
}

/**
 * Calls `fn` with the stored choice, read afresh, whenever another tab or frame of this browser changes it (the
 * `storage` event never fires in the document that made the change). A `null` key means that storage was cleared,
 * which forgets the choice too. Returns the way to stop.
 */
export function watchStoredLang(target: EventTarget, read: () => Lang | null, fn: (stored: Lang | null) => void): () => void {
  const on = (e: Event) => {
    const key = (e as StorageEvent).key
    if (key === LANG_KEY || key === null) fn(read())
  }
  target.addEventListener('storage', on)
  return () => target.removeEventListener('storage', on)
}

/**
 * The language a workshop's screens are drawn in: always the device's own. The workshop is named here only to
 * say so; an old workshop whose `settings.lang` is Polish does not turn an English device Polish.
 */
export function screenLang(o: { workshop: Pick<Workshop, 'settings'> | null; device: Lang }): Lang {
  return o.device
}
