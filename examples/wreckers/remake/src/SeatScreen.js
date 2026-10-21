// One of the client's screens over the play view (a console, the factory desk, the menu, the scanner, the map and
// information screens, a data terminal, the promotion letter) as one of the page's screens (a Tenkai Screen):
// shown while the seat's state says so (the server keeps which screen each player has open: Screen's `shown`),
// drawing itself over the HUD (or under it) in a frame, and taking every click but those on the HUD's panel (the
// droid slots and the panel's buttons are live on every screen: Screen's `through`) unless it takes every click.

import { Screen } from '../../../../index.js'

export class SeatScreen extends Screen {
  /**
   * @param {object} parts
   * @param {function} parts.shown Whether the screen shows now
   * @param {function} parts.draw `draw(context)`, in the original's screen coordinates
   * @param {function} parts.click `click(x, y)`, a click off the panel (optional)
   * @param {function} parts.update `update(dt, input)`, a step while it shows (optional)
   * @param {function} parts.onPanel `onPanel(x, y)`: whether a point is on the HUD's panel (the game's)
   * @param {boolean} parts.every Takes every click, the panel's too (optional)
   * @param {boolean} parts.under Drawn under the HUD, as the consoles and the factory desk are (optional)
   * @param {function} parts.bounds `bounds()`: the rectangle the screen covers, framed (optional: no frame)
   * @param {ScreenFrame} parts.frame The frame drawn round it (optional)
   * @param {Hotspots} parts.hotspots Its buttons (Tenkai's Hotspots), given its clicks off the panel (optional, in
   *   place of `click`)
   */
  constructor ({ shown, draw, click, update, onPanel, every = false, under = false, bounds = null, frame = null, hotspots = null }) {
    super({
      shown,
      through: every ? null : onPanel,
      under,
      hotspots,
      update,
      // Every click that reaches it is the screen's (a miss of its buttons is not the game's)
      modal: true,
      click: click ? (x, y) => { click(x, y); return true } : undefined
    })
    this.bounds = bounds
    this.frame = frame
    this.drawScreen = draw
  }

  background (context) {
    this.drawScreen(context)
    const rect = this.frame && this.bounds && this.bounds()
    if (rect) this.frame.draw(context, rect)
  }
}
