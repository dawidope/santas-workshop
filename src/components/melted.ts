import type { Key } from '../i18n/t.ts'

/**
 * Whether a workshop that has melted away was a demo: the screen is a demo frame, its device is one the demo
 * named (`demo-…`), or the last state it had said so (a phone that joined the demo by its code).
 */
export function fromDemo(o: { frame: boolean; deviceId: string; demo: boolean }): boolean {
  return o.frame || o.deviceId.startsWith('demo-') || o.demo
}

/** The words of the "melted away" screen: a family is offered a new workshop, a demo goes back to the demo. */
export function meltedCopy(demo: boolean): { title: Key; hint: Key; action: Key } {
  return demo
    ? { title: 'conn.demoGone', hint: 'conn.demoGone.hint', action: 'start.demo' }
    : { title: 'conn.notFound', hint: 'conn.notFound.hint', action: 'conn.openNew' }
}
