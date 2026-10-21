// A bulb console's controls (src/BulbScreen.js): its quit button, and the two sliders of the camera console, each
// set from the pointer's height by a click (the original's way) or moved a step at a time by the keys, up and
// down, left and right choosing the slider.

import { Hotspots } from '../../../../index.js'

export class ConsoleControls {
  /**
   * @param {Orders} orders
   */
  constructor (orders) {
    this.orders = orders
    // The slider the keys move: 'x' or 'y'
    this.slider = 'x'
  }

  /** The console screen's buttons (Tenkai's Hotspots), in the screen's coordinates. */
  hotspots () {
    const spots = new Hotspots()
    spots.add({ rect: [268, 8, 288, 24], onClick: () => this.orders.key('quit') })
    spots.add({ rect: [144, 12, 160, 109], onClick: (spot, x, y) => this.set('x', y) })
    spots.add({ rect: [160, 12, 176, 109], onClick: (spot, x, y) => this.set('y', y) })
    return spots
  }

  // A slider chosen and set from a pointer height
  set (which, y) {
    this.slider = which
    this.orders.slider(which, y)
  }

  /** One frame's keys at a console. */
  keys (input, console) {
    if (input.pressed('left')) this.slider = 'x'
    if (input.pressed('right')) this.slider = 'y'
    const step = input.pressed('up') ? 1 : input.pressed('down') ? -1 : 0
    if (!step) return
    const f = Math.max(1, Math.min(7, console.player[this.slider === 'x' ? 'fx' : 'fy'] + step))
    this.orders.slider(this.slider, 0x62 - (f - 1) * 16)
  }
}
