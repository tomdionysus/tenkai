// The deck's palettes where the original keeps them (see Palettes); only the shown one is written, the rest being the
// ship's data.

import { OriginalPart } from './OriginalPart.js'

const LONG = 4

export class OriginalPalettes extends OriginalPart {
  read () {
    const m = this.memory
    return { shown: m.long(this.at('shownPalette')), deck: m.long(this.at('deckPalette')), other: m.long(this.at('deckPalette') + LONG), cleared: m.long(this.at('clearPalette')) }
  }

  write (values) {
    this.memory.setLong(this.at('shownPalette'), values.shown)
  }
}
