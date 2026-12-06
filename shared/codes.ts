export const CODE_WORDS: string[] = [
  'PINE', 'STAR', 'SNOW', 'BELL', 'MINT', 'PLUM', 'HOLLY', 'FROST', 'COCOA', 'JOLLY', 'MERRY', 'CANDY',
  'GLOW', 'SLED', 'GIFT', 'BERRY', 'CAROL', 'TINSEL', 'CEDAR', 'FUDGE', 'MITTEN', 'SCARF', 'SPRUCE', 'CHEER',
]

/** An index below `n` from `random()`, which may give exactly 1 (some generators do), not only [0, 1). */
const pick = (random: () => number, n: number) => Math.min(n - 1, Math.floor(random() * n))
const digit = (random: () => number) => 2 + pick(random, 8)

/** WORD-ddd: 24 words × 8³ = 12,288 codes. */
export function makeCode(random: () => number): string {
  const word = CODE_WORDS[pick(random, CODE_WORDS.length)]
  return `${word}-${digit(random)}${digit(random)}${digit(random)}`
}

/** Three digits, or two for the workshops opened before codes grew a digit, until they expire. */
export function normalizeCode(input: string): string | null {
  const m = /^([A-Z]+)[\s-]*([2-9]{2,3})$/.exec(input.trim().toUpperCase())
  if (!m || !CODE_WORDS.includes(m[1])) return null
  return `${m[1]}-${m[2]}`
}
