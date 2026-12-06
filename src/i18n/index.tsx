import { createContext, useCallback, useContext, useSyncExternalStore, type ReactNode } from 'react'
import type { Lang } from '../../shared/types.ts'
import { deviceStorage } from '../device.ts'
import { deviceLangOf, readStoredLang, watchStoredLang, writeStoredLang } from './deviceLang.ts'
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

// The device's language: its choice (`sw:lang`), else its browser's. Read once and then kept here, so a choice
// that storage refuses still holds for this page. Other tabs and frames tell us through the `storage` event.
let current: Lang | undefined
const listeners = new Set<() => void>()
let unwatch: (() => void) | null = null
const navLang = () => (typeof navigator === 'undefined' ? undefined : navigator.language)
const notify = () => listeners.forEach((fn) => fn())

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  if (!unwatch) {
    unwatch = watchStoredLang(window, () => readStoredLang(deviceStorage()), (stored) => {
      current = deviceLangOf(stored, navLang())
      notify()
    })
  }
  return () => {
    listeners.delete(fn)
    if (listeners.size === 0 && unwatch) {
      unwatch()
      unwatch = null
    }
  }
}
const snapshot = (): Lang => (current ??= deviceLangOf(readStoredLang(deviceStorage()), navLang()))

/** This device's language: what it chose, else Polish for a Polish browser and English for any other. */
export function useDeviceLang(): Lang {
  return useSyncExternalStore(subscribe, snapshot, () => 'en')
}

/** Remembers this device's language and redraws every screen of this page; other tabs and frames follow. */
export function chooseDeviceLang(lang: Lang): void {
  writeStoredLang(deviceStorage(), lang)
  current = lang
  notify()
}
