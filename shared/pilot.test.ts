import { describe, expect, it } from 'vitest'
import { autopilot, canTakeControl, flightMode, handoverAt, stopsPassed } from './pilot.ts'
import { applyCommand, connectDevice, disconnectDevice } from './reducer.ts'
import { AUTO_DROP_SHARE, FLIGHT_STOP_MS, FLIGHT_TAIL_MS, PILOT_IDLE_MS, PILOT_START_IDLE_MS, flightMs } from './rules.ts'
import { base, kidLetter, ok } from './testkit.ts'
import type { Flight, Workshop } from './types.ts'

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

  it('hands over at once when the pilot leaves the santa role for a screen with no cockpit', () => {
    const w = flying()
    expect(autopilot(w, T + 1000, T + 900)).toBeNull()
    const kid = ok(applyCommand(w, 'd3', { type: 'setRole', role: 'letters' }, T + 1000)).workshop
    expect(flightAfter(kid, T + 1000, T + 900)).toMatchObject({ mode: 'auto', pilot: null, startsAt: T + 1000 })
    // A santa made the pilot by the elf's Take off has no sleigh of its own on the elf's screen.
    const byElf = base()
    byElf.devices.push({ id: 'd3', role: 'santa', personId: null, online: true, lastSeen: 0 })
    kidLetter(byElf, 'mateo', 'in_sleigh')
    const flown = ok(applyCommand(byElf, 'd1', { type: 'takeOff' }, 5000)).workshop
    expect(flown.flight).toMatchObject({ mode: 'santa', pilot: 'd3', by: 'd1' })
    const elf = ok(applyCommand(flown, 'd3', { type: 'setRole', role: 'elf' }, T + 1000)).workshop
    expect(flightAfter(elf, T + 1000, T + 900)).toMatchObject({ mode: 'auto', pilot: null, startsAt: T + 1000 })
  })

  it('leaves the reins with a santa who pressed Take off and then became the elf, until idle', () => {
    // d3 pressed Take off as a santa (by: d3), then turned its screen into the elf's tablet: that tablet has the
    // cockpit of the flight it took off (cockpitFor), so the reins stay until the idle rules hand them over.
    const w = flying()
    expect(w.flight).toMatchObject({ mode: 'santa', pilot: 'd3', by: 'd3' })
    const elf = ok(applyCommand(w, 'd3', { type: 'setRole', role: 'elf' }, T + 1000)).workshop
    expect(elf.devices.find((d) => d.id === 'd3')).toMatchObject({ role: 'elf', online: true })
    expect(autopilot(elf, T + 1000, T + 900)).toBeNull()
    expect(autopilot(elf, T + 900 + PILOT_IDLE_MS, T + 900)).toBeNull()
    expect(flightAfter(elf, T + 900 + PILOT_IDLE_MS + 1, T + 900)).toMatchObject({ mode: 'auto', pilot: null })
    // Steering on from the tablet keeps them.
    expect(autopilot(elf, T + 120_000, T + 119_000)).toBeNull()
  })

  it('leaves the reins with the elf who pressed Take off and took them', () => {
    // No santa: the elf d1 takes off, the flight goes on its own, and the elf takes the reins.
    const w = ok(applyCommand(kidLetter(kidLetter(base(), 'mateo', 'in_sleigh'), 'yuki', 'in_sleigh'), 'd1', { type: 'takeOff' }, 5000)).workshop
    const taken = ok(applyCommand(w, 'd1', { type: 'takeControl' }, T + 1000)).workshop
    expect(taken.flight).toMatchObject({ mode: 'santa', pilot: 'd1', by: 'd1', reached: 0 })
    expect(autopilot(taken, T + 2000, T + 1500)).toBeNull()
    expect(autopilot(taken, T + 61_000, null)).toBeNull()
    expect(flightAfter(taken, T + 61_001, null).mode).toBe('auto')
    // Off to the letters screen, the elf has no cockpit any more.
    const away = ok(applyCommand(taken, 'd1', { type: 'setRole', role: 'letters' }, T + 2000)).workshop
    expect(flightAfter(away, T + 2000, T + 1500).mode).toBe('auto')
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

// An auto flight to MX, JP and DE starting at T: the elf d1 took off with no santa online.
function autoFlying(): Workshop {
  const w = base()
  for (const kid of ['mateo', 'yuki', 'lukas']) kidLetter(w, kid, 'in_sleigh')
  return ok(applyCommand(w, 'd1', { type: 'takeOff' }, 5000)).workshop
}
const withSanta = (w: Workshop, online = true): Workshop => {
  const next = structuredClone(w)
  next.devices.push({ id: 'd3', role: 'santa', personId: null, online, lastSeen: 0 })
  return next
}

describe('stopsPassed', () => {
  const f: Flight = { round: 1, startsAt: T, endsAt: T + flightMs(3), stops: ['MX', 'JP', 'DE'], mode: 'auto' }

  it('counts a stop as passed from its middle, where the auto flight drops its gifts', () => {
    expect(AUTO_DROP_SHARE).toBe(0.5)
    expect(stopsPassed(f, T + 1499)).toBe(0)
    expect(stopsPassed(f, T + 1500)).toBe(1)
    expect(stopsPassed(f, T + 4500)).toBe(2)
  })

  it('agrees at every stop boundary, so a retake there does not jump (Review Focus 2)', () => {
    for (let i = 0; i < f.stops.length; i++) {
      const edge = T + (i + 0.5) * FLIGHT_STOP_MS
      expect(stopsPassed(f, edge - 1)).toBe(i)
      expect(stopsPassed(f, edge)).toBe(i + 1)
    }
  })

  it('clamps to 0 before the start and to the number of stops after them', () => {
    expect(stopsPassed(f, T - 3000)).toBe(0)
    expect(stopsPassed(f, T + 3 * FLIGHT_STOP_MS)).toBe(3)
    expect(stopsPassed(f, f.endsAt + 60_000)).toBe(3)
  })
})

describe('handoverAt', () => {
  it('is 20 s after the start for a pilot who has neither steered nor dropped', () => {
    const f = flying().flight!
    expect(handoverAt(f, null)).toBe(T + PILOT_START_IDLE_MS)
    // A steer from before this flight started belongs to an earlier one.
    expect(handoverAt(f, T - 1)).toBe(T + PILOT_START_IDLE_MS)
    // Once steered, 60 s after the last steer.
    expect(handoverAt(f, T + 1000)).toBe(T + 1000 + PILOT_IDLE_MS)
  })

  it('mid-flight is 60 s after the last steer or drop, whichever came later', () => {
    const f = drop(flying(), 0, T + 10_000).flight!
    expect(handoverAt(f, null)).toBe(T + 10_000 + PILOT_IDLE_MS)
    expect(handoverAt(f, T + 9000)).toBe(T + 10_000 + PILOT_IDLE_MS)
    expect(handoverAt(f, T + 30_000)).toBe(T + 30_000 + PILOT_IDLE_MS)
  })

  it('for a retaken flight (movedAt past startsAt) is 60 s after the retake, even at reached 0', () => {
    const f: Flight = { ...flying().flight!, movedAt: T + 40_000 }
    expect(handoverAt(f, null)).toBe(T + 40_000 + PILOT_IDLE_MS)
    expect(handoverAt(f, T + 5000)).toBe(T + 40_000 + PILOT_IDLE_MS)
  })

  it('is when autopilot takes over: never at handoverAt, always 1 ms later', () => {
    for (const [w, steer] of [[flying(), null], [flying(), T + 3000], [drop(flying(), 0, T + 10_000), T + 12_000]] as const) {
      const at = handoverAt(w.flight!, steer)
      expect(autopilot(w, at, steer)).toBeNull()
      expect(flightAfter(w, at + 1, steer).mode).toBe('auto')
    }
  })
})

describe('canTakeControl', () => {
  it('lets an online santa take an auto flight between its start and its last stop', () => {
    const w = withSanta(autoFlying())
    expect(w.flight).toMatchObject({ mode: 'auto', by: 'd1' })
    expect(canTakeControl(w, 'd3', T)).toBe(true)
    expect(canTakeControl(w, 'd3', T + 7499)).toBe(true)
  })

  it('refuses a santa flight, the countdown, the last half stop and the tail, and no flight at all', () => {
    expect(canTakeControl(flying(), 'd3', T + 1000)).toBe(false)
    const w = withSanta(autoFlying())
    expect(canTakeControl(w, 'd3', T - 1)).toBe(false)
    expect(canTakeControl(w, 'd3', T + 7500)).toBe(false)
    expect(canTakeControl(w, 'd3', T + 3 * FLIGHT_STOP_MS + 1000)).toBe(false)
    expect(canTakeControl(w, 'd3', w.flight!.endsAt)).toBe(false)
    expect(canTakeControl(withSanta(base()), 'd3', T)).toBe(false)
  })

  it('lets the device that pressed Take off fly only while no santa is online', () => {
    const alone = autoFlying()
    expect(canTakeControl(alone, 'd1', T + 1000)).toBe(true)
    // Nobody else: the letters phone did not press Take off.
    expect(canTakeControl(alone, 'd2', T + 1000)).toBe(false)
    expect(canTakeControl(withSanta(alone), 'd1', T + 1000)).toBe(false)
    expect(canTakeControl(withSanta(alone), 'd2', T + 1000)).toBe(false)
    // An offline santa neither flies nor stands in the elf's way.
    expect(canTakeControl(withSanta(alone, false), 'd3', T + 1000)).toBe(false)
    expect(canTakeControl(withSanta(alone, false), 'd1', T + 1000)).toBe(true)
  })

  it('refuses an unknown or offline device and an old flight with no presser', () => {
    const w = autoFlying()
    expect(canTakeControl(w, 'zz', T + 1000)).toBe(false)
    const off = disconnectDevice(w, 'd1', T)
    expect(canTakeControl(off, 'd1', T + 1000)).toBe(false)
    const old = withSanta(base())
    old.flight = { round: 1, startsAt: T, endsAt: T + flightMs(1), stops: ['MX'] }
    expect(canTakeControl(old, 'd3', T + 1000)).toBe(true)
    expect(canTakeControl(old, 'd1', T + 1000)).toBe(false)
  })
})

describe('a retake (Review Focus 3)', () => {
  it('retaken at reached 0, 40 s after startsAt, is not handed over again for 60 s', () => {
    const w = flying()
    w.flight = { ...w.flight!, movedAt: T + 40_000 }
    expect(autopilot(w, T + 40_000, null)).toBeNull()
    expect(autopilot(w, T + 40_000 + 59_000, null)).toBeNull()
    expect(autopilot(w, T + 40_000 + PILOT_IDLE_MS, null)).toBeNull()
    expect(flightAfter(w, T + 40_000 + PILOT_IDLE_MS + 1, null).mode).toBe('auto')
  })

  it('after the 20 s start rule handed it over: no start rule, no stale steer, the full 60 s', () => {
    const w = flying()
    const auto = ok(autopilot(w, T + 20_001, null)!).workshop
    expect(auto.flight).toMatchObject({ mode: 'auto', startsAt: T + 20_001 })
    const back = ok(applyCommand(auto, 'd3', { type: 'takeControl' }, T + 20_501)).workshop
    expect(back.flight).toMatchObject({ mode: 'santa', pilot: 'd3', reached: 0, startsAt: T + 20_001, movedAt: T + 20_501 })
    // 20 s after the new start, the start rule would have fired: it does not.
    expect(autopilot(back, T + 40_002, null)).toBeNull()
    expect(autopilot(back, T + 20_501 + PILOT_IDLE_MS, null)).toBeNull()
    expect(flightAfter(back, T + 20_501 + PILOT_IDLE_MS + 1, null).mode).toBe('auto')
  })

  it('after a 60 s idle handover: the steer of the first stint does not shorten the second', () => {
    const w = flying()
    const auto = ok(autopilot(w, T + 5000 + PILOT_IDLE_MS + 1, T + 5000)!).workshop
    const at = T + 70_000
    const back = ok(applyCommand(auto, 'd3', { type: 'takeControl' }, at)).workshop
    expect(back.flight!.reached).toBe(stopsPassed(auto.flight!, at))
    expect(autopilot(back, at + PILOT_IDLE_MS, T + 5000)).toBeNull()
    expect(flightAfter(back, at + PILOT_IDLE_MS + 1, T + 5000).mode).toBe('auto')
  })
})
