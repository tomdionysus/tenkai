// A window of the original over the asteroid view: a modal Tenkai IndexedScreen (its own 320 x 200 surface of
// colour numbers, painted afresh each frame), laid out from its descriptor in screens.json (a title bar with its title, the body frame, the button
// bar with its icon buttons), shown through the window palette (the view behind dimmed, the window's colours 16 up).
// Its icon buttons are Tenkai Buttons on the screen's Hotspots: pressed green, acting on release. A right press is
// passed to `right(x, y)` (the lists' other direction). While it is open the belt's time is held. A subclass fills
// the body (`content`), gives its buttons' acts (`acts`) and may take clicks in its body (`press`).

import { IndexedScreen, Hotspots, Buttons } from '../../../index.js'

export class GameWindow extends IndexedScreen {
  /**
   * @param {object} options
   * @param {Gui} options.gui
   * @param {string} options.name Its descriptor in screens.json's windows (or null for one laid out by itself)
   */
  constructor ({ gui, name = null }) {
    super({ hotspots: new Hotspots(), release: true, modal: true, width: 320, height: 200, transparent: true, palette: gui.windowPalette })
    this.gui = gui
    this.name = name
    this.descriptor = name ? gui.layout.windows[name] : null
    this.buttons = new Buttons({ hotspots: this.hotspots, release: true, paint: (frame, b) => this.paintButton(frame, b) })
    this.open = false
  }

  get session () {
    return this.gui.session
  }

  get state () {
    return this.gui.session.state
  }

  text (n) {
    return this.gui.text.text(n)
  }

  /** The row shown for nothing chosen or nothing there. */
  static get NONE () { return '--- NONE ---' }

  /** How many of a kind of building (by its name in the rules) stand finished on the watched asteroid. */
  built (name) {
    const kind = this.gui.assets.rules.buildings[name]
    return (this.state.watching.buildings || []).filter((b) => b.type === kind.id && !b.days).length
  }

  /** On the stack, its buttons laid out, the time held. */
  show () {
    if (!this.open) this.gui.hold()
    this.open = true
    this.x = 0
    this.y = 0
    this.buttons.show(this.layoutButtons())
    this.gui.engine.showScreen(this)
    this.opened()
  }

  close () {
    if (!this.open) return
    this.letGo()
    this.open = false
    this.gui.engine.hideScreen(this)
    this.gui.release()
    this.closed()
  }

  /** The buttons of the descriptor's bar, each with its act from `acts()` (EXIT closes by default). */
  layoutButtons () {
    const acts = this.acts()
    const list = (this.descriptor && this.descriptor.buttons) || []
    return list.filter((b) => b.icon).map((b) => ({ icon: b.icon, x: b.x, y: b.y, width: b.w + 1, height: b.h + 1, act: () => this.pressed(b.icon, acts) }))
  }

  pressed (icon, acts) {
    this.gui.effect(4)
    const act = acts[icon]
    if (act) act()
    else if (icon === 10) this.close()
  }

  /** Each icon's act ({ icon: fn }); EXIT (10) closes unless given. */
  acts () {
    return {}
  }

  paintButton (frame, b) {
    const held = !!this.hotspots.pressed && this.hotspots.pressed.box === b
    this.gui.art.button(frame, b.icon, b.x, b.y, { pressed: held || !!b.lit })
  }

  /** A click: a right press goes to `right`, a left one on no button to `press` (the window's body). */
  click (x, y) {
    const p = this.local(x, y)
    if (this.gui.engine.mouseButton === 2) {
      this.right(p.x, p.y)
      return true
    }
    super.click(x, y)
    if (!this.hotspots.pressed) this.press(p.x, p.y)
    return true
  }

  /** A left press in the window, not on a button. */
  press (x, y) {}

  /** A right press. */
  right (x, y) {}

  opened () {}

  closed () {}

  /** The window drawn into its surface: the frames, the title, the body, the buttons. */
  paint () {
    const s = this.surface
    s.clear()
    const d = this.descriptor
    if (d) {
      if (d.title && d.title.x >= 0) {
        this.gui.art.place(s, d.title, this.gui.frame)
        if (d.title.text) this.gui.text.draw(s, this.title(), d.title.x, d.title.textY ?? d.title.y + 7, { colour: 11, centre: d.title.width })
      }
      this.gui.art.place(s, d.body, this.gui.frame)
      if (d.bar) this.gui.art.place(s, d.bar, this.gui.frame)
    }
    this.content(s)
    this.buttons.draw(s)
  }

  /** The title (the descriptor's text, or the window's own). */
  title () {
    return this.text(this.descriptor.title.text)
  }

  /** The body's content (override). */
  content (surface) {}

  /** Text drawn in the window: x, y on the screen; options as TextPainter's. */
  write (s, x, y, options = {}) {
    return this.gui.text.draw(this.surface, s, x, y, options)
  }

  number (n, x, y, digits, options = {}) {
    return this.gui.text.number(this.surface, n, x, y, digits, options)
  }
}
