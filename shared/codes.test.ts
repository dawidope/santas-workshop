import { expect, it } from 'vitest'
import { makeCode, normalizeCode } from './codes.ts'

it('makeCode gives WORD-ddd with digits 2–9', () => {
  expect(makeCode(() => 0)).toBe('PINE-222')
  expect(makeCode(() => 0.9999)).toMatch(/^[A-Z]{3,6}-999$/)
})
it('makeCode stays in range when random() gives exactly 1', () => {
  expect(makeCode(() => 1)).toBe('CHEER-999')
})
it('normalizeCode accepts spacing and case, rejects junk', () => {
  expect(normalizeCode(' pine 427 ')).toBe('PINE-427')
  expect(normalizeCode('pine427')).toBe('PINE-427')
  expect(normalizeCode('Pine-427')).toBe('PINE-427')
  expect(normalizeCode('x')).toBeNull()
  expect(normalizeCode('PINE-401')).toBeNull() // 0 i 1 nie występują w kodach
  expect(normalizeCode('PINE-4277')).toBeNull()
  expect(normalizeCode('PINE-4')).toBeNull()
})
it('normalizeCode still accepts the old two-digit codes of workshops that are open', () => {
  expect(normalizeCode(' pine 42 ')).toBe('PINE-42')
  expect(normalizeCode('pine42')).toBe('PINE-42')
  expect(normalizeCode('Pine-42')).toBe('PINE-42')
  expect(normalizeCode('PINE-01')).toBeNull()
})
