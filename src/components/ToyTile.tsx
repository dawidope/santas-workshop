import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { ToyId } from '../../shared/types.ts'
import { Icon } from '../art/icons.tsx'
import { Toy } from '../art/toys.tsx'
import { primeSpeech } from '../audio/voice.ts'
import '../styles/toytile.css'
import { isPrimaryPress } from './hold.ts'

interface Props {
  toy: ToyId | 'surprise'
  /** The toy's visible name; the drawing itself is hidden from screen readers. */
  label: string
  /** Tinted, tilted and lifted on the second plate: this toy is chosen (or done). */
  selected?: boolean
  stamp?: 'check' | null
  /** Pink is the child's own pick, green is the elf's "packed". */
  stampInk?: 'pink' | 'green'
  /** With `onPress` the tile is a toggle button, without it a plain picture. */
  onPress?: () => void
  /** A press held this long reads the name aloud (`onHold`) and does not count as a tap. */
  onHold?: () => void
  disabled?: boolean
  size?: 'md' | 'lg'
  /** A short line under the name, e.g. the packing state on the elf's tablet. */
  children?: ReactNode
  /** The wish this tile stands in for (a surprise): drawn small and crossed out in a corner. `label` says so in words. */
  was?: { toy: ToyId; label: string }
}

export const HOLD_MS = 500

/** One toy on a card: picture, name and an optional round stamp in the corner. */
export default function ToyTile({ toy, label, selected, stamp, stampInk = 'pink', onPress, onHold, disabled, size = 'md', children, was }: Props) {
  const lg = size === 'lg'
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const forget = useRef<ReturnType<typeof setTimeout> | null>(null)
  const held = useRef(false)
  // A ring closes round the tile while the press is being held, so the child sees that waiting does something.
  const [holding, setHolding] = useState(false)
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
    if (forget.current) clearTimeout(forget.current)
  }, [])
  const hold = onHold && {
    onPointerDown: (e: { button: number; pointerType?: string; isPrimary?: boolean }) => {
      // Only a finger, a pen tip or the left mouse button holds; the right button is for the menu.
      if (!isPrimaryPress(e)) return
      primeSpeech()
      held.current = false
      if (timer.current) clearTimeout(timer.current)
      if (forget.current) clearTimeout(forget.current)
      setHolding(true)
      timer.current = setTimeout(() => { timer.current = null; held.current = true; setHolding(false); onHold() }, HOLD_MS)
    },
    // The click that ends a long press follows the pointer-up at once; forget the hold only after it has passed.
    onPointerUp: () => stop(),
    onPointerLeave: () => stop(),
    onPointerCancel: () => stop(),
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
  }
  function stop() {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    setHolding(false)
    if (held.current) {
      if (forget.current) clearTimeout(forget.current)
      forget.current = setTimeout(() => { forget.current = null; held.current = false }, 120)
    }
  }
  const press = () => {
    if (held.current) { held.current = false; return }
    onPress?.()
  }
  const cls = ['sw-toy', lg ? 'lg' : '', selected ? 'on' : '', holding ? 'holding' : ''].filter(Boolean).join(' ')
  const body = (
    <>
      <Toy id={toy} size={lg ? 112 : 84} />
      <b>{label}</b>
      {children != null && <span className="note">{children}</span>}
      {was && (
        <span className="was">
          <Toy id={was.toy} size={lg ? 50 : 40} />
          <span className="sw-vh">{was.label}</span>
        </span>
      )}
      {stamp === 'check' && (
        <i className={stampInk === 'green' ? 'sw-stampdot green' : 'sw-stampdot'}>
          <Icon name="check" size={lg ? 22 : 19} />
        </i>
      )}
    </>
  )
  if (!onPress) return <div className={cls}>{body}</div>
  return (
    <button type="button" className={cls} aria-pressed={!!selected} disabled={disabled} onClick={press} {...hold}>
      {body}
      {onHold && <i className="hold" aria-hidden="true" />}
    </button>
  )
}
