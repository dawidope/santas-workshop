import type { ReactNode } from 'react'
import { INK } from './defs.tsx'

// Flags are the one place with true colours, kept matte so they sit next to the three inks.
const WHITE = '#FBFBF8'
const RED = '#D0233A'
const BLUE = '#27479B'
const DEEP = '#1F3A7A'
const GREEN = '#0B7A4B'
const GOLD = '#F2C230'
const BLACK = '#22222A'

/** Five-point star path centred on (cx, cy) with outer radius r. */
function star(cx: number, cy: number, r: number, turn = 0): string {
  const pts: string[] = []
  for (let i = 0; i < 10; i++) {
    const a = ((-90 + turn + i * 36) * Math.PI) / 180
    const rr = i % 2 === 0 ? r : r * 0.4
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)} ${(cy + rr * Math.sin(a)).toFixed(2)}`)
  }
  return `M${pts.join('L')}Z`
}

const band3v = (a: string, b: string, c: string) => (
  <>
    <rect width="10" height="20" fill={a} />
    <rect x="10" width="10" height="20" fill={b} />
    <rect x="20" width="10" height="20" fill={c} />
  </>
)

const band3h = (a: string, b: string, c: string) => (
  <>
    <rect width="30" height="6.67" fill={a} />
    <rect y="6.67" width="30" height="6.67" fill={b} />
    <rect y="13.33" width="30" height="6.67" fill={c} />
  </>
)

const nordic = (field: string, cross: string, inner?: string) => (
  <>
    <rect width="30" height="20" fill={field} />
    <path d="M10.5 0V20M0 10H30" stroke={cross} strokeWidth={inner ? 5.6 : 4.6} />
    {inner && <path d="M10.5 0V20M0 10H30" stroke={inner} strokeWidth="2.6" />}
  </>
)

const TRIGRAM = [-3.3, 0, 3.3]

const FLAGS: Record<string, () => ReactNode> = {
  MX: () => (
    <>
      {band3v(GREEN, WHITE, RED)}
      <circle cx="15" cy="10" r="2.7" fill="#9A6B3A" />
    </>
  ),
  JP: () => (
    <>
      <rect width="30" height="20" fill={WHITE} />
      <circle cx="15" cy="10" r="6" fill="#C8102E" />
    </>
  ),
  DE: () => band3h(BLACK, RED, GOLD),
  NO: () => nordic('#C8283A', WHITE, DEEP),
  NZ: () => (
    <>
      <rect width="30" height="20" fill={DEEP} />
      <svg x="0" y="0" width="14" height="9.4" viewBox="0 0 14 9.4" preserveAspectRatio="none">
        <path d="M0 0L14 9.4M14 0L0 9.4" stroke={WHITE} strokeWidth="2.2" />
        <path d="M0 0L14 9.4M14 0L0 9.4" stroke={RED} strokeWidth=".8" />
        <path d="M7 0V9.4M0 4.7H14" stroke={WHITE} strokeWidth="3.4" />
        <path d="M7 0V9.4M0 4.7H14" stroke={RED} strokeWidth="1.8" />
      </svg>
      <g fill={RED} stroke={WHITE} strokeWidth=".7" strokeLinejoin="round">
        <path d={star(22.5, 4.4, 2)} />
        <path d={star(26.3, 8.6, 1.8)} />
        <path d={star(19.4, 10, 2)} />
        <path d={star(22.8, 15.6, 2.3)} />
      </g>
    </>
  ),
  BR: () => (
    <>
      <rect width="30" height="20" fill="#1E9A52" />
      <path d="M15 2.4L27.4 10L15 17.6L2.6 10Z" fill={GOLD} />
      <circle cx="15" cy="10" r="4.7" fill={BLUE} />
      <path d="M10.6 8.7Q15.4 7.6 19.6 11" fill="none" stroke={WHITE} strokeWidth="1.3" />
    </>
  ),
  FR: () => band3v(BLUE, WHITE, RED),
  IT: () => band3v('#1E9A52', WHITE, RED),
  PH: () => (
    <>
      <rect width="30" height="10" fill={BLUE} />
      <rect y="10" width="30" height="10" fill={RED} />
      <path d="M0 0L15 10L0 20Z" fill={WHITE} />
      <circle cx="5.2" cy="10" r="2.3" fill={GOLD} />
      <g stroke={GOLD} strokeWidth=".8" strokeLinecap="round">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <path key={a} d="M5.2 6.2V7" transform={`rotate(${a} 5.2 10)`} />
        ))}
      </g>
      <g fill={GOLD}>
        <path d={star(1.7, 3.1, 1.1)} />
        <path d={star(1.7, 16.9, 1.1)} />
        <path d={star(11.4, 10, 1.1, 90)} />
      </g>
    </>
  ),
  KE: () => (
    <>
      <rect width="30" height="20" fill={WHITE} />
      <rect width="30" height="5.8" fill={BLACK} />
      <rect y="6.9" width="30" height="6.2" fill="#B8232F" />
      <rect y="14.2" width="30" height="5.8" fill="#1E7A45" />
      <path d="M10.6 3.2L19.4 16.8M19.4 3.2L10.6 16.8" stroke={WHITE} strokeWidth="1" strokeLinecap="round" />
      <path d="M15 3.2C18.6 6 18.6 14 15 16.8C11.4 14 11.4 6 15 3.2Z" fill="#B8232F" stroke={BLACK} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M15 5.4V14.6" stroke={WHITE} strokeWidth="1.1" strokeLinecap="round" />
      <circle cx="15" cy="10" r="1.1" fill={WHITE} />
    </>
  ),
  US: () => (
    <>
      <rect width="30" height="20" fill={WHITE} />
      {[0, 2, 4, 6].map((i) => (
        <rect key={i} y={(i * 20) / 7} width="30" height={20 / 7 + 0.02} fill="#C4283C" />
      ))}
      <rect width="13.5" height={(4 * 20) / 7} fill={DEEP} />
      <g fill={WHITE}>
        {[2.3, 5.75, 9.2].map((y, row) =>
          (row === 1 ? [3.9, 6.75, 9.6] : [2.4, 5.3, 8.2, 11.1]).map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r=".95" />),
        )}
      </g>
    </>
  ),
  IN: () => (
    <>
      {band3h('#F29A38', WHITE, '#1E8A45')}
      <circle cx="15" cy="10" r="2.5" fill="none" stroke={DEEP} strokeWidth=".8" />
      <g stroke={DEEP} strokeWidth=".45">
        {[0, 30, 60, 90, 120, 150].map((a) => (
          <path key={a} d="M12.5 10H17.5" transform={`rotate(${a} 15 10)`} />
        ))}
      </g>
    </>
  ),
  KR: () => (
    <>
      <rect width="30" height="20" fill={WHITE} />
      <g transform="rotate(34 15 10)">
        <path d="M10.2 10A4.8 4.8 0 0 1 19.8 10Z" fill="#CD2E3A" />
        <path d="M10.2 10A4.8 4.8 0 0 0 19.8 10Z" fill="#27479B" />
        <circle cx="12.6" cy="10" r="2.4" fill="#CD2E3A" />
        <circle cx="17.4" cy="10" r="2.4" fill="#27479B" />
      </g>
      {[
        [6.2, 4.1, -56],
        [23.8, 4.1, 56],
        [6.2, 15.9, 56],
        [23.8, 15.9, -56],
      ].map(([x, y, a]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${a})`} stroke={BLACK} strokeWidth="1">
          {TRIGRAM.map((dx) => (
            <path key={dx} d={`M${dx} -2.4V2.4`} />
          ))}
        </g>
      ))}
    </>
  ),
  FI: () => nordic(WHITE, '#1F4FA0'),
  NL: () => band3h('#C8283A', WHITE, BLUE),
  CN: () => (
    <>
      <rect width="30" height="20" fill="#D8262C" />
      <g fill={GOLD}>
        <path d={star(6, 6, 3.6)} />
        <path d={star(11.4, 2.4, 1.2, 20)} />
        <path d={star(13.6, 4.9, 1.2, 40)} />
        <path d={star(13.6, 8.3, 1.2, 0)} />
        <path d={star(11.4, 10.7, 1.2, 20)} />
      </g>
    </>
  ),
  home: () => (
    <>
      <rect width="30" height="20" fill={INK.pink} />
      <path d="M15 3.5L24 11H21.5V17H8.5V11H6Z" fill={WHITE} />
      <rect x="13" y="12" width="4" height="5" fill={INK.pink} />
    </>
  ),
}

/** A country with no flag drawn here: a plain globe in the inks, so a far-away workshop never reads as "home". */
const SOMEWHERE = () => (
  <>
    <rect width="30" height="20" fill={INK.tint} />
    <circle cx="15" cy="10" r="7.4" fill={INK.blue} />
    <g fill="none" stroke={INK.white} strokeWidth=".9">
      <ellipse cx="15" cy="10" rx="3.3" ry="7.4" />
      <path d="M15 2.6V17.4M7.6 10H22.4M8.7 6.2H21.3M8.7 13.8H21.3" />
    </g>
  </>
)

/** Every country code that has its own flag; any other country draws a globe, and 'home' the pink house. */
export const FLAG_CODES = Object.keys(FLAGS).filter((c) => c !== 'home')

export function Flag({ country, width = 54 }: { country: string | 'home'; width?: number }) {
  const draw = FLAGS[country] ?? FLAGS[country.toUpperCase()] ?? SOMEWHERE
  const height = Math.round((width * 2) / 3)
  return (
    <svg
      viewBox="0 0 30 20"
      width={width}
      height={height}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      style={{
        display: 'block',
        flex: 'none',
        borderRadius: Math.max(3, Math.round(width * 0.13)),
        boxShadow: `0 0 0 2px ${INK.navy}`,
        overflow: 'hidden',
      }}
    >
      {draw()}
    </svg>
  )
}
