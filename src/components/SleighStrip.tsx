import { useEffect, useId, useRef, useState } from 'react'
import { sleighCount } from '../../shared/reducer.ts'
import type { Role, Workshop } from '../../shared/types.ts'
import { SleighArt } from '../art/scene.tsx'
import { useT } from '../i18n/index.tsx'
import type { RoleScreenProps } from '../screens/types.ts'
import { markLocalTakeoff } from '../useLocalFlight.ts'
import '../styles/sleighstrip.css'
import Button from './Button.tsx'

/**
 * The sleigh at the bottom of the elf's and Santa's screens: how many gifts are in, and the
 * "Take off!" button. The button is always there, printed pale until there is a gift to fly,
 * so the strip never changes its height. A full sleigh makes the button call with a ring of light.
 */
export default function SleighStrip({ workshop, role, send, serverNow }: { workshop: Workshop; role: Role } & Pick<RoleScreenProps, 'send' | 'serverNow'>) {
  const t = useT()
  const n = sleighCount(workshop)
  const m = workshop.settings.sleighSize
  const flight = workshop.flight
  const flying = flight !== null
  const full = n >= m
  const tvOn = workshop.devices.some((d) => d.online && d.role === 'board')

  // A gift that has just been loaded makes the sleigh dip and bounce once.
  const [loads, setLoads] = useState(0)
  const seen = useRef(n)
  useEffect(() => {
    if (n > seen.current) setLoads((x) => x + 1)
    seen.current = n
  }, [n])

  // Remember that this screen pressed the button: with no TV in the room it plays the flight itself.
  const takeOff = () => {
    markLocalTakeoff(workshop.round, serverNow(), role)
    send({ type: 'takeOff' })
  }

  const count = t('sleigh.count', { n, m })
  const txtId = useId()
  // With a TV on, the TV is the one that calls for the shout.
  const shout = full && !flying && !tvOn
  const inAir = flying ? workshop.letters.filter((l) => l.round === flight.round).length : 0

  return (
    <section className={['sw-sleigh', full && !flying ? 'full' : '', flying ? 'flying' : ''].filter(Boolean).join(' ')}>
      <i className="s a" /><i className="s b" /><i className="s c" /><i className="s d" />
      <span className="art">
        <span key={loads} className={loads > 0 ? 'dip' : undefined}>
          <SleighArt gifts={flying ? inAir : n} capacity={flying ? Math.max(inAir, 1) : m} />
        </span>
      </span>
      <p className="txt" role="status" id={txtId}>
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
          <b>{count}</b>
        )}
      </p>
      {/* The words beside it ("0 of 3 in the sleigh", "Flying!") are why the button cannot be pressed yet. */}
      <Button ink="yellow" icon="sleigh" className="go" disabled={flying || n === 0} aria-describedby={txtId} onClick={takeOff}>
        {t('sleigh.takeoff')}
      </Button>
    </section>
  )
}
