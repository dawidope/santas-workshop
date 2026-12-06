/**
 * Whether a pointer-down starts a long press: a finger, a pen tip or the left mouse button (all button 0).
 * The right and middle buttons, and a pen's side button, do other things. A second finger put down while
 * the first is still on the screen (`isPrimary: false`) does not start a hold of its own.
 */
export function isPrimaryPress(e: { button: number; pointerType?: string; isPrimary?: boolean }): boolean {
  return e.button === 0 && e.isPrimary !== false
}

/** How long the settings sheet ignores taps after it opens. */
export const SETTINGS_ARM_MS = 500

/**
 * The settings sheet opens under a finger that is still holding the gear. When that finger lifts, the browser sends
 * a click to whatever is under it now: the sheet's backdrop, which would close the sheet at once. So the sheet takes
 * no taps until it has been open this long. After that a tap on the backdrop closes it as before.
 */
export function sheetArmed(openedAt: number, now: number): boolean {
  return now - openedAt >= SETTINGS_ARM_MS
}

/**
 * Whether a click on the sheet counts. Only a finger or a pen can leave a stray click behind: a mouse click
 * (`'mouse'`) and a click made with the keyboard (`''`) always count. A click with no pointer type at all (an old
 * browser) is treated like a finger.
 */
export function sheetTapCloses(openedAt: number, now: number, pointerType: string | undefined): boolean {
  return pointerType === 'mouse' || pointerType === '' || sheetArmed(openedAt, now)
}

let gearDown = false

/** The gear says whether a finger (or the mouse button) is on it; the sheet it opens asks. */
export function setGearHeld(down: boolean): void {
  gearDown = down
}
export function gearHeld(): boolean {
  return gearDown
}
