import { INK } from '../art/defs.tsx'

/** A small pink stamp with a gift on it: a gift waits for the person whose face it sits on. Says nothing itself. */
export function GiftDot({ size = 26 }: { size?: number }) {
  return (
    <i className="sw-giftdot" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 24 24" width={size * 0.66} height={size * 0.66} focusable="false" style={{ display: 'block' }}>
        <path d="M12 7.500C9.500 2.500 4.500 3.500 6 6.200C7 7.800 10.500 7.600 12 7.500C13.500 7.600 17 7.800 18 6.200C19.500 3.500 14.500 2.500 12 7.500Z" fill={INK.white} />
        <rect x="3" y="7.500" width="18" height="5" rx="1.500" fill={INK.white} />
        <rect x="4.500" y="13.500" width="15" height="8" rx="1.500" fill={INK.white} />
        <rect x="10.200" y="7.500" width="3.600" height="14" fill={INK.navy} />
      </svg>
    </i>
  )
}
