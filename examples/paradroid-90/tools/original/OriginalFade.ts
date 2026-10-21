// The screen's fade where the original keeps it (see Fade): its words, and the palette faded.

import { OriginalPart } from './OriginalPart.ts'
import { Fade } from './Fade.ts'

import type { FadeState } from '../../common/types.ts'

export class OriginalFade extends OriginalPart {
  place (k: string): number { return this.at('fade' + k[0].toUpperCase() + k.slice(1)) }

  read (): FadeState {
    const m = this.memory
    const out: Partial<FadeState> = {}
    for (const k of Fade.SIXTEEN_BIT) out[k] = m.word(this.place(k))
    out.palette = m.long(this.at('fadePalette'))
    return out as FadeState
  }

  write (values: FadeState): void {
    const m = this.memory
    for (const k of Fade.SIXTEEN_BIT) m.setWord(this.place(k), values[k])
    m.setLong(this.at('fadePalette'), values.palette)
  }
}
