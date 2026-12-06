import { useEffect, useId, useRef, useState } from 'react'
import { sleighCount } from '../../shared/reducer.ts'
import type { Role, Workshop } from '../../shared/types.ts'
import { SleighArt } from '../art/scene.tsx'
import { useT } from '../i18n/index.tsx'
import type { RoleScreenProps } from '../screens/types.ts'
import { takeoffLook, wiggle } from '../screens/elfDesk.ts'
import { markLocalTakeoff, useFlightStrip } from '../useLocalFlight.ts'
import '../styles/sleighstrip.css'
import Button from './Button.tsx'

type Props = { workshop: Workshop; role: Role } & Pick<RoleScreenProps, 'send' | 'serverNow'> & {
  /** Counts the taps on a pale button elsewhere on the screen that a full sleigh answers: each makes the count wiggle. */
  nudge?: number
}

/**
 * The sleigh at the bottom of the elf's and Santa's screens: how many gifts are in, and the
 * "Take off!" button. The button is always there, so the strip never changes its height: printed pale while
 * the sleigh is empty, half-lit (and pressable) while there is room left, and only a full sleigh makes it glow
 * and hop. A tap on the pale button makes the count wiggle: that is what is missing.
 *
 * While this screen's own flight is collapsed (`LocalFlight`), the strip is the way back to it.
 */
export default function SleighStrip({ workshop, role, send, serverNow, nudge = 0 }: Props) {
  const t = useT()
  const n = sleighCount(workshop)
  const m = workshop.settings.sleighSize
  const flight = workshop.flight
  const flying = flight !== null
  const { full, left } = takeoffLook(n, m)
  const tvOn = workshop.devices.some((d) => d.online && d.role === 'board')
  const strip = useFlightStrip()
  const watch = flight && strip && strip.round === flight.round ? strip.open : null

  // A gift that has just been loaded makes the sleigh dip and bounce once.
  const [loads, setLoads] = useState(0)
  const seen = useRef(n)
  useEffect(() => {
    if (n > seen.current) setLoads((x) => x + 1)
    seen.current = n
  }, [n])

  // Nothing to fly, or already flying: the button is pale, and a tap on it makes the words beside it wiggle.
  const pale = flying || n === 0
  const [missed, setMissed] = useState(0)
  const takeOff = () => {
    if (pale) { setMissed((x) => x + 1); return }
    // Remember that this screen pressed the button: with no TV in the room it plays the flight itself.
    markLocalTakeoff(workshop.round, serverNow(), role)
    send({ type: 'takeOff' })
  }

  const count = t('sleigh.count', { n, m })
  const txtId = useId()
  // With a TV on, the TV is the one that calls for the shout.
  const shout = full && !flying && !tvOn
  const inAir = flying ? workshop.letters.filter((l) => l.round === flight.round).length : 0
  const look = flying ? 'flying' : full ? 'full' : n > 0 ? 'half' : ''

  return (
    <section className={['sw-sleigh', look, watch ? 'watch' : ''].filter(Boolean).join(' ')} onClick={watch ?? undefined}>
      <i className="s a" /><i className="s b" /><i className="s c" /><i className="s d" />
      <span className="art">
        <span key={loads} className={loads > 0 ? 'dip' : undefined}>
          <SleighArt gifts={flying ? inAir : n} capacity={flying ? Math.max(inAir, 1) : m} />
        </span>
      </span>
      <p className={['txt', wiggle(missed + nudge)].filter(Boolean).join(' ')} role="status" id={txtId}>
        {flying ? (
          <>
            <b>{t('sleigh.flyingNow')}</b>
            {n > 0 && <small>{count}</small>}
          </>
        ) : shout ? (
          <>
            <b className="long">{t('sleigh.full')}</b>
            <small>{count}</small>
          </>
        ) : (
          <>
            <b>{count}</b>
            {!full && <small>{t('sleigh.left', { n: left })}</small>}
          </>
        )}
      </p>
      {watch ? (
        <Button ink="yellow" icon="sleigh" className="go" onClick={(e) => { e.stopPropagation(); watch() }}>{t('sleigh.watch')}</Button>
      ) : (
        // The words beside it ("0 of 3 in the sleigh", "Flying!") are why the button cannot be pressed yet. It is
        // not `disabled`: a tap on it still has to be heard, to point at those words.
        <Button ink="yellow" icon="sleigh" className="go" aria-disabled={pale || undefined} aria-describedby={txtId} onClick={takeOff}>
          {t('sleigh.takeoff')}
        </Button>
      )}
    </section>
  )
}
