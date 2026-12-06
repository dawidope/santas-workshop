import type { Command } from '../../shared/protocol.ts'
import { activeElf } from '../../shared/reducer.ts'
import type { Workshop } from '../../shared/types.ts'
import { Icon } from '../art/icons.tsx'
import { useT } from '../i18n/index.tsx'
import Button from './Button.tsx'

export function hasElf(w: Workshop): boolean {
  return w.devices.some((d) => activeElf(w, d.id))
}

/**
 * Shown while no online device is the elf. The TV only announces it; other screens can step in.
 * On a phone an elf coming or going must not push the letter or Santa's sleigh down and up: a tall phone
 * keeps a place for the banner under the role bar, a short one lays it over the top of the screen (base.css).
 */
export default function NeedsElf({ workshop, tv, send }: { workshop: Workshop; tv: boolean; send: (cmd: Command) => string }) {
  const t = useT()
  const needs = !hasElf(workshop)
  if (tv) {
    return needs ? (
      <div className="sw-needs tv" role="status">
        <span className="sw-disc"><Icon name="bell" size={24} /></span>
        <b>{t('board.needsElf')}</b>
      </div>
    ) : null
  }
  return (
    <div className="sw-needs-slot">
      {needs && (
        <div className="sw-needs" role="status">
          <span className="sw-disc"><Icon name="bell" size={24} /></span>
          <b>{t('board.needsElf')}</b>
          <Button ink="white" size="md" className="onnavy" onClick={() => send({ type: 'setRole', role: 'elf' })}>
            {t('role.needsElfBe')}
          </Button>
        </div>
      )}
    </div>
  )
}
