import type { ReactNode } from 'react'
import type { ToyId } from '../../shared/types.ts'
import { ART_ROOT, INK, OVERPRINT } from './defs.tsx'

const { blue: B, pink: P, yellow: Y, paper: PA, red: R, green: G, navy: N, white: W } = INK
const DISPLAY = "'Bagel Fat One', sans-serif"

/** Blue wheel printed over whatever it rolls under, with a yellow hub. */
function Wheel({ cx, cy, r, hub }: { cx: number; cy: number; r: number; hub: number }) {
  return (
    <>
      <circle cx={cx} cy={cy} r={r} fill={B} style={OVERPRINT} />
      <circle cx={cx} cy={cy} r={hub} fill={Y} />
    </>
  )
}

export type ToyKind = ToyId | 'surprise'

// Partial until the 12 new illustrations land; Toy falls back to the surprise box.
const TOYS: Partial<Record<ToyKind, () => ReactNode>> & { surprise: () => ReactNode } = {
  car: () => (
    <>
      <path fill={R} d="M8 64Q8 50 22 48L33 46Q41 27 58 27L64 27Q78 27 85 46Q94 48 94 59L94 66Q94 71 89 71L13 71Q8 71 8 66Z" />
      <path fill={PA} d="M41 46Q46 34 56 33.5L56 46Z" />
      <path fill={PA} d="M61 33.5L65 33.5Q73 34 77.5 46L61 46Z" />
      <circle fill={Y} cx="89" cy="56" r="3.5" />
      <Wheel cx={29} cy={71} r={12} hub={4.5} />
      <Wheel cx={72} cy={71} r={12} hub={4.5} />
    </>
  ),

  teddy: () => (
    <>
      <circle fill={Y} cx="29" cy="22" r="11" />
      <circle fill={Y} cx="71" cy="22" r="11" />
      <circle fill={R} cx="29" cy="22" r="5" style={OVERPRINT} />
      <circle fill={R} cx="71" cy="22" r="5" style={OVERPRINT} />
      <ellipse fill={Y} cx="24" cy="64" rx="9" ry="14" transform="rotate(28 24 64)" />
      <ellipse fill={Y} cx="76" cy="64" rx="9" ry="14" transform="rotate(-28 76 64)" />
      <circle fill={Y} cx="36" cy="88" r="10" />
      <circle fill={Y} cx="64" cy="88" r="10" />
      <circle fill={R} cx="36" cy="89" r="4.5" style={OVERPRINT} />
      <circle fill={R} cx="64" cy="89" r="4.5" style={OVERPRINT} />
      <ellipse fill={Y} cx="50" cy="70" rx="21" ry="22" />
      <ellipse fill={PA} cx="50" cy="73" rx="11" ry="12" />
      <circle fill={Y} cx="50" cy="36" r="23" />
      <ellipse fill={PA} cx="50" cy="44" rx="10" ry="8" />
      <ellipse fill={N} cx="50" cy="40.5" rx="4" ry="3" />
      <circle fill={N} cx="41" cy="32" r="2.6" />
      <circle fill={N} cx="59" cy="32" r="2.6" />
      <path d="M50 43V47.5" stroke={N} strokeWidth="1.6" strokeLinecap="round" />
    </>
  ),

  ball: () => (
    <>
      <circle fill={Y} cx="50" cy="52" r="38" />
      <g clipPath="url(#sw-ballclip)">
        <path fill={R} d="M6 38Q50 18 94 38L94 62Q50 42 6 62Z" style={OVERPRINT} />
        <path fill={B} d="M6 76Q50 58 94 76L94 96L6 96Z" style={OVERPRINT} />
      </g>
      <circle fill={PA} cx="35" cy="29" r="5" />
    </>
  ),

  doll: () => (
    <>
      <circle fill={B} cx="29" cy="31" r="8" />
      <circle fill={B} cx="71" cy="31" r="8" />
      <circle fill={B} cx="50" cy="27" r="20" />
      <path d="M40 56L22 68M60 56L78 68" stroke={PA} strokeWidth="8" strokeLinecap="round" />
      <path d="M40 56L22 68M60 56L78 68" stroke={P} strokeOpacity=".36" strokeWidth="8" strokeLinecap="round" />
      <path d="M42 86V95M58 86V95" stroke={B} strokeWidth="8" strokeLinecap="round" />
      <path d="M50 42L75 85L25 85Z" fill={P} stroke={P} strokeWidth="7" strokeLinejoin="round" />
      <circle fill={PA} cx="50" cy="31" r="14" />
      <circle fill={P} fillOpacity=".36" cx="50" cy="31" r="14" />
      <circle fill={N} cx="45" cy="30.5" r="2" />
      <circle fill={N} cx="55" cy="30.5" r="2" />
      <path d="M45.5 36.5Q50 40.5 54.5 36.5" fill="none" stroke={N} strokeWidth="2" strokeLinecap="round" />
      <circle fill={Y} cx="50" cy="60" r="3.2" />
      <circle fill={Y} cx="50" cy="72" r="3.2" />
    </>
  ),

  blocks: () => (
    <>
      <rect fill={B} x="9" y="53" width="39" height="39" rx="6" />
      <rect fill={R} x="52" y="53" width="39" height="39" rx="6" />
      <rect fill={Y} x="30" y="11" width="39" height="39" rx="6" />
      <g fontFamily={DISPLAY} fontSize="27" textAnchor="middle">
        <text fill={N} x="49.5" y="40">A</text>
        <text fill={PA} x="28.5" y="82">B</text>
        <text fill={PA} x="71.5" y="82">C</text>
      </g>
    </>
  ),

  train: () => (
    <>
      <circle fill={PA} cx="33" cy="14" r="6" />
      <circle fill={P} fillOpacity=".36" cx="33" cy="14" r="6" />
      <circle fill={PA} cx="45" cy="8" r="4" />
      <circle fill={P} fillOpacity=".36" cx="45" cy="8" r="4" />
      <rect fill={Y} x="22" y="24" width="13" height="24" rx="2" />
      <rect fill={R} x="8" y="42" width="56" height="28" rx="9" />
      <rect fill={B} x="56" y="22" width="33" height="48" rx="5" />
      <rect fill={PA} x="63" y="31" width="19" height="16" rx="3" />
      <rect fill={Y} x="52" y="16" width="41" height="9" rx="4.5" />
      <Wheel cx={24} cy={76} r={11} hub={4} />
      <Wheel cx={49} cy={76} r={11} hub={4} />
      <Wheel cx={76} cy={74} r={13} hub={5} />
    </>
  ),

  dino: () => (
    <>
      <path fill={Y} stroke={Y} strokeWidth="3" strokeLinejoin="round" d="M33 46L36 35L42 45ZM43 45L49 33L55 43ZM56 43L63 33L68 44ZM69 46L77 39L79 50Z" />
      <path fill={G} d="M70 49Q90 46 98 67Q84 61 73 73Z" />
      <rect fill={G} x="37" y="64" width="12" height="27" rx="6" />
      <rect fill={G} x="63" y="64" width="12" height="27" rx="6" />
      <ellipse fill={G} cx="56" cy="60" rx="26" ry="17" />
      <path d="M41 57Q30 46 27 27" fill="none" stroke={G} strokeWidth="14" strokeLinecap="round" />
      <ellipse fill={G} cx="22" cy="22" rx="15" ry="11" />
      <circle fill={Y} cx="52" cy="57" r="4" />
      <circle fill={Y} cx="63" cy="64" r="3" />
      <circle fill={Y} cx="68" cy="54" r="2.6" />
      <path d="M38 88H48M64 88H74" stroke={Y} strokeWidth="3" strokeLinecap="round" />
      <circle fill={PA} cx="21" cy="19" r="4.2" />
      <circle fill={N} cx="20" cy="19.5" r="2.1" />
      <path d="M10 26Q15 30 21 28" fill="none" stroke={PA} strokeWidth="1.8" strokeLinecap="round" />
      <circle fill={P} cx="29" cy="26" r="2.6" />
    </>
  ),

  plane: () => (
    <>
      <path fill={B} d="M47 39L61 38L59 22Q58 17 53 18L49 19Q46 20 46 24Z" />
      <path fill={P} d="M15 45L10 22Q9 17 14 18L21 20Q24 21 26 24L34 41Z" />
      <path d="M12 27L26 31" stroke={Y} strokeWidth="4.5" strokeLinecap="round" style={OVERPRINT} />
      <path fill={P} d="M9 50Q9 40 24 39L68 36Q91 36 91 51Q91 64 70 64L28 62Q9 60 9 50Z" />
      <ellipse fill={B} cx="18" cy="48" rx="12" ry="4.5" style={OVERPRINT} />
      <path fill={PA} d="M63 40.5L73 40.5Q81 41 83.5 48.5L63 48.5Z" />
      <circle fill={PA} cx="38" cy="47.5" r="3.6" />
      <circle fill={PA} cx="50" cy="47" r="3.6" />
      <path fill={B} d="M41 54L65 54Q68 54 67 57L56 88Q54 93 48 91L38 87Q34 85 36 81Z" style={OVERPRINT} />
      <path d="M71 64L73 72" stroke={N} strokeWidth="3" strokeLinecap="round" />
      <Wheel cx={74} cy={76} r={6} hub={2.2} />
      <rect fill={Y} x="90" y="27" width="6" height="48" rx="3" />
      <circle fill={N} cx="93" cy="51" r="3.4" />
    </>
  ),

  robot: () => (
    <>
      <path d="M50 15V8" stroke={N} strokeWidth="3" strokeLinecap="round" />
      <circle fill={Y} cx="50" cy="7" r="4.5" />
      <rect fill={Y} x="21" y="23" width="9" height="12" rx="3" />
      <rect fill={Y} x="70" y="23" width="9" height="12" rx="3" />
      <rect fill={B} x="27" y="14" width="46" height="31" rx="9" />
      <circle fill={PA} cx="40" cy="27" r="6.5" />
      <circle fill={PA} cx="60" cy="27" r="6.5" />
      <circle fill={N} cx="40" cy="27.5" r="2.8" />
      <circle fill={N} cx="60" cy="27.5" r="2.8" />
      <rect fill={PA} x="41" y="36.5" width="18" height="4" rx="2" />
      <rect fill={N} x="44" y="44" width="12" height="6" />
      <path d="M27 55L13 68M73 55L87 68" stroke={B} strokeWidth="8" strokeLinecap="round" />
      <circle fill={Y} cx="12" cy="70" r="6" />
      <circle fill={Y} cx="88" cy="70" r="6" />
      <rect fill={B} x="34" y="76" width="11" height="15" />
      <rect fill={B} x="55" y="76" width="11" height="15" />
      <rect fill={Y} x="29" y="88" width="19" height="8" rx="4" />
      <rect fill={Y} x="52" y="88" width="19" height="8" rx="4" />
      <rect fill={P} x="25" y="48" width="50" height="33" rx="9" />
      <rect fill={PA} x="33" y="55" width="34" height="14" rx="5" />
      <circle fill={Y} cx="40" cy="62" r="3.3" />
      <circle fill={B} cx="50" cy="62" r="3.3" />
      <circle fill={R} cx="60" cy="62" r="3.3" />
      <path d="M36 75H64" stroke={Y} strokeWidth="3" strokeLinecap="round" style={OVERPRINT} />
    </>
  ),

  book: () => (
    <g transform="rotate(-7 50 52)">
      <rect fill={N} x="23" y="16" width="62" height="76" rx="6" />
      <rect fill={PA} x="25" y="19" width="56" height="68" rx="3" />
      <path d="M78 24V83M74.5 24V83" stroke={N} strokeOpacity=".35" strokeWidth="1.2" />
      <path fill={P} d="M58 80H70V99L64 93L58 99Z" />
      <rect fill={B} x="15" y="10" width="62" height="76" rx="6" />
      <path fill={P} d="M21 10H29V86H21Q15 86 15 80V16Q15 10 21 10Z" style={OVERPRINT} />
      <use href="#sw-starp" fill={Y} transform="translate(53 40) scale(2.5)" />
      <rect fill={PA} x="38" y="65" width="30" height="5" rx="2.5" />
      <rect fill={PA} x="43" y="74" width="20" height="5" rx="2.5" />
    </g>
  ),

  puzzle: () => (
    <>
      <path fill={Y} d="M50 50H88V82Q88 88 82 88H50Z" />
      <circle fill={Y} cx="70" cy="46" r="7.5" />
      <path fill={P} d="M12 50H50V88H18Q12 88 12 82Z" />
      <circle fill={P} cx="54" cy="70" r="7.5" />
      <path fill={B} d="M18 12H50V50H12V18Q12 12 18 12Z" />
      <circle fill={B} cx="54" cy="30" r="7.5" />
      <circle fill={B} cx="30" cy="54" r="7.5" />
      <g transform="translate(9 -7) rotate(13 70 30)">
        <path fill={R} d="M52 12H82Q88 12 88 18V48H78A8 8 0 1 0 62 48H52V38A8 8 0 1 0 52 22Z" />
      </g>
    </>
  ),

  drum: () => (
    <>
      <path fill={P} d="M14 38V72Q14 87 50 87Q86 87 86 72V38Z" />
      <path d="M17 50L29 80L41 53L53 83L65 53L76 80L84 50" fill="none" stroke={Y} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M14 70Q14 86 50 86Q86 86 86 70" fill="none" stroke={B} strokeWidth="8" style={OVERPRINT} />
      <ellipse fill={B} cx="50" cy="38" rx="36.5" ry="14" />
      <ellipse fill={PA} cx="50" cy="37" rx="30" ry="9.5" />
      <path d="M15 5L43 33" stroke={N} strokeWidth="5" strokeLinecap="round" />
      <path d="M88 8L61 35" stroke={N} strokeWidth="5" strokeLinecap="round" />
      <circle fill={Y} cx="44" cy="34" r="6" />
      <circle fill={Y} cx="60" cy="36" r="6" />
    </>
  ),

  surprise: () => (
    <>
      <rect fill={B} x="15" y="40" width="70" height="54" rx="7" />
      <path fill={Y} d="M50 26C36 6 18 12 26 22C31 28 44 27 50 26C56 27 69 28 74 22C82 12 64 6 50 26Z" />
      <rect fill={P} x="9" y="26" width="82" height="19" rx="6" />
      <rect fill={B} x="15" y="40" width="70" height="5" style={OVERPRINT} />
      <path d="M39 59Q39 49 50 49Q61 49 61 58Q61 64 54 67Q50 69 50 74" fill="none" stroke={W} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <circle fill={W} cx="50" cy="85" r="4.6" />
    </>
  ),
}

export const TOY_KINDS = Object.keys(TOYS) as ToyKind[]

export function Toy({ id, size = 100 }: { id: ToyKind; size?: number }) {
  const draw = TOYS[id] ?? TOYS.surprise
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" focusable="false" style={ART_ROOT}>
      {draw()}
    </svg>
  )
}
