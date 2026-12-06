import { describe, expect, it } from 'vitest'
import { autopilot, flightMode } from './pilot.ts'
import { applyCommand, connectDevice, disconnectDevice } from './reducer.ts'
import { FLIGHT_STOP_MS, FLIGHT_TAIL_MS, flightMs } from './rules.ts'
import { base, kidLetter, ok } from './testkit.ts'
import type { Workshop } from './types.ts'

const T = 8000 // when the flight starts
// Santa d3 takes off at 5000 to MX, JP and DE: the flight starts at T.
function flying(): Workshop {
  const w = base()
  w.devices.push({ id: 'd3', role: 'santa', personId: null, online: true, lastSeen: 0 })
  for (const kid of ['mateo', 'yuki', 'lukas']) kidLetter(w, kid, 'in_sleigh')
  return ok(applyCommand(w, 'd3', { type: 'takeOff' }, 5000)).workshop
}
const drop = (w: Workshop, index: number, now: number) => ok(applyCommand(w, 'd3', { type: 'dropGift', index }, now)).workshop
const flightAfter = (w: Workshop, now: number, lastSteerAt: number | null) => ok(autopilot(w, now, lastSteerAt)!).workshop.flight!

describe('autopilot', () => {
  it('keeps santa mode while the pilot is offline less than the grace', () => {
    const w = disconnectDevice(flying(), 'd3', T + 5000)
    expect(autopilot(w, T + 14_000, T + 4900)).toBeNull()
    expect(autopilot(w, T + 15_000, T + 4900)).toBeNull()
    // The pilot comes back and steers on: the flight stays theirs.
    const back = ok(connectDevice(w, { deviceId: 'd3', role: null, personId: null }, T + 12_000)).workshop
    expect(autopilot(back, T + 40_000, T + 39_500)).toBeNull()
    expect(back.flight).toMatchObject({ mode: 'santa', pilot: 'd3' })
  })

  it('hands over when the pilot is offline longer than the grace', () => {
    const w = disconnectDevice(flying(), 'd3', T + 5000)
    const r = ok(autopilot(w, T + 15_001, T + 4900)!)
    expect(r.workshop.flight).toMatchObject({
      mode: 'auto', pilot: null, reached: 0, startsAt: T + 15_001, endsAt: T + 15_001 + flightMs(3),
    })
    expect(r.fx).toEqual([])
    expect(r.workshop.version).toBe(w.version + 1)
    expect(r.workshop.updatedAt).toBe(T + 15_001)
    // A pilot device the workshop no longer has is gone at once.
    const gone = flying()
    gone.devices = gone.devices.filter((d) => d.id !== 'd3')
    expect(flightAfter(gone, T + 1000, T + 900).mode).toBe('auto')
  })

  it('hands over at once when the pilot leaves the santa role', () => {
    const w = flying()
    expect(autopilot(w, T + 1000, T + 900)).toBeNull()
    const elf = ok(applyCommand(w, 'd3', { type: 'setRole', role: 'elf' }, T + 1000)).workshop
    expect(flightAfter(elf, T + 1000, T + 900)).toMatchObject({ mode: 'auto', pilot: null, startsAt: T + 1000 })
  })

  it('takes a steer from before the flight started for no steer at all', () => {
    const w = flying()
    // The last steer of an earlier flight, still in a hub's memory: the 20 s rule applies as if none came.
    expect(flightAfter(w, T + 20_001, T - 1).mode).toBe('auto')
    expect(autopilot(w, T + 20_001, T)).toBeNull()
  })

  it('hands over after 20 s with no steer at all', () => {
    const w = flying()
    expect(autopilot(w, T + 20_000, null)).toBeNull()
    expect(flightAfter(w, T + 20_001, null)).toMatchObject({ mode: 'auto', pilot: null, startsAt: T + 20_001 })
    expect(autopilot(w, T + 30_000, T + 1000)).toBeNull()
    // After the first drop only the 60 s rule is left, even with no steer known (a restarted hub).
    const dropped = drop(w, 0, T + 5000)
    expect(autopilot(dropped, T + 65_000, null)).toBeNull()
    expect(flightAfter(dropped, T + 65_001, null).mode).toBe('auto')
  })

  it('hands over after 60 s idle mid-flight, not while steering', () => {
    const w = drop(flying(), 0, T + 10_000)
    expect(autopilot(w, T + 70_000, T + 9000)).toBeNull()
    expect(flightAfter(w, T + 70_001, T + 9000).mode).toBe('auto')
    expect(autopilot(w, T + 200_000, T + 199_000)).toBeNull()
    expect(autopilot(w, T + 160_000, T + 100_000)).toBeNull()
    expect(flightAfter(w, T + 160_001, T + 100_000).mode).toBe('auto')
  })

  it('after handover flightMoment(now) is at stop reached', () => {
    const w = drop(drop(flying(), 0, T + 10_000), 1, T + 20_000)
    const now = T + 20_000 + 60_001
    const f = flightAfter(w, now, null)
    expect(f).toMatchObject({ mode: 'auto', pilot: null, reached: 2, movedAt: T + 20_000 })
    expect(flightMode(f)).toBe('auto')
    expect(f.startsAt).toBe(now - 2 * FLIGHT_STOP_MS)
    expect(f.endsAt).toBe(now + (3 - 2) * FLIGHT_STOP_MS + FLIGHT_TAIL_MS)
    // The auto flight's arithmetic: now falls at the start of stop 2, and the flight keeps its usual length.
    expect(Math.floor((now - f.startsAt) / FLIGHT_STOP_MS)).toBe(2)
    expect(f.endsAt - f.startsAt).toBe(flightMs(3))
  })

  it('hands a steered flight over in time for the auto remainder to end exactly at the safety fuse', () => {
    const w = flying()
    const fuse = w.flight!.endsAt
    // Three stops to go: 3 × 3 s and the tail before the fuse, even with the child steering all the while.
    const at = fuse - (3 * FLIGHT_STOP_MS + FLIGHT_TAIL_MS)
    expect(autopilot(w, at - 1, at - 100)).toBeNull()
    const f = flightAfter(w, at, at - 100)
    expect(f).toMatchObject({ mode: 'auto', pilot: null, reached: 0, startsAt: at, endsAt: fuse })
    // One stop dropped: two stops and the tail are left, and the sleigh is at stop 1 when the clock takes over.
    const one = drop(w, 0, T + 10_000)
    const at1 = fuse - (2 * FLIGHT_STOP_MS + FLIGHT_TAIL_MS)
    expect(autopilot(one, at1 - 1, at1 - 50)).toBeNull()
    expect(flightAfter(one, at1, at1 - 50)).toMatchObject({ mode: 'auto', reached: 1, startsAt: at1 - FLIGHT_STOP_MS, endsAt: fuse })
    // A flight home only, steered all along and never dropped: at 87 s the clock flies the last stop, and it
    // lands 92 s after the start with the card shown, not gone between two frames.
    const home = base()
    home.devices.push({ id: 'd3', role: 'santa', personId: null, online: true, lastSeen: 0 })
    kidLetter(home, 'mateo', 'in_sleigh', { from: { kind: 'person', personId: 'p_ania01' } })
    const solo = ok(applyCommand(home, 'd3', { type: 'takeOff' }, 5000)).workshop
    expect(solo.flight).toMatchObject({ stops: ['home'], startsAt: T, endsAt: T + 92_000 })
    expect(autopilot(solo, T + 86_999, T + 86_900)).toBeNull()
    expect(flightAfter(solo, T + 87_000, T + 86_900)).toMatchObject({ mode: 'auto', startsAt: T + 87_000, endsAt: T + 92_000 })
  })

  it('leaves alone an auto, old or finished flight, and a countdown keeps its start', () => {
    expect(autopilot(base(), T, null)).toBeNull()
    const auto = ok(applyCommand(kidLetter(base(), 'mateo', 'in_sleigh'), 'd1', { type: 'takeOff' }, 5000)).workshop
    expect(auto.flight!.mode).toBe('auto')
    expect(autopilot(auto, T + 100_000, null)).toBeNull()
    const old = base()
    old.flight = { round: 1, startsAt: T, endsAt: T + flightMs(1), stops: ['MX'] }
    expect(flightMode(old.flight)).toBe('auto')
    expect(autopilot(old, T + 1000, null)).toBeNull()
    // Every stop dropped: the tail runs out and botTick lands it, whoever is gone.
    const done = drop(drop(drop(flying(), 0, T + 1000), 1, T + 2000), 2, T + 3000)
    done.devices = done.devices.filter((d) => d.id !== 'd3')
    expect(autopilot(done, T + 4000, null)).toBeNull()
    // Past the safety fuse botTick lands it too.
    const fused = flying()
    expect(autopilot(fused, fused.flight!.endsAt, null)).toBeNull()
    // A pilot gone during the countdown: the auto flight still starts at T.
    const early = flying()
    early.devices = early.devices.filter((d) => d.id !== 'd3')
    expect(flightAfter(early, T - 2000, null)).toMatchObject({ mode: 'auto', startsAt: T, endsAt: T + flightMs(3) })
  })
})
