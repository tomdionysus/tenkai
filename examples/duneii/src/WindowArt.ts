// How the original draws its windows over the play screen (Options, its saved games, Game controls): raised boxes
// with dark bottom and right edges, two pixels each, under light top and left ones whose outer line runs the whole
// side and inner line stops a pixel short; and words in NEW8P, green with their shadow, a pixel apart, whose letters'
// top row is a row below where the font draws. In the play screen's palette.

import type { IndexedFont, IndexedSurface } from '../../../index.ts'

/** The options of a {@link WindowArt}. */
export interface WindowArtOptions {
  font: IndexedFont
}

/** How words line up on their x: from it, ending at it, or centred on it. */
export type Align = 'left' | 'center' | 'right'

export class WindowArt {
  declare font: IndexedFont

  /**
   * @param options
   * @param options.font NEW8P (Assets.messageFont)
   */
  constructor ({ font }: WindowArtOptions) {
    this.font = font
  }

  // The play screen's palette
  static get FILL () { return 16 }
  static get LIGHT () { return 28 }
  static get DARK () { return 20 }
  static get INK () { return 21 }
  static get SHADOW () { return 31 }
  static get FONT_TOP () { return 1 }
  static get SPACING () { return 1 }

  raised (frame: IndexedSurface, x: number, y: number, w: number, h: number): void {
    frame.fill(x, y, w, h, WindowArt.FILL)
    frame.fill(x, y + h - 2, w, 2, WindowArt.DARK)
    frame.fill(x + w - 2, y, 2, h, WindowArt.DARK)
    frame.fill(x, y, w, 1, WindowArt.LIGHT)
    frame.fill(x, y + 1, w - 1, 1, WindowArt.LIGHT)
    frame.fill(x, y, 1, h, WindowArt.LIGHT)
    frame.fill(x + 1, y, 1, h - 1, WindowArt.LIGHT)
  }

  /** The words' width as drawn. */
  measure (words: string | number): number {
    return this.font.measure(words, WindowArt.SPACING)
  }

  /** Words whose letters' top row is at y, from x (or ending at x, or centred on it, by `align`). */
  write (frame: IndexedSurface, words: string | number, x: number, y: number, align: Align | undefined = undefined): void {
    this.font.draw(frame, words, x, y - WindowArt.FONT_TOP, { colours: { 1: WindowArt.INK, 31: WindowArt.SHADOW }, spacing: WindowArt.SPACING, align })
  }

  /** Words centred on x as the original centres: a pixel right of the font's centring (half the width less 2). */
  centre (frame: IndexedSurface, words: string | number, x: number, y: number): void {
    this.write(frame, words, x + 1, y, 'center')
  }

  /** Words ending at x. */
  right (frame: IndexedSurface, words: string | number, x: number, y: number): void {
    this.write(frame, words, x, y, 'right')
  }
}
