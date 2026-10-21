// How the original draws its sidebar panel, read from its play screen in the emulator: raised boxes (a white top
// and left edge, a grey bottom and right, the corners white), black outlines around the picture boxes, green
// letters with a dark shadow, the health bar with its three markers, and the dotted grid a structure's footprint
// shows on. Colours are the play palette's.

import { IndexedText } from '../../../index.ts'
import type { IndexedFont, IndexedSurface } from '../../../index.ts'
import type { Box } from '../common/types.ts'

/** The options of a {@link PanelArt}. */
export interface PanelArtOptions {
  font: IndexedFont
}

export class PanelArt {
  declare font: IndexedFont

  static get FILL () { return 4 }
  static get LIGHT () { return 28 }
  static get DARK () { return 8 }
  static get OUTLINE () { return 0 }
  static get INK () { return 21 }
  static get SHADOW () { return 31 }
  static get CURRENT () { return 17 }

  /**
   * @param options
   * @param options.font
   */
  constructor ({ font }: PanelArtOptions) {
    this.font = font
  }

  /** A raised box's edges around x, y, w x h (its inside left as it is): the light top and left over the dark. */
  bevel (frame: IndexedSurface, x: number, y: number, w: number, h: number): void {
    frame.outline(x, y, w, h, PanelArt.LIGHT, PanelArt.DARK, { corners: 'first' })
  }

  /** A raised box, filled. */
  box (frame: IndexedSurface, x: number, y: number, w: number, h: number): void {
    frame.fill(x, y, w, h, PanelArt.FILL)
    this.bevel(frame, x, y, w, h)
  }

  /** A button: a raised box in a black outline, in a widget's rectangle. */
  button (frame: IndexedSurface, r: Box): void {
    frame.outline(r.x - 1, r.y - 1, r.width + 2, r.height + 2, PanelArt.OUTLINE)
    this.box(frame, r.x, r.y, r.width, r.height)
  }

  /** A widget's text (Build it) centred on the panel's middle at the widget's height, as the original's is. */
  label (frame: IndexedSurface, text: string, panel: Box, r: Box): void {
    this.text(frame, text, panel.x + 32, r.y + Math.max(0, (r.height - 6) >> 1) + 1, 1)
  }

  /**
   * Text centred on x as the original centres (from x - (width - 2) / 2, rounded down; spacing counted in the
   * width), its letters' top row at y + 1;
   * `spacing` widens it (the widgets' own text, Build it, is set a pixel wider a letter than the labels); `ink` its
   * colour (green, or red for a unit's current order).
   */
  text (frame: IndexedSurface, text: string, x: number, y: number, spacing = 0, ink = PanelArt.INK): void {
    this.font.draw(frame, text.toUpperCase(), x + 1, y, { colours: { 1: ink, 31: PanelArt.SHADOW }, align: 'center', spacing })
  }

  /** Text from x (its letters' top row at y + 1), as the original's left-set panel text; `ink` its colour. */
  left (frame: IndexedSurface, text: string, x: number, y: number, ink = PanelArt.INK): void {
    this.font.draw(frame, text.toUpperCase(), x, y, { colours: { 1: ink, 31: PanelArt.SHADOW } })
  }

  /** Text ending at x (its letters' top row at y + 1), as a number set to the right; `ink` its colour. */
  right (frame: IndexedSurface, text: string, x: number, y: number, ink = PanelArt.INK): void {
    this.font.draw(frame, text.toUpperCase(), x, y, { colours: { 1: ink, 31: PanelArt.SHADOW }, align: 'right' })
  }

  /** Lines of text (broken at the original's carriage returns) from x, `line` pixels apart. */
  lines (frame: IndexedSurface, text: string | number, x: number, y: number, line: number, ink = PanelArt.INK): void {
    new IndexedText({ font: this.font, lineHeight: line }).draw(frame, String(text).toUpperCase().replace(/\r/g, '\n'), x, y, { colours: { 1: ink, 31: PanelArt.SHADOW } })
  }

  /**
   * The health bar: a raised box 26 x 9, green (yellow at half, red at a quarter) across its 24-pixel inside for
   * the health left, and under it the red, yellow and green markers.
   */
  health (frame: IndexedSurface, x: number, y: number, fraction: number): void {
    const f = Math.max(0, Math.min(1, fraction))
    frame.fill(x + 1, y + 1, 24, 7, PanelArt.FILL)
    frame.fill(x + 1, y + 1, Math.round(24 * f), 7, f > 0.5 ? 21 : f > 0.25 ? 14 : 17)
    this.bevel(frame, x, y, 26, 9)
    for (const [dx, top, side] of [[0, 17, 18], [11, 14, 15], [22, 21, 22]]) {
      const m = x + dx
      frame.fill(m + 1, y + 9, 1, 1, top)
      frame.fill(m + 2, y + 9, 1, 1, PanelArt.OUTLINE)
      frame.fill(m, y + 10, 3, 1, side)
      frame.fill(m + 1, y + 10, 1, 1, top)
      frame.fill(m + 3, y + 10, 1, 1, PanelArt.OUTLINE)
      frame.fill(m, y + 11, 4, 1, PanelArt.OUTLINE)
    }
  }

  /** The 3 x 3 grid of 6-pixel cells at x, y, dotted, with a structure's w x h cells filled. */
  footprint (frame: IndexedSurface, x: number, y: number, w: number, h: number): void {
    for (let k = 0; k <= 3; k++) {
      for (let i = 0; i <= 18; i += 2) {
        frame.fill(x + i, y + 6 * k, 1, 1, 16)
        frame.fill(x + 6 * k, y + i, 1, 1, 16)
      }
    }
    for (let cy = 0; cy < Math.min(3, h); cy++) {
      for (let cx = 0; cx < Math.min(3, w); cx++) frame.fill(x + 1 + 6 * cx, y + 1 + 6 * cy, 5, 5, 20)
    }
  }
}
