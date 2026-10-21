// The original's pop-up menus: a small frame of icon buttons in the middle of the screen, opened by the right button.
// A button that opens a sub-menu opens it on top; EXIT goes back to the menu before (or closes the first); any other
// button does its command and closes them all. The overlay's button acts without closing. While a menu is open the
// belt's time is held.

import { GameWindow } from './GameWindow.js'

export class PopupMenu extends GameWindow {
  /**
   * @param {object} options
   * @param {Gui} options.gui
   * @param {string} options.menu Its name in screens.json's popups
   * @param {function} options.command `(icon)`: a button's command; answers a sub-menu's name to open, 'stay' to
   *   keep the menu, or nothing to close every menu
   * @param {PopupMenu} options.parent The menu it opens from (null for the first)
   */
  constructor ({ gui, menu, command, parent = null }) {
    super({ gui })
    this.menu = menu
    this.popup = gui.layout.popups[menu]
    this.command = command
    this.opener = parent
    this.children = {}
  }

  layoutButtons () {
    return this.popup.buttons.filter((b) => b.icon).map((b) => ({ icon: b.icon, x: b.x, y: b.y, width: b.w + 1, height: b.h + 1, act: () => this.choose(b.icon) }))
  }

  /** A press: its time counted, for a button held a second to be taken out onto the view. */
  click (x, y) {
    this.heldFrames = 0
    return super.click(x, y)
  }

  update () {
    this.heldFrames = (this.heldFrames || 0) + 1
  }

  /** Frames a button must be held to be taken out of the menu. */
  static get EXTRACT () { return 50 }

  /** A button taken out of the menu onto the view's first empty place (EXIT cannot be). */
  extract (icon) {
    const places = this.gui.view.extracted
    if (icon === 10) return this.gui.say(70)
    if (places.some((b) => b.icon === icon)) return this.gui.say(66)
    const free = places.find((b) => !b.slot && !b.icon)
    if (!free) return this.gui.say(67)
    free.icon = icon
    this.gui.say(68)
  }

  choose (icon) {
    if (this.heldFrames >= PopupMenu.EXTRACT) {
      this.extract(icon)
      this.closeAll()
      return
    }
    this.gui.effect(4)
    if (icon === 10) {
      this.close()
      return
    }
    const answer = this.command(icon)
    if (answer === 'stay') {
      this.buttons.show(this.layoutButtons())
      return
    }
    if (typeof answer === 'string') {
      if (!this.children[answer]) this.children[answer] = new PopupMenu({ gui: this.gui, menu: answer, command: this.command, parent: this })
      this.children[answer].show()
      return
    }
    this.closeAll()
  }

  /** This menu and every one it opened from. */
  closeAll () {
    this.close()
    if (this.opener) this.opener.closeAll()
  }

  /** A right press anywhere closes the menus. */
  right () {
    this.closeAll()
  }

  content (s) {
    const p = this.popup
    this.gui.art.frame(s, p.frame, p.frameX, p.frameY, this.gui.frame)
  }
}
