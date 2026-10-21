// The original's two fonts (notes/ui.md) as Tenkai BitmapFonts.

import { BitmapFont } from '../../../index.ts'
import type { PictureElement } from './Pictures.ts'

// The large font's glyphs: digits, letters, then space, '.', a block, apostrophe, underscore, '?'
const GLYPHS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ .\x7f\'_?'

/** The original's fonts as Tenkai BitmapFonts: the large 8 by 8 and the small 4 by 6. */
export class OriginalFont extends BitmapFont {
  /** The large font's glyph order (also the dossier's rows of bits). */
  static get GLYPHS (): string { return GLYPHS }

  constructor (image: PictureElement, size: 'large' | 'small' = 'large') {
    super({
      image,
      cellWidth: size === 'large' ? 8 : 4,
      cellHeight: size === 'large' ? 8 : 6,
      columns: 16,
      characters: GLYPHS,
      upperCase: true,
      lineBreak: '#',
      lineHeight: size === 'large' ? 10 : 7
    })
  }
}
