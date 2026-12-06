/**
 * Whether a pointer-down starts a long press: a finger, a pen tip or the left mouse button (all button 0).
 * The right and middle buttons, and a pen's side button, do other things. A second finger put down while
 * the first is still on the screen (`isPrimary: false`) does not start a hold of its own.
 */
export function isPrimaryPress(e: { button: number; pointerType?: string; isPrimary?: boolean }): boolean {
  return e.button === 0 && e.isPrimary !== false
}
