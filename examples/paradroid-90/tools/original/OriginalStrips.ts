// The contact strips where the original keeps them (see ContactStrips): a long mask for each strip across and down.

import { OriginalPart } from './OriginalPart.ts'
import { ContactStrips } from './ContactStrips.ts'

import type { StripsState } from '../../common/types.ts'

const LONG = 4

export class OriginalStrips extends OriginalPart {
  read (): StripsState {
    const m = this.memory
    const masks = (place: string, n: number): number[] => Array.from({ length: n }, (_, i) => m.long(this.at(place) + i * LONG))
    return { across: masks('contactsAcross', ContactStrips.ACROSS), down: masks('contactsDown', ContactStrips.DOWN) }
  }

  write (values: StripsState): void {
    const m = this.memory
    values.across.forEach((v, i) => m.setLong(this.at('contactsAcross') + i * LONG, v))
    values.down.forEach((v, i) => m.setLong(this.at('contactsDown') + i * LONG, v))
  }
}
