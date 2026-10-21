// The original's text blocks (screens.json textBlocks) on Tenkai's TextBlocks: a window's words laid out by the
// block's items with the values the window gives by name (param1-6, money, fund.*, rows[i]...). Wrapped text runs
// the block's width less 5 from where it starts, as the original's does; a block starts in colour 12; in a window
// its colours are the window's.

import { TextBlocks } from '../../../../index.js'

export class TextBlock extends TextBlocks {
  static get MARGIN () { return 5 }

  /**
   * @param {object} options
   * @param {object} options.blocks screens.json's textBlocks
   * @param {TextPainter} options.text
   */
  constructor ({ blocks, text }) {
    super({ blocks, text: text.laid.game, words: (n) => text.text(n), colours: text.colours(true), margin: TextBlock.MARGIN, startColour: 12 })
    this.painter = text
  }

  /**
   * A block drawn with its values.
   * @param {object} options { window: whether its colours are a window's (default true), font }
   */
  draw (surface, name, values = {}, { window = true, font = 'game' } = {}) {
    super.draw(surface, name, values, { text: this.painter.laid[font], colours: this.painter.colours(window) })
  }
}
