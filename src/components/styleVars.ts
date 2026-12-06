/**
 * Writes CSS variables, but only those whose value has changed since this writer last wrote them.
 * The flight draws sixty times a second and most values stand still for most of it (the sleigh hovers
 * over a stop, the gifts have landed); every write that is skipped is a style recalculation saved.
 */
export function varWriter(set: (name: string, value: string) => void): (name: string, value: string) => void {
  const last = new Map<string, string>()
  return (name, value) => {
    if (last.get(name) === value) return
    last.set(name, value)
    set(name, value)
  }
}
