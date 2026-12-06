import type { ReactNode } from 'react'
import { ART_ROOT, INK, OVERPRINT } from './defs.tsx'

const { blue: B, pink: P, yellow: Y, paper: PA, red: R, green: G, navy: N, tint: T, white: W } = INK

/** Box and ribbon inks for the gifts in the sleigh, in loading order. */
const GIFT_INKS: [string, string][] = [
  [Y, P],
  [W, B],
  [T, P],
  [Y, B],
  [W, P],
  [P, B],
]

/** A wrapped gift, 60 by 70 units. The ribbon is printed over the box. */
function GiftBox({ x, y, w, box, ribbon }: { x: number; y: number; w: number; box: string; ribbon: string }) {
  return (
    <svg x={x} y={y} width={w} height={(w * 70) / 60} viewBox="0 0 60 70" overflow="visible">
      <rect x="4" y="24" width="52" height="43" rx="5" fill={box} />
      <rect x="1" y="17" width="58" height="14" rx="4" fill={box} />
      <rect x="4" y="31" width="52" height="4" fill={N} opacity=".14" />
      <rect x="25" y="17" width="10" height="50" fill={ribbon} style={OVERPRINT} />
      <path d="M30 17C20 2 7 6 13 14C17 19 26 18 30 17C34 18 43 19 47 14C53 6 40 2 30 17Z" fill={ribbon} />
    </svg>
  )
}

const BAY_CENTRE = 232
const BAY_WIDTH = 240
const BAY_FLOOR = 157

function slotLayout(capacity: number) {
  const rows = capacity <= 4 ? 1 : capacity <= 10 ? 2 : Math.ceil(capacity / 6)
  const perRow = Math.ceil(capacity / rows)
  const pitch = Math.min(60, BAY_WIDTH / perRow)
  const w = pitch - 4
  const h = (w * 70) / 60
  const step = h * 0.88
  const slots = Array.from({ length: capacity }, (_, i) => {
    const row = Math.floor(i / perRow)
    const inRow = Math.min(perRow, capacity - row * perRow)
    const col = i % perRow
    return { x: BAY_CENTRE + (col - (inRow - 1) / 2) * pitch - w / 2, y: BAY_FLOOR - h - row * step }
  })
  return { slots, w, h, top: BAY_FLOOR - h - (rows - 1) * step }
}

/** Point on the cubic that the sleigh's trim follows, for the rivets. */
function onTrim(t: number): [number, number] {
  const u = 1 - t
  const f = (a: number, b: number, c: number, d: number) => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d
  return [f(62, 140, 350, 432), f(203, 217, 217, 188)]
}

const RIVETS = [0.1, 0.26, 0.42, 0.58, 0.74, 0.9].map(onTrim)

/** The sleigh from the side, nose to the right, with `capacity` places of which `gifts` are loaded. */
export function SleighArt({ gifts, capacity }: { gifts: number; capacity: number }) {
  const places = Math.max(0, Math.floor(capacity))
  const loaded = Math.min(places, Math.max(0, Math.floor(gifts)))
  const { slots, w, h, top } = slotLayout(places)
  const y0 = Math.min(8, Math.floor(top - 12))
  return (
    <svg viewBox={`0 ${y0} 500 ${302 - y0}`} aria-hidden="true" focusable="false" style={{ ...ART_ROOT, width: '100%', height: 'auto' }}>
      <ellipse cx="256" cy="293" rx="216" ry="7" fill="url(#sw-htA)" opacity=".45" />

      {slots.map((s, i) =>
        i < loaded ? (
          <GiftBox key={i} x={s.x} y={s.y} w={w} box={GIFT_INKS[i % GIFT_INKS.length][0]} ribbon={GIFT_INKS[i % GIFT_INKS.length][1]} />
        ) : (
          <rect
            key={i}
            x={s.x + 3}
            y={s.y + h * 0.22}
            width={w - 6}
            height={h * 0.62}
            rx="8"
            fill="none"
            stroke={W}
            strokeWidth="3.5"
            strokeDasharray="8 7"
            strokeLinecap="round"
          />
        ),
      )}

      {/* the two legs that carry the body */}
      <g fill="none" stroke={Y} strokeLinecap="round" strokeLinejoin="round">
        <path d="M128 282V230M338 282V230" strokeWidth="12" />
        <path d="M128 258Q152 256 162 232M338 258Q314 256 304 232" strokeWidth="7" />
      </g>

      {/* body: tall curled back, low bed for the gifts, curled dash */}
      <path
        d="M68 234C52 234 45 221 47 204C51 162 60 120 52 88C46 64 24 64 22 46C20 28 40 20 52 30C72 46 78 86 86 114C94 140 110 152 136 152L330 152C360 152 376 136 386 112C394 92 412 82 427 92C446 106 448 146 440 176C430 212 406 234 372 234Z"
        fill={P}
      />
      <path d="M62 203C140 217 350 217 432 188" fill="none" stroke={Y} strokeWidth="15" strokeLinecap="round" style={OVERPRINT} />
      {RIVETS.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="4" fill={W} />
      ))}
      <path d="M31 47C30 37 40 32 48 39" fill="none" stroke={B} strokeWidth="7" strokeLinecap="round" style={OVERPRINT} />
      <path d="M403 106C412 98 427 106 430 128" fill="none" stroke={B} strokeWidth="7" strokeLinecap="round" style={OVERPRINT} />
      <path d="M100 161C160 169 320 169 384 159" fill="none" stroke={B} strokeWidth="5" strokeLinecap="round" style={OVERPRINT} />
      {/* runner with the curled nose, in front of the body */}
      <path
        d="M42 264Q38 282 56 282H402C450 282 482 260 482 226C482 204 464 194 451 202C441 209 444 222 455 223"
        fill="none"
        stroke={Y}
        strokeWidth="12"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** A reindeer from the side, facing right. Yellow coat, pink antlers, navy nose. */
export function Reindeer({ size = 120 }: { size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" focusable="false" style={ART_ROOT}>
      <ellipse cx="50" cy="95" rx="36" ry="3.5" fill="url(#sw-htA)" opacity=".5" />
      <g fill="none" stroke={P} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" opacity=".75">
        <path d="M84 20C85 13 89 8 95 5M87 11L84 4" />
      </g>
      {/* far legs, printed darker */}
      <path d="M38 62L42 88M61 62L56 88" fill="none" stroke={R} strokeWidth="7.5" strokeLinecap="round" />
      <path d="M41.7 86L42.3 90M56.4 86L55.6 90" fill="none" stroke={N} strokeWidth="7.5" strokeLinecap="round" />
      <ellipse cx="18" cy="46" rx="5" ry="7" fill={PA} transform="rotate(-30 18 46)" />
      <path d="M29 60L25 88M69 60L73 88" fill="none" stroke={Y} strokeWidth="8.5" strokeLinecap="round" />
      <path d="M25.3 86L24.7 90M72.7 86L73.3 90" fill="none" stroke={N} strokeWidth="8.5" strokeLinecap="round" />
      <ellipse cx="48" cy="55" rx="29" ry="16" fill={Y} />
      <path d="M67 53Q74 43 78 30" fill="none" stroke={Y} strokeWidth="16" strokeLinecap="round" />
      <ellipse cx="70" cy="20" rx="8" ry="4" fill={Y} transform="rotate(28 70 20)" />
      <ellipse cx="69.5" cy="19.6" rx="4.4" ry="1.8" fill={P} transform="rotate(28 69.5 19.6)" style={OVERPRINT} />
      <ellipse cx="81" cy="27" rx="10.5" ry="9.5" fill={Y} />
      <ellipse cx="90" cy="30.5" rx="8" ry="6.4" fill={Y} />
      <circle cx="95.4" cy="28.6" r="3.4" fill={N} />
      <circle cx="83" cy="25" r="2.1" fill={N} />
      <path d="M88 34.5Q91 36 94 34.5" fill="none" stroke={N} strokeWidth="1.3" strokeLinecap="round" />
      <g fill="none" stroke={P} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M78 19C77 12 73 7 66 3M75.5 11L83 5M72 6.5L63 8" />
      </g>
      <path d="M69 37Q76 42 85 38" fill="none" stroke={B} strokeWidth="5" strokeLinecap="round" style={OVERPRINT} />
      <circle cx="77" cy="45" r="3.2" fill={P} />
      <path d="M55 40Q59 55 55 70" fill="none" stroke={B} strokeWidth="5" strokeLinecap="round" style={OVERPRINT} />
      <circle cx="36" cy="47" r="2.3" fill={PA} />
      <circle cx="44" cy="44.5" r="2.7" fill={PA} />
      <circle cx="30" cy="52" r="1.9" fill={PA} />
    </svg>
  )
}

/** The first one is the big star of the top-left sky. */
const STARS: [number, number, number][] = [
  [300, 60, 1.5],
  [372, 150, 0.9],
  [520, 196, 1.2],
  [64, 196, 1.1],
  [196, 168, 0.7],
  [528, 40, 0.8],
  [246, 236, 0.6],
  [700, 84, 1.1],
  [812, 170, 0.8],
  [640, 250, 0.7],
  [864, 48, 0.9],
]

const SNOWFLAKES: [number, number, number][] = [
  [150, 140, 3],
  [420, 230, 3],
  [330, 112, 2.5],
  [96, 262, 2.5],
  [500, 286, 3],
  [236, 130, 2],
  [548, 120, 2.5],
  [30, 150, 2.5],
  [668, 152, 2.5],
  [760, 240, 3],
  [836, 112, 2],
  [604, 60, 2.5],
  [724, 300, 2.5],
]

const TREES: [number, number, number][] = [
  [508, 392, 1.05],
  [538, 410, 0.7],
  [30, 388, 0.8],
  [846, 396, 0.9],
  [878, 410, 0.6],
]

/** Where the big star hangs when a wide title stands in the top-left corner: under it, not behind it. */
const STAR_UNDER_TITLE: [number, number, number] = [330, 116, 1.4]

/**
 * The TV backdrop: blue night, moon, stars, hills, firs and snow. Children are laid over it.
 * `titled`: the TV's title is printed over the top-left sky. "Biegun Północny" reaches right across the big
 * star there (and "North Pole" touches it), so the star moves down, clear of the title in both languages.
 */
export function NightSky({ children, titled }: { children?: ReactNode; titled?: boolean }) {
  const stars = titled ? [STAR_UNDER_TITLE, ...STARS.slice(1)] : STARS
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', background: B, isolation: 'isolate' }}>
      <svg
        viewBox="0 0 900 506"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
      >
        <rect width="900" height="506" fill={B} />
        <circle cx="452" cy="92" r="40" fill={W} />
        <circle cx="466" cy="80" r="34" fill={B} />
        <g fill={Y}>
          {stars.map(([x, y, s]) => (
            <use key={`${x}-${y}`} href="#sw-starp" transform={`translate(${x} ${y}) scale(${s})`} />
          ))}
        </g>
        <g fill={W}>
          {SNOWFLAKES.map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
          ))}
        </g>
        <path d="M0 392Q250 318 520 384T900 372V506H0Z" fill={N} opacity=".2" />
        <g fill={G}>
          {TREES.map(([x, y, s]) => (
            <use key={`${x}-${y}`} href="#sw-treep" transform={`translate(${x} ${y}) scale(${s})`} />
          ))}
        </g>
        <path d="M0 436Q170 410 340 430T660 424T900 438V506H0Z" fill={PA} />
        <path d="M0 470Q200 452 420 468T900 462V506H0Z" fill="url(#sw-htW)" opacity=".16" />
      </svg>
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>{children}</div>
    </div>
  )
}
