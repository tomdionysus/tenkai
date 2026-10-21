// A screen over the play screen that holds the game while it shows (the factory window, a hint, the Mentat's and the
// options' screens): a Tenkai Screen on the engine's stack, modal, its buttons pressed, dragged and
// released in its own coordinates, centred on the screen, painted in palette numbers through its own palettes (a
// Tenkai IndexedScreen). The game is paused (the original stops its timer) while it shows. A subclass paints its
// content (paint) and may give its palettes.

import { IndexedScreen, Hotspots, Palette, PaletteFade } from '../../../index.ts'
import type { GameEngine, PaletteRegion } from '../../../index.ts'
import { ScreenBorder } from './ScreenBorder.ts'
import type { HoldPolicy } from './HoldPolicy.ts'
import type { Layout } from './Layout.ts'
import type { Orders } from './Orders.ts'

/** A screen's palettes: its own, and those of bands of lines from a line on. */
export interface ScreenPalettes {
  palette?: Palette
  regions?: PaletteRegion[]
}

/** The options of a {@link ModalScreen}. */
export interface ModalScreenOptions {
  engine: GameEngine
  layout: Layout
  orders: Orders
  width: number
  height: number
  transparent?: boolean
  palettes: ScreenPalettes
  why?: string
  holds?: boolean
  policy?: HoldPolicy | null
  border?: boolean
}

export class ModalScreen extends IndexedScreen {
  /** Its buttons, in its own coordinates */
  declare hotspots: Hotspots
  declare engine: GameEngine
  declare layout: Layout
  declare orders: Orders
  declare why: string
  declare holds: boolean
  declare policy: HoldPolicy | null
  declare _open: boolean
  declare border: ScreenBorder | null
  /** Its one palette's colours, and its fade in, once given (colour) */
  declare colours?: string[]
  declare fade?: PaletteFade | null

  /**
   * @param options
   * @param options.engine The engine whose screen stack it goes on
   * @param options.layout The screen it is centred on
   * @param options.orders The orders to the server (the pause)
   * @param options.width
   * @param options.height
   * @param options.transparent Whether the play screen shows through where it draws nothing
   * @param options.palettes Its palettes when it gives none of its own: { palette, regions }
   * @param options.why Why the game is paused while it shows ('window', 'hint')
   * @param options.holds Whether it pauses the game while it shows (default true; the screens between
   *   battles have no game to pause)
   * @param options.policy Says each time it is shown whether it holds the game (optional, in place of
   *   `holds`: a one-person game is held, a game of several never)
   * @param options.border Framed (ScreenBorder) where the window is larger (default false)
   */
  constructor ({ engine, layout, orders, width, height, transparent = false, palettes, why = 'window', holds = true, policy = null, border = false }: ModalScreenOptions) {
    super({ hotspots: new Hotspots(), release: true, modal: true, width, height, transparent, palette: palettes.palette, regions: palettes.regions })
    this.engine = engine
    this.layout = layout
    this.orders = orders
    this.why = why
    this.holds = holds
    this.policy = policy
    this._open = false
    this.border = border ? new ScreenBorder({ engine, width, height }) : null
  }

  get open (): boolean {
    return this._open
  }

  /** On the stack, centred, and the game paused. */
  show (): void {
    if (this.policy) this.holds = this.policy.holds
    this.centre(this.layout.width, this.layout.height)
    if (this.border && !this._open) this.border.frame(this)
    this.engine.showScreen(this)
    if (!this._open && this.holds) this.orders.send({ order: 'pause', why: this.why })
    this._open = true
  }

  /** Off the stack, and the game going again. */
  close (): void {
    if (!this._open) return
    this.letGo()
    this.engine.hideScreen(this)
    if (this.border) this.border.hide()
    this._open = false
    if (this.holds) this.orders.send({ order: 'pause', why: null })
  }

  /**
   * Its one palette (CSS colours), faded in from the colours shown before (or black) as the original changes screens:
   * every component a level a frame towards its own (GUI_SetPaletteAnimated on the Amiga, measured from the emulator's
   * captures: about 15 frames), or a level every `every` frames.
   */
  colour (colours: string[], from: string[] | null = null, every = 1): void {
    this.colours = colours
    this.picture.palette = Palette.fromCSS(colours)
    this.picture.regions = []
    this.fade = from ? new PaletteFade({ from: Palette.fromCSS(from).levels(), to: Palette.fromCSS(colours).levels(), every, steps: 16 }) : null
    if (this.fade) this.fade.apply(this.picture.palette)
  }

  /** Its palettes set and its content painted (the IndexedScreen's paint), then shown as the Screen draws. */
  draw (context: CanvasRenderingContext2D): void {
    // Centred again, as the screen may have been laid out again (the zoom changed, the window resized)
    this.centre(this.layout.width, this.layout.height)
    if (this.fade && !this.fade.done) {
      if (this.fade.tick() && this.picture.palette) this.fade.apply(this.picture.palette)
    }
    const bands = this.palettes()
    if (bands) {
      this.picture.palette = bands[0].palette
      this.picture.regions = bands.slice(1)
    }
    super.draw(context)
  }

  /** Its palettes by bands of lines, the first from line 0; null keeps the ones it was made with (override). */
  palettes (): PaletteRegion[] | null {
    return null
  }
}
