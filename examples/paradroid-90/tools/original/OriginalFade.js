// The screen's fade where the original keeps it (see Fade): its words, and the palette faded.

import { OriginalPart } from './OriginalPart.js'
import { Fade } from './Fade.js'

export class OriginalFade extends OriginalPart {
  place (k) { return this.at('fade' + k[0].toUpperCase() + k.slice(1)) }

  read () {
    const m = this.memory
    const out = {}
    for (const k of Fade.SIXTEEN_BIT) out[k] = m.word(this.place(k))
    out.palette = m.long(this.at('fadePalette'))
    return out
  }

  write (values) {
    const m = this.memory
    for (const k of Fade.SIXTEEN_BIT) m.setWord(this.place(k), values[k])
    m.setLong(this.at('fadePalette'), values.palette)
  }
}
