// The arcade's bitmap fonts (build/font.png, made from assets/font.png with the cell backgrounds removed) as four
// Tenkai BitmapFonts on the one sheet: 16 by 16 glyphs on an 18 pixel pitch in blue and orange, and 8 by 8 on a 9
// pixel pitch in blue and orange. Glyphs are in ASCII order from space; lower case is drawn as upper case.

import { BitmapFont } from '../../../index.js'

// The 64 characters from space, in the sheet's order
const CHARACTERS = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_'

export class Fonts {
  /**
   * @param {HTMLImageElement|Asset} image The font sheet
   */
  constructor (image) {
    const font = (size, pitch, originY) => new BitmapFont({ image, cellWidth: size, cellHeight: size, pitchX: pitch, pitchY: pitch, originY, columns: 16, characters: CHARACTERS, upperCase: true })
    this.bigBlue = font(16, 18, 0)
    this.bigOrange = font(16, 18, 72)
    this.blue = font(8, 9, 146)
    this.orange = font(8, 9, 182)
  }

  /**
   * Text at (x, y) in a font by name ('blue', 'orange', 'bigBlue', 'bigOrange'), aligned 'left', 'center' or
   * 'right' of x.
   */
  draw (context, text, x, y, name = 'blue', align = 'left') {
    this[name].draw(context, String(text), Math.round(x), Math.round(y), { align })
  }
}
