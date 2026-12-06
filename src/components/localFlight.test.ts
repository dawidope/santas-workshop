import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { FLIGHT_STOP_MS, flightMs } from '../../shared/rules.ts'
import { base, kidLetter } from '../../shared/testkit.ts'
import type { Flight } from '../../shared/types.ts'
import LocalFlight from './LocalFlight.tsx'
import { notedTakeover } from './SantaCockpit.tsx'

describe('LocalFlight', () => {
  it('notes the automatic flight on every render, so a lone elf who takes the reins at once starts on the leg it saw (M-1)', () => {
    // A lone elf (d1) took off, flew the sleigh to stop 1 and went quiet: the autopilot flies the rest from there.
    const w = base()
    for (const kid of ['mateo', 'yuki']) kidLetter(w, kid, 'in_sleigh', { round: 7, status: 'flown' })
    const at = 60_000
    const auto: Flight = {
      round: 7, startsAt: at - FLIGHT_STOP_MS, endsAt: at - FLIGHT_STOP_MS + flightMs(2), stops: ['MX', 'JP'],
      mode: 'auto', pilot: null, reached: 1, movedAt: 20_000, by: 'd1',
    }
    w.flight = auto
    renderToString(createElement(LocalFlight, { workshop: w, deviceId: 'd1', serverNow: () => at + 400, send: () => 'c1', steer: () => {} }))
    // "Fly it yourself!" 0.6 s later: `takeControl` keeps the start, so the cockpit finds the leg the tablet drew.
    const back: Flight = { ...auto, mode: 'santa', pilot: 'd1', reached: 1, movedAt: at + 600 }
    expect(notedTakeover(back)).toBe(1)
  })
})
