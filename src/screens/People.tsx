import { useState, type FormEvent } from 'react'
import { AVATARS } from '../../shared/catalog.ts'
import type { Command } from '../../shared/protocol.ts'
import { MAX_PEOPLE, NAME_MAX } from '../../shared/rules.ts'
import type { AvatarId, Person } from '../../shared/types.ts'
import { Avatar } from '../art/avatars.tsx'
import { Icon } from '../art/icons.tsx'
import Button from '../components/Button.tsx'
import { GiftDot } from '../components/GiftDot.tsx'
import { useT, type Key } from '../i18n/index.tsx'
import { personName } from '../i18n/personName.ts'
import { usePending } from './pending.ts'

function newPersonId(): string {
  let id = 'p_'
  while (id.length < 12) id += Math.random().toString(36).slice(2)
  return id.slice(0, 12)
}

/** "Who's writing?": pick a household member or add yourself with a name and one of eight animals. */
interface Props {
  people: Person[]
  send: (cmd: Command) => string
  /** Whether a gift waits for this person: their face then wears the pink gift stamp. */
  gift?: (personId: string) => boolean
}

export default function People({ people, send, gift }: Props) {
  const t = useT()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState<AvatarId>(() => AVATARS.find((a) => !people.some((p) => p.avatar === a)) ?? AVATARS[0])
  const form = adding || people.length === 0
  // One tap makes one person: after the first Save the button waits until the state brings that person back
  // (which also takes this screen away). If they have not come after a few seconds, the Save was refused or
  // lost: the button wakes up again and a line says so.
  const [saving, setSaving] = useState<Person | null>(null)
  const saved = saving !== null && people.some((p) => p.id === saving.id)
  const { state, begin } = usePending(saved)

  const save = (e: FormEvent) => {
    e.preventDefault()
    const clean = name.trim().slice(0, NAME_MAX)
    if (!clean || !begin()) return
    // The same person tried again keeps their id, so a first Save that did get through cannot make them twice.
    const id = saving && saving.name === clean && saving.avatar === avatar ? saving.id : newPersonId()
    const person = { id, name: clean, avatar }
    setSaving(person)
    send({ type: 'addPerson', person })
  }

  return (
    <div className="sw-people">
      <h1>{t('join.who')}</h1>
      {form ? (
        <form className="sw-addform" onSubmit={save}>
          <label>
            {t('join.name')}
            <input className="sw-field" value={name} maxLength={NAME_MAX} autoComplete="off" autoCapitalize="words" spellCheck={false} enterKeyHint="done" onChange={(e) => setName(e.target.value)} />
          </label>
          <div role="group" aria-labelledby="sw-avlabel" style={{ display: 'grid', gap: 10 }}>
            <b id="sw-avlabel" className="sw-note" style={{ fontSize: 17 }}>{t('join.pickAvatar')}</b>
            <div className="sw-avgrid">
              {AVATARS.map((id) => (
                <button key={id} type="button" className={id === avatar ? 'sw-avpick on' : 'sw-avpick'} aria-pressed={id === avatar} aria-label={t(`avatar.${id}` as Key)} onClick={() => setAvatar(id)}>
                  <Avatar id={id} size={64} />
                  {id === avatar && <i className="sw-stampdot"><Icon name="check" size={16} /></i>}
                </button>
              ))}
            </div>
          </div>
          <div className="sw-formend">
            {/* Said in a bubble under the buttons, so they keep their place. */}
            {state === 'retry' && <p className="note" role="status">{t('join.retry')}</p>}
            {people.length > 0 && <Button ink="plain" onClick={() => setAdding(false)}>{t('join.back')}</Button>}
            <Button type="submit" disabled={name.trim() === '' || state === 'waiting' || state === 'done'}>{t('join.save')}</Button>
          </div>
        </form>
      ) : (
        <div className="sw-faces">
          {people.map((p) => (
            <button key={p.id} type="button" className="sw-face" onClick={() => send({ type: 'selectPerson', personId: p.id })}>
              <span className="pic">
                <Avatar id={p.avatar} size={104} />
                {gift?.(p.id) && <GiftDot size={44} />}
              </span>
              <b>{personName(p, t)}</b>
              {gift?.(p.id) && <span className="sw-vh">{t('letters.giftWaiting')}</span>}
            </button>
          ))}
          {people.length < MAX_PEOPLE && (
            <button type="button" className="sw-face add" onClick={() => setAdding(true)}>
              <i className="slot" />
              <b>{t('join.add')}</b>
            </button>
          )}
        </div>
      )}
    </div>
  )
}
