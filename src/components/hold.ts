/**
 * Whether a pointer-down starts a long press: a finger, a pen tip or the left mouse button (all button 0).
 * The right and middle buttons, and a pen's side button, do other things.
 */
export function isPrimaryPress(e: { button: number; pointerType?: string }): boolean {
  return e.button === 0
}
