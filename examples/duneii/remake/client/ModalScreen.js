// A screen over the play screen that holds the game while it shows (the factory window, a hint; the Mentat's and
// the options' screens to come): a Tenkai Screen on the engine's stack, modal, its buttons pressed, dragged and
// released in its own coordinates, centred on the screen, with its own IndexedSurface shown through its own palettes
// by an IndexedScene inside it. The game is paused (the original stops its timer) while it shows. A subclass paints
// its content (paint) and may give its palettes.

import { Screen, IndexedScene, IndexedSurface, Hotspots, Palette, PaletteFade } from '../../../../index.js'
import { ScreenBorder } from './ScreenBorder.js'

export class ModalScreen extends Screen {
  /**
   * @param {object} options
   * @param {GameEngine} options.engine The engine whose screen stack it goes on
   * @param {Layout} options.layout The screen it is centred on
   * @param {Orders} options.orders The orders to the server (the pause)
   * @param {number} options.width
   * @param {number} options.height
   * @param {boolean} options.transparent Whether the play screen shows through where it draws nothing
   * @param {object} options.palettes Its palettes when it gives none of its own: { palette, regions }
   * @param {string} options.why Why the game is paused while it shows ('window', 'hint')
   * @param {boolean} options.holds Whether it pauses the game while it shows (default true; the screens between
   *   battles have no game to pause)
   * @param {HoldPolicy} options.policy Says each time it is shown whether it holds the game (optional, in place of
   *   `holds`: a one-person game is held, a game of several never)
   * @param {boolean} options.border Framed (ScreenBorder) where the window is larger (default false)
   */
  constructor ({ engine, layout, orders, width, height, transparent = false, palettes, why = 'window', holds = true, policy = null, border = false }) {
    super({ hotspots: new Hotspots(), release: true, modal: true, width, height })
    this.engine = engine
    this.layout = layout
    this.orders = orders
    this.why = why
    this.holds = holds
    this.policy = policy
    this.surface = new IndexedSurface({ width, height, transparent })
    this.picture = this.addScene('picture', new IndexedScene({ surface: this.surface, palette: palettes.palette, regions: palettes.regions }))
    this.shown = false
    this.border = border ? new ScreenBorder({ engine, width, height }) : null
  }

  get open () {
    return this.shown
  }

  /** On the stack, centred, and the game paused. */
  show () {
    if (this.policy) this.holds = this.policy.holds
    this.centre(this.layout.width, this.layout.height)
    if (this.border && !this.shown) this.border.frame(this)
    this.engine.showScreen(this)
    if (!this.shown && this.holds) this.orders.send({ order: 'pause', why: this.why })
    this.shown = true
  }

  /** Off the stack, and the game going again. */
  close () {
    if (!this.shown) return
    this.letGo()
    this.engine.hideScreen(this)
    if (this.border) this.border.hide()
    this.shown = false
    if (this.holds) this.orders.send({ order: 'pause', why: null })
  }

  /**
   * Its one palette (CSS colours), faded in from the colours shown before (or black) as the original changes screens:
   * every component a level a frame towards its own (GUI_SetPaletteAnimated on the Amiga, measured from the emulator's
   * captures: about 15 frames), or a level every `every` frames.
   */
  colour (colours, from = null, every = 1) {
    this.colours = colours
    this.picture.palette = Palette.fromCSS(colours)
    this.picture.regions = []
    this.fade = from ? new PaletteFade({ from: ModalScreen.levels(from), to: ModalScreen.levels(colours), every, steps: 16 }) : null
    if (this.fade) this.fade.apply(this.picture.palette)
  }

  /** CSS colours (#rrggbb) as the Amiga's levels, 0-15 a component. */
  static levels (colours) {
    const out = []
    for (const c of colours) for (let k = 1; k < 7; k += 2) out.push(Math.round(parseInt(c.slice(k, k + 2), 16) / 17))
    return out
  }

  /** Its content drawn and its palettes set, then shown as the Screen draws (the IndexedScene inside it). */
  draw (context) {
    // Centred again, as the screen may have been laid out again (the zoom changed, the window resized)
    this.centre(this.layout.width, this.layout.height)
    if (this.fade && !this.fade.done) {
      if (this.fade.tick()) this.fade.apply(this.picture.palette)
    }
    // The pointer in the screen's own coordinates (the Screen's, from the moves the engine passes it)
    this.paint(this.surface, this.pointer)
    const bands = this.palettes()
    if (bands) {
      this.picture.palette = bands[0].palette
      this.picture.regions = bands.slice(1)
    }
    super.draw(context)
  }

  /** Draws the content on its surface (override). */
  paint (surface, pointer) {}

  /** Its palettes by bands of lines, the first from line 0; null keeps the ones it was made with (override). */
  palettes () {
    return null
  }
}
