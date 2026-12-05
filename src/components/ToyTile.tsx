import type { ReactNode } from 'react'
import type { ToyId } from '../../shared/types.ts'
import { Icon } from '../art/icons.tsx'
import { Toy } from '../art/toys.tsx'
import '../styles/toytile.css'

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
  disabled?: boolean
  size?: 'md' | 'lg'
  /** A short line under the name, e.g. the packing state on the elf's tablet. */
  children?: ReactNode
}

/** One toy on a card: picture, name and an optional round stamp in the corner. */
export default function ToyTile({ toy, label, selected, stamp, stampInk = 'pink', onPress, disabled, size = 'md', children }: Props) {
  const lg = size === 'lg'
  const cls = ['sw-toy', lg ? 'lg' : '', selected ? 'on' : ''].filter(Boolean).join(' ')
  const body = (
    <>
      <Toy id={toy} size={lg ? 112 : 84} />
      <b>{label}</b>
      {children != null && <span className="note">{children}</span>}
      {stamp === 'check' && (
        <i className={stampInk === 'green' ? 'sw-stampdot green' : 'sw-stampdot'}>
          <Icon name="check" size={lg ? 22 : 19} />
        </i>
      )}
    </>
  )
  if (!onPress) return <div className={cls}>{body}</div>
  return (
    <button type="button" className={cls} aria-pressed={!!selected} disabled={disabled} onClick={onPress}>
      {body}
    </button>
  )
}
