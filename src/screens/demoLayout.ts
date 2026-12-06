import type { Role } from '../../shared/types.ts'
import type { Key, Vars } from '../i18n/t.ts'
import type { LiveNumbers } from '../net/feed.ts'

export interface Box { x: number; y: number; w: number; h: number }
export interface Placed extends Box { s: number }
export interface DemoLayout {
  k: number
  /** Height of the step caption above each screen. */
  cap: number
  phone: Placed
  tablet: Placed
  tv: Placed
  /** The "Write letters | Be Santa" switch under the phone. */
  roleSwitch: Box
  plate: Box
  ticket: Box
  /** The QR ticket lies on its side (code left, words right) when the band under the screens is low. */
  ticketRow: boolean
}

/** Phone and tablet are built on 64 px touch targets, which must stay at least 28 px after scaling. */
export const TAP_FLOOR = 28 / 64
/** The TV is only watched, so it may shrink further, but not past a readable picture. */
export const TV_FLOOR = 0.25
const TV_WISH = 0.4

/**
 * Places the three screens, the server caption and the QR ticket in a window of W x H, or returns
 * null when the phone and the tablet cannot both keep their tap floor without overlapping.
 * The page is drawn for 1366 x 768 and `k` stretches its paddings and type. Room is made in this
 * order: the band under the screens gets low, the TV shrinks, the phone shrinks to its floor.
 */
export function demoLayout(W: number, H: number): DemoLayout | null {
  const k = Math.min(W / 1366, H / 768)
  if (!(k > 0)) return null
  const pad = 24 * k
  const gap = 22 * k
  const cap = 50 * k
  const top = 60 * k + cap
  const bottom = H - 28 * k
  const availH = bottom - top
  const bandGap = gap * 1.25
  const bandMin = Math.max(100, 104 * k) // a QR code under 90 px or so stops scanning
  const hmax = availH - bandGap - bandMin // tallest the tablet and the TV may be

  // The phone leaves room under itself for its role switch, a full touch target whatever the window.
  const switchH = Math.max(64, 60 * k)
  const switchGap = 24 * k // clears the "Phone" tag that hangs off the screen's corner
  const psMax = Math.min((availH - switchGap - switchH) / 844, 0.7 * k)
  if (psMax < TAP_FLOOR || hmax < 768 * TAP_FLOOR) return null

  // The phone gives way first when the row is too tight for a TV of a decent size.
  const room = W - 2 * pad - 2 * gap
  const ps = Math.max(TAP_FLOOR, Math.min(psMax, (room - 1024 * TAP_FLOOR - 1280 * TV_WISH) / 390))
  const free = room - 390 * ps
  if (free < 1024 * TAP_FLOOR + 1280 * TV_FLOOR) return null

  // Start from equal heights, give the TV what is left, hand any slack back to the tablet.
  let ts = Math.max(TAP_FLOOR, Math.min(free / (1024 + 1280 * (768 / 720)), hmax / 768))
  const vs = Math.max(TV_FLOOR, Math.min((free - 1024 * ts) / 1280, hmax / 720))
  ts = Math.max(TAP_FLOOR, Math.min((free - 1280 * vs) / 1024, hmax / 768))

  const phone: Placed = { x: pad, y: top, s: ps, w: 390 * ps, h: 844 * ps }
  const rx = phone.x + phone.w + gap
  const roleSwitch: Box = { x: phone.x, y: phone.y + phone.h + switchGap, w: phone.w, h: switchH }
  const tablet: Placed = { x: rx, y: top, s: ts, w: 1024 * ts, h: 768 * ts }
  const tv: Placed = { x: W - pad - 1280 * vs, y: top, s: vs, w: 1280 * vs, h: 720 * vs }

  const by = top + Math.max(tablet.h, tv.h) + bandGap
  const bandH = bottom - by
  const ticketRow = bandH < 170 * k
  const th = ticketRow ? Math.min(bandH, 128 * k) : Math.min(bandH, 250 * k)
  const tw = ticketRow ? th + 124 * k : Math.min(th * 0.84, 210 * k)
  const ticket: Box = { x: W - pad - tw, y: by, w: tw, h: th }
  const plate: Box = { x: rx, y: by, w: ticket.x - gap - rx, h: Math.min(bandH, 108 * k) }
  return { k, cap, phone, tablet, tv, roleSwitch, plate, ticket, ticketRow }
}

export type Wire = 'phone' | 'tablet' | 'tv'
const WIRES: Wire[] = ['phone', 'tablet', 'tv']
const WIRE_OF: Record<Role, Wire> = { letters: 'phone', santa: 'phone', elf: 'tablet', board: 'tv' }

/**
 * The wires a broadcast lights, in order: first the wire of the screen with this role, which carries the dot to
 * the server, then the two that carry it on to the other screens.
 */
export function wirePulse(role: Role): Wire[] {
  const from = WIRE_OF[role]
  return [from, ...WIRES.filter((w) => w !== from)]
}

const whole = (n: number) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0)

/** The server's own numbers as one line for the plate: "3 connections · 41 messages · up 2 h 14 min". */
export function liveLine(m: LiveNumbers, t: (key: Key, vars?: Vars) => string): string {
  const min = whole(m.upMs / 60_000)
  const up = min >= 60 ? t('demo.upHm', { h: Math.floor(min / 60), m: min % 60 }) : t('demo.upM', { m: min })
  return t('demo.live', { sockets: whole(m.sockets), sent: whole(m.sent), up })
}
