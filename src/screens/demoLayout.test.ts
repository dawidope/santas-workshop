import { describe, expect, it } from 'vitest'
import { t } from '../i18n/t.ts'
import { demoLayout, liveLine, TAP_FLOOR, TV_FLOOR, wirePulse, type Box } from './demoLayout.ts'

const FIT: [number, number][] = [[1366, 650], [1280, 650], [1440, 800], [1536, 730], [1920, 960], [1366, 768], [1920, 1080], [1280, 720], [1440, 900], [1422, 804]]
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
      const boxes = [withCap(L.phone), withCap(L.tablet), withCap(L.tv), L.plate, L.ticket, L.roleSwitch]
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
      // The role switch is a full touch target right under the phone; the plate holds its sentence and the live numbers.
      expect(L.roleSwitch.h).toBeGreaterThanOrEqual(64)
      expect(L.roleSwitch.w).toBeGreaterThanOrEqual(L.phone.w)
      expect(L.roleSwitch.y).toBeGreaterThan(L.phone.y + L.phone.h)
      expect(L.roleSwitch.y - (L.phone.y + L.phone.h)).toBeLessThanOrEqual(30 * L.k)
      expect(L.plate.h).toBeGreaterThanOrEqual(100 * L.k)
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
        expect(L.roleSwitch.h, `${W}x${H}`).toBeGreaterThanOrEqual(64)
        expect(L.roleSwitch.y + L.roleSwitch.h, `${W}x${H}`).toBeLessThanOrEqual(H)
        expect(L.roleSwitch.x + L.roleSwitch.w, `${W}x${H}`).toBeLessThanOrEqual(L.tablet.x)
      }
  })
})

describe('wirePulse', () => {
  it('starts on the wire of the screen that acted and goes on to the other two', () => {
    expect(wirePulse('letters')).toEqual(['phone', 'tablet', 'tv'])
    expect(wirePulse('santa')).toEqual(['phone', 'tablet', 'tv'])
    expect(wirePulse('elf')).toEqual(['tablet', 'phone', 'tv'])
    expect(wirePulse('board')).toEqual(['tv', 'phone', 'tablet'])
  })
})

describe('liveLine', () => {
  const en = (key: Parameters<typeof t>[1], vars?: Parameters<typeof t>[2]) => t('en', key, vars)
  const pl = (key: Parameters<typeof t>[1], vars?: Parameters<typeof t>[2]) => t('pl', key, vars)
  const H = 3600_000
  const M = 60_000

  it('prints connections, messages and the uptime in hours and minutes', () => {
    expect(liveLine({ sockets: 3, sent: 41, upMs: 2 * H + 14 * M + 59_000 }, en)).toBe('3 connections · 41 messages · up 2 h 14 min')
    expect(liveLine({ sockets: 4, sent: 1203, upMs: 26 * H }, en)).toBe('4 connections · 1203 messages · up 26 h 0 min')
  })

  it('leaves the hours out of the first hour', () => {
    expect(liveLine({ sockets: 3, sent: 7, upMs: 5 * M + 1 }, en)).toBe('3 connections · 7 messages · up 5 min')
    expect(liveLine({ sockets: 3, sent: 0, upMs: 0 }, en)).toBe('3 connections · 0 messages · up 0 min')
  })

  it('never prints a broken number', () => {
    expect(liveLine({ sockets: -1, sent: Number.NaN, upMs: -5 }, en)).toBe('0 connections · 0 messages · up 0 min')
  })

  it('speaks Polish without count forms', () => {
    expect(liveLine({ sockets: 3, sent: 41, upMs: 2 * H + 14 * M }, pl)).toBe('połączenia: 3 · wiadomości: 41 · działa 2 godz. 14 min')
  })
})
