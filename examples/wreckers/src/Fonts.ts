// The original's fonts as the page draws with them (src/OriginalFont.ts): the large 8 by 8 and the small 4 by 6
// as Tenkai BitmapFonts from their pictures, and the label font from the dossier's rows of bits, made once and
// shared by every screen.

import { BitmapFont } from '../../../index.ts'
import { OriginalFont } from './OriginalFont.ts'
import type { Pictures } from './Pictures.ts'

/** The large and small fonts as the screens take them. */
export interface FontPair {
  large: OriginalFont
  small: OriginalFont
}

export class Fonts {
  declare large: OriginalFont
  declare small: OriginalFont
  declare label: BitmapFont

  /**
   * @param pictures The large font cleaned already
   * @param glyphBits The dossier's glyphs as rows of bits, cleaned
   */
  constructor (pictures: Pictures, glyphBits: Array<number[] | null>) {
    this.large = new OriginalFont(pictures.element('font'))
    this.small = new OriginalFont(pictures.element('fontSmall'), 'small')
    this.label = BitmapFont.fromBits({ bits: glyphBits, cellWidth: 8, cellHeight: 8, characters: OriginalFont.GLYPHS, upperCase: true })
  }

  /** The large and small fonts as the screens take them. */
  get pair (): FontPair {
    return { large: this.large, small: this.small }
  }
}
