import { useSyncExternalStore } from 'react'
import { Icon } from '../art/icons.tsx'
import { audioNeedsTap, subscribeAudio, unlockAudio } from '../audio/sfx.ts'
import { useT } from '../i18n/index.tsx'

/**
 * "Tap for sound" on the TV while the browser keeps its audio locked or has suspended it again. Any tap on the
 * page unlocks it (App listens to every one), so the chip just goes when the sound comes. Never shown in a demo
 * frame whose sounds go to the demo page, or are off: `audioNeedsTap` is false there.
 */
export default function SoundChip() {
  const t = useT()
  const needed = useSyncExternalStore(subscribeAudio, audioNeedsTap, () => false)
  if (!needed) return null
  return (
    <button type="button" className="sw-soundchip" onClick={() => unlockAudio()}>
      <Icon name="speak" size={22} />
      {t('board.tapSound')}
    </button>
  )
}
