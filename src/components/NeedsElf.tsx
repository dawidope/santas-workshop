import type { Command } from '../../shared/protocol.ts'
import { activeElf } from '../../shared/reducer.ts'
import type { Role, Workshop } from '../../shared/types.ts'
import { Icon } from '../art/icons.tsx'
import { useT } from '../i18n/index.tsx'
import Button from './Button.tsx'

export function hasElf(w: Workshop): boolean {
  return w.devices.some((d) => activeElf(w, d.id))
}

export type NeedsElfMode = 'button' | 'note' | 'none'

/**
 * How a screen says that no elf is online. The child's phone and Santa's phone only say it: a "Be the elf" button
 * there is the brightest thing on a screen held by someone who cannot read it, and one tap takes the letter away.
 * The board may offer the button. A demo frame never does: the demo page around it owns the roles.
 */
export function needsElfMode(role: Role | null, frame: boolean): NeedsElfMode {
  if (role === null || role === 'elf') return 'none'
  if (role === 'board' && !frame) return 'button'
  return 'note'
}

interface Props {
  workshop: Workshop
  role: Role | null
  frame: boolean
  send: (cmd: Command) => string
}

/**
 * Shown while no online device is the elf. On a phone it is one small line in a row of its own under the role bar.
 * The row is always there, elf or no elf, so nothing under it moves and the line never lies over the screen.
 */
export default function NeedsElf({ workshop, role, frame, send }: Props) {
  const t = useT()
  const mode = needsElfMode(role, frame)
  if (mode === 'none') return null
  const needs = !hasElf(workshop)
  if (role === 'board') {
    return needs ? (
      <div className="sw-needs tv" role="status">
        <span className="sw-disc"><Icon name="bell" size={24} /></span>
        <b>{t('board.needsElf')}</b>
        {mode === 'button' && (
          <Button ink="white" size="md" className="onnavy" onClick={() => send({ type: 'setRole', role: 'elf' })}>
            {t('role.needsElfBe')}
          </Button>
        )}
      </div>
    ) : null
  }
  return (
    <div className="sw-elfnote-slot">
      {needs && (
        <p className="sw-elfnote" role="status">
          <i><Icon name="bell" size={14} /></i>
          {t('role.noElf')}
        </p>
      )}
    </div>
  )
}
