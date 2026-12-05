import { describe, expect, it } from 'vitest'
import { demoLayout, TAP_FLOOR, TV_FLOOR, type Box } from './demoLayout.ts'

const FIT: [number, number][] = [[1366, 650], [1280, 650], [1440, 800], [1536, 730], [1920, 960], [1366, 768], [1920, 1080]]
const TOO_SMALL: [number, number][] = [[1100, 500], [800, 600], [1366, 500], [900, 768], [390, 844], [0, 0]]

const apart = (a: Box, b: Box) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y

describe('demoLayout', () => {
  for (const [W, H] of FIT) {
    it(`fits three screens in ${W}x${H}`, () => {
      const L = demoLayout(W, H)
      expect(L).not.toBeNull()
      if (!L) return
      expect(L.phone.s).toBeGreaterThanOrEqual(TAP_FLOOR)
      expect(L.tablet.s).toBeGreaterThanOrEqual(TAP_FLOOR)
      expect(L.tv.s).toBeGreaterThanOrEqual(TV_FLOOR)
      // Each screen carries its caption above it.
      const withCap = (b: Box): Box => ({ x: b.x, y: b.y - L.cap, w: b.w, h: b.h + L.cap })
      const boxes = [withCap(L.phone), withCap(L.tablet), withCap(L.tv), L.plate, L.ticket]
      for (const b of boxes) {
        for (const v of [b.x, b.y, b.w, b.h]) expect(v).toBeGreaterThan(0)
        expect(b.x + b.w).toBeLessThanOrEqual(W)
        expect(b.y + b.h).toBeLessThanOrEqual(H)
      }
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) expect(apart(boxes[i], boxes[j]), `${i}/${j}`).toBe(true)
      // The QR code stays large enough to scan, the caption wide enough to read.
      expect(Math.min(L.ticket.w, L.ticket.h)).toBeGreaterThanOrEqual(100)
      expect(L.plate.w).toBeGreaterThanOrEqual(400)
    })
  }

  for (const [W, H] of TOO_SMALL) {
    it(`falls back to one screen in ${W}x${H}`, () => expect(demoLayout(W, H)).toBeNull())
  }

  it('never returns a negative or broken value', () => {
    for (let W = 200; W <= 2600; W += 37)
      for (let H = 200; H <= 1500; H += 41) {
        const L = demoLayout(W, H)
        if (!L) continue
        expect(L.phone.s, `${W}x${H}`).toBeGreaterThanOrEqual(TAP_FLOOR)
        expect(L.tablet.s, `${W}x${H}`).toBeGreaterThanOrEqual(TAP_FLOOR)
        for (const b of [L.phone, L.tablet, L.tv, L.plate, L.ticket])
          for (const v of [b.x, b.y, b.w, b.h]) expect(v > 0 && Number.isFinite(v), `${W}x${H}`).toBe(true)
        expect(L.tablet.x + L.tablet.w, `${W}x${H}`).toBeLessThanOrEqual(L.tv.x)
        expect(L.plate.w, `${W}x${H}`).toBeGreaterThan(200)
      }
  })
})
