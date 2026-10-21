// The view over the deck where the original keeps it (see View): its words, and the ring's next map row from the
// map's address (none before a deck's first).

import { OriginalPart } from './OriginalPart.js'
import { View } from './View.js'

const PLACES = {
  x: 'scrollX',
  y: 'scrollY',
  step: 'scrollStep',
  topLimit: 'scrollTopLimit',
  ringTop: 'ringTop',
  rowsToDraw: 'rowsToDraw',
  rowTop: 'viewRowTop',
  rowBottom: 'viewRowBottom',
  ringRowTop: 'ringRowTop'
}
// A map row's bytes
const MAP_ROW = 0xa0

export class OriginalView extends OriginalPart {
  read () {
    const m = this.memory
    const out = {}
    for (const k of View.SIXTEEN_BIT) out[k] = m.word(this.at(PLACES[k]))
    const ring = m.long(this.at('ringRow'))
    out.ringRow = ring ? ((ring - m.long(this.at('deckMap'))) | 0) / MAP_ROW : null
    return out
  }

  write (values) {
    const m = this.memory
    for (const k of View.SIXTEEN_BIT) m.setWord(this.at(PLACES[k]), values[k])
    m.setLong(this.at('ringRow'), values.ringRow === null ? 0 : m.long(this.at('deckMap')) + values.ringRow * MAP_ROW)
  }
}
