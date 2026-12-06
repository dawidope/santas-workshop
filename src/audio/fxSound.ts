import type { Fx } from '../../shared/protocol.ts'
import type { Role } from '../../shared/types.ts'
import type { SoundId } from './sfx.ts'

export interface FxCtx {
  role: Role | null; myLetterIds: Set<string>; quiet: boolean; loud: boolean
  /** With no TV in the room, this screen plays the flight itself, full screen. */
  watching?: boolean
}

export function fxSound(fx: Fx, ctx: FxCtx): SoundId | null {
  if (ctx.quiet) return null
  const { role } = ctx
  const station = role === 'board' || role === 'elf'
  switch (fx.kind) {
    case 'newLetter': return station ? 'bell' : null
    case 'packed': return role === 'elf' || (role === 'board' && ctx.loud) ? 'pop' : null
    case 'inSleigh': return station ? 'stamp' : null
    case 'sleighFull': return station || role === 'santa' ? 'jingle' : null
    case 'takeoff': return role ? 'whoosh' : null
    case 'landed': return role === 'board' || role === 'santa' ? 'chime' : null
    case 'delivered':
      return role === 'santa' || (role === 'letters' && !!fx.letterId && ctx.myLetterIds.has(fx.letterId)) ? 'chime' : null
    case 'thanked': return role === 'board' ? 'bell' : null
    // The gift lands where the flight is watched. Santa's own phone pops when he taps, without waiting for the server.
    case 'dropped': return role === 'board' || (role === 'elf' && ctx.watching === true) ? 'pop' : null
  }
}
