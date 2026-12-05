import { createContext, useCallback, useContext, type ReactNode } from 'react'
import type { Lang } from '../../shared/types.ts'
import { t, type Key, type Vars } from './t.ts'

export { en } from './en.ts'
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
