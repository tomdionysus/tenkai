// A frame round one of the original's full screens (the Mentat's) where the window is larger than it: the remake's,
// in the style of the play screen's buttons, gold raised round a recessed edge, six pixels: a dark outline, a light
// top and left over a shadowed bottom and right, two of gold, the inner edge lit the other way, and a dark line
// against the picture. A see-through Tenkai IndexedScreen just under the screen it frames, following it as it is
// centred.

import { IndexedScreen, Palette } from '../../../index.ts'
import type { GameEngine, IndexedSurface, Screen } from '../../../index.ts'

/** The options of a {@link ScreenBorder}. */
export interface ScreenBorderOptions {
  engine: GameEngine
  width: number
  height: number
}

export class ScreenBorder extends IndexedScreen {
  declare engine: GameEngine
  /** The screen it frames, or null */
  declare target: Screen | null

  /**
   * @param options
   * @param options.engine
   * @param options.width The framed screen's width
   * @param options.height Its height
   */
  constructor ({ engine, width, height }: ScreenBorderOptions) {
    const b = ScreenBorder.WIDTH
    super({ width: width + 2 * b, height: height + 2 * b, transparent: true, palette: Palette.fromCSS(ScreenBorder.COLOURS) })
    this.engine = engine
    this.target = null
  }

  static get WIDTH () { return 6 }
  // The play screen's golds and browns (its palette's 30, 15, 25, 26, 27)
  static get COLOURS () { return ['#000000', '#442200', '#ffbb66', '#ffbb00', '#cc8833', '#bb7733'] }
  static get DARK () { return 1 }
  static get LIGHT () { return 2 }
  static get GOLD () { return 3 }
  static get MID () { return 4 }
  static get SHADOW () { return 5 }

  /** The rings, each a rectangle's edges a pixel in from the last: top and left in one colour, bottom and right in another. */
  paint (s: IndexedSurface): void {
    const w = s.width
    const h = s.height
    const B = ScreenBorder
    s.outline(0, 0, w, h, B.DARK)
    s.outline(1, 1, w - 2, h - 2, B.LIGHT, B.SHADOW)
    s.outline(2, 2, w - 4, h - 4, B.GOLD, B.MID)
    s.outline(3, 3, w - 6, h - 6, B.GOLD, B.MID)
    s.outline(4, 4, w - 8, h - 8, B.SHADOW, B.LIGHT)
    s.outline(5, 5, w - 10, h - 10, B.DARK)
  }

  /** Shown round a screen (before it goes on the stack, so it lies under it). */
  frame (screen: Screen): void {
    this.target = screen
    this.follow()
    this.engine.showScreen(this)
  }

  hide (): void {
    this.target = null
    this.engine.hideScreen(this)
  }

  follow (): void {
    if (!this.target) return
    this.x = this.target.x - ScreenBorder.WIDTH
    this.y = this.target.y - ScreenBorder.WIDTH
  }

  draw (context: CanvasRenderingContext2D): void {
    this.follow()
    super.draw(context)
  }
}
