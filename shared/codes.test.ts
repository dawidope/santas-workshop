import { expect, it } from 'vitest'
import { makeCode, normalizeCode } from './codes.ts'

it('makeCode gives WORD-dd with digits 2–9', () => {
  expect(makeCode(() => 0)).toBe('PINE-22')
  expect(makeCode(() => 0.9999)).toMatch(/^[A-Z]{3,6}-99$/)
})
it('normalizeCode accepts spacing and case, rejects junk', () => {
  expect(normalizeCode(' pine 42 ')).toBe('PINE-42')
  expect(normalizeCode('pine42')).toBe('PINE-42')
  expect(normalizeCode('Pine-42')).toBe('PINE-42')
  expect(normalizeCode('x')).toBeNull()
  expect(normalizeCode('PINE-01')).toBeNull() // 0 i 1 nie występują w kodach
})
