import { activeElf } from '../../shared/reducer.ts'
import type { Letter, Workshop } from '../../shared/types.ts'

const held = (l: Letter) => l.status === 'packing' || l.status === 'ready'
const oldestFirst = (a: Letter, b: Letter) => a.createdAt - b.createdAt || a.id.localeCompare(b.id, undefined, { numeric: true })
/** The family's own letters come before the world's, so a child at home never waits behind far-away kids. */
const familyFirst = (a: Letter, b: Letter) => Number(a.from.kind !== 'person') - Number(b.from.kind !== 'person') || oldestFirst(a, b)

/** The letters on the elf's desk: the one in this elf's hands, those free to open, those another elf has. */
export function desk(w: Workshop, deviceId: string) {
  const open = w.letters.filter((l) => l.status === 'written' || held(l)).sort(oldestFirst)
  const mine = open.find((l) => held(l) && l.elfDeviceId === deviceId) ?? null
  const others = open.filter((l) => held(l) && l.elfDeviceId !== deviceId && activeElf(w, l.elfDeviceId))
  // A letter whose elf has left the workshop, mid-packing or all packed, can be picked up again.
  const free = open
    .filter((l) => l.status === 'written' || (held(l) && l.elfDeviceId !== deviceId && !activeElf(w, l.elfDeviceId)))
    .sort(familyFirst)
  return { mine, free, others }
}
