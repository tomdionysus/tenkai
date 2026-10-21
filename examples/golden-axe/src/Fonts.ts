// The arcade's bitmap fonts (data/font.png, made from assets/font.png with the cell backgrounds removed) as four
// Tenkai BitmapFonts on the one sheet: 16 by 16 glyphs on an 18 pixel pitch in blue and orange, and 8 by 8 on a 9
// pixel pitch in blue and orange. Glyphs are in ASCII order from space; lower case is drawn as upper case.

import { BitmapFont } from '../../../index.ts'
import type { BitmapFontDrawOptions } from '../../../lib/BitmapFont.ts'
import type { PictureSource } from '../../../lib/types.ts'

// The 64 characters from space, in the sheet's order
const CHARACTERS = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_'

/** The fonts by name. */
export type FontName = 'bigBlue' | 'bigOrange' | 'blue' | 'orange'

export class Fonts {
  declare bigBlue: BitmapFont
  declare bigOrange: BitmapFont
  declare blue: BitmapFont
  declare orange: BitmapFont

  /**
   * @param image The font sheet
   */
  constructor (image: PictureSource) {
    const font = (size: number, pitch: number, originY: number): BitmapFont => new BitmapFont({ image, cellWidth: size, cellHeight: size, pitchX: pitch, pitchY: pitch, originY, columns: 16, characters: CHARACTERS, upperCase: true })
    this.bigBlue = font(16, 18, 0)
    this.bigOrange = font(16, 18, 72)
    this.blue = font(8, 9, 146)
    this.orange = font(8, 9, 182)
  }

  /**
   * Text at (x, y) in a font by name ('blue', 'orange', 'bigBlue', 'bigOrange'), aligned 'left', 'center' or
   * 'right' of x.
   */
  draw (context: CanvasRenderingContext2D, text: string | number, x: number, y: number, name: FontName = 'blue', align: BitmapFontDrawOptions['align'] = 'left'): void {
    this[name].draw(context, String(text), Math.round(x), Math.round(y), { align })
  }
}
