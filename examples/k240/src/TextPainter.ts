// Text as the original writes it, on Tenkai's IndexedText: a font by name, a colour number, lines ten pixels apart,
// centred within a width or wrapped at one, numbers right-aligned in so many places. In a window the colours are
// the window's (16 up). The original has two fonts: 'game', the default, in play and in every window; 'window', the
// bold one, only on the setup, Sci-Tek, alien choice, intelligence reports and outro screens (they pass
// font: 'window').

import { IndexedText } from '../../../index.ts'
import type { IndexedFont, IndexedSurface } from '../../../index.ts'
import type { TextsData } from '../common/types.ts'

/** How a text is written: its colour number, its font, a width to centre in or wrap at, whether in a window. */
export interface TextOptions {
  colour?: number
  font?: string
  centre?: number
  wrap?: number
  window?: boolean
}

/** The options of a {@link TextPainter}. */
export interface TextPainterOptions {
  fonts: Record<string, IndexedFont>
  texts: TextsData
}

export class TextPainter {
  declare fonts: Record<string, IndexedFont>
  declare texts: TextsData
  /** Each font laid out as Tenkai's IndexedText, by name. */
  declare laid: Record<string, IndexedText>

  /**
   * @param options
   * @param options.fonts { game, window }: IndexedFonts
   * @param options.texts The game's texts by number
   */
  constructor ({ fonts, texts }: TextPainterOptions) {
    this.fonts = fonts
    this.texts = texts
    this.laid = {}
    for (const [name, font] of Object.entries(fonts)) this.laid[name] = new IndexedText({ font, lineHeight: TextPainter.LINE })
  }

  static get LINE (): number { return 10 }

  /** A text by its number ('' for none). */
  text (number: number | string): string {
    return this.texts[number] || ''
  }

  width (s: string | number, font = 'game'): number {
    return this.fonts[font].measure(s)
  }

  /** The font's colours for a colour number: its ink, 16 up in a window. */
  colours (window = true): (colour: number) => { ink: number } {
    return (colour) => ({ ink: window ? colour + 16 : colour })
  }

  /**
   * Draws a string: `\n` starts a line 10 lower at x; `centre` a width to centre each line in; `wrap` a width to
   * break lines at spaces within.
   * @returns the y after the last line
   */
  draw (surface: IndexedSurface, s: string | number, x: number, y: number, { colour = 12, font = 'game', centre = 0, wrap = 0, window = true }: TextOptions = {}): number {
    return this.laid[font].draw(surface, s, x, y, { colours: this.colours(window)(colour), centre, wrap })
  }

  /** A number right-aligned in `digits` places (leading places blank). */
  number (surface: IndexedSurface, n: number, x: number, y: number, digits: number, { colour = 12, font = 'game', window = true }: TextOptions = {}): number {
    return this.laid[font].number(surface, n, x, y, digits, { colours: this.colours(window)(colour) })
  }
}
