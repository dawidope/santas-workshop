/** What Tab may land on inside a dialog. */
export const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Tab inside a modal dialog. `count` controls can take focus, `index` is the one that has it (-1: the dialog
 * itself, or something outside it). Returns the index to focus instead of the browser's own choice (-1: the
 * dialog itself), or null when the browser's next stop is already inside.
 */
export function trapFocus(count: number, index: number, shift: boolean): number | null {
  if (count === 0) return -1
  if (shift) return index <= 0 ? count - 1 : null
  return index === -1 || index === count - 1 ? 0 : null
}
