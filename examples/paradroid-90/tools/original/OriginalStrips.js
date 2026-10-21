// The contact strips where the original keeps them (see ContactStrips): a long mask for each strip across and down.

import { OriginalPart } from './OriginalPart.js'
import { ContactStrips } from './ContactStrips.js'

const LONG = 4

export class OriginalStrips extends OriginalPart {
  read () {
    const m = this.memory
    const masks = (place, n) => Array.from({ length: n }, (_, i) => m.long(this.at(place) + i * LONG))
    return { across: masks('contactsAcross', ContactStrips.ACROSS), down: masks('contactsDown', ContactStrips.DOWN) }
  }

  write (values) {
    const m = this.memory
    values.across.forEach((v, i) => m.setLong(this.at('contactsAcross') + i * LONG, v))
    values.down.forEach((v, i) => m.setLong(this.at('contactsDown') + i * LONG, v))
  }
}
