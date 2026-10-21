// The original's fonts as the page draws with them (src/OriginalFont.js): the large 8 by 8 and the small 4 by 6
// as Tenkai BitmapFonts from their pictures, and the label font from the dossier's rows of bits, made once and
// shared by every screen.

import { BitmapFont } from '../../../../index.js'
import { OriginalFont } from './OriginalFont.js'

export class Fonts {
  /**
   * @param {Pictures} pictures The large font cleaned already
   * @param {number[]} glyphBits The dossier's glyphs as rows of bits, cleaned
   */
  constructor (pictures, glyphBits) {
    this.large = new OriginalFont(pictures.element('font'))
    this.small = new OriginalFont(pictures.element('fontSmall'), 'small')
    this.label = BitmapFont.fromBits({ bits: glyphBits, cellWidth: 8, cellHeight: 8, characters: OriginalFont.GLYPHS, upperCase: true })
  }

  /** The large and small fonts as the screens take them. */
  get pair () {
    return { large: this.large, small: this.small }
  }
}
