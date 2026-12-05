import type { ReactNode } from 'react'
import type { AvatarId } from '../../shared/types.ts'
import { ART_ROOT, INK, OVERPRINT } from './defs.tsx'

const { blue: B, pink: P, yellow: Y, paper: PA, red: R, green: G, navy: N, tint: T, white: W } = INK

/** Two navy dot eyes with a paper glint. */
function Eyes({ y, dx, r = 3.2 }: { y: number; dx: number; r?: number }) {
  return (
    <>
      {[50 - dx, 50 + dx].map((x) => (
        <g key={x}>
          <circle cx={x} cy={y} r={r} fill={N} />
          <circle cx={x + r * 0.35} cy={y - r * 0.35} r={r * 0.3} fill={W} />
        </g>
      ))}
    </>
  )
}

interface AvatarArt {
  bg: string
  draw: () => ReactNode
}

const AVATARS: Record<AvatarId, AvatarArt> = {
  reindeer: {
    bg: B,
    draw: () => (
      <>
        <g fill="none" stroke={W} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M39 38C32 32 27 22 29 9M30 25L18 19M29 15L37 8" />
          <path d="M61 38C68 32 73 22 71 9M70 25L82 19M71 15L63 8" />
        </g>
        <ellipse cx="23" cy="47" rx="12" ry="6.5" fill={Y} transform="rotate(-24 23 47)" />
        <ellipse cx="77" cy="47" rx="12" ry="6.5" fill={Y} transform="rotate(24 77 47)" />
        <ellipse cx="23" cy="47" rx="6.5" ry="3" fill={P} transform="rotate(-24 23 47)" style={OVERPRINT} />
        <ellipse cx="77" cy="47" rx="6.5" ry="3" fill={P} transform="rotate(24 77 47)" style={OVERPRINT} />
        <rect x="35" y="72" width="30" height="34" fill={Y} />
        <path d="M50 30C66 30 73 42 71 54C69 64 68 70 66 76C63 85 37 85 34 76C32 70 31 64 29 54C27 42 34 30 50 30Z" fill={Y} />
        <ellipse cx="50" cy="71" rx="15" ry="12" fill={PA} />
        <ellipse cx="50" cy="66" rx="6.5" ry="4.8" fill={N} />
        <path d="M50 71V75M44 77Q50 81 56 77" fill="none" stroke={N} strokeWidth="1.8" strokeLinecap="round" />
        <Eyes y={52} dx={10} />
        <circle cx="35" cy="61" r="4.2" fill={P} style={OVERPRINT} />
        <circle cx="65" cy="61" r="4.2" fill={P} style={OVERPRINT} />
      </>
    ),
  },

  penguin: {
    bg: P,
    draw: () => (
      <>
        <ellipse cx="17" cy="82" rx="8" ry="17" fill={N} transform="rotate(22 17 82)" />
        <ellipse cx="83" cy="82" rx="8" ry="17" fill={N} transform="rotate(-22 83 82)" />
        <path d="M50 16C70 16 80 34 80 58V104H20V58C20 34 30 16 50 16Z" fill={N} />
        <ellipse cx="50" cy="88" rx="20" ry="26" fill={W} />
        <circle cx="40" cy="48" r="13" fill={W} />
        <circle cx="60" cy="48" r="13" fill={W} />
        <Eyes y={47} dx={10} />
        <path d="M42 56Q50 51 58 56L50 67Z" fill={Y} stroke={Y} strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx="33" cy="57" r="3.6" fill={P} />
        <circle cx="67" cy="57" r="3.6" fill={P} />
        <path d="M44 20Q50 10 56 20" fill={N} stroke={N} strokeWidth="4" strokeLinejoin="round" />
      </>
    ),
  },

  polarbear: {
    bg: N,
    draw: () => (
      <>
        <circle cx="28" cy="31" r="11" fill={W} />
        <circle cx="72" cy="31" r="11" fill={W} />
        <circle cx="28" cy="31" r="5.5" fill={T} />
        <circle cx="72" cy="31" r="5.5" fill={T} />
        <ellipse cx="50" cy="104" rx="36" ry="26" fill={W} />
        <ellipse cx="50" cy="54" rx="31" ry="27" fill={W} />
        <path d="M22 80Q50 92 78 80" fill="none" stroke={R} strokeWidth="10" strokeLinecap="round" />
        <path d="M66 84L70 99" stroke={R} strokeWidth="9" strokeLinecap="round" />
        <ellipse cx="50" cy="63" rx="13" ry="10" fill={T} />
        <ellipse cx="50" cy="58" rx="6" ry="4.4" fill={N} />
        <path d="M50 62V66M45 68Q50 71.5 55 68" fill="none" stroke={N} strokeWidth="1.8" strokeLinecap="round" />
        <Eyes y={48} dx={12} />
        <circle cx="29" cy="60" r="4.5" fill={P} fillOpacity=".7" />
        <circle cx="71" cy="60" r="4.5" fill={P} fillOpacity=".7" />
      </>
    ),
  },

  fox: {
    bg: Y,
    draw: () => (
      <>
        <path d="M22 44L19 13L45 29Z" fill={R} stroke={R} strokeWidth="6" strokeLinejoin="round" />
        <path d="M78 44L81 13L55 29Z" fill={R} stroke={R} strokeWidth="6" strokeLinejoin="round" />
        <path d="M25 35L23 19L36 27Z" fill={N} stroke={N} strokeWidth="3" strokeLinejoin="round" />
        <path d="M75 35L77 19L64 27Z" fill={N} stroke={N} strokeWidth="3" strokeLinejoin="round" />
        <path d="M50 86L19 61Q10 44 25 34Q37 27 50 27Q63 27 75 34Q90 44 81 61Z" fill={R} stroke={R} strokeWidth="6" strokeLinejoin="round" />
        <path d="M50 87L18 61Q27 54 37 60Q46 66 50 76Q54 66 63 60Q73 54 82 61Z" fill={W} stroke={W} strokeWidth="5" strokeLinejoin="round" />
        <circle cx="50" cy="84" r="5.2" fill={N} />
        <Eyes y={51} dx={12} r={3.4} />
        <circle cx="50" cy="38" r="3" fill={P} style={OVERPRINT} />
        <circle cx="42" cy="34" r="2" fill={P} style={OVERPRINT} />
        <circle cx="58" cy="34" r="2" fill={P} style={OVERPRINT} />
      </>
    ),
  },

  owl: {
    bg: T,
    draw: () => (
      <>
        <path d="M23 36L19 12L44 26Z" fill={B} stroke={B} strokeWidth="5" strokeLinejoin="round" />
        <path d="M77 36L81 12L56 26Z" fill={B} stroke={B} strokeWidth="5" strokeLinejoin="round" />
        <path d="M50 22C72 22 82 38 82 62V104H18V62C18 38 28 22 50 22Z" fill={B} />
        <ellipse cx="16" cy="84" rx="9" ry="20" fill={P} transform="rotate(14 16 84)" style={OVERPRINT} />
        <ellipse cx="84" cy="84" rx="9" ry="20" fill={P} transform="rotate(-14 84 84)" style={OVERPRINT} />
        <ellipse cx="50" cy="92" rx="19" ry="20" fill={PA} />
        <ellipse cx="50" cy="92" rx="19" ry="20" fill="url(#sw-htA)" opacity=".5" />
        <circle cx="36" cy="48" r="15.5" fill={W} />
        <circle cx="64" cy="48" r="15.5" fill={W} />
        <circle cx="36" cy="48" r="15.5" fill="none" stroke={Y} strokeWidth="4" />
        <circle cx="64" cy="48" r="15.5" fill="none" stroke={Y} strokeWidth="4" />
        <circle cx="37" cy="48" r="6" fill={N} />
        <circle cx="63" cy="48" r="6" fill={N} />
        <circle cx="39" cy="46" r="1.9" fill={W} />
        <circle cx="65" cy="46" r="1.9" fill={W} />
        <path d="M50 54L56 62L50 71L44 62Z" fill={R} stroke={R} strokeWidth="2.5" strokeLinejoin="round" />
      </>
    ),
  },

  hare: {
    bg: G,
    draw: () => (
      <>
        <ellipse cx="36" cy="27" rx="9" ry="24" fill={W} transform="rotate(-9 36 27)" />
        <ellipse cx="64" cy="27" rx="9" ry="24" fill={W} transform="rotate(9 64 27)" />
        <ellipse cx="36" cy="28" rx="4" ry="17" fill={P} transform="rotate(-9 36 28)" />
        <ellipse cx="64" cy="28" rx="4" ry="17" fill={P} transform="rotate(9 64 28)" />
        <ellipse cx="50" cy="106" rx="30" ry="22" fill={W} />
        <ellipse cx="50" cy="63" rx="26" ry="23" fill={W} />
        <Eyes y={58} dx={11} />
        <circle cx="32" cy="68" r="5" fill={P} fillOpacity=".55" />
        <circle cx="68" cy="68" r="5" fill={P} fillOpacity=".55" />
        <path d="M45.5 65.5H54.5L50 70.5Z" fill={P} stroke={P} strokeWidth="2" strokeLinejoin="round" />
        <path d="M50 71V74.5M50 74.5Q46 79 42 75.5M50 74.5Q54 79 58 75.5" fill="none" stroke={N} strokeWidth="1.8" strokeLinecap="round" />
        <rect x="46.2" y="76.6" width="7.6" height="6.4" rx="1.6" fill={W} stroke={N} strokeWidth="1.4" />
        <path d="M50 77V83" stroke={N} strokeWidth="1.1" />
      </>
    ),
  },

  seal: {
    bg: R,
    draw: () => (
      <>
        <ellipse cx="50" cy="108" rx="42" ry="34" fill={T} />
        <ellipse cx="14" cy="88" rx="9" ry="16" fill={T} transform="rotate(38 14 88)" />
        <ellipse cx="86" cy="88" rx="9" ry="16" fill={T} transform="rotate(-38 86 88)" />
        <circle cx="50" cy="52" r="30" fill={T} />
        <ellipse cx="50" cy="96" rx="20" ry="16" fill="url(#sw-htW)" opacity=".45" />
        <g stroke={N} strokeWidth="1.5" strokeLinecap="round">
          <path d="M36 64L19 60M36 67L18 68M37 70L21 76" />
          <path d="M64 64L81 60M64 67L82 68M63 70L79 76" />
        </g>
        <circle cx="42" cy="66" r="9.5" fill={W} />
        <circle cx="58" cy="66" r="9.5" fill={W} />
        <ellipse cx="50" cy="59" rx="6" ry="4.2" fill={N} />
        <g fill={N}>
          <circle cx="39" cy="65" r="1" />
          <circle cx="43" cy="68.5" r="1" />
          <circle cx="61" cy="65" r="1" />
          <circle cx="57" cy="68.5" r="1" />
        </g>
        <Eyes y={47} dx={13} r={5} />
        <path d="M30 38Q35 34 41 36M59 36Q65 34 70 38" fill="none" stroke={N} strokeWidth="1.6" strokeLinecap="round" />
      </>
    ),
  },

  robin: {
    bg: PA,
    draw: () => (
      <>
        <path d="M46 22Q44 12 50 8Q50 14 55 12Q52 18 54 22Z" fill={B} stroke={B} strokeWidth="2" strokeLinejoin="round" />
        <ellipse cx="50" cy="64" rx="35" ry="42" fill={B} />
        <ellipse cx="17" cy="78" rx="9" ry="22" fill={P} transform="rotate(12 17 78)" style={OVERPRINT} />
        <ellipse cx="83" cy="78" rx="9" ry="22" fill={P} transform="rotate(-12 83 78)" style={OVERPRINT} />
        <path d="M50 30C64 30 72 40 72 54C72 74 62 86 50 86C38 86 28 74 28 54C28 40 36 30 50 30Z" fill={R} />
        <ellipse cx="50" cy="96" rx="20" ry="15" fill={W} />
        <ellipse cx="50" cy="96" rx="20" ry="15" fill="url(#sw-htA)" opacity=".28" />
        <Eyes y={45} dx={10} r={3.6} />
        <path d="M43.5 51H56.5L50 61Z" fill={Y} stroke={Y} strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx="50" cy="50" r="46" fill="none" stroke={B} strokeWidth="4" />
      </>
    ),
  },
}

export const AVATAR_IDS = Object.keys(AVATARS) as AvatarId[]

export function Avatar({ id, size = 64 }: { id: AvatarId; size?: number }) {
  const art = AVATARS[id] ?? AVATARS.reindeer
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" focusable="false" style={ART_ROOT}>
      <circle cx="50" cy="50" r="48" fill={art.bg} />
      <g clipPath="url(#sw-avclip)">{art.draw()}</g>
    </svg>
  )
}
