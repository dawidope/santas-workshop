import { activeElf } from '../../shared/reducer.ts'
import type { Role, Workshop } from '../../shared/types.ts'
import { Icon } from '../art/icons.tsx'
import { useT } from '../i18n/index.tsx'

export function hasElf(w: Workshop): boolean {
  return w.devices.some((d) => activeElf(w, d.id))
}

export type NeedsElfMode = 'announce' | 'note' | 'slot' | 'none'

/**
 * How a screen says that no elf is online. No screen offers a "Be the elf" button: on a child's phone it was the
 * brightest thing in front of someone who cannot read it, and one tap took the letter away. Becoming the elf goes
 * through the role picker. The board announces it in large print; the child's phone gets one small line. Santa's
 * phone keeps that line's row but leaves it empty (`slot`): its own big heading already says "No elf yet".
 */
export function needsElfMode(role: Role | null): NeedsElfMode {
  if (role === null || role === 'elf') return 'none'
  if (role === 'santa') return 'slot'
  return role === 'board' ? 'announce' : 'note'
}

/**
 * Shown while no online device is the elf. On a phone it is one small line in a row of its own under the role bar.
 * The row is always there, elf or no elf, so nothing under it moves and the line never lies over the screen.
 */
export default function NeedsElf({ workshop, role }: { workshop: Workshop; role: Role | null }) {
  const t = useT()
  const mode = needsElfMode(role)
  if (mode === 'none') return null
  const needs = !hasElf(workshop)
  if (mode === 'announce') {
    return needs ? (
      <div className="sw-needs tv" role="status">
        <span className="sw-disc"><Icon name="bell" size={24} /></span>
        <b>{t('board.needsElf')}</b>
      </div>
    ) : null
  }
  return (
    <div className="sw-elfnote-slot">
      {needs && mode === 'note' && (
        <p className="sw-elfnote" role="status">
          <i><Icon name="bell" size={14} /></i>
          {t('role.noElf')}
        </p>
      )}
    </div>
  )
}
