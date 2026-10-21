// The deck's palettes where the original keeps them (see Palettes); only the shown one is written, the rest being the
// ship's data.

import { OriginalPart } from './OriginalPart.ts'

import type { PalettesState } from '../../common/types.ts'

const LONG = 4

export class OriginalPalettes extends OriginalPart {
  read (): PalettesState {
    const m = this.memory
    return { shown: m.long(this.at('shownPalette')), deck: m.long(this.at('deckPalette')), other: m.long(this.at('deckPalette') + LONG), cleared: m.long(this.at('clearPalette')) }
  }

  write (values: Pick<PalettesState, 'shown'>): void {
    this.memory.setLong(this.at('shownPalette'), values.shown)
  }
}
