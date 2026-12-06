/** The id of a letter that was not there when the child pressed "Send to Santa" (`before`), or null. */
export function newLetter(mine: { id: string }[], before: ReadonlySet<string>): string | null {
  return mine.find((l) => !before.has(l.id))?.id ?? null
}

/**
 * After "Your letter didn't go. Try again!" the letter can still land, just late. Then it is this child's letter
 * after all: the screen must follow it instead of offering to send the same toys a second time.
 * While the envelope is flying (`fly`) the envelope itself waits for the letter, so that is not "late".
 */
export function lateLetter(
  at: { mode: 'write' | 'fly' | 'track'; unconfirmed: boolean },
  mine: { id: string }[],
  before: ReadonlySet<string>,
): boolean {
  return at.unconfirmed && at.mode !== 'fly' && newLetter(mine, before) !== null
}
