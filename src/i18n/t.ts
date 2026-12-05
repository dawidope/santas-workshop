import type { Lang } from '../../shared/types.ts'
import { en } from './en.ts'

export type Key = keyof typeof en
export type Vars = Record<string, string | number>

// Until Task 20 adds a Polish dictionary, every language falls back to English.
const DICTS: Record<Lang, Record<string, string>> = { en, pl: en }

export function t(lang: Lang, key: Key, vars?: Vars): string {
  const s = DICTS[lang]?.[key] ?? en[key]
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s
}
