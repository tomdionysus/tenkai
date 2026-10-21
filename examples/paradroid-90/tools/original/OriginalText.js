// The text cursor where the original keeps it (see TextCursor): its words, the saved place and font, each row's
// colours and waves.

import { OriginalPart } from './OriginalPart.js'
import { TextCursor } from '../../remake/src/TextCursor.js'

// The colours on a row
const ROW_COLOURS = 16
const WAVES = ['waveDown', 'waveAcross', 'waves']

export class OriginalText extends OriginalPart {
  place (k) { return this.at('text' + k[0].toUpperCase() + k.slice(1)) }

  read () {
    const m = this.memory
    const out = { saved: m.long(this.at('textSaved')), fontAt: m.long(this.at('textFont')) }
    for (const k of TextCursor.SIXTEEN_BIT) out[k] = m.word(this.place(k))
    out.colours = Array.from({ length: TextCursor.ROWS * ROW_COLOURS }, (_, i) => m.byte(this.at('textColours') + i))
    for (const k of WAVES) out[k] = this.words(this.place(k), TextCursor.ROWS)
    return out
  }

  write (values) {
    const m = this.memory
    m.setLong(this.at('textSaved'), values.saved)
    m.setLong(this.at('textFont'), values.fontAt)
    for (const k of TextCursor.SIXTEEN_BIT) m.setWord(this.place(k), values[k])
    values.colours.forEach((v, i) => m.setByte(this.at('textColours') + i, v))
    for (const k of WAVES) values[k].forEach((v, i) => m.setWord(this.place(k) + i * 2, v))
  }
}
