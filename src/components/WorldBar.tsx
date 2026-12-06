import { useContext, useEffect, useState } from 'react'
import type { WorldView } from '../../shared/protocol.ts'
import { Flag } from '../art/flags.tsx'
import { Icon } from '../art/icons.tsx'
import { LangContext } from '../i18n/index.tsx'
import { newsLeftMs, worldItems } from './worldLines.ts'

/** How long the second place of the bar shows one line before it hands over to the other. */
const TURN_MS = 7000

/**
 * The slim strip at the foot of the TV: what all the workshops in the world are doing right now.
 * Only sums and a country ever get here. Until the server has spoken there is just the snow.
 *
 * The gifts packed today always stand first. The strip has room for one more line, so when both the
 * open workshops and a fresh takeoff are there to tell, they take turns; the takeoff goes first.
 *
 * `clock` is the server's clock. The bar reads it itself and wakes up when a takeoff stops being news,
 * so the line leaves on time even when no state comes in to redraw the board.
 */
export default function WorldBar({ world, clock }: { world: WorldView | null; clock: () => number }) {
  const lang = useContext(LangContext)
  const now = clock()
  const items = world ? worldItems(world, lang, now) : []
  const left = world ? newsLeftMs(world, now) : null
  const [woke, setWoke] = useState(0)
  useEffect(() => {
    if (left === null) return
    // `woke` is a dependency: a clock that was set back a little in the meantime gets another, shorter wait.
    const timer = setTimeout(() => setWoke((x) => x + 1), left + 20)
    return () => clearTimeout(timer)
    // The wait is measured once per takeoff and per wake-up, not at every redraw of the board.
  }, [left === null, world?.recent[0]?.at, woke])
  const packed = items.find((i) => i.kind === 'packed')
  const open = items.find((i) => i.kind === 'open')
  const news = items.find((i) => i.kind === 'takeoff')
  const newsAt = news?.kind === 'takeoff' ? news.at : null
  const sharing = open !== undefined && newsAt !== null

  const [turn, setTurn] = useState({ at: newsAt, n: 0 })
  // A new takeoff starts the turns over, so it is always seen as it arrives.
  if (turn.at !== newsAt) setTurn({ at: newsAt, n: 0 })
  useEffect(() => {
    if (!sharing) return
    const timer = setInterval(() => setTurn((x) => ({ at: x.at, n: x.n + 1 })), TURN_MS)
    return () => clearInterval(timer)
  }, [sharing, newsAt])

  if (!packed) return null
  const showNews = news?.kind === 'takeoff' && (!sharing || turn.n % 2 === 0)
  // Only a takeoff that has just come in pops; a line coming back for its turn fades.
  const arrived = turn.at === newsAt && turn.n === 0
  return (
    <ul className="sw-world">
      <li className="fact">
        <Icon name="box" size={24} />
        <span>{packed.text}</span>
      </li>
      {showNews ? (
        <li key={`takeoff-${news.at}`} className={arrived ? 'news fresh' : 'news'} role="status">
          <Flag country={news.country} width={36} />
          <span>{news.text}</span>
        </li>
      ) : open ? (
        <li key="open" className={sharing ? 'fact turn' : 'fact'}>
          <Icon name="house" size={24} />
          <span>{open.text}</span>
        </li>
      ) : null}
    </ul>
  )
}
