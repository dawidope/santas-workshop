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

/** A game pawn standing with its head at x,y. */
function Pawn({ x, y, fill }: { x: number; y: number; fill: string }) {
  return (
    <>
      <path fill={fill} stroke={fill} strokeWidth="4" strokeLinejoin="round" d={`M${x} ${y + 4}L${x + 7} ${y + 24}H${x - 7}Z`} />
      <rect fill={fill} x={x - 11} y={y + 22} width="22" height="8" rx="4" />
      <circle fill={fill} cx={x} cy={y} r="7.5" />
    </>
  )
}

/** One upright crayon: pointed tip, paper wrapper with a label in its own ink. */
function Crayon({ fill, transform }: { fill: string; transform: string }) {
  return (
    <g transform={transform}>
      <path fill={fill} stroke={fill} strokeWidth="3" strokeLinejoin="round" d="M45 22L50 9L55 22Z" />
      <rect fill={fill} x="40" y="21" width="20" height="71" rx="4" />
      <rect fill={PA} x="40" y="37" width="20" height="40" />
      <ellipse fill={fill} cx="50" cy="57" rx="5" ry="10" />
    </g>
  )
}

/** The track of a board game: four spots a side around the edge of the board. */
const BOARD_AT = [18, 32.7, 47.3, 62]
const BOARD_DOTS = BOARD_AT.flatMap((x, i) =>
  BOARD_AT.flatMap((dy, j): [number, number][] => (i % 3 === 0 || j % 3 === 0 ? [[x, dy + 20]] : [])),
)

// Total on purpose: a new ToyId does not compile until it has a drawing.
const TOYS: Record<ToyKind, () => ReactNode> = {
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

  rocket: () => (
    <g transform="rotate(14 50 50)">
      <path fill={Y} d="M38 72Q35 88 50 99Q65 88 62 72Z" />
      <path fill={R} d="M44 72Q43 82 50 89Q57 82 56 72Z" />
      <path fill={B} d="M33 50Q16 59 16 81L36 72Z" />
      <path fill={B} d="M67 50Q84 59 84 81L64 72Z" />
      <path fill={P} d="M50 3Q72 24 68 62L66 74H34L32 62Q28 24 50 3Z" />
      <path fill={B} d="M50 3Q61 13.5 65.5 28H34.5Q39 13.5 50 3Z" style={OVERPRINT} />
      <circle fill={B} cx="50" cy="46" r="11.5" />
      <circle fill={PA} cx="50" cy="46" r="6.5" />
      <rect fill={Y} x="32" y="67" width="36" height="8" rx="4" />
    </g>
  ),

  boat: () => (
    <>
      <path d="M48 8V66" stroke={N} strokeWidth="4.5" strokeLinecap="round" />
      <path fill={B} d="M48 5L33 10.5L48 16Z" />
      <path fill={Y} d="M53 12Q85 33 88 61H53Z" />
      <path fill={P} d="M43 22Q23 40 14 61H43Z" />
      <path fill={R} d="M7 66H93Q91 88 73 91H27Q9 88 7 66Z" />
      <path d="M17 75H83" stroke={PA} strokeWidth="4.5" strokeLinecap="round" />
      <path fill={B} d="M2 89Q10 81 18 89Q26 81 34 89Q42 81 50 89Q58 81 66 89Q74 81 82 89Q90 81 98 89V96Q98 99 95 99H5Q2 99 2 96Z" style={OVERPRINT} />
    </>
  ),

  tractor: () => (
    <>
      <rect fill={N} x="68" y="20" width="7" height="26" rx="3.5" />
      <rect fill={G} x="20" y="16" width="34" height="40" rx="4" />
      <rect fill={PA} x="27" y="23" width="20" height="19" rx="3" />
      <rect fill={Y} x="14" y="10" width="46" height="9" rx="4.5" />
      <rect fill={G} x="20" y="42" width="72" height="27" rx="7" />
      <circle fill={Y} cx="88" cy="51" r="3.8" />
      <Wheel cx={31} cy={70} r={23} hub={8.5} />
      <Wheel cx={77} cy={79} r={14} hub={5.5} />
    </>
  ),

  puppy: () => (
    <>
      <path d="M68 82Q84 80 85 64" fill="none" stroke={R} strokeWidth="8" strokeLinecap="round" />
      <ellipse fill={R} cx="50" cy="74" rx="21" ry="20" />
      <ellipse fill={PA} cx="50" cy="79" rx="10" ry="13" />
      <ellipse fill={R} cx="38" cy="92" rx="10" ry="6" />
      <ellipse fill={R} cx="62" cy="92" rx="10" ry="6" />
      <ellipse fill={R} cx="50" cy="35" rx="26" ry="23" />
      <ellipse fill={N} cx="21" cy="38" rx="9.5" ry="18" transform="rotate(12 21 38)" />
      <ellipse fill={N} cx="79" cy="38" rx="9.5" ry="18" transform="rotate(-12 79 38)" />
      <ellipse fill={PA} cx="50" cy="46" rx="12.5" ry="9.5" />
      <path fill={P} d="M46 49H54V54Q54 59 50 59Q46 59 46 54Z" />
      <ellipse fill={N} cx="50" cy="41.5" rx="4.6" ry="3.3" />
      <path d="M50 44V49" stroke={N} strokeWidth="1.8" strokeLinecap="round" />
      <circle fill={N} cx="40" cy="30" r="2.8" />
      <circle fill={N} cx="60" cy="30" r="2.8" />
      <path d="M35 58Q50 65 65 58" fill="none" stroke={B} strokeWidth="6" strokeLinecap="round" />
      <circle fill={Y} cx="50" cy="65" r="4.6" />
    </>
  ),

  kitten: () => (
    <>
      <path d="M68 87Q90 88 87 64" fill="none" stroke={B} strokeWidth="8" strokeLinecap="round" />
      <path fill={B} d="M50 50Q72 52 72 80Q72 95 50 95Q28 95 28 80Q28 52 50 50Z" />
      <ellipse fill={PA} cx="50" cy="80" rx="10" ry="12" />
      <ellipse fill={PA} cx="41" cy="93" rx="6.5" ry="4" />
      <ellipse fill={PA} cx="59" cy="93" rx="6.5" ry="4" />
      <path fill={B} stroke={B} strokeWidth="4" strokeLinejoin="round" d="M27 31L27 8L46 19ZM73 31L73 8L54 19Z" />
      <path fill={P} stroke={P} strokeWidth="2" strokeLinejoin="round" d="M31 24L31 14.5L39 19.5ZM69 24L69 14.5L61 19.5Z" />
      <ellipse fill={B} cx="50" cy="37" rx="27" ry="21" />
      <path d="M50 17.5V25M42.5 19V24.5M57.5 19V24.5" stroke={N} strokeWidth="3.2" strokeLinecap="round" />
      <circle fill={Y} cx="39" cy="35" r="5.8" />
      <circle fill={Y} cx="61" cy="35" r="5.8" />
      <ellipse fill={N} cx="39" cy="35" rx="2.1" ry="4.2" />
      <ellipse fill={N} cx="61" cy="35" rx="2.1" ry="4.2" />
      <path fill={P} stroke={P} strokeWidth="1.6" strokeLinejoin="round" d="M47 43H53L50 46.5Z" />
      <path d="M50 47Q46.5 52 42.5 49.5M50 47Q53.5 52 57.5 49.5" fill="none" stroke={PA} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M28 42L13 39M28 47L13 49.5M72 42L87 39M72 47L87 49.5" stroke={N} strokeWidth="2" strokeLinecap="round" />
    </>
  ),

  unicorn: () => (
    <>
      <path d="M80 54Q97 57 92 82" fill="none" stroke={B} strokeWidth="8" strokeLinecap="round" />
      <path d="M79 59Q89 63 85 82" fill="none" stroke={Y} strokeWidth="6" strokeLinecap="round" />
      <rect fill={P} x="36" y="62" width="12" height="30" rx="6" />
      <rect fill={P} x="64" y="62" width="12" height="30" rx="6" />
      <path d="M38.5 89.5H45.5M66.5 89.5H73.5" stroke={N} strokeWidth="5" strokeLinecap="round" />
      <ellipse fill={P} cx="58" cy="58" rx="25" ry="16" />
      <path fill={Y} stroke={Y} strokeWidth="3" strokeLinejoin="round" d="M23 23L15 2L35 19Z" />
      <path d="M20 10.5L24.5 8.5M22.5 17L30 14" stroke={R} strokeWidth="2.4" strokeLinecap="round" />
      <path fill={P} stroke={P} strokeWidth="3" strokeLinejoin="round" d="M37 20L42 8L46 21Z" />
      <path d="M42 56Q34 44 32 31" fill="none" stroke={P} strokeWidth="15" strokeLinecap="round" />
      <ellipse fill={P} cx="25" cy="30" rx="15.5" ry="10.5" transform="rotate(-25 25 30)" />
      <circle fill={B} cx="40" cy="24" r="7" />
      <circle fill={Y} cx="46" cy="34" r="7" />
      <circle fill={B} cx="50" cy="45" r="7" />
      <circle fill={N} cx="23" cy="27.5" r="2.5" />
      <path d="M12 37.5Q16 40.5 20 38" fill="none" stroke={PA} strokeWidth="1.8" strokeLinecap="round" />
      <use href="#sw-starp" fill={Y} transform="translate(66 57) scale(1.15)" />
    </>
  ),

  boardgame: () => (
    <>
      <g transform="rotate(-5 40 60)">
        <rect fill={B} x="6" y="26" width="68" height="68" rx="8" />
        {BOARD_DOTS.map(([x, y]) => (
          <circle key={`${x}-${y}`} fill={PA} cx={x} cy={y} r="4.6" />
        ))}
        <use href="#sw-starp" fill={Y} transform="translate(40 60) scale(1.5)" />
      </g>
      <Pawn x={27} y={20} fill={Y} />
      <Pawn x={53} y={11} fill={R} />
      <g transform="rotate(12 76 74)">
        <rect fill={P} x="58" y="56" width="36" height="36" rx="8" />
        <circle fill={W} cx="67.5" cy="65.5" r="3.5" />
        <circle fill={W} cx="84.5" cy="65.5" r="3.5" />
        <circle fill={W} cx="76" cy="74" r="3.5" />
        <circle fill={W} cx="67.5" cy="82.5" r="3.5" />
        <circle fill={W} cx="84.5" cy="82.5" r="3.5" />
      </g>
    </>
  ),

  marbles: () => (
    <>
      <circle fill={Y} cx="30" cy="35" r="22" />
      <path fill={R} transform="translate(31 37) rotate(-20) scale(1.25)" d="M-12 -1Q-5 -14 3 -2Q8 6 13 1Q9 15 -1 5Q-6 -2 -12 -1Z" />
      <circle fill={PA} cx="20" cy="24" r="3.6" />
      <circle fill={P} cx="74" cy="33" r="17" />
      <path fill={B} transform="translate(74 34) rotate(35) scale(.82)" d="M-12 -1Q-5 -14 3 -2Q8 6 13 1Q9 15 -1 5Q-6 -2 -12 -1Z" style={OVERPRINT} />
      <circle fill={PA} cx="66" cy="24" r="3" />
      <circle fill={R} cx="19" cy="80" r="12" />
      <path fill={Y} transform="translate(19 81) rotate(10) scale(.66)" d="M-12 -1Q-5 -14 3 -2Q8 6 13 1Q9 15 -1 5Q-6 -2 -12 -1Z" />
      <circle fill={B} cx="57" cy="69" r="26" />
      <path fill={Y} transform="translate(58 71) rotate(-8) scale(1.5)" d="M-12 -1Q-5 -14 3 -2Q8 6 13 1Q9 15 -1 5Q-6 -2 -12 -1Z" />
      <circle fill={PA} cx="44" cy="55" r="4.2" />
    </>
  ),

  top: () => (
    <>
      <path d="M7 80Q11 92 24 96M95 70Q94 84 82 93" fill="none" stroke={B} strokeWidth="4.5" strokeLinecap="round" />
      <g transform="rotate(12 50 55)">
        <rect fill={N} x="46" y="8" width="8" height="22" rx="3" />
        <circle fill={Y} cx="50" cy="9" r="7" />
        <path fill={Y} d="M12 46Q12 26 50 26Q88 26 88 46Q88 56 50 93Q12 56 12 46Z" />
        <path fill={R} d="M12 46Q12 26 50 26Q88 26 88 46Q50 58 12 46Z" />
        <path fill={B} d="M21.1 62.2Q50 72 78.9 62.2Q69.4 74.1 50 93Q30.6 74.1 21.1 62.2Z" />
        <circle fill={PA} cx="31" cy="35" r="4" />
      </g>
    </>
  ),

  crayons: () => (
    <>
      <Crayon fill={B} transform="translate(-24 4) rotate(-14 50 92)" />
      <Crayon fill={Y} transform="translate(24 4) rotate(14 50 92)" />
      <Crayon fill={R} transform="translate(0 2)" />
    </>
  ),

  guitar: () => (
    <g transform="rotate(38 50 50) translate(50 50) scale(1.12) translate(-50 -46)">
      <rect fill={N} x="45" y="6" width="10" height="44" rx="2" />
      <rect fill={B} x="42" y="-5" width="16" height="17" rx="4" />
      <circle fill={Y} cx="39.5" cy="0" r="2.8" />
      <circle fill={Y} cx="39.5" cy="7.5" r="2.8" />
      <circle fill={Y} cx="60.5" cy="0" r="2.8" />
      <circle fill={Y} cx="60.5" cy="7.5" r="2.8" />
      <circle fill={Y} cx="50" cy="48" r="16" />
      <circle fill={Y} cx="50" cy="70" r="22" />
      <circle fill={R} cx="50" cy="60" r="9.5" />
      <circle fill={N} cx="50" cy="60" r="6" />
      <rect fill={N} x="40" y="78" width="20" height="5.5" rx="2.5" />
      <path d="M47.3 9V80M50 9V80M52.7 9V80" stroke={PA} strokeWidth="1.3" />
    </g>
  ),

  sled: () => (
    <>
      <path d="M88 37Q101 50 94 64Q89 73 82 67" fill="none" stroke={P} strokeWidth="4" strokeLinecap="round" />
      <path fill={Y} stroke={Y} strokeWidth="5" strokeLinejoin="round" d="M8 56L26 34H90L72 56Z" />
      <path d="M17 48.7H75M23 41.3H81" stroke={R} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M22 61V85M58 61V85" stroke={R} strokeWidth="7" strokeLinecap="round" />
      <path d="M6 88H66Q84 88 84 72Q84 63 75 61" fill="none" stroke={R} strokeWidth="7.5" strokeLinecap="round" />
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
  // Ids come from the server too, so an unknown one still draws the surprise box.
  const draw = TOYS[id] ?? TOYS.surprise
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" focusable="false" style={ART_ROOT}>
      {draw()}
    </svg>
  )
}
