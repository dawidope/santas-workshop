import { expect, it } from 'vitest'
import { KIDS } from './kids.ts'

it('has 16 kids with unique ids and countries, ages 4–10, valid coords and speech tags', () => {
  expect(KIDS).toHaveLength(16)
  expect(new Set(KIDS.map((k) => k.id)).size).toBe(16)
  expect(new Set(KIDS.map((k) => k.country)).size).toBe(16)
  for (const k of KIDS) {
    expect(k.age).toBeGreaterThanOrEqual(4); expect(k.age).toBeLessThanOrEqual(10)
    expect(Math.abs(k.lat)).toBeLessThanOrEqual(90); expect(Math.abs(k.lon)).toBeLessThanOrEqual(180)
    expect(k.speechLang).toMatch(/^[a-z]{2,3}-[A-Z]{2}$/); expect(k.greeting.length).toBeGreaterThan(3)
  }
})
