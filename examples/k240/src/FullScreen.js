// A screen of the original that fills the display: a picture (Tetracorp's, the hologram, Sci-Tek's, an outro) with
// text over it and a line of choices clicked by their rectangles. A modal Tenkai IndexedScreen (its own surface and
// palette, painted afresh each frame); shown while `shown()` says (the game's phase) or while opened. Text may come
// a letter a frame on a Tenkai Typewriter, as the original's writes.

import { IndexedScreen, Typewriter, Hotspots } from '../../../index.js'

export class FullScreen extends IndexedScreen {
  /**
   * @param {object} options
   * @param {Gui} options.gui
   * @param {string} options.picture The full-screen picture's name (AssetLoader.ILBM), or null for black
   * @param {function} options.shown Whether it shows now besides while opened (the game's phase) (optional)
   * @param {boolean} options.holds Whether the belt's time is held while it is opened (default true; not the maps)
   */
  constructor ({ gui, picture = null, shown = null, holds = true }) {
    const art = picture ? gui.assets.screens[picture] : null
    super({ modal: true, width: 320, height: 200, shown: () => this.opened || (!!this.when && this.when()), palette: art ? art.palette : gui.palettes.game })
    this.when = shown
    this.holds = holds
    this.opened = false
    this.gui = gui
    this.art = art
    this.frames = 0
    this.typewriter = new Typewriter()
    // The text menus' choices (screens.json textMenus) as hotspots, a set a menu, made as a menu is first asked
    this.menus = {}
  }

  get state () {
    return this.gui.session.state
  }

  text (n) {
    return this.gui.text.text(n)
  }

  /** Opened over what shows (it stays on the engine's stack: shown by `shown`). */
  open () {
    if (this.holds && !this.opened) this.gui.hold()
    this.opened = true
    this.frames = 0
    this.typewriter.reset()
    this.gui.engine.showScreen(this)
  }

  close () {
    if (this.holds && this.opened) this.gui.release()
    this.opened = false
  }

  /** The screen drawn into its surface: the picture, then the content. */
  paint () {
    this.frames++
    const s = this.surface
    if (this.art) s.blit(this.art.surface)
    else s.clear()
    this.content(s)
  }

  content (s) {}

  /**
   * Text written as the typewriter does: the part let out of a line, `from` the letters of the screen's lines typed
   * before it (call in order each frame); answers the line's length, for the next line's `from` and `tick`.
   */
  type (s, line, x, y, options = {}) {
    this.gui.text.draw(s, this.typewriter.shown(line, options.from || 0), x, y, Object.assign({ window: false }, options))
    return line.length
  }

  /** The typewriter a letter on toward all the lines' letters. */
  tick (total) {
    this.typewriter.tick(total)
  }

  /** The choice of a text menu (screens.json textMenus) under a point, or null; the rectangles' edges are inside. */
  choice (menu, x, y) {
    if (!this.menus[menu]) {
      const spots = this.menus[menu] = new Hotspots()
      for (const c of this.gui.layout.textMenus[menu].choices) spots.add({ box: { x: c.x0, y: c.y0, width: c.x1 - c.x0 + 1, height: c.y1 - c.y0 + 1 }, choice: c.choice })
    }
    const spot = this.menus[menu].at(x, y)
    return spot ? spot.choice : null
  }

  /** A click on the screen (in its own coordinates): override; true when taken. */
  click (x, y) {
    const p = this.local(x, y)
    this.press(p.x, p.y, this.gui.engine.mouseButton === 2)
    return true
  }

  press (x, y, right) {}
}
