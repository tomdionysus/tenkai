// The original's text blocks (screens.json textBlocks) on Tenkai's TextBlocks: a window's words laid out by the
// block's items with the values the window gives by name (param1-6, money, fund.*, rows[i]...). Wrapped text runs
// the block's width less 5 from where it starts, as the original's does; a block starts in colour 12; in a window
// its colours are the window's.

import { TextBlocks } from '../../../index.ts'
import type { IndexedSurface, TextBlockDrawOptions, TextValues } from '../../../index.ts'
import type { TextBlockLayout } from '../common/types.ts'
import type { TextPainter } from './TextPainter.ts'

/** The options of a {@link TextBlock}. */
export interface TextBlockOptions {
  blocks: Record<string, TextBlockLayout>
  text: TextPainter
}

/** How a block is drawn: in a window's colours (default true), and its font (the text and colours are the painter's). */
export interface BlockDrawOptions extends TextBlockDrawOptions {
  window?: boolean
  font?: string
}

export class TextBlock extends TextBlocks {
  declare painter: TextPainter

  static get MARGIN (): number { return 5 }

  /**
   * @param options
   * @param options.blocks screens.json's textBlocks
   * @param options.text
   */
  constructor ({ blocks, text }: TextBlockOptions) {
    super({ blocks, text: text.laid.game, words: (n) => text.text(n), colours: text.colours(true), margin: TextBlock.MARGIN, startColour: 12 })
    this.painter = text
  }

  /**
   * A block drawn with its values.
   * @param surface
   * @param name
   * @param values
   * @param options { window: whether its colours are a window's (default true), font }
   */
  draw (surface: IndexedSurface, name: string, values: TextValues = {}, { window = true, font = 'game' }: BlockDrawOptions = {}): void {
    super.draw(surface, name, values, { text: this.painter.laid[font], colours: this.painter.colours(window) })
  }
}
