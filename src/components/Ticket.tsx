import type { CSSProperties } from 'react'
import type { Letter, Workshop } from '../../shared/types.ts'
import { Avatar } from '../art/avatars.tsx'
import { Flag } from '../art/flags.tsx'
import { Icon, type IconName } from '../art/icons.tsx'
import { useLang, useT } from '../i18n/index.tsx'
import { countryName, senderOf } from './LetterCard.tsx'
import { holdLastMark } from './santaView.ts'
import { ticketFace } from './ticketSlots.ts'

/** Where a letter is, as the whole room reads it from the TV. */
export type TicketState = 'new' | 'packing' | 'in_sleigh' | 'flying' | 'waiting' | 'delivered'

/** `null` for a letter that is finished (thanked): the board shows only work in progress. */
export function ticketState(l: Letter, w: Workshop): TicketState | null {
  switch (l.status) {
    case 'written': return 'new'
    case 'packing': case 'ready': return 'packing'
    case 'in_sleigh': return 'in_sleigh'
    case 'flown': return w.flight !== null && w.flight.round === l.round ? 'flying' : 'waiting'
    case 'delivered': return 'delivered'
    default: return null
  }
}

/** The newest letters still in progress, newest first. */
export function activeTickets(w: Workshop, max: number): Letter[] {
  return w.letters
    .filter((l) => ticketState(l, w) !== null)
    .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id, undefined, { numeric: true }))
    .slice(0, max)
}

const TILT = ['-1deg', '.8deg', '-.5deg']

const ICON: Record<TicketState, IconName> = {
  new: 'mail', packing: 'box', in_sleigh: 'sleigh', flying: 'sleigh', waiting: 'house', delivered: 'check',
}

/**
 * One letter on the North Pole board: who wrote it and the status as icon, colour and word. A child far away has
 * the flag and how they say Merry Christmas there; someone at home has their own animal, with the house as a
 * small badge, so a child who cannot read yet finds "my letter". `compact` is the shorter ticket used when four or five are up.
 * `slot` is the ticket's fixed place in the TV's column; its tilt goes with the place, not with its neighbours.
 */
export default function Ticket({ letter, workshop, compact, slot, fresh }: { letter: Letter; workshop: Workshop; compact?: boolean; slot?: number; fresh?: boolean }) {
  const t = useT()
  const lang = useLang()
  const state = ticketState(letter, workshop)
  if (!state) return null
  const from = senderOf(letter, workshop, t)
  const face = ticketFace(from)
  const packed = letter.items.filter((i) => i.packed).length

  let word: string
  if (state === 'new') word = t('board.status.new')
  else if (state === 'packing') word = t('board.status.packing', { n: packed, m: letter.items.length })
  else if (state === 'in_sleigh') word = t('letters.status.in_sleigh')
  else if (state === 'flying') word = t('letters.status.flying')
  else if (state === 'waiting') word = t('board.status.waiting')
  else word = t('santa.delivered')

  return (
    <li className={`sw-tk s-${state}${compact ? ' compact' : ''}${fresh ? ' fresh' : ''}${face.line ? '' : ' home'}`} data-ticket={letter.id} style={slot === undefined ? undefined : { gridRow: slot + 1, '--rot': TILT[slot % TILT.length] } as CSSProperties}>
      {fresh && <span className="new">{t('board.fresh')}</span>}
      {face.avatar ? (
        <span className="fl who">
          <Avatar id={face.avatar} size={72} />
          <i className="badge"><Icon name="house" size={22} /></i>
        </span>
      ) : (
        <span className="fl"><Flag country={face.flag} width={72} /></span>
      )}
      <b>{from.name}</b>
      {from.kind === 'kid' ? (
        <em>{t('board.says', { place: countryName(lang, from.country), greeting: holdLastMark(from.greeting) })}</em>
      ) : (
        <span className="sw-vh">{t('letter.home')}</span>
      )}
      <span className="st">
        <Icon name={ICON[state]} size={22} />
        <span className="w">{word}</span>
        {state === 'packing' && (
          <span className="pips" aria-hidden="true">
            {letter.items.map((item, i) => <i key={i} className={item.packed ? 'on' : undefined} />)}
          </span>
        )}
        {state === 'in_sleigh' && <span className="end"><Icon name="check" size={20} /></span>}
      </span>
    </li>
  )
}
