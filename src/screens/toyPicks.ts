import type { ToyId } from '../../shared/types.ts'

/**
 * A tap on a toy: a picked toy comes out of the letter, a new one goes in while there is room.
 * `full` is true only when the toy did not fit; the picks are then returned as they were.
 * The picks know nothing of the group on show, so they stay when the child turns to another one.
 */
export function togglePick(picks: ToyId[], toy: ToyId, max: number): { picks: ToyId[]; full: boolean } {
  if (picks.includes(toy)) return { picks: picks.filter((id) => id !== toy), full: false }
  if (picks.length >= max) return { picks, full: true }
  return { picks: [...picks, toy], full: false }
}
