// The music's words where the sound driver keeps them (see Music): the driver's, so not in the census.

import { OriginalPart } from './OriginalPart.ts'
import type { MusicState } from '../../common/types.ts'

export class OriginalMusic extends OriginalPart {
  read (): MusicState {
    const m = this.memory
    return { number: m.word(this.at('music')), volumeTarget: m.word(this.at('volumeTarget')), volumeStep: m.word(this.at('volumeStep')), playing: m.byte(this.at('musicPlaying')) }
  }
}
