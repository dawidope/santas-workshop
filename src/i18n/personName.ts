import type { Key } from './t.ts'

/** The demo's own player, made with every demo workshop (shared/reducer.ts). */
const DEMO_YOU = 'p_demoyou'

/** Whether this person is the demo's own player: a sentence about them speaks to "you". */
export function isDemoYou(p: { id: string }): boolean {
  return p.id === DEMO_YOU
}

/**
 * The name to show for a person. The demo's player is "You" in the screen's language, whatever the workshop saved
 * when it was made; everyone else is the name they typed.
 */
export function personName(p: { id: string; name: string }, t: (k: Key) => string): string {
  return isDemoYou(p) ? t('demo.you') : p.name
}
