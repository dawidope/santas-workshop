import type { ReactNode } from 'react'
import { ART_ROOT, INK } from './defs.tsx'
import { MAP_H, MAP_W } from './project.ts'
import { WORLD_DOTS } from './worldDots.ts'

/** Every dot as one closed circle of a single path: two thousand dots, one element. */
function dotsPath(dots: ReadonlyArray<readonly [number, number]>, r: number): string {
  let d = ''
  for (const [x, y] of dots) d += `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`
  return d
}

const DOT_R = 3.1
const LAND = dotsPath(WORLD_DOTS, DOT_R)
/** How far around a highlighted place the land lights up, in map units (about 14° of longitude). */
export const GLOW_R = 46

/**
 * The world as halftone dots: land in tint on whatever night it is laid over, 1200×600 units
 * (see `project`). Each `highlight` point lights the land around it in yellow and gets a ring;
 * the ring pulses where the stylesheet of the screen says so (`.wm-ring`). Children are drawn
 * over the map in the same units.
 */
export function WorldMap({ highlight = [], children }: { highlight?: { x: number; y: number }[]; children?: ReactNode }) {
  const lit = highlight.length === 0 ? [] : WORLD_DOTS.filter(([x, y]) => highlight.some((h) => Math.hypot(x - h.x, y - h.y) <= GLOW_R))
  const key = highlight.map((h) => `${Math.round(h.x)},${Math.round(h.y)}`).join(' ')
  return (
    <svg
      className="wm"
      viewBox={`0 0 ${MAP_W} ${MAP_H}`}
      aria-hidden="true"
      focusable="false"
      style={{ ...ART_ROOT, width: '100%', height: '100%', overflow: 'visible' }}
    >
      <path d={LAND} fill={INK.tint} opacity=".62" />
      {children}
      {highlight.length > 0 && (
        <g key={key} className="wm-lit">
          {lit.length > 0 && <path d={dotsPath(lit, DOT_R + 1.2)} fill={INK.yellow} />}
          {highlight.map((h, i) => (
            <g key={i} transform={`translate(${h.x} ${h.y})`}>
              <circle className="wm-ring" r={GLOW_R} fill="none" stroke={INK.yellow} strokeWidth="5" />
              <circle className="wm-ring wm-ring2" r={GLOW_R} fill="none" stroke={INK.yellow} strokeWidth="5" />
              <circle r="9.5" fill={INK.navy} />
              <circle r="6" fill={INK.pink} />
            </g>
          ))}
        </g>
      )}
    </svg>
  )
}
