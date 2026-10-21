// The text cursor where the original keeps it (see TextCursor): its words, the saved place and font, each row's
// colours and waves.

import { OriginalPart } from './OriginalPart.ts'
import { TextCursor } from '../../common/TextCursor.ts'

// The colours on a row
import type { TextCursorValues } from '../../common/types.ts'

/** The text cursor as the original keeps it: its font by its place. */
export type OriginalTextValues = Omit<TextCursorValues, 'font'> & { fontAt: number }

const ROW_COLOURS = 16
const WAVES = ['waveDown', 'waveAcross', 'waves'] as const

export class OriginalText extends OriginalPart {
  place (k: string): number { return this.at('text' + k[0].toUpperCase() + k.slice(1)) }

  read (): OriginalTextValues {
    const m = this.memory
    const out: Partial<OriginalTextValues> = { saved: m.long(this.at('textSaved')), fontAt: m.long(this.at('textFont')) }
    for (const k of TextCursor.SIXTEEN_BIT) out[k] = m.word(this.place(k))
    out.colours = Array.from({ length: TextCursor.ROWS * ROW_COLOURS }, (_, i) => m.byte(this.at('textColours') + i))
    for (const k of WAVES) out[k] = this.words(this.place(k), TextCursor.ROWS)
    return out as OriginalTextValues
  }

  write (values: OriginalTextValues): void {
    const m = this.memory
    m.setLong(this.at('textSaved'), values.saved)
    m.setLong(this.at('textFont'), values.fontAt)
    for (const k of TextCursor.SIXTEEN_BIT) m.setWord(this.place(k), values[k])
    values.colours.forEach((v, i) => m.setByte(this.at('textColours') + i, v))
    for (const k of WAVES) values[k].forEach((v, i) => m.setWord(this.place(k) + i * 2, v))
  }
}
