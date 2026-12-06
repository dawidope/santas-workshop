/** The most thank-yous the TV keeps waiting. A busy evening sends more than it can say while they are still news. */
export const THANKS_MAX = 3
/** After a bubble, how long the corner belongs to the full-sleigh call or the elf banner before the next bubble. */
export const REST_MS = 5000
/** With more than this many still waiting, the board does not rest between bubbles. */
const REST_UP_TO = 2

/**
 * The thank-you queue, oldest first, cut back to `THANKS_MAX`: the newest stay, the stale ones go.
 * A bubble that is on the screen right now (`showing`: the head of the queue) is allowed to finish.
 */
export function capThanks<T>(queue: T[], showing: boolean): T[] {
  if (queue.length <= THANKS_MAX) return queue
  return showing ? [queue[0], ...queue.slice(-(THANKS_MAX - 1))] : queue.slice(-THANKS_MAX)
}

/**
 * How long the board rests after a bubble. Only a banner that wants the corner (`banner`) gets a rest, and not
 * when `queued` thank-yous are piling up behind: then each would be stale by the time it is said.
 */
export function restMs(banner: boolean, queued: number): number {
  return banner && queued <= REST_UP_TO ? REST_MS : 0
}

/**
 * Whether "Swap roles!" is on the screen. `swap` counts the landings (negative once that landing's nudge has
 * been shown). A full sleigh puts "Take off!" in its place, so the nudge waits, and its clock with it.
 */
export function swapVisible(swap: number, landed: boolean, full: boolean): boolean {
  return swap > 0 && landed && !full
}
