import { beforeEach, describe, expect, it } from 'vitest'
import type { Device, Flight } from '../shared/types.ts'
import { COUNTDOWN_MS } from '../shared/rules.ts'
import {
  canCollapse, claimLocalTakeoff, isLocalFlight, keptLocal, localFlightShown, localFlightView, MARK_TTL_MS, markLocalTakeoff, playedRound, resetLocalTakeoff, watchedRound,
} from './useLocalFlight.ts'
import type { Workshop } from '../shared/types.ts'

const flight = (round: number, startsAt = 1000): Flight => ({ round, startsAt, endsAt: startsAt + 8000, stops: ['home'] })
const device = (id: string, role: Device['role'], online = true): Device => ({ id, role, personId: null, online, lastSeen: 0 })

describe('isLocalFlight', () => {
  it('is false when nothing is flying', () => {
    expect(isLocalFlight(null, 1000, [device('a', 'elf')])).toBe(false)
  })

  it('is false when this device did not press Take off', () => {
    expect(isLocalFlight(flight(1), null, [device('a', 'elf')])).toBe(false)
  })

  it('is true for the device that started this flight when no board is there', () => {
    expect(isLocalFlight(flight(2, 5000), 5000, [device('a', 'elf'), device('b', 'letters')])).toBe(true)
  })

  it('is false for another flight', () => {
    expect(isLocalFlight(flight(3, 9000), 5000, [device('a', 'elf')])).toBe(false)
  })

  it('leaves the flight to an online board', () => {
    expect(isLocalFlight(flight(2), 1000, [device('a', 'elf'), device('tv', 'board')])).toBe(false)
  })

  it('ignores a board that is offline', () => {
    expect(isLocalFlight(flight(2), 1000, [device('a', 'santa'), device('tv', 'board', false)])).toBe(true)
  })

  it('is false on the device that steers the sleigh: it has the cockpit', () => {
    const piloted: Flight = { ...flight(2), mode: 'santa', pilot: 'a' }
    expect(isLocalFlight(piloted, 1000, [device('a', 'santa')], 'a')).toBe(false)
  })

  it('is true on the elf that pressed the button while a santa steers', () => {
    const piloted: Flight = { ...flight(2), mode: 'santa', pilot: 'a' }
    expect(isLocalFlight(piloted, 1000, [device('a', 'santa'), device('e', 'elf')], 'e')).toBe(true)
  })

  it('is true again once the autopilot has the flight', () => {
    const auto: Flight = { ...flight(2), mode: 'auto', pilot: null }
    expect(isLocalFlight(auto, 1000, [device('a', 'santa')], 'a')).toBe(true)
  })
})

describe('claimLocalTakeoff', () => {
  beforeEach(() => resetLocalTakeoff())

  it('claims the flight that answers this device\'s press', () => {
    markLocalTakeoff(2, 10_000)
    expect(claimLocalTakeoff(null)).toBeNull()
    expect(claimLocalTakeoff(flight(2, 13_000))).toBe(13_000)
    // Every later state of the same flight is still this device's.
    expect(claimLocalTakeoff(flight(2, 13_000))).toBe(13_000)
  })

  it('does not claim a flight of another round, or one set off before the press', () => {
    markLocalTakeoff(2, 10_000)
    expect(claimLocalTakeoff(flight(3, 13_000))).toBeNull()
    expect(claimLocalTakeoff(flight(2, 8_000))).toBeNull()
    expect(claimLocalTakeoff(flight(2, 9_500))).toBe(9_500)
  })

  it('New game, then a new round-1 flight from another screen, is not this device\'s', () => {
    markLocalTakeoff(1, 10_000)
    const mine = flight(1, 13_000)
    expect(isLocalFlight(mine, claimLocalTakeoff(mine), [device('a', 'elf')])).toBe(true)
    // New game: the rounds start over and someone else sends the sleigh off.
    const theirs = flight(1, 60_000)
    expect(isLocalFlight(theirs, claimLocalTakeoff(theirs), [device('a', 'elf')])).toBe(false)
  })

  it('uses the mark up: a press answered once never claims a later flight', () => {
    markLocalTakeoff(1, 10_000)
    expect(claimLocalTakeoff(flight(1, 13_000))).toBe(13_000)
    expect(claimLocalTakeoff(null)).toBe(13_000)
    expect(claimLocalTakeoff(flight(1, 70_000))).toBe(13_000)
  })

  it('forgets a press that no flight answered in time', () => {
    expect(MARK_TTL_MS).toBe(COUNTDOWN_MS + 5000)
    markLocalTakeoff(1, 10_000)
    expect(claimLocalTakeoff(null, 10_000 + MARK_TTL_MS)).toBeNull()
    // Still in time: the answer may take a moment.
    expect(claimLocalTakeoff(flight(1, 13_000), 10_000 + MARK_TTL_MS)).toBe(13_000)

    resetLocalTakeoff()
    markLocalTakeoff(1, 10_000)
    expect(claimLocalTakeoff(null, 10_000 + MARK_TTL_MS + 1)).toBeNull()
    // The press was dropped (say the server refused it), so someone else's later flight is not this device's.
    expect(claimLocalTakeoff(flight(1, 10_500), 10_000 + MARK_TTL_MS + 2)).toBeNull()
  })

  it('forgets the press when this device changes its role', () => {
    markLocalTakeoff(1, 10_000, 'elf')
    expect(claimLocalTakeoff(null, 10_100, 'elf')).toBeNull()
    expect(claimLocalTakeoff(null, 10_200, 'letters')).toBeNull()
    expect(claimLocalTakeoff(flight(1, 13_000), 10_300, 'elf')).toBeNull()
  })

  it('keeps the flight it has claimed through a change of role', () => {
    markLocalTakeoff(1, 10_000, 'santa')
    expect(claimLocalTakeoff(flight(1, 13_000), 10_100, 'santa')).toBe(13_000)
    expect(claimLocalTakeoff(flight(1, 13_000), 10_200, 'elf')).toBe(13_000)
  })
})

// A flight the santa `pilot` steers, `startsAt` 13 000, two stops: its safety fuse is far off.
const steered = (round: number, pilot: string, startsAt = 13_000): Flight =>
  ({ round, startsAt, endsAt: startsAt + 182_000, stops: ['MX', 'home'], mode: 'santa', pilot, reached: 0, movedAt: startsAt })
// The autopilot's takeover of it: the start is rewritten, the round stays.
const taken = (f: Flight, startsAt = 40_000): Flight => ({ ...f, mode: 'auto', pilot: null, startsAt, endsAt: startsAt + 8000 })

describe('watchedRound', () => {
  it('is the round of a flight another santa steers, kept after the takeover until the landing', () => {
    const f = steered(3, 'other')
    expect(watchedRound(null, f, 'me')).toBe(3)
    expect(watchedRound(3, taken(f), 'me')).toBe(3)
    expect(watchedRound(3, null, 'me')).toBeNull()
  })

  it('is never the pilot\'s own flight, a flight that flew on its own from the start, or another round', () => {
    expect(watchedRound(null, steered(3, 'me'), 'me')).toBeNull()
    expect(watchedRound(null, flight(3), 'me')).toBeNull()
    expect(watchedRound(null, taken(steered(3, 'other')), 'me')).toBeNull()
    expect(watchedRound(3, flight(4), 'me')).toBeNull()
  })
})

describe('the flight this device plays itself', () => {
  beforeEach(() => resetLocalTakeoff())

  it('playedRound keeps the round it started through the takeover, until it lands, another round flies or its fuse is past', () => {
    const f = steered(2, 'santa')
    const played = playedRound(null, f, true, 13_000)
    expect(played).toEqual({ round: 2, until: f.endsAt })
    expect(playedRound(played, taken(f), false, 40_000)).toBe(played)
    expect(playedRound(played, null, false, 40_000)).toBeNull()
    expect(playedRound(played, steered(3, 'santa'), false, 40_000)).toBeNull()
    // A stale round number never claims a flight from after its own could have landed (New game, the same round again).
    expect(playedRound(played, taken(f), false, f.endsAt + 1)).toBeNull()
    expect(playedRound(null, taken(f), false, 40_000)).toBeNull()
  })

  it('keptLocal needs the round played, a flight once steered, and no TV', () => {
    const t = taken(steered(2, 'santa'))
    const played = { round: 2, until: 1e9 }
    expect(keptLocal(t, played, [device('e', 'elf')])).toBe(true)
    expect(keptLocal(t, played, [device('e', 'elf'), device('tv', 'board')])).toBe(false)
    expect(keptLocal(flight(2), played, [device('e', 'elf')])).toBe(false)
    expect(keptLocal(t, null, [device('e', 'elf')])).toBe(false)
    expect(keptLocal(null, played, [device('e', 'elf')])).toBe(false)
  })

  it('an elf that started a santa flight with no TV keeps it after the takeover, even on a fresh mount', () => {
    const shop = (f: Flight | null): Workshop => ({ flight: f, devices: [device('e', 'elf'), device('santa', 'santa')] }) as unknown as Workshop
    markLocalTakeoff(2, 10_000, 'elf')
    const f = steered(2, 'santa')
    expect(localFlightShown(shop(f), 'e', 10_100)).toBe(true)
    // The takeover rewrites the start: the press no longer matches it, the round does. Nothing lives in a component.
    expect(localFlightShown(shop(taken(f)), 'e', 40_000)).toBe(true)
    expect(localFlightShown(shop(null), 'e', 48_000)).toBe(false)
    // New game, and someone else's santa flight of the same round taken over: not this device's.
    expect(localFlightShown(shop(taken(steered(2, 'santa', 60_000), 90_000)), 'e', 90_000)).toBe(false)
  })
})

describe('localFlightView', () => {
  const normal = { shown: true, pilot: false, landed: false, collapsed: false }

  it('is the full-screen overlay for a flight this device plays', () => {
    expect(localFlightView(normal)).toBe('overlay')
  })

  it('is the slim strip once "Back to the workshop" has collapsed it', () => {
    expect(localFlightView({ ...normal, collapsed: true })).toBe('strip')
  })

  it('is the cockpit when this device steers, collapsed or not, shown here or not', () => {
    expect(localFlightView({ ...normal, pilot: true })).toBe('cockpit')
    expect(localFlightView({ ...normal, pilot: true, collapsed: true })).toBe('cockpit')
    expect(localFlightView({ ...normal, pilot: true, shown: false })).toBe('cockpit')
    // However it became the pilot: "Fly it yourself!", or a santa that pressed Take off and then turned elf, on a
    // screen that never played the flight, has landed an earlier one, or sits beside a TV.
    expect(localFlightView({ shown: false, pilot: true, landed: true, collapsed: true })).toBe('cockpit')
  })

  it('never collapses on a santa phone: it has no workshop to go back to, and no "Back" button', () => {
    expect(canCollapse('santa')).toBe(false)
    expect(canCollapse('elf')).toBe(true)
    expect(canCollapse('letters')).toBe(true)
    expect(localFlightView({ ...normal, role: 'santa' })).toBe('overlay')
    expect(localFlightView({ ...normal, role: 'santa', collapsed: true })).toBe('overlay')
    expect(localFlightView({ ...normal, role: 'elf', collapsed: true })).toBe('strip')
  })

  it('is nothing for a flight that is not played here, or that has landed here', () => {
    expect(localFlightView({ ...normal, shown: false })).toBe('none')
    expect(localFlightView({ ...normal, shown: false, collapsed: true })).toBe('none')
    expect(localFlightView({ ...normal, landed: true })).toBe('none')
  })
})

describe('a lone elf that takes the reins', () => {
  beforeEach(() => resetLocalTakeoff())

  // An auto flight from the start (nobody is santa), then `takeControl`: the same start, a far safety fuse.
  const auto: Flight = { round: 2, startsAt: 13_000, endsAt: 27_000, stops: ['MX', 'JP', 'home'], mode: 'auto', pilot: null, by: 'e' }
  const mine: Flight = { ...auto, mode: 'santa', pilot: 'e', reached: 1, movedAt: 18_000, endsAt: 200_000 }

  it('playedRound follows the longer fuse of a flight this device steers', () => {
    const played = playedRound(null, auto, true, 13_000)
    expect(played).toEqual({ round: 2, until: 27_000 })
    expect(playedRound(played, mine, false, 18_000, true)).toEqual({ round: 2, until: 200_000 })
    // Not its round: steering someone else's flight claims nothing.
    expect(playedRound({ round: 1, until: 27_000 }, mine, false, 18_000, true)).toBeNull()
  })

  it('shows the flight again when the autopilot takes it back, long after the first fuse', () => {
    const shop = (f: Flight | null): Workshop => ({ flight: f, devices: [device('e', 'elf')] }) as unknown as Workshop
    markLocalTakeoff(2, 10_000, 'elf')
    expect(localFlightShown(shop(auto), 'e', 13_100)).toBe(true)
    // The pilot has the cockpit, not the overlay.
    expect(localFlightShown(shop(mine), 'e', 18_000)).toBe(false)
    expect(localFlightShown(shop(mine), 'e', 60_000)).toBe(false)
    expect(localFlightShown(shop(taken(mine, 80_000)), 'e', 80_000)).toBe(true)
  })
})

describe('an elf whose flight a santa takes over and loses again', () => {
  beforeEach(() => resetLocalTakeoff())

  // The elf took off with nobody as santa (auto, lands by 27 000). A santa joins and takes the reins: the same
  // start, a far fuse. A minute later the autopilot has it back, long past the first `endsAt`.
  const auto: Flight = { round: 2, startsAt: 13_000, endsAt: 27_000, stops: ['MX', 'JP', 'home'], mode: 'auto', pilot: null, by: 'e' }
  const santas: Flight = { ...auto, mode: 'santa', pilot: 's', reached: 1, movedAt: 18_000, endsAt: 200_000 }
  const back: Flight = { ...santas, mode: 'auto', pilot: null, startsAt: 76_000, endsAt: 90_000 }
  const shop = (f: Flight | null, ...more: Device[]): Workshop => ({ flight: f, devices: [device('e', 'elf'), device('s', 'santa'), ...more] }) as unknown as Workshop

  it('playedRound follows the fuse while the start still matches the press', () => {
    const played = playedRound(null, auto, true, 13_000)
    const flown = playedRound(played, santas, true, 18_000)
    expect(flown).toEqual({ round: 2, until: 200_000 })
    expect(playedRound(flown, back, false, 78_000)).toBe(flown)
    // Nothing changed: the same object, so no state churns.
    expect(playedRound(flown, santas, true, 19_000)).toBe(flown)
  })

  it('keeps the overlay through auto, santa and auto again, past the endsAt it took off with', () => {
    markLocalTakeoff(2, 10_000, 'elf')
    expect(localFlightShown(shop(auto), 'e', 13_100)).toBe(true)
    expect(localFlightShown(shop(santas), 'e', 18_000)).toBe(true)
    expect(localFlightShown(shop(santas), 'e', 75_000)).toBe(true)
    expect(localFlightShown(shop(back), 'e', 78_000)).toBe(true)
    expect(localFlightShown(shop(null), 'e', 91_000)).toBe(false)
  })

  it('never keeps a flight another device took off with', () => {
    expect(keptLocal(back, { round: 2, until: 1e9 }, [device('e', 'elf')], 'e')).toBe(true)
    expect(keptLocal(back, { round: 2, until: 1e9 }, [device('x', 'elf')], 'x')).toBe(false)
    // A flight stored without `by` (deploy #1) is judged by its round and fuse alone.
    expect(keptLocal({ ...back, by: undefined }, { round: 2, until: 1e9 }, [device('x', 'elf')], 'x')).toBe(true)
  })
})

describe('an elf whose flight a santa takes back a second time', () => {
  beforeEach(() => resetLocalTakeoff())

  // The elf presses Take off at 10 s: auto. A santa takes the reins at 14 s (fuse 286 s) and idles; the autopilot
  // has it at 74 s (a new start). The santa retakes at 75 s: the start no longer matches the press, the fuse is 347 s.
  const auto: Flight = { round: 2, startsAt: 13_000, endsAt: 27_000, stops: ['MX', 'JP', 'home'], mode: 'auto', pilot: null, by: 'e' }
  const first: Flight = { ...auto, mode: 'santa', pilot: 's', reached: 0, movedAt: 14_000, endsAt: 286_000 }
  const handed: Flight = { ...first, mode: 'auto', pilot: null, startsAt: 74_000, endsAt: 85_000 }
  const second: Flight = { ...handed, mode: 'santa', pilot: 's', reached: 0, movedAt: 75_000, endsAt: 347_000 }
  const shop = (f: Flight | null): Workshop => ({ flight: f, devices: [device('e', 'elf'), device('s', 'santa')] }) as unknown as Workshop

  it('playedRound follows the fuse of a flight this device took off with, whoever steers it', () => {
    const played = { round: 2, until: 286_000 }
    expect(playedRound(played, second, false, 75_000, false, 'e')).toEqual({ round: 2, until: 347_000 })
    // Someone else's flight, or one that does not say whose it is, moves nothing.
    expect(playedRound(played, second, false, 75_000, false, 'x')).toBe(played)
    expect(playedRound(played, { ...second, by: undefined }, false, 75_000, false, 'e')).toBe(played)
  })

  it('keeps the overlay through auto, santa, auto and santa again, past the first santa fuse', () => {
    markLocalTakeoff(2, 10_000, 'elf')
    expect(localFlightShown(shop(auto), 'e', 13_100)).toBe(true)
    expect(localFlightShown(shop(first), 'e', 14_000)).toBe(true)
    expect(localFlightShown(shop(handed), 'e', 74_000)).toBe(true)
    expect(localFlightShown(shop(second), 'e', 75_000)).toBe(true)
    expect(localFlightShown(shop(second), 'e', 290_000)).toBe(true)
    expect(localFlightShown(shop(null), 'e', 300_000)).toBe(false)
  })
})
