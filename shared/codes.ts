export const CODE_WORDS: string[] = [
  'PINE', 'STAR', 'SNOW', 'BELL', 'MINT', 'PLUM', 'HOLLY', 'FROST', 'COCOA', 'JOLLY', 'MERRY', 'CANDY',
  'GLOW', 'SLED', 'GIFT', 'BERRY', 'CAROL', 'TINSEL', 'CEDAR', 'FUDGE', 'MITTEN', 'SCARF', 'SPRUCE', 'CHEER',
]

const digit = (random: () => number) => 2 + Math.floor(random() * 8)

/** WORD-ddd: 24 words × 8³ = 12,288 codes. */
export function makeCode(random: () => number): string {
  const word = CODE_WORDS[Math.floor(random() * CODE_WORDS.length)]
  return `${word}-${digit(random)}${digit(random)}${digit(random)}`
}

/** Three digits, or two for the workshops opened before codes grew a digit, until they expire. */
export function normalizeCode(input: string): string | null {
  const m = /^([A-Z]+)[\s-]*([2-9]{2,3})$/.exec(input.trim().toUpperCase())
  if (!m || !CODE_WORDS.includes(m[1])) return null
  return `${m[1]}-${m[2]}`
}
