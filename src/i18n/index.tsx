import { createContext, useCallback, useContext, useSyncExternalStore, type ReactNode } from 'react'
import type { Lang } from '../../shared/types.ts'
import { deviceStorage } from '../device.ts'
import { readStoredLang, writeStoredLang } from './deviceLang.ts'
import { t, type Key, type Vars } from './t.ts'

export { en } from './en.ts'
export { pl } from './pl.ts'
export { t, type Key, type Vars } from './t.ts'

export const LangContext = createContext<Lang>('en')

export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>
}

export function useLang(): Lang {
  return useContext(LangContext)
}

export function useT(): (key: Key, vars?: Vars) => string {
  const lang = useContext(LangContext)
  return useCallback((key, vars) => t(lang, key, vars), [lang])
}

// The device's own choice (`sw:lang`), read once and then kept here, so a choice that storage refuses still holds.
let chosen: Lang | null | undefined
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
const snapshot = (): Lang | null => (chosen === undefined ? (chosen = readStoredLang(deviceStorage())) : chosen)

/** The language this device chose outside a workshop, or null when it never chose (English). */
export function useDeviceLang(): Lang | null {
  return useSyncExternalStore(subscribe, snapshot, () => null)
}

/** Remembers this device's language for the start page and the next workshop it opens. */
export function chooseDeviceLang(lang: Lang): void {
  writeStoredLang(deviceStorage(), lang)
  chosen = lang === 'en' ? null : lang
  listeners.forEach((fn) => fn())
}
