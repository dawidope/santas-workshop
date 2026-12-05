import type { CSSProperties } from 'react'

/** The three inks, their overprints and the paper. Art uses nothing else (flags excepted). */
export const INK = {
  blue: '#2A6FDB',
  pink: '#FF5D8F',
  yellow: '#FFCB3D',
  paper: '#F1F0EA',
  red: '#FF4A22', // pink over yellow
  green: '#2A5834', // blue over yellow
  navy: '#2A287B', // blue over pink
  tint: '#D6E4F8', // blue at 20%
  white: '#FBFBF8',
} as const

/** A second ink printed over the first: blue on pink gives navy, pink on yellow red, blue on yellow green. */
export const OVERPRINT: CSSProperties = { mixBlendMode: 'multiply' }

/** Root style of every drawing: overprints mix inside the drawing only, never with the page behind it. */
export const ART_ROOT: CSSProperties = { display: 'block', isolation: 'isolate', flex: 'none' }

/**
 * Shared patterns and shapes, rendered once near the root of the app.
 * Every id starts with `sw-`: sw-htA (navy halftone), sw-htW (blue halftone), sw-htP (paper halftone),
 * sw-starp (four-point star around 0,0), sw-treep (fir tree standing on 0,26), sw-avclip (avatar circle).
 */
export function ArtDefs() {
  return (
    <svg aria-hidden="true" focusable="false" width="0" height="0" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}>
      <defs>
        <pattern id="sw-htA" width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="2.5" cy="2.5" r="1.25" fill={INK.navy} />
        </pattern>
        <pattern id="sw-htW" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <circle cx="3.5" cy="3.5" r="1.7" fill={INK.blue} />
        </pattern>
        <pattern id="sw-htP" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <circle cx="2.5" cy="2.5" r="1.1" fill={INK.paper} />
        </pattern>
        <g id="sw-starp">
          <path d="M0 -8Q1.4 -1.4 8 0Q1.4 1.4 0 8Q-1.4 1.4 -8 0Q-1.4 -1.4 0 -8Z" />
        </g>
        <g id="sw-treep">
          <path d="M0 -62L15 -36H8L22 -12H12L28 14H-28L-12 -12H-22L-8 -36H-15Z" />
          <rect x="-4" y="14" width="8" height="12" />
        </g>
        <clipPath id="sw-avclip">
          <circle cx="50" cy="50" r="48" />
        </clipPath>
        <clipPath id="sw-ballclip">
          <circle cx="50" cy="52" r="38" />
        </clipPath>
      </defs>
    </svg>
  )
}
