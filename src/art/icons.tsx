import type { ReactNode } from 'react'
import { INK } from './defs.tsx'

export type IconName = 'check' | 'mail' | 'box' | 'sleigh' | 'speak' | 'bell' | 'gear' | 'house' | 'cookie' | 'carrot' | 'star' | 'plus' | 'swap'

interface IconArt {
  w: number
  h: number
  draw: () => ReactNode
}

const line = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const

const GEAR_TEETH = [0, 45, 90, 135, 180, 225, 270, 315]

// Glyphs take the text colour (currentColor). The two treats, cookie and carrot, are printed in inks.
const ICONS: Record<IconName, IconArt> = {
  check: { w: 24, h: 24, draw: () => <path d="M5 12.5L10 17.5L19 7" {...line} strokeWidth="3.6" /> },
  mail: {
    w: 26,
    h: 22,
    draw: () => (
      <>
        <rect x="2" y="3" width="22" height="16" rx="3" {...line} strokeWidth="2.6" />
        <path d="M3 5.5L13 12.5L23 5.5" {...line} strokeWidth="2.6" />
      </>
    ),
  },
  box: {
    w: 26,
    h: 22,
    draw: () => (
      <>
        <path d="M4 9H22V18Q22 20 20 20H6Q4 20 4 18Z" fill="currentColor" />
        <path d="M4 9L1.5 4H10L13 9L16 4H24.5L22 9" {...line} strokeWidth="2.4" />
      </>
    ),
  },
  sleigh: {
    w: 48,
    h: 34,
    draw: () => (
      <>
        <path
          d="M9 22C5.4 22 3.4 18.6 3.6 14.6C3.8 11.2 5.2 9 4.6 6.4C4.1 4.2 6 2.9 7.6 3.8C9.2 4.7 8.6 7.2 9.4 9.8C10.3 12.6 12.2 14 15 14H29C31.8 14 33.3 12.5 34.1 10C34.8 8 36.2 7 37.7 7.5C39.7 8.1 40.6 10.2 40.6 13.2C40.6 18.8 38.4 22 34 22Z"
          fill="currentColor"
        />
        <path d="M5.5 28.5Q5 30.5 7.5 30.5H35.5C41 30.5 45 27.6 45 23.6C45 21 42.6 19.8 41.2 21M13 22V30.5M31 22V30.5" {...line} strokeWidth="2.5" />
      </>
    ),
  },
  speak: {
    w: 26,
    h: 24,
    draw: () => (
      <>
        <path d="M3 9H8L14 4V20L8 15H3Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M17.5 8.5Q20 12 17.5 15.5M20.5 5.5Q25 12 20.5 18.5" {...line} strokeWidth="2.4" />
      </>
    ),
  },
  bell: {
    w: 24,
    h: 24,
    draw: () => <path d="M12 2.5a6.5 6.5 0 0 0-6.5 6.5v4.2L3 17h18l-2.5-3.8V9A6.5 6.5 0 0 0 12 2.5zM9.5 19a2.5 2.5 0 0 0 5 0z" fill="currentColor" />,
  },
  gear: {
    w: 24,
    h: 24,
    draw: () => (
      <>
        <circle cx="12" cy="12" r="5.4" {...line} strokeWidth="3.6" />
        {GEAR_TEETH.map((a) => (
          <path key={a} d="M12 2.6V4.4" {...line} strokeWidth="3.8" transform={`rotate(${a} 12 12)`} />
        ))}
      </>
    ),
  },
  house: {
    w: 24,
    h: 24,
    draw: () => (
      <path
        d="M12 3.2L21.2 11.4H18.8V19.4Q18.8 20.6 17.6 20.6H14.4V15H9.6V20.6H6.4Q5.2 20.6 5.2 19.4V11.4H2.8Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    ),
  },
  cookie: {
    w: 24,
    h: 24,
    draw: () => (
      <>
        <path d="M12 2A10 10 0 1 0 22 12A3.6 3.6 0 0 1 17.6 8.4A3.6 3.6 0 0 1 14 5.2A3.4 3.4 0 0 1 12 2Z" fill={INK.yellow} />
        <path d="M5.2 15.5A7.6 7.6 0 0 0 15.5 19.6" fill="none" stroke={INK.pink} strokeWidth="2.6" strokeLinecap="round" style={{ mixBlendMode: 'multiply' }} />
        <g fill={INK.navy}>
          <circle cx="8.2" cy="8.6" r="1.7" />
          <circle cx="13.2" cy="11.6" r="1.5" />
          <circle cx="8" cy="14.2" r="1.4" />
          <circle cx="16.8" cy="15.4" r="1.6" />
          <circle cx="12" cy="17" r="1.2" />
        </g>
      </>
    ),
  },
  carrot: {
    w: 24,
    h: 24,
    draw: () => (
      <>
        <path d="M16.6 7.6L20.8 2.6M17 7.4L22 7.6M16.4 7.4L15.6 2.2" fill="none" stroke={INK.green} strokeWidth="2.6" strokeLinecap="round" />
        <path d="M11.6 6.6Q14.6 4 17.6 6.6Q20 9.6 17.4 12.6L5 21.6Q2.4 22.6 2.6 19.6Z" fill={INK.red} stroke={INK.red} strokeWidth="1" strokeLinejoin="round" />
        <path d="M11.6 10.4L13.6 12.6M8 13.8L10 16M14.8 8L16 9.4" fill="none" stroke={INK.yellow} strokeWidth="1.5" strokeLinecap="round" />
      </>
    ),
  },
  star: {
    w: 24,
    h: 24,
    draw: () => (
      <path
        d="M12 3.2L14.6 8.9L20.8 9.6L16.2 13.8L17.5 19.9L12 16.8L6.5 19.9L7.8 13.8L3.2 9.6L9.4 8.9Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    ),
  },
  plus: { w: 24, h: 24, draw: () => <path d="M12 5V19M5 12H19" {...line} strokeWidth="3.6" /> },
  swap: {
    w: 24,
    h: 24,
    draw: () => <path d="M4 8H19M15 4L19 8L15 12M20 16H5M9 12L5 16L9 20" {...line} strokeWidth="2.8" />,
  },
}

export const ICON_NAMES = Object.keys(ICONS) as IconName[]

/** `size` is the height in px; the width follows the glyph's own proportions. */
export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  const art = ICONS[name]
  return (
    <svg
      viewBox={`0 0 ${art.w} ${art.h}`}
      width={(size * art.w) / art.h}
      height={size}
      aria-hidden="true"
      focusable="false"
      style={{ display: 'block', flex: 'none', isolation: 'isolate' }}
    >
      {art.draw()}
    </svg>
  )
}
